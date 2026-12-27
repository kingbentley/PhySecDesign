---
tracker_id: "SCRUM-89"
type: epic
title: "Story 11.7: OAuth sign-in for MCP connectors"
parent: "initiative-ai-agents"
covers: ["R4", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.7: OAuth sign-in for MCP connectors

## Description

As a designer using an AI service whose connectors require OAuth, I want to connect it by signing in to Site Survey Design, so that I need not copy a token by hand.

## Outcome

I need not copy a token by hand.

## Source criteria

As a designer using an AI service whose connectors require OAuth, I want to connect it by signing in to Site Survey Design, so that I need not copy a token by hand.

Covers: FR-73, FR-76, AD-22.

**Core behaviour**
- The installation acts as its own OAuth authorisation server for the MCP endpoint and needs no outside identity service.
- A request to `/mcp` without a token receives the `WWW-Authenticate` header with the address of the protected-resource metadata, and the installation serves that metadata and its authorisation-server metadata.
- Connectors register by dynamic client registration (RFC 7591); the installation fetches no client metadata from outside.
- Registration is limited to 20 a hour from one network address, and a registration unused for 30 days is removed. (CG-36 · value)
- Every authorisation uses PKCE with S256, an exactly matching redirect address, a state value and the endpoint as its resource.
- A connector that starts OAuth sends the person to Site Survey Design's sign-in, including the second step, then to a consent page.
- The consent page shows the redirect address's host prominently, the connector's name marked as given by the connector itself, the token kind, the projects and an expiry, 90 days unless changed and within the installation's maximum.
- On consent the installation issues a token of the chosen kind, bound to that connector, listed under the person's Access tokens with the connector named, and counted among the person's active tokens.
- A refresh replaces the token's value without adding a list entry and never extends access beyond the token's expiry; revoking the token, deactivating the account or recovering the installation ends its refresh grant.

**Refusals and edge cases**
- With agent access off, sign-in for a connector is refused.
- Agent access, the account and its membership are checked again when consent is given, and a change since sign-in refuses it.
- Denying consent returns the OAuth "access denied" reply and issues nothing.
- A person who must set up two-step verification is sent to set it up first.
- A person with no project is told so on the consent page, and no token is issued.
- A person already holding the maximum number of active tokens is told so on the consent page, and no token is issued.
- A redirect address that does not match exactly, or an authorisation without PKCE, is refused.
- Revoking the token from Access tokens ends the connector's access on its next call.

**Limits and values**
- Requests to the OAuth routes are limited to 60 a minute from one network address. (CG-15 · value)

Notes: Optional (sprint change proposal choice D4). Tokens created by hand remain the main way in, and a cloud connector still cannot reach an installation inside a private network.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R4, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.7: OAuth sign-in for MCP connectors"
