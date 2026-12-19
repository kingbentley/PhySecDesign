---
title: 'Story 1.18, spec 2: SMTP settings in the store'
type: 'feature'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 16 and 17.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The Email group can hold only a service, a sender and an API key.

**Approach:** `smtp` as a third service with its own details, the password as a settings secret tied to its server, a defined state for an unknown service, and the host's kind in the settings read. Builds to D-7, D-8, D-13, D-14, D-15.

## Boundaries & Constraints

**Always:**
- `shared/email.ts`: the service `smtp`, named "SMTP server"; the fields with one rule each. Host: trimmed, lower-cased, a DNS name (an international one stored as punycode) of at most 253 characters, or an IPv4 or IPv6 number; no scheme, port, path, user or space. Port: a whole number, 1 to 65535. Encryption: `tls` or `starttls`. User name: 1 to 256 characters after trimming, no control character. Password: 8 to 256 characters after trimming, none of the characters `messages.ts` does not show (control, formatting, line separators).
- `settingsEmailInput` stays one object. For `smtp`: sender and the four details are required, `password` optional, `key` refused; for the others the reverse; for off nothing. A refusal names the field and never repeats a value.
- `email_smtp` (one row), written only by `EmailStore`. `save` keeps 1.17's order: version; the public address rule; the needed secret (first save, another service, or another host, port or user name); the key guard's refusal; whether anything changed. One step writes `email_settings`, `email_smtp`, the secret and the entries. Every save deletes each `email_` secret, and the `email_smtp` row, that does not belong to the new choice, whatever was stored before (D-14). Removing a secret this version can name is a change, as now: an entry, an item in `changes`, a raised version. One it cannot name, and a leftover `email_smtp` row, are deleted by SQL in the same step with neither, since the log and the reply refuse unknown names; they alone do not make a save a change.
- `settingsEmailReply.changes` allows 7, in this order: service, sender, server, encryption, user name, the secret removed, the secret saved. The router checks the reply after the save is committed, so a lower limit would answer `internal_error` for a save that was made.
- Associated data: `settings:email_smtp_password:` followed by the host, port and user name in a form where no two different triples give the same text (JSON of the three). It comes from the checked input when saving and from the stored row when reading.
- `savedSecretState` for this secret has no `last4` (D-7 (a)); the table's column holds an empty text. The two keys' states are unchanged.
- The group's reply gains `smtp` (host, port, encryption, user name, or null) and the password's state; the read gains `host` (`cloudflare`, `selfhost` or null) from `HOST_KIND` (`server/env.ts`), set as a plain value in both host configurations.
- D-14: a stored service not in the list is read as `unknown` in the store's one `row()`, with its version and without its mark, so that every user of `workingAt` sees email off (`brownfield.md` section 2). The test is refused `email_off`. A save of Off or of a known service works from there, with the public address check as from Off; the change's earlier value is `unknown`, which the log and the reply allow only there.
- Until build 3, nothing can be sent by `smtp`: the test is refused `email_off`.
- `sender.ts` keeps its map for the HTTP services' own type. The page's list leaves `smtp` out until build 6, with a test that it is absent.
- Activity: `setting_changed` gains the server (host and port as one value), the encryption and the user name; `setting_secret_changed` gains the password. Texts from `wording.md`.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Answer, log or store any character of the password.
- Keep a password for another host, port or user name.
- Let a rule or a stored value depend on `HOST_KIND`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| First save | all details | version raised; six changes and six entries, in the order above; the reply without the password |
| Kept password (17) | the same host, port and user; a new sender; then another encryption | kept, and still decrypts |
| Another host, port or user name, each alone (17) | without a password | `invalid_input`, `password`; nothing written |
| Rows mixed up (17) | the password's row beside another host | does not decrypt: 1.17's D-12 rule for an unreadable key |
| SMTP to Resend, Resend to SMTP, either to Off | each, through the real route | 200; seven changes from Resend to SMTP; only the new one's secret and details remain |
| A leftover password | Resend stored beside an SMTP row and password | the next save deletes both, also one that sends the same details |
| A secret with an unknown name | `email_later_secret` beside an unknown service; then Off | saved; the secret gone; no entry and no change names it |
| Order of checks (16) | stale version with everything else wrong, and so on down | the first refusal in the order; nothing written |
| Deployment key missing or different | with a password; without one | refused; works |
| Nothing changed | the same details, no password | no entry, the same version; email still working |
| Unknown service | a row naming `later-service` | the read answers; the other groups save; Off and a service save, logged from "Unknown service"; the signed-out read, a notice, "Email it", the test and the job all behave as with email off |
| Fields | `https://mail.example.test`, `mail.example.test:465`, a space, port 0, 65536 and 1.5, a 7- and a 257-character password, a password with a zero-width joiner, a line break | refused by field |
| Access | a standard user, a signed-out caller, another account's page, another origin | 1.17's refusals |

## Code Map

`shared/email.ts`, `shared/settings.ts`, `shared/activity.ts`, `shared/routes.ts`; `server/installation/emailStore.ts`, `settingsStore.ts`, `Installation.ts`; `server/api/handlers.ts`; `server/env.ts`, `server/email/sender.ts` (types); `src/admin/SettingsPage.jsx` (the list only); `deploy/cloudflare/wrangler.jsonc`, `deploy/selfhost/config.capnp` (`HOST_KIND` only); new `server-tests/email-smtp-settings.test.ts`; the tests of `brownfield.md` section 4. The page compiles and shows what it did; it offers no SMTP.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost` (both configurations changed), and `browser-tests/email.spec.mjs` and `settings.spec.mjs` in both projects.

**Done:** every row passes; the Settings page behaves as before. Each change to an earlier test is listed in the build record with its reason.
