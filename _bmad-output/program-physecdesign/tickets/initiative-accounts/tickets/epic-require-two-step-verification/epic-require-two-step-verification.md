---
tracker_id: "SCRUM-150"
type: epic
title: "Story 1.16: Require two-step verification for everyone"
parent: "initiative-accounts"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.16: Require two-step verification for everyone

## Description

As an administrator, I want to require two-step verification for every account, so that no account in my organisation is protected by a password alone.

Story 1.11 lets an administrator require two-step verification for one account at a time. FR-67 and FR-70 ask for one setting that requires it for everyone, so that no account in the organisation is protected by a password alone, including people invited later. Story 1.15 left the setting to this story (deferred row 1254: a column of `installation_settings` under the Sign-in group's version, logged as `setting_changed`, on the Sign-in form).

## Outcome

No account in my organisation is protected by a password alone.

## Requirements

- R1 (CAP-1): An administrator turns "Require two-step verification" on or off in Settings' Sign-in group. Success: As D-2, D-5, D-11: the read answers `requireTwoStep`; a save on the current version stores it, raises the Sign-in version and writes one `setting_changed` entry (`require_two_step`, from and to); a stale save is `settings_changed`; turning it on without a usable deployment key or without one's own two-step is refused and writes nothing; turning it off is never refused for them (criteria 1, 6, 9, 10).
- R2 (CAP-2): While the setting is on, every account without two-step verification can do nothing but set it up, from its next request, whatever page or tab it is on. Success: As D-1, D-4: the gate's exact-set test, run with the setting on and the account's flag off, refuses every gated route but the four with `two_step_setup_required`; a session signed in before the save is refused on its next gated request; a sign-in completes with the password alone and the session read answers `twoStepSetupRequired: true`; once set up, every route is admitted (criteria 2, 3).
- R3 (CAP-3): A person accepting an invitation while the setting is on sets up two-step verification before anything else. Success: As D-8: after the accept, the page goes on to the app, where the set-up-only dialog opens at once; the offer's "Skip for now" is never shown for a required account (criterion 4).
- R4 (CAP-4): Administrators and the person see the requirement where two-step state is shown. Success: As D-3, D-10, D-13: the Users table shows "Required but not set up" for every account and invitation without two-step while the setting is on; the user detail says the requirement comes from Settings; My account shows "Required by an administrator." and refuses Turn off with the reason (criteria 5, 7, 11).
- R5 (CAP-5): An administrator's two-step reset still works under the setting, and the reset account must set up again. Success: As D-10: `accountTwoStepReset` under the setting succeeds; that account's sessions are confined from their next request and its next sign-in leads only to set-up (criterion 8).
- R6 (CAP-6): Recovery, turning the setting off and the per-account flag combine without a gap. Success: As D-6, D-9: turning it off frees every account whose own flag is off from its next request and leaves set-ups under way usable; an account with its own flag stays confined; story 1.13's recovery leaves the setting and the recovered administrator owes set-up (criteria 12, 13, 14).
- R7 (CAP-7): The deferred items that bind this story are met and recorded, and story 1.19 inherits a ready rule. Success: Every row of `deferred-intake.md` marked Taken is met by the build spec it names; the proposed dated lines are in `deferred-work.md` after the freeze (criterion 16).

## Constraints

- One server build for both hosts (standing rule 7); no new binding, dependency or route. The setting is a new column `require_two_step` of `installation_settings`, under the Sign-in group's version (deferred row 1254; story 1.15's D-1, D-2). `CREATE TABLE IF NOT EXISTS` adds no column: every local and test installation is re-created after spec 1 (standing rule 8, D-2). With no saved row the value is off, so behaviour before the first save is unchanged.
- The rule's one SQL fragment is the only definition (D-1). No TypeScript decides access from the flags: the settings save compares the stored setting and the Users replies carry the account's own flag, and neither decides access. `tests/access-checks.test.mjs` has a second sweep (whole-story review finding 7) over `server/` and `shared/` outside `twoStepRule.ts` for the two column names (`two_step_required`, `require_two_step`), also quoted after a dot, and for the camel-case names beside a comparison (`twoStepRequired`, `requireTwoStep`); each use it finds must be listed with its reason and its exact count. It reads text, so a flag copied to a variable first is not seen.
- Every access decision stays in the gate; `SETUP_ONLY_ROUTES` is unchanged.
- The save is one `gatedWithoutProject` operation: the deployment key's state is read in the gate's one await only when `requireTwoStep` is true; the version check, the turn-on refusals, the write and its entry are one synchronous step after it (story 1.15's D-2; story 1.11's `requireAccountTwoStep` pattern). A write: never retried after a bare reset.
- Rules shared by the page and the server live once in `shared/settings.ts` (standing rule 6): the setting name, label and value words.
- Standing rule 16: any new style takes theme tokens only. Standing rule 17: every changed control (the Settings checkbox, the user detail note, the Users chip) uses its shared class (`ui-choice`, `ui-focus-ring`, `ui-chip` via the screen's chip class, `ui-field-hint`) and the shared component where there is one; each changed screen's browser tests call `expectSharedClasses`; `tests/ui-boundary.test.mjs`, `tests/shared-class-pairs.test.mjs` and the focus cases of `tests/style-tokens.test.mjs` stay green. No new shared part is expected (nothing repeats on a second screen); one that becomes needed follows standing rule 17's share-only-what-repeats rule.
- Browser tests: in `chromium` and `webkit-iphone`; one server per project, tests in order (`workers: 1`). A test that turns the setting on restores it in `afterEach` through an administrator with two-step on (D-14). Never hold a script or stylesheet request the page asks for before its `load` event (WebKit hang, story 1.21 `evidence.md`, "Pull request 32, round 2").
- Earlier stories' tests change only where `brownfield.md` lists them, or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` as ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 2 → 3 → 4 → 5). Specs 1 and 2 touch the access rule and the gate and are built with an Opus implementer; specs 3, 4 and 5 touch screens, wording and their tests only.
- Local checks are targeted: `npm run typecheck`, `npm test`, `npm run test:server` (specs 1, 2 and any spec that changes a server test), `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Widening `SETUP_ONLY_ROUTES`, or letting any route serve a confined session.
- Any dependency, any new route, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin beyond `brownfield.md`'s list.
- Any text not in `wording.md`.
- Any use of a Cloudflare account (none is planned).

### Never
- Write a password, code, recovery code, two-step secret, deployment key, set-up code, cookie value or token into any file, log, test name, failure output or message: placeholders and generated test values only.
- Decide the requirement outside the one SQL fragment, or cache it between requests.
- Sign anyone out because the setting changed (it confines, D-4).
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

### Server rule first (the access rule)

The rule is decided on the server; every screen reflects it.

- **Owing set-up.** An account owes set-up when it has no `two_step` row and either its own flag `users.two_step_required = 1` (story 1.11) or the installation's setting `installation_settings.require_two_step = 1` (this story) is on (D-1). The condition is written once, as one SQL fragment in one server module, and every place that decides or reports it uses that fragment (D-1; `brownfield.md` lists the six places).
- **The gate.** In `gate.ts` `decide`, the session's account owing set-up is refused `two_step_setup_required` (403) on every gated route except `SETUP_ONLY_ROUTES` (`twoStepState`, `twoStepStart`, `twoStepConfirm`, `sessionUse`), read in the same SQL statement as the session, in the deciding step (story 1.11's D-16, unchanged). The setting is read in that statement, so a save that turns it on confines every owing session from its next decided request (D-4).
- **Allowed while owing** (no change from story 1.11): the public routes, which the gate never decides (`signIn`, `secondStep`, `session`, `signOut`, `invitationRead`, `acceptInvite`, `resetLinkRead`, `resetLinkUse`, `adminRecoveryRead`, `adminRecoveryUse`, `setup`, `setupState`, `deploymentKeyState`, `status`), and the four `SETUP_ONLY_ROUTES`. The session read answers `twoStepSetupRequired: true`.
- **Refused while owing** with `two_step_setup_required`: every other gated route in `shared/routes.ts` at `2efc27f` — `account`, `accountName`, `accountPassword`, `projectCreate`, `signOutOthers`, `twoStepRecoveryCodes`, `twoStepTurnOff`, `project`, `projects`, and every administrator-only route (`settings`, `settingsSignIn` included, so a confined administrator cannot turn the setting off; D-6). A route added later is refused unless it is added to `SETUP_ONLY_ROUTES` (an Ask First item).
- **Completing owed set-up** (D-19): the confirm that turns two-step on for an account that owed set-up ends every other session of the account in the same step and gives the confirming session a new token, its old one no longer working, so neither a session opened with a password alone nor a copy of the confirming one's cookie inherits full access. The new token goes only into the cookie. When it ended at least one live session, one `signed_out_elsewhere` entry is written in that step besides `two_step_on`; when none, no such entry (both the product owner's rulings of 2026-12-16).
- **Browser markers** (D-21, the product owner's ruling of 2026-12-16): every confirm that turns two-step on, owed or not, ends the account's earlier browser markers in its deciding step (`setMarkerFloor`) and gives the confirming browser a fresh marker cookie, as the password change does, so no marker earned with the password alone buys a guess at the code. It also takes the earlier markers out of the account's sign-ins already under way (`dropMarkersUnderWay`; no row is deleted, so an honest sign-in goes on); this is Claude's reading of the ruling. It signs nobody out. A confirm that was not owed keeps its token and the other sessions and sets that one cookie; a refused confirm changes no floor and sets no cookie.
- **Turning two-step off while required** (by either source): `accountCheck` for `turn_off` and `twoStepTurnOff` refuse `two_step_required` (409) before the password is counted (story 1.11's D-18, now on the effective rule).
- **Turning the setting on** (D-5): `settingsSignIn` with `requireTwoStep: true` while it is off is refused, writing nothing, after the version check, with the deployment key's own refusal (`deployment_key_missing`, `deployment_key_mismatch`) unless set-up is possible on the installation, then `two_step_self_required` when the saving administrator has no `two_step` row. Turning it off is never refused for the key or the administrator's own state.
- **Never logged or returned:** a password, a code, a recovery code, a two-step secret, the deployment key or its fingerprint, a cookie or session token. The activity entry carries the setting's name and two booleans only; refusals carry no value (AD-22).

## Done when

- Server tests: the condition in each of the six places with the setting on and the flag off; the gate's exact-set sweep over every gated route with the setting on; a session open before the save refused on its next request; sign-in and acceptance completing into a confined session; turn-off refused by the setting; an administrator's reset under the setting; recovery under the setting; turning off releasing accounts without their own flag; the save's version, turn-on refusals, no-op and entry; the Users and detail reads' new fields; the activity secrets search unchanged.
- Unit tests: the setting's words and `describeEntry` for `require_two_step`; the Users client's chip from the new field.
- Browser tests in Chromium and WebKit iPhone: Settings turning the setting on and off with its status lines and refusals; an open page in another tab confined at its next request; a sign-in and an invitation acceptance leading to the set-up-only dialog; the Users chip and the detail note; My account's Turn off refused; axe on each changed screen; `expectSharedClasses` on each.

## Boundaries

- Personal access tokens and what a token of an account owing set-up may do (story 1.19; D-7 hands it on).
- Email (story 1.17); a "remember this device" or any second factor but the authenticator app.
- Forcing accounts already set up to set up again when the setting is turned on.
- A count or list of the accounts the setting will confine, or a confirmation step before turning it on (D-17).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

The setting is an installation record in `installation_settings`; a revision restore leaves it unchanged (standing rule 9, D-16). No revision restore exists yet; story 4.2 already holds the dated line for settings. Backups of settings are Epic 8's (story 1.15's line).

### Limits recorded

As listed at the end of `decisions.md`: 1 to 6 accepted with the rulings (2026-12-14), 7 accepted by the product owner on 2026-12-16. Limit 3 reads wider from 2026-12-16: the same set-up also ends the owner's other sessions (D-19).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.16: Require two-step verification for everyone"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation in real use exists before this story, so re-creating local and test installations loses nothing (standing rule 8).
- Assumption: The deployment key of a test installation stays the one its secrets were saved with during a run.
- Assumption: The installation-wide setting is read in the same SQL statement as the session at no measurable cost beside the rows already read there.
