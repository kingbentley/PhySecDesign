---
type: sprint-change-proposal
created: 2026-12-23
title: "Sprint change proposal: fixes from review in Epic 12, and a new rule for zone targets"
date: 2026-12-23
workflow: BMAD Correct Course (bmad-correct-course), batch mode
status: approved by Kevin on 2026-12-23 with the recommendation on both decisions, and with the fixes placed in Epic 12; applied the same day (section 8)
inputs: "PRD 1.2 with amendments 1.3 and 1.4; UX 0.6; architecture 3.4; epics draft 0.7 (177 stories); the app review and the coverage accuracy study of 2026-12-23; site-studio at origin/develop 9ce2b52"
---

# Sprint change proposal: fixes from review in Epic 12, and a new rule for zone targets

This proposal changes plans only. It adds two stories in Epic 12, writes the other findings into stories that are already planned, and replaces one rule. No story is removed or renumbered.

## 1. Issue summary

**Trigger.** On 2026-12-23 Kevin asked for a new epic to hold the fixes found by the [app review](../app-review-2026-12-23/app-review-2026-12-23.md) and the [coverage accuracy study](../../../experiments/coverage-accuracy/README.md), so that work can move on from Epic 1 to Epic 2. Story 1.19, the last story of Epic 1, is in its final review.

**Which epic.** Jira already held an Epic 12 (SCRUM-311, "Known limits to revisit after the proof of concept"), for behaviour knowingly accepted for now. The first draft of this proposal did not know of it, and the second proposed a separate Epic 13. Kevin decided on 2026-12-23 that the fixes go in Epic 12. The planning documents therefore gain Epic 12 with two stories to build now, and the accepted limits stay in Jira and in `accepted-limits.md`. Sending the other findings to the stories that own them follows Kevin's rule of 2026-12-04.

**The problem.** The findings are of three kinds, and only the first becomes stories in Epic 12:

1. Faults in finished work that no later story touches.
2. Faults in the prototype's screens, which stories in Epics 2, 4 and 7 rebuild. Fixing these now would mean fixing them twice.
3. One rule in the plan that does not work: CB-15, the Target met rule of story 2.13. It left 283 of 284 wholly covered zones uncertain against a 90% target.

**Evidence.** Every item below was reproduced on `develop` or read in its code, except where the app review says otherwise.

## 2. Where each finding goes

| Finding | Goes to | Why there |
| --- | --- | --- |
| A change can be made twice, or reported as failed after it was saved, during an update | **Story 12.1** | Finished server code |
| One failing background job stops the others in the same object | **Story 12.1** | Finished server code. Until now there was one kind of job. Story 1.19 plans a second, token expiry, and more follow from story 2.9 |
| Common passwords are accepted | **Story 12.2** | Finished screens |
| Small zones measured wrongly; CB-15 does not work | Stories 2.13 and 2.14, tested again in 10.1 | They build zone results |
| No warning for a wall at the lens; a camera that sees no floor; the near area drawn too small | Story 2.12 | It rebuilds the coverage calculation |
| Survey notes and photos lost when something else is selected | Stories 2.16 and 2.17 | They rebuild survey notes |
| Device notes lose line breaks and long text; device numbers reused; a swipe moves a device; devices past 180 degrees | Story 2.10, and 2.20 for imported numbers | It rebuilds the device record |
| Two tabs overwrite each other; an edit lost when the tab closes; a damaged draft stops saving | Already covered by stories 2.2 to 2.5 | Saving moves to the server |
| Opening a project file replaces the design | Already covered by story 2.20 | An import creates a new project |
| Uploaded files can be lost in a power cut on a self-hosted server | Story 2.26 | It runs experiment R12, which covered records only |
| Estimate loses camera models and is silent about missing cable | Story 4.5 | It replaces the estimate |
| Estimate prices existing cable as new | Already covered by stories 6.1 and 6.8 | They define existing and retained cable |
| Printed labels collide; no camera aim in the schedule; the old product name on each page | Stories 4.15 and 4.16 | They replace the printed report |
| A camera on two switches uses no port on either | Story 7.7 | It builds port claims |
| No way to set a plan's scale from a known length | Story 2.8 (decision 2) | It builds plan alignment |

## 3. Impact (checklist results)

