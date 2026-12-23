---
ticket: 7
title: 'Story 1.18, spec 7: The invite panel and the secret fields'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
---

> **Touches no server rule; texts, a shared rule and how three fields look: a Sonnet implementer may build it (D-23). Owns no criterion; supports 19.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build` once its condition below is met.**
> After build 6.

## Intent

**Problem:** The invite panel keeps its own copy of outcomes and time, three secrets repeat one rule, and browsers may offer to keep them.

**Approach:** Three deferred items, and the panel's one new line. Builds to D-10 (the wait), D-18, D-19.

## Boundaries & Constraints

**Always:**
- `invitationClient.js` uses `shared/email.ts`' list of outcomes and the one 65-second wait, loaded the way the module loads its other shared rules. A test fails if an outcome has no line. A connection that is not answered still reads "not known".
- One shared helper makes a secret's field: trimmed, a least and greatest length, a pattern. The two keys and the password use it. Each keeps its own limits and sentence; no accepted or refused value changes.
- The panel's one deployment-key line (`wording.md`), whatever the service, so it need not know which is used.
- D-18: look first. Open the built page in each real browser there is, with a throwaway profile and made-up values: what is offered after a save, and what is filled in on a return, with a saved sign-in for the site present. Never the product owner's own profile. Record it in the build record.
- Only if a browser offers or fills: the masked text field for all three, by the plain `@supports` test for the masking style, password fields elsewhere; spelling help, capitals and suggestions off; the label and hint unchanged. No shared component: one screen uses it.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change what a secret may contain.
- Use a real key, password or profile.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each outcome in the panel | answered replies | one line each; the link stays on screen and can be copied |
| An outcome added to the list without a line | a planted one | the test fails |
| Invitation by SMTP | the browser tests' mail server | arrives; "Sent to …" |
| The three rules | the limits' edges for each | as before |
| Masked field, if built | both projects | typed characters not visible; the value saved; axe clean |

## Code Map

`src/admin/invitationClient.js`, `src/admin/SettingsPage.jsx`, `src/admin/settings.css`, `shared/settings.ts`, `shared/email.ts`; `tests/`; the invite and Settings browser files.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server` (shared rules), `npm run build`, and the Settings, email and users browser files in both projects.

**Done:** every row passes; what each browser did is recorded, or which could not be looked at. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 15 findings), Edge Case Hunter (E, 5), Verification Gap (V, 1 gap shown by changing a copy, and 3 others, O). None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E1, E5 | If `shared/email.ts` cannot be loaded, a definite refusal reads "not known" and a lost session is not noticed | medium | True, and new with this build: refusals never needed the list | patch |
| B2 | No test of that | medium | True | patch |
| B3, E2, O1 | A load that stalls is outside the 65 seconds | low | "Email it" is shown only after a settings read that has already loaded `shared/settings.ts`, which loads `shared/email.ts`; the import then answers from the browser's module map | rejected |
| B4, E4 | A screen reader may speak what is typed in the masked field | low | True, and the cost D-18 (a) names | rejected as ruled; now said in the code's comment |
| B5, E3 | What is typed in the masked field can be copied | low | True, and within D-18 (a)'s "the browser's other protections do not apply" | rejected as ruled; now said in the code's comment; a limit below |
| B6 | The secret input's properties stand twice in the page | low | `tests/shared-class-pairs.test.mjs` refuses a spread on such an element, so that it can read the classes; the choice itself is made once | rejected |
| B7, B15 | Indentation, overlong lines, import order, two like comments | low | True | patch |
| B8 | The invisible characters' classes written twice | low | True: user name and password could drift apart | patch |
| B9 | What `pattern` must be is not said | low | True | patch: comment |
| B10 | The mask is checked on a blurred field only | medium | True | patch |
| B11, O2 | The look at the changed page was not recorded | medium | It was under way; recorded below | patch: the record |
| B12 | An outcome mapped to nothing counts as having a line | low | True | patch |
| B13 | The panel words a refused sign-in as "the email service refused the message" and does not point to Settings | low | `wording.md` keeps that line on purpose | rejected; a question in the build's report |
| B14 | The module hook is copied into two more tests | low | So in the other unit tests before this build | rejected |
| V1 | With the default wait changed to 15 or 10 seconds every test passed | medium | Shown by the reviewer | patch: both defaults tested with a mocked clock |
| O3 | The prototype's "Connect Google Maps" dialog (`src/App.jsx`) has a password field too | low | Outside this spec's three fields | rejected; in the build's report |
## Build Record

