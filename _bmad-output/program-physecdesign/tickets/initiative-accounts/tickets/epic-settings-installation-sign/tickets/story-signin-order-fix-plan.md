---
ticket: 8
title: 'Story 1.15: fix the order-dependent failure of the 80-character name sign-in test'
type: 'bugfix'
created: '2026-12-11'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `site-studio/browser-tests/signin.spec.mjs` "an 80-character name is cut short in the header and shown in full in the menu, with no sideways scroll" fails in both browser projects when `projects-standard-create.spec.mjs` runs before it, and the serial file's later tests do not run. The cause has to be shown and the failure removed, telling a test-isolation fault apart from an application defect. Separately, the comment above `liveSessionBindings` in `server/installation/signInStore.ts` still says the gate reads the period directly, though every caller now goes through `SignInStore.idleLimitMs()`.

**Approach:** As the orchestrator's task (2026-12-11) sets out: reproduce with the smallest file sets, show the cause from the trace, fix a test-isolation fault in the browser tests (preferring that the leaving file clean up), fix a real defect only if small and within existing specs, otherwise report it. Correct the comment only. Check whether the one-off "The sign-in page could not be loaded" failure at `signin.spec.mjs:511` reproduces in three runs of `signin` alone in Chromium.

No frozen spec file of story 1.15 is edited; no visible wording, access rule or product behaviour changes; no deploy, Wrangler or Cloudflare call; nothing pushed.

</frozen-after-approval>

## Implementation Notes

- Cause (shown from the trace of `projects-standard-create` then `signin`, Chromium): the file's first test makes one project on the second sign-in server, as a standard user, and no route removes a project. An administrator sees every project (`seesAllProjects`, `server/installation/projectStore.ts`), so SECOND's sign-in, a landing (story 1.7, D-5), reads a list of exactly one project and `ProjectsPage`'s `read` (its landing branch, `src/projects/ProjectsPage.jsx`) replaces the address with that project's. The test then measures the name while the project page's code loads: React hides the list it replaces with `display: none !important` (seen in the trace's DOM snapshot), so `scrollWidth` and `clientWidth` are both 0 and the check reads false.
- Not an application defect: a temporary probe (not committed) signed SECOND in after the same file and measured the loaded project page: the name is cut short (Chromium 539 px in 78 px at 640 px wide; iPhone 539 px in 39 px), the trigger stays inside the viewport and there is no sideways scroll.
- The leaving file cannot clean up (no project removal exists, and adding one is product behaviour), so the sign-in test no longer depends on where the landing goes: after signing in it loads `/projects` (never a landing), waits for the Projects heading and the name to be visible, then measures. Every assertion is kept.
- Files: `site-studio/browser-tests/signin.spec.mjs` (the test above), `site-studio/browser-tests/project-test-helpers.mjs` (header note: how many projects SECOND sees depends on earlier files, so tests needing the list load `/projects`), `site-studio/browser-tests/account-state.spec.mjs` (comment only: its two projects no longer serve the long-name test), `site-studio/server/installation/signInStore.ts` (comment only).
- Reproduction, Chromium, original test: `projects-standard-create` then `signin` fails (1 failed, 8 did not run, 15 passed); `settings` then `signin` passes (41 passed); all three fails (1 failed, 8 did not run, 35 passed).
- The one-off "The sign-in page could not be loaded" at the D-16 visibility test (`signin.spec.mjs:511` before this change): not reproduced; three runs of `signin` alone in Chromium passed 21 of 21 each.
- Surprise: a Playwright filter of `signin` matches every file, as the worktree's folder name contains "signin"; one accidental whole-suite start was stopped at test 107 of 595. Every later run names files by path.
- Verified with the fix: `projects-standard-create` then `signin` passes 24 of 24 in Chromium and in webkit-iphone; the five files `projects projects-standard-create settings signin membership` pass 76 of 76 in each project (all 21 `signin` tests ran); `npm run typecheck` passes; `npm test` 1078 of 1078; `npm run build` passes. `npm run test:server` not run: the only server change is a comment.

## Review Triage Log

Blind Hunter only (Opus, medium effort; the one layer this one-shot route runs). Eight findings:

- Stale comment in `account-state.spec.mjs` (its two projects said to serve the long-name test): low, real; patched (comment only).
- No check of the header on the project page SECOND may land on: low, real gap; rejected: the probe showed the name cut short there, the original test never covered that page, and a check would be a new test, not a correction.
- Spec does not record the `:511` outcome or the verification runs: real; done at finalize (notes above).
- Spec status not final: real; done at finalize.
- Heading locator without `exact: true`: low, real; patched.
- Helper note says "how many it holds" where the landing counts what the person sees: low, real; patched (SECOND, an administrator, sees every project).
- `signInStore.ts` header comment (lines 83-84) disagrees with the corrected one: false; it says the period is read from `SettingsStore.idleMinutes()` in the caller's step, which `idleLimitMs()` does, so both are true.
- Line-number citation of `ProjectsPage.jsx:100` will drift: low, real; patched (cites `read`'s landing branch).

