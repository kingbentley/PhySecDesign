---
title: "Story 1.13, spec 4: The recovery page"
type: 'feature'
created: '2026-12-07'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/wording.md'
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
- [ ] Tests first, run failing.
- [ ] Address, page, client, test servers' secret, browser file.

**Acceptance Criteria:**
- Criterion 4: → "Recovery", "Afterwards". Supporting 5: → "Old session".

**Deliberate breakages:** putting the code in the address; keeping the code after Done; the page sending the read on an empty field.

## Verification

`npm run typecheck`, `npm test`, `npm run build`; browser files `recover`, `reset-page`, `invitation`, `signin`, `second-step`, `setup` and the eleven server-b files `brownfield.md` lists, in one invocation per browser project, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone; the listed older files pass; the fixture administrator's sign-in is unaffected.
