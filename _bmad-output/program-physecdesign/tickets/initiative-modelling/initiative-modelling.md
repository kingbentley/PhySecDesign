---
tracker_id: "SCRUM-21"
type: initiative
title: "Epic 7: Extended modelling"
parent: "program-physecdesign"
covers: ["R9", "R19", "R28", "R29", "R33", "R42", "R48", "R49", "R50", "R51", "R52", "R53", "R55", "R60", "R63", "R68"]
after: ["initiative-accounts", "initiative-shared-project", "initiative-workspace", "initiative-design-and-issue", "initiative-field-work", "initiative-existing-sites"]
---

# Epic 7: Extended modelling

## Description

**Depends on.** Epics 1 to 6 complete. Nothing later.

**Why here.** These models extend records whose lifecycle, planned actions, removal and restoration are settled in Epic 6, so each extension can state its own rule for them once.

## Outcome

The design can describe multi-view and pan/tilt/zoom cameras, doors with their components, site annotations, closets and ports, and cable that runs between floors.

## Requirements

- R1 (parent R9): FR-9, Cable pathways and connections. Draw editable routes between identifiable physical terminations, using ordered per-floor segments and named riser/continuation references for inter-floor runs. Select cable type and retain one stable run ID across all segments. Use each floor’s own scale and the explicit transition/drop and allowance model in FR-52. Keep physical route/termination references distinct from logical assignments in FR-51; a planned assignment does not create a cable, physical length or installed connection.
- R2 (parent R19): FR-19, Capacity planning. Estimate recording storage from the streams actually recorded, their bitrates, recording percentage/schedule assumptions and retention. Estimate simultaneous stream bandwidth from the streams actually transmitted, independent of the percentage of time recorded. Do not duplicate demand for display-only dewarped views; separate transported/recorded streams do contribute demand. Estimate property-wide switch-port and PoE requirements for the explicitly selected current/proposed basis using endpoint demand, connections, uplinks, switch budgets, and per-port limits. Count actual physical interfaces/power requirements independently of optical-head count; a multi-head camera is one asset with its documented hardware demands. Include applicable retained equipment regardless of purchase cost. Use explicit supported network/port assignments, including logical links across floors and copper/fiber uplinks, instead of treating same-floor Cat6 proximity as the only association. Show unassigned demand, ambiguous assignments, and unknown specifications; missing information must not silently become zero demand. Per-port and total PoE checks use compatible entered power bases and known budgets under FR-51.
- R3 (parent R28): FR-28, Change effects and follow-up. Recalculate affected coverage, routes, estimates and capacity. Distinguish proposed work, actual recorded installation/configuration/condition changes, and record-only corrections. A proposed design edit updates intended work and analysis without claiming the installation changed. A correction retains its reason/source and prompts relevant documentation/evidence review; actual changes flag the affected checks.
- R4 (parent R29): FR-29, Editable checklists. Provide a short common checklist plus device-type starters and a generic fallback, grouped into Installation, Configuration and Testing. Common checks cover identity/location, mounting, cable labels/connections, intended settings/system associations, and observed function. Default applicable core checks to required for new/changed in-scope equipment; enable extra checks where relevant. Projects can adjust scope, applicability, required/optional status and evidence requirements.
- R5 (parent R33): FR-33, Design and closeout PDF packages. Provide two presets over the saved project record: (the list follows in the PRD)
- R6 (parent R42): FR-42, Concurrent edits and conflict resolution. Allow independent items to save concurrently. Check the saved version of each edited building, floor/drawing basis, device, closet, port/assignment, cable run/segment, shared riser, zone, annotation, checklist definition, work-scope/current-issued designation or setting before accepting a change. If that item changed since it was loaded, retain the pending edit and show the latest saved values alongside it. Let the user accept the saved version or review/reapply selected intended changes to the latest version; check again when saving. Incoming updates must not overwrite an unfinished local form or drag. Do not silently merge or overwrite same-item conflicts.
- R7 (parent R48): FR-48, Physical cameras, views and streams. Keep one physical asset with stable child view IDs and associated configured streams. A pan/tilt/zoom camera is a single-view camera under FR-63, not a multi-view arrangement. Preserve device cost, mounting/history and actual hardware demand independently of view/stream count. Supported heads retain individual resolution/mode, lens limits/setting, bearing, tilt and condition; a shared mounting point for a compact body is a disclosed approximation. Model templates can preset these views without multiplying purchased bodies.
- R8 (parent R49): FR-49, Door/gate and component records. Give a door or gate its own physical opening identity, location and available model/details. Link selected readers, contacts, locks/strikes, request-to-exit devices, intercoms, controllers, power supplies or custom equipment, with side/direction labels where useful. Linked components remain individual physical records with their own IDs, locations, costs, planned actions, installation/configuration/test state, notes/photos and history. A shared controller or power supply can serve several openings without being cloned or charged for each link.
- R9 (parent R50): FR-50, Site annotations. Provide named fence/perimeter lines or polylines, entrance markers and direction arrows, and short text/callouts with optional leader lines. Reuse existing zone polygons for named parking/loading/restricted or other areas, with DORI targets optional. Allow simple two-point dimensions using a known map/plan scale, with units and an explicit plan-derived estimate label; unknown/unverified scale remains visible rather than yielding a precise-looking physical length. Preserve field measurements as distinct survey observations.
- R10 (parent R51): FR-51, Closet and port schedules. Create named network/security equipment locations with stable ID, building/floor/map location, notes and survey references. Group individually identified cabinets, switches, controllers, recorders and power supplies; keep physical containment distinct from remote devices served. A closet adds no implicit hardware cost/load, and a group/name change does not move installed devices or redraw routes.
- R11 (parent R52): FR-52, Physical runs, length components and supply quantities. Represent one physical cable run with a stable ID, cable family/specification, physical terminations and associated device/interface references. Draw ordered horizontal segments on their respective scaled floors, joined by named riser/continuation points with stable identities and from/to floors. Do not infer an inter-floor diagonal from unrelated plan coordinates. Multiple runs can reference one riser; each retains its own length and is counted once across sheets.
- R12 (parent R53): FR-53, Retained runs and explicit endpoint changes. When actual device removal is recorded, show known affected cable ends, interfaces, port/terminal assignments and dependencies. End the removed device’s active association and retain its historical connection. Keep each cable’s stable run ID, route, lengths, notes and evidence by default; mark unresolved current endpoint/disposition Needs connection review. Permit explicit retained/disconnected or unassigned, reused/reassigned, actually removed/retired, or unresolved dispositions. Do not require an invented answer to record actual device removal. Archive a cable only when its actual removal/retirement is documented. Planned actions affect proposed intent, not current connections or occupancy.
- R13 (parent R55): FR-55, Delete drafts, cancel proposals and correct records. Offer Delete draft for accidental proposed placements never installed or surveyed as existing, not included in an issued/approved design and without actual installation/configuration/test evidence. Determine eligibility from origin/history, not an unchecked Installed flag, Draft project label or missing price/serial number; untouched starter checklists are not field evidence. Ambiguous eligibility requires review/correction. An isolated eligible draft can be deleted with immediate Undo, without an obligatory confirmation dialog or reason. Remove it from current working content and applicable proposed schedules/analysis/estimates, retaining its stable identity and actor/time change history for guarded recovery.
- R14 (parent R60): FR-60, Guard floor and building deletion. Allow deletion only of unused draft floors/buildings with no dependent records or historical references. Determine eligibility from the container's content, relationships and retained history, not merely an empty visible plan or Draft project status. For a building, include its child floors in the dependency check. Check active and archived device references, cable/riser references, plan content, survey evidence and retained revision/issue/closeout context.
- R15 (parent R63): FR-63, Pan/tilt/zoom cameras: resting view, stored positions and reach. Represent a pan/tilt/zoom camera as one physical asset with one view and its configured streams; it is not a multi-view camera under FR-48. Its model template under FR-47 adds the pan range, the tilt range and the zoom range, given as the widest and narrowest field of view or the equivalent focal-length range. Each placed camera can carry its own pan and tilt limits within the model’s range. Unknown ranges and limits stay unknown.
- R16 (parent R68): FR-68, Roles and project membership. Give each account one installation role: Administrator or standard user. Give a standard user access to a project only by adding them to it as Editor or Viewer. An Editor can perform every action in FR-1–65 that changes the project, including issuing and designating a design, recording or bypassing an approval, closing out, importing, restoring a revision, bulk cleanup, archiving and un-archiving, managing its reviewer links and downloading its complete portable backup. A Viewer can open and search the project, download the packages and files that already exist, and export schedules and estimates as files for their own use. A Viewer can change nothing, add no evidence, create no retained package edition and download no portable backup, with one exception: a Viewer who is an approval assignee under FR-23 can comment on the fixed revision they are assigned and record a decision on it. An administrator can open every project as an Editor and performs the controls in FR-70. Only administrators add or remove a project’s members and set their roles. Administrators create projects; an administrator can also allow standard users to create projects, in which case the creator becomes its Editor and asks an administrator to add others. Importing a portable backup creates a project and follows the same rule; replacing a live project from a backup is an administrator action under FR-70. Design and Installation remain views that grant nothing. The last administrator cannot be demoted or deactivated.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- A camera with several views or streams counts as one physical device in schedules, estimates and capacity, and each view is analysed on its own.
- A pan/tilt/zoom camera's resting view, stored positions and reach are shown separately, and reach is never counted as live coverage.
- Doors, closets, ports and site annotations are records of their own, and a port is never claimed twice without a warning.
- A cable run between floors is one physical run through named risers, and the length ledger agrees with independent arithmetic.
- Removing, restoring or deleting a device leaves its ports and cable ends marked for review rather than silently changed.
- The packages include sheets for the extended model.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 7: Extended modelling"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Waits on initiative-shared-project because: it needs all of Epic 2.
- Waits on initiative-workspace because: it needs all of Epic 3.
- Waits on initiative-design-and-issue because: it needs all of Epic 4.
- Waits on initiative-field-work because: it needs all of Epic 5.
- Waits on initiative-existing-sites because: it needs all of Epic 6.
