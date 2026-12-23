# Run summary: installer and commissioning checklists (domain research, 2026-12-04)

The report is `research.md` in this folder. This page is the BMAD Deep Recon run summary for the session that asked for the research and for a later `bmad-correct-course` proposal.

## Result

- **Starter library:** 41 checklists, 493 check items. Of these, 219 are high confidence, 205 medium, 36 low, 31 unverified (general practice with no source found) and 2 product rules. They cover access control (A1 to A5), doors, locking, power and credentials (D1 to D6), video (V1 to V7), network and cabling (N1 to N6), intrusion (I1 to I7), intercom, power, enclosures and device security (X1 to X5), and tasks (T1 to T5). Each item has a phase, a confidence mark, what it varies by, and its sources.
- **Sources:** 193 cited, 142 of them primary. 43 of those primary sources were read only through search summaries, previews or catalogue pages.
- **Claims ledger (15 load-bearing claims):** 9 verified, 2 unverified and 4 disputed. The disputes are lock suppression diodes, the RS-485 ground return, PoE class 5 to 8 wattage and the UK bell cut-off.

## Recommendations

1. **Content.** Use the library as starter content in the home the index gives each list:
   - device starters in story 5.7, with V4 merged into story 7.2;
   - system-level lists as site-check starters in story 5.16, with T4 split into delivery-only handover checks and ordinary site checks;
   - door, bus, run and closet lists when Epic 7 builds those objects;
   - task lists and maintenance later.
2. **Ownership.** Ship a read-only, versioned starter library. An Administrator turns starters and country packs (US egress locking, UK fire release, CP-01, UK and EU intrusion, US federal buyer) on or off at the installation level. Editors adjust per project as today. Later, a company edits its own library. A technician may add an optional, never-required check in the field shell.
3. **Placement.** No new epic: Epic 5 edits and new stories, Epic 7 attachment points, Epic 6 maintenance. Two decisions are Kevin's: whether starters may carry suggested values with their source, and the proof-of-concept boundary.

## Open questions

These are listed in the report's open questions:

- how security-integrator tools handle checklist ownership;
- whether installers want to author checklists (no user-voice evidence was gathered);
- intercom audio and tamper test methods;
- voltage drop and UPS runtime methods;
- UK intrusion codes NCP 120.1 and EN 50131-7;
- EN 50136-1 category timings;
- stairwell re-entry by code edition.

## Process

- **Round 1:** seven researcher subagents on Opus.
- **Round 2:** four more on Opus, filling gaps.
- **Review:** one subagent on Opus, effort requested as medium; it reported running at the session default. It returned 21 findings, all applied.
- **Validation:** normal; no red-team pass.
- **Folder contents:** digests in `digests/`, the process log in `.memlog.md`.

```json
{
  "status": "complete",
  "intent": "run",
  "type": "domain",
  "report": "_bmad-output/program-physecdesign/domain-installer-checklists-2026-12-04/domain-installer-checklists-2026-12-04.md",
  "memlog": "_bmad-output/program-physecdesign/domain-installer-checklists-2026-12-04/.memlog.md",
  "claims": {"verified": 9, "unverified": 2, "disputed": 4, "overturned": 0},
  "open_questions": [
    "security-integrator tools' checklist ownership",
    "installer appetite for authoring checklists",
    "intercom audio, echo and tamper test methods",
    "voltage drop under load and UPS runtime methods",
    "UK intrusion NCP 120.1 and EN 50131-7 content",
    "EN 50136-1 category timings and SIA DC-09 supervision intervals",
    "stairwell re-entry by code edition"
  ],
  "external_handoffs": []
}
```
