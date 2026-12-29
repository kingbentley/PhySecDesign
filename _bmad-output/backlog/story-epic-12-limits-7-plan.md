---
ticket: "story-epic-12-limits-7"
title: 'Epic 12 limits, round 7: SCRUM-271, 273, 274, 289, 290, 294 and 300'
type: 'bugfix'
created: '2026-12-28'
status: 'done'
route: 'orchestrated'
review_loop_iteration: 5
baseline_revision: 'b1402ae'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Six accepted limits of Epic 12, chosen by the product owner on 2026-12-28.

1. SCRUM-273, story 1.10 row 8: an administrator's change of a person's email clears the failed sign-in counts of the new address and not those of the old one.
2. SCRUM-271, story 1.10 row 4: "Last sign-in" says "Never" also where the installation has no record because the account is older than the record. Say only what is known, without a change to stored data; keep "Never" only where the page can tell that it is true.
3. SCRUM-289, story 1.3 row 15: no test stops server code other than `server/api/gate.ts` and `server/api/router.ts` from reading the raw `Cookie` header.
4. SCRUM-274, story 1.10 row 11: an administrator who loses the role with Administration open is refused only when saving. Tell them as soon as the page knows, keep what they typed readable and able to be copied, offer no control that will be refused, and let the page work again if the role is given back. The page stays until they leave it (story 1.10, D-17). Announce once, move no focus while someone types.
5. SCRUM-294, story 1.5 row 39: when the set-up's code cannot be loaded, the two-step offer continues into the app without a word. Stay on the offer, say so, release the hold, and offer a try that can succeed.
6. Missing browser tests, no change of behaviour: SCRUM-300, story 1.6 row 58 (R7 and R8); SCRUM-294, story 1.5 row 48 (the `afterLast` Tab trap, the invite panel's keydown, focus effects told apart); SCRUM-290, story 1.3 row 24 (200% zoom, the width of Sign out, `signin_busy` and a network failure).

**Approach:** One branch from `develop`, one or more commits for each item with its Jira key first, one pull request into `develop`. Files of story 2.3, built at the same time elsewhere, are not touched. In `site-studio/src/`: `main.jsx`, `App.jsx`, `AccountMenu.jsx`, `account-menu.css`, `FloorManager.jsx`, `SurveyInspector.jsx`, `pageCode.js`, `sessionRead.js`, `sessionChannel.js`, `sync/`, `projects/`, `account/accountClient.js`, `account/twoStepClient.js`, `account/TwoStepRequiredDialog.jsx`, `account/pendingInput.js`, `admin/SignInPage.jsx`, `admin/signInClient.js`, `admin/postJson.js`, `admin/setupState.js`, `admin/membersClient.js`; also `server/installation/signInStore.ts`, `browser-tests/signin.spec.mjs`, `browser-tests/second-step-helpers.mjs`, and manual chapters 06, 07 and 09. In `browser-tests/test-addresses.mjs` only lines for new spec files are added.

</frozen-after-approval>

## Workflows (BMAD 7.3.0)

| Step | Workflow | Model and effort |
|---|---|---|
| Plan | `bmad-agent-dev`, ORCHESTRATE | the session's |
| Build A, items 1, 2 and 3 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Build B, item 4 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Build C, items 5 and 6 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| The builds' own review, once on the three together | `bmad-agent-dev`, review level high: control flow, cross-file, test gaps, contract | Opus 5.6, high |
| Fixes of that review, one writer | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Sweep after those fixes | `bmad-agent-dev`, the high level's gap sweep | Opus 5.6, high |
| Separate review of the whole round, by an agent that wrote none of it | `bmad-code-review`, high depth, all passes by one agent | Opus 5.6, high |
| Fixes of the sweep and the separate review, one writer | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Review of those fixes | `bmad-code-review`, medium depth, the fixes alone | Opus 5.6, high |
| Fixes of that review, and three more looks by the same reviewer, with their fixes | `bmad-agent-dev`, BUILD; `bmad-code-review` | Sonnet 5.6, medium; Opus 5.6, high |

The builds touch different files, so each has its own git worktree and writer.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-28)

