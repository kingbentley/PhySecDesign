# Story 1.16: decisions (ruled and frozen 2026-12-14)

**Ruled 2026-12-14: every item is ruled as its option (a), as recommended.** D-1, D-5, D-6, D-7, D-8, D-11, D-12 and D-19 are Kevin's own rulings: the orchestrator showed him each with its main alternative and three consequences (a lost deployment key confines everyone without two-step; a password holder can set up two-step first; two reused key refusals say "Ask an administrator." to an administrator) and asked whether to rule (a) on all eight; his answer was "A". D-2, D-3, D-4, D-9, D-10, D-13 to D-18 and D-20 are "Claude, accepted on Kevin's instruction, 2026-12-14" (Kevin may overrule any; he was told D-17 has no confirmation step and no count). The six recorded limits are accepted with the rulings. The spec was frozen the same day. Rejected options are kept for the record. Each item names its kind:
- **Product owner's**: it reads one of Kevin's earlier rulings, sets a security or access rule, or fixes visible wording.
- **Orchestrator's**: design within those.

**Flag** marks an orchestrator's item that changes another story's ruling, reply shape or tests. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `2efc27f` (`brownfield.md`).

## At a glance

| D | Question | Ruled (a) | Kind (ruling) |
|---|---|---|---|
| D-1 | One rule or two | One effective rule: the account owes set-up when it has no `two_step` row and its own flag **or** the installation's setting is on; one SQL fragment used in all six places | Product owner's (access); ruled (a), Kevin, 2026-12-14 |
| D-2 | Where the setting lives | Column `require_two_step` of `installation_settings` under the Sign-in version; local and test installations re-created | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-3 | What the reads answer | Users entries, invitation entries and the detail gain `twoStepRequiredEffective`; both reads gain `requireTwoStepForEveryone`; `twoStepRequired` keeps its meaning | Orchestrator's, **Flag**; ruled (a), Claude, 2026-12-14 |
| D-4 | "From its next request" | Decided in the gate's deciding step from the same SQL; a request decided before the save's step is admitted, every one after is refused; other tabs learn at their next gated request or session read; no one is signed out | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-5 | Turning it on | Refused without a usable deployment key, and refused `two_step_self_required` while the saving administrator's own two-step is off; allowed while other administrators lack it | Product owner's (security); ruled (a), Kevin, 2026-12-14 |
| D-6 | Recovery and lock-out while required | Recovery leaves the setting; the recovered administrator owes set-up; a lost deployment key confines everyone without two-step until the key is restored (a limit); no route is opened to confined administrators | Product owner's (security); ruled (a), Kevin, 2026-12-14 |
| D-7 | Tokens (story 1.19) | Nothing built; the one fragment is exported for the token path; a dated line asks story 1.19 to refuse a token of an account owing set-up | Product owner's (access); ruled (a), Kevin, 2026-12-14 |
| D-8 | The invitation path | Accept → the page reads the two-step state → when required, or when the read fails, straight to the app, where the set-up-only dialog opens; the offer and "Skip for now" never shown to a required account | Product owner's (visible flow against S-27); ruled (a), Kevin, 2026-12-14 |
| D-9 | Turning it off | Frees, from its next request, every account whose own flag is off; set-ups under way stay usable; the open dialog closes at its next session read; no per-account entries | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-10 | Per-account controls while on | Require / Remove keep working on the account's own flag; the detail adds a Settings note; Reset's confirmation uses the effective value | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-11 | The log entry | One `setting_changed` with setting `require_two_step`, from and to; no entry per account | Product owner's (wording); ruled (a), Kevin, 2026-12-14 |
| D-12 | Wording | Reuse every existing line for the person; new lines only on Settings, the detail note and the log, each marked new wording | Product owner's (wording); ruled (a), Kevin, 2026-12-14 |
| D-13 | Invited and deactivated rows | Both show "Required but not set up" while the setting is on and they have no two-step | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-14 | Browser tests that turn it on | Only the new `two-step-everyone.spec.mjs` turns it on (every setting-on case of specs 3 and 4 lives there), on the project's second sign-in server, with its own administrator created by the file; guards at start and end; restored in `afterEach` | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-15 | Deferred row 1050 (the offer's set-up losing codes) | Taken by spec 4: the offer's set-up holds confinement as the set-up-only dialog's does | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-16 | Restore and backup | An installation record, unchanged by a revision restore; backups already Epic 8's | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-17 | A confirmation or count before turning on | None: the hint says what happens; the status line names the change | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-18 | Build split and implementer | Five specs: 1 and 2 (rule and save) Opus; 3, 4, 5 (screens, invitation path, evidence) Sonnet-eligible | Orchestrator's; ruled (a), Claude, 2026-12-14 |
| D-19 | Other sessions when owed set-up is completed | The confirm that ends owing ends every other session of the account (they were opened with a password alone) | Product owner's (security); ruled (a), Kevin, 2026-12-14 |
| D-20 | Where the checkbox sits | UX S-33's order: after Invitations last, before project creation | Orchestrator's; ruled (a), Claude, 2026-12-14 |

