/**
 * Small Tenor URL helpers shared by the command handlers and the reminder service.
 */

/** Longest Tenor view URL accepted. Real view URLs are far shorter; the cap keeps stored and posted text bounded. */
export const MAX_TENOR_VIEW_URL_LENGTH = 512;

/**
 * A complete Tenor view URL and nothing else: one path segment of letters, digits, hyphens, and percent-escapes.
 * Anchored at both ends so trailing text (spaces, mentions, other links) can never ride along with a valid prefix.
 */
const TENOR_VIEW_URL_REGEX = /^https:\/\/tenor\.com\/view\/(?:[a-z0-9-]|%[0-9a-f]{2})+$/i;

/**
 * Normalizes a Tenor view URL to `https://tenor.com/view/<slug>`: trims whitespace, repairs a doubled protocol,
 * accepts `www.tenor.com`, and drops any query string, fragment, or trailing slash. Input that is not an https
 * Tenor URL is returned trimmed but otherwise unchanged, so `isValidTenorViewUrl` rejects it.
 */
export function normalizeTenorViewUrl(url: string): string {
    const repaired = url.trim().replace(/^https:\/\/https:\/\//i, "https://");
    let parsed: URL;
    try {
        parsed = new URL(repaired);
    } catch {
        return repaired;
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return repaired;
    if (host !== "tenor.com" && host !== "www.tenor.com") return repaired;

    // The URL parser percent-encodes spaces and other unsafe characters and resolves dot segments, so anything
    // smuggled after the slug ends up as part of the path, where the validator rejects it.
    return `https://tenor.com${parsed.pathname.replace(/\/+$/, "")}`;
}

/** Validates that a URL is exactly a Tenor view URL (no extra text, credentials, port, query, or fragment). */
export function isValidTenorViewUrl(url: string): boolean {
    return url.length <= MAX_TENOR_VIEW_URL_LENGTH && TENOR_VIEW_URL_REGEX.test(url);
}

/** Decodes the HTML entity used in scraped Tenor metadata fields. */
export function decodeHtmlEntities(value: string): string {
    return value.replaceAll("&amp;", "&");
}
