---
tracker_id: "SCRUM-22"
type: epic
title: "Story 9.1: Published installation instructions"
parent: "initiative-updates"
covers: ["R2", "R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 9.1: Published installation instructions

## Description

As an organisation's administrator, I want installation instructions I can follow without help, so that I can bring up Site Survey Design on our own server or our own Cloudflare account.

## Outcome

I can bring up Site Survey Design on our own server or our own Cloudflare account.

## Source criteria

As an organisation's administrator, I want installation instructions I can follow without help, so that I can bring up Site Survey Design on our own server or our own Cloudflare account.

Covers: FR-66 (instructions), SM-6.

**Core behaviour**
- Instructions for installing are published in the repository for a self-hosted server and for a Cloudflare account.
- They state which servers are supported: a Linux machine with Docker, x64 or arm64, virtual or physical.
- They state which kinds of disk are supported and unsupported, from the R12 results of story 2.26.
- They state what is not supported (no Docker, Windows Server, Kubernetes) and that Cloudflare needs the Workers Paid plan.
- The self-hosted instructions cover: getting the image and Compose file, HTTPS by the bundled web server or by the operator's own proxy with the trusted-proxy setting, the live and backup folder settings and why the backup folder should be on another disk or machine, the deployment key file and keeping a copy off the server, where the one-time set-up code appears, and, for SMTP, the deployment setting of story 1.18 for a mail server on a private network or with a private certificate authority, and where the server log shows why a secure connection failed.
- The Cloudflare instructions cover: deploying from the organisation's own copy of the repository, the two storage buckets the deployment creates, the deployment key of story 1.5 and keeping it outside the Cloudflare account, and where the one-time set-up code appears.
- Both sets name the command that issues a one-time recovery code for a locked-out sole administrator (story 1.13 on Cloudflare, story 2.23 self-hosted), and the recovery procedure of story 8.7.

**Evidence to record**
- A person who has not seen the project follows the self-hosted instructions on a fresh server, using nothing else, and reaches a working sign-in page over HTTPS, completes the set-up step, and sees a plain HTTP request redirected or refused.
- The same person follows the Cloudflare instructions on a fresh Cloudflare account to the same result.
- Each place where that person got stuck or needed something not written is recorded, the instructions are corrected, and the corrected step is followed again successfully.
- Two installations made from the instructions share no users, projects or files: an account of one cannot sign in to the other, and a file address from one is refused by the other.

Notes: Left to later stories: naming the published image in place of one built from the repository (story 9.2); instructions for updating a self-hosted server (story 9.9) and a Cloudflare installation (story 9.14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R2, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.1: Published installation instructions"
