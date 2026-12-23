---
tracker_id: "SCRUM-194"
type: epic
title: "Story 2.22: Run behind your own HTTPS proxy"
parent: "initiative-shared-project"
covers: ["R25", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.22: Run behind your own HTTPS proxy

## Description

As an organisation's administrator, I want to put Site Survey Design behind the HTTPS proxy we already run, so that it fits our network without weakening sign-in.

## Outcome

It fits our network without weakening sign-in.

## Source criteria

As an organisation's administrator, I want to put Site Survey Design behind the HTTPS proxy we already run, so that it fits our network without weakening sign-in.

Covers: FR-66 (self-hosted), NFR-5, AD-17.

**Core behaviour**
- An operator who uses their own HTTPS proxy turns the bundled web server off and lists the proxy's address in a trusted-proxy setting.
- Sign-in works both through the bundled web server and through an operator's proxy on the trusted list.
- Session cookies are always marked Secure.
**Refusals and edge cases**
- Forwarded-protocol and forwarded-address headers are believed only from an address on the trusted list.
- A request that reaches the application without HTTPS, directly or through a trusted proxy that reports plain HTTP, is refused and serves no page and no data. (CB-27 · reading)
**Limits and values**
- By default the trusted list holds the bundled web server only. (CB-28 · value)

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.22: Run behind your own HTTPS proxy"
