---
id: SPEC-story-1-13-recovery-when-the-only-administrator-is-locked-out
status: done (built in specs 1 to 5, deployed run passed 2026-12-09, merged into develop by pull request 25 on 2026-12-09 after a whole-story review and two pull request rounds; limits no later story fixes are in SCRUM-335); frozen 2026-12-07, on the rulings of D-1 to D-19 (all option (a)): D-1, D-3 to D-8, D-14 and D-19 Kevin's ("Accept all nine", 2026-12-07), the rest Claude, accepted on Kevin's instruction, 2026-12-07; ready for bmad-build
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/decisions.md
  - ../spec-story-1-10-administration-users/wording.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/wording.md
  - ../spec-story-1-5-two-step-verification/decisions.md
  - ../spec-story-1-3-sign-in-and-sign-out/SPEC.md
  - ../spec-story-1-2-set-up-a-new-installation/SPEC.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.13: Recovery when the only administrator is locked out

The acceptance contract is story 1.13 of epics draft 0.7 (`epics.md`, "### Story 1.13: Recovery when the only administrator is locked out"), read with standing rules 1–15, the definition of done, FR-70 (administrator recovery, Cloudflare host), AD-12 and its refinements "Where counts are kept", "Lockouts", "Link secrets" and "Recovery", and the choices CA-29, CA-30, CA-44, CA-51 and CA-55. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 14 criteria and maps each to a capability and the one build spec that owns it. The decisions of stories 1.2 to 1.12 hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's. Jira: SCRUM-119 (label `1-13-recovery-when-the-only-administrator-is-locked-out`).

**Status: frozen 2026-12-07.** Every D-n in `decisions.md` (D-1 to D-19) was ruled on 2026-12-07 as its option (a): D-1, D-3, D-4, D-5, D-6, D-7, D-8, D-14 and D-19 by Kevin ("Accept all nine"), the other ten by the orchestrator session (Claude, accepted on Kevin's instruction; Kevin may overrule any). The thirteen recorded limits are accepted with the rulings. The spec review (three lenses, 52 findings: 45 applied, 5 in part, 2 turned into D-19) is applied as `review-spec.md` says. `deferred-intake.md` gives every deferred entry found a verdict, and the dated lines it promises are in `deferred-work.md`, dated 2026-12-07. The build order is 1, 2, 3, 4, 5; spec 5's deployed run happens only with Kevin's go-ahead at the time. Nothing is built.

## Why

An installation's administrators are its only way to manage people, and story 1.9 keeps at least one. If that last administrator loses their password, or their phone and two-step recovery codes, nobody can reset them (story 1.11 refuses an administrator's reset of their own account), and the installation is lost. The person who controls the Cloudflare account needs a way back in that the app itself never offers.

## Capabilities

- **CAP-1**
  - **intent:** A documented command, run on the operator's machine, names an administrator, makes a one-time administrator recovery code there, gives the installation only its hash, the account and the expiry, and prints the code.
  - **success:** As D-1 to D-3, D-15: `npm run recover:cloudflare -- --email ‹address›` puts `ADMIN_RECOVERY` through Wrangler and then prints a 24-symbol code that expires an hour later (criteria 1, 2, 12, 13); a failed put prints none.
- **CAP-2**
  - **intent:** The installation accepts a correct, current code once, and refuses any other.
  - **success:** As D-4, D-7, D-8, D-11: a used code is refused while the secret remains; wrong, expired, replaced and unissued codes are refused with their own reason; requests from another origin or without the app's header are refused (criteria 3, 7, 8, 10).
- **CAP-3**
  - **intent:** Using the code gives the named administrator a new password, turns their two-step verification off, ends their sessions and clears their sign-in wait.
  - **success:** As D-6, D-9: through `/recover` the administrator sets a password, then signs in with it alone and is offered two-step set-up; every old session is refused; an email wait is gone (criteria 4, 5).
- **CAP-4**
  - **intent:** Guessing codes is limited by set-up's counts, which a new code resets.
  - **success:** As D-5: recovery attempts share set-up's per-address and installation counts in the installation object; a new code clears them; old Worker copies cannot (criteria 6, 9).
- **CAP-5**
  - **intent:** No page or request in the app issues a code.
  - **success:** As D-12: route and source sweeps find no issuing route and no generator outside `scripts/` (criterion 11).
- **CAP-6**
  - **intent:** Recovery is shown to work on Cloudflare within a minute of the command.
  - **success:** As D-14: spec 5's three deployed runs each use the code within 60 seconds of the command finishing (criterion 14).
- **CAP-7**
  - **intent:** The deferred items that bind this story are met and recorded.
  - **success:** Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines are written to `deferred-work.md` at the freeze.

## Constraints

