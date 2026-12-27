---
title: "SCRUM-294, SCRUM-297: My account and other tabs"
ticket: ""
source: "_bmad-output/spec-epic-12-limits-5-4-my-account-and-other-tabs.md"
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
| REQ-01 | `src/sessionChannel.js`, `src/account/MyAccount.jsx:556`, `:629` | `tests/session-use.test.mjs` (message kinds, channel); bt two-step "Fresh codes made in another tab" | passed; failed with the fault put in |
| REQ-02 | `src/account/TwoStepSetup.jsx:165` | bt two-step "Codes shown and another tab's message", "Codes from the invitation page's offer" | passed; failed with the fault put in |
| REQ-03 | one channel object in `src/sessionChannel.js` | `tests/session-use.test.mjs` "with a channel"; bt two-step "Fresh codes made in another tab" | passed; only the unit test catches the fault |
| REQ-04 | `src/account/twoStepClient.js:212`, `:311` | st two-step-page-text (25) | passed; failed with the fault put in |
| REQ-05 | `src/admin/InvitationPage.jsx:151` | bt invitation "a completed accept tells the other tabs once" | passed; failed with the fault put in |
| REQ-06 | `src/account/MyAccount.jsx:554`, `:627` | bt two-step "Fresh codes and Turn off: a refusal tells the other tabs nothing" | passed; faulted for fresh codes |
| REQ-07 | `src/account/TwoStepSetup.jsx` | bt two-step, the hidden-tab tests | passed; failed with the fault put in |
| REQ-08 | `src/admin/invitationClient.js`, `InvitationPage.jsx:169` | bt invitation "an accept answered with a success that cannot be read"; `tests/invitation-client.test.mjs` | passed; failed with the fault put in |

## Review

Level high: four parallel reviewers (Opus, high effort: control flow; removed behaviour and callers; test gaps; spec and standards), a fix round, and one fresh gap sweep (Opus, high effort). Built and fixed by Sonnet, medium effort.

Verdict: all findings fixed (the four reviewers' and the gap sweep's one).

Accepted as limits: two tabs making codes within one round trip (`accepted-limits.md`, story 1.5 row 50); the name, password and "Sign out everywhere else" forms keep the network wording for a reply they do not understand (story 1.6 row 65), as they are outside `twoStepClient.js`.

Coverage gap: the removal of the visibility listener on unmount has no test; no screen reader was tried.
