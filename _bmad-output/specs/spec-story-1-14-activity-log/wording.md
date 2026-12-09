# Story 1.14: wording (proposed with the decisions it cites; Claude's text, not yet seen by Kevin)

Exact text for everything new a person sees on the Activity page and in its export. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts` and stories 1.10 to 1.13's wording files: plain sentences, British English. Dates and times follow D-19. "Address" alone means an email address (CA-32's "unknown address"); a machine's address is always "network address".

## Refusals

No new refusal. Reused, text unchanged: `administrator_only` (a standard user's read; on the page, story 1.10's standard user's text), `invalid_input` (a malformed filter; on the page, the line in "The page" below), `not_signed_in`, `access_changed`, `updating`, `internal_error`.

## Left-hand list (spec 4)

| Where | Text | Decision |
|---|---|---|
| Items, in order | Users; Projects; Activity | D-9 |

## The page (`/administration/activity`, spec 4)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Administration · Site Survey Design (story 1.10's, unchanged) | D-9 |
| Section heading | Activity | D-9 |
| Lead | Sign-ins and changes to accounts, links and projects on this installation, newest first. Entries are never changed or removed. | D-9, D-14 |
| Filters, group label | Filter the log | D-9 |
| Person label; first choice; other choices | Person; Everyone; ‹name› (‹email›) | D-9 |
| Kind label; choices in order | Kind; All kinds; Sign-ins and sign-outs; Failed sign-ins; Passwords and two-step verification; Invitations and reset links; Accounts and roles; Projects and members; Administrator recovery | D-7 |
| Date labels; hint | From; To; Dates are in your time zone. | D-9, D-19 |
| To before From, on Apply | "To" must be on or after "From". | D-9 |
| Buttons | Apply filters; Clear filters | D-9 |
| While reading | Loading activity… | D-9 |
| Read failed (text; button) | Activity could not be loaded. Check the connection and try again.; Try again | D-9 |
| `invalid_input` on a read | The filters could not be used. Clear them and try again. | D-8 |
| Table caption | Activity on this installation, newest first | D-9 |
| Column headers | Time, Who, What, Detail | D-9 |
| No entries, no filter | Nothing has been recorded yet. | D-9 |
| No entries, filters applied | No entries match these filters. | D-9 |
| More to load (button; while loading) | Show older entries; Loading… | D-8, D-9 |
| Loading more failed | Older entries could not be loaded. Check the connection and try again. — button: Try again | D-9 |
| Marks (icon and label; status language) | Failed (a warning triangle, the error colour); Administrative change (a shield, the teal accent) | D-7 |
| Person list beyond 2,000 accounts | Only the first 2,000 people are listed here. | D-9 |

## Export (spec 5)

| Where | Text | Decision |
|---|---|---|
| Button | Export CSV | D-11 |
| While exporting (status; button) | Exporting… ‹n› entries; Cancel | D-11 |
| Done (status) | Exported ‹n› entries. | D-11 |
| Cancelled (status) | Export cancelled. Nothing was saved. | D-11 |
| Failed (status) | The export stopped: ‹the read's message or "Activity could not be loaded. Check the connection and try again."› Nothing was saved. | D-11 |
| File name | activity-log-‹YYYY-MM-DD›.csv | D-11 |
| Header row | Time (UTC),Last time (UTC),Who,Who's email,Via,What,Detail,Account,Account's email,Project,Network address,Count,Marks | D-11 |
| Marks column values | Failed; Administrative change; empty | D-7 |

## Who (`describeEntry`, `shared/activity.ts`, spec 1)

| Actor | Who cell | Decision |
|---|---|---|
| An account | ‹name at the time› | D-6 |
| An account through a token (story 1.19) | ‹name› via agent ‹token name› (story 1.19 adds) | D-6 |
| The host | The host (administrator recovery command) | D-12 |
| The holder of an administrator recovery code | Holder of an administrator recovery code | D-12 |
| A failed sign-in whose email matched an account | ‹name at the time› (‹email at the time›) | D-3, D-6 |
| A failed sign-in whose email matched none | Unknown address | D-3 (CA-32) |
| A wrong administrator recovery code | Unknown | D-12 |

## The entries (`describeEntry`, `shared/activity.ts`; written by spec 2 or 3)

"‹account›" is the subject as ‹name› (‹email›), each at the time. "‹from›" is "From ‹network address›" or "From a network address not known" (D-5). "‹attempts›", only when the count is above 1, is " ‹n› attempts, the last at ‹time›." (D-19). Mark: F = Failed, A = Administrative change.

| Kind | Group | Mark | What | Detail | Written by |
|---|---|---|---|---|---|
| `signed_in` | Sign-ins and sign-outs | | Signed in | With a password. / With a password and a two-step code. / With a password and a recovery code. ‹from› | `SignInStore.complete`, `secondStep` (spec 2) |
| `signed_out` | Sign-ins and sign-outs | | Signed out | This browser's session ended. | `endSession`, when a live session ended (spec 2) |
| `signed_out_elsewhere` | Sign-ins and sign-outs | | Signed out everywhere else | Every other session of this account ended. | `endOtherSessions` (spec 2) |
| `signed_out_everywhere` | Sign-ins and sign-outs | A | Signed out everywhere | Account: ‹account›. Every session ended. | `AccountAdminStore.signOut` (spec 3) |
| `signin_failed` | Failed sign-ins | F | Failed sign-in | Wrong password. / Unknown address. / Account deactivated. / Wrong two-step code. / Wrong recovery code. / Refused: too many attempts, waiting. ‹attempts› ‹from› | `attempt`, `complete`, `secondStep` (spec 2) |
| `admin_recovery_failed` | Failed sign-ins | F | Failed administrator recovery | Wrong administrator recovery code.‹attempts› ‹from› | `AdminRecoveryStore.attempt` (spec 2) |
| `password_changed` | Passwords and two-step verification | | Password changed | Other sessions ended; unused reset links cancelled. | `AccountStore.changePassword` (spec 3) |
| `password_reset` | Passwords and two-step verification | | Password reset with a reset link | Link issued by ‹issuer name›. Every session ended. | `ResetLinkStore.use` (spec 3) |
| `recovery_codes_renewed` | Passwords and two-step verification | | Recovery codes renewed | The earlier recovery codes no longer work. | `TwoStepStore.renewRecoveryCodes` (spec 3) |
| `two_step_on` | Passwords and two-step verification | | Two-step verification turned on | (none) | `confirmTwoStep` (spec 3) |
| `two_step_off` | Passwords and two-step verification | | Two-step verification turned off | (none) | `turnOffTwoStep` (spec 3) |
| `two_step_reset` | Passwords and two-step verification | A | Two-step verification reset | Account: ‹account›. Set-up is offered at their next sign-in. | `AccountAdminStore.resetTwoStep` (spec 3) |
| `two_step_required` | Passwords and two-step verification | A | Two-step verification required | Account: ‹account›. | `setTwoStepRequired` (spec 3) |
| `two_step_not_required` | Passwords and two-step verification | A | Two-step verification no longer required | Account: ‹account›. | `setTwoStepRequired` (spec 3) |
| `invitation_issued` | Invitations and reset links | A | Invitation issued | To ‹email› as ‹Administrator / Standard user›. Projects: ‹name› (‹Editor / Viewer›), … / Projects: none. Expires ‹time›. | `InvitationStore.createInvitation` (spec 3) |
| `invitation_accepted` | Invitations and reset links | | Invitation accepted | Account created as ‹role›, invited by ‹inviter name›. Added to ‹n› projects. / Added to no project. Signed in. ‹from› | `acceptInvitation` (spec 2) |
| `invitation_cancelled` | Invitations and reset links | A | Invitation cancelled | To ‹email›. | `cancelOne` (spec 3) |
| `reset_link_issued` | Invitations and reset links | A | Reset link issued | Account: ‹account›. Expires ‹time›. | `AccountAdminStore.issueResetLink` (spec 3) |
| `reset_link_cancelled` | Invitations and reset links | A | Reset link cancelled | Account: ‹account›. | `ResetLinkStore.cancel` (spec 3) |
| `setup_completed` | Accounts and roles | A | Set-up completed | Installation ‹installation name› created. First administrator: ‹name› (‹email›). | `SetupStore.createFirstAdministrator` (spec 2) |
| `name_changed` | Accounts and roles | A when an account is named | Name changed | Account: ‹account›. / (own change: none) From ‹old name› to ‹new name›. | `rename` (A), `AccountStore.changeName` (spec 3) |
| `email_changed` | Accounts and roles | A | Email changed | Account: ‹name›. From ‹old email› to ‹new email›. Sessions ended; unused reset links cancelled. | `changeEmail` (spec 3) |
| `role_changed` | Accounts and roles | A | Installation role changed | Account: ‹account›. From ‹role› to ‹role›. / + Invitations and reset links they sent cancelled. (a demotion) / + Their unused reset link cancelled. (a promotion) | `changeRole` (spec 3) |
| `account_deactivated` | Accounts and roles | A | Account deactivated | Account: ‹account›. Sessions ended; their unused reset links, and the invitations and reset links they sent, cancelled. | `deactivate` (spec 3) |
| `account_reactivated` | Accounts and roles | A | Account reactivated | Account: ‹account›. | `reactivate` (spec 3) |
| `project_created` | Projects and members | A | Project created | Project: ‹project name›. | `ProjectStore.createProject` (spec 3) |
| `member_added` | Projects and members | A | Member added | Project: ‹project name›. Account: ‹account›, as ‹Editor / Viewer›. | `addMember` (spec 3) |
| `member_role_changed` | Projects and members | A | Project role changed | Project: ‹project name›. Account: ‹account›. From ‹role› to ‹role›. | `MembershipStore.changeRole` (spec 3) |
| `member_removed` | Projects and members | A | Member removed | Project: ‹project name›. Account: ‹account›, who was ‹Editor / Viewer›. | `removeMember` (spec 3) |
| `admin_recovery_issued` | Administrator recovery | A | Administrator recovery code issued | For ‹account› / For ‹email›, which is not an active administrator. Expires ‹time›. Recorded when the installation first saw the code. | `AdminRecoveryStore.attempt` (spec 2) |
| `admin_recovery_used` | Administrator recovery | A | Administrator access recovered | Account: ‹account›. Password set; two-step verification reset; every session ended. ‹from› | `AdminRecoveryStore.use` (spec 2) |

Role words: Administrator; Standard user (installation); Editor; Viewer (project), as stories 1.10 and 1.12 show them. A no-op change (the same role, name or email) writes nothing, so it has no entry (each store already writes nothing then).

## Route summary (`shared/routes.ts`, spec 1)

| Route | Summary |
|---|---|
| `activity` | The installation's activity log, for a signed-in administrator: entries newest first, filtered by person, kind and time, at most 500 an answer with a cursor for the next. Changes nothing. |

## Seed route (acceptance build only, spec 6)

| Route | Summary |
|---|---|
| `activitySeed` | Acceptance build only: appends up to 1,000 numbered entries for the export check. Absent from every other build. |

Seeded entries are `name_changed` entries of the signed-in administrator, from "Acceptance seed ‹n›" to their name, so they read and export as ordinary entries; no new text (D-17).
