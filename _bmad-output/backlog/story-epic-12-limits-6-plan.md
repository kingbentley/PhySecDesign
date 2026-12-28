---
ticket: "story-epic-12-limits-6"
title: 'Epic 12 limits, round 6: SCRUM-286, 287, 288, 292, 306, 322 and 345'
type: 'bugfix'
created: '2026-12-28'
status: 'done'
route: 'orchestrated'
review_loop_iteration: 4
baseline_revision: 'bdcd5bb'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Seven accepted limits of Epic 12, chosen by the product owner on 2026-12-27.

1. SCRUM-345, limit 20: a correct password on an account with two-step verification whose second step never comes leaves no entry in the activity log.
2. SCRUM-345, limit 19: a spreadsheet that splits the exported comma file on `;` can start a cell in the middle of a value, past the formula guard.
3. SCRUM-306, story 1.9 row 11: an invitation whose reply arrives after its panel was closed is ignored, and its link is never shown.
4. SCRUM-322: (a) after a lost reply to issuing a reset link, the page shows a waiting link without saying that its address was never received; (b) two reset links waiting for one account have the same name on their Cancel buttons.
5. SCRUM-287, story 1.2 rows 13 and 14: a set-up code of only spaces or dashes counts as a wrong attempt; `setup_code_replaced` is never pruned.
6. SCRUM-286, story 1.1 rows 6, 8, 12 and 13 (`data/do`): HEAD on a GET route answers 405; a repeated query parameter keeps only its last value; the second try of an object call follows at once; the self-hosted data folder is not ignored by git.
7. SCRUM-288, story 1.2 row 21, and SCRUM-292's two small items: the deploy command refuses `--name=value`, a repeated option keeps its last value, and the hidden prompt ignores Ctrl-D and takes an arrow key's characters.

**Approach:** One branch from `develop`, one or more commits for each item with its Jira key first, one pull request into `develop`. Files of story 2.3, built at the same time elsewhere, are not touched: `site-studio/src/main.jsx`, `App.jsx`, `AccountMenu.jsx`, `FloorManager.jsx`, `SurveyInspector.jsx`, `pageCode.js`, `src/sync/`, `src/projects/`, `src/account/`, `src/admin/SignInPage.jsx`, `postJson.js`, `setupState.js`, `membersClient.js`, the function `sessionInfo` in `server/installation/signInStore.ts`, and manual chapters 06, 07 and 09.

</frozen-after-approval>

## Workflows (BMAD 7.3.0)

| Step | Workflow | Model and effort |
|---|---|---|
| Plan | `bmad-agent-dev`, ORCHESTRATE | the session's |
| Build A, item 1 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Build B, items 5 and 6 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Build C, items 2, 3 and 4 | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Build D, item 7 and `data/do` | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| The builds' own review, once on the four together | `bmad-agent-dev`, review level high: control flow, cross-file, test gaps, contract | Opus 5.6, high |
| Fixes of that review, two writers (server tests; pages and manual) | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Sweep after those fixes | `bmad-agent-dev`, the high level's gap sweep | Opus 5.6, high |
| Separate review of the whole round, by an agent that wrote none of it | `bmad-code-review`, high depth, all passes by one agent | Opus 5.6, high |
| Fixes of the sweep and the separate review | `bmad-agent-dev`, BUILD | Sonnet 5.6, medium |
| Review of those fixes | `bmad-code-review`, the fixes alone | Opus 5.6, high |

The four builds touch different files, so each has its own git worktree and writer.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-28)

1. **When a sign-in counts as not completed (item 1).** Whenever its pending second step ends without a session, whatever ended it: left, expired, replaced by a new attempt in the same browser, ended by a wait after wrong codes, or ended by a change of the account (password, two-step verification, deactivation) or a sign-out. One rule with no exceptions gives exactly one count for each such sign-in. After wrong codes it stands beside them: they count codes, this counts the sign-in.
2. **How it is recorded.** As one more reason of the existing "Failed sign-in" entry, naming the account and the network address of the password step, in the step that deletes the pending row. It is thus under the same grouping by minute and address and the same cap, and shows under the same group and person filters and in the export. It needs a correct password, and passwords already meet waits, so it cannot be used to fill the log.
3. **Expiry is recorded by the object's alarm**, and by the pruning if that comes first, because a quiet installation has no later sign-in to do it. The log's read writes nothing, as before.
4. The network address is kept in a new table beside the pending row, not in a new column (standing rule 8). A pending row left by an earlier build is recorded with an unknown address.
5. The person signing in is told nothing new: every reply is as it was.
6. **Item 2:** within a value, a formula character that follows a `;` or a line break, with only white space or quotes between, gets the apostrophe of the present guard. A reader that splits on commas sees the same cells with that apostrophe, as it does today at a cell's start. A first line `sep=,` was rejected: only Excel knows it, others read it as a row, and it makes Excel ignore the byte-order mark.
7. **Item 3:** the link is held in the page's memory only, for the account that sent the invitation, and offered in a notice in Administration with "Show the link", at whatever Administration address the person is then, until it is shown or dismissed or the page is loaded again (most links in Administration load it; opening a person from the table does not). It is not offered once the person is no longer an administrator, as a demotion cancels the invitation. An invitation that may have been made is told too, without a link. After a full page load nothing can be told: the reply is lost with the page, and Unused links lists the invitation.
8. **Item 3, a created project:** nothing to build. The form's Cancel is disabled while it sends, a project has no one-time link, and the list is read again.
9. **Item 4a:** a waiting link always says that its address cannot be shown again, which is true also after a reload; right after a lost reply, when the waiting link is a new one under the administrator's own name, the line says that a link is waiting under that name, that this page did not receive its address and that a new one must be issued. Under another name it could be a colleague's good link, so nothing of the kind is said.
10. **Item 4b:** when two waiting links have the same name, each Cancel also names who issued it and its expiry.
11. **Item 5:** a blank code is refused `invalid_input` for the field `code`, before the counting. The replaced fingerprints are deleted when set-up is completed, and at the start of an object already set up. Until then they stay: only a deployment adds one, never a visitor, and dropping one earlier would let that code work again after a rollback. After set-up every attempt is refused `setup_closed` before a fingerprint is looked at.
12. **Item 6:** HEAD runs the GET route's whole path, access checks included, and answers its status and headers without a body. A repeated parameter is refused `invalid_input` on every route that reads the query. The wait before the second try of an object call is a tenth of a second with a little chance added.
13. **Item 3, with the panel open:** an invitation whose reply was cut off, never came or was a server fault is now told as one that may have been made, there too, and Users is read again. The page cannot know more.
14. **Item 7:** the deploy command has no hidden prompt; the two that exist are the acceptance scripts' (`createAskHidden`, `createTerminal`). Ctrl-D drops what was typed, so half a password is never taken for one.
15. The builds' own review ran once, on the four builds together, not once for each: they are small and touch different files, and what lies between them needed the same look.

