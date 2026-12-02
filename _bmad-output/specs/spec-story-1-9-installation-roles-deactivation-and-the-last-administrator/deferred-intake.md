# Story 1.9: deferred-work intake

Every open entry of `_bmad-output/implementation-artifacts/deferred-work.md` (809 lines, read in full on 2026-12-02 by a subagent sweep and checked by this session against the entries' text) that names story 1.9 as owner or that story 1.9's scope touches: roles, deactivation, the last administrator, sessions ended or refused, sign-in completion, the page's handling of a changed role, base versions on account fields, the gate and the source sweep, `callObject` retries, members who are deactivated. Line numbers are each entry's `- source_spec:` line as read today. Verdicts are proposals, ruled with the decisions they cite. **No dated line has been added to `deferred-work.md`**: the caller's limits keep this session to this folder, so the lines are left for after the rulings.

| Row | Spec |
|---|---|
| A1 | 4 |
| A2 | 1 (the version, D-3); the rename itself story 1.10 |
| A3 | 2 (the gate's answer) and 1, 2 (the sweep, D-12) |
| A4 | 3 |
| B1, B2 | 1 (the read and the role change), 2 (deactivate, reactivate) |
| B3 | 3 |
| B4 | 1 (`users.version`), 2 (`sessions_deactivated`) |
| B5, B6 | 1, 2 |

Counts: 10 rows with a verdict (A1–A4, B1–B6). **Taken: 9** (A1, A3, A4 in full; B1–B6 as constraints or tests), **taken in part: 1** (A2), **deferred again: 0**. Borderline entries checked and judged not applicable are listed after the table.

No entry covers invitations sent by or to a deactivated account; D-8 decides the first, CA-10 (story 1.10) the second.

| # | Entry (line) | Summary | Owner today | Verdict |
|---|---|---|---|---|
| A1 | Story 1.4 spec 3, invite panel (249) | A same-account role change is applied by the visibility re-read but untested; when the role drops with the invite panel open, it unmounts without returning focus and keeps its loaded state | story 1.9 | **Taken** by spec 4 (D-10): a browser test of the menu gaining and dropping "Invite a person" on a re-read without a reload; the panel closes, focus returns to the account menu button, its state is dropped |
| A2 | Story 1.6 spec rulings, finding 31 (487) | The account name is saved last write wins on story 1.6's reading of standing rule 1; an administrator's rename (S-30) makes it a field two people edit | story 1.9 | **Taken in part** by spec 1 (D-3, Kevin's): `users.version` is raised by every change of name, role or state, the person's own rename included; story 1.9's changes carry it. The administrator's rename is built by story 1.10, which carries the version (D-3 records the reading); the dated line should move the remaining owner to story 1.10 |
| A3 | Story 1.8 spec rulings, D-7 and D-13 (746) | Mark sessions ended by deactivation so the gate answers `access_changed`; add the last-administrator rule to the source sweep's allow-list | story 1.9 | **Taken**: spec 2 keeps the ended hashes (D-1) and the gate answers `access_changed` (D-2); the sweep (D-12): the rule is SQL, so no allow-list entry is expected, and any entry a build needs is named with its reason |
| A4 | Story 1.8 spec 3, B4/E1/E2 (775) | The membership add accepts a deactivated account and the members read lists one without marking it | story 1.9 | **Taken** by spec 3 (D-7): add refuses `account_deactivated`; the read gains `active`; rows kept through deactivation |
| B1 | `callObject` retries after a bare reset, story 1.1 (3) | Writes must not be retried after a bare reset; the deployed proof is outstanding | deployed proof: future work (Kevin's story 1.2 D-11) | **Taken** (constraint): `accountRole`, `accountDeactivate`, `accountReactivate` are called without `idempotent`, with "a bare reset is not retried" route tests (one call, one state); the accounts read is retried once. Owner of the deployed proof unchanged |
| B2 | The same, story 1.2 spec 2 (77) | As B1 | as B1 | **Taken** with B1 |
| B3 | Story 1.3 applied corrections, item (1) (218) | Sign-in completion re-checks that the account is still active with the same hash; story 1.9's deactivation between the two calls must make it fail | applied to story 1.3 | **Taken** as tests by spec 3 (D-9): deactivation between attempt and completion fails the completion; between the password and the second step fails the second step (D-1 also deletes the tickets and pending rows) |
| B4 | Tables created before the format check, story 1.2 (34) | `CREATE TABLE` runs before the data-format check; Epic 9 fixes it | Epic 9 | **Taken** (constraint): `users.version` (spec 1) and `sessions_deactivated` (spec 2) are created the same way and in the same place as the tables beside them, so Epic 9's fix moves them together; owner unchanged |
| B5 | Story 1.3 D-4, counted use (178) | Every non-GET route reading the session cookie declares `countsAsUse` | kept by story 1.8 | **Taken** (constraint): the three changes declare `countsAsUse: true` and are pinned in the declaration sweep |
| B6 | Story 1.6 review round 1, finding 6 (602) | The page binding (`account_changed`) moved into the gate (story 1.8's D-9) | kept by story 1.8 | **Taken** (constraint): the three changes declare `bindsAccount`; the target is `userId` so it never meets the binding field (D-4) |

## Checked, not applicable

- **Line 625** (story 1.6 round 2, E6): a sign-in bound to a rotated cookie leaves the rotated session live beside the new one. Deactivation deletes every session of the account, these included; spec 2's test of criterion 3 uses an account with several sessions. Owner and verdict otherwise unchanged.
- **Line 443** (a session no browser holds after "Back to sign in"): as line 625.
- **Line 804** (story 1.8 spec 7; gated handlers still receive raw `cookies`; owner story 1.19): story 1.9 decides deactivation in the gate and does not change `requestContext`; owner unchanged.
- **Line 788** (story 1.8 spec 4; `viaText`; owner story 1.19): story 1.9 records no actor on its changes (no column for it; the activity log is story 1.14's), so nothing is written through `viaText`; owner unchanged.
- **Line 751** (story 1.8; `projectCreate` administrator only; owner story 1.15): a demoted administrator loses project creation on the next request, which spec 1's criterion 6 test shows (`canCreate` false); owner unchanged.
- **Line 736** (story 1.8; deployed check of the test routes; owner story 1.18 or Epic 10): story 1.9 adds no test route.
- **Line 679** (story 1.8 sweep residue; closed but for spec 6's sweep): story 1.9 only keeps the sweep passing (A3, D-12).
- **Line 149** (story 1.3 D-7: an ended cookie answers "not signed in"): refined by D-2 for deactivation only; the page path is D-10.
- **Line 201** (sign-out with an ended session always succeeds): kept; spec 2's criterion 3 test signs out with a deactivated account's old cookie.
- **Line 209** (exact email comparison and the visibility re-read): the re-read part is A1; the email part is story 1.10's.
- **Line 159** (marker counts): D-8 leaves counts and markers unchanged; a deactivated account's sign-in is refused anyway.
- **Line 515** (`changePassword` and `hash_identity`; owner story 1.11): reactivation writes no hash.
- **Lines 337 and 631** (browser-test `ERR_NO_BUFFER_SPACE`): operational; spec 4 runs its browser files alone, one browser run at a time.
- **Line 721** (an account dialog closing when the prototype mounts; no owner): unrelated.
