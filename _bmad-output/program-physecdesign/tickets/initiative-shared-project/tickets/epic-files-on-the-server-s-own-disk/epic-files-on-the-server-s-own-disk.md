---
tracker_id: "SCRUM-197"
type: epic
title: "Story 2.25: Files on the server's own disk"
parent: "initiative-shared-project"
covers: ["R25", "R29", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.25: Files on the server's own disk

## Description

As an organisation's administrator, I want plans and photos kept on my server's own disk and checked for damage, so that a self-hosted installation stores files as reliably as Cloudflare does.

## Outcome

A self-hosted installation stores files as reliably as Cloudflare does.

## Source criteria

As an organisation's administrator, I want plans and photos kept on my server's own disk and checked for damage, so that a self-hosted installation stores files as reliably as Cloudflare does.

Covers: FR-66 (self-hosted), NFR-2, NFR-7, AD-3, AD-4, AD-16.

**Core behaviour**
- On a self-hosted installation, a plan and a photo uploaded through the interface are stored in the live files folder through the runtime's disk service, and are shown again after a restart.
- Each stored file's SHA-256 hash and size are kept in the project's records.
- Upload is in equal 8 MiB parts and resumes from the last accepted part, with the same requests and replies as on Cloudflare.
- When an upload completes, the server computes the file's hash and size and compares them with the declared values.
- A download is streamed, and a range request returns exactly the bytes asked for.
- A file is stored under its content hash and is never overwritten, and the same content uploaded twice is stored once.
- The live files folder and the backup location are two separate settings in the Compose file, and the backup location has no default value.
**Refusals and edge cases**
- A hash or size mismatch shows Failed with Retry, and the file is not referenced.
- A stored file whose size or hash no longer matches its record is reported as damaged when it is requested, and is not served as if it were good. (CB-32 · reading)
- Every download passes the access gate: a user who is not a member is refused a file even with its exact address.
- The server refuses to start if the backup location is left unset, naming the missing setting. (CB-33 · reading)
- The server refuses to start if both settings point to the same folder, with an explanation.
- Two installations with separate volumes share no files: a file address from one is refused on the other.
**Limits and values**
- An unfinished upload is discarded after 7 days, as on Cloudflare. (CB-06 · value)
**Evidence to record**
- One set of file-store tests passes against both the Cloudflare file store and the disk file store.
- The self-hosted smoke suite gains the file cases (upload a plan and a photo, restart, read back whole and by range) and passes against the image.

Notes: Left to later stories: behaviour when a disk is full (story 2.26); the first write to the backup location (story 8.2); the warning when it is on the same disk as the live data (story 8.3).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R29, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.25: Files on the server's own disk"
