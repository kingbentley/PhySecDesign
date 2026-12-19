# Story 1.17: deferred intake (frozen 2026-12-17)

`deferred-work.md` and `accepted-limits.md` at `2c4c7e0` were searched for "1.17", "email", "reset link", "alarm", "Forgot" and for open rows with no owner. Line numbers are those files'. At the freeze, lines 1 to 8 and 10 below were written to `deferred-work.md` under "Deferred from: story 1.17 spec (2026-12-17)". Line 9 waits until the story is done.

## Rows that name story 1.17

| Row | Item | Verdict |
|---|---|---|
| DW 1260 | The Email group joins Settings with its own version and save; its key is a `settings_secrets` row; links use the stored public address | **Taken**: builds 1, 4, 6. Its words "or SMTP password" go on to story 1.18. |
| DW 171–177 | A use that clears the account's wait must also end its markers | **Taken**: build 3. An emailed link's use is story 1.11's, which sets the marker floor. |
| DW 181–186 | The unknown network address: no address limit, the other counts relied on | **Taken**: build 5 (D-6). A trustworthy address self-hosted stays with stories 2.21 and 2.22. |
| DW 217–224 | Every password goes through the one hash queue and handles its busy refusal | **Taken**: build 3 (unchanged path, shown for an emailed link). |
| DW 238–245 (b) | Emails are compared exactly after trimming and lower-casing | **Taken**: build 5 uses `normaliseEmail`. |
| AL 147 | No address limit for an unknown address | **Taken as a limit** (limit 6). |
| AL 155 | No Unicode normalisation of emails | **Kept**: build 5 follows the rule. |
| AL 65 | Self-hosted, the client address can be chosen by the client | **Kept** as limit 6. |
| Story 1.11, limits 4 and 8 | A link cannot be copied again; the owner is told only with email | **Met as far as they ask**: build 6's notice. Copying again stays impossible. |

## Unowned or open rows this story could take

| Row | Item | Verdict |
|---|---|---|
| 1495 | `refusalOf` prints the raw reply when its check fails | **Taken in part**: the new tests use `includes` with a fixed message, as that row advises. The helper itself is not changed. |
| 1470 | Timing-sensitive server tests fail now and then | **Not taken**. Build 5's median test is written like story 1.3's and shares its risk; its record says so. |
| 374 | Chromium running out of buffer space on this workstation | **Not taken**: a workstation fault. |
| 404 | Empty status regions hidden with `display:none` | **Not taken** here; builds 7 to 9 use the shared `Message` and existing status lines. |
| 341 | No operator document for the deployment key | **Not taken**: owned elsewhere. Email adds nothing for an operator to set. |
| 309 | The self-hosted key is in an environment variable | **Not taken**: story 2.23. D-4's job reads the same binding, so story 2.23 must keep it readable by the object (line 4 below). |
| 950 | No reason shown for too many projects in an invitation | **Not taken**: needs its own ruling. |
| 1375 | A late copy result in the link panels | **Taken in part**: build 9, for the invite panel it changes. The reset link panel is unchanged here and keeps the row open. |
| 1387 | **Not taken**: D-22's link on the reset page is a text link, not a button-styled one. |
| 1397 | **Not taken**: build 8 changes `main.jsx`'s session state, not its imports. |
| 695 | The password change's ticket is stored raw | **Not taken**: not on this path. |
| 635, 641, 649, 675, 681, 701, 707, 715, 721, 755, 763, 771, 1209, 1215, 1221, 1475, 1480, 1490 | Pending input, CI, notices file, prototype header, Codacy, account dialogs, Activity's dates, two-step set-up, the page's retry | **Not taken**: none touches email, reset links, Settings, the sign-in page or the invite panel. |

## Dated lines

1. DW 1260: "update (2026-12-17, story 1.17 spec, frozen): taken by builds 1, 4 and 6; the SMTP password goes to story 1.18."
2. Story 1.18: "Story 1.17 leaves one sender interface in `server/email/sender.ts` (a message in; accepted, refused with a status, or unconfirmed out) and a service list in `shared/email.ts`. SMTP is a second sender with its own fields, its own 10-second and 30-second limits (CA-42), and a private-network deployment setting, which story 1.17 does not add: its requests reach public addresses only. Its errors follow story 1.17's D-3."
3. Story 1.19: "`settingsEmail`, `settingsEmailTest` and `invitationEmail` are administrator-only and must refuse every token; `passwordForgot` is public and ignores one (CG-22). Extends rows 1000 and 1229."
4. Story 2.23: "The installation object's email job reads the deployment key from its own `env` (story 1.17, D-4). The self-hosted key file must reach the object as well as the Worker."
5. Stories 2.21 and 2.22: "The 10 an hour of 'Forgot password' relies on a trustworthy client address, as the sign-in limit does (row 181)."
6. Story 4.2: "A revision restore leaves the email settings, waiting messages and counts unchanged."
7. Epic 8: "The email settings and the key's ciphertext are in the installation's backup. Waiting messages and the hour's counts are not restored, and restored reset links are cancelled."
8. Epic 9 (AD-20): "The `email` alarm kind is ordinary background work: while an update's record exists it does nothing but set its alarm again. Rows older than 15 minutes are then dropped, so an update loses any request made just before it. A call from another release that stops the object during an administrator's send must not repeat the send (`call.ts` option, build 2)."
9. `accepted-limits.md`, after the story is done: limits 1 to 5, 7 to 9 and 11 to 26 of `decisions.md`, and limit 27, which the whole-story review's fix round added (corrected 2026-12-18; it stopped at 17).
10. Row 1375: "update (2026-12-17, story 1.17 spec, frozen): taken by build 9 for the invite panel; the reset link panel remains."
