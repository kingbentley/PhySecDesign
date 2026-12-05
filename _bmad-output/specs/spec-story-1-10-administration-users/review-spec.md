# Story 1.10: spec review (2026-12-03)

`bmad-review` (BMAD 6.12.4) on the draft spec folder (commit `0d0b8f6`), staged as one diff. Content class: docs (a behaviour-defining spec). Lenses run, each as an independent subagent on the `opus` model at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A20), **edge-case hunter** (E1–E22), **structure** (S1–S15). Not run: verification-gap (code only), prose (not asked). The adversarial and edge-case lenses read the code at `ad15532` to check claims; this session re-checked A1/E1 (set-up starts no session) and A5/E16 (deactivation deletes no tombstone) against the code before accepting them. Verdicts are this session's; the decisions they change remain recommendations awaiting rulings. Overlaps are noted, not deduplicated.

Counts: 57 findings. **Accepted: 53** (applied), **accepted in part: 2** (A12, E7), **rejected: 0**, **preserve: 2** (S14, S15).

The fixes renumbered the decisions (19 → 22): a new D-7 (attribution, Kevin's), D-12 (email raises the version, Kevin's) and D-18 (every other outcome, Claude), the rest shifted; and split build spec 6 into 6 and 7 (A16). Every file was re-derived with the new numbers.

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | Set-up starts no session, so "last sign-in at set-up" is wrong | Accepted (checked: `setupStore.ts` 373–396) | D-3; brownfield; spec 1 "Fresh installation" |
| A2 | Adding `accountId` to `invite` breaks far more callers than listed, the deploy acceptance script included | Accepted | brownfield "Callers of `invite`"; spec 3 Always and Verification; stories.yaml |
| A3 | Keeping the panel open on a role drop brings back the dead link pull request 20 removed; entry 862 left it to Kevin | Accepted | D-17 (Kevin's) now includes the panel: a panel showing a link closes; spec 5 rows; deferred row A8 |
| A4 | Raising `users.version` for email widens Kevin's D-3 | Accepted | New D-12, Kevin's; spec 2 ‡ rows; `setupStore.ts` header in spec 2 |
| A5 | `endAllSessions` and tombstones described inconsistently | Accepted (checked: `signInStore.ts` 1327–1358) | D-11, spec 2: tombstones neither kept nor deleted; a test of a tombstoned cookie |
| A6 | The cap picks an arbitrary 2,000; A3 and D-4 disagree; no invitation cap test; D-16 wrong when truncated | Accepted | D-4 (SQL order, per list, two flags), D-2 `activeAdministrators`, D-19, spec 1 rows, wording, intake A3 |
| A7 | Per-account `projects` arrays make the reply unbounded | Accepted | D-2: `projectCount` in the Users read; new `accountDetail` read for memberships |
| A8 | `invitedBy` and D-9 cite story 1.4's D-10, superseded by story 1.8's D-8 | Accepted | D-2 (`inviter_name`), D-10, spec 1 |
| A9 | Recording the inviter at acceptance departs from standing rule 2; marked Claude's | Accepted | New D-7, Kevin's, three options; spec 3 ‡ rows |
| A10 | Criterion 11's browser test assumes the shared server has one administrator | Accepted (= E21) | D-19: the state set by intercepting the read; trace row 11; spec 6 |
| A11 | An installation not re-created stops signing in, not "shows Never" | Accepted | D-3 cons, SPEC constraint, specs 1 and 3 |
| A12 | D-12 (links) reads a ruled CA; D-4 sets a new value | Accepted in part | D-14 (links) now Kevin's; D-4 and D-6's limits marked "new value", left Claude's (no ruled value is changed) |
| A13 | Story 1.19's token refusals not handed on | Accepted | SPEC constraint; dated line for story 1.19; limits |
| A14 | `projects` has no maximum (= E17) | Accepted | D-6: at most 200 (`INVITE_PROJECTS_LIMIT`, a new value), `[]` = none; spec 3 rows |
| A15 | Spec 4 and D-15 disagree after a role drop; cached data reachable by a demoted person | Accepted (= E5) | D-17 (a): the latch, a new address shows the standard-user page, rows not drawn again; spec 4 row "Demoted, page open"; trace row 8 |
| A16 | Spec 6 too large for one session | Accepted | Split: spec 6 (name, role, state, last administrator, refusal lines), spec 7 (email change, sign out everywhere) |
| A17 | Criterion 6 owned by a server-only spec | Accepted | Owner spec 7 (B), spec 2 supporting; criterion 5 owner spec 7 too |
| A18 | Intake A1 names `accountName` | Accepted (= S5) | intake A1 |
| A19 | `review-spec.md` cited before it existed; `invitation_projects` not added to Epic 9's list | Accepted | this file; dated line on entry 781 |
| A20 | No page text for `project_not_found`/`invalid_input` on projects; no role chip text; Invited administrator's Projects unstated | Accepted | wording (a chosen project is gone; role chip values; "All projects" for an Invited administrator); D-5; spec 5 |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | = A1 | Accepted | as A1 |
| E2 | `LIMIT` without SQL `ORDER BY` | Accepted | as A6 |
| E3 | A limit over a membership join counts rows, not accounts | Accepted | D-4: accounts limited in a subquery, counts outside; spec 1 "Cap, accounts" |
| E4 | The disabled controls and a detail address are wrong when truncated | Accepted | D-2 `activeAdministrators`, `accountDetail` by id; D-19 |
| E5 | Spec 4 keys the page on the current role, so a role drop loses the entry | Accepted (= A15) | D-17 latch; spec 4 |
| E6 | No state for a read answered `administrator_only` | Accepted | D-18; wording; specs 4 and 6 |
| E7 | The panel keeps a cancelled link after a demotion | Accepted (= A3) in part: the recommended fix closes the panel as pull request 20 does, rather than new wording for a cancelled link | D-17; spec 5 "Demoted, link shown" |
| E8 | `account_changed` unmapped in `inviteOutcome` and the users client | Accepted | D-18; specs 4, 5, 6 |
| E9 | The same email confirmed shows "Email changed" though nothing changed | Accepted; the server half (success, nothing ended) kept as D-11 had it; the page sends nothing and says so | D-18, wording, spec 7 "Email unchanged" |
| E10 | No outcome or text for no answer, failure, `updating`; a landed change then refused | Accepted | D-18; wording; spec 6 "No answer" |
| E11 | No focus target after a success that removes its control | Accepted | D-15, D-18: focus to the status line by script; spec 6 rows |
| E12 | No session read after a self role change | Accepted | D-18; spec 6 "Self demotion" |
| E13 | Odd Administration addresses undefined | Accepted | D-1; spec 4 "Reload; odd address"; `administration-address.test.mjs` |
| E14 | Spec 5 removes the focus return spec 4 relies on | Accepted | D-1, D-8; specs 4 and 5 |
| E15 | The new address may be pre-locked by earlier failures | Accepted | D-11: the new address's email counts cleared; spec 2 "Email, pre-locked" |
| E16 | = A5 | Accepted | as A5 |
| E17 | = A14 | Accepted | as A14 |
| E18 | Stale project list: no field, no re-read; acceptance inserts dangling memberships | Accepted | D-6 (`WHERE EXISTS`), D-18, wording, specs 3 and 5 |
| E19 | Email change of a deactivated account: wrong texts; kept hashes | Accepted | D-11, D-15, wording variants, spec 2 and 7 rows |
| E20 | Invited row cells undefined; one flag for two lists | Accepted | D-20 Invited cells; D-4 two flags; wording |
| E21 | = A10 | Accepted | as A10 |
| E22 | A sign-in mid-way when an email change or sign-out lands | Accepted as a limit | D-11, D-16 limits; spec 2 "Email, sign-in in flight" |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `review-spec.md` named before it existed | Accepted (= A19) | this file |
| S2 | D-15 bundled Kevin's question with Claude-level outcome handling | Accepted | D-17 (Kevin's) kept to the role drop and the panel; D-18 (Claude) holds the other outcomes |
| S3 | "Items Kevin must see first" mixed Kevin's and flags | Accepted | "Kevin rules" and "Orchestrator reads before ruling (Flags)"; D-17's three options in one line |
| S4 | Frozen blocks build in Kevin's open answers silently | Accepted | Each spec's header names the Kevin rulings it depends on; dependent rows marked ‡ |
| S5 | = A18 | Accepted | intake A1 |
| S6 | Cap described two ways; invitations' cap text | Accepted | intake A3; wording's two cap lines |
| S7 | Specs' "takes deferred rows" disagree with the intake | Accepted | headers and intake Spec column aligned |
| S8 | Specs 3 and 4 lacked `deferred-intake.md` in context | Accepted | both |
| S9 | Spec 3's page and browser scope missing from stories.yaml, brownfield and SPEC | Accepted | stories.yaml, brownfield, SPEC Always |
| S10 | `administrationAddress.js` named in one list only | Accepted | stories.yaml, brownfield |
| S11 | Spec 6 did not cite D-1 for the detail address | Accepted | spec 6, stories.yaml |
| S12 | D-9's heading named two owners | Accepted | D-10 (renumbered): "Flag (Claude; applies story 1.9's D-3, which Kevin ruled)" |
| S13 | Intake count and list disagreed | Accepted | intake |
| S14 | Status repeated in frontmatter and body | Preserve | house shape |
| S15 | The at-a-glance table | Preserve | first section |