## Decisions

1. **D-1 One rule or two** — Product owner's (sets the access rule of AD-12 for the installation; extends story 1.11's D-15 and D-16, which Kevin's orchestrator ruled). Ruled (a): Kevin, 2026-12-14, "A".
   - (a) **Ruled.** Two stored sources, one rule. The account's flag (`users.two_step_required`, story 1.11) and the installation's setting (`installation_settings.require_two_step`) are stored apart, so turning the setting off restores exactly what administrators set per account. "Required" = flag `OR` setting; "owing set-up" = required `AND` no `two_step` row. Both are written once, as SQL fragments in one new server module (for example `server/installation/twoStepRule.ts`, taking the users alias; it names its tables as strings, as `GATE_TWO_STEP_TABLE` does, so it imports no store), and the six places of `brownfield.md` section 1 use them. A test pins that each place answers the same for the four combinations of flag and setting, with and without a `two_step` row.
     - Pros: one choke point for the rule; the gate stays one SQL read; turning off is lossless; the screens and the gate cannot disagree.
     - Cons: six call sites change in one spec.
   - (b) Turning the setting on writes `two_step_required = 1` on every account, and off clears it. Cons: off would also clear per-account requirements set before; accounts invited later need it too; many rows written in one step.
   - (c) Keep the six copies and add `OR setting` to each. Cons: the drift the review of story 1.11 found (whole-story review, finding 16) repeats.

