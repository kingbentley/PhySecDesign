---
id: SPEC-story-1-16-require-two-step-verification-for-everyone
status: done (built in specs 1 to 5, with fix specs 6 and 7, merged into develop by pull request 33 on 2026-12-17 after a whole-story review and one pull request round); frozen 2026-12-14 on the rulings of D-1 to D-20 (all option (a)): D-1, D-5, D-6, D-7, D-8, D-11, D-12 and D-19 Kevin's ("A", 2026-12-14), the rest Claude, accepted on Kevin's instruction, 2026-12-14; D-21 added 2026-12-16 after the whole-story review, ruled (a) by the product owner; spec review applied (review-spec.md); builds 1 to 5 built and merged into the local branch story/1.16 (build 5 is the evidence, evidence.md); the whole-story review found 16 findings, whose fixes are in stories/6-whole-story-review-fixes.md (the commit "Story 1.16: whole-story review fixes"); merged into story/1.16; the pull request into develop was opened 2026-12-17; its review round 1 changed tests only (stories/7-pull-request-33-round-1.md)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/decisions.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/wording.md
  - ../spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md
  - ../spec-story-1-15-settings-installation-sign-in-and-maps/wording.md
  - ../spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md
  - ../spec-story-1-5-two-step-verification/decisions.md
  - ../spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.16: Require two-step verification for everyone

