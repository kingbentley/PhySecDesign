---
type: migration
title: "BMAD version 6 to version 7: planning and build records into a ticket tree"
status: done
created: 2026-12-23
---

# BMAD version 6 to version 7 migration plan

This plan follows the Method module's first migration (`bmod-method/migration-1.toml`, 6 to 7) with one approved departure, described under "The approved departure". Nothing in `_bmad-output/` moves until the product owner approves this plan. Until then the only writes are the backup and this file.

## Where things stand

- BMAD Core Tools and Method are at 7.3.0. `bmad setup` ran on 2026-12-23 and reports the installation current. Its version 6 clean-up removed the old catalog files and the three artifact folder settings, which this plan reads from the backup.
- Backup: `.v6-v7-migration-backup-20261223-0925/` in the project root, ignored by git. It holds `_bmad/` as it was before the clean-up (74 files) and all of `_bmad-output/` (555 files, 14,552,818 bytes, the same counts as the source). It is never committed, moved or edited.
- Branch: `chore/bmad-v7-migration`, cut from `develop` at `e3fc850`. Nothing is pushed without the product owner's approval.
- Signals matched: `epics.md` and `sprint-status.yaml`; build spec files with `route:` and `status:`; dated document folders under the planning folder; 20 `specs/spec-<slug>/SPEC.md` folders with `stories.yaml` and `stories/`. No pre-release spec folder (`spec-<slug>.md` with a memlog) was found, so the fold step does not apply.

## Questions and answers

| Question | Answer | Who and why |
|---|---|---|
| Are the planning folder (`_bmad-output/planning-artifacts`, 157 files) and the implementation folder (`_bmad-output/implementation-artifacts`, 39 files) right, and is there content elsewhere? | Yes. Also `_bmad-output/specs` (20 story spec folders, 358 files). Nothing elsewhere: `design-references/`, `design-mockups/`, `experiments/`, `docs/` and `site-studio/` are not BMAD output and stay. | Proposed by Claude on 2026-12-23; the product owner did not object. Confirmed by approving this plan. |
| Will this work touch other repositories, or should the planning files keep their own git history (`workspace`)? | No. The files stay in this repository. | Same. |
| Are stories in progress to finish in version 6 first? | None are. 21 stories are done and 158 are not started. | From `sprint-status.yaml`. |
| Fold unstarted stories' files into their entries? | Does not apply: no unstarted story has a file. | Inventory. |
| Six `sprint-change-proposal-<date>` files share a name apart from the date. Keep all, or archive the older ones? | Keep all six as current documents. | Proposed by Claude; each records a separate approved change. |
| How do the levels map? | Shift one level (below). | The product owner, 2026-12-23: "Shift one level". |

## The approved departure: shift one level

The migration as written makes one initiative named after the project, with one epic per `## Epic N` and one story entry per `### Story N.M`, and separately turns every spec folder that has a `stories.yaml` into an epic. Here each of the 20 spec folders belongs to one story, so every built story would appear twice. The product owner chose to shift every level by one:

| Version 6 | Version 7 | Count |
|---|---|---|
| The product | program (`program-physecdesign`) | 1 |
| Epic | initiative | 12 |
| Story | epic | 179 |
| Build spec | story, with its build record as the plan | 168 in the spec folders, plus 1 for story 1.1 and 28 fix and review-round records in the implementation folder |

Titles keep the version 6 words, so a person still reads "Epic 2: One shared project online" and "Story 2.1: Open a project as a member and work in it together". Only folder names and the `type:` field use the version 7 words.

The shape was tried on a small sample before this plan was written: `tickets.py status` and `trace` exit 0 on a program holding initiatives, epics with their version 6 story numbers as ids, thin epics marked `refined: false`, and plans marked done. References then read as they do today inside an initiative (`19.14` is build 14 of story 1.19).

Everything else follows the migration's rules, read one level up: where it says "the initiative" for the top container, this plan uses the program; where it says "epic" for a `## Epic N`, this plan uses an initiative; where it says "entry" for a `### Story N.M`, this plan uses an epic.

## Target tree

```text
_bmad-output/
  program-physecdesign/
    program-physecdesign.md                      # the envelope: outcome, one requirement line per PRD requirement, the standing rules as constraints
    prd-PhySecDesign-2026-11-16/                 # moved whole; prd.md renamed prd-PhySecDesign-2026-11-16.md
    ux-PhySecDesign-2026-11-18/                  # moved whole; ux-design-specification.md renamed ux-PhySecDesign-2026-11-18.md
    architecture-PhySecDesign-2026-11-18/        # moved whole; architecture.md renamed architecture-PhySecDesign-2026-11-18.md
    domain-installer-checklists-2026-12-04/      # research run, moved whole; research.md renamed to match
    app-review-2026-12-23/app-review-2026-12-23.md
    implementation-readiness/implementation-readiness.md
    sprint-change-proposal-<date>[-<name>]/      # six folders, one file each, named after the folder
    accepted-limits.md                           # moved, content unchanged apart from recomputed links
    deferred-work.md                             # moved, content unchanged apart from recomputed links
    ci-speedup-2026-11-29.md, codacy-fix-2026-11-29.md, codacy-fix-2026-11-30.md   # evidence, moved unchanged
    tickets/
      tickets.toml                               # twelve [[initiative]] tables, in build order
      initiative-<short name>/
        initiative-<short name>.md               # the version 6 epic's outcome, dependencies and requirement lines
        tickets/
          tickets.toml                           # one [[epic]] per version 6 story, id = its story number
          epic-<slug>/
            epic-<slug>.md                       # built story: rendered from SPEC.md. Unbuilt story: thin, refined: false, the full story text kept
            acceptance-trace.md, brownfield.md, decisions.md, wording.md, ...   # the spec folder's other files, beside the epic file
            tickets/
              tickets.toml                       # one [[entry]] per build spec
              story-<slug>-plan.md               # the build spec file, moved with git mv; owns status
    archive-v6/
      epics-PhySecDesign-2026-11-18/             # the whole epics workspace, unchanged
      sprint-status.yaml, epic-1-context.md
      specs/spec-story-<n>-<m>-<slug>/SPEC.md, stories.yaml   # unchanged
  backlog/                                       # three finished standalone fixes
  archive/                                       # empty, with .gitkeep
  migration-v6-v7/migration-v6-v7.md             # this plan and the verification record
  party-mode/                                    # stays
```

Folder names are shortened so that the longest path is 177 characters from the repository root (it would have been 228), which keeps every file under the 260-character Windows limit inside a session's worktree as well. An initiative folder uses a short name, and an epic folder uses the story's title cut at 32 characters on a word boundary. The full title is in the file.

## Rules for each kind of file

### Documents

Each document folder moves as a unit with every file in it, keeps its version 6 name, and has its main file renamed to match the folder, gaining `type`, `title` and `created` frontmatter where it lacks them. The emptied grouping folders (`prds/`, `ux/`, `architecture/`, `research/`, `epics/`) are removed. A flat file moves into a folder named after its stem.

The epics workspace is the one exception to "documents stay live": the migration archives `epics.md`, and this plan archives its whole workspace with it (the parts, the choices files, `assemble.py`, the review reports), so the generator and its inputs stay together. After the migration the ticket tree owns every story's criteria and `epics.md` is history. It stays readable at its new path, and the tree cites it as a source.

### The program file

From the ticket template. Requirements: one line per requirement in the "Requirement coverage" table of `epics.md`, in its order, as `R<n> (FR-m): <the PRD's line>`. Constraints: the seventeen standing rules and the definition of done, each by number with a pointer to its section in the archived `epics.md`; the text is not copied. `sources:` the PRD; `companions:` the architecture and UX files. `Done when` from the PRD's success measures SM-1 to SM-7. `status: in-progress`.

### Initiatives

One per `## Epic N`, `id = N`, in the order written. The file takes the epic's Outcome, "Depends on" and "Why here" paragraphs. `covers` lists the program requirement lines that the coverage table assigns to any of its stories; Requirements are those lines as `R<n> (parent R<m>): <the line>`. Where `epics.md` states that an epic depends on another, the table gets `after = [{ initiative = <id>, needs = "..." }]` and the file `after: [initiative-<name>]`. Status: Epic 1 `done`; the other eleven have none. `tracker_id` is the Jira Epic's key from the key map.

`Done when` for each initiative is written from its requirement lines and is listed in this plan's verification record for the product owner to confirm before the plan is marked done.

### Epics (version 6 stories)

One `[[epic]]` per `### Story N.M` in its initiative's `tickets.toml`, `id = M`, with `title = "Story N.M: <title>"`, a one-sentence `description`, `covers`, `v6_key` (the `sprint-status.yaml` key) and `after` only where the story's text names a story it needs. `tracker_id` in the epic file is the Jira Story's key.

- **A built story (20 with a spec folder):** `SPEC.md` is rendered into the epic file. Each `CAP-N` becomes a Requirements line `R<n> (CAP-N): <its intent and success>`, constraints become Constraints, non-goals go to Boundaries. The spec folder's other files move beside the epic file, each with a References line. `SPEC.md` and `stories.yaml` move to `archive-v6/` unchanged. `status: done`.
- **Story 1.1 (built, no spec folder):** the epic file is written from the story's text in `epics.md`, with one story entry whose plan is `spec-1-1-...md`.
- **An unbuilt story (158):** a thin epic with `refined: false`. Its Description is the story's "As a ... I want ..." sentence, and the story's full text from `epics.md` (Covers line, every criterion, Access and restore, notes) is kept word for word under a `## Source criteria` heading, written by a script and compared with the source by a script. No stories are sliced; that happens when the epic is refined.

### Stories (version 6 build specs)

One `[[entry]]` per line of a spec folder's `stories.yaml`, in list order, with its `id` (a dash is removed, so `3-2` becomes `32`, with the original in `v6_key`), `title`, `description`, `verify`, `after` from declared prerequisites, and `covers` naming the epic's requirement lines for the capabilities the build file says it covers. Each `stories/<id>-<slug>.md` moves with `git mv` to `story-<slug>-plan.md` beside the `tickets.toml`. Its body is not edited. Its frontmatter gains `ticket`, keeps `status` (mapped) and its build `type`, and `baseline_commit` becomes `baseline_revision` with the same value.

A build file with no line in `stories.yaml` (22 files: review rounds, whole-story review fixes, pull request rounds) gets an entry written from the file's own intent with its own number where that is free, else the next unused number. The 23 numbered fix and review-round records in the implementation folder (`spec-1-<m>-...md`) become entries of their story's epic in the same way, and so do the five named by pull request: `spec-pr-12-review-round-1.md` goes to story 1.4, `spec-pr-20-review-round-1.md` to story 1.9, and the three `spec-pr-21-review-round-*.md` to story 1.10, the stories those pull requests were for.

