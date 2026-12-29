---
tracker_id: "SCRUM-441"
id: 1
type: story
title: "The page hears of a changed access or session within seconds"
parent: "epic-see-other-people-s-changes"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-04", "E04-REQ-05", "E04-REQ-06", "E04-REQ-07", "E04-REQ-08", "E04-REQ-09", "E04-REQ-10", "E04-REQ-11", "E04-REQ-12", "E04-REQ-13", "E04-REQ-14"]
invariants: ["INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# The page hears of a changed access or session within seconds

## Description

An open project's page finds out by itself, within seconds, what the server knows and the page does not.

**The question.** Every 3 seconds, and at once when the person comes back to the page, it asks what was saved after the point it knows. The answer says whose answer it is, the person's role, and each later change with who made it and when. Usually it says that there is nothing.

**What people see now.** Someone made a Viewer, made an Editor, removed from the project or signed out elsewhere sees that without pressing anything. The changed items themselves are shown by story 2; until then the page passes over them.

**What it must not do.** A check does not keep a person signed in, does not send an edit again, and is not made by a page that is hidden or covered.

## Requirements

- **E04-REQ-01 — Every 3 seconds (parent R2):** WHILE a shared project's page is shown and E04-REQ-05 does not hold, the app shall send a check 3 seconds after the last one ended.
- **E04-REQ-02 — At once (parent R2):** WHEN the page is shown again, gets the focus, has its network back or loses a dialog that covered it, the app shall send a check at once.
- **E04-REQ-03 — One at a time (parent R2):** WHILE a check is under way, the app shall send no second one, however many events ask for it.
- **E04-REQ-04 — What the answer holds (parent R2, R27):** WHEN a member or a member's access token asks what changed after a number of the change log, the server shall answer the number now reached, the caller's account and role, and each later operation in order with who made it, when, and each of its items as the operation left it or as deleted.
- **E04-REQ-05 — Not asked (parent R2):** WHILE the page is hidden, covered by the session-ended or the set-up dialog, covered for another account, or in the middle of a sign-in or a sign-out, the app shall send no check.
- **E04-REQ-06 — Much to tell (parent R2):** IF more than 100 operations or about 1 MB of them follow the number asked from, THEN the server shall answer the earliest of them and say that there are more, and the app shall ask for the next at once.
- **E04-REQ-07 — No use of the session (parent R2):** The server shall leave a session's last use, and so its end, as it was when it answers a check, whatever the page sent it for.
- **E04-REQ-08 — Whose answer it is (parent R27):** The server shall name the account it answers in every reading of a project, every check, and every refusal for a deactivated account; the app shall take an answer that names another account as none and read its session.
- **E04-REQ-09 — The role (parent R2):** WHEN a check answers another role than the page has, the app shall let the person edit, or only view, from then on, by the rules of version 6 story 2.3 for edits that lost their access.
- **E04-REQ-10 — No longer a member (parent R2):** WHEN a check is answered that the person has no such project, the app shall keep the project on the page as view only, say that it is not kept up to date, and check every 30 seconds until the person has access again.
- **E04-REQ-11 — Session ended (parent R2):** WHEN a check is answered that the session has ended, the app shall stop checking and show the session-ended dialog.
- **E04-REQ-12 — No answer (parent R2):** WHEN a check gets no answer, the app shall say that the page is not connected, to a Viewer in words of their own, and check again after 2, 5, 15 and then every 30 seconds, or at once by E04-REQ-02.
- **E04-REQ-13 — Reading is not sending (parent R27):** The app shall send no refused, stopped or marked edit because a check was made or answered.
- **E04-REQ-14 — Answers it cannot use (parent R2):** IF four checks in a row are answered with something the page cannot read, THEN the app shall say that other people's changes cannot be loaded and that a reload shows the latest, until a check succeeds.

The epic says what "check", "news" and "in use" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-4 (only for this account, and no use), INV-5 (true words). INV-1 to INV-5 of version 6 story 2.3 stay in force.
- Must not change: what "Save again" and "Put back" do; how the save queue looks for its own open requests; the dialog of an ended session and what it offers to a deactivated person; a reading for an agent, but for what is added to it.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01, 02, 03 | A clock moved by the test: nothing for 9 seconds; then shown, focus and network back at the same moment; then the same three while a check is out | Three checks, 3 seconds after each answer; one more at once; none beside the one that is out | Unit test of the table |
| E04-REQ-04 | Three operations by two people and one by an agent, asked from 0, from 2, from the last number, and by a Viewer and a read-only token | The operations after that number in order, each with its number, time, person or agent and its items as the log has them; an empty list from the last; the caller's own role | Server test |
| E04-REQ-04 | A deletion; a building with its first floor; an operation of 100 changes | The deleted item by kind, identifier and version; both items; all 100 | Server test |
| E04-REQ-04 | Someone who is no member, a token for another project, no session, `since` missing, negative, a fraction or text | Refused as a reading of the project is, or `invalid_input`; nothing written, no store made | Server test |
| E04-REQ-06 | 250 operations after the number; one operation larger than 1 MB; entries added between two parts | Three answers, the first two with more to come, no operation twice or missing; the large one alone; the new ones in a later part | Server test |
| E04-REQ-07, INV-4 | The session's last use before and after 50 checks; checks that go on past the end of the idle period; a check after the page got the focus | Unchanged; then `not_signed_in` at the time at which a session without checks ends | Server test, by the stored time and by the clock |
| E04-REQ-08, INV-4 | A reading, a check and a save with the cookie of a deactivated account; a reading by another account | `access_changed` that names that account; the reply names the account that asked | Server test |
| E04-REQ-08, INV-4 | The page's person has unsaved edits, another account signs in in a hidden tab and is deactivated, the page is shown again, in a browser without a tab channel | The first person's edits are not offered; the page goes for the other account or stays covered | Browser test; unit test |
| E04-REQ-08 | A later reading of the project | One request, with no reading of the session after it | Browser test, by the requests |
| E04-REQ-05 | The page hidden for a minute; the session-ended dialog open; the set-up dialog open; covered for another account; a sign-out on its way; then each over | No check in any of them; one at once after each | Browser test for hidden and ended; unit test for each |
| E04-REQ-05, 08 | A check is out as the page is covered for another account, and is answered then; the page is left while one is out | Nothing taken from it; nothing happens | Unit test |
| E04-REQ-09 | Editor to Viewer with an edit waiting and a text half typed; back to Editor | View only within 5 seconds, both marked "access changed" and to be copied; "Save again" within 5 seconds, nothing sent before it | Browser test, 1280 and 375 wide |
| E04-REQ-10 | Removed from the project, then added again | View only with the line; a check every 30 seconds; the line gone and editing back after the next | Browser test with a moved clock; unit test |
| E04-REQ-11 | An administrator signs the person out; the account is deactivated with an edit unsaved | The dialog within 5 seconds; for the deactivated person their list with Copy, however many checks were made before | Browser test |
| E04-REQ-12 | The network off for an Editor and for a Viewer, then on; a check that is never answered | The banner, in the Viewer's own words; it goes and a check is made at once; after 10 seconds it counts as no answer and the next is made | Browser test; unit test |
| E04-REQ-13 | An edit refused by the store, one marked for lost access and a queue stopped by an ended session; 10 checks answered, some failed | No request but the checks | Unit test on the queue; browser test for the first |
| E04-REQ-14, INV-5 | Four answers that are not the declared one, then a good one; three and then a good one | The line after the fourth, gone with the good one; no line | Unit test; browser test |
| E04-REQ-01 to 14 | Random runs of the check's table: shown, hidden, covered, back, network, answers of each kind, late, lost, left | Never two checks at once; never one while silent; always one again within 30 seconds of being shown; no answer of another account taken | Unit test, with counted outcomes |

Verify: With a project open in two browsers, make one person a Viewer: that page is view only within 5 seconds without a press. Hide the page: the browser's network list shows no more checks.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7, AD-12)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It decides whose answer counts and when edits may go. A fault offers one person's edits to another, keeps a session alive, or sends what was refused.
- Separate review: yes. Something could be seen by the wrong person: the list of a deactivated person's edits, and a page covered for another account.
- Closes in `deferred-work.md` the entries of 2.4 on two requests for each reading, on readings that starve each other, on resuming at every reading and on a covered page; of the entry "Others' changes, left from story 2.2" its part on the account; of the entry "The check for other people's changes will learn first …" all but the open offer. Closes rows 1 and 13 of story 2.3 in `accepted-limits.md`.
- Suggested: a route `projectNews`, `GET /api/v1/project/news?id=…&since=…`, class `read`, project field `id`. A name of its own because older browser tests hold back addresses that begin with `/api/v1/project/change`. Reply `{ accountId, role, serverTime, sequence, isMore, operations }`; an operation `{ sequence, at, by: { accountId, name, tokenName }, changed, deleted }`. `changed` are the logged `after` values, which have the shapes of `projectItem`, `projectFloor` and `savedItem`; a deletion gives kind, identifier and the version before it. The project's reply gets `accountId` and `sequence`, read in the same step as its items.
- The number is the entry's `id` in `change_log`, which only rises; 0 before the first change. The store reads by it (`id > since`), so no index is needed. No operation identifier is in the answer: it is its caller's own text.
- The access gate decides as for a reading. `access_changed` gets the account's identifier only from `endedByDeactivation`, which knows whose session it was, and not for a Viewer's refused change.
- The table of the check, a module without React (suggested `src/projects/newsChecks.js`), given its clock and its sending:

| State | shown, focus, network back, dialog gone | hidden, covered, sign-in or sign-out under way | 3 seconds, or the wait, over | answered | no answer in 10 seconds | left |
| --- | --- | --- | --- | --- | --- | --- |
| waiting | asks | silent | asks | (a late one) nothing | nothing | ended |
| asking | goes on; asks again at once if this one ends without an answer | silent, one out | nothing | own account: taken, then waiting, or asks at once when there is more; another's: nothing taken, the session is read | waiting, longer each time | ended |
| silent, one out | asking | stays | nothing | hidden: taken, stays silent; covered or signing: nothing taken, and asked for again later | silent | ended |
| silent | asks | stays | nothing | nothing | nothing | ended |
| ended | nothing | nothing | nothing | nothing | nothing | nothing |

- An answer that the page cannot use (E04-REQ-14), a 5xx included, has the next check wait as after no answer, and is no lost connection. While the server says that it is updating, or cannot open the project's data, the line has its first sentence alone, as a reload would show no more.
- "Project not found" names no account, so the session is read after it, as today, before the role is taken as gone.
- What never comes: an answer (10 seconds end it); "shown" after "hidden" (the page stays silent, which is right); the end of a sign-out (as today, the page is left or the menu opens again, and either says so).
- One shared reading in `ProjectPage.jsx`: today a newer reading retires an older one (`generation`), which would starve the dialog of a deactivated person. A later reading waits for or joins the one that is out, and none retires another. The dialog's own question (`readRole` with `anew`) is not a check and is still asked while the page is silent.
- Going on: `App.jsx` resumes the queue whenever `shared` is a new object or `readInVain` rises. In place of both, one signal says "the person is back", raised after a dialog closed and its reading was answered or failed. The present comment and the tests on resuming (`session-in-place`, `save-settles`, `connection`, `access-lost`) say which cases must still go on.
- E03-REQ-39's readings on focus are the check from now on; `lookAgain` runs when a check answered.
- Until story 2 the page keeps the number of its opening and passes over the operations, so the answers grow while others work. Not merged without story 2.
- Tests that matter: new `server-tests/project-news.test.ts` and `tests/news-checks.test.mjs`; `server-tests/project-room.test.ts`, `project-save-access.test.ts`, `project-save-connection.test.ts`, `gate.test.ts`, `account-deactivation.test.ts`, `session-use-routes.test.ts`, and the route sweeps that `TESTING.md` names; `tests/project-page-client.test.mjs`; browser: `access-lost`, `another-account`, `connection`, `project-page`, `project-data`, `session-use`.
- The page now asks by itself every 3 seconds. Look through the older browser tests that count requests, move the page's clock or hold back an address (`TESTING.md`, "When you add something").
- Put one dated sentence into architecture AD-6: the check asks by the number of the last change-log entry, and is answered the operations after it.
