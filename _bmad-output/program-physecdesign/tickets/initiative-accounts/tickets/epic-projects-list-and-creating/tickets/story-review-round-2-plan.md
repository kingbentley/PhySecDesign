---
ticket: 7
title: 'Pull request 18, review round 2: story 1.7 (projects list and creating a project)'
type: 'bugfix'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
baseline_revision: 'ba41d2d6289f6782816db3fe0c1f7d92dd4ef1cc'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-review-round-1-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After round 1 (`ba41d2d6289f6782816db3fe0c1f7d92dd4ef1cc`, pushed; CI and Codacy pass), CodeRabbit left three threads open on pull request 18, all about the claim run again after the session-ended dialog: a reply under thread 4747915207 and two new comments, 4748854886 and 4748854894. The orchestrator ruled to fix all three (Claude, accepted on Kevin's instruction, 2026-11-30), the third by amending D-4.

**Approach:** Check each against the code at `ba41d2d`. Fix all three inside `site-studio/src/projectStorage.js`, with `main.jsx` passing on only what is needed and `App.jsx` unchanged; amend D-4 and correct the records that repeat the old rule with dated notes; unit and browser tests for each, each fix's deliberate breakage seen failing. One commit on this round's branch on top of `ba41d2d`; nothing pushed or posted.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as in round 1. `sprint-status.yaml` is not touched.
- **Collection.** `gh api repos/kingbentley/PhySecDesign/pulls/18/comments --paginate`, read-only, on 2026-11-30: the reply 4748790271 under 4747915207, and 4748854886 and 4748854894.
- **How it is done, in `projectStorage.js`.** Claims and stores of one database (by IndexedDB factory and name) now share a small record: `chain`, settled once every claim asked for so far has finished, and `listeners`, the mounted stores. `claimProjectData` runs its claims one after another on `chain` (so `main.jsx`'s own queue is gone: it calls `claimProjectData` at once, which is what lets a write made while the claim is pending see it). An adapter's write awaits `chain` before its transaction and owner check. A claim that completes tells each listener `{ accountId, cleared }`; the adapter's `onClaimed` passes on only its own account's, and `useProjectStore` responds to a cleared one by forgetting its last saved snapshot and raising a counter in the autosave effect's dependencies, so the effect shows "Saving…" and writes the project and revisions, then "Saved locally" only once the write succeeds.
- **Finding 3's record of an owed removal.** A key `review-keys-sweep-owed` in the `drafts` store, written (true) in the transaction that changes the owner; after that transaction the keys are removed, and a second transaction deletes the mark. A claim that finds the mark (an earlier removal failed or was cut off) removes the keys and deletes it, whoever the owner now is. The draft adapter reads only `owner` and `current`, so the extra key changes nothing it does. With no IndexedDB at all there is no owner to compare, and a claim removes the keys as before (recorded in D-4's amendment).
- **A change round 1's closing needed.** Writes now await `chain` before using the connection, so the adapter's `close` (round 1, finding 6) could run before a write already asked for had opened, leaving that write's new connection open (round 1's own unit test caught it). The adapter now opens before waiting, and `close` waits for the transactions under way before closing.
- **Not done as asked: a unit test of the store's status.** The brief asked for a unit test that a clearing claim makes the mounted store write and that its status changes only after. The status lives in the React hook, and the project has no DOM renderer for Node tests (only `react-dom`; this test file adds no dependency). The unit test covers the part below the hook (the store is told of the claim, with `cleared`, for its account only); the status order is proved by the browser test "Back again from the dialog: …", which records every status text and fails when the rewrite is broken.

## Findings

