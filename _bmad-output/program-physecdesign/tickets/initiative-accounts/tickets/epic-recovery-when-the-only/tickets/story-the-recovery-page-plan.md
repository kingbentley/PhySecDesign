---
ticket: 4
title: "Story 1.13, spec 4: The recovery page"
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'dispatch'
baseline_revision: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md'
---

> Builds to D-9, D-10, D-13 and `wording.md`'s page as ruled. Needs spec 3. Owns criterion 4; supports 5. No Kevin's decision is built here. **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A person holding a code has nowhere to enter it.

**Approach:** A link-style page at `/recover`, drawn before the session read: code, then the account shown back and story 1.11's password form, then Done (D-9). Browser tests run one real recovery per project on a per-run secret (D-13).

## Boundaries & Constraints

**Always:**
- `src/admin/invitationAddress.js`: `isRecoverPath` (`/recover`, `/recover/`). `src/main.jsx`: the branch beside `isResetPath`, `isLinkPath`, the lazy import and its chunk pattern; the page renders whatever the session.
- `src/admin/RecoverPage.jsx`, `src/admin/adminRecoveryClient.js` (read 10 s, use 30 s through `postJson`; pure outcome mappers for every refusal of `wording.md`, `NO_ANSWER`, `signin_busy`, `updating`, `invalid_input` by field), styles from `invitation.css`. The password form: extracted from `ResetPasswordPage.jsx` into a shared component used by both pages, or reused; the reset page's behaviour and texts do not change.
- The code lives only in component state, is sent in the body, cleared on Done and on "Use a different code", never placed in the address, storage or a log. The field has `autocomplete="off"` and `spellcheck="false"`.
- Continue and Set password send once and are held while sending (`aria-disabled`, the label "Checking…" / "Setting…"). The empty-field rule applies after normalising (spaces and dashes only is empty). After no answer on the use, a following `admin_recovery_used` shows "may already have been changed" (`wording.md`). When the session read says another account is signed in in this browser, Done adds the sign-out line (`wording.md`). `https_required` is mapped as the reset page maps it.
- Focus: the step's heading on each step change, set by script (WebKit); a code refusal focuses the code field with its message linked by `aria-describedby`.
- `browser-tests/playwright.config.mjs`: once per run (`??=` in `process.env`) and per project a generated email, code and JSON (hash, run start plus 65 minutes), as D-13 says; only the JSON (`ADMIN_RECOVERY_FOR_TESTS`) goes to the second sign-in server's `serve.mjs`, which validates it, writes `ADMIN_RECOVERY='<json>'` to that vars file and strips every `ADMIN_RECOVERY*` name from Wrangler's environment; `tests/browser-serve.test.mjs` extended (a written line parsed back; the strip). `tests/invitation-address.test.mjs` gains `isRecoverPath` rows. `test-addresses.mjs` `FILES` gains `recover.spec.mjs`.
- `browser-tests/recover.spec.mjs`: fails at once with "code expired: run longer than its life" past the expiry; otherwise creates the per-run administrator through the API (invite as administrator, accept, turn two-step on); "Recovery": open `/recover`, enter the code with dashes, see the name, set a password, Done; sign in with it alone, offered two-step set-up; the old cookie refused; axe on both steps. Mocked (`page.route`, `route.fetch()` where a delay is needed): each refusal of `wording.md` in its place; no answer on read and on use; `updating`; a code refusal in step two returning to step one.

**Ask First:** a link from the sign-in page; any change to `SIGN_IN_ADMIN` or the first sign-in servers.