2. **D-2 Where the setting lives** — Orchestrator's (deferred row 1254 already names the column; story 1.15's D-1, D-2 were ruled). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
   - (a) **Ruled.** `require_two_step INTEGER NOT NULL DEFAULT 0 CHECK (require_two_step IN (0, 1))` in `installation_settings`'s `CREATE TABLE`, `DEFAULT_ROW.require_two_step = 0`, `raiseVersion` inserting it, a synchronous `SettingsStore.requireTwoStep()` reader. The Sign-in group's read and save carry it under `sign_in_version`. `CREATE TABLE IF NOT EXISTS` adds no column, so every local and test installation is re-created after spec 1 (standing rule 8; story 1.11's precedent); CI creates fresh ones.
   - (b) An `ALTER TABLE … ADD COLUMN` when `PRAGMA table_info` lacks it. Cons: a conversion standing rule 8 says not to write before the first release.
   - (c) A row in a key-value table. Cons: a second storage pattern for one boolean.

3. **D-3 What the reads answer** — Orchestrator's, **Flag** (extends story 1.10's Users read and story 1.11's detail, which tests pin). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
   - (a) **Ruled.** Each Users entry and the detail gain `twoStepRequiredEffective: boolean` (flag or setting, from the D-1 fragment), and each live-invitation entry gains it (the setting's value, D-13). The Users read and the detail reply gain `requireTwoStepForEveryone: boolean`. `twoStepRequired` keeps its meaning (the account's own flag), so the per-account controls stay right. The chip reads `twoStepRequiredEffective`; the detail's note reads `requireTwoStepForEveryone`. `twoStepStateReply.required` becomes the effective value (My account needs nothing else).
     - Pros: the server answers the rule; the page composes nothing (standing rule 6).
     - Cons: two new fields on two pinned replies.
   - (b) Only `requireTwoStepForEveryone`, the page combining it with `twoStepRequired`. Cons: the rule then lives in the page too.

4. **D-4 "From its next request"** — Orchestrator's (reads story 1.11's D-16, ruled). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
   - (a) **Ruled.** The setting is read inside the gate's session SQL, in the deciding step. A request whose deciding step ran before the save's step is admitted (its work is atomic with its decision); every request decided after it is refused `two_step_setup_required`. Other tabs and pages learn at their next gated request (the refusal raises story 1.11's event, which reads the session) or their next session read (focus, `visibilitychange`, story 1.6's broadcast), as story 1.11 built; nothing is pushed. No session is ended: confinement, not sign-out (pending input kept, story 1.11's D-17). A page that only pings `sessionUse` stays unconfined on screen until one of those happens (limit 2).
   - (b) End every session of an account without two-step when the setting is turned on. Cons: discards pending input; the story says "can do nothing but set it up", not "signed out".

5. **D-5 Turning it on** — Product owner's (security: who and when; story 1.11's D-15 applied to everyone). Ruled (a): Kevin, 2026-12-14, "A".
   - (a) **Ruled.** In `saveSignIn`'s step, after the version check, only when the stored value is off and the input is on: (1) the deployment key's refusal (`deployment_key_missing` / `deployment_key_mismatch`) unless set-up is possible (the key's state read in the gate's await when `requireTwoStep` is true; `keyRefusal` as `setTwoStepRequired` uses it); (2) `two_step_self_required` when the saving administrator has no `two_step` row. Both write nothing for any field of the group (the save is all or nothing). Allowed while other administrators lack two-step: they are confined and can set it up. Turning off is never refused for these.
     - Pros: no installation-wide lock-out by a missing key; the administrator who turns it on cannot confine themself out of Settings; one administrator with two-step always exists at the moment it is turned on.
     - Cons: an administrator must set up their own two-step before turning it on.
   - (b) Allow it without one's own two-step and confine the saver too. Cons: a sole administrator could lose Settings until set-up; with a lost key, the installation is locked.
   - (c) Refuse while any administrator lacks two-step. Cons: one inactive administrator blocks the setting.

6. **D-6 Recovery and lock-out while required** — Product owner's (security; touches story 1.13's recovery, which Kevin's orchestrator ruled, and AD-12's store rule). Ruled (a): Kevin, 2026-12-14, "A".
   - (a) **Ruled.** No route is opened to a confined session, administrators included (AD-12: "can do nothing but set it up"). Story 1.13's recovery leaves the setting as it is; the recovered administrator signs in and owes set-up, which needs a usable deployment key. If the key is lost or replaced after the setting was turned on, every account without two-step (a recovered administrator included) is confined until the operator restores the original deployment key. Administrators with two-step can turn the setting off only through a session still open or by signing in with one of their recovery codes, since `secondStep` refuses authenticator codes `deployment_key_mismatch` (`signInStore.ts` 1241, 1281) (reviews R1-2, R2-4). An administrator's two-step reset under a broken key confines the reset account to a set-up that cannot run; it is not refused, since that account's authenticator codes are refused under the same key anyway (review R1-5). Recorded as limit 1 (it widens story 1.11's limit 10 from chosen accounts to everyone without two-step).
     - Pros: no bypass of the rule; nothing new on the recovery path.
     - Cons: the key-loss case needs the operator.
   - (b) Recovery also turns the setting off and logs it. Cons: changes story 1.13's ruled behaviour and makes a recovery code a way to drop the requirement for everyone.
   - (c) Admit `settings` and `settingsSignIn` for a confined administrator. Cons: breaks AD-12's store rule; a stolen administrator password could turn the requirement off without a second factor.

