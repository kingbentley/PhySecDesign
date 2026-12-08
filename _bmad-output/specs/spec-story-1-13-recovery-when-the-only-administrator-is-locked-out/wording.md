# Story 1.13: wording (draft, awaiting rulings; Claude's text, not yet seen by Kevin)

Exact text for everything new the person or the operator sees. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts` and stories 1.2, 1.5 and 1.11's wording files: a plain sentence on what happened, and the next step where there is one. Dates and times on the page follow story 1.10's wording file (`en-GB`, the viewer's time zone): day, month name, year and the time. "Administrator recovery code" is never shortened to "recovery code" (D-10).

## New refusals (`shared/refusal.ts`, spec 3)

| Code | Status | Message | When (D-8 order) |
|---|---|---|---|
| `admin_recovery_not_issued` | 409 | No administrator recovery code has been issued for this installation. If you have just run the recovery command, wait a minute and try again. | No `ADMIN_RECOVERY`, or one that does not parse |
| `admin_recovery_clock` | 409 | This administrator recovery code was made on a computer whose clock is wrong. Correct that computer's clock and run the recovery command again. | `expiresAt` more than 70 minutes after the server's time (D-3) |
| `admin_recovery_replaced` | 409 | This installation is still taking up a new administrator recovery code. Try again in a minute. | A replaced or earlier fingerprint (D-4) |
| `admin_recovery_wait` | 429 | Too many attempts with an administrator recovery code. Wait ‹time› before trying again, or run the recovery command again for a new code. | Set-up's address wait or installation cap (D-5); `Retry-After`, ‹time› as `waitWording` |
| `admin_recovery_code_wrong` | 403 | That administrator recovery code is not correct. Check it and try again. | The entered code does not match |
| `admin_recovery_used` | 410 | This administrator recovery code has already been used. Run the recovery command again for a new one. | Correct code, recorded used |
| `admin_recovery_expired` | 410 | This administrator recovery code has expired. Run the recovery command again for a new one. | Correct code, `expiresAt <= now` |
| `admin_recovery_account_unusable` | 409 | This administrator recovery code names an account that is not an active administrator of this installation. Run the recovery command again with an administrator's email address. | Correct code; no such account, deactivated, or not an administrator (D-7) |

Reused, text unchanged: `origin_refused`, `https_required`, `signin_busy`, `invalid_input` (field `code`, or `password` for a password breaking a rule), `updating`, `internal_error`.

## The recovery page (`/recover`, spec 4)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Recover administrator access · Site Survey Design | D-9 |
| Heading | Recover administrator access | D-9 |
| Lead | Enter the administrator recovery code printed by the recovery command. | D-9 |
| Field label | Administrator recovery code | D-10 |
| Field hint | 24 letters and digits. Dashes and spaces do not matter. | D-2 |
| Empty field on Continue | Enter the administrator recovery code. | D-9 |
| Button; while sending | Continue; Checking… | D-9 |
| Step two, lead | This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›. It works until ‹time and date›. | D-9 |
| Step two, fields, rules, repeat and their messages | story 1.11's reset page, reused unchanged | D-9 |
| Button; while sending | Set password; Setting… (story 1.11's) | D-9 |
| Step two, Back | Use a different code | D-9 |
| Done, heading | Password changed | D-9 |
| Done, text | Your password was changed, two-step verification was turned off and every session of this account has ended. Sign in with your new password. — link: Sign in | D-6, D-9 |
| No answer (read) | The installation did not answer. Check your connection and try again. | D-9 |
| No answer (use) | The installation did not answer, so your password may or may not have been changed. Try signing in with the new password; if that fails, run the recovery command again for a new code. | D-9 |
| A code refusal in step two | returns to step one with the refusal's message on the code field | D-9 |

## The command's output (`scripts/recover-administrator.mjs`, spec 1)

| Where | Text |
|---|---|
| Missing or invalid `--email` | Give the email address of the administrator to recover: npm run recover:cloudflare -- --email ‹address›. Nothing was changed. |
| Before the put | Making an administrator recovery code for ‹email›. |
| Put failed | The administrator recovery code could not be given to the Worker, and it may or may not have been stored. No code is shown. Run the command again. |
| Success, lines in order | Administrator recovery code for ‹email›: ‹code in six groups of four› / It works once, until ‹local time› (‹UTC time› UTC). / Open ‹url›/recover (or: Open your installation's address followed by /recover) and enter it there. / Wait about a minute before using it: until every copy of the Worker has the new code, the page says it is still taking it up. / It is shown only this once. Running this command again replaces it. |
| Header line (every run) | Run one recovery at a time for a Worker. |

## Route summaries (`shared/routes.ts`, spec 3)

| Route | Summary |
|---|---|
| `adminRecoveryRead` | Checks an administrator recovery code, counted as an attempt, and answers the account it names, the installation's name and the code's expiry. Changes no account. |
| `adminRecoveryUse` | Sets a new password with an administrator recovery code, once: resets the account's two-step verification, ends every session of the account and clears its sign-in wait. Signs nobody in. |

## README (spec 1)

Section heading "When the only administrator is locked out"; content as D-15 lists, in plain sentences, with `‹address›` and `‹worker›` placeholders only.