Building on branch `claude/story-1-18-build-7-9996c5`, from `story/1.18` at `da024ee` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

### D-18: the look, before the change

Seen on 2026-12-19: Chrome 159, with a sign-in saved for the site, offers "Update password?" after the Google Maps key is saved, which would put the key in place of the administrator's own saved password. So the condition is met: **the masked text field is built, for all three secrets.** The building session made this look and repeats it on the changed page; the implementer does not open real browsers.

### Work added by rulings and the orchestrator's notes

- **R1. A sign-in refused with another number than 535** (the product owner, 2026-12-19; both lines in `wording.md`). In `settingsClient.js`: `smtpTestLine` for `refused` at the step `sign_in`, `smtpFailureReason` for `refused` with `signIn`. 535 keeps its lines; a refusal at any other step keeps "refused the message (‹number›)" and "refused it (‹number›)". Never a word of the user name or password being wrong. Unit tests, and one row in the answered failures of `browser-tests/email-smtp.spec.mjs`.
- **R2. The race in "Five at once, one slow"** (`server-tests/email-smtp-send.test.ts`, build 3). After "the other four are recorded" and before the count, wait with `until` until the first person's message has arrived at the stand-in. Change nothing else there.

### Notes for the implementer

How the building session reads the points the spec leaves open:

