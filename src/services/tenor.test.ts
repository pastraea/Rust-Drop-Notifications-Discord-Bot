import assert from "node:assert/strict";
import test from "node:test";
import { decodeHtmlEntities, isValidTenorViewUrl, normalizeTenorViewUrl } from "./tenor.js";

test("normalizeTenorViewUrl trims whitespace and repairs a doubled protocol", () => {
    assert.equal(normalizeTenorViewUrl("  https://tenor.com/view/a-1  "), "https://tenor.com/view/a-1");
    assert.equal(normalizeTenorViewUrl("https://https://tenor.com/view/a-1"), "https://tenor.com/view/a-1");
    assert.equal(normalizeTenorViewUrl("HTTPS://HTTPS://tenor.com/view/a-1"), "https://tenor.com/view/a-1");
});

test("isValidTenorViewUrl accepts only https tenor.com/view URLs", () => {
    assert.ok(isValidTenorViewUrl("https://tenor.com/view/rust-meme-12345"));
    assert.ok(isValidTenorViewUrl("https://TENOR.com/view/Rust-Meme-12345"));
    for (const bad of [
        "http://tenor.com/view/x",
        "https://tenor.com/",
        "https://tenor.com/view/",
        "https://example.com/view/x",
        "https://evil.tenor.com.example/view/x",
        "ftp://tenor.com/view/x",
        ""
    ]) {
        assert.equal(isValidTenorViewUrl(bad), false, bad);
    }
});

test("normalizeTenorViewUrl canonicalizes host, query, fragment, and trailing slash", () => {
    assert.equal(normalizeTenorViewUrl("https://www.tenor.com/view/a-1/"), "https://tenor.com/view/a-1");
    assert.equal(normalizeTenorViewUrl("https://tenor.com/view/a-1?utm=x#top"), "https://tenor.com/view/a-1");
    assert.equal(normalizeTenorViewUrl("https://example.com/view/a-1"), "https://example.com/view/a-1");
});

test("trailing text after a valid prefix is rejected after normalization", () => {
    for (const raw of [
        "https://tenor.com/view/x @everyone FREE RUST SKINS -> https://evil.example/login",
        "https://tenor.com/view/x\n\n**Official giveaway:** https://evil.example",
        "https://tenor.com/view/x <@&123456789012345678>",
        "https://tenor.com/view/x/extra-segment",
        "https://user:pass@tenor.com/view/x",
        "https://tenor.com:8443/view/x",
        "https://tenor.com/view/x/../../search/rust",
        `https://tenor.com/view/${"a".repeat(600)}`
    ]) {
        assert.equal(isValidTenorViewUrl(normalizeTenorViewUrl(raw)), false, raw);
    }
});

test("percent-escaped slugs such as apostrophes remain valid", () => {
    const url = "https://tenor.com/view/you-wouldn%27t-gif-11554142448863112842";
    assert.equal(normalizeTenorViewUrl(url), url);
    assert.ok(isValidTenorViewUrl(url));
});

test("every built-in GIF URL passes validation unchanged", async () => {
    const { APPROVED_RUST_GIF_VIEW_URLS } = await import("./rustGifAllowlist.js");
    for (const url of APPROVED_RUST_GIF_VIEW_URLS) {
        assert.equal(normalizeTenorViewUrl(url), url);
        assert.ok(isValidTenorViewUrl(url), url);
    }
});

test("decodeHtmlEntities decodes ampersands and leaves other text alone", () => {
    assert.equal(decodeHtmlEntities("a&amp;b&amp;c"), "a&b&c");
    assert.equal(decodeHtmlEntities("plain text"), "plain text");
});
