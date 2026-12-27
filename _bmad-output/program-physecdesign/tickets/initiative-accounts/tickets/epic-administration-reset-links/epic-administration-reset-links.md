---
tracker_id: "SCRUM-100"
type: epic
title: "Story 1.11: Administration: reset links and two-step control"
parent: "initiative-accounts"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/wording.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.11: Administration: reset links and two-step control

## Description

As an administrator, I want to issue a password reset, and reset or require two-step verification for one person, so that I can get a colleague back in and keep their account protected.

FR-70 lists, for Users, "require or reset two-step verification; issue a password reset"; FR-67 gives an installation without email an administrator's single-use reset link. Without them a person who forgets a password or loses an authenticator can be got back in only by a new account, and an administrator cannot make one person's account need a second step. CA-54, CA-25, CA-26 and CA-28 rule how resets combine with live links, sessions, two-step and deactivation. Story 1.10 left Users without cancelling and without these controls.

## Outcome

I can get a colleague back in and keep their account protected.

## Requirements

- R1 (CAP-1): An administrator issues a password reset link for one person from their detail, and copies it. Success: As D-1, D-2, D-24: the detail's Password section issues a link shown once with Copy and its 24-hour expiry (criteria 1, 20); only the secret's SHA-256 is stored (criterion 2); the current password still signs in (criterion 3); a second link makes the first answer the cancelled refusal (criterion 4); refused on the administrator's own account (D-28).
- R2 (CAP-2): The person holding the link sets a new password, which ends everything the old one opened. Success: As D-4, D-5, D-7, D-23: the reset page at `/reset` reads the link, clears it from the address bar, sends no referrer (criterion 2) and sets the password; afterwards every session of the account answers `not_signed_in`, its email's wait is gone, old markers stop counting, two-step stays on (criteria 5, 7); the link works once (criterion 14); the use without the app's header or from another origin is `origin_refused` (criterion 15).
- R3 (CAP-3): The account is told, once, who reset its password and when. Success: As D-6: the first sign-in completed after the use shows "Your password was reset by ‹administrator› on ‹date›." and the next one does not (criterion 6).
- R4 (CAP-4): An administrator resets one person's two-step verification. Success: As D-13, D-14: after the reset the person signs in with the password alone and is offered set-up (criterion 8); every old recovery code is refused (criterion 9); a second step under way fails.
- R5 (CAP-5): An administrator requires two-step verification for one person, and removes the requirement. Success: As D-15 to D-19: the detail's control sets and clears it, never where set-up is impossible nor on oneself while off (criterion 10); required and not set up, the next sign-in leads only to set-up and a signed-in session is refused everything else from its next request (criterion 11); Users shows "Required but not set up" (criterion 12); the person's Turn off is refused with the reason (criterion 19).
- R6 (CAP-6): Users lists every unused invitation and reset link with its expiry, and each can be cancelled. Success: As D-10 to D-12: the Unused links list shows both kinds; Cancel makes the link answer the cancelled refusal and removes it from the list (criterion 13); a cancelled link's page says it is no longer valid (criterion 16).
- R7 (CAP-7): Deactivation and an email change leave no usable reset link. Success: As D-21, D-22, D-9: deactivating cancels the account's unused reset links, and reactivation revives none (criterion 17); a reset link of a deactivated account is refused, and an invitation from a sender since deactivated answers `invitation_cancelled` (criterion 18); an email change and the person's own password change cancel them too (deferred row R2); deactivating or demoting an administrator cancels the reset links they issued.
- R8 (CAP-8): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines are written to `deferred-work.md` with the rulings, and each build spec's record adds its own.

## Constraints