- One server build for both hosts (standing rule 7): the secret is an ordinary Worker binding read in the Worker; self-hosted it is absent until story 2.23, so every recovery request there answers `admin_recovery_not_issued`. No new dependency.
- The installation object never sees a code or reads `env`: the Worker compares the entered code with the secret's hash in constant time and passes the hash, the email and the expiry in each operation's input (CA-51; set-up's pattern, `server/auth/setupCode.ts`). Only SHA-256 hashes are stored (standing rule 14). Counts are raised before the check (D-5).
- Every write of a use happens in one synchronous step after the operation's only await, reading the clock again (story 1.11's D-5 pattern; `resetLinkStore.ts` `use`). A refused call writes nothing beyond its count.
- New tables only, created if absent under data format 1 (standing rule 8): `admin_recovery_current`, `admin_recovery_replaced`, `admin_recovery_used`. No existing column changes, so no installation needs re-creating; set-up's counting tables are reused as they are.
- Passwords are checked with story 1.2's rules for the named account's email and hashed through the one hash queue, with its `signin_busy` refusal (deferred entry 208).
- Standing rule 13 on both routes (`appOriginOnly`); standing rule 14's hash-only storage and `Referrer-Policy: no-referrer` on `/recover` (D-11).
- The command and the browser-test servers pass the secret value to Wrangler only on standard input or in a mode-600 vars file removed on exit (`serve.mjs`'s existing rule); the code is never in a file, argument, environment variable or log.
- Lesson of stories 1.11 and 1.12: a new page can match an older test's loose locator. Spec 4 names the older browser files it runs with (`brownfield.md`, "Older tests at risk").

### Always

- Build to the decisions in `decisions.md` as ruled (2026-12-07); a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in the order of `stories.yaml` (1 → 2 → 3 → 4 → 5). Files and their one owner: `scripts/recover-administrator.mjs`, `package.json`, `site-studio/README.md` (spec 1; spec 5 only runs the script); `scripts/deploy-cloudflare.mjs` (spec 1, exports only); `shared/adminRecovery.ts` (spec 2 makes it, spec 3 adds the route schemas); `server/installation/setupStore.ts`, `Installation.ts`, `adminRecoveryStore.ts`, `server-tests/account-store.test.ts`'s operations list (spec 2); `shared/routes.ts`, `shared/refusal.ts`, `server/env.ts`, `server/index.ts`, `server/api/handlers.ts` (spec 3); `src/main.jsx`, `src/admin/invitationAddress.js`, `ResetPasswordPage.jsx`, `browser-tests/playwright.config.mjs`, `serve.mjs`, `test-addresses.mjs`, `tests/browser-serve.test.mjs`, `tests/invitation-address.test.mjs` (spec 4); `deploy/acceptance/` (spec 5).
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus spec 4's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First

- Any use of a Cloudflare account: only spec 5 plans one, and only with Kevin's approval.
- Any dependency, or changing a pinned version (Wrangler included).
- Creating a session on use; changing set-up's own counting behaviour.
- Any text not in `wording.md`.

### Never

- Write a password, code, administrator recovery code, two-step recovery code, authenticator secret, deployment key, set-up code, cookie value, invitation or reset secret, or token into any file, log, commit or message: placeholders only.
- Add a page or request that issues a code; make the installation object read `ADMIN_RECOVERY`.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- The activity-log entries for issuing and using a code (story 1.14).
- The self-hosted form of the command (story 2.23) and the command in the published instructions (story 9.1).
- Access tokens and refresh grants on recovery (story 1.19).
- Recovering a standard user or a deactivated account; restricting recovery to a sole administrator (D-7).
- A link to `/recover` from the sign-in page (D-9); deleting the secret after use (D-1).
- The deferred items `deferred-intake.md` marks "not this story's".

## Access and restore

The new tables are installation records; a revision restore leaves them unchanged (standing rule 9, D-16). An installation restore is handed to Epic 8 (D-17, limit 11).

## Limits recorded

As listed at the end of `decisions.md`; accepted with the rulings, 2026-12-07.

## Success signal

- Unit tests: the command with a Wrangler stand-in (secret content, print order, failed put, code length and alphabet, expiry); the secret parser pinned to the command's output; the source sweep; the client's outcome mapping.
- Server tests: the store (record on use, used refused, counts shared and reset by a new code, old copies refused uncounted, account checks, every effect of a use); the routes (once, wrong, expired, origin, not issued, clock, busy, the route sweep, a use while signed in).
- Browser tests in Chromium and WebKit iPhone: a real recovery through `/recover` on each project's second sign-in server, then a sign-in with the new password alone and the two-step offer; mocked refusals; axe on both steps.
- Deployed: spec 5's run record, three uses within 60 seconds.

## Assumptions

- `wrangler secret put` on Cloudflare makes the new secret visible to the Worker's entry within a minute, as the set-up code's did (story 1.2 spec 4's runs); spec 5 checks it.
- The operator's clock is within 10 minutes of true time (D-3).
