---
ticket: 8
title: 'Pull request 18, review round 3: story 1.7 (projects list and creating a project)'
type: 'bugfix'
created: '2026-12-01'
status: 'done'
route: 'oneshot'
baseline_revision: '9bbb31f7c2a229ec393e567a1b7db80cb86377ed'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-review-round-2-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After round 2 (`9bbb31f7c2a229ec393e567a1b7db80cb86377ed`, pushed; all 15 checks pass), CodeRabbit left four minor threads open on pull request 18, all on round 2's work: 4749667811, 4749667817, 4749667822 and 4749667826. The orchestrator ruled to fix all four (Claude, accepted on Kevin's instruction, 2026-12-01); no ruling changes.

**Approach:** Check each against the code at `9bbb31f`; fix all four together, each with a test and a deliberate breakage seen failing; `App.jsx`, server and shared files untouched. One commit on this round's branch on top of `9bbb31f`; nothing pushed or posted.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as in rounds 1 and 2. `sprint-status.yaml` is not touched. The machine had been rebooted; `node_modules` was still present in the worktree.
- **Finding 2, the mechanism.** The stores are told of a claim as its owner transaction commits (`claimDraftStore`'s new `committed` callback), before the review keys' removal, so a clear is told whether or not that removal then succeeds. Telling alone was not enough: a claim that fails takes the prototype away on the project page (D-4: a failed claim opens no project), which unmounts the store and cancels its 350 ms autosave timer. So the store writes the project it shows at once on hearing the clear, not through its timer. The write waits for the claim (round 2) and lands once the claim has finished, failed or not, since the clear has already recorded this account as owner. Try again then finishes the owed removal and opens the drawings. The store's save code is now one helper (`write`) shared by the autosave and the claim's write; a claim's write also replaces an autosave still waiting on its timer (whose edit the shown project holds).
- **Finding 4, other swallowed assertions.** The file was searched for every `onClaimed` listener and every assertion inside a callback a dispatcher calls. The only other listener pushes to an array and is asserted after the claims; the new round-3 listeners record into arrays too. Only the accountless listener's `assert.fail` was swallowed. Its test now counts calls across two claims and asserts zero.
- **A count corrected.** Round 2's record gives `project-data-owner.test.mjs` 28 tests; it had 24 (20 after round 1, 4 added in round 2). It now has 27.
- **Limit recorded (review layer).** If, between a claim's two transactions, another tab's claims move the owner away and back to the claiming account, the second transaction still clears a mark the intervening claim set; that removal is then lost only if that claim's own removal also failed. Two claims in other tabs inside a few milliseconds, on the local development server's keys only.

## Findings

| # | Comment id and file | Source, severity | Finding | Holds? Evidence | What changed | Proving tests |
|---|---|---|---|---|---|---|
| 1 | 4749667811 (`review-round-2.md:30`, about `claimDraftStore`) | CodeRabbit Minor | The owed mark is deleted without checking the owner | Yes. The second transaction deleted the mark whoever owned the data. | The second transaction reads the owner and deletes the mark only if it is still the claiming account; otherwise the mark stays for the claim that changed the owner. | Unit: "the owed mark is cleared only while the claiming account is still the owner …" (seen failing with the delete unconditional). |
| 2 | 4749667822 (`src/projectStorage.js:374-379`) | CodeRabbit Minor | A claim that cleared and then failed its key removal tells no store, and the later claim's `cleared: false` is ignored; the workspace shows saved with no draft stored | Yes. Stores were told only when the claim resolved. | Told as the owner transaction commits; the store writes at once on a clear (see Implementation Notes). | Unit: "a claim that cleared the draft is told to the store as its owner transaction commits, even when the removal … then fails" and "a save asked for while hearing the clear waits for the claim, and lands even though the claim fails" (both seen failing when told at completion). Browser: `project-data.spec.mjs` "Sweep fails after the clear: …" (seen failing the same way). |
| 3 | 4749667817 (`browser-tests/project-data.spec.mjs:434`) | CodeRabbit Minor | The "Review key" test reads one second after the claim's open starts, not after it finishes | Yes. | The test counts the closes of IndexedDB connections opened after the sign-in (a claim closes its own as it finishes, after any removal; the prototype's earlier connection is not counted) and reads only once that count rises. No product code changed. | "Review key: …" (round 2's breakage, removal at every claim, seen failing). |
| 4 | 4749667826 (`tests/project-data-owner.test.mjs:467`) | CodeRabbit Minor | The accountless listener's `assert.fail` is swallowed by the dispatcher, so the test cannot fail | Yes (the dispatcher catches listener errors). | The listener counts its calls; zero is asserted after two claims. No other swallowed assertion found (Implementation Notes). | The same test (seen failing with an accountless adapter made to listen). |

On checking the code, none of the four was wrong.

## Deliberate breakages

Each made in `src/projectStorage.js` in the working copy (a copy of the fixed file kept outside the repository and put back after each, checked with `cmp`), run, and reverted. Browser breakages were built and run in chromium one at a time.

- **Finding 1:** the mark deleted whatever the owner. Unit: "the owed mark is cleared only while the claiming account is still the owner …" failed (26 passed, 1 failed).
- **Finding 2:** the stores told only when the claim resolves (as in round 2). Unit: "a claim that cleared the draft is told to the store as its owner transaction commits …" and "a save asked for while hearing the clear waits for the claim …" failed (25 passed, 2 failed). Browser: "Sweep fails after the clear: …" failed: no draft was stored after the failed claim.
- **Finding 3:** round 2's breakage, the keys removed at every claim. Browser: "Review key: …" failed at its retention check, now read after the claim's own connection closes.
- **Finding 4:** an accountless adapter made to listen to every claim. Unit: "a mounted store is told of a claim for its account … and not of another account's" failed (26 passed, 1 failed).

## Checks

Run on 2026-12-01 in `site-studio/`, on the final change (the review's patches included).

- `npm run typecheck`: passed. `npm run build`: passed.
- `npm test`: 474 passed, 0 failed (`project-data-owner.test.mjs` 27: 3 new, 1 changed).
- `npm run test:server`: 788 passed, 0 failed (no server file changed).
- Browser, chromium: `project-page.spec.mjs` 13, `project-data.spec.mjs` 12 (1 new); 25 passed.
- Browser, webkit-iphone: `project-page.spec.mjs` 13, `project-data.spec.mjs` 12; 25 passed.
- An earlier chromium run of `project-data.spec.mjs` on the change before the review's patches also passed 12 of 12. Nothing failed or was retried in any run this round.
- Not run: `projects.spec.mjs` and `session-in-place.spec.mjs` (nothing they exercise changed beyond the store's save path, which `project-data.spec.mjs` covers), and the whole browser suite (CI runs it). Playwright output went to a folder outside the repository.

## Drafted replies

- **4749667811:** Fixed: the second transaction now reads the owner and deletes the owed mark only if the claiming account is still the owner; a mark set by a newer owner's claim stays for that claim. A unit test changes the owner between the two transactions.
- **4749667822:** Fixed: the mounted stores are now told of a claim as its owner transaction commits, before the review keys are removed, and a store whose draft was cleared writes its project at once, so the write is made even when the removal then fails and the page closes the workspace. A browser test makes the removal fail once and checks that the drawings are stored and that Try again opens them.
- **4749667817:** Fixed: the test now waits until the claim's own IndexedDB connection is closed, which happens after any removal of the keys, before reading them; making every claim remove the keys again fails it.
- **4749667826:** Fixed: the listener now counts its calls and the test asserts zero after the claims complete. No other assertion in the file is made inside a listener the dispatcher would swallow.

## Review Triage Log

Review layer: Blind Hunter only, as a subagent on `opus` at medium effort, on the uncommitted change (floor 5). Verdicts:

- An autosave timer still waiting is not cancelled by a claim's write, leaving `lastSaved` null while saved shows — `medium`, patched: the timer is kept in a ref and a claim's write cancels it (its edit is in the project written).
- The save code is duplicated — `low`, patched: one `write` helper.
- `latest` written during render — `low`, patched: recorded in a layout effect.
- The `coordinationFor` comment still said "each claim that completes" — `low`, patched.
- The browser close counter counts every close — `low`, patched: only connections opened after the sign-in are counted.
- The owed-mark test expects account-c's next claim to remove a key written after it became owner — `low`, patched by a comment: the simulated claim's own removal failed, and D-4 as amended has a later claim finish an owed removal, whoever the owner is.
- The "waits for the claim" unit test asserted only that the save landed — `low`, patched: the order (claim settled, then saved) is asserted.
- The "told of the clear" test's comment described a save it did not make from the listener — `low`, patched (comment).
- A failed write after the workspace is gone is silent — `low`, rejected: the page then shows the claim failure, and Try again opens what is stored.
- A clear heard before the load finishes, or after a failed read, is not written — `low`, rejected: a store that has not read the draft must never overwrite it (spec 2's rule); one still loading reads what the claim left.
- The owner changing away and back between the two transactions — `low`, recorded as a limit (Implementation Notes).
- The browser test does not check the owed mark before Try again — `low`, rejected: the unit tests check the mark; the browser test checks what a person sees.
