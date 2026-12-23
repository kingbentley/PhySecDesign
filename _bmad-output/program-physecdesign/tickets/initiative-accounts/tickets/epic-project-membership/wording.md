# Story 1.8: wording (frozen 2026-12-01; Claude's text, ruled with D-7, D-10 and D-11, Claude, accepted on Kevin's instruction, 2026-12-01)

Exact text for every refusal and screen part this story adds. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22).

## Refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `access_changed` | 403 | Your access does not allow this, or it has changed. Nothing was changed. | A live account refused a change on an existing project for its membership or role (D-3, D-7); project-neutral so stories 1.9 and 1.10 reuse it (review finding A9) |
| `member_exists` | 409 | This person is already a member of this project. Nothing was changed. | Adding an account that has a membership row with a role (D-10) |
| `account_not_found` | 404 | There is no such account on this installation. | Adding an unknown `memberId` (D-10) |
| `membership_changed` | 409 | This person's access to the project was changed or removed by someone else. Nothing was changed. Read the members again. | A role change or removal whose base version differs, or whose row is gone (D-10) |

Reused unchanged: `not_signed_in` ("Sign in to do this."), `administrator_only` ("Only an administrator can do this."), `account_changed` (story 1.6), `project_not_found` (story 1.7), `not_available` (reviewer-link class, D-3), `not_found` (update-secret class and test routes when deployed), `internal_error` (an unclassified route, D-7), `invalid_input`, `origin_refused`. The comment above `not_signed_in` and `administrator_only` in `shared/refusal.ts` changes from "a stop-gap that story 1.8's route classes replace" to "decided by the access gate (story 1.8)"; their text is unchanged.

Story 1.9 reuses `access_changed` for a deactivated account (its criterion); story 2.3 and story 1.10 show the label "not saved: access changed" (their wording, not built here).

## Projects list (S-28, spec 7)

| Part | Text |
|---|---|
| Role after a project's name, outside its link, on every row (D-11) | Visible: `Editor` or `Viewer`; preceded by visually hidden text `Your role: ` |

Unchanged: "You have not been added to a project yet. Ask an administrator." (the story's, story 1.7), "There are no projects yet." (story 1.7's D-7), "Project not found" and its message (story 1.7), the testing notice.

## Invitation page

Text unchanged (story 1.4's wording); the inviter's name it shows is now the sender's name at the time the invitation was made (D-8).
