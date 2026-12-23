---
tracker_id: "SCRUM-9"
type: initiative
title: "Epic 11: Work with AI agents"
parent: "program-physecdesign"
covers: ["R56", "R58", "R62", "R73", "R74", "R75", "R76", "R77", "R82", "R83", "R93"]
after: ["initiative-accounts", "initiative-shared-project", "initiative-workspace", "initiative-design-and-issue", "initiative-field-work", "initiative-existing-sites", "initiative-modelling", "initiative-backups"]
---

# Epic 11: Work with AI agents

## Description

**Depends on.** Epics 1 to 8: tokens, route classes and the entered-text field type from Epic 1, and the features the agent uses from Epics 2 to 8. It does not depend on Epic 9 or Epic 10. SM-7 is shown here, outside the acceptance run of Epic 10, as PRD amendment 1.3 states.

**Why here.** The access model was settled in Epic 1 so that every route was born ready for agents; what remains is to describe the API, offer it to agents, and prove it on both hosts. Placing it after Acceptance keeps the confirmed epic order and numbering.

## Outcome

An AI agent acting for a person can find, read and prepare work in Site Survey Design through a documented API or an MCP endpoint, on Cloudflare or on a private network, while approvals, issuing, closeout and field results stay with people.

## Requirements

- R1 (parent R56): FR-56, Import inventory and continue the survey. Allow an existing equipment spreadsheet to supply initial inventory for the selected property when available; retain manual intake when no spreadsheet exists. Let the surveyor verify, correct and enrich imported device records and add devices discovered on site that were absent from the source. Reuse the same device identities and survey/evidence workflow rather than treating the import and field inventory as unrelated records.
- R2 (parent R58): FR-58, Preview duplicates and re-imports. Match existing records using a valid Site Survey Design device ID for the property, or a reliably unique stable source asset ID within its source/property context. Device names, IP addresses and location hints may assist review but cannot alone establish identity. Present ambiguous/conflicting keys, duplicate rows and possible physical replacements for review; never silently merge distinct assets or reuse a removed asset's identity for a replacement.
- R3 (parent R62): FR-62, Map CSV and Excel inventories. Support CSV (.csv) and ordinary Excel (.xlsx) equipment inventories, with one physical device per row. Let the user select the worksheet/header row as applicable and preview the parsed data. Suggest familiar column headings and equipment-type values, but allow corrections, explicit defaults including Unknown type, and ignored columns. Show unmapped columns and invalid/conflicting mappings before import.
- R4 (parent R73): FR-73, Personal access tokens. Let a signed-in person create named access tokens for AI agents and other programs acting on their behalf. A token is either read-only or read-and-draft, may be limited to named projects, and has an expiry chosen by its owner: 90 days unless changed, and never more than the installation's maximum, which is 1 year unless an administrator lowers it. Show a token once, when it is created, and store only a hash. Let its owner list and revoke their tokens, and an administrator list and revoke anyone's. A token never grants more than its owner's current role and membership, and an administrator's token reaches only the projects that administrator is a member of: deactivation, removal from a project or a role change takes effect on the token's next request, and an expired or revoked token is refused. Deactivating an account revokes its tokens for good, and removing the owner from a project drops that project from the token's list. A person holds a limited number of active tokens; a token issued through a connector's sign-in is one of them, with an expiry its owner chooses in the same way.
- R5 (parent R74): FR-74, Actions by agents are recorded as such. Record every change made with a token under its owner and the owner's name at that time, marked "via agent" with the token's name, wherever the actor is shown: the change history, review and field records, the activity log and exports. Record token creation, revocation and expiry under FR-71. Let administrators filter the activity log by agent actions.
- R6 (parent R75): FR-75, People decide. An agent prepares work, and a person decides it. Refuse a request made with a token, with the reason "needs a person", when it would approve or decide a review, bypass a review, issue or designate a design, close out or reopen a scope, or record a test outcome, an installed mark or a verified observation. Refuse it equally when it would archive or un-archive a project, restore a revision or a project, create a reviewer link, create a project, download a portable backup, permanently remove files or a project, undo a change, or use any administration function. A change made with a token never by itself establishes a verified, installed, tested, approved, issued or closed state, and a change made with a token to any field of a verified device clears its verified state, while an agent's import never changes a verified device and leaves such a row for a person. A deletion made with a token can be reversed by a person, and only a person can undo a change an agent made; an undo never brings back a verified state. An agent may request a review; the assignee who decides it is a person. Text whose source is not a member of the project (entries through reviewer links, imported content, names of uploaded files and text read from PDF plans), and anything an agent added, is given to agents marked with its source.
- R7 (parent R76): FR-76, An API and an MCP endpoint on every installation. Every installation, whether on Cloudflare or self-hosted, including one reachable only on a private network, serves: (the list follows in the PRD)
- R8 (parent R77): FR-77, Agents get the same results as people. Through the API, let an agent obtain coverage results and estimates calculated by the same rules and to the same fidelity as the app (NFR-4), and preview and apply an inventory import through FR-58's groups and FR-62's mapping. PDF packages are still generated in a browser; agents can download packages that already exist under FR-34.
- R9 (parent R82): NFR-4, Honest analysis and responsiveness. Use bounded analysis, disclose unsupported inputs, sampling and effective resolution, and keep controls usable during import/analysis/export. Use the confirmed [acceptance profile](../../prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md#acceptance-profile), declare its workload manifest, and meet the performance targets below. Validate supported optical/FoV/DORI reference calculations within 1% and zone qualifying-area references within 2 percentage points, using effective sampling no coarser than 1 m and finer where needed. Neither spacing nor the reference tolerance guarantees correct arbitrary live-zone threshold classification: refine or flag uncertain near-target results, preserve full-precision decisions and never silently reduce fidelity to meet timing. Verify counts, units, rounding and allowance arithmetic independently. File/export/backup/recovery limits are confirmed in the acceptance tables and FR-34. Supported scale may expand through deliberate engineering and validation; no untested scale promise is implied.
- R10 (parent R83): NFR-5, Access boundary (amended by 1.2, 1.3 and 1.4). Enforce accounts, roles, project membership and reviewer-link scope on the server for records, drawings/photos and other files. Reject ended sessions, deactivated accounts, revoked links and access outside a membership or a link’s revision. Anyone holding a reviewer link can exercise its permissions until it is revoked. Store passwords only as salted hashes, never in a recoverable form, using a method that current published guidance recommends and that architecture names; limit repeated failed sign-ins without revealing whether an email address has an account; and keep passwords, session tokens, recovery codes and link tokens out of records, notes, exports, logs and portable backups. As in PRD 1.0, keep live credentials for the site’s own systems, such as camera or recorder passwords and access codes, out of notes and exports. Each organisation that hosts an installation is responsible for the data it stores there. The software carries no security certification, and an independent security review is required before it is recommended for confidential client data. The hosting choice is the organisation’s under FR-66. Under amendment 1.3, access tokens are checked like sessions, stored only as hashes, limited in request rate per token, and kept out of records, exports, logs and portable backups. Under amendment 1.4, an external ticket's link is stored as given and may carry a tracker's own access, so the form warns of it, and a link with a user name or password is refused.
- R11 (parent R93): SM-7, Agents do real work (1.3). On a Cloudflare installation and on a self-hosted installation reachable only on a private network, an MCP client acting for an Editor imports an inventory, places a camera, reads its coverage and saves a named draft revision, all recorded as via agent. A person then approves the revision. The agent's own attempt to approve it is refused.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- A developer can connect an agent from the published API description or the MCP endpoint alone, on Cloudflare and on a private network.
- An agent gets the same coverage, estimate and import results as a person using the app.
- Text written by others reaches an agent marked with its source.
- An agent's attempt to approve, issue, close out or record a field result is refused.
- On both hosts, an MCP client acting for an Editor imports an inventory, places a camera, reads its coverage and saves a named draft, all recorded as via agent, and a person then approves it (SM-7).

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 11: Work with AI agents"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Waits on initiative-shared-project because: it needs all of Epic 2.
- Waits on initiative-workspace because: it needs all of Epic 3.
- Waits on initiative-design-and-issue because: it needs all of Epic 4.
- Waits on initiative-field-work because: it needs all of Epic 5.
- Waits on initiative-existing-sites because: it needs all of Epic 6.
- Waits on initiative-modelling because: it needs all of Epic 7.
- Waits on initiative-backups because: it needs all of Epic 8.
