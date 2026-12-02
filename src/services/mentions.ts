import type { MessageMentionOptions } from "discord.js";

/**
 * Mention safety shared by every message the bot sends.
 *
 * Announcements deliberately mention opted-in users with `<@id>`, but must never ping @everyone, @here, or roles,
 * whatever text ends up in them (provider campaign titles, channel names, stored GIF links).
 */

/** Allows user mentions only. Used as the client default and passed explicitly on channel announcements. */
export const SAFE_ALLOWED_MENTIONS: MessageMentionOptions = { parse: ["users"], repliedUser: false };

const ZERO_WIDTH_SPACE = "​";

/**
 * Makes third-party text inert as a mention by inserting a zero-width space after each `@`. The text looks the same,
 * but `@everyone`, `@here`, `<@id>`, and `<@&id>` no longer parse as mentions.
 */
export function neutralizeMentions(text: string): string {
    return text.replaceAll("@", `@${ZERO_WIDTH_SPACE}`);
}

/**
 * Twitch logins and Kick slugs: letters, digits, underscores, and hyphens. Channel names are placed in profile URLs
 * in announcements, so anything else (spaces, markdown, mentions) is dropped rather than posted.
 */
export function isSafeChannelName(name: string): boolean {
    return /^[A-Za-z0-9_-]{1,64}$/.test(name);
}
