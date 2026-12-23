---
tracker_id: "SCRUM-142"
type: epic
title: "Story 4.11: Reviewer links: replace, revoke, expire and oversee"
parent: "initiative-design-and-issue"
covers: ["R8", "R18", "R19", "R21"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.11: Reviewer links: replace, revoke, expire and oversee

## Description

As a designer or an administrator, I want to replace, revoke and oversee reviewer links, so that an unauthenticated link never stays open longer or wider than intended.

## Outcome

An unauthenticated link never stays open longer or wider than intended.

## Source criteria

As a designer or an administrator, I want to replace, revoke and oversee reviewer links, so that an unauthenticated link never stays open longer or wider than intended.

Covers: FR-24 (revocable, replaceable links), FR-70 (Reviewer links), FR-71, NFR-5. Screens: S-24, S-32.

**Core behaviour**
- Editors can replace and revoke their project's links.
- Replacing a link makes the old one stop working at once.
- Revoking or replacing a link keeps its earlier comments and decisions.
- A link expires 30 days after it was created, and an Editor replaces it to give more time.
- Replacing and revoking a link each add an activity-log entry with the acting account. No entry contains the link's token.
- An administrator sees every active link in the installation with its project, revision, named reviewer, creator and last use, and can revoke any.
- Revoked links move to a history list with their decisions.

**Refusals and edge cases**
- After a link is revoked or replaced, its next request is refused. Text already typed stays on the page and nothing is recorded.
- A request through an expired link is refused and nothing is recorded.
- When the assignment a link serves is reassigned, or the review of its revision is bypassed, the link still shows the revision and accepts no new comment or decision. (CC-21 · decision)
- Reassigning an approval assignment does not revoke an existing reviewer link for the previous reviewer. The link stays read-only until it expires or an Editor revokes or replaces it. (CC-21 · decision)
- The administrator's list of links shows such a link as "Read-only: reviewer reassigned", with the previously named reviewer. (CC-21 · decision)
- A standard user cannot open the installation's list of links.

**Limits and values**
- A revoked or replaced link reads "This link is no longer valid", and an expired one reads "This link has expired". (CC-23 · value)
- After 20 requests with invalid link tokens from one network address within 15 minutes, further link requests from that address are refused for 1 minute, doubling after each further failure up to 15 minutes: the figures story 1.3 uses for failed sign-ins. (CC-22 · value)

Notes: Left to later stories: a link whose revision is superseded (story 4.13); whose scope is closed (story 5.25); whose project is archived (story 6.16); links cancelled by a restored project (story 8.5) or a recovered installation (story 8.7).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R8, R18, R19, R21
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.11: Reviewer links: replace, revoke, expire and oversee"
