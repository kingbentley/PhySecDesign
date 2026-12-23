---
tracker_id: "SCRUM-193"
type: epic
title: "Story 2.21: Run Site Survey Design on your own server over HTTPS"
parent: "initiative-shared-project"
covers: ["R25", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.21: Run Site Survey Design on your own server over HTTPS

## Description

As an organisation's administrator, I want to start Site Survey Design on a Linux server with Docker and reach it over HTTPS, so that our data stays on our own machine.

## Outcome

Our data stays on our own machine.

## Source criteria

As an organisation's administrator, I want to start Site Survey Design on a Linux server with Docker and reach it over HTTPS, so that our data stays on our own machine.

Covers: FR-66 (self-hosted), NFR-7, AD-1, AD-16, AD-17.

**Core behaviour**
- One Docker image holds Cloudflare's open-source runtime at a pinned version, the same Worker bundle that is deployed to Cloudflare, and its configuration.
- The image is built for x64 and arm64 on a glibc base, and it starts on both.
- A Compose file starts the application and a bundled web server that provides HTTPS.
- With only a host name set, a browser reaches the sign-in page over HTTPS.
- The bundled web server obtains and renews a certificate for the configured host name automatically, and that is shown to work. (CB-26 · decision)
- The bundled web server uses certificate files the operator supplies instead, and that is shown to work.
- First-run set-up (story 1.2) works with the set-up code printed in the server output.
- Two installations started from the same image with separate volumes share no users or projects: an account on one cannot sign in to the other, and a project on one is not listed on the other.
**Refusals and edge cases**
- A plain HTTP request to the bundled web server is redirected to HTTPS.
- By default the application's own port is not published on the host; only the web server's ports are.
- A start while no administrator exists prints a new set-up code, and the earlier code stops working.
- Once an administrator exists, no start generates or prints a set-up code.

Notes: Left to later stories: an operator's own proxy (story 2.22); the deployment key and administrator recovery (story 2.23); the smoke suite (story 2.24); files on disk (story 2.25); durability (story 2.26); the published installation instructions (story 9.1); the updater container (story 9.7). The Compose file, the bundled web server, certificate handling, the HTTP-to-HTTPS redirect and the unpublished application port are deployment packaging outside the application build, a host difference that the architecture's AD-16 lists.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.21: Run Site Survey Design on your own server over HTTPS"
