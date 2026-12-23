---
ticket: "7b"
title: 'Story 1.6, spec 7b: The use ping and the cross-tab message'
type: 'feature'
created: '2026-11-26'
status: 'done'
route: 'dispatch'
baseline_revision: '2d6e4025ed38196dccd10531f8accf4853394480'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
---

> Builds to D-1 (page side) and D-11 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 8, 14, 15), cut from `SPEC.md` "The session on the page" (events E2, E4, E5 without the pending-input drop, the posting rule, E6's and E9's posts, and the ping rule). Needs specs 7a1 and 7a2. Takes `deferred-intake.md` rows 4 (page), 8 (c), 20.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The page records no use when it opens or when the person opens a view or a dialog; other tabs learn of a session change only when shown again.

**Approach:** A pure ping rule in `src/sessionUse.js` decides when `POST /api/v1/session/use` goes out, and `main.jsx` and the app call it. It goes out when a page opens visible and signed in. A page loaded hidden sends its one page-open ping the first time it is shown. It also goes out after a same-account sign-in in place, and on deliberate openings: My account, the invite panel, and later a view, project or floor. The page-open and sign-in-in-place pings are always sent and start a 60-second window; a deliberate opening inside the window sends none. It is never sent on a timer, on another visibility change, on a message, or on an automatic read. A refused ping on a load shows the full sign-in page (E2); a refused ping later is E1 (spec 7a2).

`src/sessionChannel.js` holds one module-level `BroadcastChannel("site-survey-design-session")` per tab:
- `session-changed` is posted after this tab's own sign-in, its token rotation (a password change or "Sign out everywhere else"), or its own first move into `ended` that no message started;
- `signed-out` is posted after this tab's confirmed deliberate sign-out;
- nothing is posted in reaction to a message.

A receiving tab runs one read, deferred while its own sign-in or second step is in flight, and acts as E4 or E5 says. A read answered signed out is confirmed by one more read before moving to `ended` when a `session-changed` message arrived within the last 2 seconds or arrives while the read is in flight (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)). A page loaded hidden runs its visibility read first on first show and sends the page-open ping only after that read answers signed in; before the first deliberate action a signed-out read shows the full sign-in page (ruling 3). Covers CAP-6 (page), CAP-7 (other tabs).

## Boundaries & Constraints

**Always:**
- The ping rule and the posting rule of `SPEC.md` "The session on the page", exactly; the throttle and the "first show of a hidden load" decision are pure functions with Node unit tests in `tests/session-use.test.mjs`. The window is pinned at 60 000 ms: a deliberate opening 59 999 ms after the last ping is skipped, one at 60 000 ms is sent. `sessionUse.js` reads the time through an injected clock; the browser tests move it with Playwright's `page.clock` (Playwright 1.63.0 is pinned), never by waiting.
- Messages are `{ kind: "session-changed" }` or `{ kind: "signed-out" }` and carry nothing else. One channel object per tab, created once at module level; a React effect only subscribes and unsubscribes. A message a tab posted itself is never acted on.
- On `signed-out`, the receiving tab's read decides what it shows: signed out shows the full sign-in page; the same account stays; another account reloads. Spec 8 adds the pending-input drop before the read.
- Deferral: while this tab's sign-in or second step is in flight (in the dialog or on the full page), message-started and visibility reads are coalesced into one read when it settles.
- A browser without `BroadcastChannel` keeps the visibility check only (tested by deleting `window.BroadcastChannel` in an init script).
- The generation rule (`sessionCheck`) applies to every read.

**Ask First:** any server or route change; changing `signInClient.js`'s outcomes.