| Item | Result |
| --- | --- |
| 1.1 to 1.3 Trigger and evidence | Section 1 |
| 2.1 Current epic | Epic 1 finishes as planned with story 1.19. Nothing in it is changed or reopened |
| 2.2 Epic-level change | Epic 12 added to the planning documents, with two stories. No number, link or Jira key changes. Jira's Epic 12 keeps its items |
| 2.3 Later epics | Criteria added to thirteen stories in Epics 2, 4, 7 and 10 |
| 2.4 Epics invalidated | None |
| 2.5 Order | Story 12.1 before story 2.1; story 12.2 alongside Epic 2; everything else unchanged |
| 3.1 PRD | No change. Setting scale from a known length goes beyond FR-5 and is marked as a decision, as earlier additions were |
| 3.2 Architecture | Version 3.5: one sentence in AD-9 (section 5.3) and experiment R12 widened to files |
| 3.3 UX | No new screen. Story 2.13's result line shows two percentages when uncertain, as it already did |
| 3.4 Other artifacts | `sprint-status.yaml` regenerated; `AGENTS.md` brought up to date (section 5.4); `accepted-limits.md` corrected when story 12.1 is built |
| 4.1 Direct adjustment | Chosen |
| 4.2 Rollback | Not needed |
| 4.3 Scope review | Not affected |

**Effort and risk.** Story 12.1 is small to medium and touches the code every server call uses, so its tests matter more than its size. Story 12.2 is small. The added criteria are mostly one line each. The new zone rule replaces work of about the same size.

**Why story 12.1 comes first.** Kevin accepted a related limit in decision D-11, filed as SCRUM-276, because a stop was believed always to come before anything was written. The review showed that this is not so for a change already in progress. Saves of project items in Epic 2 are not affected, because each carries an identifier that stops it being applied twice. The job fault is the more pressing half: story 1.19 plans a timer for token expiry in the same object as the email job.

**For the review of story 1.19.** This proposal could not see that branch, because it is not on GitHub. Its review should check that a failure in the token-expiry job cannot stop email, and the reverse. If story 1.19 already isolates its job, that part of story 12.1 shrinks to a test.

## 4. Decisions

Kevin accepted both recommendations on 2026-12-23.

| # | Decision | Recommendation, accepted | Alternative |
| --- | --- | --- | --- |
| 1 | Shortest password (CH-04) | **Keep 12 characters** and refuse common passwords. An administrator can already require two-step verification for everyone | Raise it to 15, which published summaries of the US guidance ask for when a password is the only step |
| 2 | Set a plan's scale from a known length (CB-46) | **Yes**, in story 2.8. Coverage, image detail and cable lengths all depend on scale | Leave it as the sheet's width or two map points |

**Later, before story 2.13:** whether zones use the 2014 image-detail levels, the 2025 levels, or both. This proposal does not decide it; story 2.13's Notes say that it must be decided first.

## 5. Detailed changes

### 5.1 Epic 12

### Epic 12: Known limits and fixes

**Outcome.** Faults found in finished work are fixed, and limits accepted for now are kept in one visible place, so that an epic can close and the next can start without losing track of either.

**Depends on.** Epic 1 complete. Each story names anything else it needs.

**Why here.** This is the Epic 12 that Jira already holds (SCRUM-311) for limits accepted until after the proof of concept. On 2026-12-23 Kevin decided that fixes to finished work go in it too. The accepted limits stay in Jira and in `accepted-limits.md`, and only the fixes are stories here. They are not built last: story 12.1 is built before story 2.1, and story 12.2 alongside Epic 2. A problem in a screen that a planned story rebuilds is not listed here; it is written into that story instead, so that nothing is fixed twice. Later findings in finished work are added here through a sprint change proposal.

#### Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

Covers: NFR-2 (a save is acknowledged truthfully), NFR-8, AD-5, AD-20.

**Core behaviour**
- A change to an account, an invitation, a project or its members that was saved just before its object stopped for an update is not made a second time.
- When the server cannot tell whether such a change was saved, the person is told that it may have been, and the page shows the current state from the server. (CH-01)
- "Updating, try again shortly" is shown only when nothing was saved.
- A sign-in interrupted this way asks the person to sign in again and does not say that the email or password is wrong.
- Accepting an invitation interrupted this way says that the account may already exist and offers sign-in, and does not say that the link no longer works.
- When a background job fails, every other job due in the same object still runs at its time.
- A failed job is tried again later without anyone doing anything.
- An object that starts with jobs recorded and no alarm set sets its alarm again.

