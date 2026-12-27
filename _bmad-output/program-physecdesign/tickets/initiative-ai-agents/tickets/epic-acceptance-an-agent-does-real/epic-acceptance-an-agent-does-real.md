---
tracker_id: "SCRUM-103"
type: epic
title: "Story 11.8: Acceptance: an agent does real work on both hosts"
parent: "initiative-ai-agents"
covers: ["R4", "R5", "R6", "R7", "R8", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.8: Acceptance: an agent does real work on both hosts

## Description

As the product owner, I want to see an agent do a real piece of design work on both hosts, so that I know agents can use Site Survey Design as intended.

## Outcome

I know agents can use Site Survey Design as intended.

## Source criteria

As Kevin, I want to see an agent do a real piece of design work on both hosts, so that I know agents can use Site Survey Design as intended.

Covers: SM-7, FR-73, FR-74, FR-75, FR-76, FR-77.

**Core behaviour**
- On a deployed Cloudflare test installation, an MCP client acting for an Editor imports an inventory from an Excel file, places a camera, reads its coverage, saves a named draft revision and requests its review with another person as the assignee, each recorded as via agent.
- The agent's attempt to approve the revision, made through the API with the same token, is refused with "needs a person"; the assignee then approves it.
- An exported equipment schedule shows the camera's change as made by the Editor via agent.
- The same run passes on a self-hosted installation reachable only on a private network.

**Evidence to record**
- Each run's tool calls, results and refusals, and the activity log filtered to agent actions, are kept with the acceptance record.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R4, R5, R6, R7, R8, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.8: Acceptance: an agent does real work on both hosts"
