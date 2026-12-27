---
ticket: 13
title: 'Pull request 14, CodeRabbit review round 3: story 1.6 (my account and sessions)'
type: 'bugfix'
created: '2026-11-29'
status: 'done'
route: 'oneshot'
baseline_revision: 'de89408eca154de7204df91c142a0ca4b8fefd44'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-2-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit reviewed commit `de89408` of pull request 14 (branch `story/1.6`) and left one new line comment, Minor (Security & Privacy), created 2026-11-29T05:38:53Z on `site-studio/server/installation/signInStore.ts` line 1507. Kevin approved fixing it; the orchestrator session passed it on.

**Approach:** Verify the finding against the code, including whether anything a browser holding only a pending cookie can do reaches the sign-out route. Write a failing server test first (pending cookie only, and a malformed session cookie), then fix `endSession` so the pending cookie's row is deleted on that path too, keeping the no-await deciding step, the answer `ended: false`, and the behaviour for a well-formed session cookie unchanged. One Edge Case Hunter review on `opus` at medium effort.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as in rounds 1 and 2. This file is the round's spec, build record and triage log. `sprint-status.yaml` is not touched.
- **Collection.** The one comment is id 4730201335 (`gh api repos/kingbentley/PhySecDesign/pulls/14/comments`, created 2026-11-29T05:38:53Z, on commit `de89408`, a new thread).
- **Remote check.** `origin/story/1.6` was `de89408` before the first edit and again before the commit.
- **CodeRabbit's suggested patch** was not copied; the fix was written against the function's rule that its deciding step holds no `await`.

## Findings

"Holds?" is this round's check against the code at `de89408`.

| # | File and line | Finding | Holds? Evidence | Verdict | What changed, or why not | Proving test |
|---|---|---|---|---|---|---|
| 1 | `server/installation/signInStore.ts:1507` | `endSession` returns at the absent or malformed session-cookie check before it deletes the browser's pending sign-in, so a second step already sent can complete after the sign-out | Yes. The early return came before `presentedPendingHash` and the delete. It is reached from the app: "Back to sign in" with a second step in flight, and the page going then, call `endAbandonedSession` / `endLeftSession` in `src/admin/SignInPage.jsx`, which send the sign-out route while the browser holds only its pending cookie (unless the second step's reply had already stored a session cookie). A second step still in its cryptography when that sign-out ran then decided on a live pending row and wrote a session. | fix | The pending cookie's hash is made before the check; on the early path its row is deleted with one synchronous `DELETE … WHERE token_hash = ?` (as `discardPending` does) and the answer stays `ended: false`. The well-formed path is unchanged apart from the order of its two hash awaits, both before the deciding step. Comments on `endSession` and in the module header updated; a dated note added to D-5's C1 in `decisions.md`, because round 2's amendment said the pending sign-in goes and the code did not always do it. | `session-list-store.test.ts`, "a sign-out from a browser with no well-formed session cookie still cancels its pending sign-in": pending cookie only, and a malformed session cookie beside it (each: `ended: false`, the row gone, the second step then `second_step_expired`, no session); a guard: another browser's pending row stays, and a sign-out with no cookie changes nothing. All three seen failing before the fix (the pending count stayed). |

## Review Triage Log

One layer ran on the uncommitted change, started on `opus` at medium effort on Kevin's instruction:
- **Edge Case Hunter** (diff and project): reported "Claude Opus 5.5 (`claude-opus-5-5`). My reasoning effort is not visible to me directly; from how this run behaved it looks low to medium, so I can't confirm the requested medium."

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| R1 | A second step that decided before the sign-out has already deleted its row and written a session; the early path cannot reach it, and its reply could leave the browser signed in (medium) | partly true | The page aborts the second step's request before it sends the sign-out (`backToSignIn`), so that reply can store a cookie only if its headers had arrived, and then the sign-out carries the cookie and takes the well-formed path, which ends the session. Otherwise the session is held by no cookie and ends at the idle limit. Closing that residue needs the pending hash written on the new session (a new column or tombstone), a design change beyond this finding. | record: D-5's round-3 note reworded to "has not decided when the delete lands", with the residue as a known limit |
| R2 | The no-await rule, the window between the hash await and the delete, the well-formed path | confirmed correct | One synchronous statement after the last await; `secondStep` re-reads the pending row in its own deciding step. | none |
| R3 | The sign-out reply leaves the pending cookie in the browser (low) | true, harmless | Its row is gone, so a later second step answers `second_step_expired`, and the next password step replaces it. Clearing it would change the route's reply, outside this finding. | reject |
| R4 | The pending delete is written in five places; share a helper (low) | true | A refactor across untouched operations. | reject (not this change) |
| R5 | `endSession` never resets `this.work` (low) | true, older | Round 2's E12; diagnostics only. | reject (not this change) |
| R6 | Tests: no interleaved case; no malformed pending cookie (low) | true | — | patch: a test whose deciding clock deletes the row after the second step's awaits (seen failing with the delete taken out); the guard test now also presents a malformed pending cookie, which deletes nothing |
| R7 | Cross-tab: "Back to sign in" in one tab cancels a second step in another, as the well-formed path already did | confirmed correct | Covered by the "Cost, accepted" note on `backToSignIn`. | none |

Tally: 7 findings. Patched 1 (R6). Recorded 1 (R1). Rejected 3 (R3, R4, R5). Confirmed correct 2 (R2, R7). No HALT.

## Build record (2026-11-29)

Files changed: `site-studio/server/installation/signInStore.ts`, `site-studio/server-tests/session-list-store.test.ts`, `decisions.md` (a dated round-3 note under D-5), and this file.

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm test` | 422 passed |
| `npm run test:server` | 756 passed, 46 files (4 new tests in this round) |
| `npm run build` | passes |
| `signin.spec.mjs`, `two-step.spec.mjs`, projects `chromium` and `webkit-iphone`, traces outside the repository | 78 passed (8.9 min) |

Not run: the rest of the browser suite (`session-in-place.spec.mjs`, `session-use.spec.mjs` and `pending-input.spec.mjs` also sign out, but go through the well-formed path, which is unchanged) and anything on Cloudflare. The browser run's web servers logged three "TLS handshake failed: UnknownCA" lines; no test failed.

- **2026-11-29, after commit `e8b1b22`.** The orchestrator's rerun of `npm run typecheck` on `e8b1b22` found TS2445: the interleaved test (R6) reached storage through `i.ctx`, which is protected. The type-check recorded above had run before that test was added and was not repeated. The test now reaches storage as the file's `sql` helper does, through `runInDurableObject`'s `state` argument; no cast, no suppression, no production change. It still fails with the callback's delete removed (the second step then signs in) and passes with it. Type-check exits 0; the counts were rerun.
