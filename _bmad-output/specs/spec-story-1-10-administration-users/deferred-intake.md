# Story 1.10: deferred-work intake

Every piece of deferred work found for story 1.10, with a verdict. **Draft, awaiting rulings:** where a verdict depends on a decision, it holds only as that decision is ruled. Line numbers are each entry's `- source_spec:` line in `_bmad-output/implementation-artifacts/deferred-work.md` as read on 2026-12-03 at `ad15532` (`develop`). No line is written to `deferred-work.md` by this spec; the dated lines it promises are listed last, to be written with the rulings. Each spec's header names exactly the rows in its Spec column.

## What was searched

- `deferred-work.md`, all 866 lines (121 entries): searched for `1.10`, then entry by entry for `administration`, `Users`, `invite panel`, `invited`, `email`, `rename`, `last sign-in`, `told`, `confirmation`, `warn`, `active`, `uncapped`, `not saved`. `1.10` matches 5 entries (213, 503, 837, 857, 862; 213 twice); the subject terms add 263, 389, 847 and 852, all checked.
- Every earlier spec folder under `_bmad-output/specs/` (stories 1.2 to 1.9: `SPEC.md`, `decisions.md`, `deferred-intake.md`, `review-*.md`, `.memlog.md`, `stories/*.md` build records) for `1.10`: 41 lines in 16 files. Each mention is one of the entries below or listed under "Found only in spec folders".
- `_bmad-output/implementation-artifacts/` records other than `deferred-work.md`: two mentions (`epic-1-context.md`, the story list; story 1.1's record, a version pin), neither handing anything on.

Counts: **17 distinct items** (9 entries in `deferred-work.md`, 8 found only in spec folders). **Taken: 11**, **taken in part: 2** (A6, B4), **left with their owner: 2** (A5, A9), **not applicable or closed: 2** (A8, B8).

## Entries in `deferred-work.md`

| # | Entry (line) | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| A1 | Story 1.6 spec rulings, finding 31, as narrowed by story 1.9 (503; updates 510, 511) | The administrator's rename must carry `users.version` (story 1.9's D-3, Kevin's) | story 1.10 | **Taken** (D-10): a new administrator route `accountRename` carries the version, `user_changed` on another; an unchanged name writes nothing; the person's own `accountName` is unchanged. Closes the entry | 2 |
| A2 | Story 1.9 spec rulings, D-13 (837) | A demoted administrator's Administration save is refused `administrator_only` and shown "not saved: access changed", entry kept, not retried | story 1.10 | **Taken** (D-17, Kevin's): every Administration save maps `administrator_only` to "Not saved: access changed.", keeps what was entered, sends nothing again; criteria 12 and 13 | 5, 6 |
| A3 | Story 1.9 whole-story review, findings 4 and 8, part (b) (857) | The accounts read loads and sorts every account with no cap or paging | story 1.10 for (b) | **Taken** (D-4): each list (accounts; live invitations) is capped at 2,000 rows in SQL order, tested and recorded; beyond it the read says so per list and the table says which; a detail opens by address beyond the cap. Parts (a), (c), (d): row A9 | 1 |
| A4 | Story 1.3 D-15, email comparison (213, part (b)) | Stories 1.4, 1.10 and 1.17 compare emails exactly after trimming and lower-casing | stories 1.4, 1.10, 1.17 | **Taken** (D-11): the email change uses `normaliseEmail`; parts (a) and (c) are not story 1.10's | 2 |
| A5 | Story 1.9 spec 3, leftover note 2 (847) | The membership add and role-change replies carry no `active` | story 1.12 | **Left with its owner** (story 1.12): story 1.10 changes no membership route | |
| A6 | Story 1.9 spec 4, review finding V2 (852) | After `access_changed` with an unchecked session read, only My account's Save name is shown in a browser passing the refusal's own message | "a later story touching those forms" | **Taken in part** (D-8): the invite panel, moved in spec 5, gets one browser test; the other callers stay open with the same owner | 5 |
| A7 | Story 1.5 spec 7, row 30, focus moves (389) | Focus moves after an `await` are layout effects, checked as the element appears | closed; binds new screens | **Taken** (constraint) for every Administration screen | 4, 5, 6 |
| A8 | Story 1.9 spec 4, demotion with a link shown (862) | The invite panel kept for a just-made link after a demotion | closed 2026-12-03 (pull request 20); "what the panel should do is Kevin's to rule" | **Not applicable** as an open item: the panel keeps pull request 20's behaviour in its new place, put to Kevin as part of D-17 | |
| A9 | Story 1.9 whole-story review, parts (a), (c), (d) (857) | No index on `invitations.inviter_id`; `sessions_deactivated` pruned only on sign-in and accept; deactivating an inactive account sweeps nothing | Epic 8, story 1.19 | **Left with their owners**: the invitations list reads by expiry and cancellation, not by inviter; no new path for (c) or (d) | |

