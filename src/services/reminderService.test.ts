import assert from "node:assert/strict";
import test from "node:test";
import { getGifUpscaleWidth, getTimedAlertDueTypes, readGifDimensions } from "./reminderService.js";

test("24h alert is due in 6am Sydney window when drop is under 24h away", () => {
    const now = new Date("2026-03-11T06:02:00+11:00");
    const dropStart = new Date("2026-03-12T05:30:00+11:00");

    const due = getTimedAlertDueTypes(dropStart, now, 5 * 60 * 1000);
    assert.ok(due.includes("alert_24h_6am"));
});

test("12h alert is due in 6pm Sydney window when drop is under 12h away", () => {
    const now = new Date("2026-03-11T18:03:00+11:00");
    const dropStart = new Date("2026-03-12T05:00:00+11:00");

    const due = getTimedAlertDueTypes(dropStart, now, 5 * 60 * 1000);
    assert.ok(due.includes("alert_12h_6pm"));
});

test("1h alert is due only inside the interval lookback window", () => {
    const now = new Date("2026-03-11T10:00:00+11:00");
    const insideWindow = new Date("2026-03-11T10:56:00+11:00");
    const outsideWindow = new Date("2026-03-11T11:30:00+11:00");

    const dueInside = getTimedAlertDueTypes(insideWindow, now, 5 * 60 * 1000);
    const dueOutside = getTimedAlertDueTypes(outsideWindow, now, 5 * 60 * 1000);

    assert.ok(dueInside.includes("alert_1h"));
    assert.ok(!dueOutside.includes("alert_1h"));
});

test("no due alerts when drop has already started", () => {
    const now = new Date("2026-03-11T10:00:00+11:00");
    const startedDrop = new Date("2026-03-11T09:50:00+11:00");

    const due = getTimedAlertDueTypes(startedDrop, now, 5 * 60 * 1000);
    assert.equal(due.length, 0);
});

function gifHeader(width: number, height: number, signature = "GIF89a"): Buffer {
    const header = Buffer.alloc(13);
    header.write(signature, 0, "latin1");
    header.writeUInt16LE(width, 6);
    header.writeUInt16LE(height, 8);
    return header;
}

test("readGifDimensions reads the logical screen size and rejects non-GIF data", () => {
    assert.deepEqual(readGifDimensions(gifHeader(220, 124)), { width: 220, height: 124 });
    assert.deepEqual(readGifDimensions(gifHeader(498, 280, "GIF87a")), { width: 498, height: 280 });
    assert.equal(readGifDimensions(Buffer.from("<!doctype html><html>")), undefined);
    assert.equal(readGifDimensions(Buffer.from("GIF89a")), undefined);
});

test("small GIFs are upscaled at most 2x, and large, tall, or invalid ones are left alone", () => {
    assert.equal(getGifUpscaleWidth(gifHeader(220, 124)), 440);
    assert.equal(getGifUpscaleWidth(gifHeader(400, 300)), 800);
    assert.equal(getGifUpscaleWidth(gifHeader(560, 300)), undefined);
    assert.equal(getGifUpscaleWidth(gifHeader(200, 1500)), undefined, "the result would be over 2048 pixels tall");
    assert.equal(getGifUpscaleWidth(gifHeader(0, 100)), undefined);
    assert.equal(getGifUpscaleWidth(Buffer.from("not a gif at all")), undefined);
});
