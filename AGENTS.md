# PhySecDesign workspace

- The product is named Site Survey Design. It was called Site Studio until 2026-11-20: the current planning documents, READMEs and the app use the new name, while the folder `site-studio/`, the Worker `site-studio-experiments`, and frozen records (PRD source snapshots, superseded drafts, review reports and decision logs) keep the old one.
- The Site Survey Design proof of concept is in `site-studio/`. Read its `AGENTS.md` before changing the application.
- Existing project context is in `site-studio/README.md`, `site-studio/POC-ROADMAP.md`, and `site-studio/design-qa.md`.
- Design references and mockups are in `design-references/` and `design-mockups/`.

## Pull request review fixes

- When fixing findings from a pull request review (CodeRabbit or a person), collect every open finding from that round, fix them together, and push one commit for the round. Do not push a commit per finding.
- After pushing, wait until CodeRabbit has finished responding to that commit before starting any further fixes. If its automatic reviews are paused, its replies on the existing threads settling counts as finished; if there are no CodeRabbit threads to settle, continue without waiting.
- Do not trigger a CodeRabbit review or resume its automatic reviews unless Kevin asks.

## Jira keys

- Every story has an item in the Jira project `SCRUM` on `kevinrbentley.atlassian.net`. Put the story's Jira key in its pull request title, for example `SCRUM-47 Story 1.6: ...`, so GitHub for Jira shows the pull request on the story.
- In a story's result file (`story-<slug>-result.md`), `ticket` is the story's number in `tickets.toml`, for example `ticket: 3`, never its Jira key; with a key, `tickets.py status` skips the file and shows the story as not built. Look at `problems` in that command's output before calling a story done.
- To find a story's key, read `tracker_id` at the top of its file in the ticket tree (see BMAD planning below). It can also be found in Jira by the label that matches the story's version 6 key, kept as `v6_key` in the `tickets.toml` beside it (JQL `project = SCRUM AND labels = "<v6_key>"`). On the workstation the same map is in `_bmad/custom/jira-key-map.json`, which is gitignored.
- Do not rename a pull request that is already open to add a key unless Kevin asks.

## Reviews and tests

- `REVIEW.md` has the questions to ask of every change under review.
- Since 2026-12-29 (the product owner): a built part gets a separate `bmad-code-review` by a fresh agent, besides the build's own review step, only where data could be lost, overwritten or seen by the wrong person; accounts, sessions and permissions are such parts. The ticket says which. Other parts have the build's own review and the review of the whole story.
- High and medium findings are fixed before the part is done. A low one is fixed if that takes a line or two; otherwise it is recorded in `accepted-limits.md` or `deferred-work.md`. Fixes that change how a page or the server keeps data are reviewed again.
- When a second review finds high or medium faults in the same mechanism, or one review finds several with one cause, do not patch it again. First write down what the mechanism is for, and weigh taking it out: by a change of what the person sees, by using a mechanism that already holds, or by one list or table in place of several. Put a change of what the person sees to the product owner as a choice, with its cost; decide the others and record the ruling.
- A story built in several parts also gets one review of the whole by a fresh agent before its pull request is marked ready, for what lies between the parts. Open the pull request as a draft as soon as the first part is built: CI then runs everything but the browser tests.
- What a result file leaves to a later story goes into `deferred-work.md` with its owner in the same commit. A note in the result file alone is not found again.
- On the Windows workstation the staging script of `bmad-code-review` fails with "Filename too long". Set `GIT_CONFIG_COUNT=1`, `GIT_CONFIG_KEY_0=core.longpaths` and `GIT_CONFIG_VALUE_0=true` in the shell for its `stage` and its `cleanup`.
- `site-studio/TESTING.md` says which tests to run, how to run the browser tests, and how to keep a failure's trace.

## BMAD planning

- Start new work from `develop`, which every story branch merges into by pull request. `main` was brought up to `develop` on 2026-12-26, for the first time since 2026-11-20; stories do not go to it.
- Open items, in order:
  1. Stories 2.5 to 2.26 are next, in order. (2.27 was built before 2.5; 2.21 is built too, and its pull request 63 waits for a test with a public certificate authority.) Sofia (`bmad-agent-po`) refines a story before Amelia (`bmad-agent-dev`) builds it.
  2. From story 2.13 on, the coverage overlay and zones use only the seven image-detail levels of IEC 62676-4:2025 (Kevin, 2026-12-27). The story's ticket has the values and what follows from them; the PRD, UX and manual still say "DORI" until it is refined.
  3. Kevin has said to ignore SonarCloud on this repository: make no changes for its quality gate and do not report its failures.
