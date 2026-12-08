# Story 1.13: wording (ruled 2026-12-07 with the decisions it cites; frozen 2026-12-07; Claude's text, not yet seen by Kevin)

Exact text for everything new the person or the operator sees. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts` and stories 1.2, 1.5 and 1.11's wording files: a plain sentence on what happened, and the next step where there is one. Dates and times on the page follow story 1.10's wording file (`en-GB`, the viewer's time zone): day, month name, year and the time. "Administrator recovery code" is never shortened to "recovery code" (D-10).

## New refusals (`shared/refusal.ts`, spec 3)

| Code | Status | Message | When (D-8 order) |
|---|---|---|---|
| `admin_recovery_not_issued` | 409 | No administrator recovery code is live for this installation: none was issued, or the last one was used or has expired. Run the recovery command for a new one; if you have just run it, wait a minute and try again. | No `ADMIN_RECOVERY`, one that does not parse, or a current code already used or expired (D-4); uncounted |
| `admin_recovery_clock` | 409 | This administrator recovery code was made on a computer whose clock is wrong. Correct that computer's clock and run the recovery command again. | `expiresAt` more than 70 minutes after the server's time, or already past when first seen (D-3) |
| `admin_recovery_replaced` | 409 | This installation is still taking up a new administrator recovery code. Try again in a minute. | A replaced or earlier fingerprint (D-4) |
| `admin_recovery_wait` | 429 | Too many attempts with an administrator recovery code. Wait ‹time› before trying again, or run the recovery command again for a new code. | Set-up's address wait or installation cap (D-5); `Retry-After`, ‹time› as `waitWording` |
| `admin_recovery_code_wrong` | 403 | That administrator recovery code is not correct. Check it and try again. If you have just run the recovery command, wait a minute and use only the newest code. | The entered code does not match (also the rollout window, D-4) |
| `admin_recovery_used` | 410 | This administrator recovery code has already been used. Run the recovery command again for a new one. | The loser of two uses at once (D-6); otherwise a used current code answers `admin_recovery_not_issued` |
| `admin_recovery_expired` | 410 | This administrator recovery code has expired. Run the recovery command again for a new one. | A code that expired between the read and the use (D-8); an expired current code otherwise answers `admin_recovery_not_issued` |
| `admin_recovery_account_unusable` | 409 | This administrator recovery code names an account that is not an active administrator of this installation. Run the recovery command again with an administrator's email address. | Correct code; no such account, deactivated, or not an administrator (D-7); also, uncounted, while set-up is open |

Reused, text unchanged: `origin_refused`, `https_required`, `signin_busy`, `invalid_input` (field `password` for a password breaking a rule), `updating`, `internal_error`. `invalid_input` with field `code` (a code that is not 24 symbols after normalising, uncounted) shows on the page as "Enter all 24 letters and digits of the administrator recovery code." (D-5).

## The recovery page (`/recover`, spec 4)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Recover administrator access · Site Survey Design | D-9 |
| Heading | Recover administrator access | D-9 |
| Lead | Enter the administrator recovery code printed by the recovery command. | D-9 |
| Field label | Administrator recovery code | D-10 |
| Field hint | 24 letters and digits. Dashes and spaces do not matter. | D-2 |
| Empty field on Continue (after removing spaces and dashes) | Enter the administrator recovery code. | D-9 |
| `invalid_input`, field `code` | Enter all 24 letters and digits of the administrator recovery code. | D-5 |
| Button; while sending | Continue; Checking… | D-9 |
| Step two, lead | This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›. It works until ‹time and date›. | D-9 |
| Step two, fields, rules, repeat and their messages | story 1.11's reset page, reused unchanged | D-9 |
| Button; while sending | Set password; Setting… (story 1.11's) | D-9 |
| Step two, Back | Use a different code | D-9 |
| Done, heading | Password changed | D-9 |
| Done, text | Your password was changed, two-step verification was turned off and every session of this account has ended. Sign in with your new password. — link: Sign in | D-6, D-9 |
| No answer (read) | The installation did not answer. Check your connection and try again. | D-9 |
| No answer (use) | The installation did not answer, so your password may or may not have been changed. Try signing in with the new password; if that fails, run the recovery command again for a new code. | D-9 |
| `admin_recovery_used` after no answer on the use | Your password may already have been changed with this code. Try signing in with the new password. — link: Sign in | D-9 (review E4) |
| Done, when this browser is signed in to another account | Add: This browser is still signed in as ‹name›. Sign out of that account first, then sign in with your new password. | D-9 (review E12) |
| A code refusal in step two | returns to step one with the refusal's message on the code field | D-9 |

## The command's output (`scripts/recover-administrator.mjs`, spec 1)

| Where | Text |
|---|---|
| Missing or invalid `--email` or `--name`, or a bad option | Usage: npm run recover:cloudflare -- --email ‹address› --name ‹worker› [--url ‹address›]. Nothing was changed. |
| Not an installation | The Worker ‹worker› could not be checked, or has no deployment key, so it is not a Site Survey Design installation. Nothing was changed. Check the --name you gave. |
| Before the put | Making an administrator recovery code for ‹email› on the Worker ‹worker›. |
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
