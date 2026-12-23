# Story 1.14: wording (ruled 2026-12-09 with the decisions it cites; frozen 2026-12-09; Claude's text, not yet seen by Kevin)

Exact text for everything new a person sees on the Activity page and in its export. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts` and stories 1.10 to 1.13's wording files: plain sentences, British English. Dates and times follow D-19. "Address" alone means an email address (CA-32's "unknown address"); a machine's address is always "network address".

## Refusals

No new refusal. Reused, text unchanged: `administrator_only` (a standard user's read; on the page, story 1.10's standard user's text), `invalid_input` (a malformed filter; on the page, the line below), `not_signed_in`, `access_changed`, `updating`, `internal_error`.

## Left-hand list (spec 4)

| Where | Text | Decision |
|---|---|---|
| Items, in order | Users; Projects; Activity | D-9 |

## The page (`/administration/activity`, spec 4)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Administration · Site Survey Design (story 1.10's, unchanged) | D-9 |
| Section heading | Activity | D-9 |
| Lead | Sign-ins and changes to accounts, links and projects on this installation, newest first. Entries are never removed. A failed sign-in's count can still rise during its first minute. | D-4, D-9 |
| Filters, group label | Filter the log | D-9 |
| Person label; first choice; other choices | Person; Everyone; ‹name› (‹email›) | D-9 |
| Person list beyond 2,000 accounts | Only the first 2,000 people are listed here. | D-9 |
| Person list could not be read | People could not be loaded, so only Everyone can be chosen. | D-9 |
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
| An entry of an unknown kind (What; Detail) | Unknown entry; Recorded by a later version of the software. | D-8 |

## Export (spec 5)

| Where | Text | Decision |
|---|---|---|
| Button | Export CSV | D-11 |
| While exporting (status; button) | Exporting… ‹n› entries; Cancel | D-11 |
| Done (status) | Exported ‹n› entries. | D-11 |
| Cancelled (status) | Export cancelled. Nothing was saved. | D-11 |
| Failed (status) | The export stopped: ‹the read's message›. Nothing was saved. With no answer, ‹the read's message› is "Activity could not be loaded" and the sentence ends "Check the connection and try again. Nothing was saved." | D-11 |
| File name | activity-log-‹YYYY-MM-DD›.csv | D-11 |
| Header row | Time (UTC),Last time (UTC),Who,Via,What,Detail,Account,Account's email,Project,Network address,Count,Marks | D-11 |
| Account cells of a failure entry | the named accounts' names, or emails, joined by "; " | D-4, D-11 |
| Network address cell | ‹network address›; Network address not known; empty when the entry has none | D-5 |
| Marks cell | Failed; Administrative change; empty | D-7 |

## Shared pieces (`describeEntry`, `shared/activity.ts`, spec 1)

- ‹account›: the subject as "‹name› (‹email›)", each at the time.
- ‹network›: "From ‹network address›." or, for the key `unknown`, "From a network address not known."
- ‹attempts›: only when the count is above 1, "‹n› attempts, the last at ‹time›." (D-19's time).
- Sentences in a Detail cell are joined by one space; every sentence ends with a full stop.
- Role words: Administrator; Standard user (installation); Editor; Viewer (project), as stories 1.10 and 1.12 show them.

## Who (spec 1)

| Actor | Who cell | Decision |
|---|---|---|
| An account | ‹name at the time› | D-6 |
| An account through a token (story 1.19) | ‹name› via agent ‹token name› (story 1.19 adds) | D-6 |
| The host | The host (administrator recovery command) | D-12 |
| The holder of a reset link | Holder of a reset link | D-6 |
| The holder of an administrator recovery code | Holder of an administrator recovery code | D-12 |
| A failure entry's network address | ‹network address›, or Network address not known | D-4, D-6 |
| An overflow failure entry | Many network addresses | D-4 |

## Failure reasons (spec 1 declares them; spec 2 and 2b write them)

| Reason value | Event | Shown in the failure's Detail as |
|---|---|---|
| `wrong_password` | `signin` | wrong password |
| `unknown_address` | `signin` | unknown address |
| `deactivated` | `signin` | deactivated account |
| `wrong_code` | `signin` | wrong two-step code |
| `wrong_recovery_code` | `signin` | wrong recovery code |
| `wait` | `signin` | refused while waiting |
| `wrong_code` | `admin_recovery` | wrong administrator recovery code |
| `wait` | `admin_recovery` | refused while waiting |

Failure key: `‹event›|‹network address key›`, or `‹event›|many` for the overflow entry (D-4).

## The entries (spec 1 words them; the spec named writes them)

Mark: F = Failed, A = Administrative change. Each variant is a whole Detail cell.

| Kind | Group | Mark | What | Detail variants | Written by (spec) |
|---|---|---|---|---|---|
| `signed_in` | Sign-ins and sign-outs | | Signed in | With a password. ‹network› / With a password and a two-step code. ‹network› / With a password and a recovery code. ‹network› | `complete`, `secondStep` (2) |
| `signed_out` | Sign-ins and sign-outs | | Signed out | This browser's session ended. | `endSession`, a live session ended (2) |
| `signed_out_elsewhere` | Sign-ins and sign-outs | | Signed out everywhere else | Every other session of this account ended. / No other session was live. | `endOtherSessions` (2) |
| `signed_out_everywhere` | Sign-ins and sign-outs | A | Signed out everywhere | Account: ‹account›. Every session ended. / Account: ‹account›. No session was live. | `AccountAdminStore.signOut` (3b) |
| `signin_failed` | Failed sign-ins | F | Failed sign-in | ‹n› failed: ‹reason› ×‹count›, … (reasons in the table's order, only those above 0). Accounts tried: ‹name› (‹email›) ×‹count›, …; and ‹n› other accounts. / Accounts tried: none. ‹attempts› Who is the network address | `attempt`, `complete`, `secondStep` (2) |
| `admin_recovery_failed` | Administrator recovery | F | Failed administrator recovery | ‹n› failed: ‹reason› ×‹count›, …. ‹attempts› | `AdminRecoveryStore.attempt` (2b) |
| `password_changed` | Passwords and two-step verification | | Password changed | Other sessions ended. / Other sessions ended. The unused reset link was cancelled. / No other session was live. / No other session was live. The unused reset link was cancelled. | `AccountStore.changePassword` (3) |
| `password_reset` | Passwords and two-step verification | | Password reset with a reset link | Account: ‹account›. Link issued by ‹issuer name›. Every session ended. ‹network› | `ResetLinkStore.use` (3) |
| `recovery_codes_renewed` | Passwords and two-step verification | | Recovery codes renewed | The earlier recovery codes no longer work. | `renewRecoveryCodes` (3) |
| `two_step_on` | Passwords and two-step verification | | Two-step verification turned on | (empty) | `confirmTwoStep` (3) |
| `two_step_off` | Passwords and two-step verification | | Two-step verification turned off | (empty) | `turnOffTwoStep` (3) |
| `two_step_reset` | Passwords and two-step verification | A | Two-step verification reset | Account: ‹account›. Set-up is offered at their next sign-in. | `resetTwoStep` (3b) |
| `two_step_required` | Passwords and two-step verification | A | Two-step verification required | Account: ‹account›. | `setTwoStepRequired` (3b) |
| `two_step_not_required` | Passwords and two-step verification | A | Two-step verification no longer required | Account: ‹account›. | `setTwoStepRequired` (3b) |
| `invitation_issued` | Invitations and reset links | A | Invitation issued | To ‹email› as ‹role›. Projects: ‹name› (‹role›), …. Expires ‹time›. / … Projects: none. … / either, then: It replaces the earlier invitation to this email. | `createInvitation` (3b) |
| `invitation_accepted` | Invitations and reset links | | Invitation accepted | Account created as ‹role›, invited by ‹inviter name›. Added to ‹n› projects. Signed in. ‹network› / … Added to 1 project. … / … Added to no project. … | `acceptInvitation` (2b) |
| `invitation_cancelled` | Invitations and reset links | A | Invitation cancelled | To ‹email›. | `cancelOne` (3b) |
| `reset_link_issued` | Invitations and reset links | A | Reset link issued | Account: ‹account›. Expires ‹time›. | `issueResetLink` (3b) |
| `reset_link_cancelled` | Invitations and reset links | A | Reset link cancelled | Account: ‹account›. | `ResetLinkStore.cancel` (3b) |
| `setup_completed` | Accounts and roles | A | Set-up completed | Installation ‹installation name› created. First administrator: ‹name› (‹email›). ‹network› | `createFirstAdministrator` (2b) |
| `name_changed` | Accounts and roles | A through Administration | Name changed | Account: ‹account›. From ‹old name› to ‹new name›. (through Administration) / From ‹old name› to ‹new name›. (own) | `rename` (3b), `changeName` (3) |
| `email_changed` | Accounts and roles | A | Email changed | Account: ‹name›. From ‹old email› to ‹new email›. then any of, in this order: Every session ended. / Their unused reset link was cancelled. | `changeEmail` (3b) |
| `role_changed` | Accounts and roles | A | Installation role changed | Account: ‹account›. From ‹role› to ‹role›. then, for a demotion that cancelled any: Invitations and reset links they sent were cancelled. or, for a promotion that cancelled one: Their unused reset link was cancelled. | `changeRole` (3b) |
| `account_deactivated` | Accounts and roles | A | Account deactivated | Account: ‹account›. then any of, in this order: Every session ended. / Their unused reset link was cancelled. / Invitations and reset links they sent were cancelled. | `deactivate` (3b) |
| `account_reactivated` | Accounts and roles | A | Account reactivated | Account: ‹account›. | `reactivate` (3b) |
| `project_created` | Projects and members | A | Project created | Project: ‹project name›. | `createProject` (3b) |
| `member_added` | Projects and members | A | Member added | Project: ‹project name›. Account: ‹account›, as ‹role›. | `addMember` (3b) |
| `member_role_changed` | Projects and members | A | Project role changed | Project: ‹project name›. Account: ‹account›. From ‹role› to ‹role›. | `MembershipStore.changeRole` (3b) |
| `member_removed` | Projects and members | A | Member removed | Project: ‹project name›. Account: ‹account›, who was ‹role›. | `removeMember` (3b) |
| `admin_recovery_issued` | Administrator recovery | A | Administrator recovery code issued | For ‹account›. Expires ‹time›. Recorded when the installation first saw the code. / For ‹email›, which is not an active administrator. Expires ‹time›. Recorded when the installation first saw the code. | `AdminRecoveryStore.attempt` (2b) |
| `admin_recovery_used` | Administrator recovery | A | Administrator access recovered | Account: ‹account›. Password set. Two-step verification reset. Every session ended. ‹network› / … Password set. Every session ended. ‹network› (two-step was off) | `AdminRecoveryStore.use` (2b) |

`email_changed` names the account by ‹name› alone because its two emails follow. A no-op change (the same role, name, email, active state or requirement) writes nothing, so it has no entry.

## Route summary (`shared/routes.ts`, spec 1)

| Route | Summary |
|---|---|
| `activity` | The installation's activity log, for a signed-in administrator: entries newest first, filtered by person, kind and time, at most 500 an answer with a cursor for the next. Changes nothing. |

## Seed route (acceptance build only, spec 6)

| Route | Summary |
|---|---|
| `activitySeed` | Acceptance build only: appends up to 1,000 numbered entries for the export check. Absent from every other build. |

Seeded entries are `name_changed` entries of the signed-in administrator through Administration, from "Acceptance seed ‹n›" to their name, so they read and export as ordinary entries; no new text (D-17).

## Amendment of 2026-12-10 (story 1.14's whole-story review, #3, #4 and #5)

Added after the freeze; the text above is unchanged and these lines take precedence where they differ. Each ruling is Kevin's (he accepted Claude's recommendation on each, 2026-12-10).

| Where | Text | Ruling |
|---|---|---|
| Export, while exporting, one entry (status) | Exporting… 1 entry | #3 |
| Export, done, one entry (status) | Exported 1 entry. | #3 |
| `signin_failed` Detail, failures on accounts beyond the 20 named | Accounts tried: ‹name› (‹email›) ×‹count›, …; and ‹n› more failures on other accounts. It replaces "and ‹n› other accounts": the number counts failed attempts, not accounts (D-4), and what is counted or stored is unchanged, so entries already written read the new words with their stored count. | #4 |
| `signin_failed` Detail, one such failure | …; and 1 more failure on another account. It replaces #3's singular "and 1 other account". | #3, #4 |
| `admin_recovery_used` Detail, when the use cancelled a live reset link for the account | Account: ‹account›. Password set. [Two-step verification reset.] Every session ended. Their unused reset link was cancelled. ‹network›. The sentence follows "Every session ended.", as in `email_changed` and `account_deactivated`, and only when the entry's detail flag `resetLinkCancelled` is set; an entry without it (every entry written before this amendment) reads as before. | #5 |