- **The secret's helper** stands in `shared/email.ts` (settings.ts imports from it, never the other way): one function from a least length, a greatest length and a pattern of the allowed characters to the zod field, trimmed first, lengths by `characterCount`. `emailServiceKeyField`, `smtpPasswordField` and `mapsKeyField` are made by it; each keeps its own limit constants. The pattern says which characters are allowed, the lengths are the helper's, so no limit is written twice. `normaliseMapsKey` and `isValidMapsKey` go, and the page checks the map key with `mapsKeyField.safeParse`, as it does the other two. Before changing the rules, add tests of the edges for all three (one below, least, greatest, one above, white space around, a space inside, a non-ASCII letter, a character outside the basic plane counted once, an invisible character); they must pass before and after, which shows that nothing changed.
- **The panel's outcomes.** `sendInvitationEmail` loads `shared/email.ts` with a dynamic import beside the request, as `sendEmailTest` loads its rules (`loadRules`, passed in by tests), and hands `EMAIL_SEND_OUTCOMES` to `emailOutcome`; the module's own list goes. Nothing from `shared/` but `refusal.ts` is imported at its start. If the rules cannot be loaded the line is the one for no answer, since the message may have gone. One exported table gives each outcome its line (for `accepted`, the function of the recipient); the seven new outcomes share one message of `INVITATION_MESSAGES`. The unit test compares the table's keys with `EMAIL_SEND_OUTCOMES` through a small function of the test, and shows that the same function reports a planted outcome. An outcome of the list with no line, or one not in the list, reads as no answer.
- **The step.** The invitation's reply holds the outcome, the number and the recipient only (`shared/invitation.ts`), so a connection closed while securing reads the panel's one line for "nothing was sent". The server is not changed.
- **The wait.** One constant for both requests that send a message: `settingsClient.js`'s, renamed to fit both (`EMAIL_SEND_TIMEOUT_MS`); the panel's own goes.
- **The panel's deployment-key line** is the panel's own sentence in `INVITATION_MESSAGES`, no longer built from the Settings page's.
- **The masked field.** In `SettingsPage.jsx`, one page-local set of properties for a secret's input, decided once by `CSS.supports('-webkit-text-security', 'disc')`: where it holds, `type="text"`, `autoComplete="off"` and the class `settings-secret` after `ui-field-control`; elsewhere `type="password"` and `autoComplete="new-password"` as now. Spelling help, capitals and corrections stay off in both. Both secret inputs of the page (the Email group's `SecretField`, the Maps group's key) use it. `settings.css` has `.settings-secret` with that style inside `@supports`, the same test, so that the type and the mask agree. Label, hint, notice, size, errors, focus and emptying do not change. No component in `src/ui/`.
- **Its tests**, in both browser projects, for all three fields: the type and the computed style; two different values of the same length give the same picture of the field (compare the two screenshots' bytes as a boolean, print neither); the value is saved (the existing saves show it); axe finds nothing serious. The three existing checks of `type` `password` change with it. Where the browser does not support the style, the password field is used: show it in one test by making `CSS.supports` answer false before the page loads.
- **Invitation by SMTP**, in `browser-tests/email-smtp.spec.mjs` with its mail server: the message arrives, holds the link shown, and the panel reads "Sent to ‹email›. You can still copy the link." **Each outcome in the panel** by answered replies in `browser-tests/email.spec.mjs`, the link still offered and copied after each, in the test that already does this for the refusals.
- **Comments** at the heads of the files touched are brought up to date (the 10 and 25 seconds, the key line, `type="password"`).

Rules for this build: passwords, keys, user names and recipients are made up at run time; nothing made so is printed, also not by a failing check (compare booleans). Hosts in tests are `localhost`, `127.0.0.x` or names ending `.invalid` or `.test`. No Wrangler deploy or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Every visible sentence comes from `wording.md`; report a gap instead of filling it. Take the standing rules on styles and shared parts from `site-studio/AGENTS.md`. Start no subagent. Run the new tests and see them fail before writing the code, and report how they failed. Run `npm run typecheck`, `npm test`, the affected server test files, then `npm run build` and the affected browser files in both projects (`npx playwright test --config browser-tests/playwright.config.mjs --project=chromium browser-tests/email-smtp.spec.mjs --output <a folder outside the repository>`; files by full path with forward slashes; never the whole suite). The building session runs every check again. The Git Bash shell hangs on this machine: use PowerShell.

### D-18: what each browser did

Looked at on 2026-12-19, on Windows, in visible windows of the installed browsers, each time with a new throwaway profile, made-up values and the locally built page at `http://localhost` (Chrome does not save passwords on a page with an untrusted certificate). Each browser was looked at twice: after taking its offer to save the sign-in to this site, and without a saved sign-in. The sign-in page was the control: in the runs counted here every browser offered to save that password, so an absent offer later means something. The browser's own windows were read through Windows' accessibility interface. Profiles deleted afterwards.

| Browser | Password fields, as before this build | Masked text fields, as built |
|---|---|---|
| Chrome 159.0.8154.110 | With a saved sign-in, after saving the Maps key: "Update password?", which would replace the administrator's own. A key icon "Save your password" in the address bar as soon as a password or service key is typed, and after its save, with or without a saved sign-in. Nothing filled | No offer, no icon, no list, nothing filled |
| Edge 159.0.4402.72 | As Chrome: "Update your password?" with a saved sign-in, "Save your password?" without, after the Maps key; the icon for the other two. Nothing filled | The same: nothing |
| Firefox 162.0.1 | "Save password for http://localhost…?" after the mail server's password, under its user name, and after the service key, under the sender address. A click in any of the fields lists the saved sign-in, "Use a Securely Generated Password" and "Manage Passwords". Nothing filled unasked | The same: nothing |
| Waterfox 153.9.0 | As Firefox | The same: nothing |
| Safari, Mac or iPhone | Not looked at: there is none on Windows | Not looked at |
| Playwright's `chromium` and `webkit` | Not looked at for offers; they run the page's tests | - |

Not looked at either: other password managers, installed as extensions; a page served over HTTPS; Android.

**Side effect on the workstation:** starting the installed Firefox let its own automatic update run: 155.0.1 became 162.0.1. Its update settings are as they were. The later starts had updates turned off in the throwaway profile. The first look at Firefox, with 155.0.1, also showed the offer to save, but its control did not show, so it is not counted.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `sonnet` (D-23), no effort named; the three reviewers on `opus` at medium effort, as asked. The reviewers reported Opus 5.5 and could not see their effort. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (as the implementer reported): the 18 tests of the three secrets' edges passed before the change and after it; the two of the new helper failed before it; the two client test files failed on the missing export. The browser tests were written before the code but not seen failing on the old page.
- **R1** done, in the test's answer and the last failure. **R2** done: one wait for the first person's message before the count.
- **The step:** the invitation's reply cannot carry it, so a connection closed while securing reads the panel's one line for "nothing was sent" (`wording.md` gives all seven outcomes that line).
- **Earlier tests changed:** `settings-client` (the 454 and 534 rows, R1; the constant's name); `invitation-client` (the key's line; the list handed to `emailOutcome`; the wait); `email.spec`, `email-smtp.spec` and `settings.spec` (the fields' type and autocomplete, D-18; the key's line in the panel); `style-capture.spec` (its masking of secrets finds the new kind of field; this file runs on request only and was not run); `email-smtp-send` (R2).

**Limit found:** what is typed in a masked field can be copied from it, and a screen reader may speak it (D-18 (a), as ruled). It is the administrator's own entry; a saved secret is never in the field.

- **Checks** in `site-studio/`, run by the building session on the final code: `npm run typecheck` clean; `npm test` 1,484 passed; `npm run test:server` 102 files, 2,058 passed; `npm run build` passed; `settings`, `email`, `email-smtp`, `invitation` and `users-invite`: 108 passed in `chromium`, 107 passed and 1 skipped ("Forgot password by SMTP", chromium only) in `webkit-iphone`.
- **Not shown:** Linux and CI; a self-hosted or deployed installation; Safari; the 65 seconds by waiting (a mocked clock shows it).

## Orchestrator's verdicts (2026-12-19; Claude, accepted on the product owner's instruction)

Checked: the session's report, and the diff of `shared/`, `src/`, `email-smtp-send.test.ts` and `style-capture.spec.mjs` read line by line against `wording.md`. The test files were not read line by line. The session's checks were not run again: the merged tree equals the tree it tested (commit `303a51f`).

- **Masked fields (D-18):** accepted as built. All four browsers looked at offered to keep a secret, so the condition of D-18 is met. The cost D-18 (a) names (a screen reader may speak what is typed; the typed value can be copied) stands as an accepted limit for the whole-story review.
- **The panel's lines:** both new lines are `wording.md`'s own, word for word. No separate line for a connection closed while securing: accepted, the invite reply carries no step and `wording.md` gives the seven outcomes one line.
- **A refused sign-in in the panel** reads the line of any refused message, with no word of Settings. Visible wording, so the question goes to the product owner; nothing is changed until then.
- **One secret helper:** `secretField` replaces three written-out rules; the patterns were compared with the old ones and take the same values. `normaliseMapsKey` and `isValidMapsKey` are gone and nothing else used them.
- **The four added items:** 1 (another number than 535) done as ruled; 2 (the race) fixed in the test only; 3 and 4 done.
- **Open findings:** B3/E2/O1, B6, B13 and B14 rejected by the session: accepted. B4/E4 and B5/E3: the accepted limit above. O3 (the prototype's "Connect Google Maps" dialog takes a key in a password field): outside this story; noted for the story that replaces the prototype's dialog.
- **The worker error** in one whole server run ("Worker cloudflare-pool emitted error", cause not found; two later whole runs passed): not chased here. If it shows in CI it is looked at then. Corrected 2026-12-19: the test runtime itself crashed while running `email-smtp-settings.test.ts`; the cause was not found (that file passed 11 of 11 times alone in the whole-story review).
- **The workstation's Firefox** updated itself (155.0.1 to 162.0.1) when the session started it; told to the product owner.
- **Fixes after the review had no second review.** Carried to the whole-story review.
- **Not verified:** Safari; password managers installed as extensions; Linux and CI; a self-hosted or deployed installation; `style-capture.spec.mjs` was changed and not run.