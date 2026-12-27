---
tracker_id: "SCRUM-130"
type: epic
title: "Story 1.14: Activity log"
parent: "initiative-accounts"
covers: ["R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.14: Activity log

## Description

As an administrator, I want a log of sign-ins and administrative changes, so that I can see what happened and when.

Administrators have no record of who signed in, who failed to, or who changed which account, link, role or project. Stories 1.3 to 1.13 each left their entries to this story. Without the log an administrator cannot see a guessing run, a takeover through a reset link or the administrator recovery code, or who demoted whom.

## Outcome

I can see what happened and when.

## Requirements

- R1 (CAP-1): The installation keeps an append-only log, kept for its life, that only administrators can read. Success: As D-1, D-8, D-14, D-16: the sweeps find one writer, one insert per table, D-4's bounded updates and no delete; the read refuses a standard user `administrator_only`; an entry dated five years back is listed; a revision restore leaves it unchanged (criteria 12, 13, 18).
- R2 (CAP-2): Sign-in and recovery events add entries, failed sign-ins grouped into one entry per network address each minute, naming accounts only when the email matched one. Success: As D-2 to D-5, D-12: each sign-in, failure, sign-out, sign out everywhere else, and administrator recovery code issue, use and failure writes the entry `wording.md` gives; six failures in a minute from one network address are one entry with count 6; an unknown email reads "Unknown address" and its text, hash and key are nowhere in storage (criteria 2, 6, 7, 8, 14).
- R3 (CAP-3): Credential, invitation, link, account, role, membership and project changes add entries naming the actor and what changed. Success: As D-2, D-6: each change in `wording.md`'s catalogue writes its entry in the change's own step, its detail stating only what happened; a refused or no-op change writes none (criteria 3, 4, 5).
- R4 (CAP-4): Administration's Activity shows the log newest first with time, who, what and detail, failed sign-ins and administrative changes marked. Success: As D-7, D-9, D-10: in Chromium and WebKit iPhone an administrator's real actions appear with `wording.md`'s text and marks (criteria 1, 9).
- R5 (CAP-5): An administrator filters by person, kind and date and exports the filtered log as a CSV file safe to open in a spreadsheet. Success: As D-8, D-9, D-11, D-16: each filter narrows the table and the export; the downloaded file matches the table; a cell beginning `=`, `+`, `-`, `@`, a tab or a carriage return begins with an apostrophe; an entry dated five years back is exported through the route (criteria 10, 15, 16).
- R6 (CAP-6): No entry holds a password, token, code or link. Success: As D-1, D-15: the secrets test finds none of the flows' secrets, their stored forms, or the installation's secret-bearing values in any stored column of the log (criterion 11).
- R7 (CAP-7): The export completes for 100,000 entries on Cloudflare. Success: As D-17: spec 6's run downloads a file of at least 100,000 rows, equal to the log's size, from a deployed throwaway installation within 15 minutes (criterion 17).
- R8 (CAP-8): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part is met by the spec it names; its dated lines are in `deferred-work.md`.

## Constraints

- One server build for both hosts (standing rule 7): the log is ordinary tables in the installation object; no new binding, no new dependency. Spec 6's seed route exists only in a build made with `SITE_STUDIO_ACTIVITY_SEED=1` (D-17).
- Every entry is written by `server/installation/activityLog.ts`, in the same synchronous step and `transactionSync` as the change it records, with that step's deciding clock (or `now` where the operation has no other); no new await is added to any operation (D-1). A refused or rolled-back change writes no entry, except a wait refusal, which is itself a failed sign-in or recovery attempt and is written in its own step after the refused one rolls back (D-3, D-12).
- New tables only, created if absent under data format 1 (standing rule 8): `activity_log` and `activity_failure_accounts`; no existing column changes, so no installation is re-created.
- An entry's detail is parsed and bounded by its kind's schema in `shared/activity.ts`; no request text reaches the log except a name or email already stored on an account, invitation or project (D-1). The text entered at a failed sign-in is never stored, nor its hash or key (CA-32).
- The read route is `administratorOnly`, a GET, writes nothing; no production route creates, changes or removes an entry (D-8, D-14).
- Rules and words that the page and the export share are written once in `shared/activity.ts` (standing rule 6, D-10).
- Lesson of stories 1.11 to 1.13: a new list item or page can match an older test's loose locator. Spec 4 names the older browser files it runs with (`brownfield.md`, "Older tests at risk").

### Always
- Build to the decisions in `decisions.md` as ruled (2026-12-09); a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in the order of `stories.yaml` (1 → 2 → 2b → 3 → 3b → 3c → 4 → 5 → 6). Files and who edits them, in that order (a later spec edits a file an earlier one changed only for its own rows):
  - spec 1: `shared/activity.ts`, `server/installation/activityLog.ts`, `shared/routes.ts` (the read), `server/api/handlers.ts` (`activity`), `Installation.ts` (constructor, `activityRead`), `tests/activity-append-only-sweep.test.mjs`, `tests/activity-describe.test.mjs`, the route-class, declaration and operations-list tests;
  - spec 2: `signInStore.ts`, `Installation.ts` (`completeSignIn`'s input), handlers `signIn`, `secondStep`, `signOut`;
  - spec 2b: `setupStore.ts`, `invitationStore.ts` (`acceptInvitation`), `adminRecoveryStore.ts`, `Installation.ts` (their inputs), handlers `setup`, `acceptInvite`, `adminRecoveryUse`;
  - spec 3: `accountStore.ts`, `twoStepStore.ts`, `resetLinkStore.ts` (`use`), handler `resetLinkUse`;
  - spec 3b: `accountAdminStore.ts`, `invitationStore.ts` (create, cancel), `resetLinkStore.ts` (issue, cancel), `membershipStore.ts`, `projectStore.ts`, `Installation.ts` (the calls);
  - spec 3c: `server-tests/activity-secrets.test.ts`;
  - spec 4: `src/admin/ActivityPage.jsx`, `activityClient.js`, `activity.css`, `administrationAddress.js`, `AdministrationPage.jsx`, `tests/administration-address.test.mjs`, `tests/activity-page-rules.test.mjs`, the older Administration browser files;
  - spec 5: `src/admin/activityExport.js`, the page's Export, `tests/activity-export.test.mjs`, `server-tests/activity-export-route.test.ts`;
  - spec 6: `shared/release.ts`, `vite.config.mjs`, `server-tests/vitest.config.mjs`, `shared/activitySeed.ts`, `Installation.ts` (`activitySeed`), the served-route list, `deploy/acceptance/activity-export*.mjs`, its tests.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server` (specs that change or add a server test), `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Any use of a Cloudflare account: only spec 6 plans one, and only with the product owner's approval at the time.
- Any dependency, or changing a pinned version.
- Logging an event not in `wording.md`'s catalogue, or dropping one.
- Any text not in `wording.md`.

### Never
- Write a password, code, recovery code, administrator recovery code, authenticator secret, deployment key, set-up code, cookie value, invitation or reset secret or link, or token into any file, log entry, commit or message: placeholders only.
- Store the text entered at a failed sign-in; update or delete an entry other than D-4's raises in its own minute; add a route that writes the log (the one exception: spec 6's `activitySeed`, in an acceptance build only).
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Unit tests: the append-only sweep; `describeEntry` and `marksOf` for every kind and variant; the page's date and time rules; the CSV builder (quoting, byte-order mark, the formula guard); the seed's absence from the production configuration.
- Server tests: `activityLog.ts` (append, `recordFailure` within and after a minute, accounts tried, the cap, the read's filters and cursor, an old entry, an unknown kind); every catalogue row's entry from its operation and none from a refused or no-op call; failed sign-ins (each reason, unknown email, deactivated account, waits, grouping, network addresses); the recovery entries; the route (administrator only, filters, `invalid_input`, the route sweep); the secrets search; the export through the route with an old entry.
- Browser tests in Chromium and WebKit iPhone: real entries in the table with their marks; each filter; Show older entries; the standard user's text; the download; axe.
- Deployed: spec 6's run record, at least 100,000 rows exported.

## Boundaries

- Settings, token, reviewer-link, archive, backup, restore and update events, "via agent" and the Agent actions filter (stories 1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9).
- The log in the installation's backups (Epic 8).
- Logging reads (D-13), expiries, idle session ends, account-check failures, wrong set-up codes or attempts while set-up is open (D-2).
- A notice to other administrators when one is recovered (deferred intake I15).
- A total count of entries; filtering by a single kind (D-7, D-8).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

The log is an installation record; a revision restore leaves it unchanged (standing rule 9, D-16). No revision restore exists yet; story 4.2 tests it (D-20).

### Limits recorded

As listed at the end of `decisions.md`; accepted with the rulings, 2026-12-09.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.14: Activity log"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: A Durable Object read of 501 rows fits one request well within Cloudflare's limits, so about 200 requests export 100,000 entries in minutes; spec 6 measures it.
- Assumption: No installation is in real use before this story is built, so actions before it need no entries (limit 12).
