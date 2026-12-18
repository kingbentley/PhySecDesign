# Story 1.17: wording (frozen 2026-12-17; D-16 and D-22 ruled (a) by Kevin, D-15 Claude, accepted on Kevin's instruction)

Every line this story shows, sends or logs. "New" is new wording, approved with D-16. "UX" is the UX specification's own text. "Reused" is unchanged and already tested. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised.

Amended 2026-12-18 by the whole-story review's fix round, on the product owner's rulings of that date (D-30, D-32 to D-34, and finding 7): the lines marked so below. **One text is proposed and awaits the product owner's approval:** the question before email is turned off.

## Refusals (`shared/refusal.ts`)

| Code | Status | Text | Source |
|---|---|---|---|
| `email_off` | 409 | Email is not working on this installation. An administrator can set it up in Settings. | New |
| `email_limit` | 429 | This installation has sent as many messages as it may in an hour. Try again later. | New |
| `email_needs_https` | 409 | Email needs a public address that starts with https://. Change the public address first. Nothing was changed. | New |
| `password_reset_email_off` | 409 | Ask an administrator for a reset link. | UX S-26 |

Reused: `settings_changed`, `invalid_input`, `administrator_only`, `not_signed_in`, `account_changed`, `access_changed`, `two_step_setup_required`, `origin_refused`, `invitation_unusable`, `invitation_cancelled`, `reset_link_unusable`, `reset_link_cancelled`, `updating`, `internal_error`. `deployment_key_missing` and `deployment_key_mismatch` speak of two-step verification; in the Email group and the invite panel their text is replaced on the page by the line "Key" below (New).

## Settings, Email group (S-33; build 7)

Placed between Sign-in and Maps (UX S-33's order).

| Where | Text | Source |
|---|---|---|
| Group heading | Email | UX |
| Group lead | Without email, administrators copy invitation and reset links and pass them on. With email, Site Survey Design can send them. | New |
| State: off | Email is off. | New |
| State: saved, not working yet | Email is not in use yet. Send a test message to start using it. | New |
| State: working | Email is working. The service last accepted a message on ‹date and time›. | New |
| Last failure | The last message failed on ‹date and time›: ‹reason›. | New |
| Service label; choices | Email service; Off, Resend, Postmark | New (UX: "off, or server details") |
| Sender label; hint | Sender address; The address messages come from. Your email service must have approved it. | New |
| Sender not valid | Enter the email address messages come from. | New |
| Key label; hint | Service key; Paste the service's API key. It is stored encrypted and never shown again in full. | New, after story 1.15's map key |
| Key state | Saved key ending in ‹last4›, saved by ‹name› on ‹date and time›. | Reused |
| Key hint when one is saved | Leave this empty to keep the saved key. | New |
| Key not valid | Enter a key of 20 to 200 characters with no spaces. | Reused |
| Key needed (first save, or another service) | Enter the key for this service. | New |
| Key (either deployment key refusal, after "Not saved: " or "Not sent: ") | this installation's deployment key is missing or does not match, so the service key cannot be protected or read. Ask the person who deployed it. | New |
| Notice (information icon, no bold lead) | Your email service can read the messages it carries, reset links included. Choose one your organisation trusts. | New (D-17) |
| Save, Saving, stale, no answer, Reload, Nothing changed | as the other groups | Reused |
| Change sentences | Email service changed from ‹old› to ‹new›. Sender address changed from ‹old› to ‹new›. Service key saved. / replaced. / removed. | New |
| Button; while sending | Send a test message; Sending… | UX; New |
| Test accepted | The service accepted a test message to ‹the administrator's email›. Check that it arrived. | New |
| Test refused | Not sent: the service refused the message (‹status›). The service said: ‹cleaned words› | New; the second sentence only when there are words |
| Test, not confirmed | Not known whether the message was sent: the service did not confirm it. | New |
| Test, group changed by someone else | Not sent: these settings were changed by someone else since you opened them. (with Reload) | New, after story 1.15's |
| Test, email turned off meanwhile | Not sent: ‹`email_off`'s text› | New |
| Test, no answer from this installation | Not known whether the message was sent: there was no answer. Check the mailbox before trying again. | New |
| Test, limit | Not sent: ‹`email_limit`'s text› | New |
| Test, refused for anything else (finding 7; approved as built 2026-12-18) | Not sent: ‹the refusal's text›, for every other known refusal, such as `updating`, `invalid_input`, `administrator_only` and `account_changed`; for `not_signed_in` and `access_changed` once the same person has signed in again | Reused texts |
| Button held while the form has unsaved changes | Save your changes before sending a test message. | New |
| Before Off is saved while email is on (D-34): title | Turn off email? | **Proposed, awaiting the product owner's approval** |
| the same: text | The service key and the sender address will be deleted, and "Forgot password" will tell people to ask an administrator. You can set up email again later. | **Proposed, awaiting the product owner's approval** |
| the same: buttons | Turn off email; Keep it | **Proposed, awaiting the product owner's approval** ("Keep it" is story 1.15's) |

‹reason›: "the service refused it (‹status›)", "the service did not confirm it", "the service key could not be read". The line goes when a later message is accepted.

## Sign-in page (S-26; build 8)

| Where | Text | Source |
|---|---|---|
| Control under the form | Forgot password | UX |
| Without email: shown when it is pressed | Ask an administrator for a reset link. | UX |
| With email: heading; lead | Reset your password; Enter your email. If it has an account here, we will send a link to set a new password. | New |
| Field; button; while sending | Email; Send reset link; Sending… | New |
| Email not valid | Enter your email address, of at most ‹n› characters. | Reused |
| The one reply, for every email | If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator. | New |
| No answer, or any other failure | We could not send that request. Check the connection and try again. | New |
| Link back | Back to sign in | Reused |

