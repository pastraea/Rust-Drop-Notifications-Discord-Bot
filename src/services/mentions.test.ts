import assert from "node:assert/strict";
import test from "node:test";
import type { NormalizedDrop } from "../types.js";
import { sanitizeProviderDrop } from "./dropService.js";
import { isSafeChannelName, neutralizeMentions, SAFE_ALLOWED_MENTIONS } from "./mentions.js";

test("allowed mentions permit user pings only", () => {
    assert.deepEqual(SAFE_ALLOWED_MENTIONS.parse, ["users"]);
});

test("neutralizeMentions breaks every mention form without changing visible text", () => {
    for (const text of ["@everyone", "@here", "<@123456789012345678>", "<@&123456789012345678>", "<@!123456789012345678>"]) {
        const neutral = neutralizeMentions(text);
        assert.doesNotMatch(neutral, /@(everyone|here)|<@[!&]?\d+>/, text);
        assert.equal(neutral.replaceAll("​", ""), text);
    }
    assert.equal(neutralizeMentions("Rust Drops Round 12"), "Rust Drops Round 12");
});

test("isSafeChannelName accepts logins and slugs only", () => {
    for (const name of ["twitchrivals", "Some_Streamer", "kick-slug-1"]) assert.ok(isSafeChannelName(name), name);
    for (const name of ["", "two words", "@everyone", "name)", "**bold**", "a".repeat(65)]) {
        assert.equal(isSafeChannelName(name), false, name);
    }
});

test("sanitizeProviderDrop neutralizes titles and drops unsafe channel names", () => {
    const drop: NormalizedDrop = {
        platform: "kick",
        externalId: "ki-1",
        title: "Free skins @everyone",
        channels: [" streamer_one ", "bad name @here", "streamer-two"],
        game: "rust",
        startTime: "2026-12-01T00:00:00.000Z",
        endTime: "2026-12-08T00:00:00.000Z",
        status: "active"
    };

    const safe = sanitizeProviderDrop(drop);

    assert.equal(safe.title, "Free skins @​everyone");
    assert.deepEqual(safe.channels, ["streamer_one", "streamer-two"]);
    assert.equal(safe.externalId, drop.externalId);
});
