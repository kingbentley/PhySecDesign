# Story 1.11: decisions (ruled and frozen 2026-12-04)

**Decided (2026-12-04).** Every item is ruled as its option (a), as recommended. D-3, D-6, D-9, D-22 and D-27 are Kevin's own rulings ("Accept all five", 2026-12-04, given to the orchestrator after it showed him each item's recommendation, cost and alternative): D-6 with its second sentence "If you did not ask for this, tell an administrator.", D-22 with both extensions (links an administrator issued are cancelled on their deactivation or demotion; a person's own password change cancels their reset links). The other 23 (D-1, D-2, D-4, D-5, D-7, D-8, D-10 to D-21, D-23 to D-26, D-28) are "Claude, accepted on Kevin's instruction, 2026-12-04": the orchestrator's rulings, not Kevin's item by item, and Kevin may overrule any; notes sit beside the five Flags. The orchestrator checked the spec and froze it on these rulings on 2026-12-04. The spec review's accepted findings are applied (`review-spec.md`). Rejected options are kept for the record. Each item gives options with pros and cons; the ruled one is marked **Ruled**. Each says whose ruling it is: **Kevin's** (it touches one of Kevin's own rulings, a standing rule, or a reading of a ruled choice) or **Claude** (the orchestrator rules it as "Claude, accepted on Kevin's instruction"). **Flag** marks a Claude item that changes another story's ruling, reply shape or scope, so the orchestrator reads it before ruling. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `ab71555` (`develop`), as read on 2026-12-04 (`brownfield.md`).

## All decisions at a glance

| D | Question | Ruled (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | How a reset link is stored | New table `password_resets`, one live link per account, rows kept (cancelled or used) until pruned | Claude (ruled (a), 2026-12-04) | standing rules 8, 14 |
| D-2 | Issuing a reset link | `accountResetLink`, administratorOnly, answers the link once with its expiry; earlier live link cancelled and `replaced` answered; refused for a deactivated account and on oneself | Claude (ruled (a), 2026-12-04) | CA-54 |
| D-3 | Which new changes carry `users.version` | Only the requirement (it changes an account field two administrators can edit); issuing, two-step reset and cancelling take none | **Kevin's** (Kevin, 2026-12-04, (a)) | standing rule 1; story 1.9's D-3; story 1.10's D-12, D-16 |
| D-4 | Reading and using the link | Two public `appOriginOnly` routes; the use sets the hash, marks the link used, ends every session and ticket, creates no session (the person then signs in), and flags the set-up offer when two-step is off | Claude (ruled (a), 2026-12-04) | CA-25, CA-44; standing rule 13 |
| D-5 | "Clears the account's sign-in wait"; markers | Clear the email's count; set the marker floor so markers made before stop counting; address counts untouched | Claude (ruled (a), 2026-12-04) | CA-44; story 1.6's D-6; deferred rows R6, R8 |
| D-6 | The notice "Your password was reset by ‹administrator› on ‹date›" | The issuer's name stored at issue, the date of use; answered by the next completed sign-in on either path and cleared in that step; shown after any offer or set-up | **Kevin's** (Kevin, 2026-12-04, (a)) | CA-54 reading |
| D-7 | The reset page | `/reset#‹secret›`, its own page beside the invitation page, sharing its address clearing, referrer policy and password rules | Claude (ruled (a), 2026-12-04) | S-27; standing rule 14 |
| D-8 | Refusals for links | `reset_link_unusable` and `reset_link_cancelled`; `invitation_cancelled` split from `invitation_unusable`; a fixed order of refusals | Claude, **Flag** (ruled (a), 2026-12-04) | story 1.4's D-3; story 1.9's D-8 |
| D-9 | An invitation "opened for an account that has since been deactivated" | Met by story 1.9's cancellation of a deactivated or demoted sender's invitations, now shown as cancelled; no extra check at read and accept | **Kevin's** (Kevin, 2026-12-04, (a)) | CA-28 reading; story 1.9's D-8 and its leftover point |
| D-10 | Cancelling a link | `invitationCancel` and `accountResetLinkCancel` by a public link id, never the secret's hash | Claude (ruled (a), 2026-12-04) | |
| D-11 | Where Users lists the links | An "Unused links" section under the people table; the Users read gains reset links and link ids | Claude, **Flag** (ruled (a), 2026-12-04) | story 1.10's D-2 reply |
| D-12 | Can a listed link be copied again? | No: only the hash is kept; issue a new one | Claude (ruled (a), 2026-12-04) | AD-12 "always available to copy" |
| D-13 | Resetting two-step verification | `accountTwoStepReset`: deletes the authenticator, set-ups, recovery codes, account checks and pending second steps; sessions kept; refused on oneself | Claude (ruled (a), 2026-12-04) | CA-26 |
| D-14 | "Offered set-up again" | A flag set by the reset, answered by the next completed sign-in, which then shows story 1.5's offer once, extracted so it does not reload | Claude (ruled (a), 2026-12-04) | |
| D-15 | The requirement | `users.two_step_required`, set and cleared by `accountTwoStepRequire` with the version; refused when set-up is impossible, and on oneself unless already on | Claude (ruled (a), 2026-12-04) | D-3 |
| D-16 | A session of an account required and not set up | The gate refuses `two_step_setup_required` on every gated route but two-step set-up's and the use ping | Claude, **Flag** (ruled (a), 2026-12-04) | story 1.8's gate; AD-12 store rule |
| D-17 | The page for such a session | A dialog over whatever page is open, holding story 1.5's set-up and Sign out; pending input stays; one shared request-layer hook | Claude (ruled (a), 2026-12-04) | FR-67; story 1.6's session-ended dialog |
| D-18 | Turning off while required | Refused `two_step_required` before the password is counted | Claude (ruled (a), 2026-12-04) | story 1.5's CA-13 |
| D-19 | What Users and the detail show | Two-step chip On / Off / Required but not set up; the detail gains Password and Two-step verification sections | Claude (ruled (a), 2026-12-04) | UX 17.5 |
| D-20 | Which new actions confirm | Two-step reset and Require confirm; issuing, removing the requirement and Cancel act at once | Claude (ruled (a), 2026-12-04) | story 1.10's D-15 |
| D-21 | Email change and links; the invited-email refusal | An email change cancels the account's unused reset links; `account_email_invited` gains "Cancel it in Users first." | Claude, **Flag** (ruled (a), 2026-12-04) | story 1.10's D-11, D-14; deferred rows R1, R2 |
| D-22 | Deactivation and "its unused invitation" | Deactivation cancels the account's unused reset links; "its unused invitation" read as the invitations it sent (story 1.9); also cancels links the account issued (on deactivation or demotion) and the account's links on its own password change | **Kevin's** (Kevin, 2026-12-04, (a)) | CA-28 reading; story 1.9's D-8 |
| D-23 | `hash_identity` on the password ticket | Compared in `changePassword` | Claude (ruled (a), 2026-12-04) | deferred row R3 |
| D-24 | Expiry and pruning | 24 hours (CA-24); expired, used and cancelled rows deleted at most 20 per issue or use, once expired | Claude (ruled (a), 2026-12-04) | CA-24 |
| D-25 | Restore statement (standing rule 9) | Every new record is an installation record, unchanged by a revision restore | Claude (ruled (a), 2026-12-04) | |
| D-26 | Hand-offs | Dated lines for story 1.14 (log entries) and story 1.19 (tokens) | Claude (ruled (a), 2026-12-04) | |
| D-27 | Criterion 9's "After a reset" | The two-step reset only | **Kevin's** (Kevin, 2026-12-04, (a)) | CA-26 reading |
| D-28 | Reset link or two-step reset on one's own account | Refused `account_is_yours`; My account instead | Claude, **Flag** (ruled (a), 2026-12-04) | standing rule 2; story 1.5's CA-13 |

## Kevin's rulings (Kevin, 2026-12-04, "Accept all five"; each option (a))

- **D-3** reads standing rule 1 for five new routes (issue, two cancels, two-step reset, require); story 1.9's D-3 and story 1.10's D-12 and D-16 were Kevin's.
- **D-6** reads CA-54's "who reset the password and when".
- **D-9** reads CA-28's invitation half and settles story 1.9's leftover point ("a check at accept … Left for Kevin").
- **D-22** reads CA-28's "its unused invitation" and extends story 1.9's D-8 (Kevin's) to reset links an administrator issued.
- **D-27** reads CA-26's "After a reset".

## Flags (read by the orchestrator before ruling; ruled (a), Claude, accepted on Kevin's instruction, 2026-12-04)

- **D-8** replaces story 1.4's single `invitation_unusable` for cancelled rows.
- **D-11** extends story 1.10's Users read, which its tests pin.
- **D-16** adds a refusal to the gate's `decide`, which every route passes.
- **D-21** rewords story 1.10's `account_email_invited`.
- **D-28** refuses two administrator actions on oneself, narrowing what story 1.10 allowed administrators on their own account.

## Decisions

1. **D-1 How a reset link is stored** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** A new table `password_resets` in a new `server/installation/resetLinkStore.ts`, created under data format 1: `link_id TEXT PRIMARY KEY` (D-10), `secret_hash TEXT NOT NULL UNIQUE`, `account_id`, `issuer_id`, `issuer_name` (the issuer's name at issue, never updated, FR-69), `issuer_via` (null for a person; story 1.19 writes a token's there), `issued_at`, `expires_at` (indexed), `used_at`, `cancelled_at`, and an index on `account_id`. A link is live when unused, uncancelled and unexpired. At most one live link per account (D-2). A used or cancelled row is kept until it expires and is pruned (D-24), so its link can say why it no longer works.
     - Pros: the invitation's tested pattern (hash only, prune batch, `cancelled_at`); links of the account found by index; the cancelled wording of criterion 16 has a row to read.
     - Cons: one more table and store.
   - (b) Rows in `invitations` with a kind column. Cons: invitations are keyed by email and create accounts; mixing them complicates both.
   - (c) Delete the earlier row instead of cancelling it. Cons: its link then says only "no longer works", not that it was cancelled.

2. **D-2 Issuing a reset link** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** `accountResetLink` POST `/api/v1/accounts/reset-link`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried after a bare reset, input `{ accountId, userId }`. In one step after the gate: `account_not_found`; a deactivated account `account_deactivated` (story 1.9's code: "This account is deactivated. Reactivate it first. Nothing was changed."); then every live link of the account is marked cancelled, a new row inserted, and `{ link, expiresAt, linkId }` answered once, the link `‹publicAddress›/reset#‹secret›` built by the Worker as `invite`'s (CA-57). The password, sessions, two-step and markers are unchanged, so the current password keeps working (criterion 3). The reply also carries `replaced: true` when a live link was cancelled, decided in the step, so the page's status never relies on an older read (review E5). Refused on oneself (D-28).
     - Pros: CA-54 as ruled; the invite route's shape.
     - Cons: a lost reply leaves a live link nobody holds; issuing again cancels it.
   - (b) Allow it for a deactivated account. Cons: the link would be cancelled on use by D-22's rule or refused; it gives a way back in that CA-28 shuts.

3. **D-3 Which new changes carry `users.version`** — **Kevin's** (standing rule 1: "No story adds a way to edit a record without a base version"; story 1.9's D-3 lists name, role and state; story 1.10's D-12 added email and D-16 left sign out everywhere without one). (Kevin, 2026-12-04, "Accept all five"; option (a)).
   - (a) **Ruled.** The requirement change (`accountTwoStepRequire`) takes and raises `users.version`, like role and state: it is an account field two administrators can set. Issuing a reset link, resetting two-step and cancelling a link take none: each adds or ends something rather than editing a field, as `invite` and `accountSignOut` do. Two-step reset is refused `two_step_off` when nothing is on; the person's own turn-on does not raise the version (story 1.5), so a version would not catch a set-up made since the page read either.
     - Cons: an administrator who read the page before the person set up two-step again resets the new set-up; the confirmation (D-20) says what will be removed.
   - (b) Every new change takes the version. Cons: issuing a link would be refused after the person renamed themselves, for no reason the person can see; two-step changes would still not raise it unless story 1.5's routes are changed too.
   - (c) None, the requirement included. Cons: two administrators flipping the requirement from older reads silently overwrite each other.

4. **D-4 Reading and using the link** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** `resetLinkRead` POST `/api/v1/reset-links/read` and `resetLinkUse` POST `/api/v1/reset-links/use`, both public and `appOriginOnly` (standing rule 13), the secret only in the body, a malformed secret answered without asking the object (as `isWellFormedInvitationSecret`). The read answers `{ issuerName, installationName, email, name }` and writes nothing. The use takes `{ secret, password }` (the page checks the repeated field itself, as the invitation page does): the hash queue's room check (`signin_busy`), the shape check, the read, `passwordRules` with the account's email (`invalid_input`, field `password`), the hash, then one step: the link live and the account active, else D-8's refusal; the hash written (`setupStore` hash columns), `used_at` set, every other live link of the account cancelled, `SignInStore.endAllSessions(accountId)` (sessions, pending second steps, tickets, account checks, set-ups), the wait and floor (D-5), the notice (D-6), and, when two-step is off and not required, the offer flag (D-14), so the next sign-in offers set-up as UX S-27 asks after a reset (review A6). The email key is made by the operation's own await before its step (a public operation, so no gate; the same HMAC `changeAccountEmail` prepares), and the clock is read again inside the step, so a link that expires during the hash is refused. It creates no session and answers `{}`; the page then sends the person to sign in. Two-step and recovery codes are untouched (criterion 7). Never retried after a bare reset.
     - Pros: a person with two-step on still passes the second step after a reset (a reset never signs in past it); the use is one step, so a link works once (criterion 14); every old session and check ends (criterion 5, deferred row R3).
     - Cons: one more sign-in after the reset.
   - (b) Sign the person in when two-step is off, and start a pending second step when it is on. Cons: two outcomes on the page and a second-step path from a new place; D-6's "next sign-in" would then be this one.
   - (c) Always sign in. Rejected: it would bypass two-step (CA-25 leaves it on).

5. **D-5 "Clears the account's sign-in wait"; markers** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** In the use's step: `clearEmailCount(emailKey)` for the account's email (the key made before the step, D-4), and `setMarkerFloor(accountId, now)`, so markers issued before the reset stop counting, as a password change does (story 1.6's D-6). Marker failure rows are keyed by a random marker id with no account (`signin_marker_failures`), so they cannot be cleared by account; the floor makes them moot. Address counts are untouched: they belong to an address, not the account.
     - Pros: CA-44 and deferred row R6 met; a browser that knew the old password loses its exemption with it.
     - Cons: the person's own browsers lose their marker until the next sign-in there.
   - (b) Clear the email count only. Cons: leaves old markers counting; story 1.3's open point for resets unsettled.
   - (c) Also clear the address count. Cons: an address is shared; clearing it helps a guesser on it.

6. **D-6 The notice** — **Kevin's** (a reading of CA-54, "the next sign-in shows who reset the password and when"). (Kevin, 2026-12-04, "Accept all five"; option (a)).
   - (a) **Ruled.** The use stores on `users` the issuer's name as stored at issue and the time of use (`reset_notice_by`, `reset_notice_at`). The next sign-in that completes (password alone in `complete`, or the second step) answers `passwordReset: { by, at }` in `signInReply` / `secondStepReply` and clears both columns in the same step. The page shows "Your password was reset by ‹administrator› on ‹date›." once, with a second sentence "If you did not ask for this, tell an administrator." (ruled with this item), and Dismiss. The date is when the password changed. A second reset before any sign-in replaces it. Both sign-in paths carry it: the sign-in page and the session-ended dialog's sign-in in place (`signedInAgain`, review E2). Order when several arrive together (reviews A7, E3): the set-up-only dialog (D-17) or the offer (D-14) comes first; the notice is kept in memory meanwhile and shows on the page reached once the offer is skipped or set-up is done; signing out from the dialog drops it (a limit).
     - Pros: "once" is exact; nothing to write later; the person learns when the change took effect.
     - Cons: a reply lost after the server completed loses the notice; the notice goes to whoever signs in first, who may be the link's holder rather than the owner (review A16; both limits).
   - (b) The date of issue, not of use. Cons: the password did not change then.
   - (c) Keep the notice in the session read until a Dismiss route clears it. Pros: survives a lost reply. Cons: one more personOnly write route and a set-up-only exception (D-16).

7. **D-7 The reset page** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** Address `/reset#‹secret›`. `src/admin/invitationAddress.js` becomes a link-address module handling `/invite` and `/reset` (the secret kept in memory, `history.replaceState` before rendering, a `hashchange` reloads); `server/index.ts` adds `/reset` to the paths answered `Referrer-Policy: no-referrer`. A new `src/admin/ResetPasswordPage.jsx` with `resetLinkClient.js`: reading; the form (who issued it and for which account, the new password twice with story 1.4's live rule list, a hidden username input for password managers); success ("Sign in" link); the refused views; can-not-check, updating and busy with reset-specific texts (`wording.md`; the invitation page's name invitations, review A9). The address module also drops any query string, and its unit test covers `/invite` and `/reset` with a query and a hash change (review E22). It renders before the session read, as `/invite` does.
     - Pros: S-27's one screen for both links; the tested address clearing reused.
     - Cons: the address module and `main.jsx` change.
   - (b) A mode of `InvitationPage.jsx`. Cons: two flows in one tested component; the name field and the two-step offer do not apply.

8. **D-8 Refusals for links** — **Flag** (Claude; story 1.4's D-3 gave one refusal for every unusable invitation; story 1.9's D-8 said story 1.11 gives cancelled links their own wording). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
   - (a) **Ruled.** New: `reset_link_unusable` (410: used, expired, unknown or malformed), `reset_link_cancelled` (410: cancelled by a newer link, by an administrator, by the account's deactivation or email change, or the account is now deactivated), `invitation_cancelled` (410: a row with `cancelled_at`, whether by Cancel, the sender's deactivation or demotion). `invitation_unusable` keeps used, replaced, expired and unknown. Order, the same on read, use and accept (reviews A12, E10): malformed or unknown → unusable; cancelled (or, for a reset link, its account inactive) → cancelled; used → unusable; expired (`expires_at <= now`) → unusable. So a cancelled link explains itself until its row is pruned. The page's client maps `invitation_cancelled` in spec 1, with the server change, so no build in between shows "cannot be checked" (review A4). Texts in `wording.md`.
     - Pros: criterion 16 met for both kinds; invitees of a deactivated or demoted sender learn the link was cancelled (deferred row R4).
     - Cons: the page tells a holder that a row exists; the holder had the secret, so nothing new leaks to anyone else.
   - (b) Keep one refusal per kind, reworded to mention cancelling. Cons: criterion 16 asks that a cancelled link say so, not that it may have been.
   - Orchestrator's note: accepted; story 1.9's D-8 already said story 1.11 would give cancelled links their own wording, so story 1.4's single refusal is narrowed, not overturned.

9. **D-9 An invitation "opened for an account that has since been deactivated"** — **Kevin's** (CA-28 reading; story 1.9's demotion record left "a check at accept … for Kevin"). (Kevin, 2026-12-04, "Accept all five"; option (a)).
   - (a) **Ruled.** Read as an invitation whose sender has since been deactivated (an invitation is for an email with no account, and an email change to an invited email is refused). Story 1.9 already marks such invitations cancelled in the deactivating step, and a demotion's too; with D-8 they say so. No check is added at read or accept; invitations from before story 1.9's fix cannot exist, as this story's new shapes re-create every installation (standing rule 8).
     - Cons: a future way of losing the role must cancel too, as story 1.9's comment says.
   - (b) Also refuse at read and accept when the inviter is no longer an active administrator, with `invitation_cancelled`. Pros: covers any future path. Cons: a refused row shows no cancellation, and would work again if the sender were promoted; one more rule on the accept path.

10. **D-10 Cancelling a link** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** Each link gets a random public id (`link_id`, 22 base64url characters from 16 random bytes, never derived from the secret): on `password_resets` and as a new `link_id TEXT NOT NULL UNIQUE` on `invitations`. `invitationCancel` POST `/api/v1/invitations/cancel` `{ accountId, linkId }` and `accountResetLinkCancel` POST `/api/v1/accounts/reset-link/cancel` `{ accountId, linkId }`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried. A live link is marked cancelled (row and its projects kept) and the bare `{ cancelledAt }` answered; a link already used, cancelled, replaced, expired or unknown is `link_gone` (409), nothing written.
      - Pros: cancels exactly the link the page showed: an invitation replaced by a newer one for the same email is not cancelled unseen.
      - Cons: one column on `invitations`.
    - (b) Cancel an invitation by its email. Cons: cancels a newer invitation the page never showed.
    - (c) One route with a `kind` field. Cons: one route whose refusals depend on a field; two are as small.

11. **D-11 Where Users lists the links** — **Flag** (Claude; extends story 1.10's D-2 reply). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** Under the people table, a section "Unused links": a table of every live invitation and reset link, merged and sorted by expiry on the page: Link (Invitation / Password reset), For (name and email), Issued by, Expires, and a Cancel button. Invited rows stay in the people table as story 1.10 shows them. The Users read gains `invitations[].linkId` and `resetLinks: [{ linkId, userId, name, email, issuedBy, expiresAt }]` (`userId` the target account, as in every input; capped at 2,000 by expiry, `resetLinksTruncated`; only links of active accounts, the same live condition as the use), never a hash. Each list's truncation line shows under the section when its flag is set (invitations keep story 1.10's cap by email; reviews A13, A14, E17, E18). A person's detail shows their own live reset link in its Password section with Cancel (D-19).
      - Pros: criterion 13 in one list for both kinds; the people table keeps its columns.
      - Cons: an invitation shows twice (as an Invited row and a link).
    - (b) A Cancel button on Invited rows, and a reset link only on the person's row and detail. Cons: no one place lists the reset links.
    - (c) Links only in each person's detail. Cons: Invited rows have no detail (story 1.10's D-20); criterion 13 says Users lists them.
   - Orchestrator's note: accepted; an invitation showing twice (Invited row and link) is accepted; story 1.10's pinned Users-read tests are updated in the spec that changes the reply (spec 1, and spec 3 for `twoStepRequired`).

12. **D-12 Can a listed link be copied again?** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** No. Only the secret's hash is kept (standing rule 14), so the list shows no link. AD-12's "always available for an administrator to copy" is read as whether or not email is set up (story 1.4's review). To pass a link on again, issue a new one (a reset) or invite again (an invitation), which replaces it.
    - (b) Keep the secret encrypted to show it again. Cons: breaks standing rule 14.

13. **D-13 Resetting two-step verification** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `accountTwoStepReset` POST `/api/v1/accounts/two-step/reset` `{ accountId, userId }`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried, no version (D-3). After the gate: `account_not_found`; no `two_step` row: `two_step_off` (story 1.5's text); then in one step delete the account's `two_step` row, `two_step_setups`, `recovery_codes` (criterion 9), account checks and pending second steps (`signin_pending`; a second step under way then answers `second_step_expired`), and set the offer flag (D-14). Sessions, password, markers and the requirement are kept; if the account is required, its kept sessions are confined from their next request (D-16), and the confirmation says so (review E8). Refused on oneself (D-28); allowed on a deactivated account. Answers the detail entry.
      - Pros: CA-26 as ruled; nothing of the old set-up stays usable; the person's open sessions are not ended by a lost phone.
      - Cons: a session open on a stolen device stays until an administrator also signs the person out everywhere (the confirmation says so).
    - (b) Also end every session. Cons: the common case (a lost phone, the person at their desk) signs them out for nothing.

14. **D-14 "Offered set-up again"** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** A `users.two_step_offer` flag set by D-13 (and by a reset link's use when two-step is off, D-4) and cleared by the next completed sign-in through either path (sign-in page, session-ended dialog, recovery code included), which answers `offerTwoStep: true`. The page shows story 1.5's offer ("Protect your account": set up or "Skip for now") before the page the person was going to; Skip clears nothing more. The offer is extracted from `InvitationPage.jsx` into an exported component taking an `onContinue` callback, with no page reload, so the notice and the address survive (review A7); the invitation page uses it unchanged in behaviour. If the account is also required (D-16), the set-up-only dialog shows instead. Turning two-step on clears the flag.
      - Pros: "offered again" once, as after an invitation.
      - Cons: a lost reply loses the offer; a person who keeps an open session is not offered until their next sign-in (review E13); My account still offers it.
    - (b) Offer at every sign-in while two-step is off. Cons: nags people who chose not to use it.
    - (c) No offer; My account only. Cons: criterion 8 says offered.

15. **D-15 The requirement** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `users.two_step_required INTEGER NOT NULL DEFAULT 0 CHECK (0, 1)`. `accountTwoStepRequire` POST `/api/v1/accounts/two-step/require` `{ accountId, userId, required, version }`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried. After the gate: `account_not_found`, `user_changed` for another version or for the value already held (story 1.9's rule for a state already held), then, for `required: true`: refused with the key's own refusal (`deployment_key_missing` / `deployment_key_mismatch`, story 1.5) unless two-step can be set up on the installation (the key state read before the step, as `accountCheck` does), and refused `two_step_self_required` on oneself unless one's own two-step is already on (reviews A1, E1); then the write raising the version (D-3). Allowed on a deactivated account. Nothing else changes: an account already set up is unaffected until a reset. Removing the requirement is never refused for the key.
      - Pros: nobody can be confined to a set-up that cannot be done, and no administrator can confine themselves.
      - Cons: a key lost after accounts were required confines them until another administrator removes the requirement or the key is restored (a limit; the gate cannot read the key state in its synchronous step).
    - (b) A list of required accounts in settings. Cons: story 1.16's setting is for everyone; one account's flag belongs with the account.

16. **D-16 A session of an account required and not set up** — **Flag** (Claude; adds a refusal to story 1.8's gate; AD-12 "an account without it can do nothing but set it up"). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** In `gate.ts` `decide`, after the live-session check and before the page binding: when the account's `two_step_required` is 1 and it has no `two_step` row, refuse `two_step_setup_required` (403) unless `gate.route` is one of `twoStepState`, `twoStepStart` (which also carries the turn-on account check, `ACCOUNT_CHECK_ROUTE_OF_PURPOSE`), `twoStepConfirm` or `sessionUse` (decided through `admit`; it keeps a confined session alive, on purpose). `decide` sees only the route, never the body (review A8). The server test loops over every gated route declared in `shared/routes.ts` and asserts the allowed set exactly (review A15), including `twoStepTurnOff`, `twoStepRecoveryCodes`, `signOutOthers` and `accountPassword` with their check sent (review E21). Public routes are unchanged: sign-in completes with the password alone and writes an ordinary session; the session read answers it with a new `twoStepSetupRequired: true`; sign-out works. The check is one SQL query in the deciding step, so it holds from the session's next request (criterion 11). The new code is added to the sweep's pattern (`tests/access-checks.test.mjs`).
      - Pros: one choke point; a signed-in session is caught on its next request whatever it calls.
      - Cons: every gated request reads one more row.
    - (b) A separate kind of session with its own cookie. Cons: a second session model for one state.
    - (c) Refuse the sign-in until set up. Rejected: set-up needs a session.
   - Orchestrator's note: accepted; AD-12 says such an account can do nothing but set it up; the exact-set test over every gated route is required, not optional.

17. **D-17 The page for such a session** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** When the session read answers `twoStepSetupRequired`, or any request answers `two_step_setup_required` (then the page reads the session), a modal dialog opens over whatever page is shown: "Set up two-step verification", the reason, story 1.5's `TwoStepSetup` steps (password, scan, code, recovery codes), and Sign out. It cannot be closed otherwise. The page reads the session, and the dialog closes when it answers `twoStepSetupRequired: false`, after the recovery codes are saved, on `two_step_already_on` (set up in another tab), and on window focus or `visibilitychange` (the requirement removed meanwhile); a set-up refused `two_step_setup_expired` (its row replaced by another tab or deleted by a reset) restarts at step 1 with story 1.5's text (reviews E7, E19). The page underneath, with any pending input, carries on. Requests refused meanwhile are not re-sent (standing rule 11). Another open dialog (My account, the invite panel) closes first; focus returns to the page's main heading after (review E9). The refusal is turned into a session read once: a new `src/twoStepRequired.js` raises a window event `main.jsx` listens for, called from `postJson` and from the signed-in clients that fetch outside it (reads have no shared helper: `usersClient.js` `getJson`, `projectsClient.js` reads and `createProject`, `accountClient.js` `readAccount`; spec 7 lists them), so no client's outcomes change (reviews A10, E4, S3; files found 2026-12-04). At `/invite` and `/reset` no dialog shows; the session-ended dialog takes precedence.
      - Pros: no address is lost; the session-ended dialog's tested pattern; pending input is not discarded.
      - Cons: the set-up steps in a modal on a phone (they already run in My account's dialog).
    - (b) Replace the page with a set-up page at every address. Cons: input pending on the page is lost.

18. **D-18 Turning off while required** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `accountCheck` for the purpose `turn_off` and `turnOffTwoStep` refuse `two_step_required` (409) when the account is required, before the password is counted, writing nothing. My account keeps its Turn off button and shows the refusal by it; while required the section shows "Required by an administrator.", and, required and off, the "Required but not set up" chip (UX 17.5, review A17). `twoStepStateReply` gains `required: boolean` for it (review S9).
      - Pros: criterion 19 as written ("refused with the reason"); no password guess counted.
    - (b) Hide Turn off while required. Cons: the criterion's refusal is then untestable in the page.

19. **D-19 What Users and the detail show** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** The Users read and `accountDetail` gain `twoStepRequired` (and the detail its `resetLink: { linkId, expiresAt } | null`). The table's two-step cell becomes a status chip (standing rule 3): On (filled check), Off (empty circle), Required but not set up (warning triangle) for required and off; Invited rows stay Off. The detail's header keeps its chips and adds the two-step chip; two new sections between Sessions and Account: **Password** (Issue a reset link; the link panel with Copy and expiry once issued; "A reset link is waiting, expires ‹date›." with Cancel) and **Two-step verification** (its chip, "Required by an administrator." when required; Reset two-step verification when on; Require two-step verification / Remove the requirement). For a deactivated account Password shows nothing to issue (D-2) and Two-step keeps its controls. On one's own account Password and Reset two-step show the My account line instead of their buttons (D-28). Focus after each act (a layout effect; review E14): Issue → the link field; Reset, Require, Remove and Cancel → the section's status line. On `link_gone` the detail reads the person and Users again (review E23). The table shows "required" only while not set up; a required account that is set up shows On, and only its detail says it is required (review E16, accepted as a limit).
      - Pros: UX 17.4's detail controls and 17.5's chip.
      - Cons: the detail grows by two sections.
    - (b) Two-step and links in one "Sign-in" section. Cons: one section with four controls and two confirmations.

20. **D-20 Which new actions confirm** (Claude; story 1.10's D-15 pattern: inline step, focus to its heading, Cancel returns focus). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** Reset two-step verification confirms (says what is removed and that sessions stay, or, when the person is required, that they must set it up again before anything else); Require two-step verification confirms (says the person must set it up at their next request if they have not). Issue a reset link, Remove the requirement and Cancel act at once with a status line; issuing says in the status that the earlier link stopped working when the reply's `replaced` is true. On oneself, Require (allowed only with two-step on, D-15) adds no warning, as it confines nothing; Issue and Reset are refused (D-28).
    - (b) Confirm every new action. Cons: three extra steps for harmless acts.

21. **D-21 Email change and links; the invited-email refusal** — **Flag** (Claude; story 1.10's D-14, Kevin's, handed this on; story 1.10's D-11 cost). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `AccountAdminStore.changeEmail` marks the account's live reset links cancelled in its step, active or deactivated (deferred row R2). `account_email_invited` is reworded "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed." now that Users can cancel it (deferred row R1); the refusal itself stays.
      - Cons: one refusal text pinned by story 1.10's tests changes.
    - (b) Cancel the waiting invitation automatically. Cons: a link someone holds stops working unannounced (story 1.10's D-11 (b), rejected).
   - Orchestrator's note: accepted; the new text of `account_email_invited` is Claude's wording that Kevin has not seen (marked so in `wording.md`).

22. **D-22 Deactivation and "its unused invitation"** — **Kevin's** (CA-28 reading; story 1.9's D-8). (Kevin, 2026-12-04, "Accept all five"; option (a)).
    - (a) **Ruled.** `AccountAdminStore.deactivate` marks the account's live reset links cancelled in its step, after the sessions end; reactivation revives none. An account's own invitation is always used (an account exists only after acceptance), so "its unused invitation" is read as the invitations it sent, already cancelled by story 1.9's D-8. The use and read also refuse a link whose account is inactive (`reset_link_cancelled`), so no path of a later story revives one. Extended as story 1.9's D-8 was for invitations (reviews A2, E6): deactivating or demoting an administrator also cancels the live reset links they **issued** (`ResetLinkStore.cancelIssuedBy`, index on `issuer_id`, called where `cancelSentBy` is), so a departing administrator cannot keep a way into other accounts; and a person's own password change in My account cancels the account's live reset links in its step.
      - Pros: no reset link outlives the issuer's authority or the owner's own new password.
      - Cons: a legitimate departing administrator's links must be issued again by another.
    - (b) Read "its unused invitation" as something new to cancel. Cons: no such row can exist.
    - (c) As (a) without cancelling the issuer's links. Cons: a demoted or deactivated administrator's links stay usable for up to 24 hours.

23. **D-23 `hash_identity` on the password ticket** (Claude; deferred row R3). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `AccountStore.changePassword` compares the ticket's `hash_identity` with the stored hash's in its step and refuses `account_password_wrong` on a difference, as `checkedAccount` does. Today a reset ends every session and ticket in its step, so the case stays unreachable; the check keeps it so if a later writer of hashes leaves tickets alive (story 1.13's recovery, story 1.17's emailed reset).
      - Pros: closes the entry with a test (a ticket whose identity is changed by a direct write).
      - Cons: a check that today never fires.
    - (b) Leave it, recording that the reset ends every ticket. Cons: the entry stays open for stories 1.13 and 1.17.

24. **D-24 Expiry and pruning** (Claude; the value is CA-24's, ruled). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `RESET_LINK_TTL_MS` = 24 hours in a new `shared/resetLink.ts`. Rows whose `expires_at` has passed (used, cancelled or not) are deleted at most 20 per successful issue or use, as invitations are; the read never prunes.
    - (b) Delete a used row at once. Cons: its link then says "no longer works" with no reason; harmless either way.

25. **D-25 Restore statement** (standing rule 9) (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `password_resets`, `invitations.link_id`, `users.two_step_required`, `users.two_step_offer` and the notice columns are installation records; a revision restore leaves them unchanged. No revision restore exists; the story that builds one tests it.

26. **D-26 Hand-offs** (Claude). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** With the rulings, dated lines in `deferred-work.md`: for story 1.14, the entries for a reset link issued, used and cancelled, an invitation cancelled, two-step reset, required and no longer required (its criteria list them); for story 1.19, the new administrator routes (`accountResetLink`, `accountResetLinkCancel`, `invitationCancel`, `accountTwoStepReset`, `accountTwoStepRequire`) tested with tokens, and whether a set-up-only account's tokens are refused; for Epic 9, `password_resets` added to the tables created before the data-format check (entry 781).

27. **D-27 Criterion 9's "After a reset"** — **Kevin's** (a reading of CA-26, marked "reading" in the story; review S8). (Kevin, 2026-12-04, "Accept all five"; option (a)).
    - (a) **Ruled.** The administrator's two-step reset (criterion 8, CA-26's own words): every old recovery code is refused after it. A password reset leaves the codes as they are, with two-step (criterion 7, CA-25).
    - (b) Also after a password reset. Cons: contradicts CA-25's "leaves two-step verification on", of which the codes are part.

28. **D-28 An administrator's reset link or two-step reset on their own account** — **Flag** (Claude; standing rule 2 makes every change to one's own account person-only, and story 1.5's CA-13 and story 1.6 ask for the password there; review A5). (Claude, accepted on Kevin's instruction, 2026-12-04; option (a)).
    - (a) **Ruled.** `accountResetLink` and `accountTwoStepReset` refuse the administrator's own account `account_is_yours` (403), writing nothing; the detail shows "This is your account: change your password or two-step verification in My account." in place of those buttons. Requiring on oneself follows D-15.
      - Pros: a stolen administrator session cannot set a new password or strip two-step without the current password.
      - Cons: none for the owner, who has My account.
    - (b) Allow both on oneself with a warning (the draft). Cons: bypasses the password re-check My account demands.
   - Orchestrator's note: accepted; standing rule 2 supports it. Recorded as a limit: an administrator who has lost their authenticator and recovery codes while still signed in needs another administrator, or story 1.13's recovery.


## Limits recorded (accepted with the rulings)

Each limit says whether a later proof-of-concept story fixes it (its dated line was written to `deferred-work.md` against that story with the freeze, 2026-12-04) or whether nothing later does (a post-proof-of-concept limit, for `accepted-limits.md` and Jira's Epic 12). Post-proof-of-concept limits stay here until the story is finished; nothing is written to `accepted-limits.md` yet.

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | A reset link whose issuing reply is lost stays live until it expires, is cancelled or is replaced | D-2 | Nothing later: post-proof-of-concept limit (Unused links shows it, so an administrator can cancel it) |
| 2 | A notice or offer whose sign-in reply is lost is not shown | D-6, D-14 | Nothing later: post-proof-of-concept limit |
| 3 | After a two-step reset, the person's sessions stay open until signed out | D-13 | Nothing later: post-proof-of-concept limit (by design; Sign out everywhere is beside it) |
| 4 | A link cannot be copied again after it is issued | D-12 | Nothing later: post-proof-of-concept limit (standing rule 14 forbids keeping the secret; story 1.17 emails links but adds no copy-again) |
| 5 | An administrator's stale page can reset a two-step set-up made after it read | D-3 (Kevin's) | Nothing later: post-proof-of-concept limit |
| 6 | The new administrator routes are untested with tokens | D-26 | Story 1.19 (already handed on by D-26's dated line) |
| 7 | A reset, cancellation or two-step change before story 1.14 leaves no log entry | D-26 | Story 1.14 (its criteria list these events; D-26's dated line) |
| 8 | The notice goes to whoever completes the next sign-in, and is lost if the person signs out from the set-up-only dialog before reaching a page | D-6 (Kevin's) | Nothing later: post-proof-of-concept limit (story 1.17 emails the owner only when email is set up, which covers part of it there) |
| 9 | A person who keeps an open session after a two-step reset is offered set-up only at their next sign-in | D-14 | Nothing later: post-proof-of-concept limit |
| 10 | A deployment key lost after accounts were required confines them until another administrator removes the requirement or the key is restored | D-15 | Nothing later: post-proof-of-concept limit (story 1.13 restores an administrator's password and resets two-step, but a required account still cannot set up without the key) |
| 11 | Users shows "required" only for an account not yet set up; a required account that is set up shows On, and only its detail says it is required | D-19 | Nothing later: post-proof-of-concept limit (story 1.16 shows the same three values) |
| 12 | Another administrator's open link panel keeps showing a link that a newer issue cancelled | D-2 | Nothing later: post-proof-of-concept limit |
| 13 | An administrator who has lost their authenticator and recovery codes while still signed in cannot reset their own two-step: they need another administrator, or story 1.13's recovery | D-28 | Story 1.13 for the only administrator (its recovery command resets the account's two-step, CA-29); with another administrator, nothing further is needed |