The acceptance contract is story 1.16 of epics draft 0.7 (`epics.md`, "### Story 1.16: Require two-step verification for everyone", lines 676–695), read with standing rules 1–17, the definition of done, FR-67 ("let an administrator require it for everyone; a user who has not set it up when it becomes required must do so at their next sign-in before doing anything else"), FR-70 (Settings: "whether two-step verification is required"), AD-12 ("When two-step verification is required, an account without it can do nothing but set it up"), UX S-27 ("required to set it up if the administrator requires it"), S-30 and S-33 (sections 17.2, 17.4) and the status family of 17.5. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers 16 criteria (the story's eight lines and eight that follow from the rules) and maps each to the one build spec that owns it. The decisions of stories 1.2 to 1.15, 1.20 and 1.21 hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's. Jira: SCRUM-150 (label `1-16-require-two-step-verification-for-everyone`).

**Status: frozen 2026-12-14.** Every D-n in `decisions.md` (D-1 to D-20) was ruled on 2026-12-14 as its option (a): D-1, D-5, D-6, D-7, D-8, D-11, D-12 and D-19 by Kevin ("A", after the orchestrator showed him each with its main alternative and three consequences), the other twelve by the orchestrator session (Claude, accepted on Kevin's instruction; Kevin may overrule any). Limits 1 to 6 are accepted with the rulings; the product owner accepted limit 7 on 2026-12-16, so seven limits are recorded. D-21 (browser markers when two-step is turned on) was added on 2026-12-16 after the whole-story review and ruled option (a) by the product owner the same day. The spec review (three lenses on `opus` at medium effort, one an attacker of the access rule) is applied as `review-spec.md` records. The proposed dated lines of `deferred-intake.md` are in `deferred-work.md` under "Deferred from: story 1.16 spec (2026-12-14)". Built strictly in the order 1, 2, 3, 4, 5: builds 1 to 5 are built and merged into the local branch `story/1.16`; build 5 is the evidence (`evidence.md`). The whole-story review of 2026-12-16 found 16 findings; its fixes (14 of them, with D-21 for finding 1) are in `stories/6-whole-story-review-fixes.md`, the commit "Story 1.16: whole-story review fixes". They are merged into `story/1.16`, and the pull request into `develop` was opened on 2026-12-17. Code references are to `site-studio/` at `2efc27f` (`develop`).

## Why

Story 1.11 lets an administrator require two-step verification for one account at a time. FR-67 and FR-70 ask for one setting that requires it for everyone, so that no account in the organisation is protected by a password alone, including people invited later. Story 1.15 left the setting to this story (deferred row 1254: a column of `installation_settings` under the Sign-in group's version, logged as `setting_changed`, on the Sign-in form).

## Server rule first (the access rule)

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

## Capabilities

- **CAP-1**
  - **intent:** An administrator turns "Require two-step verification" on or off in Settings' Sign-in group.
  - **success:** As D-2, D-5, D-11: the read answers `requireTwoStep`; a save on the current version stores it, raises the Sign-in version and writes one `setting_changed` entry (`require_two_step`, from and to); a stale save is `settings_changed`; turning it on without a usable deployment key or without one's own two-step is refused and writes nothing; turning it off is never refused for them (criteria 1, 6, 9, 10).
- **CAP-2**
  - **intent:** While the setting is on, every account without two-step verification can do nothing but set it up, from its next request, whatever page or tab it is on.
  - **success:** As D-1, D-4: the gate's exact-set test, run with the setting on and the account's flag off, refuses every gated route but the four with `two_step_setup_required`; a session signed in before the save is refused on its next gated request; a sign-in completes with the password alone and the session read answers `twoStepSetupRequired: true`; once set up, every route is admitted (criteria 2, 3).
- **CAP-3**
  - **intent:** A person accepting an invitation while the setting is on sets up two-step verification before anything else.
  - **success:** As D-8: after the accept, the page goes on to the app, where the set-up-only dialog opens at once; the offer's "Skip for now" is never shown for a required account (criterion 4).
- **CAP-4**
  - **intent:** Administrators and the person see the requirement where two-step state is shown.
  - **success:** As D-3, D-10, D-13: the Users table shows "Required but not set up" for every account and invitation without two-step while the setting is on; the user detail says the requirement comes from Settings; My account shows "Required by an administrator." and refuses Turn off with the reason (criteria 5, 7, 11).
- **CAP-5**
  - **intent:** An administrator's two-step reset still works under the setting, and the reset account must set up again.
  - **success:** As D-10: `accountTwoStepReset` under the setting succeeds; that account's sessions are confined from their next request and its next sign-in leads only to set-up (criterion 8).
- **CAP-6**
  - **intent:** Recovery, turning the setting off and the per-account flag combine without a gap.
  - **success:** As D-6, D-9: turning it off frees every account whose own flag is off from its next request and leaves set-ups under way usable; an account with its own flag stays confined; story 1.13's recovery leaves the setting and the recovered administrator owes set-up (criteria 12, 13, 14).
- **CAP-7**
  - **intent:** The deferred items that bind this story are met and recorded, and story 1.19 inherits a ready rule.
  - **success:** Every row of `deferred-intake.md` marked Taken is met by the build spec it names; the proposed dated lines are in `deferred-work.md` after the freeze (criterion 16).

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

## Non-goals

- Personal access tokens and what a token of an account owing set-up may do (story 1.19; D-7 hands it on).
- Email (story 1.17); a "remember this device" or any second factor but the authenticator app.
- Forcing accounts already set up to set up again when the setting is turned on.
- A count or list of the accounts the setting will confine, or a confirmation step before turning it on (D-17).
- The deferred items `deferred-intake.md` marks "not this story's".

## Access and restore

The setting is an installation record in `installation_settings`; a revision restore leaves it unchanged (standing rule 9, D-16). No revision restore exists yet; story 4.2 already holds the dated line for settings. Backups of settings are Epic 8's (story 1.15's line).

## Limits recorded

As listed at the end of `decisions.md`: 1 to 6 accepted with the rulings (2026-12-14), 7 accepted by the product owner on 2026-12-16. Limit 3 reads wider from 2026-12-16: the same set-up also ends the owner's other sessions (D-19).

## Code Map (at `2efc27f`; `brownfield.md` has the detail)

| Area | Files | Specs |
|---|---|---|
| Setting storage and save | `server/installation/settingsStore.ts`, `shared/settings.ts`, `server/installation/Installation.ts` (`settingsSignIn` 871–890), `server/api/handlers.ts` (1330–1341, `deploymentKeyInput` 208), `shared/routes.ts` (1107–1119) | 1, 2 |
| The rule | new `server/installation/twoStepRule.ts` (name the build's choice); `gate.ts` (122, 183, 221–235), `signInStore.ts` (1195–1212, 1785, 1798–1801), `twoStepStore.ts` (428, 567, 630, 822, 827), `accountAdminStore.ts` (138–156, 186, 218, 465–486), `resetLinkStore.ts` (365), `adminRecoveryStore.ts` (357), `invitationStore.ts` (445), `shared/accounts.ts` | 1 |
| Activity words | `shared/settings.ts` labels and value words; `shared/activity.ts` `describeEntry` (unchanged kind) | 2 |
| Settings page | `src/admin/SettingsPage.jsx` (`SignInGroup` 574–631), `src/admin/settingsClient.js` (59–72), `src/admin/settings.css` | 3 |
| Users and detail | `src/admin/usersClient.js` (33, 47–54, 508–519), `UsersTable.jsx` (90–100), `UserDetail.jsx` (926–953) | 3 |
| Invitation and open pages | `src/admin/InvitationPage.jsx` (251–262), `src/main.jsx` (1280–1345), `src/account/TwoStepOffer.jsx`, `src/account/TwoStepRequiredDialog.jsx` (unchanged wording) | 4 |
| Tests | new `server-tests/two-step-everyone.test.ts`, `server-tests/settings-require-two-step.test.ts`, `browser-tests/two-step-everyone.spec.mjs`, `tests/confirm-hold.test.mjs`; extended (`git diff --name-only 2efc27f..3bac743`) `server-tests/account-admin-routes.test.ts`, `account-users-read.test.ts`, `settings-installation.test.ts`, `settings-sign-in.test.ts`, `settings-store.test.ts`, `signin-helpers.ts`, `two-step-admin.test.ts`, `tests/activity-describe.test.mjs`, `settings-client.test.mjs`, `settings-rules.test.mjs`, `users-client.test.mjs`, `browser-tests/session-use.spec.mjs`, `settings.spec.mjs`, `two-step-required.spec.mjs`, `user-detail-security.spec.mjs`. The whole-story review fixes (`stories/6`) also extend `tests/access-checks.test.mjs`, `server-tests/activity-secrets.test.ts` and `two-step-page-text.test.ts` | 1–5; review fixes |

## Success signal

- Server tests: the condition in each of the six places with the setting on and the flag off; the gate's exact-set sweep over every gated route with the setting on; a session open before the save refused on its next request; sign-in and acceptance completing into a confined session; turn-off refused by the setting; an administrator's reset under the setting; recovery under the setting; turning off releasing accounts without their own flag; the save's version, turn-on refusals, no-op and entry; the Users and detail reads' new fields; the activity secrets search unchanged.
- Unit tests: the setting's words and `describeEntry` for `require_two_step`; the Users client's chip from the new field.
- Browser tests in Chromium and WebKit iPhone: Settings turning the setting on and off with its status lines and refusals; an open page in another tab confined at its next request; a sign-in and an invitation acceptance leading to the set-up-only dialog; the Users chip and the detail note; My account's Turn off refused; axe on each changed screen; `expectSharedClasses` on each.

## Assumptions

- No installation in real use exists before this story, so re-creating local and test installations loses nothing (standing rule 8).
- The deployment key of a test installation stays the one its secrets were saved with during a run.
- The installation-wide setting is read in the same SQL statement as the session at no measurable cost beside the rows already read there.
