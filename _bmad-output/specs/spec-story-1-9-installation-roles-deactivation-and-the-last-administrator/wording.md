# Story 1.9: wording (frozen 2026-12-02; Claude's text, ruled with D-2 to D-10, D-3 and D-8 by Kevin, the rest Claude, accepted on Kevin's instruction, 2026-12-02)

Exact text for every refusal this story adds or reuses. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts`: a plain sentence on what happened, "Nothing was changed." where a change was refused, and the next step where there is one.

## New refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `user_changed` | 409 | This person's account was changed since this page read it. Nothing was changed. Read it again. | A role change, deactivation or reactivation whose version differs from the account's (D-3, D-4); most often after the person renamed themselves or another tab changed the account (review finding A17) |
| `last_administrator` | 409 | This is the only active administrator. Make another person an administrator first. Nothing was changed. | Demoting or deactivating the last active administrator (D-5; FR-68) |
| `account_deactivated` | 409 | This account is deactivated. Reactivate it first. Nothing was changed. | Adding a deactivated account to a project (D-7) |

## Reused (text unchanged)

| Code | Text | New use |
|---|---|---|
| `access_changed` | Your access does not allow this, or it has changed. Nothing was changed. | Every gated request of a session ended by deactivation, while the account stays deactivated (D-2). (Clarified 2026-12-03, pull request 20 review round 1: past the session's kept time the answer is `not_signed_in`, as that row says.) Its comment in `shared/refusal.ts` also names "or a session ended by deactivation (story 1.9)". |
| `account_not_found` | There is no such account on this installation. | An unknown `userId` on the three changes (D-4) |
| `administrator_only` | Only an administrator can do this. | The accounts read and the three changes by a standard user; the second of two simultaneous requests whose caller the first demoted (D-5) |
| `account_changed` | This page was showing a different account from the one now signed in. Nothing was changed. | The three changes with another page's `accountId` (D-4) |
| `not_signed_in` | Sign in to do this. | An old cookie after reactivation or past its kept time; D-2's named exceptions |
| `signin_failed` | That email and password do not match. | Sign-in of a deactivated account, and its completion after a deactivation (D-9) |
| `second_step_expired` | This sign-in has expired. Sign in again with your email and password. | The second step after a deactivation removed the pending sign-in (D-9) |
| `invitation_unusable` | This invitation link no longer works. It may have been used, replaced by a newer invitation, or expired. Ask an administrator for a new one. | A link of an invitation cancelled by its sender's deactivation (D-8) or (amended 2026-12-03, following Kevin's ruling of that day extending D-8) its sender's demotion; story 1.11 gives cancelled links their own wording |
| `invalid_input` | (story 1.1's text, naming the field) | A malformed `userId`, `role` or `version` (D-4) |
| `origin_refused` | (story 1.3's text) | The three changes without the app's header or from another origin (standing rule 13) |

## Page (spec 4, D-10)

No new text. The deactivated person sees story 1.6's session-ended dialog, unchanged, and the sign-in page's `signin_failed` message. The account menu shows or hides "Invite a person" (story 1.4's label) and the projects list "Create project" (story 1.7's label) by role. When the session read after a refusal cannot be checked, the form shows the refusal's own message (`access_changed`'s for a deactivation).

## Route summaries (`shared/routes.ts`, read by people in the route list)

| Route | Summary |
|---|---|
| `accounts` | The installation's accounts, for a signed-in administrator: each account's identifier, name, email, installation role, whether it is active, and version, sorted by name, then email. |
| `accountRole` | Changes an account's installation role, given the version the page read, for a signed-in administrator and the account the page shows; a demotion cancels the invitations the account sent that have not been accepted; refuses to demote the last active administrator. (Amended 2026-12-03, following Kevin's ruling of that day that a demotion cancels the invitations the account sent. Reworded 2026-12-04, SCRUM-312: it said "cancels the account's unused invitations", which could be read as invitations to the account; Claude's words, ruled with the rest of SCRUM-312, not yet seen by Kevin.) |
| `accountDeactivate` | Deactivates an account, given the version the page read, for a signed-in administrator and the account the page shows: it cannot sign in, every session it had ends, and the invitations it sent that have not been accepted are cancelled; refuses the last active administrator. (Reworded 2026-12-04, SCRUM-312: it said "its unused invitations are cancelled", for the same reason.) |
| `accountReactivate` | Reactivates a deactivated account, given the version the page read, for a signed-in administrator and the account the page shows; its earlier sessions stay ended. |
