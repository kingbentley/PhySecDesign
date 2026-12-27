---
tracker_id: "SCRUM-418"
id: 1
type: story
title: "An interrupted change is made once and answered truthfully"
parent: epic-changes-made-during-an-update
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07]
invariants: [INV-1, INV-2, INV-3]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md]
after: []
refined: true
hitl: false
risk: high
---

# An interrupted change is made once and answered truthfully

## Description

A change that an update or any other stop interrupts is made at most once, and the reply says what is true.

**Two cases told apart.** A request that a store refused because it came from another release never began, and is sent once more. Any other change that lost its reply may have been saved, and is answered so, with a reply of its own.

**Steps before the change.** Counting an attempt or checking a password changes nothing the person asked for, so a stop there is answered "updating".

**Records.** The entries for decision D-11 of story 1.2 are corrected, and AD-20 gains one dated sentence on the third answer.

## Requirements

- **E01-REQ-01 — Not sent again (parent R4):** WHEN a store stops after it may have begun a change and before it answers, the server shall not send that change to the store again, unless making it twice leaves the same result as making it once (ending a session, recording a use or a last activity).
- **E01-REQ-02 — Not known (parent R2):** IF a store stops, or a call to it fails without an answer, after it may have begun a change, THEN the server shall answer that the change may have been saved. This holds for a second sending as for the first, and for a change E01-REQ-01 lets it send twice.
- **E01-REQ-03 — "Updating" is true (parent R2):** The server shall answer a change with "updating, try again shortly" only when nothing of that change was saved.
- **E01-REQ-04 — Refused before it began (parent R4):** WHEN a store refuses a request, or stops, because that same request comes from another release, the server shall send it once more, except one that sends an email message, which is answered as not confirmed after any stop.
- **E01-REQ-05 — A step that cannot make the change (parent R2):** IF a store stops during a step that cannot make the change (counting an attempt, admitting a token, checking a password, or completing an attempt whose password was wrong), THEN the server shall answer "updating, try again shortly" and shall not send that step again, unless the store refused it before it began (E01-REQ-04). An attempt already counted stays counted and is not part of the change.
- **E01-REQ-06 — Reads (parent R4):** WHEN a read is interrupted by a stop, the server shall repeat it once.
- **E01-REQ-07 — Email (parent R4):** IF a store stops while an email message is being sent, THEN the server shall not send that message again.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, as the epic states them.
- Must not change: replies when nothing stops; the operation identifiers of a project's buildings and floors; what a call that sends an email message answers after a stop.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, 02, 03 | Two releases call one installation; each of creating a project, inviting, adding a member, changing a role, resetting a password, signing in and accepting an invitation is interrupted at least 20 times, some before the save and some after | Each change made at most once, exactly once if saved before the stop; each reply is success, "updating" or "may have been saved", and is true | Server test, with the counts recorded |
| E01-REQ-02 | A stop with no reason given, and a call that fails without an answer, after the save | "May have been saved"; one call | Server test for every change the server offers |
| E01-REQ-02, 04 | The first sending is refused for the release, the second is saved and then stopped | "May have been saved"; one change | Server test |
| E01-REQ-04 | A call whose own release causes the stop; releases 0.0.1 and 0.0.10 | Sent once more and made once; the two releases are not confused | Server test |
| E01-REQ-05 | A stop at each counting or checking step, and at the end of an attempt with a wrong password | "Updating"; one attempt counted; the change not made | Server test |
| E01-REQ-06 | A read stopped once, and twice | The answer; then "updating" | Server test |
| E01-REQ-07 | A stop while the test message or an invitation message is sent | One message; answered as not confirmed | Server test |

Verify: Two releases call one installation so that a stop interrupts each of seven changes at least 20 times, before and after the save, with nothing repeated by the test: each is made at most once, exactly once if saved before the stop, and every reply is true.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-changes-made-during-an-update/epic-changes-made-during-an-update.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Every request to the server passes through this path; a fault makes a change twice or reports it falsely.
- Extra check for a high-risk story: a test goes over every operation the server calls and fails for one that is not declared a read, a repeatable change, a change, a step before a change or a sending.
- A store stops for a release at most once in 30 seconds, so the test clears the recorded stop time between runs.
- The existing "a bare reset" tests expect the error to reach the client and change with E01-REQ-02.