### Standalone records

`spec-ci-browser-install-retry.md`, `spec-notice-readable-over-window.md` and `spec-scrum-312-small-fixes.md` have no story. Each becomes `backlog/story-<slug>.md` with its original intent and criteria, and the record moves beside it as `story-<slug>-plan.md`, status done.

### Statuses that need a ruling

| Item | The file says | Proposed | Why |
|---|---|---|---|
| Story 1.11, builds 2 to 7 | `ready-for-dev` | `done` | Story 1.11 was merged through pull request 23 and is done in `sprint-status.yaml`; the six files' status lines were never updated. The executing session confirms each against the merged code's history before writing `done`, and reports any it cannot confirm. |
| Story 1.7, build 5, "Two installations on Cloudflare (optional)" | `draft` | `dropped` | An optional deployed run that was never made. It has no baseline. |
| Story 1.18, build 4b, "Without SMTP (only after a failed gate)" | `ready-for-dev` | `dropped` | It applied only if the gate failed, and the gate passed. |

If `tickets.py` does not accept `dropped` on a plan, the session stops and asks.

### What stays in place

- `_bmad-output/party-mode/`: version 7's party mode reads its memory there.
- Everything outside `_bmad-output/`.

### Path rewrites

Every moved file outside `archive-v6/` and `archive/` has its relative links recomputed from its new folder. Live references to an old path inside the store (`context:`, `companions:`, `sources:`, References sections, prose links) are rewritten. Archived files are not edited.

Outside the store, nothing in code, tests or CI reads a path that moves: `.github/workflows/test.yml` line 99 and `.codacy.yaml` match `_bmad-output/` as a whole, which keeps working. These mention old paths as documentation and are listed for a follow-up commit on the same branch, which the product owner approves with this plan:

| File | Lines | New target |
|---|---|---|
| `AGENTS.md` | 10 mentions | Rewritten in the last step with the BMAD sections (version, skills, where planning lives). |
| `README.md` | 10 | `_bmad-output/program-physecdesign/` |
| `.github/workflows/test.yml` | 116, 154 (comments) | `program-physecdesign/ci-speedup-2026-11-29.md`; `backlog/story-ci-browser-install-retry-plan.md` |
| `docs/user-manual/COVERAGE.md` | 7 | the ticket tree in place of `sprint-status.yaml` |
| `experiments/README.md` | 3 | the architecture file's new path |
| `experiments/coverage-accuracy/README.md` | 103 | the change proposal's new path |
| `.gitignore` | 27 (comment) | unchanged; still true |

### Configuration

- `active_initiative = "program-physecdesign"` under `[core]` in `_bmad/custom/config.user.toml` (local, ignored by git).
- Nothing else in `_bmad/` changes.

### Jira

The migration makes no Jira call that writes. It reads the keys of stories 1.20, 1.21, 12.1 and 12.2 by their labels, because the key map lacks them, and records every known key as `tracker_id` so that a later publish finds the existing issue. Before Sofia is used on this tree, the store settings need a separate decision by the product owner, outside this migration: the type map (initiative to Epic, epic to Story, story to Subtask) and publishing on start instead of at inception, so that nothing is published in bulk.

## Steps and commits

One commit after each step, the message naming the step. The backup is never staged.

1. Commit this approved plan.
2. Create the program folder and move the documents.
3. Write the program file, the twelve initiatives, and the 179 epic tables and files.
4. Convert the 20 spec folders: epic files from `SPEC.md`, entries from `stories.yaml`, build files to plans, companions beside the epic, sources to `archive-v6/`.
5. Place the implementation folder's files: numbered records, standalone records, evidence, `accepted-limits.md`, `deferred-work.md`, the archive.
6. Rewrite paths inside the store.
7. Set `active_initiative`; remove empty folders; add `.gitkeep` where needed.
8. Run every checklist item and record its result below.
9. Update the files outside the store listed above.
10. Report, and ask before pushing or opening a pull request into `develop`.

The work is done by scripts kept in `migration-v6-v7/scripts/`, so that each step can be read and repeated.

## Verification record

Each item of the migration's checklist is recorded here with its result when the migration has run. An item that cannot be checked is reported as such.

| # | Item | Result |
|---|---|---|
| 1 | Every source file is under the program (its `archive-v6/` included), `backlog/` or `archive/`, or is listed as left in place | Pass. 555 of 555 source files are present: 480 under the program outside its archive, 71 in `archive-v6/`, 3 in `backlog/`, 1 left in place in `party-mode/`. The archived files are the backup's content. Git reads 554 of them as renames and one as unmoved. |
| 2 | Every moved document folder kept its name and every file, and has a main file named after it; `backlog/` and `archive/` exist | Pass. PRD 96 of 96 files, UX 8 of 8, architecture 2 of 2, research run 14 of 14, each with its main file named after the folder. `backlog/` and `archive/` exist. |
| 3 | The six change proposals are all present under their own names | Pass. All six are present, each in a folder of its own name. |
| 4 | `tickets.py status` exits 0 on the program and on each of the twelve initiatives; 179 epics; story counts match `stories.yaml` plus the records listed above | Pass. Exit 0 on the program and on all twelve initiatives, no problems reported; 12 initiatives, 179 epics, 21 of them done and all in initiative 1; 197 stories (146 lines of `stories.yaml`, 22 build files without a line, 29 records of the implementation folder), 195 done and 2 dropped. |
| 5 | Every build spec is one entry with one plan; `find` returns each | Pass. In every epic the entries, the plans and the version 6 builds match one to one, and `find` returned all 197 with their plan. |
| 6 | Each plan's and each thin epic's criteria match the original (moved files by `git diff -M`, thin epics by script), by story | Pass. No plan's body differs from the backup (197 compared by script). All 158 thin epics hold their story's text word for word (2,097 criteria); three Markdown links in them were recomputed and compared by the file they reach. |
| 7 | Initiative statuses: Epic 1 done, the rest unset | Pass. Initiative 1 is done; the other eleven have no status. |
| 8 | Every plan has a build type and a mapped status; baselines kept; the one missing baseline (story 1.7, build 5) disclosed | Pass, with a correction to this plan. Every plan has a version 7 build type and status, and every recorded baseline is kept. Not one but 37 of the 197 plans have no baseline, because version 6 recorded none: 1.4.4, 1.5.10, 1.6.16, 1.7.5, 1.9.5, 1.9.6, 1.9.7, 1.10.8, 1.10.9, 1.10.10, 1.10.11, 1.11.8, 1.11.9, 1.12.5, 1.12.6, 1.12.7, 1.12.8, 1.13.6, 1.13.7, 1.13.8, 1.14.7, 1.14.8, 1.14.9, 1.14.10, 1.14.11, 1.15.7, 1.15.8, 1.15.9, 1.16.6, 1.16.7, 1.17.11, 1.17.12, 1.18.10, 1.20.10, 1.21.11, 1.21.12, 1.21.13. The three backlog plans have none either. None was inferred. |
| 9 | Every `covers` id is a line in its parent's Requirements; every requirement in the coverage table has at least one epic | Pass. `trace` finds no uncovered requirement, no `covers` id without a line and no difference between a table and its file; all 93 rows of the coverage table have an epic. `trace` still answers `clean: false` for the program and for initiative 1, because it also looks for the `R` ids in the text of finished plans, which version 6 plans cannot contain and which were not to be edited. |
| 10 | No pre-release spec folder remains (none existed) | Pass. None existed and none remains. |
| 11 | Every live path resolves from the folder that holds it; paths already dead in version 6 listed apart | Pass, with three exceptions. Every `sources`, `companions`, `context` and References path resolves, and every link, except three links in the body of `story-evidence-on-cloudflare-plan.md` (story 1.13, build 5) to files in `site-studio/`: plan bodies were not to be edited. 18 links were already dead and are listed below. Prose that names an old folder is kept as history: 30 places in plan bodies, 17 in review reports, memlogs and dated evidence, and 9 in living documents that say where a search was made. |
| 12 | Outside readers rechecked after the moves | Pass, with one exception. The five listed files were updated in step 9 and their new targets exist. No code, test or CI step reads a moved path. `experiments/README.md` line 19 also links to the change proposal of 2026-12-23 at its old path; this plan did not list it, so it was left and is now dead. `AGENTS.md` still names old paths; the session that ordered the migration rewrites it. |
| 13 | `active_initiative` names the program and `core.output_folder` resolves to the store | Pass. `active_initiative` is `program-physecdesign`, `core.output_folder` is `_bmad-output`, and `tickets.py status` with no folder opens the program. |
| 14 | No module config key names a moved folder (none does) | Pass. No configuration key names a moved folder. |
| 15 | The store is in this repository only | Pass. No workspace is set; the store is in this repository only. |
| 16 | The backup holds every file the sources held; no commit includes it | Pass. The backup holds 555 files and 14,552,818 bytes of `_bmad-output/`, as before; no commit names it. |
| 17 | This plan records every question, answer, the backup's path and each item's result | Pass. Questions, answers and the backup's path are above; results, rulings and exceptions are in this section. |

The checks were run on 2026-12-23 with `scripts/step8_verify.py`, `scripts/check_thin.py` and `scripts/check_find.py`, and can be repeated.

### `Done when` lists, confirmed by the product owner on 2026-12-23

Each list is in its initiative's file, with the confirmation recorded under Notes. The plan was `draft` until then.

**Initiative 1, Epic 1: Install, sign in and manage people**

- On a fresh Cloudflare installation the installer creates the first administrator with the set-up code, and set-up is then closed.
- An invited person can accept, sign in with two-step verification, manage their own account and sessions, and set a new password from an administrator's link or, where email is on, from an emailed one.
- On every route the server refuses a request whose session, token or account has ended, whose role does not allow it, or whose owner is not a member of the project.
- An administrator can manage users, projects, members and settings, and an installation whose only administrator is locked out can be recovered with the recovery command.
- The activity log shows who did each account, access and settings action, marks what an agent's token did, and holds no password, code, key or token.
- A personal access token reaches no more than its owner can at that moment and is refused on every person-only and administrator-only route.

**Initiative 2, Epic 2: One shared project online**

