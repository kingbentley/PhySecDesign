# Story 1.9: wording (draft, awaiting rulings; Claude's text, with D-2, D-3, D-5, D-7 and D-10)

Exact text for every refusal this story adds or reuses. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts`: a plain sentence on what happened, "Nothing was changed." where a change was refused, and the next step where there is one.

## New refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `user_changed` | 409 | This person's account was changed by someone else. Nothing was changed. Read it again. | A role change, deactivation or reactivation whose version differs from the account's (D-3, D-4); worded like `membership_changed` |
| `last_administrator` | 409 | This is the only active administrator. Make another person an administrator first. Nothing was changed. | Demoting or deactivating the last active administrator (D-5; FR-68) |
| `account_deactivated` | 409 | This account is deactivated. Reactivate it first. Nothing was changed. | Adding a deactivated account to a project (D-7) |

## Reused

| Code | Text (unchanged) | New use |
|---|---|---|
| `access_changed` | Your access does not allow this, or it has changed. Nothing was changed. | Every gated request of a session ended by deactivation, while the account stays deactivated (D-2). Its comment in `shared/refusal.ts` changes from "a live signed-in account refused a change on an existing project because of its membership or role" to also name "or a session ended by deactivation (story 1.9)". |
| `account_not_found` | There is no such account on this installation. | An unknown `userId` on the three changes (D-4) |
| `administrator_only` | Only an administrator can do this. | The accounts read and the three changes by a standard user; the second of two simultaneous demotions whose caller the first demoted (D-5) |
| `signin_failed` | That email and password do not match. | Sign-in of a deactivated account (D-9, unchanged) |
| `not_signed_in` | Sign in to do this. | An old cookie after reactivation (D-2) |
| `account_changed` | This page was showing a different account from the one now signed in. Nothing was changed. | The three changes with another page's `accountId` (D-4) |

## Page (spec 4, D-10)

No new text. The deactivated person sees story 1.6's session-ended dialog, unchanged, and the sign-in page's `signin_failed` message. The account menu shows or hides "Invite a person" (story 1.4's label) by role.

## Route summaries (`shared/routes.ts`, read by people in the route list)

| Route | Summary |
|---|---|
| `accounts` | The installation's accounts, for a signed-in administrator: each account's identifier, name, email, installation role, whether it is active, and version, sorted by name, then email. |
| `accountRole` | Changes an account's installation role, given the version the page read, for a signed-in administrator and the account the page shows; refuses to demote the last active administrator. |
| `accountDeactivate` | Deactivates an account, given the version the page read, for a signed-in administrator and the account the page shows: it cannot sign in and every session it had ends; refuses the last active administrator. |
| `accountReactivate` | Reactivates a deactivated account, given the version the page read, for a signed-in administrator and the account the page shows; its earlier sessions stay ended. |