- One server build, two Durable Object classes; no new dependency. New installation records under data format 1 (standing rule 8): table `password_resets`; columns on `users` (`two_step_required`, the reset notice, the set-up offer) and a link id on `invitations`. `CREATE TABLE IF NOT EXISTS` adds no column, so every installation (local, CI, any deployed test one) is re-created after specs 1, 2 and 3; no conversion is written.
- Standing rule 14 for the reset link exactly as for invitations: 32 random bytes as base64url, only `sha256Hex` stored, the Worker hashes it, the page's responses `Referrer-Policy: no-referrer`, the secret removed from the address bar before anything renders, never in a log, record, reply after issue, or export.
- Standing rule 13: the reset read and use are public, `appOriginOnly`; each is tested refused without the app's header and from another origin.
- Every access decision stays in the gate (`server/installation/gate.ts`); the set-up-only refusal (D-16) is decided there and nowhere else. Every new route is declared in `shared/` with input, reply, class and summary, administratorOnly ones with `bindsAccount` and `countsAsUse`, and added to `route-classes.test.ts` and `signin-declarations.test.ts`.
- Each gated change decides, checks and writes in one `transactionSync` after the gate's only await (`gatedWithoutProject`; a `prepare` stays cheap and writes nothing); the public reset use does its awaits (key state, email key) before its one step and reads the clock inside it; rules are SQL, no role literal compared in TypeScript (`tests/access-checks.test.mjs`).
- `callObject`: reads retried once; every change and the reset use never retried after a bare reset.
- Passwords set by a reset link are checked by `passwordRules` and hashed through the one hash queue, answering `signin_busy` when it is full (deferred row R7).
- Emails are compared as `normaliseEmail` does; the wait's key is `SignInStore.emailKey`.
- No token exists yet: the new administrator routes' refusal of an administrator's token, and what a set-up-only account's tokens may do, are handed to story 1.19 by a dated line (D-26).
- Refusal codes reused as `wording.md` lists; new codes as `wording.md`'s table. No refusal repeats an entered value (AD-22).
- Page: the clients' outcome mapping of story 1.9's D-10 and story 1.10's D-17, D-18 hold for every new control ("Not saved: ‹reason›", entry kept, nothing re-sent); focus moves after a reply are layout effects; new screens meet the visual foundation (standing rule 5), use the status language (standing rule 3) and pass axe with no serious or critical violation (standing rule 15). Browser tests in Chromium and WebKit iPhone; real accounts only on `signInServers(project)[1]`; WebKit does not focus a clicked button. No spec changes `playwright.config.mjs` or `serve.mjs`. Browser runs one at a time on the machine; a new browser file that makes refused sign-ins gets a number in `test-addresses.mjs` `FILES`.
- Earlier stories' tests change only where `brownfield.md` lists them, or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` as ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 7). Files shared between specs (each spec edits only its part, as its file list says): `shared/routes.ts`, `shared/refusal.ts`, `server/api/handlers.ts`, `server/installation/Installation.ts`, `server-tests/route-classes.test.ts`, `server-tests/signin-declarations.test.ts` (1, 2, 3); `shared/resetLink.ts`, `resetLinkStore.ts` (1, 2); `shared/accounts.ts`, `accountAdminStore.ts` (1, 3); `setupStore.ts`, `signInStore.ts` (2, 3); `accountStore.ts` (2 only); `src/admin/signInClient.js` (2, 4, 7); `src/admin/SignInPage.jsx`, `src/main.jsx` (4, 7); `src/admin/invitationClient.js`, `InvitationPage.jsx` (1, 6, 7); `src/admin/usersClient.js`, `tests/users-client.test.mjs` (5, 6, 7); `administration.css` (5, 6); `src/admin/postJson.js`, `src/projects/projectsClient.js`, `src/account/accountClient.js` (7 only, one call each); `browser-tests/user-detail.spec.mjs` (1, 5); `browser-tests/test-addresses.mjs` (4–7). `brownfield.md`'s table is the full list.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus each page spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.
- Any text not in `wording.md`.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation or reset secret, or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Server tests: issuing (hash only, 43-character secret, 24-hour expiry, earlier link cancelled, password unchanged, refusals); the read and the use (once, expired, cancelled, deactivated account, origin and header, busy queue, sessions and tickets ended, wait cleared, marker floor, two-step kept, notice stored and answered once); cancelling both kinds; deactivation and email change cancelling; two-step reset (codes, set-ups, pending second steps gone, offer flagged); the requirement (version, gate refusal on every route but the allowed list, turn-off refused); the Users read's new fields; every new route refused for a standard user, signed out, another page's account, without the header and from another origin.
- Unit tests: the clients' mappings; the reset address module; the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: issuing and copying a link; using it on the reset page and the sign-in notice; each refused link page; two-step reset then a sign-in with the offer; requiring, the set-up-only dialog over an open page, removing; "Required but not set up" in Users; the Unused links list and Cancel; axe on each new screen.

## Boundaries

- Requiring two-step verification for everyone, and set-up forced on accepting an invitation (story 1.16).
- "Forgot password", emailed reset links and the email to the owner when an administrator issues one (story 1.17).
- The activity-log entries for reset links, cancellations and two-step changes (story 1.14, D-26).
- Tokens (story 1.19, D-26).
- Showing a link again after it was issued (D-12): issuing a new one replaces it.
- An administrator setting a person's password directly; a reset link for an Invited row (cancel the invitation and invite again).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

Story 1.11 adds installation records only: `password_resets`, `invitations`' link id, and on `users` the two-step requirement, the reset notice and the set-up offer. A revision restore leaves all of them unchanged (standing rule 9, D-25). No revision restore exists yet; the story that builds one tests it.

### Limits recorded

As listed at the end of `decisions.md`; accepted only with the rulings.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.11: Administration: reset links and two-step control"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/wording.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation used for real work exists before story 1.14, so resets and two-step changes with no log entry in between are acceptable (D-26).
- Assumption: An installation holds far fewer than 2,000 unused reset links (the Users read's cap, D-11).
- Assumption: A person can complete two-step set-up in a dialog over an open page (D-17); the set-up component of story 1.5 needs no change of steps.
