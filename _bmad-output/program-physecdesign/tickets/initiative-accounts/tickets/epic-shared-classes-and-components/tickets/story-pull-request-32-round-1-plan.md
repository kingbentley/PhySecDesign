---
ticket: 12
title: 'Story 1.21: pull request 32, round 1'
type: 'chore'
created: '2026-12-14'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit's first review of pull request 32 (`fc9d850`) left two minor findings. `class-map.md` section 4's table has a five-column header over rows of six cells, so the last cell does not render. And the "Focus:" bullet of `site-studio/AGENTS.md` calls `ui-focus-target` "the 4 px ring" and says alerts the app focuses keep the 2 px ring, which is untrue of the user detail alert; that wording led CodeRabbit to ask for `UserDetail.jsx` line 108 to take `ui-focus-ring`.

**Approach:** Apply the orchestrator's rulings of 2026-12-14 (the first Claude's, accepted on Kevin's instruction; the second approved by Kevin): give section 4's header and separator six columns named for their cells and correct the sentence above the table to match, changing nothing else in that frozen file; reword only the first sentence of the "Focus:" bullet so it is exact against `components.css` and `class-map.md` section 6; decline the second finding (`UserDetail.jsx` keeps `ui-focus-target`, no application file changes); append "Pull request 32, round 1" to `evidence.md`. Nothing a user sees changes.

</frozen-after-approval>

## Implementation Notes

- **Route:** one-shot. No intent gaps, nothing irreversible, three documents. No sprint-status sync (`story_key` unset: a fix spec).
- **Who wrote what:** the build session (Opus 5.5) wrote everything; no code-writing subagent.
- **Files:** `class-map.md` (the sentence above section 4's table, its header and separator: 3 lines), `site-studio/AGENTS.md` (the first sentence of the "Focus:" bullet), `evidence.md` (new final section), `.memlog.md` (one line). All 135 data rows already had six cells.
- **Facts checked before writing:** `components.css` 58-60 and `tokens.css` 72-74 (a 2 px ring at 2 px or 4 px); section 6's List B; the only alert carrying `ui-focus-target` is `UserDetail.jsx` 108; the seven `Message` alerts carry `ui-focus-ring` and each page focuses its own. The ruling's "some alerts" is in fact one alert, and the wording says so. No test pins the sentence (`tests/`, `qa/`, `browser-tests/`, the spec folder's tools searched).
- **Departure from the workflow's review layer:** the brief named one reviewer with a set scope in place of the Blind Hunter, so that is what ran; and `deferred-work.md` is outside this round's allowed files, so the one deferral is in the round's report, not there.
- **Surprise:** none. Every edit was made byte-wise to keep the files' CRLF endings.

## Review Triage Log

One reviewer on Opus 5.5 (`model: opus`, effort `medium` set at launch; it could not see its effort): checked the table's cells by script and the sentence against `components.css`, `tokens.css`, section 6, `Message.jsx` and `src`.

- Table: six cells on all 137 rows, headings match their cells, sentence correct, nothing else changed (confirmed, no change).
- Sentence: ring sizes, List B kinds, the seven `Message` alerts and the one `ui-focus-target` alert all true (confirmed, no change).
- "the sign-out warning's heading and one alert" could read as an alert of the warning (low, patch): now "the sign-out warning's heading, and one alert: the user detail's line".
- "had the ring drawn 4 px out" is 3 px for the sign-out heading inside `.account-panel` (low, reject): the bullet's next sentence names that exception.
- `evidence.md` quoted the base rule as if it were the whole rule (low, patch): now says it is one selector of the list.
- `evidence.md` said "results below" with none (low, patch): results written.
- Section 6's List B heading and the `components.css` comment (line 55-56) still say "the 4 px ring" (low, defer): out of this round's files (a frozen document and an application file); recorded in the round's report for the orchestrator.
- CI run 49277899761 not checked by the reviewer (no change): the build session read it with `gh pr checks 32` (all pass, head `fc9d850`).
