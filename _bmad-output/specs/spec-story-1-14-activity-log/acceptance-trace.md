# Acceptance trace: story 1.14 criteria to capabilities and specs

The 18 criteria of story 1.14 (epics draft 0.7, "### Story 1.14: Activity log"), numbered in the story's order: 10 Core, 5 Refusals and edge cases, 2 Limits and values, 1 Access and restore. Each has the capability whose `success` proves it and the **one** spec that owns it; other specs supply building-block tests under "Supporting". The criteria are shortened; the story's wording governs. "Where checked": S = server test in Cloudflare's runtime (`server-tests/`), U = unit test (`tests/`, `node --test`), B = browser test in Chromium and WebKit iPhone (`browser-tests/`), D = deployed run.

Specs, in build order: 1 `1-the-log-and-its-read`; 2 `2-sign-in-set-up-and-recovery-events`; 3 `3-account-credential-link-and-project-events`; 4 `4-the-activity-page`; 5 `5-the-csv-export`; 6 `6-the-export-on-cloudflare`.

| # | Criterion (shortened) | Capability | Owner | Supporting | Where checked | Decisions |
|---|---|---|---|---|---|---|
| 1 | Administration's list gains Activity: time, actor, what changed, detail, newest first | CAP-4 | 4 | 1 (order, read), 2, 3 (entries) | B, S | D-8, D-9, D-10 |
| 2 | Sign-in events: sign-in, failed sign-in including a failed second step, sign-out, sign out everywhere | CAP-2 | 2 | 3 (an administrator's sign out everywhere) | S | D-2, D-3 |
| 3 | Credential events: password change and reset, recovery codes renewed, two-step on, off, reset, required, no longer required | CAP-3 | 3 | | S | D-2 |
| 4 | Invitation and link events: invitation issued, accepted, cancelled; reset link issued, cancelled | CAP-3 | 3 | 2 (accepted) | S | D-2 |
| 5 | Account and project events: set-up completed, email changes, role and membership changes, deactivation and reactivation, project creation | CAP-3 | 3 | 2 (set-up completed) | S | D-2, D-6 |
| 6 | The administrator recovery code's issue (from the host, with the account it names) and use each add an entry | CAP-2 | 2 | | S | D-12 |
| 7 | A failed sign-in records the network address, and the email only when it matches an account (CA-32) | CAP-2 | 2 | | S | D-3, D-5 |
| 8 | Matching no account: "unknown address", the text entered not stored (CA-32) | CAP-2 | 2 | 4 (shown) | S, B | D-3 |
| 9 | Failed sign-ins and administrative changes each marked by an icon and a label | CAP-4 | 4 | 1 (`marksOf`) | B, U | D-7 |
| 10 | Filter by person, kind and date; export the filtered log as CSV (CA-31) | CAP-5 | 5 | 1 (server filters), 4 (filter form) | B, S, U | D-8, D-9, D-11 |
| 11 | No entry holds a password, token, code or link: sign in, invite, reset, fail a sign-in, search the stored log for each secret | CAP-6 | 3 | 1 (detail schemas) | S | D-1, D-15 |
| 12 | No page or server function edits or removes an entry | CAP-1 | 1 | 2 (D-4's closed entry) | U, S | D-4, D-14 |
| 13 | A standard user cannot open Activity or call its functions | CAP-1 | 1 | 4 (the page's text) | S, B | D-8 |
| 14 | Failed sign-ins from one network address within one minute are one entry with a count (CA-56) | CAP-2 | 2 | 1 (`recordFailure`) | S | D-4 |
| 15 | A CSV cell beginning `=`, `+`, `-` or `@` gets an apostrophe (CA-56) | CAP-5 | 5 | | U, B | D-11 |
| 16 | Never removed by age: an entry dated years back is listed and exported | CAP-1 | 5 | 1 (listed) | S, U | D-16 |
| 17 | The export is paged, and 100,000 entries export on a deployed Cloudflare test installation (CA-56) | CAP-7 | 6 | 5 (paging) | D | D-11, D-17 |
| 18 | A revision restore leaves the log unchanged | CAP-1 | 1 | | statement (no revision restore exists yet) | D-16 |

## Owners by spec

- Spec 1: criteria 12, 13, 18.
- Spec 2: criteria 2, 6, 7, 8, 14.
- Spec 3: criteria 3, 4, 5, 11.
- Spec 4: criteria 1, 9.
- Spec 5: criteria 10, 15, 16.
- Spec 6: criterion 17.

## Deferred items taken

Each "Taken" row of `deferred-intake.md` names its spec; the spec lists it under its acceptance criteria as "Deferred I‹n›".
