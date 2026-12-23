---
ticket: 13
title: 'Story 1.21: pull request 32, round 2'
type: 'bugfix'
created: '2026-12-14'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On pull request 32's second CI run (a documents-only commit), the WebKit test `session-in-place.spec.mjs:1818` ("Story 1.21 spec 4: session-ended dialog on a page reached signed in by cookie …") timed out in its first `page.goto("/")`, waiting for `load`. The test holds the sign-in form's chunk (`/assets/SignInPage-*.js`) until after the dialog opens. The app preloads that chunk once the session reads as signed in: Vite's preload helper adds a `<link rel="modulepreload">` for it, then imports it. If that happens before the window's `load` event, the held request keeps `load` from firing, so the `goto` can never return.

**Approach:**
1. Find the cause by reading and by running: repeat the test as it is, and force the suspected order in a scratch copy that is never committed.
2. If the cause is the wait for `load`, fix the test, not the app: change that one `page.goto` so it does not wait for `load`, with a comment saying why.
3. Keep the hold exactly as it is, and add one assertion that the held request was asked for, and not released, when the dialog opens.
4. Check the other browser tests for the same pattern.
5. Prove the fix with repeats on both projects and with the whole file once on each.
6. Append "Pull request 32, round 2" to `evidence.md`.
7. Change no application file.

**Decision (orchestrator's ruling, 2026-12-14; Claude's, accepted on Kevin's instruction), replacing the `goto` change:** that change does not work, because on WebKit the held request also stops the page rendering frames. Instead, in the test only:
- Hold the app's session read (`GET /api/v1/session`) until the window's `load` event, so the sign-in code is always asked for, and held, after `load`.
- Add the assertion that the code was asked for and is held as the dialog opens.
- Keep every existing assertion and the hold, with a comment naming the WebKit behaviour.

Also: the same proof, plus a few runs with `load` held open on purpose in a scratch copy; and an entry about the application behaviour in `deferred-work.md` (source "story 1.21 pull request 32 round 2"). No change under `site-studio/src`.

</frozen-after-approval>

## Implementation Notes

- **Route:** one-shot. It stopped once at Ask First, when the allowed fix failed; the orchestrator's ruling resumed it. No sprint-status sync (`story_key` unset: a fix spec).
- **Who wrote what:** the build session (Opus 5.5) wrote everything. No code-writing subagent was used.
- **Cause (proven by scratch runs, never committed).** An image added at DOMContentLoaded and delayed 4 s kept `load` pending, so the app asked for the held chunk before `load`.
  - **webkit-iphone, default `goto`:** 3 of 3 failed with `page.goto: Timeout 20000ms exceeded`.
  - **webkit-iphone, `waitUntil: "commit"`:** 3 of 3 failed. `goto` returned, but the next click waited 150 s on "visible, enabled and stable".
  - **webkit-iphone, probe:** no `requestAnimationFrame` in 3 s while the chunk was held (`readyState` `interactive`); frames ran once it was released (`complete`).
  - **chromium:** 3 of 3 passed; `load` fired at about 4.2 s with the chunk held.
- **The fix,** in `session-in-place.spec.mjs`, in this test only:
  - A route on `pathIs(SESSION_PATH)` holds GETs until `page.waitForEvent("load")`, then falls back, with `.catch` as the chunk route has.
  - Counters `chunkAsked` and `chunkAskedBeforeLoad` (the latter set from a `page.once("load")` flag).
  - Two assertions as the dialog opens: the code was asked for (`> 0`), and none of it was asked for before `load` (`0`).
  - A comment saying why, and noting the app's 5 s limit on the session read (`STATE_TIMEOUT_MS`).
  - The hold and every existing assertion are unchanged.
- **Other tests:** none holds a script or stylesheet across a `goto`. The others abort the request, or hold it only after the page has loaded.
- **Preload history:** `293c007` (story 1.6 spec 7a1, 2026-11-27), an ancestor of the story's base `8edcf38`.

## Review Triage Log

One reviewer on Opus 5.5 (`model: opus`, effort `medium` set at launch). It read the diff, the helpers and `src`, and ran no tests.

- **Title still proven, hold unchanged, no assertion removed or loosened:** confirmed, no change.
- **The first added assertion `chunkReleased === 0` was true by construction** (medium, patch): replaced by `chunkAskedBeforeLoad === 0`, which tests what the gate is for.
- **The app's session read times out after 5 s** (`setupState.js:20`, `:119`), so the gate relies on `load` coming within that time (low, patch): checked and real; stated in the comment. Normally `load` comes long before.
- **`route.fallback()` without `.catch`** (low, patch): `.catch(() => {})` added, as on the chunk route.
- **The comment read as an app change and stated the WebKit behaviour as general** (low, patch): now says the test holds the read, and "under Playwright's WebKit (the iPhone profile)".
- **Route precedence, later session reads, the `load` promise:** confirmed correct, no change.
- **The spec's Intent disagreed with the change** (low, patch): the ruling is recorded as a decision in the Intent.
- **Scratch file in the worktree:** false. It was deleted before the commit, and `git status` shows it gone.
