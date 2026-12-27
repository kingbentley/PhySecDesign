---
tracker_id: "SCRUM-17"
type: epic
title: "Story 11.1: API description"
parent: "initiative-ai-agents"
covers: ["R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.1: API description

## Description

As a developer connecting an agent, I want a machine-readable description of the API, so that my agent can call it correctly without reading the code.

## Outcome

My agent can call it correctly without reading the code.

## Source criteria

As a developer connecting an agent, I want a machine-readable description of the API, so that my agent can call it correctly without reading the code.

Covers: FR-76 (documented, versioned API), AD-22.

**Core behaviour**
- While agent access is on, the server serves an API description at `/api/v1/openapi.json`, generated from the route declarations in the shared module, without the server's version. (CG-23 · reading)
- The description lists every route an access token may call, with its input, its reply, its class and its reason codes, and lists no person-only or administrator-only route.
- The description marks every value that can carry the entered-text wrapper of story 1.1.
- The description states the bearer-token scheme, the HTTP 429 and 503 replies with `Retry-After`, and the reason code `updating`.
- A contract test in continuous integration calls each described route on the built bundle and fails when a route's behaviour differs from its description.
- The description is checked against the previous release's by the same rule as the route declarations, so a field removed or renamed, a type narrowed or a required input added under `/api/v1/` fails the build. (CG-08 · reading)
- A test that renames one field in a declaration shows the build failing.
- A reference page generated from the description is published with the installation instructions.

**Refusals and edge cases**
- A route added without a declaration fails the build.
- With agent access off, the description is not served, and the request receives HTTP 403 with "agent access is off". (CG-23 · reading)
- During an update, an API call receives HTTP 503 with `Retry-After` and the reason code `updating`, as the description states, and not a refusal.

**Limits and values**
- Requests for the description are limited to 60 a minute from one network address. (CG-15 · value)

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.1: API description"