- Two members edit different things in one project at once, each sees the other's saved change within 5 seconds, and a clash on one item is resolved without losing either edit.
- "Saved" is shown only for a change the server holds, and unsaved input survives a lost connection, lost access and an ended session while the page is open.
- Buildings, floors, plans, equipment, coverage, routes, notes and photos of a project are kept on the server and are the same after a reload and a restart.
- On the acceptance-size project, coverage, DORI and zone results say when they are incomplete, unsupported or uncertain, and never show a stale result as final.
- A project saved by the prototype can be brought in with its records and files.
- The same build runs on an organisation's own server over HTTPS, passes the self-hosted smoke suite, and keeps acknowledged records after a crash or power loss.

**Initiative 3, Epic 3: A workspace that holds the whole job**

- Every project opens in the shared frame, with its eight areas each at its own address and the content the prototype had still reachable.
- Every status in the app is shown by the shared status components with a label and a shape as well as a colour, and unknown or incomplete values are never blank or zero.
- The readability problems measured in the prototype are fixed: text meets 4.5:1 contrast, focus is visible, and the app is usable at 200% zoom.
- Equipment has a full page with search, filters and an export that agrees with what is on screen, and a device's details are in the tabbed inspector.

**Initiative 4, Epic 4: Design, estimate and issue**

- A named revision never changes after it is saved, can be compared with another, and can be restored into the working design without losing later history.
- The estimate and the capacity figures agree with independent arithmetic and name every input that is missing.
- A revision can be reviewed by account or by reviewer link, or its review bypassed with a reason, and each outcome is shown as what it was.
- Exactly one revision is the issued design of a scope, and superseding it leaves the earlier one readable.
- A Design package is made from one saved revision within its size limits, and a retained edition downloads later exactly as first made.

**Initiative 5, Epic 5: Install, test and close out in the field**

- On a phone, a technician finds a device, sees the issued requirement beside the working record, and records Installed, Configured, check results, notes and photos.
- Each attempt at a check is kept, a retest adds to it, and a change on site flags the checks it affects until they are retested or cleared with a reason.
- Bypassed, not installed, Fail, Not tested and Not applicable stay distinct in remaining work, in counts and in the packages.
- Issues and reliability runs show their full history and appear in closeout as they stand.
- A scope closes as Completed or as Closed with outstanding items, its closeout record is fixed, and its Closeout package can be made and kept.
- A lost connection or a conflict on a phone loses no pending input and is never shown as saved.

**Initiative 6, Epic 6: Existing sites and return visits**

- A CSV or Excel inventory is mapped, previewed and applied, and applying it again creates no duplicate and overwrites nothing without a choice.
- Imported devices wait in Awaiting placement until they are placed and verified on site, and the surveyed baseline stays distinct from later changes.
- The current installation, the proposed design and the changes between them can each be viewed, with a planned action for each existing device.
- A removed device is archived with its evidence and connections, and can be restored as the same device or linked to its replacement.
- A closed property reopens for later work with unresolved issues carried forward once and earlier closeout records unchanged.
- Warranties, service visits and external tickets are recorded on a property, and an external ticket's link is never fetched by the server.

**Initiative 7, Epic 7: Extended modelling**

- A camera with several views or streams counts as one physical device in schedules, estimates and capacity, and each view is analysed on its own.
- A pan/tilt/zoom camera's resting view, stored positions and reach are shown separately, and reach is never counted as live coverage.
- Doors, closets, ports and site annotations are records of their own, and a port is never claimed twice without a warning.
- A cable run between floors is one physical run through named risers, and the length ledger agrees with independent arithmetic.
- Removing, restoring or deleting a device leaves its ports and cable ends marked for review rather than silently changed.
- The packages include sheets for the extended model.

**Initiative 8, Epic 8: Backups and recovery**

- Every project and the installation's own data are backed up daily, old generations rotate as stated, and a failed or late backup is shown to administrators.
- A project restored into a separate copy is checked before it can become current, and the project it replaces is kept.
- A whole installation is recovered on each host within 60 minutes in the prepared recovery environment, and recovery without the key says what is lost.
- A portable backup of the full 8 GiB project is made within 10 minutes and restored within 15, on the same host and on the other.
- A backup that is damaged, does not match or comes from a newer version is refused with an explanation and changes nothing.

**Initiative 9, Epic 9: Install from published instructions and update from the interface**

- A person following only the published instructions installs a release on a fresh self-hosted server and on a fresh Cloudflare account.
- Only a release with a valid signature and a newer version can be installed, and an administrator sees when one is available.
- An administrator updates each kind of installation with one action, and people see what is happening while it runs.
- An update broken at any step ends on the earlier version with the earlier data, or says plainly that it could not, and never reports success.
- A complete backup is taken before every update, and no acknowledged change is lost.

**Initiative 10, Epic 10: Acceptance**

- The acceptance fixtures and the workload manifest are confirmed by the product owner before anything is measured.
- On Cloudflare, at least 19 of 20 trials of each timed operation meet their target, and each long job meets its bound three times.
- Accuracy and arithmetic agree with the independent reference values within the PRD's tolerances.
- The journeys and the required field tasks are completed on the declared devices and browsers, with SM-1 to SM-4 shown by recorded evidence.
- The same run passes on a self-hosted installation, and a project moves between the hosts in both directions, before self-hosting is described as supported.

**Initiative 11, Epic 11: Work with AI agents**

- A developer can connect an agent from the published API description or the MCP endpoint alone, on Cloudflare and on a private network.
- An agent gets the same coverage, estimate and import results as a person using the app.
- Text written by others reaches an agent marked with its source.
- An agent's attempt to approve, issue, close out or record a field result is refused.
- On both hosts, an MCP client acting for an Editor imports an inventory, places a camera, reads its coverage and saves a named draft, all recorded as via agent, and a person then approves it (SM-7).

**Initiative 12, Epic 12: Known limits and fixes**

- A change made while an update runs is kept exactly once, and one failing background job does not stop the others.
- Set-up, invitations, resets and password changes refuse common passwords and say why.
- Every limit accepted until after the proof of concept is listed in `accepted-limits.md` with its place in Jira, and none is recorded as fixed.
- No fault found in finished work is left without a story here, a planned story that takes it, or an accepted limit.

### Rulings made while the migration ran

1. **Ids of build files with no line in `stories.yaml`.** The file's own number where free; else the next number after the highest used, in the order spec folder files first, then implementation records by date and name. Story 1.6's review rounds are therefore 10 to 15, not the 73 to 78 of the preview.
2. **Story 1.11, builds 2 to 7** are `done`. Each was confirmed: its commit is in the history of pull request 23's merge (`d03b5af`) and touches the files its spec names (`9232a4e`, `3f4da79`, `a3a2f5e`, `5aa0cbe` with `13b0909`, `f5decc0`, `1582022`).
3. **`dropped`** is accepted by `tickets.py` on a plan, so story 1.7 build 5 and story 1.18 build 4b carry it.
4. **Build type `acceptance`** (two plans) is not a version 7 type. They are `chore`, with the original in `v6_type`.
5. **`spec-1-20-whole-story-review-1.md`** had no frontmatter. It was given one (type `chore`, status `done`, created 2026-12-12 from git), above an unchanged body.
6. **`covers` of an entry** comes from the build file's own "Covers" sentence, else from the criteria it owns or supports in `acceptance-trace.md`, else from its description. The capability "deferred items are met" goes to the builds that `deferred-intake.md` names. Story 1.2 build 4 was read by hand. Fix and review records cover nothing.
7. **`after` of an entry** holds only what is declared as needed, not mere order. The builds of stories 1.2 to 1.4 and 1.17 declare nothing.
8. **`verify` of an entry** is one line that points to the criteria it owns and to the plan's checks; version 6 had no such field.
9. **Dependencies between epics** come from `epics.md`: stories 1.20 and 1.21 from their notes, and the stories of Epic 9 from its "Depends on" paragraph. Needs that cross initiatives are held by the initiatives, because an epic can only wait on an epic beside it.
10. **Epic 12's Jira key**, SCRUM-311, is not in the key map; `epics.md` states it. Stories 1.20, 1.21, 12.1 and 12.2 are SCRUM-352, SCRUM-353, SCRUM-412 and SCRUM-413, read from Jira by label.
11. **Rendered epic files** put the version 6 sections with binding rules (such as "The server's rules first") under Constraints. Decisions and code maps are not copied; References names the archived `SPEC.md` that holds them. A person's name was replaced with "the product owner", except in quoted requirement text and in Source criteria.
12. **The checkpoints and session instructions** in `stories.yaml` were not carried into the finished entries; the archived file keeps them.
13. **The 20 epic files of built stories with a spec folder** were written in step 4, with their sources, and not in step 3.
14. **A link that was dead before** is kept as written. Historical records keep old paths in their prose; their links and frontmatter were updated.

### Links already dead in version 6

- `sources/confirmed-cable-lifecycle-extract.md` (6) and `sources/confirmed-interfloor-routing-extract.md` (4), in the PRD folder: links to `site-studio/src/` files with a line number after the name. The files exist.
- `sources/finalization-readiness-after-acceptance.md`, in the PRD folder: `.agents/skills/bmad-prd/SKILL.md`.
- The change proposals of 2026-11-20 (1), 2026-12-10 (3) and 2026-12-11 (3): links to themselves, quoted as text for `epics.md`.

## The tree in full

The tables below were produced by a script from `epics.md`, `sprint-status.yaml`, the 20 `stories.yaml` files, the build files' frontmatter and the Jira key map. Ids shown for build files that have no line in `stories.yaml` are a preview; the session assigns the file's own number where free, else the next unused one.

### Initiatives (the twelve version 6 epics)

| Id | Folder | Title | Status | Jira |
|---|---|---|---|---|
| 1 | `initiative-accounts` | Epic 1: Install, sign in and manage people | done | SCRUM-4 |
| 2 | `initiative-shared-project` | Epic 2: One shared project online | none set | SCRUM-13 |
| 3 | `initiative-workspace` | Epic 3: A workspace that holds the whole job | none set | SCRUM-10 |
| 4 | `initiative-design-and-issue` | Epic 4: Design, estimate and issue | none set | SCRUM-14 |
| 5 | `initiative-field-work` | Epic 5: Install, test and close out in the field | none set | SCRUM-20 |
| 6 | `initiative-existing-sites` | Epic 6: Existing sites and return visits | none set | SCRUM-12 |
| 7 | `initiative-modelling` | Epic 7: Extended modelling | none set | SCRUM-21 |
| 8 | `initiative-backups` | Epic 8: Backups and recovery | none set | SCRUM-11 |
| 9 | `initiative-updates` | Epic 9: Install from published instructions and update from the interface | none set | SCRUM-7 |
| 10 | `initiative-acceptance` | Epic 10: Acceptance | none set | SCRUM-8 |
| 11 | `initiative-ai-agents` | Epic 11: Work with AI agents | none set | SCRUM-9 |
| 12 | `initiative-fixes` | Epic 12: Known limits and fixes | none set | none |