7. **D-7 Personal access tokens (story 1.19, not built)** — Product owner's (access: what a token of an account owing set-up may do). Ruled (a): Kevin, 2026-12-14, "A".
   - (a) **Ruled.** Nothing about tokens is built. Spec 1 exports the D-1 fragment so the gate's token path can use it. Proposed dated line for story 1.19 (it extends row 1000): a token of an account owing set-up, by its flag or by the setting, is refused `two_step_setup_required` on every route, and creating a token is already person only (refused while confined, as every route but set-up's is). `settingsSignIn`'s new field needs no new token test beyond row 1229's.
   - (b) Decide token behaviour now. Cons: no token code exists to test it.

8. **D-8 The invitation path's order** — Product owner's (a visible flow that leaves S-27's card for the app's dialog; review R2-5). Ruled (a): Kevin, 2026-12-14, "A".
   - (a) **Ruled.** Accept (unchanged: account, memberships, session, entry in one step) → `accepted()` reads the two-step state (admitted: a set-up-only route) → when `required` is true, or the read fails (the app's session read then decides; review R1-10), `location.replace('/')`, where the session read answers `twoStepSetupRequired` and the set-up-only dialog opens over the app before anything else; the offer and "Skip for now" are never shown to a required account. When not required, story 1.5's offer as today.
     - Pros: one tested set-up-only flow for every way in; one small change on the page.
     - Cons: the person leaves the invitation card for the app's page under the dialog.
   - (b) Set-up in place on the invitation page, without "Skip for now". Cons: a second required variant of the offer, with its own Sign out, session-loss and tests.
   - (c) Set up two-step in the accept form, before the account exists. Cons: a secret held before an account; a new public flow.

9. **D-9 Turning it off** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
   - (a) **Ruled.** The setting's off-value takes effect at each session's next decided request: accounts without their own flag are admitted; accounts with it stay confined. Set-ups under way (`two_step_setups` rows) stay usable until they expire; a confirmed one turns two-step on as usual. An open set-up-only dialog closes at its next session read (focus, `visibilitychange`, after its recovery codes are saved), as story 1.11's D-17 built. No per-account entry is written; the one `setting_changed` entry records it. A sign-in completed while the account was required cleared its pending set-up offer (`takeNotices` clears it either way), so after turning off that account is not offered set-up again at sign-in; My account still offers it (limit 6; review R2-11).
   - (b) Close open dialogs at once by a broadcast. Cons: new push mechanism for a rare change.

10. **D-10 Per-account controls while the setting is on** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** The detail entry, as every change answers it, carries `requireTwoStepForEveryone`, so the note survives a change. The detail's Require and Remove the requirement keep acting on the account's own flag, with their story 1.11 rules (self, key). While the setting is on, the detail shows the new note "Required for everyone in Settings." (with "Required by an administrator." only when the account's own flag is on, as today); the chip reads the effective value. Reset two-step verification's confirmation uses its required variant when `twoStepRequiredEffective` is true. The reset under the setting confines the account from its next request (criterion 8). Intended, while the setting is on: after Remove, the status line reads story 1.11's "Requirement removed." while the chip stays "Required but not set up" beside the Settings note; Require's confirmation text is unchanged though the account is already confined (review R3-10).
    - (b) Hide Require / Remove while the setting is on. Cons: an administrator cannot prepare per-account requirements that survive turning the setting off.

11. **D-11 The log entry** — Product owner's (wording of the log's Detail). Ruled (a): Kevin, 2026-12-14, "A".
    - (a) **Ruled.** `require_two_step` joins `SETTING_NAMES`; a change writes one `setting_changed` entry (`viaAdministration`, from and to, booleans). Label "Two-step verification for everyone"; values "Required" / "Not required" (new wording). No entry per account confined or released.
    - (b) A new kind `two_step_required_for_everyone`. Cons: a new kind, filter and test for what `setting_changed` already carries.

12. **D-12 Wording** — Product owner's (visible wording). Ruled (a): Kevin, 2026-12-14, "A". `wording.md` lists every line with its source.
    - (a) **Ruled.** The Settings hint's "Turn on your own in My account first." shows also to an administrator who has two-step: kept, one hint for both (review R3-12). For the person, nothing new: the set-up-only dialog, `two_step_setup_required` ("… An administrator requires it for your account."), `two_step_required` and My account's "Required by an administrator." are true of the setting as well (an administrator turned it on) and stay. New wording only for: the Settings checkbox label (UX S-33's own words, "Require two-step verification"), its hint, the detail's Settings note, the log's label and values, and the turn-on refusal (reusing `two_step_self_required`'s existing message). The `settingsSignIn` summary gains "and whether two-step verification is required for everyone". The reused `deployment_key_missing` and `deployment_key_mismatch` messages end "Ask an administrator." / "Ask an administrator to deploy it again …" and are read on Settings by an administrator; kept on purpose as one message per refusal, flagged for Kevin (review R2-12).
    - (b) Separate person-facing lines for the setting ("This installation requires …"). Cons: new wording in five places for the same instruction.

13. **D-13 Invited and deactivated rows** — Orchestrator's (reads "every account without it"). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** While the setting is on, an Invited row shows "Required but not set up" (the person will owe it at acceptance) and a deactivated account without two-step shows it too (as story 1.11 does for a per-account requirement). Both from `twoStepRequiredEffective`.
    - (b) Invited rows stay without a two-step value. Cons: "Off" reads as allowed.

14. **D-14 Browser tests that turn the setting on** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** Only `browser-tests/two-step-everyone.spec.mjs` turns the setting on. Spec 3 creates it with the Settings, Users, detail and My account cases (criterion 1's turn-on and criteria 5, 7, 8, 9, 11); spec 4 extends it (criteria 2, 3, 4, 12). `settings.spec.mjs` keeps only cases with the setting off (the checkbox drawn and saved off). The file runs on the project's second sign-in server (`signInServers(project)[1]`), which other files share and `recover.spec.mjs` uses for story 1.13's recovery, so it creates its own administrator through an invitation and sets up that administrator's two-step (`two-step-helpers.mjs`), never touching the set-up or recovery administrator, `SECOND` or `SIGN_IN_ADMIN`, which other files sign in with a password alone; its session is kept in one request context opened in `beforeAll` (a code is refused again within its 30-second step, so no new sign-in per test), and no test signs it out or deactivates it; `beforeAll` fails fast if the setting is found on; every test restores it off in `afterEach` through that administrator's session; `afterAll` turns it off again if found on and asserts it is off (in serial mode a failed test skips the rest of the file, so the end check is a hook, not a test). A failed restore fails the file loudly, naming the setting; the files that follow on that server (`two-step-required`, `user-detail*`, `users-*`) are then at risk and the evidence build says so (review R3-1, R3-2). A number in `test-addresses.mjs` `FILES` if it makes refused sign-ins. No change to `playwright.config.mjs` or `serve.mjs` (reviews R2-1, R3).
    - (b) A third server per project. Cons: changes the config (an Ask First of earlier stories).

15. **D-15 Deferred row 1050** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** Taken by spec 4: the offer's own set-up after a sign-in takes its own hold, separate from `setupHeld` (reusing that would draw the set-up-only dialog and unmount the offer). The hold starts when the person chooses "Set up two-step verification" (so a set-up already scanned is not replaced; start and confirm are set-up-only routes) and lasts to the recovery codes' closing button; while held, `setupShown` does not draw the dialog and the effect that drops the offer on confinement does nothing. The closing button reads the session (as `TwoStepRequiredDialog`'s `done()` does) and releases the hold when that read answers (review R3-6, R3-7). The setting makes the race reachable by any administrator, not only one acting on that account.
    - (b) Leave it open. Cons: a person can lose valid recovery codes when the setting is turned on during their set-up.

16. **D-16 Restore and backup** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** The setting is an installation record; a revision restore leaves it unchanged (standing rule 9). Story 4.2's and Epic 8's existing dated lines for `installation_settings` cover it; no new line.

17. **D-17 A confirmation or count before turning on** — Orchestrator's. Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** None. The hint says that accounts without two-step must set it up at their next request; the group's status line names the change; Users shows who is required. Settings' groups save without a confirmation (story 1.15's D-14).
    - (b) A confirmation with the number of accounts without two-step. Cons: a count read and a dialog for a reversible setting.

18. **D-18 Build split and implementer** — Orchestrator's (the brief's rule: secrets, access rules or the gate on Opus). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** Spec 1 (the rule in store and gate) and spec 2 (the save, its refusals and entry) touch the access rule and the deployment key's state: Opus. Spec 3 (Settings control, Users, detail), spec 4 (invitation path, row 1050, the everyone browser file) and spec 5 (evidence) touch screens, wording and tests of screens only: Sonnet-eligible. Each security rule ships with its tests in the same spec. Spec 4's `main.jsx` hold (row 1050) is display only: the gate decides every request whatever the page draws, so the Sonnet line holds (review R2-13).
    - (b) Specs 1 and 2 as one. Cons: about 25 files and two test files in one session.

19. **D-19 Other sessions when owed set-up is completed** — Product owner's (security; review R1-1, the attacker lens). Ruled (a): Kevin, 2026-12-14, "A".
    - (a) **Ruled.** In `confirmTwoStep`'s step, when the account owed set-up before the confirm (the D-1 fragment, read in the step), end every other session of the account through `SignInStore.endOtherSessions` (story 1.6), keeping the confirming session; the other tabs meet story 1.6's session-ended dialog (pending input kept). A confirm by an account that did not owe set-up keeps story 1.5's behaviour. Test: a second session signed in with the password while owing answers `not_signed_in` after the first confirms. Built in spec 1 (Opus).
      - Pros: a session opened by someone holding only the password cannot inherit full access when the owner sets up two-step; the owner cannot use "Sign out everywhere else" while confined, so nothing else removes it.
      - Cons: the owner's own other tabs sign in again; changes story 1.5's and 1.11's confirm for owing accounts.
    - (b) Leave other sessions. Cons: the attack stands; under the setting it applies to every administrator without two-step.

20. **D-20 Where the checkbox sits** — Orchestrator's (review R2-6). Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-14.
    - (a) **Ruled.** UX S-33's order: period, invitation life, Require two-step verification, project creation; `FIELD_ORDER.signIn` follows.

## Limits recorded (accepted with the rulings, 2026-12-14)

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | A deployment key lost or replaced after the setting was turned on confines every account without two-step until the operator restores the key; administrators with two-step can turn the setting off only from a session still open or after signing in with a recovery code; an administrator's two-step reset meanwhile confines its account | D-5, D-6 | Nothing later: post-proof-of-concept limit (widens story 1.11's limit 10) |
| 2 | An open page that only pings `sessionUse` keeps showing its page until its next gated request or session read | D-4 | Nothing later: post-proof-of-concept limit |
| 3 | Someone holding an account's password while it owes set-up can set up two-step first and so lock the owner out; for an administrator without two-step this is a takeover with two-step-backed rights, including turning the setting off. The `two_step_on` entry records it; the owner needs another administrator's two-step reset | D-1, D-19 | Nothing later: post-proof-of-concept limit (as story 1.11 for one account; story 1.17 adds no factor) |
| 4 | Tokens of an account owing set-up are untested | D-7 | Story 1.19 (proposed dated line) |
| 5 | An open set-up-only dialog stays up after the setting is turned off until its next session read; a set-up started in it and not yet confirmed is then dropped silently | D-9 | Nothing later: post-proof-of-concept limit |
| 6 | An account that signed in while required has lost its pending set-up offer when the setting is turned off; My account still offers set-up | D-9 | Nothing later: post-proof-of-concept limit |