## Review Triage Log

### The builds' own review, 2026-12-28

Four fresh, read-only reviewers on the whole diff. No high finding. Fixed in one pass, each with a test:

- An invitation's reply that was cut off told nobody; an older request that ended late could tell the administrator to cancel a newer, good invitation, or take the place of its link. Medium.
- Focus was lost when "Show the link" found the invitation gone. Medium.
- Texts that said more than the page knows: "created after the panel was closed", and "a reset link was made" about what could be another administrator's link. Medium to low.
- A session that could not be checked left "Show the link" without a word; a failure line stayed too long; focus could be pulled back after a click elsewhere; the Cancel names were worked out in quadratic time. Low.
- Missing tests: the alarm's backlog and a due time that cannot be set, the sweep of addresses left alone, one count for each real account change, the "may have been made" lines and their removal. Medium to low.
- The manual: the message really shown after a lost connection, when the new entry is made, how it is counted, when two reset links wait. Low.

Accepted as it is: after a wrong code that starts a wait, one sign-in shows as two attempts, one for the code and one for the sign-in (ruling 1; the manual says so). An older build shows an entry with the new reason as an unknown entry.

### The sweep and the separate review, 2026-12-28

No high or medium finding. All real, all fixed together:

- "Sign in to do this." stayed under a notice after the person had signed in again. Low.
- F1: at a hidden prompt, an Escape followed by certain characters took Enter with it, so the prompt seemed to hang. Low.
- F2: of two invitations for one email, the page judged by the order of sending, not by the server's. The later expiry now tells which link lives. Low.
- F3: manual chapter 4 gave a message as the last one that the page usually replaces. Low.
- F4: the count of open CI rows in `accepted-limits.md` was one too high, from before this round. Low.
- This plan and `accepted-limits.md` still said "a link was made" where the page no longer claims it. Low.

The separate review also ran a random test of overlapping two-step sign-ins (163 password steps, each ending in exactly one session, waiting row or recorded failure), and read 60,000 hostile rows with two real readers that split on `;`, neither of which started a formula.

### The review of those fixes, 2026-12-28

`bmad-code-review`, medium depth, by an agent that wrote none of it. One finding, low, fixed and looked at again by the same reviewer:

- When the invitation life was shortened in Settings after an invitation had been answered, a newer one for the same email was dropped without a word. Expiries are now compared only for two that overlapped. A life shortened between two overlapping ones still misleads the page; Unused links lists the live one.

### The pull request, round 1, 2026-12-28

CodeRabbit's review (two minor, one trivial) and the first CI run, fixed in one commit by `bmad-agent-dev`, BUILD (Sonnet 5.6, medium), and reviewed by a fresh agent with `bmad-code-review`, medium depth (Opus 5.6, high). All real:

- A Cancel's reply that came late removed the notice, and the only link, of a newer invitation for the same email. It now removes only what its row stands for.
- An invitation that may have been made took the place of an earlier one whose link was still good. Both are now held, and the second notice says to invite again, not to cancel.
- No test showed that the second sending of an object call waits for the pause.
- CI: "Chunk retry" failed in both browsers, by this round's fault. The invite panel imported the late-invitation functions, the build therefore put them into the Administration page's file, and that file lost its `default` export, which the one retry of a failed load needs: after a failed load the page never came. The page now hands the functions to the panel. The machine that built this did not show it, because its browser asks for a failed file again by itself; a test now forces the retry's address, and another checks the exports of every page file that has the retry.
- The review of that commit: a Cancel could still remove the notice of an invitation sent before it and made after it. Low; fixed as that review asked, test first. Exception: this one line was changed by an agent that did not run the `bmad-agent-dev` workflow.

## Checks

- Type check; `npm test`; the whole server suite (137 files, 3,091 passed, 7 skipped as before, run before the last fixes, which changed no server code); `npm run build`; `npm run smoke:selfhost`.
- Browser, Chromium only: the files of every page changed. WebKit is not on the machine that built this; CI runs it.
- `two-step-required.spec.mjs`, "Dialogs not loaded", fails on that machine and fails there on `develop` too (four loads of a file where two are expected). CI passes it on `develop`.
- Looked at in the running app at 1280 and 375 wide: the notices, Unused links and a person's page.
- Not checked: a deployed installation, a real phone, a screen reader, a real terminal for the hidden prompts.
- Due: the PDF of the user manual (`deferred-work.md`).