### Epics (the 179 version 6 stories)


**Initiative 1, `initiative-accounts`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 1.1 | `epic-run-the-app-on-cloudflare` | Run the app on Cloudflare with a portable server core | done | SCRUM-5 | 1 |
| 1.2 | `epic-set-up-a-new-installation` | Set up a new installation | done | SCRUM-6 | 5 |
| 1.3 | `epic-sign-in-and-sign-out` | Sign in and sign out | done | SCRUM-16 | 4 |
| 1.4 | `epic-invite-a-person` | Invite a person | done | SCRUM-28 | 3 |
| 1.5 | `epic-two-step-verification` | Two-step verification | done | SCRUM-36 | 9 |
| 1.6 | `epic-my-account-and-sessions` | My account and sessions | done | SCRUM-47 | 19 |
| 1.7 | `epic-projects-list-and-creating` | Projects list and creating a project | done | SCRUM-57 | 8 |
| 1.8 | `epic-project-membership` | Project membership and the access gate | done | SCRUM-69 | 9 |
| 1.9 | `epic-installation-roles-deactivation` | Installation roles, deactivation and the last administrator | done | SCRUM-80 | 4 |
| 1.10 | `epic-administration-users` | Administration: users | done | SCRUM-90 | 7 |
| 1.11 | `epic-administration-reset-links` | Administration: reset links and two-step control | done | SCRUM-100 | 7 |
| 1.12 | `epic-administration-projects` | Administration: projects and members | done | SCRUM-108 | 5 |
| 1.13 | `epic-recovery-when-the-only` | Recovery when the only administrator is locked out | done | SCRUM-119 | 5 |
| 1.14 | `epic-activity-log` | Activity log | done | SCRUM-130 | 9 |
| 1.15 | `epic-settings-installation-sign` | Settings: installation, sign-in and maps | done | SCRUM-139 | 6 |
| 1.16 | `epic-require-two-step-verification` | Require two-step verification for everyone | done | SCRUM-150 | 7 |
| 1.17 | `epic-optional-email-and-forgotten` | Optional email and forgotten passwords | done | SCRUM-156 | 12 |
| 1.18 | `epic-experiment-r13-email-by-smtp` | Experiment R13: email by SMTP on both hosts | done | SCRUM-163 | 11 |
| 1.19 | `epic-personal-access-tokens` | Personal access tokens for agents | done | SCRUM-170 | 16 |
| 1.20 | `epic-theme-tokens-for-the-app` | Theme tokens for the app's styles | done | none | 9 |
| 1.21 | `epic-shared-classes-and-components` | Shared classes and components for the app's screens | done | none | 13 |

**Initiative 2, `initiative-shared-project`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 2.1 | `epic-open-a-project-as-a-member` | Open a project as a member and work in it together | not started (thin, `refined: false`) | SCRUM-25 |  |
| 2.2 | `epic-save-edits-to-the-shared-project` | Save edits to the shared project and show the save state | not started (thin, `refined: false`) | SCRUM-40 |  |
| 2.3 | `epic-keep-unsaved-edits-through` | Keep unsaved edits through a lost connection, lost access or an ended session | not started (thin, `refined: false`) | SCRUM-51 |  |
| 2.4 | `epic-see-other-people-s-changes` | See other people's changes within seconds | not started (thin, `refined: false`) | SCRUM-63 |  |
| 2.5 | `epic-resolve-a-conflict-without` | Resolve a conflict without losing either edit | not started (thin, `refined: false`) | SCRUM-75 |  |
| 2.6 | `epic-buildings-and-floors` | Buildings and floors on the server, with guarded deletion | not started (thin, `refined: false`) | SCRUM-85 |  |
| 2.7 | `epic-property-lookup-and-map-views` | Property lookup and map views | not started (thin, `refined: false`) | SCRUM-97 |  |
| 2.8 | `epic-import-align-and-lock-a-plan` | Import, align and lock a plan | not started (thin, `refined: false`) | SCRUM-110 |  |
| 2.9 | `epic-plans-stored-on-the-server` | Plans stored on the server with their originals | not started (thin, `refined: false`) | SCRUM-116 |  |
| 2.10 | `epic-equipment-as-individual-records` | Equipment as individual records, findable across the property | not started (thin, `refined: false`) | SCRUM-129 |  |
| 2.11 | `epic-acceptance-size-test-project` | Acceptance-size test project and first timings | not started (thin, `refined: false`) | SCRUM-134 |  |
| 2.12 | `epic-coverage-computed-off-the-main` | Coverage computed off the main thread, with an honest status | not started (thin, `refined: false`) | SCRUM-144 |  |
| 2.13 | `epic-dori-and-zone-targets` | DORI and zone targets, with uncertain results flagged | not started (thin, `refined: false`) | SCRUM-153 |  |
| 2.14 | `epic-sampling-no-coarser-than-1-m` | Sampling no coarser than 1 m, a time allowance and saved summaries | not started (thin, `refined: false`) | SCRUM-160 |  |
| 2.15 | `epic-cable-routes-on-one-floor` | Cable routes on one floor | not started (thin, `refined: false`) | SCRUM-167 |  |
| 2.16 | `epic-survey-notes-and-measurements` | Survey notes and measurements as separate entries | not started (thin, `refined: false`) | SCRUM-173 |  |
| 2.17 | `epic-survey-photos-kept-with-their` | Survey photos kept with their originals | not started (thin, `refined: false`) | SCRUM-179 |  |
| 2.18 | `epic-undo-and-redo-my-own-recent` | Undo and redo my own recent edits | not started (thin, `refined: false`) | SCRUM-183 |  |
| 2.19 | `epic-delete-an-accidental-draft` | Delete an accidental draft device | not started (thin, `refined: false`) | SCRUM-186 |  |
| 2.20 | `epic-bring-in-a-project-saved` | Bring in a project saved by the prototype | not started (thin, `refined: false`) | SCRUM-191 |  |
| 2.21 | `epic-run-site-survey-design-on-your` | Run Site Survey Design on your own server over HTTPS | not started (thin, `refined: false`) | SCRUM-193 |  |
| 2.22 | `epic-run-behind-your-own-https-proxy` | Run behind your own HTTPS proxy | not started (thin, `refined: false`) | SCRUM-194 |  |
| 2.23 | `epic-deployment-key-and-administrator` | Deployment key and administrator recovery on your own server | not started (thin, `refined: false`) | SCRUM-195 |  |
| 2.24 | `epic-self-hosted-smoke-suite` | Self-hosted smoke suite for accounts and the shared project | not started (thin, `refined: false`) | SCRUM-196 |  |
| 2.25 | `epic-files-on-the-server-s-own-disk` | Files on the server's own disk | not started (thin, `refined: false`) | SCRUM-197 |  |
| 2.26 | `epic-records-survive-crashes` | Records survive crashes and power loss | not started (thin, `refined: false`) | SCRUM-198 |  |

**Initiative 3, `initiative-workspace`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 3.1 | `epic-project-frame` | Project frame | not started (thin, `refined: false`) | SCRUM-19 |  |
| 3.2 | `epic-eight-areas-each-with-its-own` | Eight areas, each with its own address | not started (thin, `refined: false`) | SCRUM-29 |  |
| 3.3 | `epic-status-language-components` | Status language components | not started (thin, `refined: false`) | SCRUM-38 |  |
| 3.4 | `epic-readable-text-contrast-targets` | Readable text, contrast, targets and focus | not started (thin, `refined: false`) | SCRUM-48 |  |
| 3.5 | `epic-plan-workspace-regrouped` | Plan workspace regrouped | not started (thin, `refined: false`) | SCRUM-61 |  |
| 3.6 | `epic-equipment-as-a-full-page` | Equipment as a full page | not started (thin, `refined: false`) | SCRUM-71 |  |
| 3.7 | `epic-device-inspector-with-tabs` | Device inspector with tabs | not started (thin, `refined: false`) | SCRUM-84 |  |

**Initiative 4, `initiative-design-and-issue`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 4.1 | `epic-save-named-revisions-and-list` | Save named revisions and list them in the Records timeline | not started (thin, `refined: false`) | SCRUM-30 |  |
| 4.2 | `epic-compare-revisions-and-restore` | Compare revisions and restore one into the working design | not started (thin, `refined: false`) | SCRUM-41 |  |
| 4.3 | `epic-more-equipment-types-and-device` | More equipment types and device fields | not started (thin, `refined: false`) | SCRUM-56 |  |
| 4.4 | `epic-camera-model-templates` | Camera-model templates | not started (thin, `refined: false`) | SCRUM-65 |  |
| 4.5 | `epic-estimate-with-labour-percentage` | Estimate with labour, percentage lines and subsystems | not started (thin, `refined: false`) | SCRUM-78 |  |
| 4.6 | `epic-capacity-estimates` | Capacity estimates | not started (thin, `refined: false`) | SCRUM-91 |  |
| 4.7 | `epic-approval-assignments` | Approval assignments | not started (thin, `refined: false`) | SCRUM-102 |  |
| 4.8 | `epic-request-a-review-comment` | Request a review, comment and decide by account | not started (thin, `refined: false`) | SCRUM-112 |  |
| 4.9 | `epic-bypass-a-review-and-the-review` | Bypass a review, and the review state of a revision | not started (thin, `refined: false`) | SCRUM-122 |  |
| 4.10 | `epic-reviewer-links-open-one-revision` | Reviewer links: open one revision, comment and decide | not started (thin, `refined: false`) | SCRUM-132 |  |
| 4.11 | `epic-reviewer-links-replace-revoke` | Reviewer links: replace, revoke, expire and oversee | not started (thin, `refined: false`) | SCRUM-142 |  |
| 4.12 | `epic-issue-a-design-as-the-current` | Issue a design as the current reference | not started (thin, `refined: false`) | SCRUM-148 |  |
| 4.13 | `epic-supersede-an-issued-design` | Supersede an issued design and compare it with the working project | not started (thin, `refined: false`) | SCRUM-155 |  |
| 4.14 | `epic-cancel-a-proposal-and-correct` | Cancel a proposal and correct a record | not started (thin, `refined: false`) | SCRUM-164 |  |
| 4.15 | `epic-design-package-contents-drawn` | Design package: contents drawn from a saved revision | not started (thin, `refined: false`) | SCRUM-171 |  |
| 4.16 | `epic-design-package-page-layout` | Design package: page layout and options | not started (thin, `refined: false`) | SCRUM-176 |  |
| 4.17 | `epic-design-package-volumes-upload` | Design package: volumes, upload and verification | not started (thin, `refined: false`) | SCRUM-181 |  |
| 4.18 | `epic-design-package-editions-kept` | Design package: editions kept exactly | not started (thin, `refined: false`) | SCRUM-187 |  |