## Found only in spec folders (never reached `deferred-work.md`)

| # | Where | What was handed to story 1.10 | Verdict | Spec |
|---|---|---|---|---|
| B1 | Story 1.9 `decisions.md` D-6; `review-spec.md` A16 | "Story 1.10's confirmation step is where to warn" an administrator acting on themselves | **Taken** (D-15): every confirmation adds a sentence when the person is the signed-in account | 6, 7 |
| B2 | Story 1.9 spec 4 build record, leftover note 2 | "Whether the person should be told why [a panel or form closed] is a product question left for Kevin" | **Taken** (D-17, Kevin's): in Administration a refused save says "Not saved: access changed."; the projects page's form only if D-17 is ruled (c) | 5, 6 |
| B3 | Story 1.4 `SPEC.md` CAP-3 and non-goal 106; epics story 1.4 Notes | Inviting a deactivated account's email refused, the administrator told it is deactivated (CA-10) | **Taken** (D-9) | 3 |
| B4 | Story 1.4 `SPEC.md` non-goal 104; epics story 1.4 Notes | The invite action moves into Administration; pending invitations listed and cancellable (stories 1.10, 1.11) | **Taken in part** (D-2, D-8): moved, and live invitations listed as Invited rows; cancelling stays story 1.11's | 1, 5 |
| B5 | Story 1.8 `decisions.md` D-9 ("until story 1.10 moves it") | The invite route's page binding | **Taken** (D-6) | 3 |
| B6 | Story 1.8 `decisions.md` D-10; `SPEC.md` non-goal 93 | Inviting with projects | **Taken** (D-6, D-7) | 3 |
| B7 | Story 1.6 `stories/3-name-and-password-change-in-the-store.md` row 6 ("noted for story 1.10") | An account check in flight racing an email change | **Taken** (D-11): the email change deletes the account's checks and tickets in its step | 2 |
| B8 | Story 1.6 `SPEC.md` non-goal 152 ("changing one's email (story 1.10)") | A person changing their own email on My account | **Not applicable**: story 1.10 gives the email change to the administrator only (CA-50); recorded as a non-goal, no later owner named by the epics | |

## Checked in `deferred-work.md`, not applicable

- **263** (story 1.4 spec 3, invite panel and role change): closed by story 1.9 spec 4.
- **381** (live regions shown with their text in one update; owner story 3.4): the new status lines use the existing pattern.
- **842** (story 1.7's row 35): closed.
- **777**, **803** (memberships of a deactivated account): closed by story 1.9.
- **779**, **788** (`viaText`, raw cookies in gated handlers; owner story 1.19): no new `via` writer; `requestContext` unchanged.
- **736**, **757** (deployed checks of test routes): no test route added.
- **169**, **175**, **231** (markers, address buckets, ticket bindings): the email change deletes tickets and clears the new address's email counts (D-11); markers unchanged.
- **515**/**536** (`changePassword` and `hash_identity`; owner story 1.11): no password hash written.
- **781** (tables created before the data-format check; owner Epic 9): `invitation_projects` is one more such table (dated line below).

## Dated lines to write with the rulings

- 503: closed by spec 2 (`accountRename` carries `users.version`).
- 837: taken by specs 5 and 6 (D-17 as ruled).
- 857: part (b) taken by spec 1 (D-4 as ruled); (a), (c), (d) unchanged.
- 852: narrowed: the invite panel's unchecked read taken by spec 5; the rest unchanged.
- 213: (b) met for story 1.10 by spec 2.
- 781: `invitation_projects` added to Epic 9's list.
- New, for story 1.14: the email change's activity-log entry with both addresses (criterion 6's last clause), if D-13 is ruled (a); the administrator's sign out everywhere, rename and invite with projects are administrative events it logs.
- New, for story 1.11: an email change cancels the account's unused reset links once they exist (D-14 as ruled).
- New, for story 1.19: `accountRename`, `accountEmail`, `accountSignOut`, `accountDetail` and `invite` are tested with tokens as standing rule 2 and their class require, an administrator's token on a change to the administrator's own account included.
