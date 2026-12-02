# Story 1.9: deferred-work intake

Every piece of deferred work found for story 1.9, with a verdict. Verdicts were ruled with the decisions they cite on 2026-12-02; the dated lines are in `deferred-work.md` as dated updates on each entry and under "Deferred from: story 1.9 spec rulings (2026-12-02)" (CAP-7). Line numbers are each entry's `- source_spec:` line in `deferred-work.md` as read on 2026-12-02.

## What was searched

- `_bmad-output/implementation-artifacts/deferred-work.md`, all 809 lines: read in full by a sweep for open entries owned by story 1.9 or touching its subjects, then searched entry by entry for `1.9`, `installation role`, `last administrator`, `deactivat`, `inactive`, `sessions ended`, `ends all`, `rename`, `standing rule 1`, `administrator`. `1.9` matches 5 entries (218, 249, 487, 746, 775; 11 lines); the subject terms add 172, 797, 56, 65, 245, 260, 268, 277, 751, 768, all checked (not applicable or closed, below).
- Every earlier spec folder under `_bmad-output/specs/` (stories 1.2 to 1.8: `SPEC.md`, `decisions.md`, `deferred-intake.md`, `review-*.md`, `.memlog.md`, `stories/*.md` build records) for `1.9`: 19 files, 37 lines. Each mention is either one of the entries above or listed under "Found only in spec folders".

Counts: **14 distinct items** (10 entries in `deferred-work.md`, 4 found only in spec folders). **Taken: 12**, **taken in part: 1** (A2), **not applicable: 1** (C3), **deferred again: 0**. 14 further `deferred-work.md` entries checked and judged not applicable are listed last; duplicates of an item are named with it.

## Entries in `deferred-work.md`