**Initiative 5, `initiative-field-work`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 5.1 | `epic-field-shell-and-the-issued` | Field shell and the issued-design chip | not started (thin, `refined: false`) | SCRUM-32 |  |
| 5.2 | `epic-find-a-device-in-the-field` | Find a device in the field | not started (thin, `refined: false`) | SCRUM-42 |  |
| 5.3 | `epic-the-device-sheet-and-the-issued` | The device sheet and the issued reference | not started (thin, `refined: false`) | SCRUM-55 |  |
| 5.4 | `epic-mark-work-installed` | Mark work Installed and Configured | not started (thin, `refined: false`) | SCRUM-67 |  |
| 5.5 | `epic-reverse-a-mistaken-mark` | Reverse a mistaken mark | not started (thin, `refined: false`) | SCRUM-72 |  |
| 5.6 | `epic-report-a-change-found-on-site` | Report a change found on site | not started (thin, `refined: false`) | SCRUM-88 |  |
| 5.7 | `epic-checklists-and-starters` | Checklists and starters | not started (thin, `refined: false`) | SCRUM-93 |  |
| 5.8 | `epic-checklist-expectations` | Checklist expectations in revisions and the Design package | not started (thin, `refined: false`) | SCRUM-98 |  |
| 5.9 | `epic-record-a-check-s-outcome` | Record a check's outcome | not started (thin, `refined: false`) | SCRUM-113 |  |
| 5.10 | `epic-attempts-retests-and-corrections` | Attempts, retests and corrections | not started (thin, `refined: false`) | SCRUM-115 |  |
| 5.11 | `epic-photos-and-notes-as-evidence` | Photos and notes as evidence for a check | not started (thin, `refined: false`) | SCRUM-117 |  |
| 5.12 | `epic-large-photos-over-a-poor` | Large photos over a poor connection | not started (thin, `refined: false`) | SCRUM-124 |  |
| 5.13 | `epic-a-change-on-site-flags` | A change on site flags the checks it affects | not started (thin, `refined: false`) | SCRUM-138 |  |
| 5.14 | `epic-definition-changes-added-checks` | Definition changes, added checks and clearing a flag | not started (thin, `refined: false`) | SCRUM-141 |  |
| 5.15 | `epic-phase-progress-remaining-work` | Phase progress, remaining work and the contradiction warning | not started (thin, `refined: false`) | SCRUM-146 |  |
| 5.16 | `epic-site-checks` | Site checks | not started (thin, `refined: false`) | SCRUM-147 |  |
| 5.17 | `epic-raise-and-track-issues` | Raise and track issues | not started (thin, `refined: false`) | SCRUM-161 |  |
| 5.18 | `epic-issues-in-remaining-work-counts` | Issues in remaining work, counts and the Design package | not started (thin, `refined: false`) | SCRUM-162 |  |
| 5.19 | `epic-define-a-reliability-period` | Define a reliability period | not started (thin, `refined: false`) | SCRUM-166 |  |
| 5.20 | `epic-start-end-and-stop-a-run` | Start, end and stop a run | not started (thin, `refined: false`) | SCRUM-169 |  |
| 5.21 | `epic-downtime-log-and-availability` | Downtime log and availability | not started (thin, `refined: false`) | SCRUM-175 |  |
| 5.22 | `epic-the-outcome-of-a-run` | The outcome of a run | not started (thin, `refined: false`) | SCRUM-177 |  |
| 5.23 | `epic-choose-completed-or-closed` | Choose Completed or Closed with outstanding items | not started (thin, `refined: false`) | SCRUM-180 |  |
| 5.24 | `epic-close-the-scope-and-write` | Close the scope and write the closeout record | not started (thin, `refined: false`) | SCRUM-182 |  |
| 5.25 | `epic-a-closed-scope-and-a-project` | A closed scope, and a project with no active scope | not started (thin, `refined: false`) | SCRUM-185 |  |
| 5.26 | `epic-final-acceptance-of-the-closeout` | Final acceptance of the closeout record | not started (thin, `refined: false`) | SCRUM-189 |  |
| 5.27 | `epic-closeout-package` | Closeout package | not started (thin, `refined: false`) | SCRUM-190 |  |
| 5.28 | `epic-lost-connection-and-conflicts` | Lost connection and conflicts on a phone | not started (thin, `refined: false`) | SCRUM-192 |  |

**Initiative 6, `initiative-existing-sites`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 6.1 | `epic-existing-equipment-condition` | Existing equipment, condition, provenance and the surveyed baseline | not started (thin, `refined: false`) | SCRUM-24 |  |
| 6.2 | `epic-choose-an-inventory-file` | Choose an inventory file and sheet | not started (thin, `refined: false`) | SCRUM-34 |  |
| 6.3 | `epic-map-inventory-columns` | Map inventory columns | not started (thin, `refined: false`) | SCRUM-46 |  |
| 6.4 | `epic-review-import-rows-and-match` | Review import rows and match them to devices | not started (thin, `refined: false`) | SCRUM-53 |  |
| 6.5 | `epic-apply-an-import-and-re-import` | Apply an import and re-import safely | not started (thin, `refined: false`) | SCRUM-64 |  |
| 6.6 | `epic-awaiting-placement-and-verifying` | Awaiting placement, and verifying on site | not started (thin, `refined: false`) | SCRUM-76 |  |
| 6.7 | `epic-bulk-cleanup-of-mistaken-records` | Bulk cleanup of mistaken records | not started (thin, `refined: false`) | SCRUM-86 |  |
| 6.8 | `epic-planned-actions-on-existing` | Planned actions on existing equipment | not started (thin, `refined: false`) | SCRUM-99 |  |
| 6.9 | `epic-current-installation-proposed` | Current installation, Proposed design and Changes | not started (thin, `refined: false`) | SCRUM-106 |  |
| 6.10 | `epic-work-scope-categories` | Work scope categories | not started (thin, `refined: false`) | SCRUM-121 |  |
| 6.11 | `epic-record-a-removal-and-archive` | Record a removal and archive the device | not started (thin, `refined: false`) | SCRUM-126 |  |
| 6.12 | `epic-review-a-removal-and-settle-its` | Review a removal and settle its cable ends | not started (thin, `refined: false`) | SCRUM-133 |  |
| 6.13 | `epic-restore-the-same-device` | Restore the same device | not started (thin, `refined: false`) | SCRUM-145 |  |
| 6.14 | `epic-reconnect-a-restored-device` | Reconnect a restored device, or link a replacement | not started (thin, `refined: false`) | SCRUM-154 |  |
| 6.15 | `epic-reopen-for-later-work-carrying` | Reopen for later work, carrying issues forward | not started (thin, `refined: false`) | SCRUM-159 |  |
| 6.16 | `epic-archive-and-un-archive-a-project` | Archive and un-archive a project | not started (thin, `refined: false`) | SCRUM-168 |  |
| 6.17 | `epic-warranty-records` | Warranty records | not started (thin, `refined: false`) | SCRUM-174 |  |
| 6.18 | `epic-service-visits` | Service visits | not started (thin, `refined: false`) | SCRUM-178 |  |
| 6.19 | `epic-start-a-service-visit-when-no` | Start a service visit when no scope is active | not started (thin, `refined: false`) | SCRUM-184 |  |
| 6.20 | `epic-external-tickets-on-issues` | External tickets on issues, visits and warranties | not started (thin, `refined: false`) | SCRUM-188 |  |

**Initiative 7, `initiative-modelling`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 7.1 | `epic-cameras-with-several-views` | Cameras with several views and streams | not started (thin, `refined: false`) | SCRUM-33 |  |
| 7.2 | `epic-pan-tilt-zoom-cameras-stored` | Pan/tilt/zoom cameras: stored positions and the resting view | not started (thin, `refined: false`) | SCRUM-45 |  |
| 7.3 | `epic-pan-tilt-zoom-cameras-reach` | Pan/tilt/zoom cameras: reach on demand | not started (thin, `refined: false`) | SCRUM-52 |  |
| 7.4 | `epic-doors-and-gates-with-linked` | Doors and gates with linked components | not started (thin, `refined: false`) | SCRUM-62 |  |
| 7.5 | `epic-site-annotations` | Site annotations | not started (thin, `refined: false`) | SCRUM-74 |  |
| 7.6 | `epic-closets-and-port-schedules` | Closets and port schedules | not started (thin, `refined: false`) | SCRUM-82 |  |
| 7.7 | `epic-port-claims-power-and-capacity` | Port claims, power and capacity | not started (thin, `refined: false`) | SCRUM-94 |  |
| 7.8 | `epic-ports-through-removal` | Ports through removal, restoration and draft deletion | not started (thin, `refined: false`) | SCRUM-107 |  |
| 7.9 | `epic-cable-runs-between-floors` | Cable runs between floors through named risers | not started (thin, `refined: false`) | SCRUM-120 |  |
| 7.10 | `epic-the-length-ledger` | The length ledger | not started (thin, `refined: false`) | SCRUM-127 |  |
| 7.11 | `epic-package-sheets-for-the-extended` | Package sheets for the extended model | not started (thin, `refined: false`) | SCRUM-137 |  |

