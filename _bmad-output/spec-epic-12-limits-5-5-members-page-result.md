---
title: "SCRUM-328: a project's members page under a dialog"
ticket: ""
source: "_bmad-output/spec-epic-12-limits-5-5-members-page.md"
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

Paths are under `site-studio/`. "bt" is `browser-tests/`, "st" is `server-tests/`. Browser tests ran in Chromium; WebKit runs in CI.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
|---|---|---|---|
| REQ-01 | `src/admin/ProjectMembers.jsx:192`, `src/main.jsx:1370` | bt project-members "Set-up due", "Set-up due, one refusal late" | passed; failed with the fault put in |
| REQ-02 | `ProjectMembers.jsx:192`, `src/main.jsx:1375` | bt project-members "Set-up not due", "Set-up dialog not loaded" | passed; failed with the fault put in |
| REQ-03 | no product change | bt project-members "Set-up due" (the refused change's line) | passed; failed with the fault put in |
| REQ-04 | `ProjectMembers.jsx:360` | bt project-members "Announced after the dialog", "Cleared under the dialog", "Under two dialogs" | passed; failed with the fault put in |
| REQ-05 | `ProjectMembers.jsx:627`, `:636` | bt project-members "Without the people", "Own row, not an administrator"; `tests/members-client.test.mjs` | passed; failed with the fault put in |

## Review

Level high: four parallel reviewers (Opus, high effort: control flow; removed behaviour and callers; test gaps; spec and standards), a fix round, and one fresh gap sweep (Opus, high effort). Built and fixed by Sonnet, medium effort.

Verdict: all findings fixed (three medium and the low ones from the four reviewers, one low one from the gap sweep).

The separate review of the whole change then found that a line marked for a set-up dialog that could not be loaded was repeated by the next dialog; fixed, with a test.

Coverage gap: forgetting that the dialog could not be loaded has no test that fails without it, nor has unmarking a line when set-up turns out not to be due; no screen reader was tried.
