import type { Client } from "discord.js";
import type { BotDb } from "./db.js";
import type { DropsProvider } from "./providers/base.js";
import { syncDrops } from "./services/dropService.js";
import { sendActiveDropReminders } from "./services/reminderService.js";
import { logger } from "./logger.js";

const log = logger.child("scheduler");

/**
 * Scheduler orchestration for syncing drops and sending reminder announcements.
 */

/**
 * Dependencies required by the scheduler loop.
 */
export interface SchedulerDeps {
    client: Client;
    db: BotDb;
    providers: DropsProvider[];
    intervalMs: number;
}

/**
 * Optional behavior modifiers for one cycle execution.
 */
export interface RunCycleOptions {
    forceAnnounce?: boolean;
    forceAnnounceMode?: "verified" | "full";
}

/** Tail of the queue of drop cycles. Settles (never rejects) once every queued cycle has finished. */
let cycleQueue: Promise<void> = Promise.resolve();

/**
 * Runs one full drops cycle: provider sync then reminder dispatch.
 *
 * Cycles never overlap. A cycle requested while another is running (for example `/checkdrops` during a scheduled
 * check) waits for it to finish first, so two cycles cannot sync and announce the same drops at the same time.
 */
export function runDropsCycle(deps: SchedulerDeps, options?: RunCycleOptions): Promise<void> {
    const run = cycleQueue.then(async () => {
        await syncDrops(deps.db, deps.providers);
        await sendActiveDropReminders(deps.client, deps.db, {
            forceAnnounce: options?.forceAnnounce,
            forceAnnounceMode: options?.forceAnnounceMode,
            intervalMs: deps.intervalMs
        });
    });
    cycleQueue = run.catch(() => undefined);
    return run;
}

/** Resolves once every drop cycle queued so far, scheduled or manual, has finished. */
export function waitForDropCycles(): Promise<void> {
    return cycleQueue;
}

/**
 * Starts the recurring scheduler and executes one immediate initial cycle.
 */
export function startScheduler(deps: SchedulerDeps) {
    let cycleInFlight = false;
    let currentCycle: Promise<void> = Promise.resolve();
    let stopped = false;
    let lastCleanupAtMs = 0;
    const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
    const NOTIFICATION_RETENTION_DAYS = 60;

    const runCycleSafely = async (label: string) => {
        if (stopped) return;
        if (cycleInFlight) {
            log.warn(`Skipping ${label} drop cycle because previous cycle is still running.`);
            return;
        }

        cycleInFlight = true;
        const startMs = Date.now();
        try {
            await runDropsCycle(deps);

            const now = Date.now();
            if (now - lastCleanupAtMs >= CLEANUP_INTERVAL_MS) {
                lastCleanupAtMs = now;
                const pruned = deps.db.pruneOldNotificationHistory(NOTIFICATION_RETENTION_DAYS);
                if (pruned.userNotificationsDeleted > 0 || pruned.watchNotificationsDeleted > 0) {
                    log.info(
                        `Pruned old notifications: user=${pruned.userNotificationsDeleted}, watch=${pruned.watchNotificationsDeleted}`
                    );
                }
            }

            const durationMs = Date.now() - startMs;
            log.info(`Drop cycle (${label}) completed in ${durationMs}ms.`);
        } finally {
            cycleInFlight = false;
        }
    };

    const launch = (label: string) => {
        // A skipped overlapping run must not replace the promise of the cycle that is actually running.
        if (cycleInFlight) {
            void runCycleSafely(label);
            return;
        }
        currentCycle = runCycleSafely(label).catch((error) => {
            log.error(`${label[0].toUpperCase()}${label.slice(1)} drop cycle failed:`, error);
        });
    };

    launch("initial");
    const timer = setInterval(() => launch("scheduled"), deps.intervalMs);

    return {
        /** Stops scheduling new cycles and resolves once any cycle already running (including manual ones) has finished. */
        async stop() {
            stopped = true;
            clearInterval(timer);
            await currentCycle;
            await waitForDropCycles();
        }
    };
}
