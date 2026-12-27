---
tracker_id: "SCRUM-412"
type: epic
title: "Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others"
parent: "initiative-fixes"
covers: ["R2", "R4"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/app-review-2026-12-23/app-review-2026-12-23.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/accepted-limits.md", "_bmad-output/program-physecdesign/deferred-work.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3"]
refined: true
risk: high
status: done
---

# Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others

## Description

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

## Outcome

An update or a fault never leaves duplicates or silent gaps.

## Invariants

- **INV-1 — At most once:** The server shall make each change a person sends at most once, whatever stops while it is made.
- **INV-2 — True reply:** Every reply to a change shall be true of what was saved: made, not made, or not known.
- **INV-3 — No personal data in the log:** A line in the runtime log about a stop or a failed job shall hold no name, email address, link or secret.

## Requirements

"Change" means any request that changes an account, a session, an invitation, a reset link, an access token, a project, its members or a setting. A change to a project's buildings and floors is not one here (see Boundaries).

**What the server does and answers**

- **E01-REQ-01 — Not sent again (parent R4):** WHEN a store stops after it may have begun a change and before it answers, the server shall not send that change to the store again, unless making it twice leaves the same result as making it once (ending a session, recording a use or a last activity).
- **E01-REQ-02 — Not known (parent R2):** IF a store stops, or a call to it fails without an answer, after it may have begun a change, THEN the server shall answer that the change may have been saved. This holds for a second sending as for the first, and for a change E01-REQ-01 lets it send twice.
- **E01-REQ-03 — "Updating" is true (parent R2):** The server shall answer a change with "updating, try again shortly" only when nothing of that change was saved.
- **E01-REQ-04 — Refused before it began (parent R4):** WHEN a store refuses a request, or stops, because that same request comes from another release, the server shall send it once more, except one that sends an email message, which is answered as not confirmed after any stop.
- **E01-REQ-05 — A step that cannot make the change (parent R2):** IF a store stops during a step that cannot make the change (counting an attempt, admitting a token, checking a password, or completing an attempt whose password was wrong), THEN the server shall answer "updating, try again shortly" and shall not send that step again, unless the store refused it before it began (E01-REQ-04). An attempt already counted stays counted and is not part of the change.
- **E01-REQ-06 — Reads (parent R4):** WHEN a read is interrupted by a stop, the server shall repeat it once.
- **E01-REQ-07 — Email (parent R4):** IF a store stops while an email message is being sent, THEN the server shall not send that message again.

**What a person sees**

- **E01-REQ-08 — Current state shown (parent R2):** WHEN the reply is that a change may have been saved, the page shall say so and show the state as the server then holds it or, when the person's session has ended, ask them to sign in.
- **E01-REQ-09 — Nothing sent by itself (parent R2):** WHEN the reply is that a change may have been saved, the page shall not send the change again until the person asks.
- **E01-REQ-10 — Sign-in (parent R2):** WHEN the reply to either step of a sign-in is that it may have been completed, the page shall ask the person to sign in again and shall not say that the email, password or code is wrong. The server shall give the same reply whether the password was right or wrong.
- **E01-REQ-11 — Accepting an invitation (parent R2):** WHEN accepting an invitation may have been completed, the page shall say that the account may already exist and offer sign-in, and shall not say that the link no longer works.
- **E01-REQ-12 — A new password (parent R2):** WHEN set-up, a password change, the use of a reset link or administrator recovery may have been completed, the page shall say that the password may have been set and to try signing in with it.
- **E01-REQ-13 — Shown only once (parent R2):** WHEN an invitation link, a reset link, an access token or a set of recovery codes may have been made and could not be shown, the page shall say that it cannot be shown and how to make another. For recovery codes made as two-step verification was turned on, it shall say to sign in with the authenticator app first.

**Background jobs**

- **E01-REQ-14 — One failure stops nothing else (parent R4):** WHEN a background job fails, the store shall still run every other job that is due.
- **E01-REQ-15 — Tried again (parent R4):** WHEN a background job fails, the store shall try it again after 1 minute, doubling the wait after each further failure in a row up to 1 hour. A new due time set by the job's owner replaces the wait and leaves the number of failures as it was.
- **E01-REQ-16 — Back to normal (parent R4):** WHEN a job that failed succeeds, its next failure shall count as the first.
- **E01-REQ-17 — Over a restart (parent R4):** WHEN a store restarts, the wait of a failed job and its number of failures shall be as before.
- **E01-REQ-18 — Alarm missing (parent R4):** WHEN a store starts with jobs recorded and no alarm set, it shall set its alarm for the earliest of them.
- **E01-REQ-19 — Recorded (parent R4):** WHEN a background job fails, the store shall write one line to the runtime log with the kind of job and the number of failures in a row.
- **E01-REQ-20 — Existing installations (parent R4):** WHEN an installation made before this story runs the new build, it shall work without being created again and keep the jobs it had.

**Added by the check of 2026-12-24**

- **E01-REQ-21 — Sign-out (parent R2):** WHEN the reply to a sign-out does not confirm it, the page shall say that the person may still be signed in and offer to sign out again.
- **E01-REQ-22 — Forgotten password (parent R2):** WHEN a request for a reset message may have been received, the page shall say so, in the same words whatever the email address.
- **E01-REQ-23 — "Updating" at an invitation (parent R2):** WHEN accepting an invitation is answered "updating, try again shortly", the page shall say that and keep the form.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | The server makes an interrupted change once and answers truthfully | E01-REQ-01 to 07 | INV-1 to INV-3 |
| 2 | A person who is not signed in is told what may have happened | E01-REQ-10 to 12, 21 to 23 | INV-2 |
| 3 | A signed-in person sees what may have been saved | E01-REQ-08, 09, 13 | INV-2 |
| 4 | A failed background job is tried again and stops no other | E01-REQ-14 to 20 | INV-3 |

## Source criteria

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

Covers: NFR-2 (a save is acknowledged truthfully), NFR-8, AD-5, AD-20.

**Core behaviour**
- A change to an account, an invitation, a project or its members that was saved just before its object stopped for an update is not made a second time.
- When the server cannot tell whether such a change was saved, the person is told that it may have been, and the page shows the current state from the server. (CH-01 · reading)
- "Updating, try again shortly" is shown only when nothing was saved.
- A sign-in interrupted this way asks the person to sign in again and does not say that the email or password is wrong.
- Accepting an invitation interrupted this way says that the account may already exist and offers sign-in, and does not say that the link no longer works.
- When a background job fails, every other job due in the same object still runs at its time.
- A failed job is tried again later without anyone doing anything.
- An object that starts with jobs recorded and no alarm set sets its alarm again.

**Refusals and edge cases**
- A read interrupted by an update is repeated once, as today.
- An email message is still never sent twice, as story 1.17 requires.
- Each failure of a job is recorded in the runtime log with the kind of job and no personal data.

**Limits and values**
- A failed job is tried again after 1 minute, and the wait doubles after each failure up to 1 hour. (CH-02 · value)

**Evidence to record**
- Two releases call one installation so that an update interrupts each of these at least 20 times: creating a project, inviting a person, adding a member, changing a role, resetting a password, signing in and accepting an invitation. For each, some runs are interrupted before the change is saved and some after it is saved but before its reply. A run with no interruption does not count, and the test sends each request once and repeats nothing itself.
- Whatever the reply, every change is found made at most once, and exactly once when it was saved before the interruption.
- Every reply is one of three, and is true: success, when the change was made; "Updating, try again shortly", when it was not; or, when the server cannot tell, that it may have been saved, with the current state shown.
- For signing in and accepting an invitation, the third reply is the one given for each under Core behaviour.
- Under the self-hosted runtime, a job that always fails and a job due just after it are scheduled together, and the second runs on time.

Notes: Found by the [app review of 2026-12-23](../../../../app-review-2026-12-23/app-review-2026-12-23.md). It corrects the reasoning of decision D-11 of story 1.2, which accepted this area as safe on the ground that a stop always comes before anything is written. Saves of project items are not affected, because each carries an operation identifier (AD-5, story 2.2).

## Done when

- Two releases call one installation so that an update interrupts each of the seven changes under Evidence to record at least 20 times, some before the change is saved and some after. Runs without an interruption are not counted, and the test repeats nothing. Every change is found made at most once, exactly once when it was saved before the interruption, and every reply was true.
- A person whose change was interrupted sees what the server holds, on every page that sends a change.
- A job that always fails and a job due just after it are scheduled together under the self-hosted runtime, and the second runs on time.
- The entry for decision D-11 of story 1.2 in `accepted-limits.md` and `deferred-work.md` says what is now true.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: a change to a project's buildings and floors. It carries an operation identifier, so sending it again never makes it twice (story 2.1).
- Non-goal: an identifier kept with every other change, which would let the server find out what became of it. The third reply is used instead (see Notes).
- Non-goal: a job that hangs or stops its own store. A slow job still delays the others in its store until it ends, as today.
- Non-goal: a caller of an older build. An update from a build made before this story still repeats by the old rule on that build's side.
- Non-goal: carrying out an update, the update record and what background work does while one exists (Epic 9).
- Must not change: the email job's own waits and its rule that a started message is never sent again; the tokens' job's own waits; the one-minute wait of a job this build has no handler for; what a store does with jobs while its data format does not match the build.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/initiative-fixes.md, section Requirements, R2, R4
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others"
- source — _bmad-output/program-physecdesign/app-review-2026-12-23/app-review-2026-12-23.md, section "Server"
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-5, AD-20
- deferred — _bmad-output/program-physecdesign/accepted-limits.md, stories 1.1 and 1.2, row 1 of each; _bmad-output/program-physecdesign/deferred-work.md, its first entry

## Notes

- Decision: 2026-12-24, refined on the settled path. PRD 1.4, architecture 3.5 (AD-5, AD-20) and the change proposal of 2026-12-23 settle the rules, and no screen is added, so no epic PRD, UX or architecture was written (Claude, accepted on the product owner's instruction, 2026-12-24).
- Finding: 2026-12-24, read in the code. The repeat rests on "a version stop comes before anything is written". That holds for the call that caused the stop. Another call of the store's own release may have saved its change and be waiting for its reply when the same stop ends it, and it receives the same reason.
- Finding: 2026-12-24, the stop's reason names the store's release and the caller's. A call from the release that the reason names as the caller was never accepted, so repeating it is safe. Any other call that receives the stop may have been saved. This tells the two apart without storing anything. The check of 2026-12-24 looked for a counterexample and found none; the builder confirms it with a test. Releases are compared whole, so that 0.0.1 is not taken for 0.0.10.
- Decision: 2026-12-24, a change that may have been saved is answered with a refusal code of its own, not looked up by an identifier. An identifier would need a stored result for some 40 changes, and some results hold a session, a link or recovery codes that must never be stored. The case needs two releases calling one store at the same moment, so it is rare (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a stop that gives no reason is treated the same way. Today such a change answers "Something went wrong on the server. Try again.", which invites a second one. So the reply stays true even if Cloudflare does not pass the reason on, which has never been shown (D-11) (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a sign-in that was completed without its reply leaves a session nobody holds. It is listed in My account and ends as an unused session does (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a job that handles its own fault and sets its own next time has not failed in the sense of E01-REQ-14 to 17. The email and tokens jobs do so today, waiting one minute, and keep that: an hour's wait would outlast the 15 minutes an email message is kept (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, the interruptions are made locally in the Workers runtime with two releases calling one store. A run on Cloudflare is not part of the story; it needs the product owner's go-ahead each time (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, wording, for the product owner to change at will: general "The server stopped before it could answer, so this may have been saved. Check before you try again."; sign-in "The server was updating. Sign in again."; invitation "Your account may already exist. Try signing in with the password you chose."; password "Your password may have been set. Try signing in with it."; shown only once "It may have been made, but it cannot be shown. Make a new one." forgotten password "Your request may have been received. If no message arrives in a few minutes, try again."; sign-out "You may still be signed in. Sign out again." A page that already has words for no answer with this meaning keeps them. A line that begins "Not saved:" or says that the server could not be reached does not have this meaning and is not used for this reply (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, four stories in one lane, one pull request. The first is the tracer bullet and the riskiest. The pages are two stories because some 40 changes are sent from about ten client files, too many for one build. The jobs are independent of the rest and come last because nothing waits for them (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, story 1 is not merged without stories 2 and 3. Several pages take any refusal they know to mean "not saved", so until those stories land they would say so of the new reply (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, no closing refactor story: the stories change existing files and add no structure to clean up (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, AD-20 says that a caller tries once more and otherwise answers "updating, try again shortly". The approved criteria add a third answer. Story 1 adds one dated sentence to AD-20 saying so (Claude, accepted on the product owner's instruction, 2026-12-24).
- For story 1: a store stops for a release at most once in 30 seconds, so the test clears the recorded stop time between runs. Existing "a bare reset" tests expect the error to reach the client and change with E01-REQ-02.
- For story 4: the number of failures is kept without raising the data-format version, in a way the build before can still read and write: a raised version would make every existing store refuse until Epic 9 can convert it. The test "keeps a kind scheduled when its handler throws" changes. A store started by its own alarm runs each due job once.
- Checked: 2026-12-24, the set was checked by a separate agent against the sources and the code: 8 corrections and 11 suggestions, all taken up; its three questions are the product owner's to rule on with the slice. The revision was not checked again.
- Decision: 2026-12-24, the product owner approved the four stories, the wording above, the reply to a forgotten password, the sessions left by an interrupted sign-in, the sentence for AD-20 and local testing only, and asked for the build.
- Closure check: 2026-12-24, by the orchestrator as Sofia, against the result files and tests, not by a separate agent. All four stories are done, `tickets.py trace` is clean, and each of the 23 requirements, the three invariants and the lines of "Done when" has test evidence on local servers. What was not verified is in the retrospective. The story is merged only once CI has passed on its pull request (Claude, under the product owner's instruction of 2026-12-24 to carry each story through to its merge).
- Decision: 2026-12-24, pull request 46, review round 1. CodeRabbit's four findings were right and are fixed: a late reply to fresh codes or a turn-off no longer clears a newer line that two-step verification may be on (the time the request was sent is used), the notice in My account takes the shared `ui-notice`, and two tests wait for a row that only the later read brings. A fresh agent reviewed the fixes and asked for a test of the late reply and for the notice to take the shared look in full; both are done. Codacy's two are read as false: `REFUSALS[code]` (`call.ts`) takes a code of a fixed list from our own code, and the `RegExp` in `versionGuard.ts` is built from a constant in the same file (Claude, accepted on the product owner's instruction, 2026-12-24).