**Refusals and edge cases**
- A read interrupted by an update is repeated once, as today.
- An email message is still never sent twice, as story 1.17 requires.
- Each failure of a job is recorded in the runtime log with the kind of job and no personal data.

**Limits and values**
- A failed job is tried again after 1 minute, and the wait doubles after each failure up to 1 hour. (CH-02)

**Evidence to record**
- Two releases call one installation so that an update interrupts each of these at least 20 times: creating a project, inviting a person, adding a member, changing a role, resetting a password, signing in and accepting an invitation. For each, some runs are interrupted before the change is saved and some after it is saved but before its reply. A run with no interruption does not count, and the test sends each request once and repeats nothing itself.
- Whatever the reply, every change is found made at most once, and exactly once when it was saved before the interruption.
- Every reply is one of three, and is true: success, when the change was made; "Updating, try again shortly", when it was not; or, when the server cannot tell, that it may have been saved, with the current state shown.
- For signing in and accepting an invitation, the third reply is the one given for each under Core behaviour.
- Under the self-hosted runtime, a job that always fails and a job due just after it are scheduled together, and the second runs on time.

Notes: Found by the [app review of 2026-12-23](../app-review-2026-12-23/app-review-2026-12-23.md). It corrects the reasoning of decision D-11 of story 1.2, which accepted this area as safe on the ground that a stop always comes before anything is written. Saves of project items are not affected, because each carries an operation identifier (AD-5, story 2.2).

#### Story 12.2: Common passwords are refused

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

Covers: FR-67, NFR-5 (accounts).

**Core behaviour**
- A new password found in a list of common passwords is refused at set-up, when accepting an invitation, when changing a password, when using a reset link and in administrator recovery.
- The refusal reads "This password is too easy to guess. Choose another."
- A password made of one repeated character, or of a simple run such as 123456789012, is refused in the same way.
- The comparison ignores the difference between capital and small letters.
- The check runs on the server with a list held in the build, and nothing about the password is sent to another service.

**Refusals and edge cases**
- A password already in use keeps working until it is changed.
- A refused password is not repeated in the reply and is not logged.

**Limits and values**
- The list holds at least 10,000 common passwords of 12 characters or more. (CH-03)
- The shortest password allowed stays 12 characters, whether or not two-step verification is on. (CH-04)

**Evidence to record**
- The source and licence of the list, and the size it adds to the server build.

Notes: Found by the [app review of 2026-12-23](../app-review-2026-12-23/app-review-2026-12-23.md): the finished screens accept passwordpassword and 123456789012.

### 5.2 Choices

New: CH-01 to CH-04 and CB-43 to CB-49. Each is marked on its criterion in section 6 or above. CB-15 is replaced:

- **Old:** Target met and Shortfall are decided by bounding with edge cells, then one refinement at half spacing, then Uncertain near target.
- **New:** Target met and Shortfall are decided by the least and the most the zone can achieve, dividing undecided parts until decided or within 0.1 points, then Uncertain near target.

### 5.3 Architecture 3.5

- **K27**, zone results with proved limits, is added to section 13.
- **AD-9**, after "The fixed work budget and cell cap are removed. Sampling is 1 m or finer, as NFR-4 requires.", add: "A zone's result is given as the least and the most it can achieve, found by dividing only the squares that are not settled (coverage accuracy study, 2026-12-23)."
- **Experiment R12**: "Durability and locking of the runtime's SQLite files" becomes "Durability and locking of the runtime's SQLite files, and durability of uploaded files,".

### 5.4 AGENTS.md

- "Start new work from `main`" becomes "start new work from `develop`". The open items, which still say that story 1.1 is next, are replaced by the present state: Epic 1 finishing, then story 12.1, then Epic 2.
- `main` and `develop` have drifted apart: pull request 10 (the README rewrite and an AGENTS.md update) is only on `main`. A trial merge of `main` into `develop` conflicts in `AGENTS.md` alone. This proposal does not merge them.

### 5.5 Left out

