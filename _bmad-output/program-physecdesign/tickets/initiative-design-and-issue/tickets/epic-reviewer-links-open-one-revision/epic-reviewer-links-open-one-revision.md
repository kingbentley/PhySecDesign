---
tracker_id: "SCRUM-132"
type: epic
title: "Story 4.10: Reviewer links: open one revision, comment and decide"
parent: "initiative-design-and-issue"
covers: ["R8", "R17", "R19", "R21"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.10: Reviewer links: open one revision, comment and decide

## Description

As a client reviewer, I want to open one revision from a link, comment on the plan and give my decision without an account, so that I can review a design without being given the project.

## Outcome

I can review a design without being given the project.

## Source criteria

As a client reviewer, I want to open one revision from a link, comment on the plan and give my decision without an account, so that I can review a design without being given the project.

Covers: FR-24 (reviewer links), FR-69 (unverified name in the interface), FR-71 (link events), NFR-5. Screens: S-24.

**Core behaviour**
- An Editor creates a reviewer link for one saved revision and for the named person assigned as design reviewer. (CC-18 · reading)
- "Members and reviewer links" lists the project's links with their revision and named reviewer, and an Editor can copy a link from it.
- A link opens only its revision, read-only, with its floors and comment pins.
- The reviewer enters a name before anything else, and the page says the name is not verified.
- The reviewer can pin comments on the plan and submit a decision, Approve or Request changes.
- Each decision shows the entered name, the time and the revision.
- A later decision through the same link is added as a new entry. Earlier entries stay listed and the latest is shown as the reviewer's current decision.
- A decision through a link sets the revision's review state as an account's decision does in story 4.9.
- A decision made through a link is labelled with the name marked "not verified", in the review list and in the Records timeline. A decision made by an account shows the account name without that mark.
- A decision through a link adds an activity-log entry with the entered name marked not verified.
- Creating a link adds an activity-log entry with the acting account. No entry contains the link's token.

**Refusals and edge cases**
- The server refuses a request from the link for the working project, another revision, another project or a file that the revision does not contain.
- Creating a link when the design reviewer is an account, or when none is assigned, is refused with the reason.
- A decision retried, or submitted from two browsers with the same operation identifier, is recorded once.
- A submission with no name, or over a limit below, is refused with the reason.

**Limits and values**
- The name is required and is at most 80 characters. (CC-19 · value)
- A comment is at most 2,000 characters, and a link accepts at most 200 comments. (CC-20 · value)

**Access and restore**
- A revision restore leaves links and what was recorded through them unchanged.

Notes: Left to later stories: replacing, revoking, expiry and the administrator's list (story 4.11); the unverified-name label in packages (story 4.15); links to a closeout record (story 5.26). This replaces the prototype's development-only review service.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R8, R17, R19, R21
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.10: Reviewer links: open one revision, comment and decide"
