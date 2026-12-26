---
title: "SCRUM-321: the reset notice and the two-step offer belong to the account that signed in"
ticket: ""
source: "_bmad-output/spec-epic-12-limits-5-1-sign-in-notices.md"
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
| INV-1 | `src/main.jsx:819`, drawing gated by the held account | bt reset-page "A sign-in answering after the page already shows another account", "Another account found by the read" | passed; failed with the fault put in |
| INV-2 | `src/signInHandover.js:21` writes `accountId`, `at` and the two items only | `tests/sign-in-handover.test.mjs` "taken once"; bt reset-page storage checks | passed; failed with the fault put in |
| INV-3 | no store or format change | `git diff` of `server/installation` for this limit | no change |
| REQ-01 | `shared/routes.ts:382`, `server/api/handlers.ts:333` | st second-step-routes (exact `accountId`, all paths) | passed; failed with the fault put in |
| REQ-02 | `src/main.jsx:819` | bt reset-page "A session-changed message between the sign-in and its read" | passed; failed with the fault put in |
| REQ-03 | `src/admin/signInClient.js:60` | bt reset-page "A sign-in reply that names no account" | passed; failed with the fault put in |
| REQ-04 | `src/signInHandover.js:21`, `:37`, `src/main.jsx:843` | bt reset-page "Another account signs in from the session-ended dialog"; `tests/sign-in-handover.test.mjs` (age, malformed, storage missing) | passed; failed with the fault put in |
| REQ-05 | `applySession` in `src/main.jsx` | bt reset-page "A handed-over entry is dropped by a reload that finds the session signed out" | passed; failed with the fault put in |

## Review

Level high: four parallel reviewers (Opus, high effort: control flow; removed behaviour and callers; test gaps; spec and standards), a fix round, and one fresh gap sweep (Opus, high effort). Built and fixed by Sonnet, medium effort.

Verdict: all findings fixed (nine from the four reviewers, three low ones from the gap sweep).

Rejected: that `accountId` need not be on every sign-in reply (the task asks for it on both paths); that the handover should be removed only after the account is known (removing it first is what keeps it from any other account).

Coverage gap: no screen reader was tried.
