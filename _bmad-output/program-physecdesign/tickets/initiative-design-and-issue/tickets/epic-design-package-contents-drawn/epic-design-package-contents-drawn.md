---
tracker_id: "SCRUM-171"
type: epic
title: "Story 4.15: Design package: contents drawn from a saved revision"
parent: "initiative-design-and-issue"
covers: ["R11", "R12", "R17"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.15: Design package: contents drawn from a saved revision

## Description

As a designer, I want a Design package generated from a saved revision with everything an installer needs in it, so that what I hand over matches one fixed design.

## Outcome

What I hand over matches one fixed design.

## Source criteria

As a designer, I want a Design package generated from a saved revision with everything an installer needs in it, so that what I hand over matches one fixed design.

Covers: FR-33 (Design preset contents), FR-34 (fixed source and cutoff), FR-69 (unverified name in packages). Screens: S-37.

**Core behaviour**
- A package is generated from a saved revision, never from the working project.
- The cover and the manifest identify the property, the scope, the revision, the edition, the issue and export dates, the units, the floors included, the decision cutoff and Draft or Issued status.
- A package of a revision that is not issued reads Draft.
- The package contains proposed floor plans with labelled devices and routes, Existing equipment shown as context, and a legend.
- The package contains the equipment and cable schedules, the quantities and the capacity summary.
- The package contains survey notes, measurements and photos.
- The package contains the review requests, decisions and bypasses recorded on the revision.
- Every device identifier on a plan sheet matches its row in the equipment schedule.
- Devices, cable routes, zones and notes use different label prefixes, so no two things on a sheet share a label.
- The camera schedule gives each camera's bearing, tilt, lens or field of view, and mounting height.
- Design content is taken from the revision's snapshot. Review entries are separate records added over time, and the package prints those recorded up to its cutoff.
- The cutoff is the time generation started. (CC-30 · value)
- Survey notes, measurements and photos are printed as recorded up to the time the revision was saved. (CC-31 · reading)
- A decision made through a reviewer link is printed with its name marked not verified. A decision made by an account is printed with the account name, without that mark.
- At this story the generated PDF is saved by the browser, no edition is kept on the server, and the cover reads "Not retained".

**Refusals and edge cases**
- Generate is disabled, with the reason, when the selection produces no pages.
- A required file that cannot be read fails the generation with the file named; no blank page takes its place.

Notes: Left to later stories: page layout and options (story 4.16); volumes and upload (story 4.17); kept editions (story 4.18); scoped checklist expectations linked by device identifier (story 5.8); open issues (story 5.18); the Closeout preset (story 5.27); planned actions and retained context (story 6.9); the extended-model sheets (story 7.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R11, R12, R17
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.15: Design package: contents drawn from a saved revision"