**Initiative 8, `initiative-backups`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 8.1 | `epic-daily-backup-of-each-project` | Daily backup of each project and of the installation's data | not started (thin, `refined: false`) | SCRUM-23 |  |
| 8.2 | `epic-backup-area-kept-generations` | Backup area, kept generations and rotation | not started (thin, `refined: false`) | SCRUM-35 |  |
| 8.3 | `epic-backups-screen-and-backup-status` | Backups screen and backup status | not started (thin, `refined: false`) | SCRUM-44 |  |
| 8.4 | `epic-restore-a-project-into` | Restore a project into a separate copy and check it | not started (thin, `refined: false`) | SCRUM-59 |  |
| 8.5 | `epic-make-the-checked-copy-current` | Make the checked copy current | not started (thin, `refined: false`) | SCRUM-68 |  |
| 8.6 | `epic-experiment-r3-time-a-full-size` | Experiment R3: time a full-size project restore on both hosts | not started (thin, `refined: false`) | SCRUM-77 |  |
| 8.7 | `epic-recover-a-whole-installation` | Recover a whole installation | not started (thin, `refined: false`) | SCRUM-87 |  |
| 8.8 | `epic-recovery-without-the-key` | Recovery without the key, and backups that do not match | not started (thin, `refined: false`) | SCRUM-101 |  |
| 8.9 | `epic-time-a-whole-installation` | Time a whole-installation recovery on both hosts | not started (thin, `refined: false`) | SCRUM-109 |  |
| 8.10 | `epic-create-and-download-a-portable` | Create and download a portable backup | not started (thin, `refined: false`) | SCRUM-118 |  |
| 8.11 | `epic-import-a-portable-backup` | Import a portable backup as a new project | not started (thin, `refined: false`) | SCRUM-128 |  |
| 8.12 | `epic-replace-a-live-project` | Replace a live project from a portable backup | not started (thin, `refined: false`) | SCRUM-135 |  |
| 8.13 | `epic-experiment-r5-and-moving` | Experiment R5 and moving a project between hosts | not started (thin, `refined: false`) | SCRUM-143 |  |
| 8.14 | `epic-limits-and-usage` | Limits and usage | not started (thin, `refined: false`) | SCRUM-152 |  |

**Initiative 9, `initiative-updates`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 9.1 | `epic-published-installation` | Published installation instructions | not started (thin, `refined: false`) | SCRUM-22 |  |
| 9.2 | `epic-signed-public-releases` | Signed public releases | not started (thin, `refined: false`) | SCRUM-26 |  |
| 9.3 | `epic-the-update-record-and-one` | The update record and one version at a time | not started (thin, `refined: false`) | SCRUM-39 |  |
| 9.4 | `epic-data-conversions-the-health` | Data conversions, the health check and the way back to backed-up data | not started (thin, `refined: false`) | SCRUM-50 |  |
| 9.5 | `epic-experiment-r14-a-new-runtime` | Experiment R14: a new runtime reads the previous release's data | not started (thin, `refined: false`) | SCRUM-58 |  |
| 9.6 | `epic-installed-version-and-update` | Installed version and update check | not started (thin, `refined: false`) | SCRUM-73 |  |
| 9.7 | `epic-update-a-self-hosted` | Update a self-hosted installation with one action | not started (thin, `refined: false`) | SCRUM-83 |  |
| 9.8 | `epic-what-people-see-while-an-update` | What people see while an update runs | not started (thin, `refined: false`) | SCRUM-96 |  |
| 9.9 | `epic-self-hosted-update` | Self-hosted update from the command line, and the update instructions | not started (thin, `refined: false`) | SCRUM-104 |  |
| 9.10 | `epic-when-a-self-hosted-update-fails` | When a self-hosted update fails | not started (thin, `refined: false`) | SCRUM-114 |  |
| 9.11 | `epic-experiment-r11-self-hosted-break` | Experiment R11, self-hosted: break an update at every step | not started (thin, `refined: false`) | SCRUM-123 |  |
| 9.12 | `epic-the-cloudflare-update-workflow` | The Cloudflare update workflow | not started (thin, `refined: false`) | SCRUM-131 |  |
| 9.13 | `epic-update-a-cloudflare-installation` | Update a Cloudflare installation with one action | not started (thin, `refined: false`) | SCRUM-140 |  |
| 9.14 | `epic-updating-on-cloudflare-by-hand` | Updating on Cloudflare by hand, and the update instructions | not started (thin, `refined: false`) | SCRUM-149 |  |
| 9.15 | `epic-experiment-r11-cloudflare-break` | Experiment R11, Cloudflare: break an update at every step | not started (thin, `refined: false`) | SCRUM-157 |  |

**Initiative 10, `initiative-acceptance`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 10.1 | `epic-acceptance-fixtures` | Acceptance fixtures and the workload manifest | not started (thin, `refined: false`) | SCRUM-18 |  |
| 10.2 | `epic-measure-the-timed-operations` | Measure the timed operations on Cloudflare, with one user and two | not started (thin, `refined: false`) | SCRUM-27 |  |
| 10.3 | `epic-check-accuracy-and-arithmetic` | Check accuracy and arithmetic against the reference values | not started (thin, `refined: false`) | SCRUM-37 |  |
| 10.4 | `epic-measure-the-long-jobs-and-a-full` | Measure the long jobs and a full-size recovery on Cloudflare | not started (thin, `refined: false`) | SCRUM-49 |  |
| 10.5 | `epic-walk-the-journeys-and-show` | Walk the journeys and show history and outcomes are kept honest | not started (thin, `refined: false`) | SCRUM-60 |  |
| 10.6 | `epic-show-the-tasks-on-real-devices` | Show the tasks on real devices and browsers | not started (thin, `refined: false`) | SCRUM-70 |  |
| 10.7 | `epic-show-installing-and-updating` | Show installing and updating on Cloudflare | not started (thin, `refined: false`) | SCRUM-81 |  |
| 10.8 | `epic-repeat-the-acceptance-run` | Repeat the acceptance run on a self-hosted installation | not started (thin, `refined: false`) | SCRUM-95 |  |
| 10.9 | `epic-show-both-hosts-are-one-product` | Show both hosts are one product | not started (thin, `refined: false`) | SCRUM-105 |  |

**Initiative 11, `initiative-ai-agents`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 11.1 | `epic-api-description` | API description | not started (thin, `refined: false`) | SCRUM-17 |  |
| 11.2 | `epic-mcp-endpoint` | MCP endpoint | not started (thin, `refined: false`) | SCRUM-31 |  |
| 11.3 | `epic-experiment-r17-then-coverage` | Experiment R17, then coverage and estimates for agents | not started (thin, `refined: false`) | SCRUM-43 |  |
| 11.4 | `epic-inventory-import-for-agents` | Inventory import for agents | not started (thin, `refined: false`) | SCRUM-54 |  |
| 11.5 | `epic-check-that-text-from-others` | Check that text from others reaches agents marked | not started (thin, `refined: false`) | SCRUM-66 |  |
| 11.6 | `epic-experiment-r18-and-setting-up` | Experiment R18 and setting up an agent on either host | not started (thin, `refined: false`) | SCRUM-79 |  |
| 11.7 | `epic-oauth-sign-in-for-mcp-connectors` | OAuth sign-in for MCP connectors | not started (thin, `refined: false`) | SCRUM-89 |  |
| 11.8 | `epic-acceptance-an-agent-does-real` | Acceptance: an agent does real work on both hosts | not started (thin, `refined: false`) | SCRUM-103 |  |

**Initiative 12, `initiative-fixes`**

| v6 story | Folder | Title | Status | Jira | Builds |
|---|---|---|---|---|---|
| 12.1 | `epic-changes-made-during-an-update` | Changes made during an update are kept once, and one failing job does not stop the others | not started (thin, `refined: false`) | none |  |
| 12.2 | `epic-common-passwords-are-refused` | Common passwords are refused | not started (thin, `refined: false`) | none |  |

### Stories (the version 6 build specs)