| # | Comment id and file | Source, severity | Finding | Holds? Evidence | Verdict | What changed | Proving tests |
|---|---|---|---|---|---|---|---|
| 1 | 4748790271, reply under 4747915207 (`src/main.jsx:579`) | CodeRabbit (reply) | While a re-claim is pending under the mounted prototype, an autosave is refused and nothing retries it | Yes. The write's owner check ran at once; the other account still owned the data until the claim's transaction. | fix | A write waits for every claim asked for before it, then makes its owner check as before; a write is still refused when, after the claim, the owner is another account. | Unit: "a write asked for while a claim of the page runs waits for it …", "a write asked for while another account claims still waits, and is then refused …", "claims run in the order asked for …". Browser: `project-data.spec.mjs` "Edit during the claim: …" (the claim's open held; the edit shows Saving…, not Save failed, until released; then saved). |
| 2 | 4748854894 (`src/projects/ProjectPage.jsx:100`) | CodeRabbit Major | After a re-claim that cleared the stored draft, the project kept on screen is not written until the next edit, while the status says saved | Yes. `main.jsx` kept only "done" and dropped `cleared`; the autosave effect had no reason to run. | fix | A claim that cleared tells the mounted store for its account (`onClaimed`), which writes its project and revisions without an edit and shows saved only after that write. Supersedes round 1's `deferred-work.md` entry, closed with a dated line. | Unit: "a mounted store is told of a claim for its account …". Browser: "Back again from the dialog: …" (statuses go Saving… then Saved locally; the data holds the drawings; a reload shows them). |
| 3 | 4748854886 (`src/main.jsx:622`) | CodeRabbit Major | Every claim sweeps the `physec-review-owner:` keys, even a same-account claim, and those keys are the only credential to invite, refresh or revoke a review link | Yes (`reviewApi.mjs` checks the owner key's hash; a new key cannot match). | fix (D-4 amended by orchestrator ruling) | The keys are removed only when the data changes owner, with the removal recorded as owed in the same transaction and the record cleared only after the keys are gone; a later claim finishes an owed removal. | Unit: "a review key written after a claim survives the same account claiming again, and another account claiming removes it" and "a localStorage that throws … the next claim by the new owner finishes it". Browser: "Review key: …" and "Session read fails: …" (changed). |

**Finding checked and found partly wrong:** none of the three. One detail of finding 2's comment: it suggests passing `cleared` from `main.jsx` to the store; the store hears it from `projectStorage.js` directly, so `main.jsx` passes nothing new and `App.jsx` is unchanged.

## Existing tests changed

- `tests/project-data-owner.test.mjs` "a localStorage that throws rejects the claim, and claiming again leaves no review key" → "… the removal stays owed, and the next claim by the new owner finishes it (review round 2)": the store now also holds the owed mark after the failed removal, and the test asserts it is cleared once the keys are gone.
- `tests/project-data-owner.test.mjs` "a review key written after a claim is removed by the same account claiming again" → "… survives the same account claiming again, and another account claiming removes it": the old rule, reversed by the amended D-4.
- `browser-tests/project-data.spec.mjs` "Session read fails: …": its last assertion expected the same-account claim to remove the review owner key; it now expects the key kept. Title unchanged.
- `browser-tests/project-data.spec.mjs` "Back again from the dialog: …" (round 1's test): set-up moved into a helper (`endedInTabOne`); it no longer edits after the sign-in, and instead checks the rewrite with no edit, the status order and a reload. Old title: "Back again from the dialog: … the page under the dialog stays, and its edits are saved (D-4; pull request 18, review round 1)".

## Deliberate breakages

Made in `src/projectStorage.js` in the working copy (a copy of the fixed file kept outside the repository and put back after, checked by a count of the markers), built, run, and reverted, then built again. Unit tests run against the same broken file.

- **Finding 1:** the write's wait for the claim chain removed. Unit: "a write asked for while a claim of the page runs waits for it …" and "a write asked for while another account claims still waits …" failed. Browser (chromium): "Edit during the claim: …" failed: "Local save failed" was shown while the claim was held.
- **Finding 2:** the store's response to a claim made to do nothing. Browser (chromium): "Back again from the dialog: …" failed: the status never left "Saved locally" (no rewrite). No unit test covers the hook (see Implementation Notes).
- **Finding 3:** the early return for "no removal owed" disabled, so every claim removed the keys again. Unit: "a review key written after a claim survives the same account claiming again …" failed. Browser (chromium): "Review key: …" failed: the key was gone after SECOND's claim back.
- The first browser run had all three breakages at once; the file is serial, so after "Back again from the dialog" failed the other two did not run. They were run again with only breakages 1 and 3, one at a time, and each failed as above.

## Checks

Run on 2026-11-30 in `site-studio/`, on the final change (the review's two patches included), with the machine heavily loaded.

- `npm run typecheck`: passed. `npm run build`: passed.
- `npm test`: 471 passed, 0 failed (`project-data-owner.test.mjs` 28: 4 new, 2 changed).
- `npm run test:server`: 788 passed, 0 failed (no server file changed).
- Browser, webkit-iphone: `project-page.spec.mjs` 13, `project-data.spec.mjs` 11, `projects.spec.mjs` 25, `session-in-place.spec.mjs` 47; 96 passed.
- Browser, chromium: `project-page.spec.mjs` 13, `projects.spec.mjs` 25, `session-in-place.spec.mjs` 47 passed. `project-data.spec.mjs` failed once on "Claim fails: …": the page showed "The project page could not be loaded" (its code chunk failed to load twice, before any claim ran), and the serial file then skipped its remaining 5 tests. Run again alone, `project-data.spec.mjs` passed 11 of 11. Recorded as unsteady (load on the machine), not caused by this change; the same test passed in webkit-iphone and in this round's earlier chromium run.
- Not run: the whole browser suite (CI runs it). Playwright output went to a folder outside the repository.

## Drafted replies

- **Thread 4747915207 (reply to 4748790271):** Fixed: a draft write now waits for any claim this page has asked for before its owner check, so an autosave made while the claim back is pending is saved once the claim records the owner; a write is still refused when, after the claim, the owner is another account. A browser test holds the claim and edits meanwhile.
- **4748854894:** Fixed: a claim that cleared the stored draft now tells the mounted store for that account, which writes its project and revisions without another edit and shows saved only after that write succeeds. A browser test checks the status order and that a reload shows the drawings.
- **4748854886:** Fixed, with the rule amended: the review owner keys are now removed only when the browser's project data changes owner, and survive a claim by the current owner. The transaction that changes the owner records that a removal is owed, and that record is cleared only after the keys are removed, so a later claim finishes a removal that failed. Accepted limit: a key a stale tab writes after a claim stays until the data next changes owner; this affects only the local development server.

## Review Triage Log

Review layer: Blind Hunter only, run as a subagent on `opus` at medium effort, on the uncommitted change (floor 7). It read the files while the deliberate breakages were in the working copy. Verdicts:

- Writes do not wait for the claim chain; the review keys are removed at every claim; `BROKEN` markers in the source — `false`: those were the round's own deliberate breakages, in place while the reviewer read; the fixed file was put back after the run (marker count 0) and rebuilt.
- A store showing "Local save failed" is not saved again by a claim that clears nothing — `low`, patched: the store also writes again when its last save did not land (`lastSaved` is null from a save's start until it succeeds).
- No guard against a claim that never settles — `low`, rejected and recorded as a limit here: a browser's open always ends in success, error or blocked (a blocked claim is refused, and Try again is offered); only the test's deliberate hold keeps one open.
- `close()`'s new waiting has no unit test — `false`: round 1's "closing the adapter … a write already on its way … still lands" covers it, and failed until `close` waited for transactions under way.
- No test of an owed removal finished by a third account, or of the mark's own deletion failing — `low`, rejected: the owed path is one branch, covered by the failed-removal test; a third account's claim takes the same branch.
- The "Review key" test read an account id from a hard-coded server — `low`, patched: it uses the origin the set-up returns.
- `SPEC.md`'s limit and `decisions.md`'s summary keep the old wording beside the dated notes — `false` as defects: both are frozen records, corrected by dated notes as the brief directs.

**Accepted limit, recorded:** a claim whose IndexedDB open never ends would hold later writes on "Saving…"; no browser leaves an open without an outcome.
