# Story 1.11: wording (ruled 2026-12-04 with the decisions it cites; Claude's text, D-3, D-6, D-9, D-22 and D-27 ruled by Kevin, the rest Claude, accepted on Kevin's instruction; frozen 2026-12-04)

Exact text for everything new the person sees, and every refusal this story adds or reuses. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts` and stories 1.5, 1.6 and 1.10's wording files: a plain sentence on what happened, "Nothing was changed." where a change was refused, and the next step where there is one. A refused Administration change shows "Not saved: " followed by its reason (standing rule 11; story 1.10's D-17, D-18). Dates are written as story 1.10's wording file says (`en-GB`, the viewer's time zone): a link's expiry as day, month name, year and 24-hour time; the notice's date as day, month name and year.

## New refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `reset_link_unusable` | 410 | This reset link no longer works. It may have been used, or it expired. Ask an administrator for a new one. | A used, expired, unknown or malformed reset link, on read and use (D-8) |
| `reset_link_cancelled` | 410 | This reset link was cancelled and is no longer valid. Ask an administrator for a new one. | A cancelled reset link, or one whose account is deactivated (D-8, D-22) |
| `invitation_cancelled` | 410 | This invitation was cancelled and is no longer valid. Ask an administrator for a new one. | An invitation with `cancelled_at`, on read and accept (D-8, D-9) |
| `link_gone` | 409 | This link was already used, cancelled or replaced, or it expired. Nothing was changed. | Cancelling a link that is no longer live (D-10) |
| `two_step_setup_required` | 403 | Set up two-step verification to continue. An administrator requires it for your account. | Any gated request but set-up's from an account required and not set up (D-16) |
| `two_step_required` | 409 | An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed. | Turning off while required (D-18; criterion 19) |
| `two_step_self_required` | 409 | Turn on two-step verification for your own account in My account first. Nothing was changed. | Requiring it for oneself while one's own is off (D-15) |
| `account_is_yours` | 403 | This is your account: change your password or two-step verification in My account. Nothing was changed. | Issuing a reset link or resetting two-step on one's own account (D-28) |

## Changed (story 1.10's text)

| Code | New message | Decision |
|---|---|---|
| `account_email_invited` | An invitation is waiting for that email. Cancel it in Users first. Nothing was changed. | D-21 (ruled 2026-12-04, Claude, accepted on Kevin's instruction; **Claude's wording, not yet seen by Kevin**) |

## Reused (text unchanged)

| Code | New use |
|---|---|
| `account_not_found` | An unknown `userId` on the new changes |
| `account_deactivated` | Issuing a reset link for a deactivated account (D-2) |
| `user_changed` | `accountTwoStepRequire` with another version or the value already held (D-15) |
| `two_step_off` | Resetting two-step for an account with none (D-13) |
| `administrator_only` | The new administrator routes for a standard user; on the page, "Not saved: access changed." |
| `account_changed` | The new changes with another page's `accountId` |
| `invalid_input` | A malformed field; a reset password breaking a rule (field `password`) |
| `origin_refused` | The new changes and the reset read and use without the app's header or from another origin |
| `signin_busy` | The reset use when the hash queue is full |
| `second_step_expired` | A second step under way when its account's two-step is reset (D-13) |
| `invitation_unusable` | Unchanged for used, replaced, expired and unknown invitations |
| `deployment_key_missing`, `deployment_key_mismatch` | Requiring two-step for an account without it while set-up is impossible (D-15) |
| `account_password_wrong` | A password change whose ticket's `hash_identity` differs (D-23) |
| `second_step_recovery_code_wrong` | An old recovery code after a two-step reset (D-13; criterion 9) |
| `not_signed_in` | An old cookie after a reset link's use (D-4); the new routes signed out |
| `signin_failed` | The old password after a reset link's use (D-4) |
| `two_step_already_on`, `two_step_setup_expired` | The set-up-only dialog's closing and restart (D-17) |

## Reset page (S-27, `/reset`, spec 4)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Reset your password · Site Survey Design | D-7 (the invitation page's pattern) |
| While reading | Checking the reset link… | D-7 |
| Heading | Set a new password | D-7 |
| Lead | ‹administrator› issued this link to reset the password of the account ‹email› on ‹installation name›. | D-4, D-7 |
| Fields | New password (with story 1.4's live rule list, reused: its labels and "Met" / "Not yet met"); New password again | D-7 |
| Field checks (page) | "Use 12 to 128 characters." (reused); "The password must not be the same as your email." (reused); "The two passwords do not match." (reused) | D-7 |
| Button; while sending | Set password; Setting… | D-7 |
| Success | Your password was changed and every session of this account has ended. Sign in with your new password. — link: Sign in | D-4 |
| Refused link | the refusal's message, its first sentence as the heading and the rest below, as the invitation page shows `invitation_unusable` | D-8 |
| No answer to the use | The password may have been changed. Try signing in with the new one; if it does not work, ask an administrator for a new link. | D-4 |
| Address opened without a secret | Open the reset link again to continue. | D-7 (the invitation page's `reopen` pattern) |
| Can not check (heading; text; button) | Reset link; We could not check this reset link. Check the connection and try again.; Try again | D-7 (review A9) |
| Updating | Site Survey Design is updating. Try this reset link again in a moment. — button: Try again | D-7 |
| Busy (the use answered `signin_busy`) | `signin_busy`'s message, by the form; the form stays | D-7 |

## Sign-in (spec 4 and spec 7)

| Where | Text | Decision |
|---|---|---|
| Notice after the first sign-in after a reset (status, with button Dismiss) | Your password was reset by ‹administrator› on ‹date›. If you did not ask for this, tell an administrator. | D-6; criterion 6 |
| Offer after a two-step reset, or after a reset link's use with two-step off | story 1.5's "Protect your account" offer (reused unchanged), its last button "Continue to Site Survey Design" | D-14 |
| Order | the offer or the set-up-only dialog first; the notice on the page reached after | D-6 |

## Set-up-only dialog (spec 7)

| Where | Text | Decision |
|---|---|---|
| Heading | Set up two-step verification | D-17 |
| Lead | An administrator requires two-step verification for your account. Set it up to continue. Anything you were doing stays on this page. | D-17 |
| Steps | story 1.5's "Turning on" steps 1 to 3 (reused unchanged); step 3's button "I have saved my codes" | D-17 |
| Button | Sign out | D-17 |

## My account (spec 7)

| Where | Text | Decision |
|---|---|---|
| Two-step section, while required | Required by an administrator.; required and off: the "Required but not set up" chip (shape as in Users) | D-18 |
| Turn off refused | `two_step_required`'s message, by the Turn off form | D-18 |

## Invitation page (spec 1)

| Where | Text | Decision |
|---|---|---|
| Cancelled invitation | `invitation_cancelled`'s message, its first sentence as the heading and the rest below, as `invitation_unusable` is shown | D-8 (review S10) |

## Users (specs 5 and 6)

| Where | Text | Decision |
|---|---|---|
| Two-step values (status chips) | On; Off; Required but not set up (an Invited row: Off) | D-19; criterion 12 |
| Section heading | Unused links | D-11 |
| Table caption | Invitations and reset links not yet used | D-11 |
| Column headers | Link, For, Issued by, Expires, (no header text; visually hidden "Actions") | D-11 |
| Link values | Invitation; Password reset | D-11 |
| For | ‹name› (‹email›) | D-11 |
| Row button | Cancel (accessible name "Cancel the ‹link kind› for ‹name›") | D-10 |
| None | No unused links. | D-11 |
| Beyond the cap | Only the first 2,000 reset links, by expiry, are shown. / Only the first 2,000 invitations, by email, are shown. (story 1.10's, reused) | D-11 |
| After Cancel | Cancelled. The link no longer works. | D-10 |
| Cancel refused, link gone | Not saved: `link_gone`'s message (the list is read again) | D-10 |

## A user's detail (spec 5)

| Where | Text | Decision |
|---|---|---|
| Section headings | Password; Two-step verification | D-19 |
| Password, no live link | Issue a reset link — hint: The current password keeps working until the link is used. The link works once, for 24 hours. | D-2, D-19 |
| Password, live link | A reset link is waiting, expires ‹date›. — button: Cancel | D-19 |
| Password, deactivated account | Reactivate this person to issue a reset link. | D-2 |
| Link panel after issuing | Reset link for ‹name› — the link (read-only field, label "Reset link") — button: Copy link / Copied — Expires ‹date›. Copy it now: it is not shown again. | D-2, D-12 |
| Copy failed | Select the link and copy it. (reused from the invite panel) | D-2 |
| Status after issuing | Reset link issued. (reply `replaced: true`: Reset link issued. The earlier link no longer works.) | D-2, D-20 |
| Own account (in place of Issue a reset link and Reset two-step verification) | This is your account: change your password or two-step verification in My account. | D-28 |
| Two-step, required | Required by an administrator. | D-19 |
| Buttons | Reset two-step verification (when On); Require two-step verification / Remove the requirement | D-19 |
| Confirm reset | Reset ‹name›'s two-step verification? Their authenticator app and recovery codes stop working. They sign in with their password alone and are offered set-up again. Their sessions stay signed in. (required: Reset ‹name›'s two-step verification? Their authenticator app and recovery codes stop working. Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.) — Reset two-step verification / Cancel | D-13, D-20 (review E8) |
| Confirm require | Require two-step verification for ‹name›? If they have not set it up, they must do so before anything else, from their next request. — Require / Cancel | D-15, D-20 |
| Status after a change | Two-step verification reset. / Two-step verification required. / Requirement removed. / Cancelled. The link no longer works. | D-20 |
| Refused, role removed | Not saved: access changed. (reused) | story 1.10's D-17 |
| Refused, other reasons; no answer | story 1.10's lines (reused) | story 1.10's D-18 |

## Route summaries (`shared/routes.ts`)

| Route | Summary |
|---|---|
| `accountResetLink` | Issues a single-use password reset link for another, active account, for a signed-in administrator and the account the page shows; answers the link once with its expiry, 24 hours later, and whether an earlier link was replaced. Cancels any earlier unused reset link of the account; the current password keeps working until the link is used. |
| `accountResetLinkCancel` | Cancels an unused password reset link by its link identifier, for a signed-in administrator and the account the page shows. |
| `invitationCancel` | Cancels an unused invitation by its link identifier, for a signed-in administrator and the account the page shows. |
| `resetLinkRead` | Reads a password reset link by its secret, for the reset page: who issued it, the installation's name, the account's email and name. Writes nothing. |
| `resetLinkUse` | Sets a new password with a password reset link, once: ends every session of the account, clears its sign-in wait and leaves two-step verification as it was. Signs nobody in. |
| `accountTwoStepReset` | Resets an account's two-step verification, for a signed-in administrator and the account the page shows: its authenticator and recovery codes stop working. |
| `accountTwoStepRequire` | Requires two-step verification for an account, or removes the requirement, given the version the page read, for a signed-in administrator and the account the page shows. |
| `accounts` (amended) | as story 1.10's, adding each account's two-step requirement, each invitation's link identifier, and the unused reset links with their account, issuer and expiry. |
| `accountDetail` (amended) | as story 1.10's, adding the two-step requirement and the account's unused reset link. |
| `twoStepState` (amended) | as before, adding whether an administrator requires two-step verification for the account. |
| `session` (amended) | as before, adding whether the signed-in account must set up two-step verification before anything else. |
| `signIn`, `secondStep` (amended) | as before, adding the once-only password-reset notice and two-step offer. |
