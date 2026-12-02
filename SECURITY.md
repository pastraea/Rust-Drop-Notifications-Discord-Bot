# Security Policy

## Supported Versions

Security fixes are released for the latest minor version only. Please upgrade before reporting an issue.

| Version | Supported |
| --- | --- |
| 0.4.5 and later 0.4.x | Yes |
| 0.4.1 to 0.4.4 | No (any server member can change server-wide settings and make announcements ping `@everyone`; upgrade) |
| 0.4.0 and earlier | No (0.4.0 and earlier bundle an `undici` release with known advisories; upgrade) |

## Reporting a Vulnerability

Please do not open public issues for security vulnerabilities.

Report privately with **Report a vulnerability** on the repository's [Security tab](https://github.com/pastraea/Rust-Drop-Notifications-Discord-Bot/security) (GitHub private vulnerability reporting), or email the maintainer listed in the repository profile. Include:

- Affected component and version
- Reproduction steps
- Impact assessment
- Any proposed mitigation

Never include a real `.env`, bot token, or database in a report. Redact secrets from logs. If you believe a bot token has been exposed, reset it immediately in the Discord Developer Portal.

## Response Targets

- Initial triage response: within 5 business days
- Confirmation and next steps: within 10 business days
- Public disclosure: after fix release or coordinated disclosure date

## Scope Notes

- This project depends on third-party APIs and libraries.
- Dependency updates are proposed weekly by Dependabot (grouped by minor/patch) and reviewed before release. CI runs `npm audit --omit=dev --audit-level=high` on every push to `main` and pull request, and the release workflow repeats it before publishing, so a high-severity advisory in a runtime dependency blocks a release. Advisories in development-only tooling are reviewed at release time; none are open as of 0.4.5, and that tooling does not ship with the bot.
- The Windows setup EXE is currently unsigned. Automatic updates (opt-in) verify the release asset URL, size, and GitHub-published SHA-256 digest over HTTPS; this does not protect against a compromised repository or maintainer account.
- Installation and automatic updates check the ffmpeg binary that `ffmpeg-static` downloads against the SHA-256 GitHub publishes for that release, and stop if it does not match. The rest of the dependency tree is verified by npm's lockfile integrity hashes.
- The release workflow builds and validates the EXE in a job with read-only repository access; a separate job, which runs no repository or npm code, holds the only write permission and publishes it. All GitHub Actions are pinned to commit SHAs, which Dependabot keeps current. Because automatic updates trust whatever the repository publishes, protect the maintainer account with two-factor authentication (preferably a hardware security key). Repository rules require pull requests with passing CI for `main`, allow only the maintainer to create `v*` tags, and prevent published tags from being moved or deleted.
- Dependabot security alerts and updates, secret scanning with push protection, and CodeQL analysis of the TypeScript and workflow code are enabled. Workflows must pin actions to commit SHAs.
- Server-wide commands (`/setchannel`, `/closingphrase`, `/gifs mode`, `/checkdrops`) require the Manage Server permission. Announcements never ping `@everyone`, `@here`, or roles, and custom GIF links must be plain Tenor view URLs.
- Configuration (`.env`) and recovery backups can contain secrets. See [docs/data-privacy.md](docs/data-privacy.md).
