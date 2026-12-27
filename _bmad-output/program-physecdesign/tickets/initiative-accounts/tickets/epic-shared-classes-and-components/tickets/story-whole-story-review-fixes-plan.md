---
ticket: 11
title: 'Story 1.21: whole-story review fixes'
type: 'chore'
created: '2026-12-13'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The whole-story review of story 1.21 (`4fcca31`) kept 6 medium and 19 low findings: three stale comments, one incomplete header comment, holes in the story's new test guards and equivalence tools, two small capture risks, and record gaps in `evidence.md`.

**Approach:** Apply the orchestrator's rulings of 2026-12-13 (Claude, accepted on Kevin's instruction), and only those: fix D1–D4 (comments only), G1, G2 (within its exception limit), G3 (without the rejected evasions), G4 (a)–(c), G5, G7, G9, G12, S1 and S3; record P1–P5, D3's departure and this round's checks in a new final section of `evidence.md`; append D5, G6, G4 (d), G8, G10, G11 and observations 7 and 8 to `deferred-work.md`. Nothing a user sees or does changes: `site-studio/src` gains four comment edits only. Each new or tightened check is shown failing on a plant and passing after the revert; the capture is rerun against the v2 base with 0 differences and 2,268 `ui-` tokens.

</frozen-after-approval>

## Implementation Notes

The finding ids (D1–D5, P1–P5, G1–G12, S1–S4, observations 1–14) are those of the whole-story review report, kept outside the repository (`<side-session-notes>/story-1-21-whole-review-report.md`). Each ruling, what was done and every check's result are in `evidence.md`, section "After the whole-story review".

- **Route:** one-shot. The rulings settle every choice; nothing is irreversible. No sprint-status sync (`story_key` unset: a fix spec, and the story's status is the orchestrator's).
- **Who wrote what:** the build session (Opus 5.5) wrote D1–D4, G1, G2, G3, G9, the deferred entries and the records. Two code-writing subagents on Sonnet 5.5 (`model: sonnet`, every command in the foreground) wrote G5, G7 and G12 (`qa/style-equivalence/`, the comparers' test, the README) and G4 (a)–(c), S1 and S3 (`browser-tests/`). The build session read both diffs and ran every proof itself.
- **Files:** `src/account/MyAccount.jsx`, `src/admin/invitation.css`, `src/admin/signin.css`, `src/theme/components.css` (comments only); `tests/shared-class-pairs.test.mjs`, `tests/style-tokens.test.mjs`, `tests/ui-boundary.test.mjs`, `tests/style-capture-ci-guard.test.mjs`, `tests/style-equivalence-comparers.test.mjs`; `browser-tests/shared-classes.mjs`, `browser-tests/shared-classes.spec.mjs`, `browser-tests/style-capture.spec.mjs`; `qa/style-equivalence/compare-dom.mjs`, `compare-computed.mjs`, `check-no-secrets.mjs`, `README.md`; `deferred-work.md` (appended); `evidence.md` (new final section); `.memlog.md` (one line).
- **G1:** `Heading` in `TwoStepSetup.jsx` spreads the caller's props onto a `Tag` with `tabIndex`, so the call sites (three there, two in `MyAccount.jsx`) carry the class. The test now maps such components ("tabIndex" or "spread" kind) and judges their call sites across files.
- **G2:** no converted stylesheet declares `outline`, `outline-*` or `all` outside a focus rule, so no exception list was needed. `all` inside a focus rule is refused too, a small extension of the same finding.
- **G4 (c):** the stricter rule held for every kind; no real screen needed the looser one.
- **G12:** the shapes are from `shared/twoStep.ts` (`RECOVERY_CODE_ALPHABET`, `formatRecoveryCode`), `server/installation/twoStepStore.ts` (`newRecoveryCode`), `scripts/deploy-cloudflare.mjs` (`SETUP_CODE_ALPHABET`, `generateSetupCode`) and `scripts/recover-administrator.mjs` (`generateRecoveryCode`, `groupCode`). No pattern tripped on the v2 base or the fresh capture, so none was narrowed.
- **Surprise:** two files lost their CRLF endings after an edit and were restored. The 22-file browser run takes about an hour on this machine.

## Review Triage Log

Two layers ran on Opus 5.5 (`model: opus`, effort `medium` set at launch): the Blind Hunter (BH1–BH12) and a rulings auditor (A1–A12). The Blind Hunter could not see its effort. The auditor read a value of "low (10)", which is not what was set; recorded as reported.

- A1 (medium, patch): `takesCallerClass` stopped judging an open-class `tabIndex` element outside any capitalised component, a regression this round introduced. Now judged where drawn unless inside a component. Planted: removing the condition fails the new case.
- BH5 (low, patch): a component that spreads props with no `tabIndex` of its own, given one by its caller, was never judged. Now a "spread" pass-through, judged at call sites that pass `tabIndex`.
- BH6 / A2 (low, patch): extensionless and folder-index imports, and `export default Name`, are now resolved. Re-exports are not followed (said in the code comment); no `src` file uses one today.
- A3 (low, patch): a tag binding and a capitalised parameter of the same name are now reported as a conflict, not taken for the tag.
- BH7 (low, patch): a binding only partly made of tag strings (`as ?? 'h2'`) is now reported, not skipped.
- BH8 / A4 (low, patch): member hook calls are counted only on `React` or react's default or namespace import. A bare `use` is counted only when imported from react. `const { useState } = React` is caught. `router.use()` and a local `use` pass.
- A5 (low, patch): each new G3 fixture now asserts which rule fires.
- A9 / BH4 (low, patch): S1 now refuses a folder inside the repository when git cannot be asked. The misleading message on a `check-ignore` error (exit 128) was rejected: the refusal itself is correct and git errors are rare.
- A11 (low, patch): the `.github/` and package-script scan now has a committed fixture test. BH11 (low, patch): the header no longer claims more than the scan covers.
- BH3 / A10 (low, defer): failure screenshots of the capture; beyond S3's ruling. Appended to `deferred-work.md`.
- BH9 (low, defer): the helper does not judge `PanelDialog`'s backdrop; beyond G4 (c). Appended to `deferred-work.md`.
- BH1 (false at the time it was read): `evidence.md`'s section was written after the capture and the browser run, as planned.
- BH2 (low, patch): this spec gained these notes and points to where the ids are defined.
- BH10 (low, reject): a 16-character lower-case hex string would match `recovery-code`. Both captures were clean with 8 kinds, and a false positive only stops a capture for a person to look at.
- BH12 (reject): observation 8 was ruled a defer.
- A6 (reject, unreachable): `ModalDialog`'s `setAttribute('open')` fallback runs only when `showModal()` throws; the helper runs in Chromium only.
- A7 (no change): `-dim` accepted on a native modal is what G4 (c) ruled.
- A8 (closed by the run): every one of the 28 real calls checked at least one element in the chromium run.
- A12 (reject): the pseudo-element and own-`n` paths read correctly. One more fixture each is G11-type work, which is deferred.
