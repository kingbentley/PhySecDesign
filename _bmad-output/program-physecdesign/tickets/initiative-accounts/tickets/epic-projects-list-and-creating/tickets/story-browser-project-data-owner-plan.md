---
ticket: 2
title: "Story 1.7, spec 2: The browser project data's owner"
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'dispatch'
baseline_revision: 'fa6ed6376d5ee762c01e749b3ba49dbf65596652'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md'
---

> Builds to D-4 once ruled. Any time before spec 4. Takes the rows `deferred-intake.md` routes to spec 2 (module side).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The prototype's draft and review owner keys belong to whoever used the browser last; nothing says whose they are.

**Approach:** An `owner` key in the existing `drafts` store; `claimProjectData(accountId)` that clears another account's or nobody's data in one transaction; writes and reads checked against the owner. Covers CAP-4 (module side).

## Boundaries & Constraints

**Always:**
- `claimProjectData({ accountId, indexedDB, storage })` in `src/projectStorage.js` (or a new `src/projectDataOwner.js` it imports): the database opened at version 2 (an upgrade adding nothing else, D-4); one read-write transaction on `drafts`: read `owner`; same account changes nothing there; otherwise delete `current` and put `owner`. Then, on every claim whatever the owner was, remove every `localStorage` key starting `physec-review-owner:` (collect keys first, then remove). Resolves `{ cleared }` (whether a draft or owner changed). With `indexedDB` undefined it sweeps the keys and resolves. Rejects on an open that fails (`{ reason: "blocked" }` when blocked, else `{ reason: "failed" }`), a transaction failure or a `localStorage` that throws; never resolves as if cleared when it was not.
- The adapter takes an optional `accountId`: with one, `write` reads `owner` in its own read-write transaction and aborts with a recognisable error when it differs (nothing written); `read` returns null when it differs. Without one: when `owner` is set, `read` returns null and `write` is refused; when none is set (the Sites package's own origin), today's behaviour exactly. Every open uses version 2.
- `useProjectStore(initial, { accountId })` (or an equivalent argument) passes it on; `App.jsx` passes `account?.accountId ?? null`. The refused write shows the existing "Local save failed…" error.
- `normalizeProject` untouched; `src/reviewClient.js` untouched.

**Ask First:** any change to `main.jsx` or `reviewClient.js`.

**Never:** server files, browser tests, `main.jsx`; pending-input keys (`site-survey-design:pending:`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| First claim | draft, no owner, review keys | draft and review keys gone, owner = A | N/A |
| Same account | owner A, draft | nothing changes | N/A |
| Other account | owner A, draft; claim B | draft gone, owner B, review keys gone; other `localStorage` keys kept | N/A |
| Stale write | owner B; A's adapter writes | nothing written | refused |
| Stale read | owner B; A's adapter reads | null | N/A |
| Failing store | IndexedDB open fails; blocked; `localStorage` throws | the claim rejects with its reason | rejected |
| Retry after a throw | `localStorage` throws once after owner B committed; claim again | no review key left | N/A |
| Stale review key | owner B; a review key written afterwards; claim B again | the key gone | N/A |
| No IndexedDB | `indexedDB` undefined | keys swept, resolves | N/A |
| Version 1 code | a version 1 connection open when a claim opens version 2 | the old connection closed; a version 1 re-open fails | N/A |
| No account, owned store | owner set; adapter without an account id | read null; write refused | refused |
| Sites package | no account id | read and write as today | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/projectStorage.js`, `src/reviewClient.js` (the key prefix), `src/App.jsx` 68.
- `site-studio/tests/project-storage.test.mjs` (existing, adapter fakes).

## Tasks & Acceptance

**Execution:**
- [x] `tests/project-data-owner.test.mjs` (new) — written first and seen failing, with an in-memory IndexedDB fake (as the existing tests inject adapters) or `fake-indexeddb` only if already a dependency (do not add one).
- [x] `src/projectStorage.js` (and the new module if used), `src/App.jsx` (the argument only).

**Acceptance Criteria** (titles recorded after the arrow):
- Supporting 6: another account's or nobody's draft and review keys are cleared in the claim, the same account's kept. → Test: "a first claim clears an unowned draft and every review owner key, and records the owner"; "the same account claiming again keeps its draft"; "another account claiming clears the draft and the review keys and becomes the owner"; "a review key written after a claim is removed by the same account claiming again"; "with no IndexedDB the claim sweeps the review keys and resolves"; "a claim closes a version 1 connection, and version 1 code cannot open the store again"
- Supporting 6: a write or read by an account that is no longer the owner changes and returns nothing. → Test: "an adapter of an account that is no longer the owner writes nothing and reads nothing"; "without an account id, an owned store reads nothing and refuses writes"; "the owner reads and writes its own draft"; "the Sites package (no account id, no owner) reads and writes as before, at version 2"
- A failing IndexedDB or throwing `localStorage` rejects the claim. → Test: "an IndexedDB open that fails rejects the claim and sweeps nothing"; "an IndexedDB open blocked by another tab rejects the claim as blocked"; "a claim rejected as blocked whose open later succeeds changes nothing and leaves no connection open"; "a failing transaction rejects the claim and changes nothing"; "a localStorage that throws rejects the claim, and claiming again leaves no review key"; "a localStorage whose reads throw rejects the claim"
- The existing `project-storage.test.mjs` passes unchanged. → Test: all nine existing tests in `tests/project-storage.test.mjs`, file unchanged

**Deliberate breakages** (each seen failing): the owner not compared in `write`; review keys left; the claim resolving after a storage throw.

Seen failing in `tests/project-data-owner.test.mjs`, each breakage applied alone and reverted:
- Owner not compared in `write` (2 failed): "an adapter of an account that is no longer the owner writes nothing and reads nothing"; "without an account id, an owned store reads nothing and refuses writes".
- Review keys left (5 failed): "a first claim clears an unowned draft and every review owner key, and records the owner"; "another account claiming clears the draft and the review keys and becomes the owner"; "a localStorage that throws rejects the claim, and claiming again leaves no review key"; "a review key written after a claim is removed by the same account claiming again"; "with no IndexedDB the claim sweeps the review keys and resolves".
- Claim resolving after a storage throw (2 failed): "a localStorage that throws rejects the claim, and claiming again leaves no review key"; "a localStorage whose reads throw rejects the claim".
- Added after review: the guard in `claimDraftStore` that closes an open succeeding after the claim was rejected as blocked, removed (1 failed): "a claim rejected as blocked whose open later succeeds changes nothing and leaves no connection open".

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`.

## Done looks like

The module and its unit tests; `App.jsx` changed by one argument; nothing calls the claim yet.

## Review Triage Log

Review 2026-11-30, one round. Layers: Blind Hunter (BH), Edge Case Hunter (EC), Verification Gap (VG), each a fresh subagent on `opus` at medium effort (the session default, not set higher). Implementation subagent: `opus`, medium. Patches went back to the implementation subagent in one message.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| EC1, BH1, VG-other | `App.jsx` passes the account id while nothing claims yet, so a signed-in app reads null and every autosave is refused until spec 4 lands | medium | True on this branch alone: no `owner` is ever written, `ownedHere(undefined)` is false for a real id. The frozen block requires both the argument and "nothing calls the claim yet"; spec 4 wires the claim on the same story branch before any merge | rejected: its fix edits this build's frozen spec; reported to the orchestrator (do not merge or deploy spec 2 without spec 4) |
| EC2 | The adapter keeps the first account id if `account.accountId` changes while `App` stays mounted | false | `main.jsx` keys `<App>` by `account:‹accountId›`, so another account remounts it and builds a new adapter |
| EC3 | Rolled-back pre-1.7 code cannot open a version 2 database | false | The lockout is D-4's ruled purpose (review findings A8, E4); no in-app rollback exists before Epic 9 |
| EC4 | A database above version 2 rejects as a generic `failed` | low | Real but reachable only by running a later build then this one; distinguishing it adds a branch; rejected (low, unlikely, adds complexity) |
| EC5 | A retried claim while a blocked open is still pending queues a second open | low | Both opens complete once the other tab closes; the first closes itself (guard), the second claims normally; nothing is wrong, only redundant; rejected |
| VG1 | No test proves `App.jsx` builds its adapter with the session's account id | medium | No unit or browser test imports `useProjectStore`; spec 4's deliberate breakage "the owner not passed to the store" is where it is caught | defer: dated line in `deferred-work.md`, owner spec 4 |
| VG2, BH6 | The claim's late-success-after-blocked branch never runs in a test (the fake never completes a blocked open) | medium | Confirmed: removing the `if (settled)` guard passed every test | patch: the fake completes a blocked open once blockers close; new test, seen failing with the guard removed |
| BH2 | The criterion says the same account's data is kept, yet the same account's review keys are swept | false | The frozen Always and D-4 sweep review keys at every claim by design (they serve only the development review middleware); "kept" in the criterion is the draft |
| BH3 | `<App>` renders with no account when `session.kind === "none"` in a server build | false | `kind: "none"` is set only when `setup.state === "none"` (`main.jsx` 1146), the build without a server (the Sites package) |
| BH4 | `cleared` is true for a new empty database | false | The frozen block defines `cleared` as "whether a draft or owner changed"; the owner changes |
| BH5 | The record says ten existing tests; the file has nine | low | Confirmed | patch: corrected to nine |
| BH7 | The refused write is not checked at the hook level; the message ends with a trailing space | low | No hook-rendering test harness in `tests/`; the trailing space is invisible; spec 4's browser test checks "Local save failed" on screen; rejected |
| BH8 | A failing owner request makes `read` reject rather than return null | false | A failing transaction should reject; the app shows its existing restore error, as for any failing read |
| BH9 | The diff showed `in-progress` while the file says `in-review`; breakages unrecorded | low | Status: the diff was taken before the status change, not a defect (false). Breakage evidence: confirmed missing | patch: the failing tests for each breakage recorded above |
| BH10 | `fake-indexeddb` not checked; `storage: null` skips the sweep silently; no near-prefix key fixture | low | `fake-indexeddb` is not in `package.json` (checked). `storage: null` is not a caller path (spec 4 passes nothing; the default reads `globalThis.localStorage`, whose throw rejects); rejected. Near-prefix fixture: trivial | patch: `'physec-review-owner'` (no colon) added to the kept keys |

## Build record

- Built 2026-11-30 on the worktree branch `claude/story-1-7-spec-2-4068c5`, cut from `story/1.7` at `fa6ed63`.
- `claimProjectData`, `ProjectDataClaimError`, `ProjectDataOwnerError` and `PROJECT_DATABASE_VERSION` are in `src/projectStorage.js` (no new module). The refused write's error has an empty message, so the app shows the existing "Local save failed. Export your project to keep changes." unchanged. The claim's `reason` (`blocked` or `failed`) is for spec 4 to pick its `wording.md` line; the claim's own messages are not screen text.
- An adapter given an account id refuses to write to a store with no owner recorded: spec 4 must mount `<App>` only after the claim succeeded (D-4 already says so).
- `sprint-status.yaml` was not changed by this spec (outside its files; the orchestrator moves the story).
- Final checks 2026-11-30: `npm run typecheck` exit 0; `npm test` 438 pass, 0 fail (16 in the new file, 9 in project-storage.test.mjs); `npm run build` exit 0 (the existing chunk-size warning only).
- Not run: browser tests and server tests (none asked for). The `App.jsx` argument changes what a signed-in browser test sees until spec 4 lands (no draft restored; "Local save failed" after the first edit); no existing browser test asserts the project's save status, by the verification layer's search, but none was run.
