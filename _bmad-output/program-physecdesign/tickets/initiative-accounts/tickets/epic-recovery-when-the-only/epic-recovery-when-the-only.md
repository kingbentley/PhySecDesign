---
tracker_id: "SCRUM-119"
type: epic
title: "Story 1.13: Recovery when the only administrator is locked out"
parent: "initiative-accounts"
covers: ["R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.13: Recovery when the only administrator is locked out

## Description

As the person who controls my organisation's Cloudflare account, I want a command that lets a locked-out administrator back in, so that losing a password or a phone does not lose the installation.

An installation's administrators are its only way to manage people, and story 1.9 keeps at least one. If that last administrator loses their password, or their phone and two-step recovery codes, nobody can reset them (story 1.11 refuses an administrator's reset of their own account), and the installation is lost. The person who controls the Cloudflare account needs a way back in that the app itself never offers.

## Outcome

Losing a password or a phone does not lose the installation.

## Requirements

- R1 (CAP-1): A documented command, run on the operator's machine, names an administrator, makes a one-time administrator recovery code there, gives the installation only its hash, the account and the expiry, and prints the code. Success: As D-1 to D-3, D-15: `npm run recover:cloudflare -- --email ‹address›` puts `ADMIN_RECOVERY` through Wrangler and then prints a 24-symbol code that expires an hour later (criteria 1, 2, 12, 13); a failed put prints none.
- R2 (CAP-2): The installation accepts a correct, current code once, and refuses any other. Success: As D-4, D-7, D-8, D-11: a used code is refused while the secret remains; wrong, expired, replaced and unissued codes are refused with their own reason; requests from another origin or without the app's header are refused (criteria 3, 7, 8, 10).
- R3 (CAP-3): Using the code gives the named administrator a new password, turns their two-step verification off, ends their sessions and clears their sign-in wait. Success: As D-6, D-9: through `/recover` the administrator sets a password, then signs in with it alone and is offered two-step set-up; every old session is refused; an email wait is gone (criteria 4, 5).
- R4 (CAP-4): Guessing codes is limited by set-up's counts, which a new code resets. Success: As D-5: recovery attempts share set-up's per-address and installation counts in the installation object; a new code clears them; old Worker copies cannot (criteria 6, 9).
- R5 (CAP-5): No page or request in the app issues a code. Success: As D-12: route and source sweeps find no issuing route and no generator outside `scripts/` (criterion 11).
- R6 (CAP-6): Recovery is shown to work on Cloudflare within a minute of the command. Success: As D-14: spec 5's three deployed runs each use the code within 60 seconds of the command finishing (criterion 14).
- R7 (CAP-7): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines are written to `deferred-work.md` at the freeze.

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
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus spec 4's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Any use of a Cloudflare account: only spec 5 plans one, and only with the product owner's approval.
- Any dependency, or changing a pinned version (Wrangler included).
- Creating a session on use; changing set-up's own counting behaviour.
- Any text not in `wording.md`.

### Never
- Write a password, code, administrator recovery code, two-step recovery code, authenticator secret, deployment key, set-up code, cookie value, invitation or reset secret, or token into any file, log, commit or message: placeholders only.
- Add a page or request that issues a code; make the installation object read `ADMIN_RECOVERY`.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Unit tests: the command with a Wrangler stand-in (secret content, print order, failed put, code length and alphabet, expiry); the secret parser pinned to the command's output; the source sweep; the client's outcome mapping.
- Server tests: the store (record on use, used refused, counts shared and reset by a new code, old copies refused uncounted, account checks, every effect of a use); the routes (once, wrong, expired, origin, not issued, clock, busy, the route sweep, a use while signed in).
- Browser tests in Chromium and WebKit iPhone: a real recovery through `/recover` on each project's second sign-in server, then a sign-in with the new password alone and the two-step offer; mocked refusals; axe on both steps.
- Deployed: spec 5's run record, three uses within 60 seconds.

## Boundaries

- The activity-log entries for issuing and using a code (story 1.14).
- The self-hosted form of the command (story 2.23) and the command in the published instructions (story 9.1).
- Access tokens and refresh grants on recovery (story 1.19).
- Recovering a standard user or a deactivated account; restricting recovery to a sole administrator (D-7).
- A link to `/recover` from the sign-in page (D-9); deleting the secret after use (D-1).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

The new tables are installation records; a revision restore leaves them unchanged (standing rule 9, D-16). An installation restore is handed to Epic 8 (D-17, limit 11).

### Limits recorded

As listed at the end of `decisions.md`; accepted with the rulings, 2026-12-07.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.13: Recovery when the only administrator is locked out"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: `wrangler secret put` on Cloudflare makes the new secret visible to the Worker's entry within a minute, as the set-up code's did (story 1.2 spec 4's runs); spec 5 checks it.
- Assumption: The operator's clock is within 10 minutes of true time (D-3).
