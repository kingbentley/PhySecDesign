---
title: 'Story 1.19: whole-story review fixes'
type: 'bugfix'
created: '2026-12-22'
status: 'done'
route: 'oneshot'
baseline_commit: '5af2d94'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The whole-story review of story 1.19 (2026-12-22, on `d628eb0`) found nothing that lets a token do what it may not, and kept 15 findings: 2 medium and 13 low. Nine are to be fixed before the pull request, and three needed a ruling.

**Approach:** The product owner's rulings of 2026-12-22 (`decisions.md`, "Rulings made during the builds") and the report's fixes, in one commit, tests first.

- **1.** Before set-up, a request with a token to a gated route answers `agent_access_off`, not 500: `AgentAccessStore.enabled()` reads its own row alone, and the gate asks it.
- **2.** In `access-tokens.spec.mjs`, a test's body has a limit well below the test's own, so the page is always left before Playwright takes its snapshot. The comment there becomes true.
- **3.** One server test of the limit on tokens not accepted, with the address as a self-hosted server gets it.
- **4, 5, 7.** Create token panel: a click leaves the token selected in WebKit too; a second Copy is announced, a repeated failure is not; an address that changes starts afresh; Done gets focus when the closing question goes with focus in it.
- **6.** A user's detail: a failed Read again keeps the line's `noAnswer` mark, so that a later good read takes the line away.
- **8.** Two browser tests read what they check at the right time (`token-list-helpers.mjs`, `email.spec.mjs`).
- **9.** The untrue comment in `settingsClient.js` goes, `evidence.md` is corrected, and the three approved README texts are written.
- **10 (question 1).** `needs_a_person` reads "This needs a person. Someone with the right access can do it in Site Survey Design."
- **11 (question 2).** The entries for a token's creation, end, expiry and shortening also store the token's id, shown nowhere. Entries without one still read back.
- **12 (question 3).** Row 57 of `wording.md` speaks of the page alone.
- **Out:** findings 13 to 15, what the report rejected, `deferred-work.md`, `accepted-limits.md`, `sprint-status.yaml`, Jira, and any other text a person reads.

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route. The brief named `bmad-quick-dev`, which BMAD 6.12.4 does not have; earlier rounds used the same equivalent. The workflow's snapshot already rendered in the main checkout was read, so nothing was written there. `sprint-status.yaml` is out of scope and was not touched.
- **Who wrote what:** one implementer for the server half and one for the pages and browser tests, and three reviewers, all on `opus` at high effort (the product owner's instruction); each one's own record shows `claude-opus-5-6` at `high` in every entry. The building session wrote the records, the README texts and the changes after the review, and read every diff.
- **Finding 1:** `enabled()` and `group()` share one private read of the row. Test: "Before set-up: agent_access_off for a well-formed and a malformed token…" (`token-gate.test.ts`), which failed with `internal_error` first.
- **Finding 2:** the body has 110 s and leaving the page 10 s, of the test's 150 s; then the page is closed, which covers a page that cannot be left. Shown with a throwaway test outside the repository and a made-up value: with a hanging `evaluate` the value stood in `error-context.md` before, and not after, in both projects.
- **Finding 3:** test "Self-hosted, the connection's own address counts…" (`token-rates.test.ts`). It passes on the code as it was. With the address read from a rebuilt request it failed, and the file's other 23 tests passed; the change was undone.
- **Findings 4, 5 and 7:** four tests in `access-tokens.spec.mjs`: "A click or a tap on the new token…" (failed in WebKit only, as expected), "A second Copy…", "An address that changes while the panel is open…" and "A copy accepted under the closing question…" (each failed in both projects first). "A repeated failure is not announced again" holds where the browser has no clipboard at all, as in Settings; one that refuses is asked each time, and its refusal is announced each time.
- **Finding 6:** the mark is kept by every line that takes the no-answer line's place, a refusal's too. Two tests in `user-tokens.spec.mjs`, "Revoke, no answer, landed, then a Read again that fails / is refused, then Save name…", failed in both projects first. The line goes when a later read finds the change landed; for one that did not land see E4 below.
- **Finding 8:** neither old failure was made to happen again, so these two changes have no failing run.
- **Finding 9:** by the code, nearly all line numbers in `style-capture.spec.mjs` are old, not only those for Settings and the user detail: they are of `8edcf38`, as that file says. `evidence.md` says so. Row 24 of `acceptance-trace.md` is corrected with `evidence.md`'s.
- **Finding 10:** the README's table describes the refusal in words of its own and does not quote it, so it did not change.
- **Finding 11:** `tokenId`, optional, in the four kinds' details, written at all five places. The Activity page and the export do not show it; the read's reply carries it in `detail`, as it carries `via.tokenId`. Tests: "Tokens of one name are told apart by the id in each entry…" (`access-tokens-ending.test.ts`); "The read finds a person's token entries…" and "An entry written before the token's id was stored reads back as its kind, for each of the four" (`access-tokens-store.test.ts`); two in `activity-describe.test.mjs`. An older release would read an entry with an id as kind `unknown`, as it does any detail it does not know.

## Runs

From `site-studio/`, on the Windows workstation, on the tree of this commit but where said.

| Command | Result |
|---|---|
| `npm ci` | exit 0 |
| `npm run typecheck`; `npm test`; `npm run build`; `npm run smoke:selfhost` | all exit 0; 1,696 unit tests passed, 0 failed |
| `npm run test:server`, whole | 113 files: 112 passed, 1 failed; 2,445 tests: 2,436 passed, 3 failed, 6 skipped. The three are in `email-job.test.ts` and stopped in their set-up ("the service accepted the set-up's test message"), as in build 14; the page implementer was still at work on the same machine. No file of the server, `shared/` or the server tests changed after this run |
| `email-job.test.ts`, alone | 70 passed |
| `access-tokens`, `user-tokens`, `settings-agent-access`, each project | 30, 18 and 24 passed in each. Afterwards one test of `access-tokens` was extended and run alone (2 passed), and only comments changed |
| `email`, `user-detail`, `user-detail-security`, `activity-agents`, `account` | `chromium` 122 passed; `webkit-iphone` 121 passed, 1 skipped |

An earlier run of five tests of `email.spec.mjs` in WebKit had 1 failure and 1 test not run: the local server stopped when Windows refused it a write to its registry file. They passed when run again, and in the run above.

Not run: the whole browser suite, Linux, CI, Cloudflare, a real email service, `smoke:selfhost-address`, `smoke:selfhost-email`, a request with a token before set-up on the self-hosted server, a real phone or Safari, a screen reader.

## Review Triage Log

Three layers on the diff from `5af2d94`: Blind Hunter (B1 to B17, in its order), Edge Case Hunter (E1 to E7), Verification Gap Reviewer (no gap; V1 to V3 are its other findings). No high or medium. The one-shot route asks for the first alone; the other two were added as in this story's builds.

- B1, E2 (low, reject): if an address changes while focus is on its field or Copy button, the new `key` takes the focused element away. It needs the public address to change while a session ends under this open panel. Settings does the same, and the brief asks for the key. Story 2.24, to which `evidence.md` gives the copy button's repeated code, can cure both.
- B2, E1 (false): a second click on the focused field was said to drop the selection. The test was extended with a second click and a second tap: the whole token stays selected in both projects.
- B3 (low, reject): the panel's address fields do not select themselves on a click, as those in Settings do. So since build 10; a refused copy selects the address. With B1.
- B4, E3 (low, reject): a copy by hand while the button's copy waits, which is then refused, turns "Copied." into "Could not copy". So before this change; closing is still allowed, rightly.
- B5, E4, E5, E7, V1 (low, left, for the orchestrator): after a Revoke that did **not** land and a failed Read again, "could not be loaded" stays when another section reads the person, until Read again or the next change. A failed read in any section leaves such a line. So since story 1.10; it takes a lost answer and a failed read, and curing it needs a mark for every failed read with its own focus rule, more than the ruled fix.
- B6 (low, patch): the comment on a line's shape names `noAnswer`.
- B7 (low, reject): a later writer could forget the optional id. A schema for writing beside the one for reading is more than this needs; a test holds each of the five places. An empty id is taken by `via` too, and ids are made by the server.
- B8 (low, patch): row 24 of `acceptance-trace.md`.
- B9, V3 (low, patch): the runs above.
- B10 (low, patch): what `evidence.md` says of its own corrections.
- B11 (low, patch): entry (d) of `evidence.md` says "never arrived or went at once", as the test does.
- B12 (low, reject): no check before set-up in the self-hosted smoke test. The fault was in code that both hosts share, and the server test goes through the router; `evidence.md` says that it was not asked there.
- B13 (low, patch of the comment): after its limit a test's body can go on with requests that do not use the page. The run has failed by then, and nothing it does can bring the token to a record.
- B14 (false): closing a page that is stuck was tried with a script that never ends, in both projects: leaving failed at its limit and the close worked.
- B15 (false): the poll cannot stop in the middle of a scroll: no stylesheet of these pages asks for a smooth one, so focus moves the list in one step.
- B16, E6 (false as to the code): the rule is that of Settings; see findings 4, 5 and 7 above for what the sentence in the Intent means.
- B17 (low, reject): `accountAdminStore.ts` still asks `group().enabled`. It is reached only by a signed-in administrator, so after set-up.
- V2 (maybe-false, low, for the orchestrator): the link fields of the invite panel and the reset link panel select themselves on focus without the `onMouseUp` line, so a click in WebKit may drop the selection there too. Older stories' code; a click in WebKit would settle it.

## The orchestrator's verdicts (2026-12-22)

Checked: the report, and the whole diff of `51824d2` in `server/`, `shared/`, `src/`, the README and the two changed test helpers; the other test files by their names and counts only. No string in the form of a token or a hash in the diff. Merged into `story/1.19`, the tree the same as the session's, so no check was run again.

- **Findings 1 to 9 and the three rulings:** accepted as built. The three README texts stand word for word as in `wording.md`.
- **Finding 2 has no permanent test,** and findings 3 and 8 had nothing that failed first on the old code: accepted with the reasons the report gives.
- **The server run's three failures** in `email-job.test.ts` are the known set-up kind; the file alone passed 70 of 70. CI decides for the whole suite.
- **The token's id in the Activity read's reply** (`detail`), shown on no page and in no export: accepted, as an agent's token id is already carried there.
- **Two older low faults, ruled (Claude, accepted on the product owner's instruction, 2026-12-22):** the stale "could not be loaded" line after a Revoke that did not land is deferred to the next story that changes the user's detail; the link fields of the invite and reset link panels that may lose their selection on a click in WebKit are deferred to the next story that changes the reset link panel. Both go to `deferred-work.md`.
- **An older release shows an entry with a token id as an unknown kind after a rollback:** recorded as an accepted limit.
- **The file `nul` made in the main checkout by a mistyped redirect** was deleted by the session; the main checkout shows only its two untracked items, which are not this work's.
- **The small changes made after the session's review were read by no reviewer;** read here in the diff.
- **Not run or not shown,** as the report lists: the whole browser suite, Linux and CI, Cloudflare, the two other self-hosted smoke tests, finding 1's fix on the self-hosted server itself, a real phone, Safari or a screen reader. Why the Email field was once empty is still not explained.
