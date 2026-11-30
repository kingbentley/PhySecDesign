---
title: "Story 1.7, spec 2: The browser project data's owner"
type: 'feature'
created: '2026-11-30'
status: 'draft'
route: 'dispatch'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/brownfield.md'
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
- [ ] `tests/project-data-owner.test.mjs` (new) — written first and seen failing, with an in-memory IndexedDB fake (as the existing tests inject adapters) or `fake-indexeddb` only if already a dependency (do not add one).
- [ ] `src/projectStorage.js` (and the new module if used), `src/App.jsx` (the argument only).

**Acceptance Criteria** (titles recorded after the arrow):
- Supporting 6: another account's or nobody's draft and review keys are cleared in the claim, the same account's kept. → Test:
- Supporting 6: a write or read by an account that is no longer the owner changes and returns nothing. → Test:
- A failing IndexedDB or throwing `localStorage` rejects the claim. → Test:
- The existing `project-storage.test.mjs` passes unchanged. → Test:

**Deliberate breakages** (each seen failing): the owner not compared in `write`; review keys left; the claim resolving after a storage throw.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`.

## Done looks like

The module and its unit tests; `App.jsx` changed by one argument; nothing calls the claim yet.
