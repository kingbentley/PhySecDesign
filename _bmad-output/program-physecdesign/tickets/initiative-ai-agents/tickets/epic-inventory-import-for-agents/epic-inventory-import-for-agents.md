---
tracker_id: "SCRUM-54"
type: epic
title: "Story 11.4: Inventory import for agents"
parent: "initiative-ai-agents"
covers: ["R1", "R2", "R3", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.4: Inventory import for agents

## Description

As a designer, I want an agent to import an equipment spreadsheet into my project, so that it can do the mapping work while I review what it found.

## Outcome

It can do the mapping work while I review what it found.

## Source criteria

As a designer, I want an agent to import an equipment spreadsheet into my project, so that it can do the mapping work while I review what it found.

Covers: FR-77 (import), FR-56, FR-58, FR-62, AD-10, AD-22, experiment R17.

**Core behaviour**
- An upload route accepts a CSV or Excel file as the request body and returns a file identifier; the import routes then name that identifier.
- An MCP client's agent gets a file to the upload route through an upload address that the import tool returns, so the file never passes through the model.
- The upload address is unguessable, scoped to its path, usable once, valid for 10 minutes and bound to the token and project; using it checks the token and agent access again and counts against the rate limits. (CG-32 · value)
- The upload address is never written to a log.
- The server parses the file with the shared module's parser.
- The agent proposes a column mapping, receives the preview grouped as New, Unchanged, Changed and Needs review with the preview's fingerprint, and applies selected valid rows.
- Applying is one operation: every selected row is applied, or none is and the reply lists each refused row with its reason.
- The groups, row errors and outcomes equal those the app shows for the same file and mapping.
- Imported devices are recorded as imported by the token's owner, via agent, with their import provenance.
- Imported values keep the source "import" after they are applied, until a member edits them.
- An MCP client completes an Excel import end to end.

**Refusals and edge cases**
- Upload, preview and apply are draft-change routes, and a read-only token is refused on each.
- Applying with a fingerprint that no longer matches the project is refused with "preview out of date".
- Applying after the upload was removed is refused with "upload gone".
- A file whose declared size is over 10 MiB is refused before it is read, and a workbook whose uncompressed contents are over the shared parser's limit is refused before it is parsed, exactly as in the app. (CE-50 · value)
- Needs review rows are not applied by an agent's request and remain for a person.
- A Changed row that an agent would apply to a verified device is moved to Needs review. (CG-12 · decision)
- An imported device placed by an agent stays unverified until a person verifies it.

**Limits and values**
- An agent's upload may be at most 10 MiB and 5,000 data rows, the same limits as a person's inventory file, and an upload not applied within 24 hours is removed. (CG-16 · value)
- R17 also parses the representative 600-device inventory and a worst-case 10 MiB workbook inside one request on both hosts and records peak memory; if they do not fit on one host or on both, parsing runs as a job on both hosts as in story 11.3. (CG-09 · decision)
- When parsing runs as a job, the preview is the job's result: it carries the preview's fingerprint, the apply call names that fingerprint, and applying stays one operation that is refused with "preview out of date" if the project changed since.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R1, R2, R3, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.4: Inventory import for agents"
