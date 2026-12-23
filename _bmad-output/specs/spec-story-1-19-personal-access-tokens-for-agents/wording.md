# Story 1.19: wording (approved by the product owner, 2026-12-19, D-25)

Every new or changed visible line. ‹…› is a filled-in value. Dates are written as the page already writes them ("6 December 2026, 14:05"). A builder adds no other text; anything missing is raised.

## My account, Access tokens (build 10)

| Where | Text |
|---|---|
| Heading | Access tokens |
| Lead | A token lets an AI agent or another program act for you. It can never do more than you can, and you can revoke it at any time. |
| Agent access off | Agent access is turned off for this installation. |
| No tokens | You have no access tokens. |
| Button | Create token |
| Ten active | You have 10 active tokens, the most allowed. Revoke one to create another. |
| Could not be read | Access tokens could not be loaded. Check the connection and try again. (with "Try again") |
| List, name for assistive technology | Your access tokens |
| Columns | Name, Kind, Projects, Expires, Created, Last used, State |
| Kind | Read only; Read and draft |
| Projects | All of my projects; the chosen projects' names; None left |
| Last used, never | Never |
| State chips | Active; Expires soon; Expired; Revoked |
| Under Revoked, unless the owner did it | Activity's ‹reason› (below), so the owner sees why an agent stopped |
| Under Expired, or an expiry that was moved, after a lower maximum | The longest lifetime was lowered. |
| Button in a row | Revoke (read as "Revoke ‹name›") |
| Revoke, question | Revoke "‹name›"? |
| Revoke, line under the question, before the text (approved 2026-12-22; build 12b) | Created ‹date and time›. |
| Revoke, text | It stops working at once and cannot be turned on again. What it has done stays. |
| Revoke, buttons | Revoke token; Keep it |
| Done | "‹name›" was revoked. |
| It had already expired (approved 2026-12-22; build 12) | "‹name›" had already expired. |
| Heading of the column that holds Revoke, for screen readers only (approved 2026-12-22; build 12) | Revoke |
| Not known | Not known whether the token was revoked: there was no answer. The list was read again. |
| Beside "Sign out everywhere else", and beside the password change | Your access tokens keep working. Revoke any you do not recognise under Access tokens. |

"Expires soon" is shown in the last 7 days.

## Create token (build 10)

| Where | Text |
|---|---|
| Heading | Create token |
| Name label; hint | Name; For example "Claude on my laptop". It is shown beside everything the token does. |
| Name not valid | Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token. |
| Kind label | What it may do |
| Read only | Read only. It can look at your projects and change nothing. |
| Read and draft | Read and draft. It can also prepare changes in projects where you are an Editor. |
| Under both | Approving, issuing, closing out and recording results always need a person. |
| Projects label | Projects |
| Choices | All of my projects; Chosen projects |
| Hint for all | Includes projects you join later, and leaves out those you leave. |
| Hint for chosen | If you are removed from a project, the token loses it for good. |
| For an administrator | Tokens reach only projects you are a member of, even though you are an administrator. |
| Member of none | You are not a member of any project yet. |
| None chosen | Choose at least one project. |
| More than 200 chosen | Choose at most 200 projects. |
| Expires label; hint | Expires after this many days; At most ‹max› days. It would expire on ‹date and time›. With a longest lifetime of 1: At most 1 day. (approved 2026-12-22; build 12) |
| Days not valid (the page's own check; the server's refusal is `token_expiry`, below) | Enter a whole number of days from 1 to ‹max›. |
| Password label; hint (D-2) | Your current password; A token keeps working after you sign out, so we check that it is you. |
| Password empty (approved 2026-12-22) | Enter your current password. |
| Projects field refused by the server (approved 2026-12-22) | Choose at least one project. |
| Buttons | Create token; Cancel. While sending: Creating… |
| No answer | Not known whether the token was created: there was no answer. Look in the list. If it is there, revoke it and create another. |

## The new token (build 10)

