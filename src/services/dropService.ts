import type { BotDb } from "../db.js";
import type { DropsProvider } from "../providers/base.js";
import type { Drop, NormalizedDrop } from "../types.js";
import { isSafeChannelName, neutralizeMentions } from "./mentions.js";

/**
 * Drop synchronization service that merges provider output and reconciles ended campaigns.
 */

/**
 * Makes third-party campaign text safe to post: titles cannot mention anyone, and channel names that are not plain
 * logins/slugs are dropped. Applied once at ingest, so every announcement built from stored drops is covered.
 */
export function sanitizeProviderDrop(drop: NormalizedDrop): NormalizedDrop {
    return {
        ...drop,
        title: neutralizeMentions(drop.title),
        channels: drop.channels?.map((channel) => channel.trim()).filter(isSafeChannelName)
    };
}

/**
 * Fetches drops from all providers, marks missing platform drops as ended, and upserts results.
 */
export async function syncDrops(db: BotDb, providers: DropsProvider[]): Promise<Drop[]> {
    const results = await Promise.all(providers.map((provider) => provider.fetchRustDrops()));
    const flattened = results.flat().map(sanitizeProviderDrop);

    const seenTwitch = new Set<string>();
    const seenKick = new Set<string>();
    for (const drop of flattened) {
        const platform = String(drop.platform).toLowerCase();
        if (platform === "twitch") {
            seenTwitch.add(drop.externalId);
        } else if (platform === "kick") {
            seenKick.add(drop.externalId);
        }
    }

    db.endMissingDropsForPlatform("twitch", Array.from(seenTwitch));
    db.endMissingDropsForPlatform("kick", Array.from(seenKick));

    return db.upsertDrops(flattened);
}