## Reset page (S-27; builds 3 and 8)

| Where | Text | Source |
|---|---|---|
| Lead for an emailed link | This link sets a new password for the account ‹email› on ‹installation›. | New (D-9) |
| Lead for an administrator's link | story 1.11's, unchanged | Reused |
| Link on a refused link's page | Go to sign in | New (D-22) |

## Invite panel (S-30; build 9)

| Where | Text | Source |
|---|---|---|
| Button, only while email is working | Email it | UX |
| After one was accepted | Email it again | New |
| While sending | Sending… | New |
| Accepted | Sent to ‹email›. You can still copy the link. | New |
| Refused by the service | Not sent: the email service refused the message. Copy the link instead. | New |
| Not confirmed | Not known whether it was sent: the email service did not confirm it. Copy the link to be sure. | New |
| No answer from this installation, or any other failure | Not known whether it was sent: there was no answer. Copy the link to be sure. | New |
| Updating | Not sent: ‹`updating`'s text› | Reused text |
| Limit, email off, key | Not sent: ‹the line above for that refusal› Copy the link instead. | New |
| The invitation was cancelled or used | the refusal's text | Reused |
| `administrator_only` (D-32, 2026-12-18; was "Not saved: ") | Not sent: access changed. | Story 1.10's, with "Not sent: " |
| `account_changed` (D-32, 2026-12-18; was "Not saved: ") | Not sent: ‹`account_changed`'s text› | Reused text |

## Users (S-30; build 9)

| Where | Text | Source |
|---|---|---|
| Unused links, Issued by, for an emailed link | Forgot password | New |

## Activity (S-36; builds 1 to 6 write, build 9 tests the page)

| Kind | Group | What | Detail | Source |
|---|---|---|---|---|
| `setting_changed` | Settings | Setting changed | Email service: from ‹old› to ‹new›. / Sender address: from ‹old› to ‹new›. Off and no sender read "Off" and "None". | New labels |
| `setting_secret_changed` | Settings | Secret setting changed | Email service key saved. / replaced. / removed. | New label |
| `reset_link_emailed` | Invitations and reset links | Reset link emailed | Account: ‹name› (‹email›). Asked for on the sign-in page. Expires ‹time›. When it cancelled an administrator's unused link, also: The earlier unused reset link was cancelled. When not confirmed, also: The email service did not confirm the message. | New; the account D-30 and the cancelled link D-33, 2026-12-18 |
| `reset_notice_not_sent` | Invitations and reset links | Reset notice not sent | Account: ‹name› (‹email›). The email telling the account's owner that an administrator issued a reset link was not sent or not confirmed. | New; the account D-30, 2026-12-18 |
| `email_limit_reached` | Invitations and reset links | Message limit reached | 10 "Forgot password" requests an hour from this network address. / Account: ‹name› (‹email›). 3 reset messages an hour to this account. / 100 messages an hour from this installation. / More network addresses reached the "Forgot password" limit. | New; the account D-30, 2026-12-18 |
| `password_reset` without an issuer | Passwords and two-step verification | Password reset with a reset link (the kind's one title, story 1.14; corrected 2026-12-17 after build 3) | Used an emailed reset link. | New Detail |

Who, for an entry made by "Forgot password": the network address, or "Network address not known" (reused).

## Messages (plain text; builds 2, 4 and 6)

Each ends with a line of its own: "Sent by Site Survey Design for ‹installation›." Times are written as "‹day month year, hh:mm› UTC". All New.

**Test.** Subject: `Test message from ‹installation›`

> This is a test message from Site Survey Design. If you can read it, email works for ‹installation›.
> ‹administrator› sent it from Settings.

**Reset by email.** Subject: `Reset your password for ‹installation›`

> Hello ‹name›,
>
> Someone asked to reset the password of your account on ‹installation›. To set a new password, open this link:
>
> ‹link›
>
> It works once, for 1 hour. If you did not ask for this, ignore this message: your password has not changed.

**Invitation.** Subject: `‹inviter› invited you to ‹installation›`

> Hello ‹name›,
>
> ‹inviter› invited you to ‹installation› on Site Survey Design. To set your password and sign in, open this link:
>
> ‹link›
>
> It works once, until ‹time›. If you did not expect this, ignore this message.

**Notice to the owner.** Subject: `A password reset was issued for your account on ‹installation›`

> Hello ‹name›,
>
> ‹administrator› issued a link to reset the password of your account on ‹installation›. Your current password works until that link is used.
>
> If you did not ask for this, speak to an administrator you know.

## Route summaries (`shared/routes.ts`)

| Route | Summary |
|---|---|
| `settings` (amended) | adds: the email service, sender, whether email is working, and the last failure |
| `settingsEmail` | Saves the email service, its sender address and key, or turns email off, given the group's version; stores the key encrypted and answers only its last 4 characters and what changed. |
| `settingsEmailTest` | Sends a test message to the signed-in administrator's own email with the saved details; answers whether the service accepted it. |
| `invitationEmail` | Sends a live invitation's link, given its secret, to the invited email; answers whether the service accepted it. |
| `passwordForgot` | Asks for a password reset message to an email; answers the same for every email. |
| `session` (amended) | adds, when signed out: whether a password reset can be sent by email |
| `resetLinkRead` (amended 2026-12-17, build 5) | "who issued it" becomes "who issued it, if an administrator did" |
| `accounts` (amended 2026-12-17, build 5) | "issuer" becomes "issuer, if an administrator issued it," |