- A security review of Epic 1 as a whole. Each story was reviewed; no review across them was found. Worth doing before real client data is held, and not a fix.
- A rule for pilots. Until the first published release, a change in the shape of a record re-creates an installation without converting its data (standing rule 8). It matters only if someone uses the software on a real job before then.

## 6. Criteria changed in planned stories

Story numbers are the published ones, with the part id in brackets. Quoted text is as it stands in the parts, so references inside it use part ids.

**Story 2.13 (part id 2.8b): replace**

> - Target met is shown only when the percentage calculated with every sampling cell on a zone or threshold edge counted as not qualifying still reaches the target. (CB-15)
> - Shortfall is shown only when the percentage with those cells counted as qualifying is still below the target.
> - When neither holds, the calculation is repeated once at half the spacing.
> - If the result is still undecided, it is shown as Uncertain near target with both percentages.

**with**

> - A zone's result is calculated as two percentages: the least and the most the zone can achieve, given the cameras, walls and target height entered. A part of the zone counts towards the least only when all of it is shown to qualify, and is left out of the most only when none of it does. A square cut by the zone's edge counts for the part inside the zone. (CB-15)
> - Target met is shown only when the least reaches the target, or under the rule for a 100% target below. Shortfall is shown only when the most is below the target.
> - While neither holds, the undecided parts are divided further, until the result is decided or the two percentages are within 0.1 percentage points of each other. For a target of 100%, dividing goes on down to squares 1 mm across.
> - If the result is still undecided, it is shown as Uncertain near target with both percentages.
> - A target of 100% is also met when the least is at least 99.9% and dividing down to squares 1 mm across has proved no part to fail. (CB-43)
> - The percentage shown for a zone comes from a least and a most no more than 0.5 percentage points apart. (CB-44)

**Story 2.13 (part id 2.8b): replace**

> Notes: Left to later stories: Not demonstrated and Not assessed for unsupported views (story 7.1).
>
> ### Story 2.8c

**with**

> **Evidence to record**
> - The zone results are compared with the independent reference in `experiments/coverage-accuracy`, and each agrees within 1 percentage point.
>
> Notes: The [coverage accuracy study](../../../experiments/coverage-accuracy/README.md) found that sampling one point per square is more than 2 points out for most partly covered entrance zones, and that the earlier rule left almost every wholly covered zone uncertain. Its `bounded.mjs` shows one way to meet these criteria. Before this story is built, Kevin decides whether zones use the levels of IEC 62676-4:2014, those of the 2025 edition, or both. Left to later stories: Not demonstrated and Not assessed for unsupported views (story 7.1).
>
> ### Story 2.8c

**Story 2.14 (part id 2.8c): replace**

> - Sampling is 1 m or finer on every plan, and the spacing used is shown with the result.

**with**

> - Sampling is 1 m or finer on every plan. A floor total shows the spacing used, and a zone result shows how close its percentage is, for example "within 0.5 points".

**Story 2.12 (part id 2.8a): add after** "Cameras left out of the calculation are listed under the result, each with the reason."

> - A camera whose view never reaches the target plane is listed among them.
> - A camera with a wall or obstruction as tall as itself within 10 cm in front of its lens shows a warning that names the wall. (CB-45)
> - The near area a camera cannot see is drawn to the edge of its view, not as a smaller sector.

**Story 2.8 (part id 2.6b): add after** "Two-point alignment shows a preview of the move, rotation and scale before it is applied."

> - A plan's scale can also be set by marking a line on it and entering that line's real length, with the same preview. (CB-46)

**Story 2.10 (part id 2.7a): replace**

> **Refusals and edge cases**
> - Removed cannot be chosen as a lifecycle value.

**with**

> - A number used in a device's label is not given to another device in the project, even after the first is deleted. (CB-47)
> - A device's notes keep their line breaks, and text over the length limit is refused with the limit named, never cut.
> - On a touch screen, a swipe that starts on a device that is not selected moves the map and not the device. (CB-48)
> **Refusals and edge cases**
> - A device placed after moving the map past the 180 degree line is saved with a valid position.
> - Removed cannot be chosen as a lifecycle value.

**Story 2.16 (part id 2.10a): replace**

> **Refusals and edge cases**
> - Adding an entry never changes or removes an earlier entry.

**with**

