# Story 1.12: deferred-work intake (frozen 2026-12-06)

Every piece of deferred work found for story 1.12, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it, not left as a known limit; only limits no later story will fix go to Jira's Epic 12. Line numbers are each entry's line in `_bmad-output/implementation-artifacts/deferred-work.md` (DW) or its row in `accepted-limits.md` (AL), as read on 2026-12-06 at `8ea67c1` (`develop`). Every decision cited was ruled on 2026-12-06 as its option (a), so each verdict holds as written. The dated lines listed last were written to `deferred-work.md` with the freeze, dated 2026-12-06; nothing is written to `accepted-limits.md` (post-proof-of-concept limits go to Jira's Epic 12 when the story is finished).

## What was searched

- `deferred-work.md`, all 1,012 lines: for `1.12` (2 entries: 860, 907), then for `member`, `projects list`, `Projects table`, `project count`, `ProjectsPage`, `projectsClient`, `AdministrationPage`, `UserDetail.jsx`, `a later story touching`, `Kevin, for a product ruling`, and every entry whose owner is "none named".
- `accepted-limits.md`, all 644 lines: for `1.12` (AL 1.7 row 6, 1.8 row 15, 1.9 row 9), `member`, `All projects`, and the story 1.7 to 1.10 tables row by row.
- `spec-1-11-whole-story-review-1.md` and `spec-1-11-pr-23-round-1.md` (story 1.11's leftovers; their entries are in DW 983–1012): nothing names story 1.12; DW 1003 concerns `UserDetail.jsx`, which spec 4 changes.
- Earlier spec folders under `_bmad-output/specs/` for `1.12` and "screens for members": story 1.8's D-10 ("Story 1.12 keeps the screens"), story 1.10's D-5 ("changing memberships is story 1.12's"); both are this story's scope, not entries.
- The shared notes folder of this session group: story 1.10's whole-story review, findings 8 and 12 (= DW 907, DW 932).

Counts: **25 items**. **Taken: 6** (I1, I2, I4, I5, I7, I8), **taken in part: 2** (I6, I9), **handed on: 1** (I3), **not this story's: 12** (I10–I19, I22, I23), **already done: 4** (I20, I21, I24, I25).

## The four rows named by the orchestrator

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| I1 | DW 860; AL 1.9 row 9 | The membership add and role-change replies carry no `active`; story 1.12 decides whether they should or the page reads again | story 1.12 | **Taken** (D-11): the page reads the members again after every change, so `active` comes from the read; no reply changes. Closes both | 3a |
| I2 | DW 907 | A Users-read `projectCount` counts memberships of projects that no longer exist | the story that first removes a project, "or story 1.12 if it gets there first" | **Taken** (D-17): `EXISTS` added to the subquery, with a test by direct delete. Closes the entry | 1 |
| I3 | AL 1.7 row 6 | The projects list (S-28) is unpaged | "Story 1.12 or 2.1 if needed" | **Handed on** (D-3, Flag): story 2.1 reshapes that list's reply and takes its paging; dated line. The new Administration table is capped at 2,000 (D-2) | — (D-2's own table cap is spec 1's, not this row) |
| I4 | AL 1.8 row 15 | The members read shows an administrator's stored role while the gate treats them as Editor, and the removal reply has no version | story 1.12 | **Taken** (D-9, Kevin's; D-11 for the version): the stored role is shown with the Administrator chip and a line saying what it means; the removal needs no version because the page reads again. Closes the row | 3a |

## Other entries in `deferred-work.md` and `accepted-limits.md`

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| I5 | DW 932 (story 1.10 whole-story review, finding 12) | An administrator's explicit memberships are hidden behind "All projects" on Users and the detail, and the demotion step does not say which projects they keep | Kevin, product ruling | **Taken** (D-10, Kevin's, "Accept both", 2026-12-06): the detail names them and the demotion step lists what is kept; the Users cell stays | 4 |
| I6 | DW 865 (narrowed at 869, 871); AL 1.9 row 13 | After `access_changed` with a session read that cannot be checked, the forms' fallback to the refusal's own message is untested in a browser for My account's other forms, Create project, the projects list read and the project read | a later story touching those forms | **Taken in part**: spec 2 moves Create project's form into a shared component, so it adds one browser test of that form showing `access_changed`'s own message when the session read fails. My account's forms, the projects list read and the project read stay open with the same owner | 2 |
| I7 | DW 1003 | `UserDetail.jsx`'s focus layout effect moves focus while a dialog is open (no open-modal guard) | none named | **Taken**: spec 4 changes `UserDetail.jsx` and adds the guard `AdministrationPage.jsx` has; the new pages of specs 2 and 3 are built with it | 4 (2 and 3b for their new pages, each with a test) |
| I8 | AL 1.8 row 23 | A role change seen on the projects list is not browser-tested | none | **Taken**: spec 3a's role-change test then opens the member's projects list and finds the new role | 3a |
| I9 | AL 1.8 row 10 | A retried membership change after a bare reset answers "already a member" or "changed" | none (accepted) | **Taken in part** (D-12): the page shows those as stale with Read again, and a no-answer change is checked by reading again, so the screen shows what landed. The server's answer stays as accepted (post-proof-of-concept) | 3a (stale), 3b (no answer) |
| I10 | AL 1.10 row 16 | The Users Projects column shows only a count | none (accepted) | **Not this story's**: story 1.10's D-5 stands; the members page and D-18's links now show names a press away | — |
| I11 | AL 1.9 row 12 | Browser tests break if the second server's administrator has exactly one project | none (accepted) | **Not this story's**; kept as a constraint (SPEC, `brownfield.md`) | — |
| I12 | AL 1.8 row 6; DW 766 | "A restore leaves members unchanged" is proved by construction only | a story 2.x | **Not this story's**; D-15 adds no record | — |
| I13 | DW 783; AL 1.8 row 7 | Project creation is administrator only until story 1.15 | story 1.15 | **Not this story's**: Administration's Create uses the route as it is | — |
| I14 | DW 888 | Story 1.14 logs story 1.10's administrative events | story 1.14 | **Not this story's**; D-16 adds a dated line for creation and membership changes made in Administration | — |
| I15 | DW 899 (updated 903) | Administrator-only routes untested with tokens | story 1.19 | **Not this story's**; D-16 adds `allProjects` to the list | — |
| I16 | AL 1.7 row 17 | The Create form stays open after an `administrator_only` refusal | none (accepted) | **Not this story's**: the extracted form keeps the behaviour unchanged (D-4) | — |
| I17 | AL 1.10 row 15 | A membership from an invitation pairs the inviter's name at invite time with the acceptance time | none (Kevin's D-7) | **Not this story's**: the members page shows the Added date (the acceptance time) and no "added by" | — |
| I18 | DW 920 | More than 200 projects chosen in the invite panel is refused with no reason | story 1.10's owner, Kevin's wording ruling | **Not this story's** | — |
| I19 | DW 926 | Dates are written `en-GB` for every viewer | Kevin, product ruling | **Not this story's**; this story's dates follow the same rule | — |
| I20 | DW 802 | A standard user on an unknown project should be refused `administrator_only` | story 1.8 spec 3 | **Already done** (closed 2026-12-01, `membership-routes.test.ts`) | — |
| I21 | DW 809; AL "Other DW entries" (DW 806) | A deactivated account could be added as a member | story 1.9 | **Already done** (story 1.9 spec 3: `account_deactivated`; the DW status line is stale, as `accepted-limits.md` notes) | — |
| I22 | DW 791 | `project_members` is created before the data-format check (Epic 9's fix) | Epic 9 | **Not this story's**: no new table | — |
| I23 | DW 985 | A promotion cancels the promoted account's reset links (awaiting Kevin) | Kevin | **Not this story's**; spec 4's demotion text does not touch promotion | — |
| I24 | DW 951; AL 1.10 row 31 | The detail's last-administrator check mixes two reads | taken by story 1.11 (R14) | **Already done** (story 1.11 spec 5); spec 4 keeps it | — |
| I25 | DW 913 | The detail's no-answer line stays after a read | taken by story 1.11 (R12) | **Already done** (story 1.11 spec 5) | — |

## Checked, not applicable

- DW 797 (source map and test routes), DW 816 (update-secret 405), DW 823 (`viaText`), DW 841 (raw cookies in handlers): owners elsewhere; this story adds no write and no cookie use.
- AL 1.7 rows 1–5, 7–16, 18–25; AL 1.8 rows 1–5, 8, 9, 11–14, 16–22, 24–26; AL 1.9 rows 1–8, 10, 11, 14–20; AL 1.10 rows 1–14, 17–30: no project-membership screen in them, or a fixed owner elsewhere.

## Dated lines (written to `deferred-work.md` with the freeze, 2026-12-06)

Written under the entries named and in a new section "Deferred from: story 1.12 spec, frozen (2026-12-06)":

- DW 860 (I1): taken by story 1.12 spec 3a, D-11 (the page reads again); closes when built.
- DW 907 (I2): taken by story 1.12 spec 1, D-17.
- AL 1.7 row 6 (I3): a new entry handing the projects list's paging to story 2.1 (D-3).
- DW 932 (I5): taken by story 1.12 spec 4, D-10 (Kevin's).
- DW 865 (I6): narrowed: Create project's fallback taken by story 1.12 spec 2.
- DW 1003 (I7): taken by story 1.12 spec 4.
- AL 1.8 row 15 (I4), AL 1.9 row 9 (I1), AL 1.8 rows 10 and 23 (I9, I8): recorded in the new section as taken by specs 3a and 3b (no DW entry of their own).
- New entries for D-16: story 1.14 (creation and membership changes from Administration), story 1.19 (`allProjects` and tokens; the administrators' line, CG-10, and the default role).
