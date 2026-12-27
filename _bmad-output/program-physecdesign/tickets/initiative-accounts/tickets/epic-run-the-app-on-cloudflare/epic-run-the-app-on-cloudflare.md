---
tracker_id: "SCRUM-5"
type: epic
title: "Story 1.1: Run the app on Cloudflare with a portable server core"
parent: "initiative-accounts"
covers: []
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
status: done
---

# Story 1.1: Run the app on Cloudflare with a portable server core

## Description

As an organisation's administrator, I want Site Survey Design served by one server build that runs on Cloudflare and also starts under the self-hosted runtime, so that my organisation can use either host.

Covers: AD-1, AD-16, AD-17, AD-20 (data-format version, conversion runner, one version at a time), AD-22 (route declarations, reason codes), architecture section 10, experiments R7 and R8.

## Outcome

My organisation can use either host.

## Requirements

- R1 (Core behaviour): When the local development command runs, the existing app loads from the locally run Worker through Cloudflare's Vite plugin.
- R2 (Core behaviour): The existing unit tests pass against that locally served app with no test changed or removed. (The prototype had no browser tests.)
- R3 (Core behaviour): The Worker has exactly two Durable Object classes, a project room and the installation object, each with SQLite storage.
- R4 (Core behaviour): The file-store and update interfaces are defined in the server.
- R5 (Core behaviour): The project room and the installation object each record a data-format version when first created, and a test reads it back after a restart.
- R6 (Core behaviour): A conversion runner, when called, applies the listed conversions in order from the recorded data-format version to the build's version. It is never started by an object starting.
- R7 (Core behaviour): The runner's list is empty, and a test with one sample conversion called directly shows the conversion applied once and the recorded version raised.
- R8 (Core behaviour): Every build carries a release version. The entry code attaches it to every call to an object, and an object attaches its own to every call it makes to another object.
- R9 (Core behaviour): An object that receives a call carrying a different version refuses the call and stops itself, so that it starts again on the code now deployed; the caller tries once more and otherwise answers "updating, try again shortly".
- R10 (Core behaviour): A test calls a busy object with a version other than its own and finds the call refused, nothing written by it kept, and the object started again with a new start identifier.
- R11 (Core behaviour): On a Cloudflare account on the Workers Paid plan, the deploy command makes the app reachable over HTTPS at a `workers.dev` address.
- R12 (Core behaviour): The static "Sites" package and its test still work (K7).
- R13 (Core behaviour): Every server route other than the application's own pages and files is under `/api/v1/`, and declares, in the shared module, a schema for its input and its reply; the only other addresses allowed are an MCP endpoint at `/mcp` and standard discovery addresses under `/.well-known/`, which declare their schemas in the same way.
- R14 (Core behaviour): A request whose input does not match its route's schema is refused with the field named.
- R15 (Core behaviour): Every refusal carries a reason code as well as its wording.
- R16 (Core behaviour): The shared route declarations offer an entered-text value type, which wraps each value with its source (member, agent, reviewer link, import, file name or PDF text) and a reference to where it came from; at this point no route uses it.
- R17 (Refusals and edge cases): An object whose recorded data-format version is newer than the build's refuses requests with an explanation.
- R18 (Refusals and edge cases): An object whose recorded data-format version is older than the build's refuses requests and says that an update was not completed.
- R19 (Refusals and edge cases): An object stops itself at most once in 30 seconds; a call from a different version within that time after a stop is refused without stopping again. (CA-41 · value)
- R20 (Refusals and edge cases): The time of a stop is written to the object's own storage before it stops, so that the limit holds across the restart.
- R21 (Refusals and edge cases): A call marked as version-independent is answered whatever the caller's version; at this point no call is so marked.
- R22 (Refusals and edge cases): An object that uses its alarm for more than one kind of work keeps a schedule of due times and always sets its one alarm to the earliest; setting one never removes another.
- R23 (Refusals and edge cases): Each stop and each such refusal is written to the runtime log with both versions.
- R24 (Limits and values): The configuration for each host declares no D1, Workflows, Queues, scheduled-trigger or KV binding.
- R25 (Limits and values): Dependency versions are pinned, and a clean install from the lock file succeeds in continuous integration.
- R26 (Evidence to record): One server test runs inside Cloudflare's runtime using `@cloudflare/vitest-plugin`.
- R27 (Evidence to record): A self-hosted configuration starts the same built bundle under Cloudflare's open-source runtime, and a smoke test in continuous integration shows a value saved, the process restarted, and the value read back.
- R28 (Evidence to record): The HTTPS address is checked on a deployed Cloudflare test installation.

## Constraints

The parent's constraints: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- Every requirement above is met. The story was built and merged in version 6.

## Boundaries

- The version rule is in this story, not with the Update control, because the first update depends on the first release already obeying it (AD-20, K20). Left to later stories: the update record and its refusals (story 9.3); conversions and the return (story 9.4); moving between released versions (story 9.7 self-hosted, story 9.12 on Cloudflare). Experiments R7 and R8 were run early; see the experiments record. R7 met an install problem, which the pinned versions avoid or the repository documents.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.1: Run the app on Cloudflare with a portable server core"
