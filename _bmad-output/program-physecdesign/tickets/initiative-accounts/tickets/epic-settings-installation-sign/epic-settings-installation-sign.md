---
tracker_id: "SCRUM-139"
type: epic
title: "Story 1.15: Settings: installation, sign-in and maps"
parent: "initiative-accounts"
covers: ["R2", "R3", "R5", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.15: Settings: installation, sign-in and maps

## Description

As an administrator, I want to set how the installation behaves, so that it fits my organisation.

An administrator cannot rename the installation, correct the address its links use, choose how long an idle session or an invitation lasts, let standard users start projects, or keep a map key on the server: each is fixed at set-up or in code. Stories 1.2 to 1.14 each left their setting to this story.

## Outcome

It fits my organisation.

## Requirements

- R1 (CAP-1): An administrator changes the installation's name and public address; the new name shows where the name appears and later links use the new address. Success: As D-3, D-4, D-16: after a save the sign-in page reads "Sign in to ‹new name›"; an invitation issued afterwards starts with the new address; a new non-`https:` address other than a loopback one is refused, the stored one kept; the session cookie's identifier and live sessions are unchanged; no revision restore path touches settings, by statement until story 4.2 tests it (criteria 3, 4, 18).
- R2 (CAP-2): An administrator sets the idle period, the invitation life and whether standard users may create projects. Success: As D-5, D-6: 15 minutes and 30 days are accepted, 14 minutes and 30 days plus a minute refused; a session idle 2 hours survives under 1 day and ends on its next request after the period becomes 1 hour; a session ended under the old period stays ended after lengthening; an invitation issued after a change to 2 days expires 2 days later while an earlier one keeps 7 (criteria 5, 6, 7, 14, 15).
- R3 (CAP-3): While allowed, a standard user creates a project and becomes its Editor, and cannot add members. Success: As D-7, D-8: with the setting on, a standard user's list answers `canCreate: true`, the create succeeds with an Editor row, and a member add is refused `administrator_only`; with it off, the create is refused `administrator_only` and every project and membership is unchanged (criteria 8, 13).
- R4 (CAP-4): An administrator saves, replaces or removes a Google Maps key, stored encrypted with the deployment key and never shown again in full. Success: As D-9, D-10: the stored row holds `v1.…` ciphertext that decrypts under the key with the setting's associated data and its last 4 characters; no route answer holds the key; without a deployment key the save is refused `deployment_key_missing` and writes nothing (criteria 9, 10, 16).
- R5 (CAP-5): Administration's Settings shows the three groups, each saved on its own, saying what changed, refusing values out of bounds with the bounds shown, with the Maps notice. Success: As D-12 to D-14: in Chromium and WebKit iPhone an administrator changes each group and reads `wording.md`'s status; a stale save reads "Not saved: …"; an out-of-bounds value shows its bounds sentence and sends nothing; the notice is beside the key; axe finds no serious or critical violation (criteria 1, 2, 12, 17).
- R6 (CAP-6): Every settings change is in the activity log with its earlier and new value, a secret only as changed. Success: As D-11, D-15: each changed setting writes one `setting_changed` entry with from and to; a key save, replace and remove each write one `setting_secret_changed`; a no-op or refused save writes none; the secrets search finds no key, ciphertext or key's last 4 characters in either log table (criterion 11).
- R7 (CAP-7): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part is met by the spec it names; its dated lines are in `deferred-work.md` after the freeze.

## Constraints

- One server build for both hosts (standing rule 7): settings are ordinary tables in the installation object; no new binding, no new dependency; encryption only through `KeyGuard`.
- New tables only, created if absent under data format 1 (standing rule 8): `installation_settings`, `settings_secrets`. No existing column changes. With no saved row every value equals today's constant (1 day, 7 days, creation off), so behaviour before the first save is unchanged (D-1).
- One writer: `server/installation/settingsStore.ts` (D-2), built after the set-up store and before the sign-in store. Other stores read settings through it, synchronously, in their own deciding step; no value is cached between requests. Sessions stay the sign-in store's (`endIdleSessions`, D-5).
- Each save checks the version, then the rules, then whether anything changed (D-2); a key refusal is raised only after the gate admits (D-9).
- Browser tests share one server per project: every setting a test changes is put back (D-19).
- Each save is one `gatedWithoutProject` operation: the only await is the gate's `identify` (and, for a key, its encryption in `prepare`); the version check, the write and its activity entries are one `transactionSync` (D-2, D-9, D-11, D-12; story 1.14's D-1).
- Rules shared by the page and the server live once in `shared/settings.ts` (standing rule 6): bounds, defaults, units, schemas, setting names and value words.
- The access rule for creating a project is in the gate (D-7; story 1.8's criterion 2).
- A key is never answered, logged, stored in clear or put in a refusal; only its last 4 characters are stored and shown (D-9, D-10).

### Always
- Build to the decisions in `decisions.md` as ruled (2026-12-10); a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in the order of `stories.yaml` (1 → 2 → 3 → 4 → 5 → 6). Files, in that order (a later spec edits an earlier spec's file only for its own rows):
  - spec 1: `shared/settings.ts`, `server/installation/settingsStore.ts` (tables, `read`, the value readers), `shared/routes.ts` (`settings`), `server/api/handlers.ts` (`settings`), `Installation.ts` (constructor, `settingsRead`), `shared/activity.ts` (the two kinds, the Settings group, `describeEntry`), `shared/refusal.ts` (`settings_changed`), `tests/settings-rules.test.mjs`, `tests/activity-describe.test.mjs`, `server-tests/settings-store.test.ts`, `browser-tests/activity.spec.mjs` (its Kind list), and in specs 1, 2, 3 and 5 the route-class, declaration and operations-list tests (`route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts`) for their routes;
  - spec 2: `settingsStore.ts` (the Installation save), `routes.ts`, `handlers.ts`, `Installation.ts` (`settingsInstallation`), `shared/settings.ts` (the address rule), `server-tests/settings-installation.test.ts`;
  - spec 3: `settingsStore.ts` (the Sign-in save), `signInStore.ts` (`liveSessionBindings` and its callers, the prune, `endIdleSessions`), `accountAdminStore.ts` (`liveSessions`), `gate.ts` (its settings store and its session read's bindings), `invitationStore.ts` (`createInvitation`'s expiry), `routes.ts`, `handlers.ts`, `Installation.ts` (the constructor's order and `settingsSignIn`), `server-tests/settings-sign-in.test.ts`;
  - spec 4: `routes.ts` (`projectCreate`'s class and summary), `gate.ts` (the creation rule), `projectStore.ts` (`canCreate`, the creator's Editor row, the entry's mark and flag), `membershipStore.ts` (`addCreator`), `shared/activity.ts` (`project_created`'s detail), `src/projects/ProjectsPage.jsx`, `CreateProjectForm.jsx`, `projectsClient.js`, `server-tests/project-creation-setting.test.ts`, `tests/activity-describe.test.mjs`, `route-classes.test.ts`, `activity-administration.test.ts`, the older project tests, `browser-tests/projects-standard-create.spec.mjs`;
  - spec 5: `settingsStore.ts` (the Maps save and removal), `routes.ts`, `handlers.ts` (`deploymentKeyInput`), `Installation.ts` (`settingsMaps`), `server-tests/settings-maps.test.ts`, `server-tests/settings-activity.test.ts`, `server-tests/activity-secrets.test.ts`;
  - spec 6: `src/admin/SettingsPage.jsx`, `settingsClient.js`, `settingsRules.js` (if the page needs rules beyond `shared/settings.ts`), `settings.css`, `administrationAddress.js`, `AdministrationPage.jsx`, `tests/administration-address.test.mjs`, `browser-tests/settings.spec.mjs`, the older Administration browser files.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server` (specs that change or add a server test), `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Any dependency, or changing a pinned version.
- A setting, group or provider not in this spec (two-step for everyone, Email, Limits, Agent access, other map providers are later stories').
- Any text not in `wording.md`.
- Any use of a Cloudflare account (none is planned).

### Never
- Write a key, password, code, deployment key, cookie value or token into any file, log entry, commit, message, test name or failure output: placeholders and generated test values only.
- Answer, log or put in a refusal a saved key or its ciphertext; decrypt a key in this story.
- Change `settings`' columns; cache a setting between requests; check project-creation access outside the gate.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Unit tests: `shared/settings.ts` bounds, units and largest-unit display; `describeEntry` for the two new kinds and `project_created`'s variant; the Administration address for `/administration/settings`.
- Server tests: the read (defaults, set-up's values, last 4, administrator only); each save (version, bounds, no-op, changes answered, entries); the address rule and the unchanged cookie identifier; the period at each session's next request, both directions; the invitation expiry; the gate's creation rule, the Editor row, member adds refused, turning off; the key's encryption, refusals without or with another deployment key, replace and remove; the secrets search.
- Browser tests in Chromium and WebKit iPhone: the three groups saved with their status lines; a stale save; an out-of-bounds value; the Maps notice and saved-key state; a renamed installation on the sign-in page; a standard user creating a project; the entries in Activity; axe on Settings.

## Boundaries

- Two-step verification required for everyone (story 1.16), the Email group (story 1.17), Agent access (story 1.19), the Limits group (story 8.14), the GitHub token (story 9.13).
- Delivering the Google key to browsers and removing the prototype's per-session key dialog (story 2.7).
- Settings in backups (Epic 8); a revision restore (story 4.2 tests that it leaves settings unchanged).
- Correcting the address set-up records behind an HTTPS proxy (stories 2.21, 2.22).
- A rate limit on project creation (limit 13).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

Settings are installation records; a revision restore leaves them unchanged (standing rule 9, D-16). No revision restore exists yet; story 4.2 tests it (D-17).

### Limits recorded

As listed at the end of `decisions.md` (eighteen); accepted with the rulings, 2026-12-10.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R3, R5, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.15: Settings: installation, sign-in and maps"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation is in real use before this story is built, so no saved setting needs converting.
- Assumption: One more row read in every live-session check costs nothing measurable beside the session and user rows already read in that step (AD-17's measured throughput).