**Never:** browser storage (spec 8); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Load, visible | page load signed in | exactly one `POST /session/use` | N/A |
| Load, hidden | page loaded hidden; then shown; then hidden and shown again | none while hidden; on the first show the read, then one ping; none on the second show | N/A |
| Load, hidden, ended | page loaded hidden; the session ended; then shown | the read answers signed out; the full sign-in page; no ping; no dialog | N/A |
| Rotation elsewhere | tab 1 changes the password; tab 2 shows the page at the same moment, its read answering signed out on the old cookie | one confirming read; tab 2 stays on the app; no dialog appears | N/A |
| Deliberate opening | the page clock moved 60 s past the page-open ping; My account opened; closed and opened again within the minute | one ping, then none | N/A |
| Opening inside the window | My account opened within 60 s of the page-open ping | no ping | N/A |
| Sign-in in place | same-account sign-in in the dialog, within a minute of another ping | one ping (always sent) | N/A |
| No automatic use | visibility changes, cross-tab checks, My account's reads, a minute open with nothing done | no `POST /session/use`; only GETs | N/A |
| Refused ping on load | the ping answered `not_signed_in` on a load | the full sign-in page | `not_signed_in` |
| Cross-tab, sign-out | tab 1 signs out from the menu; tab 2 visible | tab 2 shows the full sign-in page without being hidden and shown | N/A |
| Cross-tab, ended | tab 1 finds the session ended on its own visibility check | tab 1 posts once; tab 2 shows the dialog; tab 2 posts nothing | N/A |
| Bound | three tabs; one signs out | at most one session read per tab within 2 seconds; no further posts | N/A |
| Rotation | tab 1 changes the password | tab 2's read finds the same account; nothing changes there | N/A |
| Deferred | a message arrives while this tab's second step is held | no read until it settles; then one | N/A |
| No channel | `BroadcastChannel` absent | the visibility check still works; no error | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` -- the visibility check (139–166), `sessionCheck` (100), the callbacks (189–192).
- `site-studio/src/AccountMenu.jsx` -- `openMyAccount`, `openInvite` (where the deliberate-opening ping goes), `signOut` (98–113).
- `site-studio/src/admin/signInClient.js` -- `readSession` (unchanged; the ping is its own module).

## Tasks & Acceptance

**Execution:**
- [x] `site-studio/tests/session-use.test.mjs` (new) and `site-studio/browser-tests/session-use.spec.mjs` (new) -- written first and seen failing.
- [x] `site-studio/src/sessionUse.js` (new), `src/sessionChannel.js` (new).
- [x] `site-studio/src/main.jsx`, `src/App.jsx`, `src/AccountMenu.jsx`, `src/admin/SignInPage.jsx` (the post after a sign-in only) -- the ping, the posts and the listener.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given an open page, it sends no use request by itself; it sends one when it opens visible and on a deliberate opening (criterion 11). → Test: "Criterion 11: an open page sends no use request by itself; it sends one when it opens visible, none on visibility changes, messages, My account's reads or a minute with nothing done, and one on a deliberate opening after the minute"
- Given two tabs, a session change in one is seen by the other at once (row 20). → Test: "Row 20, cross-tab sign-out: a sign-out from the account menu in one tab shows the full sign-in page in the other at once, without it being hidden and shown" (and "Cross-tab, ended: …", "Rotation: …")
- Given three tabs and one sign-out, the reads are bounded and nothing loops (finding 15). → Test: "Finding 15, the bound: with three tabs, one sign-out makes at most one session read per other tab within 2 seconds, none in the tab that signed out, and no further posts"

**Deliberate breakages** (each seen failing):
- A ping on every visibility change fails the hidden-load row.
- No confirming read fails the rotation-elsewhere row.
- Posting in reaction to a message fails the bound row.
- A second channel object per render fails the bound row.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs session-use.spec.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criterion 11 proven in both projects; rows 4 (page), 8 (c) and 20 met as `deferred-intake.md` says; no existing test changed.

## Orchestrator ruling on the rotation post (2026-11-28)

Dated note, outside the frozen block. The `session-changed` post after this tab's own token rotation had no hook in the Code Map's files: only `src/account/MyAccount.jsx` knows that a password change or "Sign out everywhere else" succeeded. Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28): "option (a)". `MyAccount.jsx` gains an optional `onSessionRotated` prop, called from `othersEnded` (so only on a `done` reply of either change). `AccountMenu.jsx` forwards it and `main.jsx` posts. Reason: option (b), posting on the second `onSessionChanging` call, would post after refused or unanswered rotations and would pair concurrent rotations wrongly; option (c) would leave the "Rotation elsewhere" row unbuilt. Conditions: that is the only change to `MyAccount.jsx` (the prop, its latest-callback ref and the call); a test in both projects that the post goes out after a successful rotation and not after a refused one or one with no answer; and the "Rotation elsewhere" row proving the other tab confirms with a second read and opens no dialog.

## Orchestrator ruling on deferral on the full sign-in page (2026-11-28)

Dated note, outside the frozen block. Spec 7b's first build also held reads on the full sign-in page (the "or on the full page" half of `SPEC.md`'s Deferral rule, and the deferred-work entry from spec 7a1's review, row 11). The spec's named run then found two earlier tests failing in both projects: `second-step.spec.mjs` 662 ("In flight, Back's sign-out confirmed after the app has opened (the visibility check found the stored session) …") and `session-in-place.spec.mjs` 665 ("Spec 5's row 10: the sign-in page's own session read is not held back by a newer read that fails …"). Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28; Kevin is told and can overrule): "option (a). No deferral on the full page." The orchestrator's reasons: the deferral exists to protect what the session-ended dialog keeps on the page; on the full sign-in page nothing is kept, and the generation rule already stops a stale read being applied. The two failing tests pin behaviour ruled earlier and proven through story 1.5's review rounds (a visibility read during an in-flight second step finds the stored session and opens the app) and spec 7a1's settlement of spec 5's row 10. Option (b) would reverse both for no gain to the person, and option (c) would make a visibility change and a message behave differently during the same sign-in. As ruled:
1. In the dialog, visibility and message-started reads are held while its sign-in, second step, sign-out or own read is in flight, and coalesced into one.
2. On the full page, a message-started read runs at once, exactly as a visibility read does, under the generation rule. The two earlier tests stay unchanged and must pass.
3. The "Deferred, on the full sign-in page" test is replaced by one, in both projects, showing that a message on the full page during an in-flight sign-in runs its read at once, that the read's answer is not applied over the sign-in, and that the sign-in still opens the app.
4. Dated notes beside `SPEC.md`'s Deferral rule and in `deferred-work.md` (row 11 closed as not built).

The orchestrator also accepted the reading on coalescing a message that arrives while a read is in flight (below).

## Build record (2026-11-28)

Dated notes, outside the frozen block. Built on `story/1.6` from `2d6e4025ed38196dccd10531f8accf4853394480` (spec 7a2) by this spec's own session, directly from the spec, as specs 7a1 and 7a2 were. The orchestrator's brief adds rules that a context-free implementation subagent would not have (tests first, the deliberate breakages, one browser run at a time, the review's model), so no implementation subagent was launched. `sprint-status.yaml` was not changed (the brief forbids it), so the workflow's sprint-status sync was skipped.

### Files

- New: `src/sessionUse.js` (the pure ping rule: `openingPingDue`, `firstShowPingDue`, `useOutcome`, `createUsePing` with an injected clock, `sendUse`); `src/sessionChannel.js` (the one module-level channel, `postSessionChange`, `subscribeSessionChanges`, `messageKind`, the pure `needsConfirmingRead`); `tests/session-use.test.mjs`; `browser-tests/session-use.spec.mjs`.
- Changed, in the Code Map: `src/main.jsx`, `src/App.jsx` (two props passed through), `src/AccountMenu.jsx` (the ping when My account or the invite panel opens; `onSessionRotated` forwarded), `src/admin/SignInPage.jsx` (the post after a sign-in, in both of its success paths, and nothing else).
- Changed, outside the Code Map, by the orchestrator's ruling above: `src/account/MyAccount.jsx` (the `onSessionRotated` prop, its latest-callback ref, and the call in `othersEnded`).
- Bookkeeping: this file; spec 7a2's file (the orchestrator's dated ruling note, at its request); `SPEC.md` (a dated note under the Deferral rule, by the ruling above); `_bmad-output/implementation-artifacts/deferred-work.md` (spec 7a1's row 11 closed as not built).
- No existing test changed. `browser-tests/test-addresses.mjs` gains one line, `"session-use.spec.mjs": 7`, added for the review's test "Deferred, in the dialog, which stays", which leaves a sign-in at its second step (a counted failure) and sends its own address. No other test in the new file leaves a counted failure: no wrong password or code is sent to the server, and the refused password change is answered by a route.

### How it is built

- **The ping.** One `createUsePing()` per page (`main.jsx`). The page-open ping is decided by the load's session read (`decidePageOpen`). Signed in and visible: sent at once. Signed in and hidden: `loadedHidden` is set, and the first show's visibility read sends it once that read answers signed in as the same account (`firstShowPingDue`). After the review (row 1), a show whose read is retired, taken over or cannot be checked leaves it for the next show, and a page that leaves the app first has none left (row 2). At `/invite` it is not sent, since the app is never shown there. A refused page-open ping is E2 (`refusedOnLoad`): a read, where signed out shows the full sign-in page and never the dialog, the same account stays, another account reloads, and a read that cannot be checked changes nothing. After the review (row 3), a person who did something while the ping was out gets the dialog, by ruling 3. The sign-in-in-place ping is sent by `signedInAgain` for the same account; a deliberate opening's ping by `AccountMenu` once My account or the invite panel has opened. A refusal of either of those is E1 (`sessionLost`). Nothing else calls the ping.
- **Posts.** `session-changed`: from `SignInPage` on its own sign-in (password, or second step, in either variant); from `main.jsx` on its own token rotation (`sessionRotated`, by the ruling above) and on its own move into `ended` from a visibility read, E1's read or the read after a saved name or `account_changed` (`enterEnded`). `signed-out`: from `signedOut`, the confirmed deliberate sign-out of the account menu or the dialog. A read a message started never posts.
- **Receiving.** The visibility check and the messages share one function, `checkSession(source)`. A `session-changed` message acts as E4 (the visibility read's outcomes, except that a move into `ended` posts nothing). A `signed-out` message acts as E5: signed out shows the full sign-in page, the same account stays (in `ended`, the dialog closes), another account reloads, and a read that cannot be checked shows "Sign-in cannot be checked". In `signedOut` and `unknown`, a message's read acts as the visibility read does in `signedOut`.
- **A reading, told to the orchestrator (2026-11-28):** a message that arrives while a visibility or message read is in flight starts no read of its own. If it did, the new read would retire the in-flight one, and there would be nothing left to confirm. Instead the in-flight read, once answered, is followed by one more read. When the answer was signed out, that read is the confirming read (ruling 1). However many messages came during the read, they share that one extra read, which starts after all of them (corrected after the review, row 5). A newer visibility read still retires the one in flight, as before, and takes over what was waiting for it. A message's read retired by a newer change of session is read again (review row 16).
- **The confirming read** is applied to every read that can move the page into `ended` in a tab that did not make the change: `checkSession`, and through `readConfirmed`, E1's read, the read after a saved name, and E2's read. A `session-changed` message within 2 seconds before the read started (measured from the start since the review, row 17), or during the read, triggers it. Its own generation rules out this tab's own changes.
- **Deferral, in the dialog only (by the ruling above).** In `ended`, while the dialog's sign-in, second step or sign-out is in flight, or its own read after a sign-in runs, visibility and message-started reads are held and coalesced into one. That one read keeps the strongest source (`signed-out`, then `session-changed`, then a visibility change) and runs once things settle, only if the page is still in `ended`. A `signed-out` message that waited is not covered by `signedInAgain`'s read: it runs if the dialog stays. On the full sign-in page nothing is held: a message's read runs at once, as a visibility read does, and the sign-in's own generation steps keep a stale answer from being applied. Spec 7a1's deferred row 11 is closed as not built.

### Matrix rows and their tests (`browser-tests/session-use.spec.mjs`)

| Row | Test |
|---|---|
| Load, visible | "Criterion 11: …" (exactly one ping after the load) |
| Load, hidden | "Load, hidden: …" |
| Load, hidden, ended | "Load, hidden, ended: …" |
| Rotation elsewhere | "Rotation elsewhere: …" |
| Deliberate opening | "Criterion 11: …" (My account, after a minute) and "Deliberate opening, the invite panel: …" |
| Opening inside the window | "Criterion 11: …" (My account within the minute) and "Deliberate opening, the invite panel: …" (again 59 seconds later) |
| Sign-in in place | "Sign-in in place: …" |
| No automatic use | "Criterion 11: …" (visibility changes, a message, My account's reads, `page.clock.runFor(61 000)`) |
| Refused ping on load | "Refused ping on load: …" |
| Cross-tab, sign-out | "Row 20, cross-tab sign-out: …" |
| Cross-tab, ended | "Cross-tab, ended: …" |
| Bound | "Finding 15, the bound: …" |
| Rotation | "Rotation: …" and, by the ruling's condition, "Rotation post: …" (posted after a successful password change and "Sign out everywhere else", not after a refused change or one with no answer) |
| Deferred | "Deferred, in the dialog: …"; on the full page, by the ruling above, "Not deferred on the full sign-in page: …" |
| No channel | "No channel: …" |

Added for the review (see the triage log): "Sign-in elsewhere: …", "Deferred, in the dialog, which stays: …", "Signed-out message, the other outcomes (E5): …", "Confirming read, the 2-second window: …" and "Refused deliberate ping, and E1's post: …". "Load, hidden" now holds the first show's read, and "Sign-in in place" now asserts the posts. The file has 20 tests per project.

The 60 000 ms pin (59 999 skipped, 60 000 sent), the first-show decision, the reply mapping, the message shape, the channel's path with a channel present, and the confirming read's 2-second window are unit tests in `tests/session-use.test.mjs` (11 tests).

Seen failing first. The unit file failed on import: the modules did not exist. The browser file, on the built `2d6e402` code with only the tests added (Chromium, 14 tests then): 11 failed and 3 passed. The three that passed test behaviour that already existed: "Load, hidden, ended" (the first show's read already showed the full sign-in page), "Deferred, in the dialog" (visibility reads already waited in `ended`, and there were no messages), and "No channel". One of the 11 that failed, "Deferred, on the full sign-in page", was later replaced by "Not deferred on the full sign-in page", by the orchestrator's ruling. The replacement and the review's tests were not run against the old code. "Rotation post" was added afterwards, with the ruling; it was not run against the old code. Before `MyAccount.jsx` was changed, it and "Rotation" and "Rotation elsewhere" could not pass, and the last two were seen failing in a run of the new code without that change.

### Deliberate breakages (Chromium, each built and run, restored from a kept copy and checked equal by hash)

1. A ping on every visibility change (the visibility handler calling the page-open ping each time): "Load, hidden" failed (2 pings, expected 1).
2. No confirming read (a signed-out answer applied at once): "Rotation elsewhere" failed (1 read, expected 2; the dialog opened).
3. Posting in reaction to a message (a `signed-out` message's read that found the session signed out posting `signed-out`): "Finding 15, the bound" failed (the tab that signed out read twice, expected 0).
4. A second channel object per render (a `BroadcastChannel` made in `Start`'s body with its own listener): "Finding 15, the bound" failed (the tab that signed out acted on its own message and read twice).

A note on breakage 2: with only the `needsConfirmingRead` branch taken out, a `session-changed` message that arrived during the read still gives the read again (the coalescing above), so "Rotation elsewhere" would pass. The breakage therefore removed what both branches do: it applied a signed-out answer at once. The "within the last 2 seconds" half of the rule is exercised only by the unit test.

## Review Triage Log

Three review layers, started together on the latest Opus model (`opus`) at medium effort, by Kevin's instruction relayed by the orchestrator ("I'm ok with reviews using Opus Medium", 2026-11-27): Blind Hunter (12 findings, the last holding three small cleanups, so 14), Edge Case Hunter (7 located findings and 4 claim findings, so 11), and Verification Gap (7 gaps, no other findings). As far as each could tell, each layer reported its model as Claude Opus 5.5 (`claude-opus-5-5`) and its effort as low (Blind Hunter, Verification Gap) or "low-to-medium" (Edge Case Hunter), not the medium it was started with. These are recorded as reported. All three read `C:\Users\Kevin\AppData\Local\Temp\7b-review.diff` (108.2 kB, the diff from the baseline, the new files included). BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH1, ECH1, ECH2, ECH claim 2: a page loaded hidden loses its page-open ping when the first show's read is retired, taken over by a newer show, or cannot be checked | medium | Read in the code: `loadedHidden` was cleared before the read answered, and the next run computed `firstShow` false. | patch (`loadedHidden` is no longer cleared there; the ping, once sent, rules out any other through `pageOpen.sent`) |
| 2 | ECH3, ECH claim 3: a hidden load that left the app before its first show (a message read moved it to `signedOut`), then signed in on the full page, would ping on a later visibility change | low | Read in the code: nothing cleared `loadedHidden` outside `signedIn`. | patch (`applySession` clears it when the page leaves the app) |
| 3 | BH2: E2 ignored a deliberate action made while the page-open ping was in flight (up to 15 s) and dropped the page to the full sign-in page | low | Real but rare: the ping goes out at load. Ruling 3 decides by the first deliberate action, which E2's parenthesis assumes has not happened yet. | patch (`endedFrom`, as every other read does; a move into `ended` posts). Leftover note for the orchestrator: this reads E2's "never the dialog" as conditional on its own premise. |
| 4 | BH3: announcing `ended` with `session-changed` makes each receiving tab read twice (the confirming read), and the bound is tested only for `signed-out` | low (rejected) | As specified: the posting rule gives the move into `ended` the kind `session-changed`, ruling 1 confirms a signed-out answer after that kind, and D-11's bound test is the sign-out's. "Cross-tab, ended" pins the two reads. A new kind would change the frozen message shape. | reject |
| 5 | BH4: "each message still gets exactly one read" is wrong: messages during one read share one extra read | low | As cited. | patch (the comment and the build record reworded) |
| 6 | BH5: in the dialog, a held read is dropped when the dialog's own sign-in succeeds, against "never dropped" | low (rejected) | By design since spec 7a1: `signedInAgain`'s read, newer than anything held, is the one read after the sign-in settles, so nothing held goes unanswered. A held `signed-out` message is no longer cleared by it, and still runs if the dialog stays (row 7's test). Recorded in the build record. | reject |
| 7 | BH6: coalescing and the strongest source in the dialog are never exercised (the one read after the hold was `signedInAgain`'s) | gap | Read in the test: the second step succeeded. | patch (test "Deferred, in the dialog, which stays: …": a held second step refused, a visibility change and a `signed-out` message coalesced into one read with E5's outcome) |
| 8 | BH7, VG1, VG2, VG6: Row 20 tested in one direction only: the sign-in's post, a signed-out tab opening the app, and E5's other-account and cannot-be-checked outcomes untested | gap | Pre-verified (VG). | patch (tests "Sign-in elsewhere: …", "Signed-out message, the other outcomes (E5): …"; "Sign-in in place" now asserts the dialog sign-in's post). Declined in part: the dialog's Sign out posts through the same `signedOut` callback as the account menu's, which "Row 20" and "Finding 15" test. |
| 9 | BH8: "Load, hidden" shows the request order but not that the ping waits for the read's answer | gap | As cited. | patch (the first show's read is held at the route; no ping until it is released) |
| 10 | BH9, ECH6: a message arriving during a `readConfirmed` read (E1, the read after a saved name, E2) starts its own read and retires it | low (rejected) | Real, but the newer message read reaches the same outcomes, and E1 reads again within its three tries. The confirming read there still covers the 2-second window (row 18's test). Coalescing these reads too would add a branch for a rare case. | reject |
| 11 | BH10, ECH7: no page-open ping when the app opens after a full-page sign-in, after set-up, or after "Sign-in cannot be checked"'s Try again | low (rejected) | Sign-in and set-up write the session's last use themselves (story 1.3's D-4 amended; `writeSession`). The ping rule names the page opening, and the frozen block says nothing for the Try again path. Leftover note for the orchestrator. | reject |
| 12 | BH11: the unit tests skip the path with a channel, and use a stand-in for `NO_ANSWER` | low | As cited. | patch (unit test "with a channel: …" over a fake `BroadcastChannel`; the real `NO_ANSWER`) |
| 13 | BH12a: `deferredIn` is always `ended` | low | As cited, after the full-page ruling. | patch (removed) |
| 14 | BH12b: `onDeliberateOpening` guarded by `withAccount`, `onSessionRotated` not | low | As cited. | patch |
| 15 | BH12c: the comment above `SOURCE_STRENGTH` is garbled | low | As cited. | patch |
| 16 | ECH4, ECH claim 1: a message read retired by a newer change drops its own source (only `pending` was re-run) | low | Read in the code. | patch (`leftOver` keeps the run's own source unless it was a visibility read) |
| 17 | ECH5, ECH claim 4: the 2-second window was measured when the read answered, so a slow read lost it | low | Read in the code. | patch (measured from the read's start, in `checkSession` and `readConfirmed`) |
| 18 | VG3: the confirming read on E1's, the saved name's and E2's reads is untested | gap | Pre-verified (VG). | patch (test "Confirming read, the 2-second window: …", its E1 part) |
| 19 | VG4: `enterEnded`'s post from E1 is untested | gap | Pre-verified (VG). | patch (test "Refused deliberate ping, and E1's post: …") |
| 20 | VG5: a refused deliberate-opening ping is untested | gap | Pre-verified (VG); filed as defer, but the test is short. | patch (the same test) |
| 21 | VG7: the 2-second half of the confirming read is untested in a browser | gap | Pre-verified (VG); filed as defer. | patch (test "Confirming read, the 2-second window: …", with its outside-the-window control) |

Tally: 32 findings in 21 rows. Fixed: 17 rows (1, 2, 3, 5, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21; row 8 declined in part). Declined: 4 rows (4, 6, 10, 11). Deferred: none. There is no intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Review fixes seen failing

None of the review's new or changed tests was run against the code with its fix taken out. Each passed on the patched code, in Chromium first and then in both projects in the whole suite (two exceptions are given below).

### Final verification (2026-11-28)

Run in `site-studio/` on the final code, one command at a time, Playwright output in the system temp folder:

- `npm run typecheck`: no errors.
- `npm test`: 366 of 366 passed (355 before, plus the 11 in `tests/session-use.test.mjs`).
- `npm run build`: built.
- The named run, `npx playwright test --config browser-tests/playwright.config.mjs session-use.spec.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs`: this ran after the full-page ruling, before the review's fixes. It gave 227 passed and 1 failed: `session-in-place.spec.mjs:319` "Held second step, Back: …" in Chromium. That test failed at its start: My account did not open, and the menu showed "My account could not be loaded. Check the connection and try again." (a failed import of My account's chunk). It passed when rerun alone (1 passed). An earlier named run, before the ruling, is described in the ruling's note above. After the review's fixes, `session-use.spec.mjs` alone gave 20 of 20 in Chromium.
- The whole browser suite (`npm run test:browser` run as its two parts, the build and then Playwright, so the output stays outside the repository): 414 tests, 207 per project (187 at the start, plus the 20 in `session-use.spec.mjs`). WebKit iPhone: 207 passed. Chromium: 205 passed and 2 failed:
  1. `session-in-place.spec.mjs:1336` "Two refusals at once: …" (spec 7a2's test): "one session read for both refusals", expected 1, received 2. Both forms showed the renewed-meanwhile line, so the second refusal most likely came back after the shared read had answered. That would be a timing race in the test.
  2. `session-use.spec.mjs:790` "Confirming read, the 2-second window: …": My account did not open at the test's start (`typeNameInMyAccount`). The failure's snapshot was not kept in the output folder, so it is not known whether this was the same chunk-load failure as above.
  
  Both passed when rerun alone together (2 passed). Neither failure is shown to be caused by this spec's change, and neither is proven not to be.

Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed, and this spec's Verification does not name them). `sprint-status.yaml` was not changed (the brief forbids it; the workflow's sync to `review` was skipped). Nothing was deployed or pushed.

## Orchestrator's acceptance of the build (2026-11-28)

Dated note, outside the frozen block, recorded by spec 8's session at the orchestrator's request. Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28): the orchestrator's rerun on `d6d09ad6f742ec2fb19bb21ee48ade23543f1882` gave 366 unit tests, 730 server tests, 414 browser tests and a passing self-hosted smoke test; the two Chromium failures of the build session's whole-suite run did not recur. It accepted the four declined triage rows (4, 6, 10, 11) and the ten leftover notes as built. That includes: E2's "never the dialog" holds only while nothing has been done in the page; no page-open ping after a full-page sign-in, set-up, or "Sign-in cannot be checked"'s Try again, because sign-in and set-up write the last use themselves; the invitation page's accept is not announced to other tabs, which learn of it on their next visibility read; and the review fixes' tests were not run against the code with each fix removed, accepted as a stated gap.