1. **Item 1 gives nobody a new way to reset a limit.** Only an administrator can change an email, the change already clears the new address's count, and changing an address away and back clears it today. The network address's count, which limits guessing from one place, is not cleared. An unchanged email still clears nothing.
2. **Item 1, the key of the old address** is made before the deciding step, as the new one's is, because making it waits. The step then checks that the stored email is the one the key was made for; if not, the person was changed meanwhile and the answer is the present `user_changed`.
3. **Item 2: the limit as recorded cannot occur.** The column was made with the table of accounts (story 1.10, D-3), nothing adds it to an older table, and on such a table every sign-in fails (story 1.10 row 5). Every new session writes it. So in any installation that works, no date means that the person has never signed in, and "Never" is true. The words stay; a test holds the reasons in place, and the row is closed as out of date.
4. **Item 3** is a check of the source text with the TypeScript parser, not of a running server: it sees every usual spelling, also in code no test calls, and a copy of all headers. It guards against a mistake, not against a name hidden on purpose. Its lists of allowed places name a file and how many reads it has, so one more read in an allowed file fails too. `server/reviewApi.mjs`, which only the development server runs, is left out.
5. **Item 4, held controls** stay in place, marked unavailable (`aria-disabled`, not `disabled`), so focus is not lost, as the page does for the last administrator. Text fields become read-only, so that their text can be selected and copied. Links stay: they are the way out, and D-17 says what they lead to.
6. **The builds' own review** runs once, at high level, on the three builds together, as in round 6 (its ruling 15). The separate review of the whole round follows it.
7. **Item 4, the words:** "You are no longer an administrator. Nothing on this page can be changed. You can still copy text from the fields." The page does not say that everything typed is still there, because a secret field is emptied as it is sent and a closed invite panel drops its fields.
8. **Item 4, typed text against a refused read.** Story 1.10's D-18 puts the standard user's text in place of a section whose read is refused `administrator_only`. That stays where nothing was entered, and the notice is then not shown as well. A section holding something entered is now kept. Activity's filters, a person chosen in Members and an open Create project form count as entered.
9. **Item 4, Create project is held** also where the installation lets standard users create projects: the notice says that nothing on this page can be changed, and the projects list offers it.
10. **Item 4, the role given back:** the page starts no read while the role is lost. When it returns, each section reads once, without a loading line where it shows something. Activity is the exception: a log already loaded is not read again, so its older pages, focus and place stay; after a dialog that closed while the role was lost it is read in place, and goes back to its newest page. In Members, a change to a row that is answered after the loss takes the old rows away until the return; adding a person has no old row to take away.
11. **Item 4, older lines** that name a control now held ("Reload to check before saving again.") are left: the notice stands over them, and the control works again when the role returns.
12. **Item 5:** the line takes focus, as the other alerts of the two-step pages do. No code loads a stylesheet again, because the set-up's are loaded with the offer; a test of the built files fails if that changes. After a sign-in the set-up's code is loaded with the offer's, so the failure is met on the invitation page.
13. **Item 6** found no fault in the product. Two parts of its rows stay open, both in `signin.spec.mjs`, which story 2.3 changes (`deferred-work.md`).

## Review Triage Log

### The builds' own review, 2026-12-28

Four fresh, read-only reviewers on the whole diff. No high finding. Fixed in one pass, each with a test:

- Reads skipped while the role was lost were never made up when it returned, and a project's members page could stay on "Loading" for good. Medium.
- Members said that the members had been read again when the read was refused. Medium.
- The notice promised that typed text is still there where it can be gone, and could stand beside the standard user's text, telling the person twice. Medium.
- A project just created was dropped from the table when the next read was refused. Low.
- Held fields and choices did not look held; each control repeated the whole notice to a screen reader; Create project's fields had no reason. Low.
- The notice could be put in at the moment a dialog closed, before a screen reader reaches the page. Low.
- Tests: two that WebKit would probably fail, one that waited for nothing, one claim that could not fail, and states of Settings, Activity, Projects and a person's page that no test reached. Medium to low.

