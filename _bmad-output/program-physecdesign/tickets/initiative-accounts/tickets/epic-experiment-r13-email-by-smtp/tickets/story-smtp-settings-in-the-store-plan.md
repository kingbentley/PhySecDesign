---
ticket: 2
title: 'Story 1.18, spec 2: SMTP settings in the store'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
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

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost` (both configurations changed), and `browser-tests/email.spec.mjs` and `settings.spec.mjs` in both projects.

**Done:** every row passes; the Settings page behaves as before. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 12 findings), Edge Case Hunter (E, 5), Verification Gap (V, 2 gaps and 2 others). None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | A user name can itself be a secret: some services take one token as both user name and password, which is then stored in clear, answered to administrators and logged | medium | True of the code; the spec treats the user name as a setting. That such services exist was not looked up in this build | rejected here (the fix is in the spec); question 1 of the build record |
| B2 | The user name accepts invisible and direction-changing characters | low | True; the spec refuses control characters only. Shown to administrators alone | rejected here (the fix is in the spec); question 2 of the build record |
| B3, E1, V3 | With `smtp` or an unknown service stored, the page's list shows "Off", and Off cannot be chosen at once | low | True. Reachable only through the API or a later version's data; build 6's spec has the state, and nothing is merged before it | rejected; note for build 6 |
| E2 | From that state a typed key is sent with the stored service, and refused | low | The same state | rejected; note for build 6 |
| B4, E3, V4 | The page's "Saved" line says nothing of the four new changes | low | The same; the sentences are build 6's, as `wording.md` says | rejected; note for build 6 |
| E4 | The test button is offered for `smtp` and an unknown service, and answers `email_off` | low | The same; the spec rules the refusal | rejected; note for build 6 |
| B5 | An `email_smtp` row this version cannot read is logged as "None" when replaced, and not at all when removed | low | True. Only a later version's data or damage leads there; the log cannot hold a value it does not know | rejected |
| B6, E5 | `workingAt` would answer true for an `smtp` row with a mark, while nothing can be sent | low | Nothing in this build sets the mark: the test is refused. The matrix row "Nothing changed" wants such a row to stay working | rejected; build 3 makes it true |
| B7 | The route summaries still speak of "last 4 characters" for every secret | low | True; the text is `wording.md`'s additions joined to 1.17's | rejected here (wording); question 3 of the build record |
| B8 | That a new form of encryption keeps the password is not said | false | The head of `emailStore.ts` names the host, port and user name as all that a password is tied to, and a test holds it | rejected |
| B9, V1 | The host's rule was tested under Node only, whose URL parser differs: the runtime takes `xn--a.test`, Node refuses it | medium | V1 ran both. A malformed international name is harmless (no such host is found), but the tests said otherwise | patch: one list of hosts, run in both; the differing one is left out and said so |
| B9, V2 | That a self-hosted installation answers `selfhost` was checked only as text | medium | `smoke.mjs` read no settings. `acceptance-trace.md` gives the check to build 5, but it is one request here | patch |
| B10 | The log search lacks the password's ciphertext, and no refused save with a password | low | The triggers capture every ciphertext; the named one is missing beside the two keys'. A refused save writes nothing, as the new tests show | patch: the ciphertext; the rest rejected |
| B11 | A new password-like secret would keep its last 4 characters unless two lines are changed | low | No such secret exists | rejected |
| B12 | Deleting secrets of unknown name is recorded nowhere | low | D-14 and the spec rule it so | rejected |

## Build Record

Building on branch `claude/story-1-18-build-2-f08958`, from `story/1.18` at `b5fc729` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

### A ruling that changes this spec

**An IPv6 number is refused as the host.** The product owner, 2026-12-19: asked "Shall I start build 2 with IPv6 numbers refused as the mail server?", they answered "Start build 2". The runtime cannot check a certificate against such a number, so every send would fail (build 1b). This replaces "or an IPv4 or IPv6 number" under Always. It is the ordinary refusal of the field `host`; `wording.md`'s "Host not valid" is its text, and no text is added.

### Notes for the implementer

How this session reads the points the spec leaves open:

- **Names.** The input's, the `smtp` object's and the refusals' fields are `host`, `port`, `encryption`, `user`, `password`, as `SmtpDetails` in `server/email/smtp.ts`. The password's state in the group's reply is `password`. The settings are `email_smtp_server` (one value: `{ host, port }` or null), `email_smtp_encryption`, `email_smtp_user`; the secret is `email_smtp_password`. The earlier value of each is null ("None") where the stored service is not `smtp`, also beside a leftover row.
- **Host.** Any colon, bracket, `%`, `/`, `?`, `#`, `@`, `\`, white space or control character is refused before the text is parsed, so a URL parser cannot decode or drop it. Also refused: an empty label, a trailing dot, a label over 63 characters or starting or ending with a hyphen, an underscore, and a number written otherwise than as four decimal parts (`127.1`, `0x7f000001`, `2130706433`). One label (`localhost`) is allowed.
- **User name and password.** Characters are counted as the product counts them (`characterCount`). A lone surrogate is refused in both: it would be stored as another character. A test shows that the password's rule refuses what `cleaned` in `messages.ts` would change.
- **The stored row.** An `email_smtp` row that is missing or that this version cannot read (an encryption it does not know, say) beside the service `smtp` is answered as `smtp: null`; the settings read never fails for it, and a save then needs the password. The same care for an unknown service's sender: one this version's reply would refuse is answered as null.
- **Reading the password.** `EmailDetails`, `readDetails` and `deliver` keep their HTTP shape until build 3: `readDetails` answers null for `smtp` and for `unknown`, and `detailsAt` refuses both `email_off` after its version check. One further method of `EmailStore` reads the stored row and the secret together and decrypts the password with the associated data made from the row, with 1.17's D-12 rule; only tests call it until build 3 folds it in. One function makes the associated data for both directions.
- **`host` of the read** is a field of the whole reply, filled in by the Worker's handler from its `env`. A value that is neither word is null. `HOST_KIND` is a plain variable, not a secret.
- **The page** keeps its own list of choices from one constant or filter that leaves out `smtp`, tested. Its texts for `smtp` and for an unknown service are build 6's.
- **The name "Unknown service"** comes from `wording.md`.
- **An installation made before this build:** a test opens storage that has every table of before and no `email_smtp`, with a saved Resend key; the settings read, a kept key that still decrypts, and a save to SMTP work, and no earlier table changed shape.
- **Comments** at the heads of the files touched are brought up to date, the route summaries from `wording.md`.

