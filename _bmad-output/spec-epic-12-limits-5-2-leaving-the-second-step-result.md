---
title: "SCRUM-293, SCRUM-297: leaving the second step ends only its own sign-in"
ticket: ""
source: "_bmad-output/spec-epic-12-limits-5-2-leaving-the-second-step.md"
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
| INV-1 | `server/installation/signInStore.ts:1489`, `src/admin/SignInPage.jsx:394`, `:422` | bt second-step "Leaving keeps another tab's sign-in" (two), "A second step the server took but never answered" (three) | passed; failed with the fault put in |
| INV-2 | same; the leave works by run, not by cookie | st leave-sign-in "leaves every other session and pending sign-in"; bt as above | passed; failed with the fault put in |
| INV-3 | `server/installation/signInStore.ts:343`, table made if absent | data-format version unchanged in the diff | no change |
| INV-4 | `src/admin/signInClient.js:331`; hashes in `signInStore.ts` | st leave-sign-in "stores only the run's SHA-256" | passed; failed with the fault put in |
| REQ-01 | `src/admin/signInClient.js:331` | `tests/signin-client.test.mjs`; bt second-step "Password, two-step on, Code" | passed; failed with the fault put in |
| REQ-02 | `server/installation/signInStore.ts` | st leave-sign-in "stores only", "expired runs go with the bounded prune" | passed; failed with the fault put in |
| REQ-03 | `shared/routes.ts:648`, `signInStore.ts:1489` | st leave-sign-in (before, after, repeat, unknown, expired, other origin); st interrupted-routes | passed; failed with the fault put in |
| REQ-04 | `src/admin/SignInPage.jsx:355-422` | bt second-step "A leave the server does not confirm is kept", "A leave that ended no session"; bt session-in-place "Sign out after an unconfirmed leave" | passed; failed with the fault put in |
| REQ-05 | comments in `SignInPage.jsx`, `signInClient.js` | read in review | corrected |
| REQ-06 | `signInStore.ts:1292`, the router's refusal in `server/api` | st leave-sign-in "keeps a usable cookie", "clears a cookie naming an expired row", "looks at no pending cookie for a request from another origin" | passed; failed with the fault put in |
| REQ-07 | `server/installation/twoStepStore.ts:992` | st leave-sign-in "turning two-step verification off deletes" | passed; failed with the fault put in |

## Review

Level high: four parallel reviewers (Opus, high effort: control flow; removed behaviour and callers; test gaps; spec and standards), a fix round, and one fresh gap sweep (Opus, high effort). Built and fixed by Sonnet, medium effort.

Verdict: all findings fixed (13 from the four reviewers, three from the gap sweep, and a later reading of the gap-sweep fixes).

Rejected or accepted as limits: a separate object operation for the leave (it would change `server/objects/`, out of bounds, so `endSession` takes a run); a page newer than its server refuses sign-in until reloaded (`accepted-limits.md`, story 1.8 row 13); a session left when the tab is closed after a lost reply, or a code form is left for an hour, and a cookie that arrives as the page stops waiting (story 1.5 rows 49 and 51).