Not a fault: a hold said to stay when the offer goes during a load; every host lets it go already.

### The sweep and the separate review, 2026-12-28

No high finding. All real, all fixed together:

- Activity's people were not read again when the role returned, so only "Everyone" could be chosen. Medium, found by both.
- The invite panel kept a project list read as a standard user. Medium.
- A Reload in Settings refused late showed an administrator the standard user's text. Medium, narrow timing, older than this round.
- Create project's description lost a field's error; Members left the old row under a line saying that it was changed; Activity's rows and focus were lost, and pages read twice, when the role returned. Low.
- Untrue comments, one missing sentence in the manual, a test's last check that could not fail, left-overs. Low.

### The review of those fixes, 2026-12-28

`bmad-code-review`, medium depth, by an agent that wrote none of it. Seven findings, all low, six seen in the running page. All fixed:

- The invite panel kept a standard user's project list when the read on the role's return failed.
- Activity: an older page refused late ended without a word; focus was lost from two Try again buttons on the return; a read in place was not made up after a second loss.
- Members: a read begun before a change could put the old row back under the line that says it was changed.
- Ruling 10 said less than the page does, and a comment in a test was wrong.

### The second and third look, 2026-12-28

The same reviewer, `bmad-code-review`, on the fixes of its own findings. The seven hold. Four new ones, all low, all fixed, three seen in the running page:

- A late refusal of an older Activity page took focus from someone typing in the filters.
- On the role's return, a line about an earlier Cancel in Users, or about a created project, went before it could be read.
- Show older entries, pressed while a read in place was out, dropped that read. The button is held meanwhile.
- Two comments.

The third look closed those four and found one more, low, fixed: the line about an unanswered Cancel stayed in Users although a later read showed that the link was gone.

### The pull request, round 1, 2026-12-28

The first CI run passed whole, WebKit included. CodeRabbit's review: seven minor findings, all real, fixed in one commit by `bmad-agent-dev`, BUILD (Sonnet 5.6, medium), and reviewed three times by a fresh agent with `bmad-code-review` (Opus 5.6, high), whose own findings (three medium, ten low) are fixed in the same commit:

- The invite panel could send an invitation without a chosen project when the read on the role's return failed, or answered with the first 2,000 only. Its list now follows one rule: a read that fails takes no row away, a chosen project never goes without a word, and a line says when the list may not be whole.
- A refusal answered in the moment the role returned left the standard user's text over good lists in Members; Settings had the same fault.
- A read begun before the role was lost could take a project just created off the table.
- The check of the `Cookie` header let three contrived spellings by; the check of who starts a session missed a statement written over two lines.

### The pull request, round 2, 2026-12-29

One minor finding, words only, fixed by `bmad-agent-dev`, BUILD (Sonnet 5.6, medium) and read by the orchestrating session: over a list cut at 2,000 projects the invite panel said that only those can be chosen, though a project already chosen now stays. The line says so.

## Checks

- Type check; `npm test` (1,951 passed); the whole server suite (137 files, 3,097 passed, 7 skipped as before, run on the three builds merged; no server code changed after it); `npm run build`; `npm run smoke:selfhost`.
- Browser, Chromium only: every browser file this round adds or changes, and the files of the pages it touches. WebKit is not on the machine that built this; CI ran it, with the whole suite.
- `two-step-required.spec.mjs`, "Dialogs not loaded", fails on this kind of machine with and without this round (round 6 records the same); the file's other 41 tests pass. `pending-input.spec.mjs`, "another tab signed in as another account", failed here without this round's change too.
- Looked at in the running app at 1280 and 375 wide: Users, a person's page, Projects, Settings, Activity and the invite panel with the role lost; the offer with its failure line, after a sign-in and on the invitation page.
- Not checked: a deployed installation, a real phone, a screen reader, a real lost connection.
- Due: the PDF of the user manual (`deferred-work.md`).