> **Refusals and edge cases**
> - An entry being written is not discarded without asking: selecting something else, pressing Escape or changing floor keeps it or asks first. (CB-49)
> - Adding an entry never changes or removes an earlier entry.

**Story 2.17 (part id 2.10b): replace**

> **Refusals and edge cases**
> - A failed upload shows Failed with Retry and is never shown as Saved.

**with**

> **Refusals and edge cases**
> - A photo added to an entry being written is kept or asked about under the same rule as the entry (story 2.10a).
> - A failed upload shows Failed with Retry and is never shown as Saved.

**Story 2.20 (part id 2.12): add after** "Each device keeps the identifier and label it had in the file, and its Proposed or Existing status."

> - An imported project gives new devices numbers above every number used in the file, its saved revisions included.

**Story 2.26 (part id 2.15): replace**

> I want every acknowledged save to survive a crash

**with**

> I want every acknowledged save and uploaded file to survive a crash

**Story 2.26 (part id 2.15): replace**

> **Refusals and edge cases**
> - A second application container started

**with**

> - An uploaded file is acknowledged only once its contents are on the disk, not only handed to the operating system.
> **Refusals and edge cases**
> - A second application container started

**Story 2.26 (part id 2.15): replace**

> with the power cut during saves, at least 20 times; no acknowledged save is lost and no project fails to open, and the result is recorded. (CB-37)

**with**

> with the power cut during saves and uploads, at least 20 times; no acknowledged save is lost, every acknowledged file is whole and no project fails to open, and the result is recorded. (CB-37)

**Story 2.26 (part id 2.15): replace**

> Notes: Left to later stories: a full backup disk

**with**

> Notes: The app review of 2026-12-23 found that the runtime's disk service answers before a file's contents reach the disk. In one trial, mounting the files volume for synchronous writes kept the file whole, at 111 ms for 8 MiB instead of 8 ms. Left to later stories: a full backup disk

**Story 4.5 (part id 4.4): add after** "Every line has an inclusion tick."

> - Equipment lines are grouped by type and model, so devices of different models are never counted under one name.
> - The estimate states how many devices that need a cable have no route.

**Story 4.15 (part id 4.10a): add after** "Every device identifier on a plan sheet matches its row in the equipment schedule."

> - Devices, cable routes, zones and notes use different label prefixes, so no two things on a sheet share a label.
> - The camera schedule gives each camera's bearing, tilt, lens or field of view, and mounting height.

**Story 7.7 (part id 7.5b): add after** "With unknown inventory on a switch, the count of available ports is shown as unknown, not as a number."

> - A device connected to more than one switch, with no port assigned, is shown on each of those switches as unsettled demand.

**Story 10.1 (part id 10.1): add after** "d for counts, units, rounding and allowance arithmetic in the schedules and estimate."

> - The zone cases include those of the coverage accuracy study, and its exact calculation is one of the references.

## 7. Handoff

**Scope: moderate.** A backlog change, with no change to requirements.

1. The edits are applied to the parts, `epics.md` is reassembled, and `sprint-status.yaml` is regenerated (section 8).
2. If story 1.19 changes `sprint-status.yaml` or the epics before this is merged, the parts are reassembled and the tracking file regenerated on top of it.
3. In Jira, only when Kevin asks: items for the two stories under SCRUM-311, a line in that epic's description (it says the epic holds no planned stories), and a note on SCRUM-276 that its reasoning has changed.
4. Story 12.1 starts in a fresh session with `bmad-build` once story 1.19 is merged. Epic 2 follows.

**Done when** Epic 12 and the changed criteria are in `epics.md`, the tracking file lists both stories as backlog, and story 12.1 can start without a further decision.

## 8. Applied on 2026-12-23

- `epics.md` reassembled from the parts: 12 epics, 179 stories, 2,510 criteria, no problems, no story renumbered.
- `sprint-status.yaml` regenerated: Epic 12, its two stories and its retrospective added; the other 199 entries unchanged.
- `architecture.md` 3.5 and `AGENTS.md` updated.
- Corrected the same day in the review of pull request 40: the rule for a 100% target and story 12.1's test were made exact, and a criterion on existing cable was removed from story 4.5 because stories 6.1 and 6.8 already cover it.
- Not done: anything in Jira, any change under `site-studio/`, and the merge of `main` into `develop`.
