---
epic: epic-keep-unsaved-edits-through
date: 2026-12-29
verdict: rejected
criteria: declared
headless: true
---

# Retrospective: keep unsaved edits (version 6 story 2.3, SCRUM-51)

The verdict is `rejected` for one reason: no CI run has passed on the present code. See "Verdict".

## Epic summary

All eight tickets are done; none is pending. "T4" is ticket 4. They were built in the order 1, 2, 3, 4, 8, 5, 6, 7, from 2026-12-27 to 2026-12-29. T8 was added on 2026-12-28.

Sources: the epic, the story files and the eight result files, `accepted-limits.md`, `deferred-work.md`, the git log up to `f8a50a6`, pull request 60 with its one CI run (at `90294fe`), `REVIEW.md`, `TESTING.md`, both `AGENTS.md` files, and what the orchestrating session reported. The result files were still being completed as this was written. No test of the app was run for it.

## Worth keeping

- **Taking a mechanism out in place of mending it.** It was done three times. T3 took out the machinery that held a typed value while a text was shown. T8 took out the saver of the names' form: 529 lines added under `src/`, 860 removed, and nothing above medium in its reviews. T7 made one list of four variables.
- **The comparison of old and new for a change that should alter nothing.** T7's first step ran 112,000 orders with no difference, and found a fault of the new code before any commit.
- **A table of states and events in a module without React** (T5 `pageAccount.js`, T6 `sessionFor.js` and `keptOffer.js`, T7 `putBack.js`). It can be read by a reviewer and run at random. It did not prevent every high finding: see improvement 3.
- **Putting faults in.** It showed that random runs in T8 and T5 could not fail for what they claimed.
- **The review of the whole story, and a check of its fixes.** The review found the one high fault left. The check found that the fix had opened a way to lose edits (`02b09a5`).
- **Walking through the running app.** It found a building's name cut to "A..." on a phone (T8) and a button 24 px high (T5).

## What to stop

- **Patching the same mechanism round after round.** T4 records eight readings: the build's review, a separate one, a third to a seventh, and one of the last fixes. The third said that the queue held and the names did not. Two rulings on names followed in the epic's Notes, both now superseded.
- **Quoting the number of random orders as proof.** T7's 26,000 orders had no camera and no route in them. The number says nothing until the run shows what it reached.
- **Calling a failure "of the computer" and running again.** In T8 a test server ended with `EPERM` in three runs, once taking 44 tests with it. It was recorded as the computer's fault. T6 met it again, lost 66 tests, and found the cause in our own set-up (`d9c7df5`).
- **Long browser runs in two browsers for each part, and again for each round of fixes.** T5 and T6 list hundreds of tests in each browser. The one CI run found in 13 minutes what they had not.

## Environment improvements (proposed, none applied)

In order of worth. Each gives its exact text.

### 1. A unit test: every name used in `src/` is declared (add)

**Would have caught:** in T8, `App.jsx` lost the line that declares `working`, and no project page opened. "Neither the type check nor the build sees it in a `.jsx` file" (T8, "Found by the browser runs"). `tsconfig.json` has `checkJs: false` and there is no linter. A browser run found it.

**Tried:** on the present `src/` it passes in 3.5 seconds (158 files, nothing to correct first). In a copy without that line it fails and names each use. It needs no new package, and `npm test` and CI pick it up by its name.

New file `site-studio/tests/undeclared-names.test.mjs`:

