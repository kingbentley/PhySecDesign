---
epic: epic-buildings-and-floors
date: 2027-01-02
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: buildings and floors on the server, with guarded deletion (version 6 story 2.6, SCRUM-85)

The verdict holds on the condition that CI passes whole, browser tests in Chromium and WebKit included, on the commit that is merged. No such run is known for a26354d.

## Epic summary

| Ticket | Status | Requirements | Commits | Separate review |
| --- | --- | --- | --- | --- |
| 1 Every floor is read by itself (SCRUM-455) | done | E06-REQ-01 to 09 | `a143b90`, `5b8fdb8` | one: two low |
| 2 The page loads a floor when it is first needed (SCRUM-456) | done | E06-REQ-10 to 30 | `09cf65e`, `36bac09` | one: one medium, six low |
| 3 A deleted floor takes nothing with it that someone has not saved (SCRUM-457) | done | E06-REQ-31 to 49 | `0045685`, `c166d97`, `a582900` | two and a recheck: one high, then two medium |
| 4 I delete an empty floor or building, and see what stands in the way (SCRUM-458) | done | E06-REQ-50 to 60 | `f09617d` | none, as its ticket says |
| 5 Unsaved work on a deleted floor can be added again, and the whole is described (SCRUM-459) | done | E06-REQ-61 to 68 | `15ae479`, `d03ba94` | one: one medium, four low |
| The whole story | | | `a26354d` | one: one medium, six low |

No pending tickets. Sources: the epic, its five result files with their reviews, the git log `eab60cb..a26354d`, `deferred-work.md`, `accepted-limits.md`, `REVIEW.md`, `TESTING.md`, both `AGENTS.md` files, and what the orchestrating session reported. No test was run for this file.

## Worth keeping

