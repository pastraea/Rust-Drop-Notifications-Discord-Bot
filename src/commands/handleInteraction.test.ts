import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { ChannelType, type ChatInputCommandInteraction, Client, PermissionFlagsBits, PermissionsBitField } from "discord.js";
import { BotDb } from "../db.js";
import {
    CHECKDROPS_COOLDOWN_MS,
    handleChatInputCommand,
    MAX_CUSTOM_GIFS_PER_USER,
    resetCheckdropsCooldown
} from "./handleInteraction.js";

interface FakeOptions {
    commandName: string;
    subcommand?: string;
    strings?: Record<string, string>;
    channel?: { id: string; type: ChannelType };
    manageGuild?: boolean;
    userId?: string;
}

function createFixture(t: TestContext) {
    const directory = mkdtempSync(path.join(tmpdir(), "rust-drops-commands-"));
    const db = new BotDb(path.join(directory, "bot.db"));
    const client = new Client({ intents: [] });
    t.mock.method(console, "log", () => undefined);
    t.after(() => {
        db.close();
        void client.destroy();
        for (const file of readdirSync(directory)) unlinkSync(path.join(directory, file));
        rmdirSync(directory);
    });
    resetCheckdropsCooldown();
    return { db, deps: { client, db, providers: [] } };
}

function fakeInteraction(options: FakeOptions) {
    const replies: string[] = [];
    const record = (payload: unknown) => {
        replies.push(typeof payload === "string" ? payload : String((payload as { content?: string }).content ?? ""));
    };
    const interaction = {
        commandName: options.commandName,
        user: { id: options.userId ?? "100000000000000001" },
        replied: false,
        deferred: false,
        inGuild: () => true,
        memberPermissions: new PermissionsBitField(options.manageGuild ? PermissionFlagsBits.ManageGuild : 0n),
        options: {
            getSubcommand: () => options.subcommand,
            getString: (name: string) => options.strings?.[name] ?? null,
            getInteger: () => null,
            getChannel: () => options.channel
        },
        async reply(payload: unknown) {
            interaction.replied = true;
            record(payload);
        },
        async deferReply() {
            interaction.deferred = true;
        },
        async editReply(payload: unknown) {
            record(payload);
        }
    };
    return { interaction: interaction as unknown as ChatInputCommandInteraction, replies };
}

const TEXT_CHANNEL = { id: "200000000000000001", type: ChannelType.GuildText };

test("server-wide commands are refused without Manage Server and change nothing", async (t) => {
    const { db, deps } = createFixture(t);
    const attempts: FakeOptions[] = [
        { commandName: "setchannel", channel: TEXT_CHANNEL },
        { commandName: "closingphrase", strings: { state: "off" } },
        { commandName: "gifs", subcommand: "mode", strings: { mode: "custom" } },
        { commandName: "checkdrops" }
    ];

    for (const attempt of attempts) {
        const { interaction, replies } = fakeInteraction(attempt);
        await handleChatInputCommand(interaction, deps);
        assert.match(replies[0] ?? "", /Manage Server/, attempt.commandName);
    }

    assert.equal(db.getSetting("reminder_channel_id"), undefined);
    assert.equal(db.isBlahBlahIdkLmaoEnabled(), true, "the closing phrase defaults to on and must stay on");
    assert.equal(db.getGifMode(), "default");
});

test("members with Manage Server can change server-wide settings", async (t) => {
    const { db, deps } = createFixture(t);

    await handleChatInputCommand(fakeInteraction({ commandName: "setchannel", channel: TEXT_CHANNEL, manageGuild: true }).interaction, deps);
    await handleChatInputCommand(
        fakeInteraction({ commandName: "gifs", subcommand: "mode", strings: { mode: "custom" }, manageGuild: true }).interaction,
        deps
    );

    assert.equal(db.getSetting("reminder_channel_id"), TEXT_CHANNEL.id);
    assert.equal(db.getGifMode(), "custom");
});

test("/setchannel refuses channels that are not text channels", async (t) => {
    const { db, deps } = createFixture(t);
    const { interaction, replies } = fakeInteraction({
        commandName: "setchannel",
        channel: { id: "200000000000000002", type: ChannelType.GuildVoice },
        manageGuild: true
    });

    await handleChatInputCommand(interaction, deps);

    assert.match(replies[0] ?? "", /text channel/);
    assert.equal(db.getSetting("reminder_channel_id"), undefined);
});

test("/gifs add stores only canonical Tenor URLs and rejects smuggled text", async (t) => {
    const { db, deps } = createFixture(t);
    const userId = "100000000000000002";
    const add = async (url: string) => {
        const fake = fakeInteraction({ commandName: "gifs", subcommand: "add", strings: { url }, userId });
        await handleChatInputCommand(fake.interaction, deps);
        return fake.replies[0] ?? "";
    };

    assert.match(await add("https://tenor.com/view/x @everyone FREE SKINS https://evil.example"), /valid Tenor view URL/);
    assert.match(await add("https://www.tenor.com/view/rust-gif-26056404?utm_source=share"), /Added/);
    assert.match(await add("https://tenor.com/view/rust-gif-26056404"), /already/);

    assert.deepEqual(
        db.listCustomGifs(userId).map((gif) => gif.viewUrl),
        ["https://tenor.com/view/rust-gif-26056404"]
    );
});

test("/gifs add stops at the per-user limit", async (t) => {
    const { db, deps } = createFixture(t);
    const userId = "100000000000000003";
    for (let index = 0; index < MAX_CUSTOM_GIFS_PER_USER; index++) {
        assert.equal(db.addCustomGif(userId, `https://tenor.com/view/gif-${index}`), true);
    }

    const { interaction, replies } = fakeInteraction({
        commandName: "gifs",
        subcommand: "add",
        strings: { url: "https://tenor.com/view/one-too-many" },
        userId
    });
    await handleChatInputCommand(interaction, deps);

    assert.match(replies[0] ?? "", /list is full/);
    assert.equal(db.listCustomGifs(userId).length, MAX_CUSTOM_GIFS_PER_USER);
});

test("/checkdrops has a server-wide cooldown", async (t) => {
    const { deps } = createFixture(t);
    let now = 1_000_000;
    t.mock.method(Date, "now", () => now);
    const run = async (userId: string) => {
        const fake = fakeInteraction({ commandName: "checkdrops", manageGuild: true, userId });
        await handleChatInputCommand(fake.interaction, deps);
        return fake.replies[0] ?? "";
    };

    assert.match(await run("100000000000000004"), /Drops check completed/);
    assert.match(await run("100000000000000005"), /run recently/, "the cooldown applies to everyone, not per user");

    now += CHECKDROPS_COOLDOWN_MS;
    assert.match(await run("100000000000000004"), /Drops check completed/);
});
