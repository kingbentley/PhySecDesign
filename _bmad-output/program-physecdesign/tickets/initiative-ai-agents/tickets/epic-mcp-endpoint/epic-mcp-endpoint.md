---
tracker_id: "SCRUM-31"
type: epic
title: "Story 11.2: MCP endpoint"
parent: "initiative-ai-agents"
covers: ["R6", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.2: MCP endpoint

## Description

As a designer, I want to connect an AI agent to Site Survey Design through MCP, so that it can work in my projects using tools it discovers by itself.

## Outcome

It can work in my projects using tools it discovers by itself.

## Source criteria

As a designer, I want to connect an AI agent to Site Survey Design through MCP, so that it can work in my projects using tools it discovers by itself.

Covers: FR-75, FR-76 (MCP endpoint), AD-22.

**Core behaviour**
- The server serves an MCP endpoint at `/mcp` using MCP's Streamable HTTP transport, accepting POST and replying with `application/json`, and issues no session identifier. (CG-26 · value)
- The endpoint supports the MCP protocol revisions listed in the installation instructions, read from the protocol-version header. (CG-26 · value)
- The endpoint accepts the same bearer tokens as the API, checked by the same gate.
- Each tool call runs the corresponding route handlers inside the server, through the gate, with the caller's token; it makes no network request to the server's own address.
- Its tools are generated from the route declarations, with names of at most 64 letters, digits, underscores and hyphens. (CG-17 · value)
- Routes are grouped into one tool only within one route class and only by a grouping each route declares, so a tool's name and actions do not depend on how many routes exist.
- The tool list holds no person-only or administrator-only route, and follows the token's kind and the owner's roles: draft tools are listed when the token is read-and-draft and its owner is an Editor on at least one project in the token's scope, and each call is still decided per project.
- A tool that changes anything is one operation: it is applied whole or not at all, and carries an operation identifier, so a repeated call returns the stored result.
- A tool call's whole cost against the rate limits, counted as one unit per route handler it runs, is charged before it starts; if it does not fit, the call is refused with HTTP 429 and `Retry-After`, and a started operation is never stopped by a limit.
- An MCP client connected with a read-and-draft token lists the tools, reads a project and places a camera, and the camera is recorded as via agent.
- An agent searches issues by an external ticket number and adds an external ticket to a service visit, recorded as via agent.
- Entered-text values reach the agent marked, in the tool result's structured content and, as JSON with their source, in its text.
- A person can undo the change made by one tool call as one action from the project's history, however many items it touched; a token cannot undo. (CG-29 · decision)
- An undo is refused, listing the items concerned, when any of them was changed after the tool call, and an undo never brings back a cleared verified state. (CG-29 · decision)
- A change made with a token to any field of a verified device clears its verified state, and the device history shows the change via agent. (CG-12 · decision)
- With a read-only token, an agent lists a project's existing Design and Closeout packages and downloads one.
- An agent may request a review of a revision; the review's assignee must be a person. (CG-31 · decision)
- A deletion made with a token can be reversed by a person from the project's history, and permanently removing files or a project is refused to a token with "needs a person". (CG-30 · decision)

**Refusals and edge cases**
- A CORS preflight (`OPTIONS`) to `/mcp` is answered without a token and runs nothing; it allows any origin to send POST with the `Authorization`, `Content-Type` and protocol-version headers, without credentials. (CG-35 · reading)
- Other refusals are checked in this order, and the first that applies is given: GET or DELETE receives HTTP 405; with agent access off, HTTP 403 "agent access is off"; without a token, HTTP 401 with a `WWW-Authenticate: Bearer` header, carrying `resource_metadata` with the address of the protected-resource metadata wherever that metadata is served, and "token required", from any origin; an unsupported protocol revision, HTTP 400. (CG-35 · reading)
- `/mcp` never accepts a session cookie, so a request without a token runs nothing whatever its origin.
- The 401 without a token carries `Access-Control-Allow-Origin` for any origin, without credentials, and `Access-Control-Expose-Headers: WWW-Authenticate`, so a browser-based client can read the challenge.
- A request with a valid token is answered to any origin without credentials, including a browser-based MCP client; a request to `/api/v1/` with a session cookie is answered to the app's own origin only.
- A call to a tool that is not in the caller's list, including a person-only action, receives the protocol's unknown-tool error.
- A token's request to download a project's portable backup is refused with "needs a person". (CG-11 · decision)
- A tool call refused by the API returns a tool result marked as an error, with the API's reason code and wording.
- A refused change returns the item's current version and value with the reason code "changed since", and overwrites nothing.
- During an update a tool call returns a tool result marked as an error, with the reason code `updating` and the time to retry.

**Limits and values**
- The full tool list for an Editor's read-and-draft token holds at most 60 tools; above that, related routes are grouped into one tool with an action field. (CG-17 · value)

**Evidence to record**
- The endpoint is used from Claude Code and from a second, browser-based MCP client on a deployed Cloudflare test installation and under the self-hosted configuration, and the tool list, its length and one draft change are recorded.
- A contract-test case whose entered text contains the marker syntax shows the text still reaching the agent inside its marked value.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R6, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.2: MCP endpoint"