| Where | Text |
|---|---|
| Heading | "‹name›" is ready |
| Token label | Access token |
| Notice | You will not see this token again. Copy it now and give it only to the agent it is for. Anyone who has it can use it. |
| Copy; copied; could not copy | Copy token; Copied.; Could not copy. Select the token and copy it yourself. |
| Address label | API address |
| Second address label, once `/mcp` exists (D-20) | MCP endpoint address |
| Copy beside an address | Copy address |
| An address could not be copied (approved 2026-12-22; build 12) | Could not copy. Select the address and copy it yourself. |
| Button | Done |
| Closing before it was copied, question | Close without copying the token? |
| Text | You will not see it again. You would have to revoke it and create another. |
| Buttons | Go back; Close anyway |

## Settings, Agent access (build 11)

| Where | Text |
|---|---|
| Group heading | Agent access |
| Switch label | Let people create access tokens for AI agents |
| Choices | On; Off |
| Line under it | Agents act for the person who made the token and can never do more than that person. On a private network, only agents running inside it can connect. |
| Lifetime label; hint | Longest lifetime of a token, in days; From 1 to 365. |
| Lifetime not valid | Enter a whole number of days from 1 to 365. |
| Address labels | API address; MCP endpoint address (as above) |
| Copy beside an address, as read by assistive technology (approved 2026-12-22) | Copy address: API address; Copy address: MCP endpoint address |
| An address could not be copied (approved 2026-12-22) | Could not copy. Select the address and copy it yourself. |
| Turn off, question; text | Turn off agent access?; Every token stops working at once. Tokens are kept: turning it on again brings back those that have not expired or been revoked. |
| Turn off, buttons | Turn off agent access; Keep it on |
| Lower, question; text | Shorten the longest lifetime to ‹n days›?; Tokens that would last longer are shortened, counted from the day they were made. Those already older stop working now. Raising it again does not bring back the time. |
| Lower, buttons | Shorten it; Keep ‹n days› |
| Added to the saved line | ‹n› tokens now expire sooner. / 1 token now expires sooner. ‹n› tokens expired. / 1 token expired. |

Change sentences:

| Setting | Page | Activity, Detail |
|---|---|---|
| On or off | Agent access changed from ‹On/Off› to ‹On/Off›. | Agent access: from ‹On/Off› to ‹On/Off›. |
| Lifetime | Longest lifetime changed from ‹n days› to ‹n days›. | Longest token lifetime: from ‹n days› to ‹n days›. |

## Administration (build 12)

| Where | Text |
|---|---|
| Users table, new column | Active tokens |
| A user's detail, section heading | Access tokens |
| No tokens | They have no access tokens. |
| No tokens, on one's own detail (approved 2026-12-22; build 12b) | You have no access tokens. |
| List, name for assistive technology (approved 2026-12-22; build 12b) | Their access tokens |
| List, the same, on one's own detail (approved 2026-12-22; build 12b) | Your access tokens |
| Line while agent access is off | Agent access is off, so none of these work now. |
| Columns, chips, Revoke | as in My account; "All of their projects" in place of "All of my projects" |
| Revoke, question; buttons | Revoke "‹name›"?; Revoke token, Keep it |
| Revoke, line under the question, before the text (approved 2026-12-22; build 12b) | Created ‹date and time›. |
| Revoke, text | It stops working at once and cannot be turned on again. They are not told. |
| Revoke, text, on one's own detail (approved 2026-12-22; build 12b) | It stops working at once and cannot be turned on again. |
| Done | "‹name›" was revoked. |
| Not known | the detail's existing line and "Read again" |
| Deactivate, text (a sentence is added after "…every session they have ends now,") | They can no longer sign in, every session they have ends now, their access tokens are revoked for good, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later. |
| "Sign out everywhere", text (added at the end) | Their access tokens keep working; revoke them under Access tokens. |
| Email change, text, where it says that every session ends (added at the end; approved 2026-12-22; build 12b) | Their access tokens keep working; revoke them under Access tokens. |
| Hint under "Issue a reset link" (replaces; approved 2026-12-22; build 12b) | The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens. |
| Recovery page, introduction of its second step (replaces; approved 2026-12-22; build 12b) | This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›, and revokes the account's access tokens. It works until ‹time›. |
| Reset page, under its introduction, before the link is used (approved 2026-12-22; build 14) | Using it revokes the account's access tokens. |
| Reset page, after a reset (replaces) | Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password. |
| Recovery page, after a recovery (replaces) | Your password was changed, two-step verification was turned off, every session of this account has ended and its access tokens were revoked. Sign in with your new password. |
| Members page, line about administrators (replaces) | Administrators open every project as an Editor, member or not. A role given to an administrator here decides what their access tokens may do in this project, and applies to them if they become a standard user. |