- Built so far: Epic 1 (stories 1.1 to 1.21), stories 2.1 to 2.4, 2.21 and 2.27, and stories 12.1 and 12.2. The ticket tree has the present state.
- Rulings marked "Claude, accepted on Kevin's instruction" (in repository records, "the product owner's instruction") are Claude's recommendations, not Kevin's item-by-item decisions, and he can overrule any.

### BMAD

- BMAD Core Tools and Method 7.3.0 are installed at this workspace root. Use this directory as `{project-root}` for BMAD commands. `.claude/skills/`, `.agents/skills/` and `_bmad/` are gitignored.
- Start with `bmad` for guidance. Sofia (`bmad-agent-po`) writes and refines epics and stories, tracks status and handles changes of course; Amelia (`bmad-agent-dev`) builds; John (`bmad-agent-pm`), Sally (`bmad-agent-ux-designer`), Winston (`bmad-agent-architect`) and Mary (`bmad-agent-analyst`) own the product, UX, architecture and analysis documents; `bmad-code-review` and `bmad-review` review.
- Shared configuration is in `_bmad/config.toml`; overrides are in `_bmad/custom/config.toml` (team) and `_bmad/custom/config.user.toml` (personal). The ticket store is Jira (`_bmad/custom/ticketing-store-config.toml`), reached through the Atlassian connector.
- Claude Code cloud sessions install BMAD with the setup script of the personal cloud environment "PhySecDesign". Since 2026-12-25 it installs 7.3.0, as on the workstation (6.12.4 before). `_bmad/custom/` is gitignored, so a cloud session has none of the workstation's overrides, the ticket store setting among them.
- On this Windows workstation, uv is at `C:\Users\Kevin\.local\bin\uv.exe`. Use the full path when a shell's PATH lacks it.

### Where things are

All under `_bmad-output/program-physecdesign/`, each document in a folder of its own name with its main file named after the folder.

- `tickets/` is the ticket tree, one level above version 6: a version 6 epic is an initiative (`initiative-accounts`, `-shared-project`, `-workspace`, `-design-and-issue`, `-field-work`, `-existing-sites`, `-modelling`, `-backups`, `-updates`, `-acceptance`, `-ai-agents`, `-fixes`, in the order of Epics 1 to 12), and a version 6 story is an epic inside it (title "Story N.M: ..."). In this file, "epic" and "story" keep their version 6 meaning. Epics not yet built are marked `refined: false`; Sofia refines one before it is built.
- Read status with `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/program-physecdesign`, or a folder below it.
- `program-physecdesign.md`: the program. Its requirements are R1 onward, each naming its FR.
- `prd-PhySecDesign-2026-11-16/`: PRD 1.2 with amendments 1.3 (agent access) and 1.4 (external tickets). Before PRD work, read its `source-index.md` and `.memlog.md`, then check the cited sources for changes since. Keep existing capabilities, verified evidence and future requirements distinct.
- `ux-PhySecDesign-2026-11-18/`: UX 0.6. Before architecture or UI work, read it and `design-canvas.md`, which links the Claude Design canvas and lists its screens.
- `architecture-PhySecDesign-2026-11-18/`: architecture 3.5, with decisions K1 to K27. One server build (a Cloudflare Worker with Durable Objects) runs on Cloudflare or, self-hosted, under Cloudflare's open-source runtime in Docker on Linux (`site-studio/deploy/selfhost/`, story 2.21). `cloudflare-limits.md` records the platform limits it relies on.
- `deferred-work.md` and `accepted-limits.md`: work put off, with its owner, and limits accepted. Epic 12 in Jira (SCRUM-311) also holds the limits accepted until after the proof of concept, which are not stories.
- `archive-v6/`: version 6 records. Do not edit them or regenerate from them.
- `planning-history.md`: how the plan came to be, from 2026-11-18 to 2026-12-24. Read it only when you need the reason or date of an earlier decision.
- Outside this folder: `_bmad-output/backlog/` holds the plans and records of small fixes and chores that belonged to no story; `experiments/` holds the platform experiments' code and records.
