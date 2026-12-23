---
tracker_id: "SCRUM-79"
type: epic
title: "Story 11.6: Experiment R18 and setting up an agent on either host"
parent: "initiative-ai-agents"
covers: ["R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.6: Experiment R18 and setting up an agent on either host

## Description

As an organisation's administrator, I want instructions for connecting an agent on my host, so that our agents can reach Site Survey Design on Cloudflare or inside our own network.

## Outcome

Our agents can reach Site Survey Design on Cloudflare or inside our own network.

## Source criteria

As an organisation's administrator, I want instructions for connecting an agent on my host, so that our agents can reach Site Survey Design on Cloudflare or inside our own network.

Covers: FR-76 (both hosts, private network), AD-16, AD-22, experiment R18.

**Core behaviour**
- The published instructions explain, for each host, turning agent access on, creating a token and connecting an MCP client and an HTTP client.
- The instructions keep the token out of shared files: client settings read it from an environment variable, with a warning never to commit it.
- For a private network, the instructions explain that agents must run inside the network and how to make Claude Code and other Node clients, curl and Python trust a private certificate authority.
- Experiment R18 follows the instructions as written, carried out by someone other than their author: it connects Claude Code with a token to the MCP endpoint of a deployed Cloudflare test installation, and to a self-hosted installation reachable only on a private network with a certificate from a private authority.
- On each, R18 lists the tools, makes a draft change, and runs the API contract test against the installation.
- On each, R18 asks for an approval through the API with the same token and receives "needs a person".

**Refusals and edge cases**
- The instructions state that cloud-hosted AI services cannot reach an installation inside a private network.
- On the self-hosted installation, a tool call succeeds although the installation's own address does not resolve from inside its container.

**Evidence to record**
- R18's result on each host, with the contract test's result, is recorded in the experiments record.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.6: Experiment R18 and setting up an agent on either host"