**1.2 Set up a new installation** (`epic-set-up-a-new-installation`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.2.1 | Data, rules and storage | `story-data-rules-and-storage-plan.md` | done | 67968d08 |
| 1.2.2 | Routes, retry and deploy command | `story-routes-retry-and-deploy-command-plan.md` | done | 398e0f0d |
| 1.2.3 | Playwright and the set-up page | `story-playwright-and-the-set-up-page-plan.md` | done | 08ec674e |
| 1.2.4 | Acceptance on Cloudflare | `story-acceptance-on-cloudflare-plan.md` | done | 054a8be6 |
| 1.2.5 | Code review fixes | `story-code-review-fixes-plan.md` | done | 77c9e83a |

**1.3 Sign in and sign out** (`epic-sign-in-and-sign-out`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.3.1 | Sign-in data, rules and storage | `story-sign-in-data-rules-and-storage-plan.md` | done | 61040af0 |
| 1.3.2 | Sign-in routes, cookies and services | `story-sign-in-routes-cookies-and-services-plan.md` | done | 1513ddaa |
| 1.3.3 | Sign-in page, account menu and browser tests | `story-sign-in-page-account-menu-and-browser-tests-plan.md` | done | 8e5b361e |
| 1.3.4 | Acceptance on Cloudflare | `story-acceptance-on-cloudflare-plan.md` | done | e7d40598 |

**1.4 Invite a person** (`epic-invite-a-person`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.4.1 | Invitation rules and storage | `story-invitation-rules-and-storage-plan.md` | done | 802424cd |
| 1.4.2 | Invitation routes and the page header | `story-invitation-routes-and-page-header-plan.md` | done | aec7866d |
| 1.4.3 | Invite panel, invitation page and browser tests | `story-invite-panel-invitation-page-and-browser-tests-plan.md` | done | 3a7424b6 |

**1.5 Two-step verification** (`epic-two-step-verification`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.5.1 | Two-step rules, cryptography and the deployment-key guard | `story-two-step-rules-cryptography-and-key-guard-plan.md` | done | eb8d9406 |
| 1.5.2 | Two-step storage and account actions | `story-two-step-storage-and-account-actions-plan.md` | done | fbf53512 |
| 1.5.3 | The second sign-in step in the store | `story-second-sign-in-step-in-the-store-plan.md` | done | dc33af9a |
| 1.5.4 | Routes and cookies | `story-routes-and-cookies-plan.md` | done | a260b61c |
| 1.5.5 | The self-hosted deployment key | `story-self-hosted-deployment-key-plan.md` | done | d2600baa |
| 1.5.6 | The deploy command's deployment key | `story-deploy-command-deployment-key-plan.md` | done | b7e7d660 |
| 1.5.7 | My account, set-up and the offer | `story-my-account-set-up-and-offer-plan.md` | done | 32e3dd83 |
| 1.5.8 | The second-step page | `story-second-step-page-plan.md` | done | 640d17d8 |
| 1.5.9 | Acceptance on Cloudflare | `story-acceptance-on-cloudflare-plan.md` | done | 6393b515 |

**1.6 My account and sessions** (`epic-my-account-and-sessions`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.6.1 | The deciding clock in the stores | `story-deciding-clock-in-the-stores-plan.md` | done | 143dfcd6 |
| 1.6.2a | Session limits, use and details in the store | `story-session-limits-use-and-details-plan.md` | done | 4fe29b0c |
| 1.6.2b | The session list, ending others, rotation and the tombstone | `story-session-list-ending-others-rotation-and-tombstone-plan.md` | done | 4da04524 |
| 1.6.3 | Name and password change in the store | `story-name-and-password-change-in-the-store-plan.md` | done | 323d78d5 |
| 1.6.4a | Use recording and the account read | `story-use-recording-and-the-account-read-plan.md` | done | 55239344 |
| 1.6.4b | Name, password and sign-out-others routes | `story-name-password-and-sign-out-others-routes-plan.md` | done | 199b8ba4 |
| 1.6.5 | The sign-in page's leftovers from story 1.5 | `story-sign-in-page-leftovers-plan.md` | done | ea6c4548 |
| 1.6.6 | My account's profile, password and sessions | `story-my-account-profile-password-and-sessions-plan.md` | done | 50689451 |
| 1.6.7a1 | The session-ended state and the dialog | `story-session-ended-state-and-dialog-plan.md` | done | c97057ae |
| 1.6.7a2 | Refused requests reach the dialog | `story-refused-requests-reach-the-dialog-plan.md` | done | ccb5d02c |
| 1.6.7b | The use ping and the cross-tab message | `story-use-ping-and-cross-tab-message-plan.md` | done | 2d6e4025 |
| 1.6.8 | Pending input bound to its account | `story-pending-input-bound-to-its-account-plan.md` | done | d6d09ad6 |
| 1.6.9 | Acceptance on Cloudflare (optional) | `story-acceptance-on-cloudflare-plan.md` | done | e5fbcd94 |
| 1.6.73 | Story 1.6: three unsteady browser tests (CI on 1110f9c, and a local whole-suite run) (no line in stories.yaml; entry written from the file) | `story-ci-unsteady-tests-2026-11-29-plan.md` | done | 1110f9c4 |
| 1.6.74 | Pull request 14, CodeRabbit review round 1: story 1.6 (my account and sessions) (no line in stories.yaml; entry written from the file) | `story-review-round-1-plan.md` | done | 0237d1a8 |
| 1.6.75 | Pull request 14, CodeRabbit review round 2: story 1.6 (my account and sessions) (no line in stories.yaml; entry written from the file) | `story-review-round-2-plan.md` | done | 279ffe2f |
| 1.6.76 | Pull request 14, CodeRabbit review round 3: story 1.6 (my account and sessions) (no line in stories.yaml; entry written from the file) | `story-review-round-3-plan.md` | done | de89408e |
| 1.6.77 | Pull request 14, CodeRabbit review round 4: story 1.6 (my account and sessions) (no line in stories.yaml; entry written from the file) | `story-review-round-4-plan.md` | done | 9f7eeb7c |
| 1.6.78 | Pull request 14, CodeRabbit review round 5: story 1.6 (my account and sessions) (no line in stories.yaml; entry written from the file) | `story-review-round-5-plan.md` | done | 1e8bd6e |

**1.7 Projects list and creating a project** (`epic-projects-list-and-creating`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.7.1 | The project catalogue in the store, and its routes | `story-project-catalogue-store-and-routes-plan.md` | done | fa6ed637 |
| 1.7.2 | The browser project data's owner | `story-browser-project-data-owner-plan.md` | done | fa6ed637 |
| 1.7.3 | The projects list page | `story-projects-list-page-plan.md` | done | 665b2702 |
| 1.7.4 | A project's address and clearing browser data | `story-project-address-and-clearing-plan.md` | done | 4ed7f3a7 |
| 1.7.5 | Two installations on Cloudflare (optional) | `story-acceptance-on-cloudflare-plan.md` | draft | none recorded |
| 1.7.6 | Pull request 18, review round 1: story 1.7 (projects list and creating a project) (no line in stories.yaml; entry written from the file) | `story-review-round-1-plan.md` | done | 0b3ca54c |
| 1.7.7 | Pull request 18, review round 2: story 1.7 (projects list and creating a project) (no line in stories.yaml; entry written from the file) | `story-review-round-2-plan.md` | done | ba41d2d6 |
| 1.7.8 | Pull request 18, review round 3: story 1.7 (projects list and creating a project) (no line in stories.yaml; entry written from the file) | `story-review-round-3-plan.md` | done | 9bbb31f7 |

**1.8 Project membership and the access gate** (`epic-project-membership`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.8.1 | Route classes on every declaration, and the build check | `story-route-classes-and-the-build-check-plan.md` | done | f2817ccb |
| 1.8.2 | The gate in the installation object, and the test routes | `story-the-gate-and-test-routes-plan.md` | done | f2817ccb |
| 1.8.3 | The membership functions | `story-membership-functions-plan.md` | done | f2817ccb |
| 1.8.4 | Projects and invitations on the gate | `story-projects-and-invitations-on-the-gate-plan.md` | done | f2817ccb |
| 1.8.5 | The use ping, My account and sessions on the gate | `story-account-and-sessions-on-the-gate-plan.md` | done | f2817ccb |
| 1.8.6 | Two-step verification on the gate, and the source sweep | `story-two-step-on-the-gate-and-the-sweep-plan.md` | done | f2817ccb |
| 1.8.7 | Roles on the projects list, and the browser checks | `story-projects-list-roles-and-browser-checks-plan.md` | done | f2817ccb |
| 1.8.8 | Pull request 19, review round 1: story 1.8 (project membership and the access gate) (no line in stories.yaml; entry written from the file) | `story-review-round-1-plan.md` | done | e56ea8cf |
| 1.8.9 | Pull request 19, review round 2: story 1.8 (project membership and the access gate) (no line in stories.yaml; entry written from the file) | `story-review-round-2-plan.md` | done | 63fb738 |

**1.9 Installation roles, deactivation and the last administrator** (`epic-installation-roles-deactivation`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.9.1 | The account version, the accounts read and the role change | `story-account-version-accounts-read-and-role-change-plan.md` | done | 3e7614b |
| 1.9.2 | Deactivation, reactivation and the gate | `story-deactivation-reactivation-and-the-gate-plan.md` | done | 3e7614b |
| 1.9.3 | Sign-in, memberships and names after deactivation | `story-sign-in-memberships-and-names-after-deactivation-plan.md` | done | 3e7614b |
| 1.9.4 | The page after deactivation or a role change | `story-the-page-after-deactivation-or-a-role-change-plan.md` | done | 3e7614b |

**1.10 Administration: users** (`epic-administration-users`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.10.1 | The Users read and last sign-in | `story-the-users-read-and-last-sign-in-plan.md` | done | ad15532 |
| 1.10.2 | Rename, email change and sign out everywhere | `story-rename-email-change-and-sign-out-everywhere-plan.md` | done | ad15532 |
| 1.10.3 | Inviting with projects | `story-inviting-with-projects-plan.md` | done | ad15532 |
| 1.10.4 | The Administration area and the Users table | `story-the-administration-area-and-the-users-table-plan.md` | done | ad15532 |
| 1.10.5 | The invite panel in Users | `story-the-invite-panel-in-users-plan.md` | done | ad15532 |
| 1.10.6 | A user's detail | `story-a-users-detail-plan.md` | done | ad15532 |
| 1.10.7 | Email change and sign out everywhere on the page | `story-email-change-and-sign-out-everywhere-on-the-page-plan.md` | done | ad15532 |

**1.11 Administration: reset links and two-step control** (`epic-administration-reset-links`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.11.1 | Reset links and cancelling in the store | `story-reset-links-and-cancelling-in-the-store-plan.md` | done | ab71555 |
| 1.11.2 | Using a reset link | `story-using-a-reset-link-plan.md` | ready-for-dev | ab71555 |
| 1.11.3 | Two-step reset and requirement in the store | `story-two-step-reset-and-requirement-in-the-store-plan.md` | ready-for-dev | ab71555 |
| 1.11.4 | The reset page and the sign-in notice | `story-the-reset-page-and-the-sign-in-notice-plan.md` | ready-for-dev | ab71555 |
| 1.11.5 | Password and two-step in a user's detail | `story-password-and-two-step-in-a-users-detail-plan.md` | ready-for-dev | ab71555 |
| 1.11.6 | Unused links in Users | `story-unused-links-in-users-plan.md` | ready-for-dev | ab71555 |
| 1.11.7 | Set-up-only sessions and the offer | `story-set-up-only-sessions-and-the-offer-plan.md` | ready-for-dev | ab71555 |

**1.12 Administration: projects and members** (`epic-administration-projects`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.12.1 | The Projects read | `story-the-projects-read-plan.md` | done | 8ea67c1 |
| 1.12.2 | Projects in Administration | `story-projects-in-administration-plan.md` | done | 8ea67c1 |
| 1.12.3a | The members page, adding and roles | `story-the-members-page-adding-and-roles-plan.md` | done | 8ea67c1 |
| 1.12.3b | Removing, and the remaining outcomes | `story-removing-and-the-remaining-outcomes-plan.md` | done | 8ea67c1 |
| 1.12.4 | Administrators' memberships in a user's detail | `story-administrators-memberships-in-a-users-detail-plan.md` | done | 8ea67c1 |

**1.13 Recovery when the only administrator is locked out** (`epic-recovery-when-the-only`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.13.1 | The recovery command | `story-the-recovery-command-plan.md` | done | b86911a |
| 1.13.2 | Recovery in the installation object | `story-recovery-in-the-installation-object-plan.md` | done | b86911a |
| 1.13.3 | The recovery routes | `story-the-recovery-routes-plan.md` | done | b86911a |
| 1.13.4 | The recovery page | `story-the-recovery-page-plan.md` | done | b86911a |
| 1.13.5 | Evidence on Cloudflare | `story-evidence-on-cloudflare-plan.md` | done | b86911a |

**1.14 Activity log** (`epic-activity-log`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.14.1 | The log and its read | `story-the-log-and-its-read-plan.md` | done | f51009d |
| 1.14.2 | Sign-in events | `story-sign-in-events-plan.md` | done | f51009d |
| 1.14.2b | Set-up, acceptance and recovery events | `story-set-up-acceptance-and-recovery-events-plan.md` | done | f51009d |
| 1.14.3 | Own account, two-step and reset link events | `story-own-account-two-step-and-reset-link-events-plan.md` | done | f51009d |
| 1.14.3b | Administration and project events | `story-administration-and-project-events-plan.md` | done | f51009d |
| 1.14.3c | No secret in the log | `story-no-secret-in-the-log-plan.md` | done | f51009d |
| 1.14.4 | The Activity page | `story-the-activity-page-plan.md` | done | f51009d |
| 1.14.5 | The CSV export | `story-the-csv-export-plan.md` | done | f51009d |
| 1.14.6 | The export on Cloudflare | `story-the-export-on-cloudflare-plan.md` | done | f51009d |

**1.15 Settings: installation, sign-in and maps** (`epic-settings-installation-sign`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.15.1 | Shared rules, storage and the read | `story-shared-rules-storage-and-read-plan.md` | done | 15bd21a |
| 1.15.2 | The Installation group | `story-installation-group-plan.md` | done | 15bd21a |
| 1.15.3 | The Sign-in group | `story-sign-in-group-plan.md` | done | 15bd21a |
| 1.15.4 | Projects created by standard users | `story-projects-by-standard-users-plan.md` | done | 15bd21a |
| 1.15.5 | The Maps key and the settings entries | `story-maps-key-plan.md` | done | 15bd21a |
| 1.15.6 | The Settings page | `story-the-settings-page-plan.md` | done | 15bd21a |

**1.16 Require two-step verification for everyone** (`epic-require-two-step-verification`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.16.1 | The rule in the store and the gate | `story-the-rule-in-the-store-and-the-gate-plan.md` | done | 2efc27f |
| 1.16.2 | The setting's save and its entry | `story-the-setting-s-save-and-its-entry-plan.md` | done | 2efc27f |
| 1.16.3 | The Settings control, Users and the user detail | `story-settings-users-and-the-detail-plan.md` | done | 2efc27f |
| 1.16.4 | The invitation path and open pages under the setting | `story-the-invitation-path-and-open-pages-plan.md` | done | 2efc27f |
| 1.16.5 | Evidence | `story-evidence-plan.md` | done | 2efc27f |
| 1.16.6 | Story 1.16: whole-story review fixes (no line in stories.yaml; entry written from the file) | `story-whole-story-review-fixes-plan.md` | done | none recorded |
| 1.16.7 | Story 1.16: pull request 33, review round 1 (no line in stories.yaml; entry written from the file) | `story-pull-request-33-round-1-plan.md` | done | none recorded |

**1.17 Optional email and forgotten passwords** (`epic-optional-email-and-forgotten`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.17.1 | Email settings in the store | `story-email-settings-in-the-store-plan.md` | done | 2c4c7e0 |
| 1.17.2 | Sending a message, and the test message | `story-sending-and-the-test-message-plan.md` | done | 2c4c7e0 |
| 1.17.3 | Emailed reset links: issue, read and use | `story-emailed-reset-links-plan.md` | done | 2c4c7e0 |
| 1.17.4 | The job that sends reset messages | `story-the-email-job-plan.md` | done | 2c4c7e0 |
| 1.17.5 | The Forgot password request | `story-the-forgot-password-request-plan.md` | done | 2c4c7e0 |
| 1.17.6 | Emailing an invitation, and the owner's notice | `story-emailing-an-invitation-and-the-owners-notice-plan.md` | done | 2c4c7e0 |
| 1.17.7 | The Email group on the Settings page | `story-the-email-group-on-the-settings-page-plan.md` | done | 2c4c7e0 |
| 1.17.8 | Forgot password on the sign-in and reset pages | `story-forgot-password-on-the-sign-in-and-reset-pages-plan.md` | done | 2c4c7e0 |
| 1.17.9 | Email it in the invite panel, and Users | `story-email-it-in-the-invite-panel-and-users-plan.md` | done | 2c4c7e0 |
| 1.17.10 | Evidence | `story-evidence-plan.md` | done | 2c4c7e0 |
| 1.17.11 | Story 1.17: pull request 34, review round 1 (no line in stories.yaml; entry written from the file) | `story-pull-request-34-round-1-plan.md` | done | none recorded |
| 1.17.12 | Story 1.17: pull request 34, review round 2 (no line in stories.yaml; entry written from the file) | `story-pull-request-34-round-2-plan.md` | done | none recorded |

**1.18 Experiment R13: email by SMTP on both hosts** (`epic-experiment-r13-email-by-smtp`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.18.1a | The message as SMTP carries it | `story-the-message-as-smtp-carries-it-plan.md` | done | 9fff12e |
| 1.18.1b | The SMTP conversation | `story-the-smtp-conversation-plan.md` | done | 9fff12e |
| 1.18.2 | SMTP settings in the store | `story-smtp-settings-in-the-store-plan.md` | done | 9fff12e |
| 1.18.3 | Sending by SMTP | `story-sending-by-smtp-plan.md` | done | 9fff12e |
| 1.18.4 | The real run: experiment R13 on both hosts (gate) | `story-the-real-run-plan.md` | done | 9fff12e |
| 1.18.4b | Without SMTP (only after a failed gate) | `story-without-smtp-plan.md` | ready-for-dev | 9fff12e |
| 1.18.5 | The self-hosted setting and its standing check | `story-the-self-hosted-setting-and-its-check-plan.md` | done | 9fff12e |
| 1.18.6 | SMTP on the Settings page | `story-smtp-on-the-settings-page-plan.md` | done | 9fff12e |
| 1.18.7 | The invite panel and the secret fields | `story-the-invite-panel-and-the-secret-fields-plan.md` | done | 9fff12e |
| 1.18.8 | Evidence | `story-evidence-plan.md` | done | 9fff12e |
| 1.18.10 | Story 1.18: pull request 35, review round 1 (no line in stories.yaml; entry written from the file) | `story-pull-request-35-round-1-plan.md` | done | none recorded |

**1.19 Personal access tokens for agents** (`epic-personal-access-tokens`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.19.1 | The client's address | `story-the-clients-address-plan.md` | done | 2eb16e5 |
| 1.19.2 | The agent-access setting | `story-the-agent-access-setting-plan.md` | done | 2eb16e5 |
| 1.19.3 | Tokens in the store | `story-tokens-in-the-store-plan.md` | done | 2eb16e5 |
| 1.19.4 | What ends a token | `story-what-ends-a-token-plan.md` | done | 2eb16e5 |
| 1.19.4b | Tokens for administrators, on the server | `story-tokens-for-administrators-plan.md` | done | 2eb16e5 |
| 1.19.5 | The gate accepts a token | `story-the-gate-accepts-a-token-plan.md` | done | 2eb16e5 |
| 1.19.6 | Every route, with both kinds of token | `story-every-route-with-both-tokens-plan.md` | done | 2eb16e5 |
| 1.19.7 | The limits | `story-the-limits-plan.md` | done | 2eb16e5 |
| 1.19.8 | Operation identifiers | `story-operation-identifiers-plan.md` | done | 2eb16e5 |
| 1.19.9 | Activity shows agents | `story-activity-shows-agents-plan.md` | done | 2eb16e5 |
| 1.19.10 | Access tokens in My account | `story-tokens-in-my-account-plan.md` | done | 2eb16e5 |
| 1.19.11 | Agent access in Settings | `story-agent-access-in-settings-plan.md` | done | 2eb16e5 |
| 1.19.12 | Tokens in Administration | `story-tokens-in-administration-plan.md` | done | 2eb16e5 |
| 1.19.13 | The run on Cloudflare | `story-the-run-on-cloudflare-plan.md` | done | 2eb16e5 |
| 1.19.14 | Evidence | `story-evidence-plan.md` | done | 2eb16e5 |
| 1.19.12b | Story 1.19, spec 12b: wording after build 12 (no line in stories.yaml; entry written from the file) | `story-wording-after-build-12-plan.md` | done | 7ee6254 |

**1.20 Theme tokens for the app's styles** (`epic-theme-tokens-for-the-app`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.20.1 | The token file, its imports and the style test | `story-tokens-and-the-style-test-plan.md` | done | 1b92e24 |
| 1.20.2 | The computed-style capture and the base capture | `story-computed-style-capture-plan.md` | done | 1b92e24 |
| 1.20.3 | Convert sign-in, set-up, the account menu, the reset notice and the two-step dialog | `story-convert-sign-in-menu-and-dialogs-plan.md` | done | 1b92e24 |
| 1.20.4 | Convert My account and the invitation pages | `story-convert-account-and-invitation-plan.md` | done | 1b92e24 |
| 1.20.5 | Convert Administration and Activity | `story-convert-administration-and-activity-plan.md` | done | 1b92e24 |
| 1.20.6 | Convert Settings and the projects pages | `story-convert-settings-and-projects-plan.md` | done | 1b92e24 |
| 1.20.7 | The evidence | `story-evidence-plan.md` | done | 1b92e24 |
| 1.20.8 | "Story 1.20, spec 8: whole-story review fixes" (no line in stories.yaml; entry written from the file) | `story-whole-story-review-fixes-plan.md` | done | 95efdbe7 |
| 1.20.9 | "Story 1.20, spec 9: pull request 31, round 1" (no line in stories.yaml; entry written from the file) | `story-pr-31-round-1-plan.md` | done | ba62440b |

**1.21 Shared classes and components for the app's screens** (`epic-shared-classes-and-components`)

| Ref | Title | Plan file | Status | Baseline |
|---|---|---|---|---|
| 1.21.1 | components.css, its import, and the guards | `story-components-css-and-the-guards-plan.md` | done | 8edcf38 |
| 1.21.2 | The capture extended and the base captured | `story-capture-tools-and-the-base-plan.md` | done | 8edcf38 |
| 1.21.3 | Field, Message, CardPage, the two hooks and copyText | `story-field-message-cardpage-hooks-copytext-plan.md` | done | 8edcf38 |
| 1.21.4 | ModalDialog and PanelDialog, and the dialog tests | `story-dialog-shells-plan.md` | done | 8edcf38 |
| 1.21.5 | Shared classes in the JSX, part A | `story-classes-in-jsx-part-a-plan.md` | done | 8edcf38 |
| 1.21.6 | Stylesheets, part A | `story-stylesheets-part-a-plan.md` | done | 8edcf38 |
| 1.21.7 | Shared classes in the JSX, part B | `story-classes-in-jsx-part-b-plan.md` | done | 8edcf38 |
| 1.21.8 | Stylesheets, part B | `story-stylesheets-part-b-plan.md` | done | 8edcf38 |
| 1.21.9 | Evidence | `story-evidence-plan.md` | done | 8edcf38 |
| 1.21.10 | Capture fixes and a new base | `story-capture-fixes-plan.md` | done | d4519839 |
| 1.21.11 | Story 1.21: whole-story review fixes (no line in stories.yaml; entry written from the file) | `story-whole-story-review-fixes-plan.md` | done | none recorded |
| 1.21.12 | Story 1.21: pull request 32, round 1 (no line in stories.yaml; entry written from the file) | `story-pull-request-32-round-1-plan.md` | done | none recorded |
| 1.21.13 | Story 1.21: pull request 32, round 2 (no line in stories.yaml; entry written from the file) | `story-pull-request-32-round-2-plan.md` | done | none recorded |