```js
// A name that nothing declares passes `npm run typecheck` (it reads no .js or .jsx) and the build, and ends the page as it
// runs. TypeScript reads src/ here and only "Cannot find name" is looked at, no types.
// UNDECLARED_NAMES_ROOT names another site-studio root (a copy of src/), to plant a fault in.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = process.env.UNDECLARED_NAMES_ROOT ?? fileURLToPath(new URL("..", import.meta.url));
/** Cannot find name; the same with a suggestion; no value for a shorthand property. */
const CODES = new Set([2304, 2552, 18004]);

test("every name used in src/ is declared", () => {
  const src = path.join(root, "src");
  const files = readdirSync(src, { recursive: true }).map(String).filter((name) => /\.jsx?$/.test(name)).map((name) => path.join(src, name));
  assert.ok(files.length > 100, `only ${files.length} files found under ${src}`);
  const program = ts.createProgram(files, {
    allowJs: true, checkJs: true, noEmit: true, noResolve: true, strict: false, types: [], jsx: ts.JsxEmit.Preserve,
    target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  });
  const found = files.flatMap((file) => program.getSemanticDiagnostics(program.getSourceFile(file)))
    .filter(({ code }) => CODES.has(code))
    .map(({ file, start, messageText }) => `${path.relative(root, file.fileName)}:${file.getLineAndCharacterOfPosition(start).line + 1} ${ts.flattenDiagnosticMessageText(messageText, " ")}`);
  assert.deepEqual(found, []);
});
```

### 2. `TESTING.md`: a random run shows what it reached (add)

**Would have caught:**

- T5: the walls' identifiers were no UUIDs, so the page read no reply as saved, and nothing that was checked had followed a success.
- T7: the set-up's operation ids were made again by the run's counter, so both cameras and the route never existed (`d79a038`).
- T8: checks ran inside `ask`, where the queue takes a thrown error for a request without an answer.

T7's file did count what it reached ("put back", "left: changed" and so on), but not each kind of item. `project-save-names-random.test.ts` counts nothing.

New section at the end of `site-studio/TESTING.md`:

```md
## Random runs

A random run proves only what it reaches. Each has:

- **A set-up that is checked.** Before the first step, assert that the store holds every item the set-up adds. Give the set-up identifiers that the run's counter cannot make again, and use identifiers of the real form (UUIDs), as the page refuses others without a word.
- **Counts that are checked.** Count each outcome the run is for, each kind of item that was saved, and each reply the page read as saved. At the end assert a least number for each.
- **Checks outside the code under test.** A check that runs inside a callback of the queue or of a state machine only notes what is wrong in a list. The run asserts after each step that the list is empty: thrown inside, it is taken for a lost reply.
- **Faults put in.** Break each promise once and see the run fail. Name in the result file each fault that the run does not catch, with the fixed test that does.

Give the number of orders in a result file only together with the counts.
```

### 3. `REVIEW.md`: does the table of states say what comes late, twice or never? (add)

**Would have caught:** F1 and F2 of the review of the whole story, F5 with them, and the fault in their fix (`02b09a5`). `pageAccount.js` had a table since T5, with 3,000 random orders over it. For a covered page and a sign-out it said "signed out", which left the page covered for the next account. The random orders took the table for the truth, so they could not object. There was no event for a sign-out that is sent and answered later; the fix added it.

New question at the end of `REVIEW.md`:

```md
## Does the table of states say what comes late, twice or never?

Where a page or the server keeps state over several requests, look for a table of its states and events, in a module without React; ask for one where it is missing. Then question the table itself, as random orders only repeat what it says. For each request, are "sent" and "answered" two events, and what may happen in between: a sign-out, a sign-in of the same or another account, a second press? For each cell, what does the person at the page see, and whose work is it? Can every state be left?

*Found in story 2.3: whole-story review, F1, F2 and F5, and the check of their fixes.*
```

### 4. `AGENTS.md`: a second round in the same mechanism stops the patching (add)

**Would have caught:** T4 after its third review, the second to find high faults in how names were kept. The question what the mechanism is for would have come before the two rulings and the fourth to seventh reviews. The answer, saving names as every other edit, is the product owner's decision of 2026-12-28. T3's shown text is a smaller case.

New item in `AGENTS.md`, "Reviews and tests", after the item that begins "High and medium findings are fixed":

```md
- When a second review finds high or medium faults in the same mechanism, do not patch it again. First write down what the mechanism is for, and weigh taking it out: by a change of what the person sees, by using a mechanism that already holds, or by one list or table in place of several. Put a change of what the person sees to the product owner as a choice, with its cost; decide the others and record the ruling.
```

### 5. `TESTING.md` and `AGENTS.md`: fewer local runs, and a repeated fault is ours (change)