| # | Entry (line) | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| A1 | Story 1.4 spec 3, invite panel (249) | A same-account role change is applied by the visibility re-read but untested; when the role drops with the invite panel open, it unmounts without returning focus and keeps its loaded state. Also named by story 1.6's intake row 33 and story 1.8's row 35 (which adds nothing for installation roles) | story 1.9 | **Taken** (D-10): a browser test of the menu gaining and dropping "Invite a person" without a reload; the panel closes, focus returns to the account menu button, its state is dropped (a panel showing a just-made link stays until closed) | 4 |
| A2 | Story 1.6 spec rulings, finding 31 (487) | The account name is saved last write wins on story 1.6's reading of standing rule 1; an administrator's rename makes it a field two people edit. Also in story 1.6's `decisions.md` and `deferred-intake.md`, story 1.7's row 55, story 1.8's row 55 (memberships took a version there) | story 1.9 | **Taken in part** (D-3, Kevin's, ruled 2026-12-02): `users.version` raised by every change of name, role or state, the person's own rename included; story 1.9's changes carry it. Story 1.10 builds the administrator's rename and carries it; the dated line moves the remaining owner to story 1.10 | 1 |
| A3 | Story 1.8 spec rulings, D-7 and D-13 (746) | Mark sessions ended by deactivation so the gate answers `access_changed`; add the last-administrator rule to the source sweep's allow-list. Also story 1.8's `review-spec.md` leftovers (A2, A10) and D-7's note | story 1.9 | **Taken**: kept hashes (D-1) and the gate's answer (D-2); the sweep (D-12): the rule is SQL, needing no entry; `earlyAdmitted`'s entry count goes to 2 | 2 |
| A4 | Story 1.8 spec 3, B4/E1/E2 (775) | The membership add accepts a deactivated account and the members read lists one unmarked. Also story 1.8 spec 3's leftover note 1 | story 1.9 | **Taken** (D-7): add refuses `account_deactivated`; the read gains `active`; rows kept | 3 |
| B1 | `callObject` retries after a bare reset, story 1.1 (3) | Writes are never retried after a bare reset; the deployed proof is outstanding | deployed proof: future work (story 1.2's D-11) | **Taken** (constraint): the three changes without `idempotent`, with "a bare reset is not retried" tests; the read retried once. Deployed proof's owner unchanged | 1, 2 |
| B2 | The same, story 1.2 spec 2 (77) | As B1 | as B1 | **Taken** with B1 | 1, 2 |
| B3 | Story 1.3 applied corrections, item (1) (218) | Sign-in completion re-checks that the account is active with the same hash; story 1.9's deactivation between the two calls must fail it. Also story 1.3's `review-edge-cases.md` 247 | applied to story 1.3 | **Taken**: deactivation deletes tickets and pending rows (D-1, spec 2); tests that completion answers `signin_failed` and the second step `second_step_expired` (D-9, spec 3) | 2, 3 |
| B4 | Tables created before the format check, story 1.2 (34) | `CREATE TABLE` runs before the data-format check; Epic 9 fixes it | Epic 9 | **Taken** (constraint): `users.version` (spec 1), `invitations.cancelled_at` and `sessions_deactivated` (spec 2) are created the same way, beside their tables; owner unchanged | 1, 2 |
| B5 | Story 1.3 D-4, counted use (178) | Every non-GET route reading the session cookie declares `countsAsUse` | kept by story 1.8 | **Taken** (constraint): the three changes `countsAsUse: true`, pinned in the declaration sweep | 1, 2 |
| B6 | Story 1.6 review round 1, finding 6 (602) | The page binding moved into the gate (story 1.8's D-9) | kept by story 1.8 | **Taken** (constraint): the three changes declare `bindsAccount`; the target is `userId` (D-4) | 1, 2 |

## Found only in spec folders (never reached `deferred-work.md`)

| # | Where | What was handed to story 1.9 | Verdict | Spec |
|---|---|---|---|---|
| A5 | Story 1.7 `deferred-intake.md` row 35 | "Story 1.9's re-read test should also cover the projects list's 'Create project' control appearing and going with the role"; the row says a dated line adds it, but no such line is in `deferred-work.md` | **Taken** (D-10): the browser test covers "Create project" following the role on a re-read | 4 |
| C1 | Story 1.3 `SPEC.md` 157 ("An account with `active = 0` gets the one message. Deactivation itself is story 1.9.") | That a deactivated account's sign-in keeps the one message | **Taken** (D-9): kept and tested through the routes | 3 |
| C2 | Story 1.6 `SPEC.md` 151, non-goals ("Ending sessions by deactivation (story 1.9)") | Ending sessions by deactivation | **Taken**: criterion 3, D-1 | 2 |
| C3 | Story 1.4 `review-spec.md` finding 9 | An inactive inviter's session answers `not_signed_in` (as `sessionInfo`), not `administrator_only` | **Not applicable**: superseded by story 1.8's gate, which decides the invite; under D-2 an inactive account's session answers `access_changed` there | |

## Checked in `deferred-work.md`, not applicable

- **625** (story 1.6 round 2, E6): a sign-in bound to a rotated cookie leaves the rotated session live beside the new one. Deactivation ends every session of the account, these included (criterion 3's test uses several sessions and a tombstone).
- **443** (a session no browser holds after "Back to sign in"): as 625.
- **804** (gated handlers still receive raw `cookies`; owner story 1.19): deactivation is decided in the gate; `requestContext` unchanged.
- **788** (`viaText`; owner story 1.19): story 1.9 records no actor on its changes (no column; the activity log is story 1.14's).
- **751** (`projectCreate` administrator only; owner story 1.15): a demoted administrator loses project creation on the next request, shown in criterion 6's test (`canCreate` false); owner unchanged.
- **736** (deployed check of the test routes; owner story 1.18 or Epic 10): no test route added.
- **679** (story 1.7's create route and the page binding; owned by story 1.8, met by its gate): nothing left for story 1.9 beyond keeping the sweep passing.
- **768**, **797**: closed by story 1.8.
- **149** (story 1.3 D-7: an ended cookie answers "not signed in"): refined by D-2 for deactivation only; the page path is D-10.
- **201** (sign-out with an ended session always succeeds): kept; criterion 3's test signs out with an old cookie.
- **209** (exact email comparison and the visibility re-read): the re-read part is A1; the email part is story 1.10's.
- **159** (marker counts): D-8 leaves counts and markers unchanged.
- **515** (`changePassword` and `hash_identity`; owner story 1.11): reactivation writes no hash.
- **172** (cookie isolation by port), **56**, **260** (origin and public address behind a TLS proxy), **65**, **245** (deploy and deployed checks), **268**, **277** (story 1.5's phone check and recovery-code length), **337**, **631** (browser-test buffer errors; spec 4 runs its files alone), **721** (an account dialog when the prototype mounts): unrelated to roles or deactivation.

## Dated lines written with the rulings (2026-12-02)

- A2's remaining owner: story 1.10 (the administrator's rename carries `users.version`).
- D-13: story 1.10's page shows an Administration save refused `administrator_only` as "not saved: access changed".
- A5: record in `deferred-work.md` that story 1.9 took story 1.7's addition.
