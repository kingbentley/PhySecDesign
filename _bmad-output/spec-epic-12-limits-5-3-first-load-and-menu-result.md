---
title: "SCRUM-290: first load and the account menu"
ticket: ""
source: "_bmad-output/spec-epic-12-limits-5-3-first-load-and-menu.md"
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
| REQ-01 | `src/Opening.jsx:10`, `src/main.jsx` | bt signin "a slow set-up read and session read", "a load whose reads answer before half a second", "the set-up and invitation addresses", "where there is no server" | passed; failed with the fault put in |
| REQ-02 | `src/AccountMenu.jsx:233` | bt signin "the account menu closes when focus moves outside it", "focus leaving the menu while My account's code is loading" | passed; failed with the fault put in |
| REQ-03 | `src/AccountMenu.jsx:128-198` | bt signin "a sign-out not confirmed after the menu closed", "a sign-out not confirmed under another dialog" | passed; failed with the fault put in |
| REQ-04 | `src/AccountMenu.jsx:224` | bt signin "one Escape closes one thing", "Escape closes the menu that ... opened again" | passed; failed with the fault put in |
| REQ-05 | `src/account-menu.css:26-34` | bt signin "a long name has the header's room"; measured at 375 px: button 76 px before, 180 px now; name 39 px before | passed; failed with the fault put in |
| REQ-06 | `src/admin/setup.css:27-29` | bt signin "the set-up done page says to sign in"; measured: about 22 px before, 44 px on a phone and 32 px elsewhere now | passed; failed with the fault put in |

## Review

Level high: four parallel reviewers (Opus, high effort: control flow; removed behaviour and callers; test gaps; spec and standards), a fix round, and one fresh gap sweep (Opus, high effort). Built and fixed by Sonnet, medium effort.

Verdict: all findings fixed (two seen in the screenshots, nine from the four reviewers).

Accepted as a limit: a sign-out that is not confirmed is untold when the person has moved to another page meanwhile, and Escape does not cancel a My account dialog loading after focus closed the menu (`accepted-limits.md`, story 1.3 row 30). The project page's header keeps its 76 px button (row 19, partly closed).

Accepted as a limit at pull request review: a menu sign-out confirmed only after signing in again in the session-ended dialog still shows the sign-in page (`accepted-limits.md`, story 1.3 row 31).

Coverage gap: no screen reader was tried.