**Would have caught:** the `EPERM` in T8 in place of T6; and the test that looked at the list of floors, which a phone hides. That failed in CI (`webkit-iphone`, shard 4, fixed in `8d9c9c0`). It was the third time in this story: three tests in T2 and several in T5 (`98ceac6`) had met the same. It also writes down the product owner's lighter rule of 2026-12-29 on browser runs, which is in neither file.

In `site-studio/TESTING.md`, "What to run", in place of the first and the third item:

```md
- Before each commit: type check, unit tests, and the server and browser test files that the change affects, the browser files in Chromium alone.
- WebKit, and the browser files that the change does not affect, are left to CI. Open the pull request as a draft as soon as the first part is built, so that CI runs on each push. The whole browser suite is not run locally.
```

In the same file, "Browser tests", in place of the item that begins "**A fault of the computer, not of the code:**":

```md
- **A fault of the computer, not of the code:** "database is locked", no network buffers left, or a temporary file of esbuild that cannot be used. Run that file again alone, with nothing else at work. When it passes, name the test and the message in the result file. The same message a second time, in any run or story, is a fault of our test set-up until shown otherwise: find what the servers or runs share before running again.
```

In the same file, "When you add something", a new item:

```md
- A phone hides the project panel and the inspector's fields. A test that looks at the list of buildings and floors calls `showBuildings` first, and one that types in the inspector uses `fillHidden` or opens the field as a person would. Only `webkit-iphone` has a phone's size, so a test without them fails first in CI.
```

In `AGENTS.md`, "Reviews and tests", in place of the item that begins "A story built in several parts", as a draft opens earlier now:

```md
- A story built in several parts also gets one review of the whole by a fresh agent before its pull request is marked ready, for what lies between the parts.
```

## The lighter review rule

`24188a7` wrote the rule of 2026-12-29 into `AGENTS.md`: a separate review by risk, and low findings recorded unless a line or two fixes them. No further text is proposed. Two things to watch:

- T3 (copying) would not clearly have been a part "where data could be lost". Its separate review found that a second press of Copy stranded a half-typed value. The person who refines a ticket should ask whether the part touches what is typed and not yet saved.
- The rule makes the review of the whole story the only separate one for some parts. It should be told which parts had none.

## Optional code follow-ups

- `project-save-names-random.test.ts` has no counts of what it reaches; give it those of improvement 2.
- CI on `develop` failed at `cc27bd1` in one browser job (Chromium, shard 7). The cause was not looked into here.
- Before story 2.4 changes the queue: the entries of "story 2.3, the review of the whole story" in `deferred-work.md`.

## Verdict

**Rejected, until CI passes whole on the last commit.** Every ticket is done and each requirement has evidence in a result file. The program's definition of done (C18) is not met: the only CI run of pull request 60, at `90294fe`, failed in one browser job. Its test was corrected in `8d9c9c0`; that commit and the later ones, with the fixes of the whole-story review and of the pull request's review, have had no run in CI. No person has decided to accept that. When the run passes, nothing found here stands against `accepted-with-open-items`.

Open items that do not stand against it:

- The fix in `02b09a5` has had no reading by another agent (T7, "Review of the whole story"). It changes how the page keeps state, so `AGENTS.md` asks for one.
- Not verified anywhere: a real iPhone or iPad, a screen reader, a real network that drops, a browser other than Chromium and WebKit.

Update (2026-12-29): the one reason is gone. Pull request 60 was merged into `develop` with all 18 checks green on its last commit, `334e065` (merge commit `2897320`). By this section's own words the verdict is then `accepted-with-open-items`; the verdict at the top stays as it was given.

## Assumptions

- That briefs asked for a table and for random runs from T5 on, that local runs took hours, and that the product owner's question led to T8 are known from the orchestrating session alone. The records show the tables, the runs and the decision.
- The part of the lighter rule about WebKit, unaffected files and an early draft is known from the orchestrating session alone.
- Improvement 1 was tried from outside the repository, with the repository's own TypeScript. The other improvements are text and were not tried.
- `rejected` follows the retrospective's own rule for a criterion that is not met and that no person has decided on. It is not a judgement of the work.
