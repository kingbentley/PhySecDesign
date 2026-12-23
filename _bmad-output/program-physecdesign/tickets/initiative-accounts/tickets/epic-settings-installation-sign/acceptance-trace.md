# Acceptance trace: story 1.15 criteria to capabilities and specs

The 18 criteria of story 1.15 (epics draft 0.7, "### Story 1.15: Settings: installation, sign-in and maps", 632–664), numbered in the story's order: 11 Core, 2 Refusals and edge cases, 4 Limits and values, 1 Access and restore. Each has the capability whose `success` proves it and the **one** spec that owns it; other specs supply building-block tests under "Supporting", and each names the criterion in its own Acceptance lines. The criteria are shortened; the story's wording governs. "Where checked": S = server test in Cloudflare's runtime (`server-tests/`), U = unit test (`tests/`, `node --test`), B = browser test in desktop Chromium and WebKit iPhone (`browser-tests/`).

Specs, in build order: 1 `1-shared-rules-storage-and-read`; 2 `2-installation-group`; 3 `3-sign-in-group`; 4 `4-projects-by-standard-users`; 5 `5-maps-key`; 6 `6-the-settings-page`.

| # | Group | Criterion (shortened) | Capability | Owner | Supporting | Where checked | Decisions |
|---|---|---|---|---|---|---|---|
| 1 | Core | Administration's left-hand list gains Settings, grouped Installation, Sign-in, Maps | CAP-5 | 6 | 1 (the read) | B, U | D-14 |
| 2 | Core | Each group saves on its own and says what changed | CAP-5 | 6 | 2, 3, 5 (each save answers its changes; another group's version unchanged) | B, S | D-2, D-12, D-14 |
| 3 | Core | Installation holds the name; a changed name shows on the sign-in page | CAP-1 | 6 | 2 (the save; the session read answers it) | B, S | D-3 |
| 4 | Core | The public address, recorded at set-up from the set-up page's address, changeable here (CA-57) | CAP-1 | 2 | 1 (read answers set-up's value) | S | D-3, D-4 |
| 5 | Core | Sign-in holds the idle period, the invitation life and whether standard users may create projects | CAP-2 | 3 | 6 (the form) | S, B | D-5, D-6, D-7 |
| 6 | Core | A changed session period applies to existing sessions on their next request (CA-34) | CAP-2 | 3 | | S | D-5 |
| 7 | Core | A changed invitation life applies to invitations issued afterwards (CA-34) | CAP-2 | 3 | | S | D-6 |
| 8 | Core | When allowed, a standard user sees Create project, creates one, becomes its Editor and cannot add members | CAP-3 | 4 | 3 (the setting saved) | S, B | D-7, D-8 |
| 9 | Core | Maps holds optional provider keys, stored encrypted with story 1.5's deployment key | CAP-4 | 5 | 6 (the form) | S | D-9 |
| 10 | Core | A saved secret is shown only as its last characters, never again in full (CA-35) | CAP-4 | 5 | 6 (shown) | S, B | D-10 |
| 11 | Core | Each change is logged with the earlier and new value; a secret only as changed | CAP-6 | 5 | 1 (kinds, words), 2, 3 (their entries), 6 (seen in Activity) | S, U, B | D-11, D-15 |
| 12 | Refusals | A value outside a setting's bounds is refused with the bounds shown | CAP-5 | 6 | 1 (shared bounds), 2, 3, 5 (server refusals) | B, S, U | D-13 |
| 13 | Refusals | Turning creation off again leaves members of projects already created (CA-36) | CAP-3 | 4 | | S | D-8 |
| 14 | Limits | The session period accepts 15 minutes to 30 days (CA-33) | CAP-2 | 3 | 1 (bounds and units) | S, U | D-5 |
| 15 | Limits | The invitation life accepts 1 to 30 days (CA-33) | CAP-2 | 3 | 1 (bounds) | S, U | D-6 |
| 16 | Limits | A saved secret shows its last 4 characters (CA-35) | CAP-4 | 5 | 6 (shown) | S, B | D-10 |
| 17 | Limits | Maps states beside the Google key that it is visible in signed-in users' browsers (CA-37) | CAP-5 | 6 | | B | D-9, D-18 |
| 18 | Access and restore | A revision restore leaves settings unchanged | CAP-1 | 1 | | statement (no revision restore exists; story 4.2 tests it; evidence deferred, limit 12) | D-16, D-17 |

## Owners by spec

- Spec 1: criterion 18.
- Spec 2: criterion 4.
- Spec 3: criteria 5, 6, 7, 14, 15.
- Spec 4: criteria 8, 13.
- Spec 5: criteria 9, 10, 11, 16.
- Spec 6: criteria 1, 2, 3, 12, 17.

## Criteria that are ambiguous, contradict a ruling, or cannot be met as written

- **Criterion 4, "recorded at set-up from the address the set-up page was opened on".** Built by story 1.2 (`handlers.ts` 471) and tested there; this story reads it and makes it changeable. D-4 makes a new address Settings accepts stricter than the one set-up records. CA-57's row in `epics.md` (5326) names story 1.17, though story 1.15's criterion 4 carries it.
- **Criterion 9, "optional provider keys" (plural).** Only Google needs a key today; D-9 offers that one.
- **Criterion 10, "never again in full".** No route answers the key; story 2.7 must deliver it to browsers, which is CA-37's stated exception (D-9, D-10, limit 7).
- **Criterion 11, "each change … with the earlier and new value".** Read as one entry per changed setting (D-11).
- **Criterion 17.** The notice states story 2.7's behaviour before the key is delivered (D-18, limit 7).
- **Criterion 18.** No revision restore exists yet: met by statement, and story 4.2 tests it (D-16, D-17).

## Capabilities with no criterion of their own

- **CAP-7** (deferred items met and recorded): from Kevin's rule of 2026-12-04, not from the story.

## Deferred items taken

Each "Taken" or "Taken in part" row of `deferred-intake.md` names its spec; the spec lists it under its acceptance criteria as "Deferred I‹n›".
