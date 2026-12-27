# Acceptance trace: story 1.14 criteria to capabilities and specs

The 18 criteria of story 1.14 (epics draft 0.7, "### Story 1.14: Activity log"), numbered in the story's order: 10 Core, 5 Refusals and edge cases, 2 Limits and values, 1 Access and restore. Each has the capability whose `success` proves it and the **one** spec that owns it; other specs supply building-block tests under "Supporting", and each names the criterion in its own Acceptance lines. The criteria are shortened; the story's wording governs. "Where checked": S = server test in Cloudflare's runtime (`server-tests/`), U = unit test (`tests/`, `node --test`), B = browser test in Chromium and WebKit iPhone (`browser-tests/`), D = deployed run.

Specs, in build order: 1 `1-the-log-and-its-read`; 2 `2-sign-in-events`; 2b `2b-set-up-acceptance-and-recovery-events`; 3 `3-own-account-two-step-and-reset-link-events`; 3b `3b-administration-and-project-events`; 3c `3c-no-secret-in-the-log`; 4 `4-the-activity-page`; 5 `5-the-csv-export`; 6 `6-the-export-on-cloudflare`.

| # | Group | Criterion (shortened) | Capability | Owner | Supporting | Where checked | Decisions |
|---|---|---|---|---|---|---|---|
| 1 | Core | Administration's list gains Activity: time, actor, what changed, detail, newest first | CAP-4 | 4 | 1 (order, read), 2, 2b, 3, 3b (entries) | B, S | D-8, D-9, D-10 |
| 2 | Core | Sign-in events: sign-in, failed sign-in including a failed second step, sign-out, sign out everywhere | CAP-2 | 2 | 3b (an administrator's sign out everywhere) | S | D-2, D-3 |
| 3 | Core | Credential events: password change and reset, recovery codes renewed, two-step on, off, reset, required, no longer required | CAP-3 | 3b | 3 (own changes, a link's use) | S | D-2 |
| 4 | Core | Invitation and link events: invitation issued, accepted, cancelled; reset link issued, cancelled | CAP-3 | 3b | 2b (accepted) | S | D-2 |
| 5 | Core | Account and project events: set-up completed, email changes, role and membership changes, deactivation and reactivation, project creation | CAP-3 | 3b | 2b (set-up completed) | S | D-2, D-6 |
| 6 | Core | The administrator recovery code's issue (from the host, with the account it names) and use each add an entry | CAP-2 | 2b | | S | D-12 |
| 7 | Core | A failed sign-in records the network address, and the email only when it matches an account (CA-32) | CAP-2 | 2 | | S | D-3, D-4, D-5 |
| 8 | Core | Matching no account: "unknown address", the text entered not stored (CA-32) | CAP-2 | 2 | 4 (shown) | S, B | D-3 |
| 9 | Core | Failed sign-ins and administrative changes each marked by an icon and a label | CAP-4 | 4 | 1 (`marksOf`), 3b (the flag) | B, U | D-7 |
| 10 | Core | Filter by person, kind and date; export the filtered log as CSV (CA-31) | CAP-5 | 5 | 1 (server filters), 4 (filter form) | B, S, U | D-8, D-9, D-11 |
| 11 | Refusals | No entry holds a password, token, code or link: sign in, invite, reset, fail a sign-in, search the stored log for each secret | CAP-6 | 3c | 1 (detail schemas) | S | D-1, D-15 |
| 12 | Refusals | No page or server function edits or removes an entry | CAP-1 | 1 | 2 ("Minute boundary") | U, S | D-4, D-14 |
| 13 | Refusals | A standard user cannot open Activity or call its functions | CAP-1 | 1 | 4 (the page's text) | S, B | D-8 |
| 14 | Refusals | Failed sign-ins from one network address within one minute are one entry with a count (CA-56) | CAP-2 | 2 | 1 (`recordFailure`) | S | D-4 |
| 15 | Refusals | A CSV cell beginning `=`, `+`, `-` or `@` gets an apostrophe (CA-56) | CAP-5 | 5 | | U, B | D-11 |
| 16 | Limits | Never removed by age: an entry dated years back is listed and exported | CAP-5 | 5 | 1 (listed) | S, U | D-16 |
| 17 | Limits | The export is paged, and 100,000 entries export on a deployed Cloudflare test installation (CA-56) | CAP-7 | 6 | 5 (paging) | D | D-11, D-17 |
| 18 | Access and restore | A revision restore leaves the log unchanged | CAP-1 | 1 | | statement (no revision restore exists yet; story 4.2 tests it) | D-16, D-20 |

## Owners by spec

- Spec 1: criteria 12, 13, 18.
- Spec 2: criteria 2, 7, 8, 14.
- Spec 2b: criterion 6.
- Spec 3: none (supports 1 and 3).
- Spec 3b: criteria 3, 4, 5.
- Spec 3c: criterion 11.
- Spec 4: criteria 1, 9.
- Spec 5: criteria 10, 15, 16.
- Spec 6: criterion 17.

## Criteria that are ambiguous, contradict a ruling, or cannot be met as written

- **Criterion 12 against CA-56 (criterion 14).** A count "within one minute" needs a count that grows. D-4 reads criterion 12 as: no entry's content is edited and none is removed; a failure entry's count, last time, reason counts and account rows grow only during its own minute (Kevin's).
- **Criterion 6, "the issue is recorded as made from the host".** The command cannot reach the installation, so the issue is recorded when the installation first sees the new code (D-12, limit 6; Kevin's).
- **Criterion 7, "the network address".** Recorded as the counting key, an IPv6 address by its /64 (D-5; Kevin's).
- **Criterion 8, "unknown address".** Means an unknown email address; shown in the failure entry's detail, with the network address as Who (D-4, D-6).
- **Criterion 17.** Needs Kevin's Cloudflare test account and a build that adds a seed route (D-17; Kevin's).
- **Criterion 18.** No revision restore exists yet: met by statement, and story 4.2 tests it (D-16, D-20).

## Capabilities with no criterion of their own

- **CAP-8** (deferred items met and recorded): from Kevin's rule of 2026-12-04, not from the story.

## Deferred items taken

Each "Taken" row of `deferred-intake.md` names its spec; the spec lists it under its acceptance criteria as "Deferred I‹n›".
