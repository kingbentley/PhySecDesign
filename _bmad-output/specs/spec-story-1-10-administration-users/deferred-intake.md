# Story 1.10: deferred-work intake

Every piece of deferred work found for story 1.10, with a verdict. **Draft, awaiting rulings:** where a verdict depends on a decision, it holds only as that decision is ruled. Line numbers are each entry's `- source_spec:` line in `_bmad-output/implementation-artifacts/deferred-work.md` as read on 2026-12-03 at `ad15532` (`develop`). No line is written to `deferred-work.md` by this spec; the dated lines it promises are listed last, to be written with the rulings.

## What was searched

- `deferred-work.md`, all 866 lines (121 entries): searched for `1.10`, then entry by entry for `administration`, `Users`, `invite panel`, `invited`, `email`, `rename`, `last sign-in`, `told`, `confirmation`, `warn`, `active`, `uncapped`, `not saved`. `1.10` matches 6 entries (213, 503, 837, 857, 862, and 213's evidence); the subject terms add 263, 389, 847 and 852, all checked.
- Every earlier spec folder under `_bmad-output/specs/` (stories 1.2 to 1.9: `SPEC.md`, `decisions.md`, `deferred-intake.md`, `review-*.md`, `.memlog.md`, `stories/*.md` build records) for `1.10`: 41 lines in 16 files. Each mention is one of the entries below or listed under "Found only in spec folders".
- `_bmad-output/implementation-artifacts/` records other than `deferred-work.md`: two mentions (`epic-1-context.md`, the story list; story 1.1's record, a version pin), neither handing anything on.

Counts: **17 distinct items** (9 entries in `deferred-work.md`, 8 found only in spec folders). **Taken: 11**, **taken in part: 2** (A6, B4), **left with their owner: 2** (A5, A9), **not applicable or closed: 2** (A8, B8).

## Entries in `deferred-work.md`

| # | Entry (line) | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| A1 | Story 1.6 spec rulings, finding 31, as narrowed by story 1.9 (503; updates 510, 511) | The administrator's rename must carry `users.version` (story 1.9's D-3, Kevin's) | story 1.10 | **Taken** (D-9): `accountName` for an administrator carries the version, `user_changed` on another; an unchanged name writes nothing and keeps the version (story 1.9 whole-story review finding 2). Closes the entry | 2 |
| A2 | Story 1.9 spec rulings, D-13 (837) | A demoted administrator's Administration save is refused `administrator_only` and shown "not saved: access changed", entry kept, not retried | story 1.10 | **Taken** (D-15, Kevin's): every Administration save maps `administrator_only` to "Not saved: access changed.", keeps what was entered, sends nothing again; criteria 12 and 13 | 6 (5 for the invite panel) |
| A3 | Story 1.9 whole-story review, findings 4 and 8, part (b) (857) | The accounts read loads and sorts every account with no cap or paging | story 1.10 for (b) | **Taken** (D-4): the Users read stays one unpaged read, sorted; a stated limit of 2,000 rows (accounts plus live invitations) is tested and recorded, and a larger installation answers the first 2,000 with `truncated: true`, which the table says. Parts (a), (c), (d) left with their owners (row A9) | 1 |
| A4 | Story 1.3 D-15, email comparison (213, part (b)) | Stories 1.4, 1.10 and 1.17 compare emails exactly after trimming and lower-casing, no Unicode normalisation | stories 1.4, 1.10, 1.17 | **Taken** (D-10): the email change uses `normaliseEmail` (`shared/setup.ts`) and compares as the invite does; parts (a) and (c) are not story 1.10's | 2 |
| A5 | Story 1.9 spec 3, leftover note 2 (847) | The membership add and role-change replies carry no `active` | story 1.12 | **Left with its owner** (story 1.12). Story 1.10 changes no membership route; the Users read and the account changes answer `active` on every entry already | |
| A6 | Story 1.9 spec 4, review finding V2 (852) | When the session read after `access_changed` cannot be checked, only My account's Save name is shown in a browser passing the refusal's own message; the invite panel and other callers are untested | "a later story touching those forms" | **Taken in part** (D-7): the invite panel moves into Users in spec 5, which adds one browser test of the unchecked read there; the other callers (My account's other forms, two-step set-up, Create project, the projects list and project read) stay open with the same owner | 5 |
| A7 | Story 1.5 spec 7, row 30, focus moves in layout effects (389) | Focus moves that follow an `await` are layout effects, checked as the element appears | closed; binds new screens | **Taken** (constraint): every focus move on the Administration screens that follows a reply is a layout effect; the browser tests check focus as the element appears with `watchFocusOnAppear` where a move follows a reply | 4, 5, 6 |
| A8 | Story 1.9 spec 4, demotion with a link shown (862) | The invite panel kept for a just-made link after a demotion | closed 2026-12-03 (pull request 20) | **Not applicable**: closed; the behaviour is re-specified for the panel's new place by D-15 (row A2) | |
| A9 | Story 1.9 whole-story review, parts (a), (c), (d) (857) | No index on `invitations.inviter_id`; expired `sessions_deactivated` rows pruned only on sign-in and accept; deactivating an inactive account sweeps nothing | Epic 8, story 1.19 | **Left with their owners.** Part (a) is taken by spec 1 only if D-4's listing of invitations needs an index (it reads by expiry and cancellation, not by inviter, so it does not); (c) and (d) gain no new path here | |

## Found only in spec folders (never reached `deferred-work.md`)

| # | Where | What was handed to story 1.10 | Verdict | Spec |
|---|---|---|---|---|
| B1 | Story 1.9 `decisions.md` D-6; `review-spec.md` A16 | "Story 1.10's confirmation step is where to warn" an administrator demoting or deactivating themselves | **Taken** (D-13): the confirmation of a self-demotion, self-deactivation, own email change and own sign-out everywhere says what follows for them (`wording.md`) | 6 |
| B2 | Story 1.9 spec 4 build record, leftover note 2; `decisions.md` "Spec 4's leftover notes" | "Whether the person should be told why [a panel or form closed after `administrator_only`] is a product question left for Kevin" | **Taken** (D-15, Kevin's): in Administration the refused save says "Not saved: access changed." and the page stays open with the entry; the projects page's Create project form is unchanged unless Kevin rules option (c) | 5, 6 |
| B3 | Story 1.4 `SPEC.md` CAP-3 ("Story 1.10 adds the deactivated wording"), non-goal 106; epics story 1.4 Notes | Inviting a deactivated account's email is refused and the administrator told it is deactivated (CA-10) | **Taken** (D-8): a new refusal `invitation_account_deactivated` with its own text; an active account keeps `invitation_email_taken` | 3 |
| B4 | Story 1.4 `SPEC.md` non-goal 104; epics story 1.4 Notes | The invite action moves into Administration; pending invitations listed and cancellable (stories 1.10 and 1.11) | **Taken in part** (D-2, D-6): the action moves into Users and live invitations are listed as Invited rows with their expiry; cancelling them stays story 1.11's | 1, 5 |
| B5 | Story 1.8 `decisions.md` D-9 ("`invite` gets none [page binding]: its input is unchanged until story 1.10 moves it") | The invite route's page binding | **Taken** (D-6, flagged): `invite` gains `accountId` and `bindsAccount` with the projects field | 3 |
| B6 | Story 1.8 `decisions.md` D-10 ("inviting with projects is story 1.10's"); `SPEC.md` non-goal 93 | Inviting with projects | **Taken** (D-6) | 3 |
| B7 | Story 1.6 `stories/3-name-and-password-change-in-the-store.md` row 6 ("noted for story 1.10"): the account check's email is read separately by the Worker and could race an email change | A race between an email change and a check in flight | **Taken** (D-10): the email change deletes the account's account checks and tickets in its step, as sign-out everywhere does, so a check begun before it cannot complete; a server test pins it | 2 |
| B8 | Story 1.6 `SPEC.md` non-goal 152 ("changing one's email (story 1.10)") | A person changing their own email on My account | **Not applicable**: story 1.10's criteria give the email change to the administrator only (CA-50); My account keeps the email read-only. Recorded as a non-goal; no later owner is named by the epics | |

## Checked in `deferred-work.md`, not applicable

- **263** (story 1.4 spec 3, invite panel and role change): closed by story 1.9 spec 4; its behaviour moves with the panel (row A8).
- **381** (live regions shown with their text in one update; owner story 3.4): new status texts use the existing pattern; owner unchanged.
- **837**'s sibling **842** (story 1.7's row 35): closed.
- **803**, **777** (memberships of a deactivated account): closed by story 1.9.
- **779**, **788** (`viaText`, raw cookies in gated handlers; owner story 1.19): the new routes write no `via` beyond the existing helper; `requestContext` unchanged.
- **736**, **757** (deployed checks of test routes): no test route added.
- **169**, **175**, **231** (markers, address buckets, ticket bindings): the email change deletes tickets (row B7); per-email failure counts are keyed by the old email's hash and are left as they are (a recorded limit, D-10).
- **515**/**536** (`changePassword` and `hash_identity`; owner story 1.11): story 1.10 writes no password hash.

## Dated lines to write with the rulings

- 503: closed by spec 2 (the administrator's rename carries `users.version`).
- 837: taken by specs 5 and 6 (D-15 as ruled).
- 857: part (b) taken by spec 1 (D-4 as ruled); (a), (c), (d) unchanged.
- 852: narrowed: the invite panel's unchecked read taken by spec 5; the rest unchanged.
- 213: (b) met for story 1.10 by spec 2.
- A new entry for story 1.14: the email change's activity-log entry with both addresses (criterion 6's last clause), if D-11 is ruled (a).
- A new entry for story 1.11: an email change cancels the account's unused reset links once they exist (D-12 as ruled).