## Activity (build 9)

| Where | Text |
|---|---|
| Kind group | Access tokens |
| Filter | Agent actions only |
| Who, for an agent's action | ‹name› via agent ‹token's name› |
| Who, for an expiry | This installation |
| Created: What; Detail | Access token created; "‹token›", ‹Read only/Read and draft›. Projects: ‹all of their projects/names›. Expires ‹date and time›. |
| Revoked: What; Detail | Access token revoked; Account: ‹name (email)›. "‹token›". ‹reason› |
| ‹reason›, by the owner | (nothing) |
| ‹reason›, by an administrator | Revoked by an administrator. |
| ‹reason›, deactivation | The account was deactivated. |
| ‹reason›, reset link | A password reset link was used. |
| ‹reason›, recovery code | An administrator recovery code was used. |
| Expired: What; Detail | Access token expired; Account: ‹name (email)›. "‹token›". It expired on ‹date and time›. |
| Expired by a lower maximum | the same, then: The longest lifetime was lowered. |
| Expires sooner: What; Detail | Access token expires sooner; Account: ‹name (email)›. "‹token›". From ‹date and time› to ‹date and time›. The longest lifetime was lowered. |

## Refusals an agent or a page receives (`shared/refusal.ts`)

| Code | Status | Message | Build |
|---|---|---|---|
| `token_in_address` | 400 | An access token was sent in the address. Send it in the Authorization header only, and revoke this one: addresses may be kept in logs. | 5 |
| `session_and_token` | 400 | This request carries both a signed-in session and an access token. Send only one of them. | 5 |
| `agent_access_needs_https` | 409 | Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed. | 5 |
| `agent_access_off` | 403 | Agent access is off on this installation. An administrator can turn it on in Settings. | 3 |
| `token_not_accepted` | 401 | This access token is not accepted. | 5 |
| `needs_a_person` | 403 | This needs a person. Someone with the right access can do it in Site Survey Design. | 5, changed by the whole-story review's fixes (ruling of 2026-12-22) |
| `token_read_only` | 403 | This access token can only read. Nothing was changed. | 5 |
| `too_many_requests` | 429 | Too many requests with access tokens. Wait before trying again. | 7 |
| `operation_from_future` | 400 | Operation identifier from the future: the time in operationId is more than 5 minutes ahead of this server's clock. Nothing was changed. | 8 |
| `operation_expired` | 400 | Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied. | 8, changed by build 9 (ruling of 2026-12-21) |
| `operation_reused` | 409 | Operation identifier reused: this operationId was already used for a different request. Nothing was changed. | 8 |
| `two_step_setup_required` (exists, unchanged; D-4) | 403 | Set up two-step verification to continue. An administrator requires it for your account. | 5 |
| `token_limit` | 409 | You have 10 active tokens, the most allowed. Revoke one first. No token was created. | 3 |
| `token_expiry` | 400 | Enter a whole number of days from 1 to ‹max›. No token was created. | 3 |
| `access_token_not_found` | 404 | There is no such access token. | 3 |

## Route summaries (`shared/routes.ts`)