- **One line of requests, decided before the build** (the epic's Notes). A check or a reading of a floor, never both, so no news has to be kept for a floor that is being read. The separate review of part 2 tried to bring a deleted item back through it and found no way.
- **Reviewing the fixes again where data is kept** (the rule in `AGENTS.md`). The second review of part 3 found two medium faults (M1, M2) after the first had been answered in full.
- **Asking what the mechanism is for after the second review.** Part 3 weighed three ways and took out what both faults rested on, a step that relied on state that another step had cleared (rulings 14 and 15). The recheck had no finding.
- **Random runs with ten times the seeds, once.** In part 5 they found a fault of the app that was older than the part (seed 672, ruling 39).
- **Two people at random in the real page.** Three runs of 10, 6 and 5 minutes, with connections cut and floors added and deleted: 469 cameras placed, 469 stored once, and both pages equal to the store. Nothing wrong was found, which the runs on the queue alone cannot show of the page.
- **Looking at the page.** The walk found buttons with their texts cut off (part 5, W1). No test had measured them.

## What did not go well

- **What was written down as not tried was where the faults were.** Part 4's "Not checked" names "another floor chosen while it is out" and "a prepared report over the person's own deletion". The review of the whole story found its medium fault (M1) at the first and L1 beside the second. Both could be tried in the browser that was there.
- **Things taken away while work on them went on.** The gravest faults of part 3, and one that part 5 found in its code, have this one form: an open comparison took the floor away (F1), a request went on for an entry that was gone (M1), a typed name went with its floor (M2), a drawing's place outlived its building (ruling 38). The list of every place that takes an entry out was made only with the fixes of the second review; the recheck then found no more.
- **The random runs did not reach these faults at first.** They opened no comparison until the first review (F4). With M1 or M2 put back they passed, as tried in part 3 and not again since; unit tests guard those two.
- **Three least numbers of 1.** `TESTING.md` asks that the situation come up often. Two in part 3 and one in part 4 are met once to three times in a run; with other seeds the runs fail on the count alone (part 5, "Random runs with ten times the seeds").
- **CI was cancelled at its 20 minutes** with no test failed. The server tests had grown from 13 to 17 minutes. The limit is 40 since `15ae479`.

## Environment improvements (applied 2027-01-02)

Proposed with this file, as the skill changes no other file in a run without a person; approved by the product owner and applied on 2027-01-02, as the first commit of story 2.7's branch. The shared helper of item 3 is `site-studio/browser-tests/whole-buttons.mjs`. In order of worth, with the text to add:

1. **`REVIEW.md`, a new question.** Would have found part 4's M1 and L1 before the review of the whole story.

   > **Is "Not checked" a list of what to try first?** Read the end of the result file before the code. Each line that can be tried here, by a test or by hand, is tried by the builder before the part is done, or else by the reviewer before anything else. What stays is what needs something that is not here: another browser, a real phone, an account.
   >
   > *Found in story 2.6: whole-story review, M1 and L1, both named as not checked by story 4.*

2. **`REVIEW.md`, "Does the table of states say what comes late, twice or never?"** (tighten). Would likely have saved the second round of part 3.

   > Where something can be taken away (an entry, a floor, a window), list every place that takes it away and every wait in which that can happen, and say of each what becomes of the work under way and of what the person typed.
   >
   > *Story 2.6: story 3, F1, M1 and M2; story 5, ruling 38.*

3. **`site-studio/TESTING.md`, "When you add something"** (add), with the check moved to where every test can use it: `expectWholeButtons` of `browser-tests/project-floor-again.spec.mjs` goes into a shared helper. Would have found W1 before the walk.

   > A window or a row with buttons is measured at 1280 and 375 with the longest names it can hold (80 letters): `expectWholeButtons`. `scrollWidth` does not see a row that runs out to the left.

Left out:

- **The least numbers of 1:** the rule is written; it was not followed. See the follow-ups.
- **The time limit of CI:** done, with its reason beside it in `test.yml`.
- **`AGENTS.md`:** nothing. Its rules on second reviews and on several faults of one cause both did their work here.
- **A separate review for every part that deletes:** the product owner's rule leaves it to the ticket, and the review of the whole story found part 4's faults before the merge. One case does not show that the rule is wrong.

## Optional code follow-ups

- `src/sync/saveQueue.js` has grown from about 1,650 to 2,120 lines. The entry in `deferred-work.md` on its size is owned by "the next story that changes how `saveQueue.js` keeps data", which this story was weighed not to be; an owner by number would be firmer.
- Change the mix of steps in the deletion runs, so that a deletion learned from a reading, a first floor that the store no longer has, and a freed name each come up often.

## Verdict

**Accepted with open items.** Every requirement is marked met in a result file, the findings of the review of the whole story are closed, and no open entry of `deferred-work.md` is owned by story 2.6.

Open items:

- CI whole on the last commit (C18): the condition of the merge.
- "A project filled to 10 MB on each of several floors opens, and each of those floors opens" was first shown in the browser with the page of part 1, which read every floor as it opened. It was done again with the finished page before the merge: three floors of 9.7 MB, each opened by choosing it (the walk, in part 5's result file). `deferred-work.md` has the feel of such a floor with story 2.11.
- Not verified anywhere: a real phone, a finger, a real screen reader, Cloudflare. WebKit: CI alone.

## Assumptions

- Known from the orchestrating session alone: the time the server tests take, and that the cut texts were first seen in the walk. The random runs of two people are in the walk's record, in part 5's result file.
- The improvements were text and not tried when this was written.
- The product owner has made none of these choices. Nothing here changes a standing rule.

## After the first full run of CI

Three of the story's new browser tests failed in `webkit-iphone`, each time, and no other test of the run did: one in `delete-floor.spec.mjs` and two in `project-floors.spec.mjs`. The page was right; the tests looked for the list or the properties where a phone had put them away. All three fail the same way in Chromium at a phone's size, which nobody had run. `site-studio/TESTING.md` now says how.