Rules for this build: user names, passwords and keys are made up at run time; nothing made so is printed, also not by a failing check (compare booleans). Hosts in tests are `localhost`, `127.0.0.x` or names ending `.invalid` or `.test`; addresses end `.test` or `.invalid`. No connection to anything but this machine. No Wrangler deploy or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Add no visible text that `wording.md` does not hold. Run the new tests and see them fail before writing the code, and report how they failed. Run the affected test files, `npm run typecheck` and `npm test` while working, and `npm run test:server` once at the end; the building session runs every check again, the browser files included.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`, with no effort named; the three reviewers were asked for on `opus` at medium effort. All four reported Opus 5.5, and none could see its effort level. The two Cloudflare skills were not used by the building session, and no subagent mentioned them. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (as the implementer reported): the 24 new server tests and the changed unit tests failed before the code. Most got 400 `invalid_input` on `service`; the others met the missing table, the missing rules, a 500 on an unknown service, or no `host`.
- **Checks** in `site-studio/`, run by the building session on the final code: `npm run typecheck` clean; `npm test` 1,351 passed; `npm run test:server` 100 files, 1,984 passed; `npm run build` and `npm run smoke:selfhost` passed. `email.spec.mjs` and `settings.spec.mjs`, 90 passed in both projects, were run before the review's fixes, which changed no product code.
- **One failure on the way:** the first run of the server tests had one, "Test timed out in 5000ms", in `invitation-page-text.test.ts` ("sends the secret only in a JSON body…"), while the three reviewers were running. This build does not touch that file. The next whole run passed; the cause was not looked into.
- **No secret shown:** `email-smtp-settings.test.ts` fails on any console line holding a made-up password, user name, key, ciphertext or the host, and searches the save's reply, the read and Activity for any 8 characters of the password, its last 4 and its ciphertext; `activity-secrets.test.ts` searches both log tables and every reply of its flow. A search of the final logs found no made-up user name, sign-in command, private key or ciphertext.
- **An earlier installation:** "An installation made before this build" drops `email_smtp`, restarts the object, reads, keeps the key, saves SMTP, and compares every earlier table's definition.
- **Earlier tests changed:** `email-rules`, `settings-rules`, `email-settings`, `settings-store` (exact lists, reply shapes, the limit of 7, the summaries; where `smtp` stood for an unknown service, another name does); `activity-describe` (new cases; `unknown` refused as a new value); `settings-client` (the three names each, not the one source line); `email-send` (type names); `host-config` (`HOST_KIND`; no network in the self-hosted active text); `activity-secrets` (the table, the password's flow; the empty `last4` is not searched for, since an empty text is in everything). Not on `brownfield.md`'s list: `outgoing-requests`, whose sweep over `host:` values also accepts `cloudflare` and `selfhost`, the read's own words.
- **Beyond the code map:** `settingsClient.js` (`offeredEmailServices`, the page's list) and `deploy/selfhost/smoke.mjs` (V2).
- **Also refused in a host:** characters a URL parser would silently drop, but for the two joiners some names need.

**For a ruling:**
1. **A user name that is itself a secret (B1).** Some mail services are said to take one token as both user name and password. It would stand in clear in Settings, in the backup and for good in Activity. Recommended: refuse a password equal to the user name, with a new line of wording; such a service is then used through its HTTP form, where it has one. Nothing prevents it now.
2. **Invisible characters in a user name (B2).** Recommended: refuse what the password refuses; "User name not valid" serves.
3. **The two route summaries (B7)** say that each secret's last 4 characters are answered. Recommended: add "a password without them". The texts are as `wording.md` gives them.

**For later builds:**
- Build 3: `readSmtpDetails` reads and decrypts; fold it into `readDetails`, and let `detailsAt` accept `smtp`. `workingAt` already takes a mark on an `smtp` row.
- Build 5: the smoke test now checks that a self-hosted installation answers `selfhost`.
- Build 6: until then, with `smtp` or an unknown service stored, the page's list has no such choice and by the code shows "Off" (not looked at in a browser), Off cannot be chosen at once, the state line reads "not in use yet", the test button answers `email_off`, and "Saved" names none of the four new changes. `offeredEmailServices` is what to remove.

**Not shown:** anything on a deployed Cloudflare installation; Linux; any sending by SMTP.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Checked by reading the report and the whole diff of `f42b572` under `server/`, `shared/` and `src/` line by line; the tests, the two host configurations and the smoke script were read by their list only. The session's checks were not run again (the merged tree equals the tested tree).

- The build: accepted. The password's ciphertext is tied to its host, port and user name; no character of it is stored in clear, answered or logged; a kept password needs the same service, host, port and user name; one new table and no changed one.
- Question 1 (a password equal to the user name): put to the product owner with the recommendation to refuse it and a proposed line of wording. Postmark's SMTP form is one service that uses one token for both.
- Question 2 (invisible characters in a user name): ruled, refuse them as the password's rule does, with the existing "User name not valid" text. Build 3 makes the change with its tests. The product owner was told and can overrule it.
- Question 3 (two route summaries that say every secret's last 4 characters are answered): ruled, correct them so that they say a password is answered without them. A statement of fact about the API, not new page wording. Build 3 makes the change.
- The server test that timed out once (`invitation-page-text.test.ts`, 5 seconds, while three reviewers ran): taken as load, as on story 1.17; it passed on the next whole run. Not investigated.
- The review's fixes and rejections: accepted as the log gives them. The fixes were not reviewed a second time.
- Leftover note 1: to build 3's brief. Note 2: to build 5's brief. Note 3 (the page with SMTP or an unknown service stored, reachable until build 6 only by a direct API call): to build 6's brief.
- My own note, for the whole-story review: a password is trimmed when saved, so one that really begins or ends with a space cannot be used.
- Not verified: Cloudflare, Linux and CI; nothing has been sent by SMTP from these settings.
