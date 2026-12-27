---
tracker_id: "SCRUM-198"
type: epic
title: "Story 2.26: Records survive crashes and power loss"
parent: "initiative-shared-project"
covers: ["R25", "R29", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.26: Records survive crashes and power loss

## Description

As an organisation's administrator, I want every acknowledged save and uploaded file to survive a crash or a power cut on my server, so that Saved means the same as it does on Cloudflare.

## Outcome

Saved means the same as it does on Cloudflare.

## Source criteria

As an organisation's administrator, I want every acknowledged save and uploaded file to survive a crash or a power cut on my server, so that Saved means the same as it does on Cloudflare.

Covers: FR-66 (self-hosted), NFR-2, NFR-7, AD-2, experiment R12.

**Core behaviour**
- Records are kept on a persistent volume named in the Compose file.
- Records are still there after the containers are stopped and started, and after the containers are removed and recreated from the image.
- After space is freed on a full volume, saves and uploads succeed again without a restart.
- An uploaded file is acknowledged only once its contents are on the disk, not only handed to the operating system.
**Refusals and edge cases**
- A second application container started on a records volume that is already in use refuses to start, with an explanation, and the first keeps working. (CB-34 · reading)
- When the records volume is full, a save is not acknowledged: the item shows Unsaved with the reason, and nothing already saved is damaged.
- When the files volume is full, an upload part is refused with the reason, the upload shows Failed with Retry, and no file is referenced.
- While either volume is full, administrators see a storage-full notice in Administration naming the volume. (CB-35 · decision)
**Evidence to record**
- With saves running continuously, the application container is force-killed 50 times; after each restart every acknowledged save is present and no project fails to open. (CB-36 · value)
- Experiment R12 is run on a typical virtual-machine disk with the power cut during saves and uploads, at least 20 times; no acknowledged save is lost, every acknowledged file is whole and no project fails to open, and the result is recorded. (CB-37 · value)
- Experiment R12 is also run with the records volume on a network disk (NFS), and the result is recorded.
- Storage that loses an acknowledged save or fails to lock is listed as unsupported in the experiment record.
- If R12 fails on the typical virtual-machine disk, the story is not done; the fallback the architecture names is to require local disk for records.

Notes: The app review of 2026-12-23 found that the runtime's disk service answers before a file's contents reach the disk. In one trial, mounting the files volume for synchronous writes kept the file whole, at 111 ms for 8 MiB instead of 8 ms. Left to later stories: a full backup disk (story 8.2); the supported kinds of server and storage, stated in the published instructions from this story's results (story 9.1).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R29, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.26: Records survive crashes and power loss"
