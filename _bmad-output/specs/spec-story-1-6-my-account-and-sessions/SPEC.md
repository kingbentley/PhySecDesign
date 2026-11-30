---
id: SPEC-story-1-6-my-account-and-sessions
status: done (built in specs 1 to 9, merged into develop by pull request 14 on 2026-11-29; frozen 2026-11-26 on Kevin's instruction; decisions D-1 to D-18 and the later rulings, Claude, accepted on Kevin's instruction, 2026-11-26)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-5-two-step-verification/SPEC.md
  - ../spec-story-1-4-invite-a-person/SPEC.md
  - ../spec-story-1-3-sign-in-and-sign-out/SPEC.md
  - ../spec-story-1-2-set-up-a-new-installation/SPEC.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/design-canvas.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.6: My account and sessions

The acceptance contract is story 1.6 of epics draft 0.7 (`epics.md`, "### Story 1.6: My account and sessions"), read with standing rules 1–15 and the definition of done. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 19 criteria and maps each to a capability and the one spec that owns it. Choices CA-16, CA-17, CA-18, CA-19, CA-20, CA-47 and CA-48 carry rulings ("Claude, accepted on Kevin's instruction, 2026-11-19") and are not reopened. The decisions of stories 1.2 to 1.5 still hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's.

**Status: done.** The story was built in the thirteen spec files under `stories/` (1 to 9), reviewed in five CodeRabbit rounds (`review-round-1.md` to `review-round-5.md`) and merged into `develop` by pull request 14 on 2026-11-29 (merge commit `4abd9b5`), with all 13 review threads resolved and CI green on the merged commit `63d0371`. The 19 acceptance criteria and the tests that prove each are in `acceptance-trace.md`. On 2026-11-29 Kevin himself accepted the copied-cookie known limit and the ruling on review round 2's finding 7 (dated note in `decisions.md`); the other known limits recorded in the review rounds are in `decisions.md`, and what was deferred is in `_bmad-output/implementation-artifacts/deferred-work.md`. The browser tests that failed under load during the review, their causes and fixes are in `stories/ci-unsteady-tests-2026-11-29.md`; for the last of them (a reload that never completed) the page was shown correct and the cause in the test is likely but not proven. The whole browser suite was not rerun locally before the merge; the CI run on the merged commit stood in for it. The paragraph below is the status as it stood when development began. Approved 2026-11-26 by Kevin's instruction to freeze it ("Yes, freeze it", in answer to the orchestrator's "Freeze the story 1.6 spec and commit it locally on story/1.6?"). The rulings in `decisions.md` are Claude's, accepted on Kevin's instruction, and Kevin can still overrule any. Spec 9 stays optional and still needs Kevin's explicit go-ahead before any run. The independent review (`review-spec.md`, 40 findings) was ruled on by the orchestrator session on 2026-11-26 (Claude, accepted on Kevin's instruction), and every D-n in `decisions.md` now carries its ruling. Seven rulings touch something Kevin ruled earlier or a standing rule; they are listed first in `decisions.md` ("Rulings Kevin should see first"), and he can overrule any ruling. Two collisions found while applying the rulings (C1, C2, below) were ruled by the orchestrator on 2026-11-26; nothing is open. Jira: SCRUM-47; the pull request will be titled "SCRUM-47 Story 1.6: My account and sessions". `deferred-intake.md` lists every deferred item this story takes, defers again or finds not applicable.

## Why

FR-67 lets a person change their password, see where they are signed in, sign out everywhere, and have an idle session end without losing what an open page holds (FR-21). AD-12 ends sessions on idle, sign-out, sign out everywhere and password change. Stories 1.3 to 1.5 left the session's last use written only at sign-in, no idle limit, a My account dialog with only two-step verification, and a set of sign-in-page and store items deferred to this story. Story 1.7 (browser-held project data, CA-49), story 1.9 (deactivation ends sessions), story 1.15 (the idle period setting), story 2.3 (pending project edits) and story 9.3 (idle time during an update) build on it.

## Capabilities

- **CAP-1**
  - **intent:** A signed-in person opens My account from the account menu and sees and changes their name, beside their email and story 1.5's two-step controls.
  - **success:** My account (D-18) shows Profile (name editable, email read only), Password, Two-step verification and Where you're signed in (criterion 1). Saving a name of 1–80 characters stores it and the account menu shows it without a reload or a remount; an empty or longer one is refused by the field and, if sent, `invalid_input` naming `name` (criterion 2). The name route takes the `accountId` the page shows and refuses `account_changed` when the session's account differs (D-8). axe finds no serious or critical violation.
- **CAP-2**
  - **intent:** A person changes their password by giving the current one, and every other session of the account ends.
  - **success:** As ruled in D-5: the new password's rules (story 1.2's: 12–128 characters after NFKC, not the email) are checked against the account's email before anything is counted, refused `invalid_input` naming `newPassword`; the current password is counted and checked as a sign-in attempt is, through the one hash queue, in its own ticket table; a wrong one is `account_password_wrong` (403) with the counts raised and no second hash; on success the new password signs in and the old does not (criterion 3). Two-step verification and the deployment key play no part. Every other session of the account, its pending sign-ins, its unused account-check and password tickets end; the current session stays (criterion 4, CA-16) under a new token (D-5, ruling for finding 4); a sign-in ticket or second step started before the change fails. As ruled in D-6, other browsers' markers stop counting and the changing browser gets a fresh one signed at the floor's time.
- **CAP-3**
  - **intent:** A person sees each of their live sessions with its device, time of last use, network address and, where the host supplies one, place, with the current session marked.
  - **success:** As ruled in D-3, D-4 and D-8: `GET /api/v1/account` lists only sessions live under both limits, the current first with "This device", then by last use, each with a device label, last use, the address of last use in canonical form ("Address not known" when unknown) and the city and country from `request.cf` when valid (criteria 5, 6, CA-17). The list shows where a session last acted, not where it was last seen (D-4). No reply carries a session hash, token or raw `User-Agent`. Self-hosted, no place is shown.
- **CAP-4**
  - **intent:** "Sign out everywhere else" ends every other session.
  - **success:** As ruled in D-7: every other session of the account, its pending sign-ins, sign-in tickets and unused account-check tickets end, and the current session gets a new token; each ended session's next request is refused and its cookie cleared by the session read; the current session keeps working (criterion 7). The count counts only sessions live at the deciding time. The route takes the page's `accountId` (D-8). A session no browser holds is listed and ended the same way.
- **CAP-5**
  - **intent:** A session ends 24 hours after its last use, and 30 days after its sign-in whatever its use.
  - **success:** As ruled in D-2: server tests with an injected clock find a session refused at exactly 24 hours after its last counted use (criteria 8, 18; with uses at t and t + 30 s it is live at t + 24 h + 29 s and refused at t + 24 h + 30 s) and a session used every 23 hours refused at exactly 30 days after its sign-in (criteria 9, 19); a use after either limit never revives it.
- **CAP-6**
  - **intent:** Only something the person does counts as use of the session.
  - **success:** As ruled in D-1: every counted use writes `last_used_at` (no server throttle). Counted uses are origin-checked non-GET session routes whose declaration says `countsAsUse: true` (required, no default) and `POST /api/v1/session/use`, which the page sends when it opens visible (a page loaded hidden sends it when first shown), after a sign-in in place, and on deliberate in-app openings (a view, a dialog such as My account). The page-open and sign-in-in-place pings are always sent; only deliberate in-app openings are limited to one a minute. GET routes, the visibility re-read, the cross-tab check and timers never count; sign-in, second step, sign-out and accepting an invitation are declared not to (criterion 10). A browser test finds that an open page sends no use request by itself (criterion 11).
- **CAP-7**
  - **intent:** When a session ends while a page is open, the person signs in again in place and loses nothing.
  - **success:** As ruled in D-10 and "The session on the page" below: a refused request is first checked with a session read; only a session found signed out moves the page to the `ended` kind, which opens the "Your session has ended" dialog over the mounted, inert app, with the sign-in forms and the second step (criterion 12). Signing in as the same account closes it with every field as it was, and the unsaved name can then be saved (criterion 13). A deliberate sign-out, a fresh load and a session that cannot be checked at load behave as in stories 1.3 to 1.5. Other tabs learn of this tab's changes through one channel (D-11).
- **CAP-8**
  - **intent:** Pending input stays bound to its account in the browser and does not outlive a deliberate sign-out or 7 days.
  - **success:** As ruled in D-14: My account's unsaved name is held in memory above My account and mirrored to `localStorage` under its account's identifier. Another account signing in on that page reloads it as that account, which neither sees nor sends the earlier input (criterion 14); the earlier account signing in again on that browser is offered it (criterion 15). A deliberate sign-out with pending input warns, and on confirmation removes that account's entry before signing out, in this tab and every other tab (criterion 16). An entry is removed at the first moment the app runs after it turns 7 days old (exactly 604 800 000 ms): every page load, signed in or out, and every time a page becomes visible (criterion 17). No password or code is ever written to storage.
- **CAP-9**
  - **intent:** The items stories 1.3 and 1.5 deferred to this story are closed or given a new owner.
  - **success:** Every row of `deferred-intake.md` has its verdict met: the deciding clock in the stores (D-15, spec 1); the sign-in page's untested paths and round 5's items (spec 5, D-13); pending labels and the zero-codes line (spec 6); the fresh-codes file's account (D-9); the cross-tab message (D-11); the bounded unconfirmed sign-out (D-12).

## The session on the page (D-10, D-11, D-14; findings 2, 13, 14, 15, 16)

One design, cut into specs 7a1, 7a2, 7b and 8, with the generation rule's sending side in specs 5 and 6. `main.jsx` holds the session as one of these kinds:

| Kind | Shown | Pending input |
|---|---|---|
| `none` | set-up (no installation), as today | — |
| `signedOut` | the full sign-in page, as today | none in memory |
| `unknown` | "Sign-in cannot be checked", as today | none in memory |
| `signedIn(A)` | the app as account A | A's, in memory, mirrored to A's key |
| `ended(A)` (new) | the app as A, mounted, inert, `aria-hidden`, behind an opaque backdrop, under the session-ended dialog (`SignInPage variant="dialog"`) | A's, kept in memory and mirrored |

Every session read below takes the next `sessionCheck` generation; an answer from an older generation is ignored (story 1.5's rule). "Read" means `readSession()`; its four answers are signed in as the same account, signed in as another account, signed out, and cannot be checked.

| Event | in `signedIn(A)` | in `ended(A)` | in `signedOut` / `unknown` |
|---|---|---|---|
| E1. A request of the open app is refused `not_signed_in` (a form, a read, a ping after the first) | A read first, nothing shown before it. Same A: stay; the form shows "That did not go through because your session was renewed meanwhile. Try again." Another account: reload (A's input is already mirrored under A's key). Signed out: move to `ended(A)` and post `session-changed`. Cannot be checked: unchanged (as a failed visibility read today); the form shows the refusal's own message | ignored (the app is inert) | — |
| E2. The page-open ping is refused on a load (no deliberate action yet) | A read: signed out shows the full sign-in page (`signedOut`), never the dialog; same A stays; another account reloads | — | — |
| E3. A visibility read (tab shown) | Same A: apply a name or role change, as today. Another account: reload (not at `/invite`, story 1.4's D-4). Signed out: `ended(A)`, post `session-changed`. Cannot be checked: unchanged, as today | Deferred while the dialog's sign-in or second step is in flight, run once when it settles. Same A: close the dialog, `signedIn(A)`, My account re-runs its load, no ping. Another account: reload. Signed out or cannot be checked: unchanged | as today |
| E4. A `session-changed` message from another tab | A read, as E3, except that moving to `ended(A)` posts nothing | as E3 | as today's visibility check |
| E5. A `signed-out` message (another tab's confirmed deliberate sign-out) | A's in-memory pending input is dropped at once, unconditionally, never written back. Then a read: signed out shows the full sign-in page; same A (signed in again meanwhile) stays; another account reloads; cannot be checked shows "Sign-in cannot be checked" | the same; the read is deferred while the dialog's sign-in is in flight, the drop is not | a read, as E4 |
| E6. The dialog's sign-in (password, or second step) completes | — | A read. Same A: close the dialog, `signedIn(A)`, ping (7b), My account re-runs its load, post `session-changed`. Another account: post `session-changed`, reload. Cannot be checked: the dialog stays, showing "Sign-in cannot be checked" with Try again (which re-runs the read). Signed out: the dialog stays | the full page's sign-in, as today, then post `session-changed` |
| E7. The dialog's "Sign out" | — | A deliberate sign-out: the warning if A has pending input (spec 8); on confirmation A's entry removed, the in-memory value dropped and the field reset, then the request. Confirmed: `signedOut`, post `signed-out`. Not confirmed: the dialog stays with "You are still signed in. Try again." | — |
| E8. The account menu's "Sign out" | as spec 8: the warning; on confirmation A's entry removed, the in-memory value dropped and the field reset, then the request. Confirmed: `signedOut`, post `signed-out`. Not confirmed: the app stays, with "You are still signed in. Try again."; the input stays gone and nothing writes it back | — | — |
| E9. This tab's own password change or "Sign out everywhere else" (token rotation) | `sessionCheck` advanced when the request is sent and again when its reply is applied, so a read in flight across it is from an older generation and ignored. The reply sets the new cookie; stay; post `session-changed`. Other tabs' E4 reads find the same A and change nothing; their in-flight requests on the old cookie meet E1 and stay; an in-flight session read on the old cookie is answered signed out without clearing the new cookie (C1's tombstone) and, from an older `sessionCheck` generation or met by E1's read, changes nothing | — | — |
| E10. `sessionEnded` (the sign-in page confirmed an abandoned sign-out) | reload, as today | only advances `sessionCheck`; no reload | only advances `sessionCheck` |
| E11. A request refused `account_changed` (409, D-8) | The form shows `account_changed`'s message; a read follows, as E3 (another account: reload) | — | — |

Rules that hold in every cell:
- **Posting.** A tab posts only for its own change (a sign-in, a token rotation, a confirmed deliberate sign-out) or for its own first move into `ended`, and never in reaction to a message. One module-level `BroadcastChannel("site-survey-design-session")` per tab; a message is `{ kind: "session-changed" }` or `{ kind: "signed-out" }` and carries no account data. A browser without `BroadcastChannel` keeps the visibility check only.
- **Generations (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)).** Every session change this tab makes advances `sessionCheck` when its request is sent and again when its reply is applied: a password change and "Sign out everywhere else" (spec 6), a sign-in, a second step and the sign-in page's sign-outs (spec 5), the account menu's sign-out (sent: spec 6; applied: spec 5). A read in flight across such a change is from an older generation and is ignored.
- **Confirming read (ruling 1).** In a tab that did not make the change, a read answered signed out is followed by one confirming read before moving to `ended` when a `session-changed` message arrived within the last 2 seconds or arrives while the read is in flight, so a rotation elsewhere does not flash the dialog (spec 7b).
- **Before the first deliberate action (ruling 3).** Until the person's first deliberate action in a page (a deliberate opening, a typed field or a submitted form), a session found signed out shows the full sign-in page, never the dialog: there is nothing to keep. A page loaded hidden runs its visibility read first on first show, and sends the page-open ping only after that read answers signed in (spec 7b).
- **Deferral.** While this tab's sign-in or second step is in flight (in the dialog or on the full page), visibility and message-started reads are deferred and coalesced into one read when it settles; they are never dropped.
  - Dated note, 2026-11-28: the "or on the full page" half is not built, by orchestrator ruling of 2026-11-28 (Claude, accepted on Kevin's instruction). On the full sign-in page nothing is kept, and the generation rule already stops a stale read being applied. Spec 5's round-5 path (`second-step.spec.mjs` 662) and spec 7a1's settlement of spec 5's row 10 (`session-in-place.spec.mjs` 665) rely on those reads running there at once. See `stories/7b-use-ping-and-cross-tab-message.md`.
- **No reload in the dialog.** In the dialog variant neither `SignInPage`'s unmount cleanup nor `endLeftSession` nor `endAbandonedSession` reloads (D-13 applied to `SignInPage.jsx` 285 and 309); in `ended` `sessionEnded` only advances `sessionCheck`.
- **Stacking.** The session-ended dialog is the top of a dialog stack: only its key handler acts; My account's and the invite panel's Tab trap and Escape yield to it; `inert` and `aria-hidden` are set on every sibling of the dialog under `document.body`, portals included, and removed when it closes.
- **`SignInPage` is preloaded** once the app opens; a failed import of the chunk retries the import (from the dialog's own "Try again"), never a page reload.
- **The ping** (7b) is sent when a page opens visible signed in; a page loaded hidden sends its one page-open ping the first time it is shown, after that show's read answers signed in (the only ping tied to a visibility change); after a same-account sign-in in place; and on deliberate in-app openings (My account, the invite panel, later a view, project or floor). The page-open ping and the sign-in-in-place ping are always sent and start the 60-second window; a deliberate opening is skipped when a ping went out less than 60 seconds before. Never on a timer, another visibility change, a message, or an automatic read.

## Constraints

- One server build, exactly two Durable Object classes, no new platform feature (AD-16, standing rule 7). New tables created if absent under data format 1 (standing rule 8); no existing table's columns or CHECK constraints change (D-3, D-5). No new dependency, runtime or dev.
- Every new route under `/api/v1/`, declared in `shared/routes.ts` with input and reply schemas and `readsSessionCookie`; every non-GET `readsSessionCookie` declaration states `countsAsUse` explicitly (D-1); every new non-GET route `appOriginOnly`, with a refusal test and a place in the declaration sweep's pinned list (standing rule 13). Each is commented as a person-only route for story 1.8 (standing rule 2). A refusal names at most a field (AD-22).
- Password checks and hashes go only through the one hash queue (story 1.3's D-5 amended); counting happens before checking, in one synchronous step in the installation object; the deciding clock is read once at the start of each deciding step (D-15). The Worker never sends a password to the object; the object never receives one.
- Sessions, session details, session rotations, names, password hashes, password tickets and marker floors live only in the installation object; a revision restore leaves them unchanged (standing rule 9; this story has no "Access and restore" group, so spec 3 states and tests it).
- No password, code, recovery code, token, cookie value, session hash or raw `User-Agent` in any reply, log, refusal or browser storage (a storage test checks the `User-Agent`, spec 2a). Pending input in storage holds only the fields D-14 names.
- `callObject` keeps story 1.2's D-2 as amended: reads retried once after a bare reset; recording use may be retried once (it only moves a time forward, `MAX`); every account change is never retried.
- The session read stays read-only (story 1.3's D-4 amended): no GET writes.
- **Standing rule 1 (a base version for edits), read for the name (ruling for finding 31; for Kevin to confirm).** Rule 1 is read as covering shared project records. The account name is the person's own field: last write wins, and the `accountId` binding (D-8) covers a tab showing the wrong account. Story 1.9's administrator rename (S-30) must revisit this (`deferred-work.md`).
- New screen parts meet UX section 10 in the white and teal direction; "This device" and the unsaved state use a label and a shape (standing rules 3, 5). Focus moved after an `await` is moved in a layout effect and checked as it appears (`watchFocusOnAppear`).
- Browser tests in Chromium and WebKit iPhone cover the flows and at least one refusal per screen part, with axe; rules, limits and concurrency are server tests (standing rule 15). Every test that leaves a counted failure uses `browser-tests/test-addresses.mjs`. No spec changes `browser-tests/playwright.config.mjs` or `browser-tests/serve.mjs` (the harness item stays with story 10.1).
- Earlier stories' tests change only where `brownfield.md` lists them.

### Limits recorded (rulings for findings 8, 12, 28)

- **Reading is idle.** Reading an open view without acting (no save, no opening of a view or dialog) for 24 hours counts as idle, and the session ends (CA-19).
- **Self-hosted addresses.** The address is stored and shown in canonical form (rebuilt from the parsed value). On Cloudflare the header is set by Cloudflare; self-hosted, until stories 2.21 and 2.22 make the web server set or strip `CF-Connecting-IP`, a client can choose the address its session shows.
- **Last acted, not last seen.** The list shows where a session last acted (a counted use), not where it was last read from; a copied cookie used only to read leaves the row as it was. Story 1.14's activity log is where reads by address would be recorded (`deferred-work.md`).

### Collisions found while applying the rulings

- **C1, ruled 2026-11-26 (Claude, accepted on Kevin's instruction). Token rotation against the dead-cookie clear (D-5, D-7; ruling for finding 4).** The session read clears a dead session cookie (`server/api/handlers.ts` 278–283, `clearSessionCookieLine`). A session read sent on the old cookie and answered after the rotation reply sets the new one carries a `Set-Cookie` under the same name that deletes the new cookie, which signs the person out in that browser. The ruling says an in-flight request on the old cookie must not sign anyone out; finding 16's page-side read cannot prevent this, since the clearing happens in the browser's cookie jar. The race is not new in kind: `writeSession` already replaces a presented session at sign-in (`signInStore.ts` 908), and a session read sent from another tab with the old or a dead cookie and answered after the sign-in reply clears the new cookie the same way today. Story 1.6 makes it more likely (rotation on two controls, and more reads from other tabs in specs 7a1 and 7b). **Ruling:** a tombstone that grants nothing. The object keeps each replaced or rotated-away hash for 60 seconds in `session_rotations` (`old_hash`, `until`; created if absent; never a raw token), written in the same synchronous step that replaces the session: the password change, "Sign out everywhere else", and `writeSession`'s replacement of a presented session at sign-in, the second step and an accepted invitation. A session read presenting such a hash before `until` answers not signed in without the clearing line; every other route treats it exactly as a dead session (`not_signed_in`, no use recorded, nothing listed, nothing revived). Rows go with the sessions' bounded prune; the table is in `SIGNIN_TABLES` and the restore statement. Reasons: it removes the race at sign-in too; a copied old cookie gains nothing; never clearing a dead cookie would change story 1.3's ruled behaviour. Accepted cost: for 60 seconds a browser can hold a dead cookie the read does not clear; the next read after that clears it. Built in spec 2b (store), used by spec 3, route rows in specs 4a (the read after a replacing sign-in) and 4b (after a password change and "Sign out everywhere else"), the browser test in spec 6.
- **C2, ruled 2026-11-26 as read (Claude, accepted on Kevin's instruction). A busy second hash and the ticket (D-5; ruling for finding 21).** The ruling has a busy second hash answer `signin_busy` "with the count raised, the password unchanged and the ticket consumed". Today a busy verify leaves its ticket to expire unused (`handlers.ts` 180–181, E-17). Applied as: after a busy second hash the Worker completes the ticket with `outcome: failure` (consumed, counts left raised) and answers `signin_busy`; a busy first verify stays as built. This is a reading, recorded here because it adds an object call the code's own comment does not have.

### Always

- Build to the decisions in `decisions.md` as ruled. A change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in `stories.yaml` order, one at a time per set of files (`brownfield.md`, "Shared files and their order"). Spec 5 is built alone, never at the same time as another spec on this machine (the browser servers use fixed ports 8791–8796), at any point before spec 6 (both change `main.jsx`, spec 5 first).
- Run the verification commands each spec file names, in `site-studio/`, and record each proving test's title where the spec file asks.

### Ask First

- Any use of a Cloudflare account. Only the "PhySec Site Studio" test account, only for spec 9, only with Kevin's explicit go-ahead for that run (D-16).
- Any dependency, or changing a pinned version.
- Changing a reply shape that an earlier story's tests pin beyond those listed in `brownfield.md`.

### Never

- Write a password, code, recovery code, authenticator secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Store a password or a code in browser storage.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- Ending sessions by deactivation (story 1.9); the administrator setting the idle period (story 1.15); pending project edits kept this way and the prototype's local project draft (stories 2.3 and 1.7, CA-49); an upload counting as use (story 2.9); idle time paused during an update (story 9.3).
- Route classes and the gate (story 1.8); activity-log entries for password changes, sign-outs and reads by address (story 1.14); changing one's email (story 1.10); "Forgot password" (story 1.17); access tokens on My account (story 1.19).
- Ending one chosen session (D-7); a two-step code for a password change (D-5); retrying an unconfirmed sign-out by itself (D-12); the `accountId` binding on story 1.5's two-step routes (D-8).
- The screen-reader check of status regions (story 3.4); the browser-test harness under load (story 10.1).

## Success signal

- In local runs: a person opens My account, renames themselves, changes their password and sees their other browser signed out; with two browsers open they see both sessions with device, last use, address and the place Miniflare's `cf` supplies, and "Sign out everywhere else" leaves only this one. A session ended under an open My account asks them to sign in again in place, and the name they had typed is still there to save; signed in as someone else, it is not shown, and comes back when the first person signs in.
- Server tests show the 24-hour and 30-day limits on a test clock, which requests count as use, the counted password check through the queue, other sessions and in-flight sign-ins ended by a password change, and the origin rule on each new route; the Playwright suite passes in Chromium and WebKit with axe clean; the self-hosted smoke suite passes.

## Assumptions

- A name change needs no password and is not counted; it is recorded as use.
- Opening a view or a dialog deliberately (My account, the invite panel) is use, sent as the page's throttled ping; a page's automatic reads are not (D-1, ruling for finding 8).
- Server tests can set `request.cf` on a `Request` (as `server-tests/signin-helpers.ts` and `https-redirect.test.ts` do), so criterion 6 is proven there. Local runs under Miniflare also supply a `request.cf`, fetched from `workers.cloudflare.com` or a stand-in with city "Austin" (`node_modules/miniflare/dist/src/index.js` 152328–152335, per the review); local state and traces may therefore hold the developer's own city. What Cloudflare fills for a workers.dev request is seen only by spec 9.
- Miniflare sets `CF-Connecting-IP` when a request has none, so local runs show a loopback address.
- Every caller of `writeSession` (sign-in completion, second step, accepted invitation) can pass the new session's details in its operation input; until spec 4a the field is optional and a session without details shows "Unknown device".

## Decisions

Ruled 2026-11-26 (Claude, accepted on Kevin's instruction): `decisions.md` (D-1 to D-18), with "Rulings Kevin should see first" at its top. `wording.md` holds D-17's text.

## A deployed run (for Kevin's go-ahead)

No criterion of story 1.6 names a deployed installation, so the story does not wait on one. D-16 keeps an optional spec 9 on the "PhySec Site Studio" test account, run only with Kevin's explicit go-ahead: a fresh test Worker, two sign-ins, the session list's place and address as Cloudflare itself supplies them (local runs supply Miniflare's values, not Cloudflare's), and story 1.5's left-over check (list the Worker's secrets after a put under an invalid name). The build sessions never run it by themselves. If Kevin does not give the go-ahead, intake row 11 goes to story 1.18 with a dated line.