**Never:** server or shared files; a real code in a test file, fixture or log (`process.env` only, as `setupCodeVariable`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Recovery | real code with dashes | step two shows ‹name› (‹email›); Set password; Done; Sign in link to `/` | N/A |
| Afterwards | sign in with the new password | no second step; two-step offer shown; old password refused | N/A |
| Old session | a context signed in before | next request shows signed out | N/A |
| Empty | Continue with nothing, or only dashes and spaces | "Enter the administrator recovery code."; no request | N/A |
| Double submit | Continue twice; Set password twice | one request each | N/A |
| No answer, then used | use gets no answer; Set password again gets `admin_recovery_used` | "may already have been changed" line, stays on step two | N/A |
| Another account here | this browser signed in as another account; Done | the sign-out line shown with Sign in | N/A |
| HTTPS | mocked `https_required` | the reset page's line | `https_required` |
| Address helper | `isRecoverPath` | `/recover`, `/recover/` true; `/recovery`, `/recover/x` false | N/A |
| Each refusal | mocked codes of `wording.md` | message on the code field (step one) | as mocked |
| Wait | mocked 429 with seconds | wait line with ‹time› | `admin_recovery_wait` |
| Password refusal | mocked `invalid_input` field password | stays on step two, field message | `invalid_input` |
| Code refusal in step two | mocked `admin_recovery_expired` on use | back to step one with the message, password cleared | `admin_recovery_expired` |
| No answer | read; use | the two no-answer lines | N/A |
| Updating | mocked 503 | story 1.11's updating line | `updating` |
| Different code | step two, Use a different code | step one, field empty | N/A |
| Reload | reload on step two | step one, nothing kept | N/A |
| Unit | `adminRecoveryClient` mappers | every code, field and `NO_ANSWER` mapped | N/A |
| Axe | both steps and Done | no serious or critical violation | N/A |

</frozen-after-approval>

## Code Map

- `tests/invitation-address.test.mjs` 60–96 (existing, extended); `tests/browser-serve.test.mjs` (existing, extended).
- `src/main.jsx` ~45–52, ~95–112, ~476, 732, 831, 958, 1248–1268, 1465, 1482, ~1523–1538; `src/admin/invitationAddress.js`; `ResetPasswordPage.jsx`, `resetLinkClient.js`, `invitationRules.js`, `postJson.js`, `waitWording.js`.
- `browser-tests/playwright.config.mjs` 34, 50–79, 108–118; `serve.mjs` 48–60, ~90, 102; `test-addresses.mjs` 22–33; `two-step-helpers.mjs` 122, 161; `reset-page.spec.mjs` (mocking patterns).
- New: `RecoverPage.jsx`, `adminRecoveryClient.js`, `tests/admin-recovery-client.test.mjs`, `browser-tests/recover.spec.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] Address, page, client, test servers' secret, browser file.

**Acceptance Criteria:**
- Criterion 4: → "Recovery", "Afterwards". Supporting 5: → "Old session".

**Deliberate breakages:** putting the code in the address; keeping the code after Done; the page sending the read on an empty field.

## Verification

`npm run typecheck`, `npm test`, `npm run build`; browser files `recover`, `reset-page`, `invitation`, `signin`, `second-step`, `setup` and the eleven server-b files `brownfield.md` lists, in one invocation per browser project, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone; the listed older files pass; the fixture administrator's sign-in is unaffected.

## Build Record

- Built on 2026-12-08 by the build session itself, not through step 3's implementation subagent. The dispatch could not carry the brief's rules: tests first, one test command at a time, and no secret in any file. The three review layers each ran on `opus` at `medium` effort, as Kevin instructed.
- Review diff base: `9b23a93`, spec 3's merge and this build's starting point, not the frontmatter's `b86911a`. So specs 1 to 3 were not reviewed again.
- Tests first. Before any code was written:
  - `tests/admin-recovery-client.test.mjs` failed to load, because the module did not exist;
  - `tests/browser-serve.test.mjs` failed to load, because `adminRecoveryVarsLine` was not exported;
  - `tests/invitation-address.test.mjs` failed its `isRecoverPath` test.
- Built:
  - `isRecoverPath` in `invitationAddress.js`, included in `isLinkPath`. `/recover` carries no secret, so only `/invite` and `/reset` keep the fragment capture and the reload on a changed fragment.
  - `adminRecoveryClient.js` and `RecoverPage.jsx`. In `main.jsx`: the branch, the lazy import (with the pages' retry, `loadPage`) and the chunk pattern.
  - Story 1.11's password form, moved unchanged from `ResetPasswordPage.jsx` into `NewPasswordForm.jsx`. The reset page renders the same markup (ids `reset-*`), checks, messages and order, and `reset-page.spec.mjs` passes unchanged. The move left `RESET_FIELDS` in `resetLinkClient.js` unused, so it is removed.
  - D-13's per-run secret in `playwright.config.mjs`, made with the recovery command's own generator, hash and secret value (imported from `scripts/recover-administrator.mjs`). Only the second sign-in server gets `ADMIN_RECOVERY_FOR_TESTS`. `serve.mjs` validates it, writes `ADMIN_RECOVERY='<json>'` to the vars file, and strips every `ADMIN_RECOVERY*` name from Wrangler's environment.
- Rulings on points the spec left open (the orchestrator's, 2026-12-08; Claude, accepted on Kevin's instruction):
  1. `updating` on `/recover` shows the refusal's own message, "Site Survey Design is updating, try again shortly.", not story 1.11's line, which names "this reset link". Test: "Updating on the read and on the use, and HTTPS".
  2. `https_required` counts as no answer, as on the reset page, so it shows this page's no-answer lines. Same test.
  3. **A departure from the frozen sentence** "After no answer on the use, a following `admin_recovery_used` shows 'may already have been changed'". Against the real server, a used current code answers `admin_recovery_not_issued` (D-4; `adminRecoveryStore.ts` 218), so `used` reaches only the loser of two simultaneous uses.
     - As built: on the use that directly follows a no answer on the use, in the same page visit, both `admin_recovery_used` and `admin_recovery_not_issued` show wording.md's line, stay on step two and offer Sign in.
     - Without that preceding no answer, `not_issued` keeps its own line and returns to step one.
     - Tests: the browser tests "No answer: on the read, and on the use; then 'used'…", "No answer, then 'not issued'…" and "'Not issued' on a use that does not directly follow a no answer…", and the unit test "after no answer on the use, 'used' or 'not issued'…".
- Other choices made within the spec:
  - Step two's heading is "Recover administrator access", wording.md's only heading apart from Done's.
  - The load-failure heading uses the existing template with the page name "recovery": "The recovery page could not be loaded".
  - Done's sign-out line comes from a fresh session read when Done shows. Every session of the recovered account has ended, so a session still there belongs to another account. The read sent at app start could name the recovered account itself.
  - When a code refusal sends the person back from step two, focus goes to the code field, not the heading. The code stays in the field, as it does after step one's refusals, and the password fields start empty.
  - Server b's administrator is `SECOND` (`project-test-helpers.mjs`), which the other server-b files set up and expect. So `recover.spec.mjs` sets the server up with `setUpSecondServer` and signs in as `SECOND`. `SIGN_IN_ADMIN` is not touched.

## Review Triage Log

Layers: Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG), each on `opus` at effort `medium`.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | BH | The "may already have been changed" line cannot be reached: the server answers a used code `not_issued` | medium | `adminRecoveryStore.ts` 218 refuses a used current fingerprint with `admin_recovery_not_issued` before the info or the use can answer `used` | intent_gap, ruled by the orchestrator (ruling 3 above) and built |
| 2 | BH, EC | "Use a different code" stays live while Set password is sending, so a late reply acts on step one | low | `afterUse` ran for a reply sent from a step that had since been left | patch: a visit counter drops the late reply; test "Use a different code while Set password is sending" |
| 3 | EC | The code field can be edited while the read is in flight, so step two shows the old code's account | low | `continueWithCode` reads `code` once, but `onSubmit` sends the current state | patch: the field is `readOnly` while sending; asserted in "Double submit" |
| 4 | BH, EC | A read reply with an unparseable `expiresAt` breaks the page (a RangeError in `expiryWording`) | low | `Intl.DateTimeFormat.formatToParts` throws on an invalid date | patch: the mapper requires a parseable date; unit cases added |
| 5 | BH, EC | `NewPasswordForm` does not catch an `onSubmit` rejection | false | Both callers resolve on every path: `postJson` catches every failure and the mappers are pure | rejected; the doc comment now states the contract |
| 6 | BH, EC | `RESET_FIELDS` is unused after the move | low | Nothing imports it any more | patch: removed |
| 7 | BH, VG | `GeneralLine`'s comment names `children` | low | The link comes from `line.signIn` | patch |
| 8 | BH | `serve.mjs` comments do not mention the recovery secret | low | The header and the `removeVars` comment | patch |
| 9 | BH, EC | The config does not check that inherited recovery values belong together | low | The config sets the values itself (`??=`). Only a partial set exported by hand breaks them, and the real recovery then fails loudly | rejected: unlikely in everyday use, and the fix adds branches |
| 10 | BH, EC | `--repeat-each` reuses the used code | low | D-13 accepts the limit, but the failure was unclear | patch: the test throws a clear D-13 message on a repeat or retry |
| 11 | BH | No browser coverage of `signin_busy`, or of the wait and shape refusals on the use | low | The page shows these through the same general-line and code-field paths that browser tests cover (`updating`, `expired`), and the mappers are unit-tested | rejected |
| 12 | BH | No test shows `afterNoAnswer` reset by "Use a different code" | low | `backToCode` resets it; ruling 3 makes the case matter more | covered: "'Not issued' on a use that does not directly follow a no answer" shows the flag lasts for one use only |
| 13 | BH | No test of `/recover` for a session that must set up two-step verification | false | `/recover` is in `isLinkPath` on purpose, as `/reset` is (spec: "the page renders whatever the session") | rejected |
| 14 | BH | The real recovery leaves an extra administrator on server b | false | The eleven server-b files run after `recover.spec.mjs` in the same invocation; see the build report's runs | rejected after the runs |
| 15 | BH | `stateHolds` depends on React's private fiber shape | low | A React upgrade could change that shape | patch: a comment; each use is paired with a check that finds the code while step two holds it |
| 16 | BH | The dotenv line rule is a copy, not Wrangler's parser | low | No dotenv package is installed | patch: the Wrangler version is noted; the real recovery is the end-to-end check |
| 17 | EC | After a no answer and "Use a different code", entering the same code again makes the read answer `not_issued` | low | The person left step two on purpose, and the read is not a use | rejected: the line then says to run the command again |
| 18 | VG | No chunk-retry test for the recovery page | low | The other `loadPage` pages each have one | patch: a "Chunk retry" test for the code chunk and the shared `invitation` stylesheet |
| 19 | VG | Nothing checks that only the second sign-in server gets the secret | low | No test reads the config's default export | patch: `browser-serve.test.mjs` checks every server's `ADMIN_RECOVERY_FOR_TESTS` |
| 20 | VG | Vars files with an `ADMIN_RECOVERY` line under `browser-tests/.local/` | false | They belonged to the run in progress; `.local/` is gitignored and cleared when a run ends | rejected |

No bad_spec. The one intent_gap was ruled and built. Nothing was deferred.