| Route | Summary | Build |
|---|---|---|
| `settingsAgentAccess` | Turns agent access on or off and sets the longest lifetime of a token; a lower one shortens existing tokens, counted from creation. | 2, 4 |
| `accessTokens` | The signed-in account's access tokens, whether agent access is on, the longest lifetime, the addresses to give to an agent and the projects a token may be limited to. Never a token. | 3 |
| `accessTokenCreate` | Creates an access token for the signed-in account; the only reply that holds it. | 3 |
| `accessTokenRevoke` | Revokes one of the signed-in account's access tokens. | 3 |
| `accountTokenRevoke` | Revokes an access token of the named account. | 4b |
| `accountDeactivate` (approved 2026-12-22) | Deactivates an account, given the version the page read, for a signed-in administrator and the account the page shows: it cannot sign in, every session it had ends, its access tokens are revoked for good, and the invitations it sent that have not been accepted are cancelled; refuses the last active administrator. | 14 |
| `resetLinkUse` (approved 2026-12-22) | Sets a new password with a password reset link, once: ends every session of the account, revokes its access tokens, clears its sign-in wait and leaves two-step verification as it was. Signs nobody in. | 14 |
| `adminRecoveryUse` (approved 2026-12-22) | Sets a new password with an administrator recovery code, once: resets the account's two-step verification, ends every session of the account, revokes its access tokens and clears its sign-in wait. Signs nobody in. | 14 |
| `projectMemberRemove` (approved 2026-12-22) | Removes a member from a project, given the version the page read, for a signed-in administrator and the account the page shows. An access token of that account that names the project loses it for good. | 14 |
| `accounts` (approved 2026-12-22) | as now, with "number of active access tokens" after "number of projects" among each account's fields | 14 |
| `accountDetail` (approved 2026-12-22) | One account, for a signed-in administrator: as in the accounts read, with each project it is a member of and its role there, the two-step requirement, whether it is required for everyone, the account's unused password reset link, and its access tokens (name, kind, projects, dates and state, never the token itself) with whether agent access is on. | 14 |
| `activity` (approved 2026-12-21) | as now, with "filtered by person, kind, agent actions and time" | 14 |

## README (build 14)

Not shown in the app. A short section, "Access tokens", says: how to turn agent access on, that a token goes in the `Authorization: Bearer` header only, that a sign-in proxy must not send its own bearer header on, the form of `operationId`, the limits, the refusal codes, and the `TRUSTED_PROXIES` value for a self-hosted server, with the warning that it must name proxies only.

### Three more README texts (approved by the product owner, 2026-12-22, "Yes to both"; written with the whole-story review's fixes)

In `site-studio/README.md`, exactly as here.

1. In "When the only administrator is locked out":

   > Using the code sets the new password, turns the account's two-step verification off, ends every session of the account, revokes its access tokens and clears its sign-in wait.

2. In "Access tokens", a paragraph "Making a token.":

   > While agent access is on, a person makes a token in **My account**, under **Access tokens**, with **Create token**. They give it a name and choose what it may do: **Read only**, or **Read and draft**, which can also prepare changes in projects where they are an Editor. They choose **All of my projects**, which follows the projects they join and leave, or **Chosen projects**. An administrator's token also reaches only projects they are a member of. The token lasts 90 days unless they enter another number, or the longest lifetime set in **Settings** if that is shorter. Creating it needs their current password. The token is shown once and cannot be shown again, so copy it at once.

3. In "Access tokens", a paragraph "What ends a token.":

   > A token ends when it expires, or when its owner revokes it in **My account** or an administrator does in the person's details under **Users**. All of a person's tokens are revoked when their account is deactivated, when a password reset link for it is used, and when an administrator recovery code for it is used. None of these can be undone; reactivating the account does not bring its tokens back. Lowering the longest lifetime in **Settings** shortens the tokens that would last longer, counted from when each was made, and ends those already past it. A person removed from a project loses it from their tokens' chosen projects for good. These leave tokens working: changing one's own password, signing out everywhere, and a change of email, role or two-step verification, though a token can never do more than its owner's role allows. Turning agent access off ends no token: all are refused until it is on again.