## Consistency pass on the frozen files (2026-12-03)

After the rulings (all 22 decisions option (a), 2026-12-03), one reviewer subagent on the `opus` model at **medium** effort checked that decision references, criterion owners, file-in-scope lists, wording keys, deferred-row ids, route and field names and limits agree across `SPEC.md`, `decisions.md`, `acceptance-trace.md`, `stories.yaml`, the seven build specs, `wording.md`, `brownfield.md` and `deferred-intake.md`. It found no stale decision number from the renumbering, no disagreement on criterion owners, names or limits, and no leftover draft wording outside `.memlog.md`'s dated history. 13 findings, all accepted and fixed; no ruling changed.

| # | Finding | Fix |
|---|---|---|
| C1 | Spec 4's `invoke_dev_with` omits D-18, which its header and body use | `stories.yaml` spec 4 |
| C2 | Spec 7 relies on D-12, D-17 and D-20 without naming them; its Kevin's-rulings clause omits D-12 and D-17 | spec 7 header; `stories.yaml` spec 7 |
| C3 | Spec 6 uses D-5 (the detail's memberships) without naming it | spec 6 header; `stories.yaml` spec 6 |
| C4 | D-21 (restore) covers `invitation_projects`, built by spec 3, but only spec 1 named it | spec 1 "D-21 (last sign-in)"; spec 3 "D-21 (`invitation_projects`)"; `stories.yaml` |
| C5 | `SPEC.md` omitted spec 4 from the specs that touch browser files | `SPEC.md` Always: "specs 3–7 touch `src/admin/` and browser files" |
| C6 | `test-addresses.mjs` missing from spec 5's and spec 7's lists | `stories.yaml` specs 5 and 7; spec 7 Code Map ("if it makes refused sign-ins"); `brownfield.md` |
| C7 | `brownfield.md` omitted `InvitePanel.jsx` from spec 3 | `brownfield.md` |
| C8 | `brownfield.md` lacked the new and changed test files; spec 5's `invoke_dev_with` lacked `tests/invitation-client.test.mjs` | two `brownfield.md` rows; `stories.yaml` spec 5 |
| C9 | Spec 5 gave `invalid_input` on `projects` the "a chosen project is gone" line | spec 5: that line for `project_not_found` only; `invalid_input` shows "Not saved: " + its message |
| C10 | D-18 and `wording.md` put "Not saved:" on `invitation_account_deactivated`; spec 5 showed it as a plain field error | Clarified, no ruling changed: the invite panel's email field errors keep story 1.4's form without the prefix (D-18, `wording.md` intro, spec 5), so story 1.4's tested texts stand |
| C11 | Spec 1 did not name deferred row B4, which the intake gives it | spec 1 header; `stories.yaml` spec 1 |
| C12 | Spec 6 did not name B1 (in part) | spec 6 header |
| C13 | Spec 7 adds focus moves but A7 was not given to it | intake A7 Spec column "4, 5, 6, 7"; spec 7 header |

The reviewer also noted that `accountDetail`'s route summary was not named by spec 1 (fixed: "both routes' summaries"). This session also found that `deferred-intake.md` cited entry 213 for the email-comparison entry, which begins at line 221; corrected in the intake and in the dated line.

## Leftover for the orchestrator

- Ruled 2026-12-03, all option (a); the spec is frozen and the build specs are ready for development.
- The review's three lenses ran once, on the draft; the revised and frozen folder was checked by the consistency pass above, not by the full lenses again.
