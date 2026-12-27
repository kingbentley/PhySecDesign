---
id: SPEC-story-1-17-optional-email-and-forgotten-passwords
status: done (built in specs 1 to 10, with a whole-story review fix round and fix specs 11 and 12, merged into develop by pull request 34 on 2026-12-18 after two pull request rounds); frozen 2026-12-17 on the rulings of D-1 to D-26 (all option (a), D-9 with one change): D-1, D-4, D-7, D-11, D-14, D-16 (with D-22), D-24, D-25 and D-26 Kevin's (2026-12-17), the rest Claude, accepted on Kevin's instruction, 2026-12-17; spec review and check review applied (review-spec.md); D-27 and D-28 added by the builds' reviews and D-29 to D-34 by the whole-story review; builds 1 to 10, the whole-story review (review-whole-story.md) and its fix round are done (2026-12-18)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - review-whole-story.md
  - evidence.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/decisions.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/wording.md
  - ../spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md
  - ../spec-story-1-15-settings-installation-sign-in-and-maps/wording.md
  - ../spec-story-1-14-activity-log/decisions.md
  - ../spec-story-1-16-require-two-step-verification-for-everyone/decisions.md
  - ../spec-story-1-5-two-step-verification/decisions.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test and validate. Source documents are for traceability only.

# Story 1.17: Optional email and forgotten passwords

The acceptance contract is story 1.17 of epics draft 0.7 (`epics.md`, "### Story 1.17"), read with standing rules 1–17, the definition of done, FR-67, FR-70, AD-18, AD-12's refinements, UX S-26, S-30 and S-33, and choices CA-38, CA-39, CA-44, CA-53, CA-54, CA-57 and CA-58. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers 30 criteria and gives each one owning build. Earlier stories' decisions hold except where a **Flag** in `decisions.md` asks to change one. Jira: SCRUM-156 (label `1-17-optional-email-and-forgotten-passwords`).

**Status: frozen 2026-12-17.** Every decision, D-1 to D-26, is ruled as its option (a), D-9 with one change; `decisions.md` says whose each ruling is. D-4 amends story 1.5's D-22 for the email job alone. D-27 was added by the review of build 1 and D-28 by the review of build 3, the same day. The spec review (three readers) and a check review of the corrected parts are applied as `review-spec.md` records. The dated lines of `deferred-intake.md` are in `deferred-work.md`. Builds 1 to 10 are done. The whole-story review of 2026-12-18 is done (`review-whole-story.md`), and so is its fix round, which added D-29 to D-34 on the product owner's rulings of that date. Code references are to `site-studio/` at `2c4c7e0`.

## Why

An administrator must pass on every invitation and reset link by hand, and a person who forgets a password can do nothing alone. FR-67 asks that an installation able to send email deliver a reset by email, and FR-70 that email stay optional. Email also opens two new risks: a request anyone can make that causes a message, and a server that calls an outside service with a key.

## The server's rules first

Every screen reflects these; none is decided on a page.

- **Who may do what.** `settingsEmail`, `settingsEmailTest` and `invitationEmail` are administrator-only, bind the page's account and count as use. `passwordForgot` is public, refused without the app's own origin and header (standing rule 13), and reads no session cookie.
- **Where the server may send requests.** Only the fixed `https:` address of the stored service: no address is ever entered, no redirect followed, 10 seconds, 8 KB of reply (D-1, D-2). In tests only, a loopback stand-in set by the deployment (D-18).
- **Email is on** when a service, a sender and a key are saved. **Email is working** when, besides, the service accepted a test message since the group last changed (D-11). The test needs "on"; everything else needs "working".
- **Forgot password.** The request never reads the accounts (D-5). It answers the same body, after the same work, for every email, and before any message is made.
- **The job.** An `email` kind in the installation object's one alarm (D-4). Waiting rows hold no secret. The job re-checks everything at the send: email working, the row under 15 minutes old, the account present and active, the two limits.
- **A reset link's life.** 32 random bytes made in memory at the send, only the SHA-256 stored, 1 hour, single use. Links made before it are cancelled when the service accepts the message, unless it was itself cancelled meanwhile (D-7). The events D-26 lists (an administrator's issue, an email change, a deactivation, a promotion, the person's own password change, the use of a link, story 1.13's recovery) cancel all an account's links and also drop its waiting requests; cancelling one link by its identifier, and an acceptance, drop none by that rule.
- **A use** is story 1.11's one step: password, every session, the email's wait, the marker floor, the account's other links; two-step stays on; nobody is signed in (D-9).
- **Limits** are counted in the object's storage over a rolling hour; a message is counted once, before its first try, and never uncounted (D-6).
- **Order of checks** in an administrator's send: the gate, the group's version (test only), email on or working (`email_off`), the invitation (invitation only), the deployment key, the limit (`email_limit`), then the send. Nothing is counted for a refusal before the limit.

**Never logged, returned, stored in clear or put in an address the server sees:**

| Value | Rule |
|---|---|
| The service's key | Encrypted through `KeyGuard` with associated data that names the service, `settings:email_service_key:resend` or `settings:email_service_key:postmark` (amended 2026-12-17, D-27). Only its last 4 characters are stored and shown. Removed from any service text shown (D-3). |
| A reset or invitation link, its secret | Only in the message, the administrator's own reply, or a request body. After `#` in the address, so no server receives it. |
| A typed email | In a waiting row for seconds, dropped by the first run after 15 minutes. Never in a log, an activity entry or a reply. |
| The service's words | Only in the test message's reply, cleaned. |
| A message's text or recipient | Never in a runtime log line. |

## Capabilities

- **CAP-1**
  - **intent:** An administrator turns email on with a named service, a sender and a key, or turns it off.
  - **success:** The group saves on its own version; the key is stored encrypted and shown by its last 4 characters; changing the service without a key is refused; off deletes the key and the sender; each change is in the activity log without the key (criteria 1, 2, 22, 24).
- **CAP-2**
  - **intent:** An administrator finds out whether the service works.
  - **success:** The test goes to the administrator's own email and reports accepted, refused with the service's cleaned words, or not confirmed; the first accepted one makes email working (criteria 3, 23).
- **CAP-3**
  - **intent:** An administrator emails an invitation link instead of copying it.
  - **success:** The stand-in receives the live invitation's own link at its own email; every failure is reported with the link still on screen (criteria 4, 15, 20).
- **CAP-4**
  - **intent:** A person who forgot their password gets a link by email without an administrator, and a stranger learns nothing.
  - **success:** Same status, body, headers and stored row for a known, an unknown and a deactivated email; median times within 100 ms; only the active account's email receives a message; the link starts with the stored public address under a forged host (criteria 5, 6, 7, 8, 14, 16).
- **CAP-5**
  - **intent:** The emailed link sets a new password once, within the hour.
  - **success:** Used once it works, then is refused; refused after 1 hour; earlier links stop on acceptance and survive a failed send; sessions, wait and markers as story 1.11; two-step still on (criteria 9, 11, 11a, 11b, 12, 17, 18, 19).
- **CAP-6**
  - **intent:** The owner learns that an administrator issued a reset link.
  - **success:** The notice arrives without the link; one that cannot be sent leaves an activity entry; none without email working (criterion 10).
- **CAP-7**
  - **intent:** A stranger cannot use the installation to flood a person or get its service suspended.
  - **success:** The 4th message to an account, the 11th request from an address and the 101st message in an hour are not sent, with the usual reply or the administrator's message, and one entry each (criteria 19a, 19b, 20, 21).
- **CAP-8**
  - **intent:** Everything works without email.
  - **success:** With email off, every existing test passes unchanged except those `brownfield.md` lists, no request leaves the server, and "Forgot password" points to an administrator (criteria 13, 14a).
- **CAP-9**
  - **intent:** Deferred items that bind this story are met, and later stories find what they need.
  - **success:** Each row marked Taken in `deferred-intake.md` is met by its build; stories 1.18 and 1.19 have their dated lines (criterion 25).

## Constraints

- One server build for both hosts (standing rule 7). No new platform feature, binding or dependency; alarms and `fetch` are already allowed. The optional variable of D-18 is named by no host configuration.
- Where the hosts could differ: the alarm (both have it; the runtime's own retries are avoided because the handler never throws); how long an old `env` lives after a deployment (D-4); what `fetch` can reach (both public only); the client address (self-hosted it may be unknown or chosen by the visitor, limit 6).
- `password_resets` changes shape, so every local and test installation is re-created after build 3 (standing rule 8, D-19).
- One writer per table: `server/installation/emailStore.ts` owns the five new tables; `SettingsStore` keeps `settings_secrets`; `ResetLinkStore` keeps `password_resets`. The adapters and the one `fetch` are in `server/email/`; no other file under `server/` calls `fetch` on an outside address, and a sweep checks it.
- Each decision and its writes are one `transactionSync` after the last await; a send is never inside one.
- An operation that sends is never run twice by `server/objects/call.ts` (build 2's option).
- Rules the page and the server share are in `shared/email.ts` (standing rule 6).
- Standing rules 16 and 17: tokens only; shared `ui-` classes and parts; each changed screen's browser tests call `expectSharedClasses`.
- Browser tests run in `chromium` and `webkit-iphone`. Only `browser-tests/email.spec.mjs` turns email on (build 7 creates it). Never hold a script or stylesheet the page asks for before its `load` event (story 1.21, `evidence.md`).
- Tests use a stand-in service on the local machine. No test sends a real message.

### Always

- Build to the decisions as ruled; record a changed ruling in `.memlog.md` first.
- One `bmad-build` session per build spec, in the order of `stories.yaml`, 1 to 10. Server before screens; a security rule ships with its tests.
- Targeted local checks: `npm run typecheck`, `npm test`, `npm run test:server` (builds that change the server), `npm run build`, and the affected browser files. The whole browser suite runs in CI.

### Ask First

- Another service, an entered address, or a changed fixed address.
- Any dependency, binding, host configuration change, or text not in `wording.md`.
- Anything else in the object reading the deployment key from `env`.
- Any real email service, mailbox or Cloudflare account (D-23).

### Never

- Put a key, link, secret, password, code or typed email in a file, log, test name, failure output or message. Tests generate their values; documents use placeholders.
- Make the "Forgot password" reply, its time or its writes depend on whether an account exists.
- Retry a send that may have been delivered.
- Edit planning documents, `sprint-status.yaml` or another story's spec folder from a build.

## Non-goals

- SMTP (story 1.18) and any service but the two of D-1.
- "Email it" for an administrator's reset link: the story sends only a notice.
- A message after a completed reset, an email change or a deactivation (D-9 (c)).
- HTML messages, templates an administrator can edit, other languages, delivery or bounce tracking.
- A challenge (CAPTCHA) on "Forgot password".
- Changing one's own email.

## Access and restore

The email settings, waiting rows, counts and reset links are installation records; a revision restore leaves them unchanged (standing rule 9). No revision restore exists yet: story 4.2 tests it. A recovery of the whole installation (Epic 8) should drop waiting rows and counts; handed on.

## States and refusals

| Situation | Answer | Source of the wording |
|---|---|---|
| "Forgot password", the deployment key or the saved service key unusable (D-12, D-31) | the sign-in page still offers the form; the request is refused `password_reset_email_off`, whose line the page shows | UX S-26 |
| "Forgot password", email not working | the sign-in page says "Ask an administrator for a reset link."; a request sent anyway is refused `password_reset_email_off` | UX S-26; the story |
| "Forgot password", any email, over a limit or not | `{}` and one line | `wording.md`, new |
| Emailed link used, expired, unknown | `reset_link_unusable` | story 1.11 |
| Emailed link cancelled, or account deactivated | `reset_link_cancelled` | story 1.11 |
| A test message with email off, or an invitation with email off or not working | `email_off` | new |
| Over 100 messages | `email_limit` | new |
| Deployment key missing or different | `deployment_key_missing`, `deployment_key_mismatch`; the page's own line | story 1.5; new line |
| Stale save of the group | `settings_changed`, "Not saved: …" with Reload | story 1.15 |
| Turning on over plain `http:` | `email_needs_https` | new |

## Code Map (at `2c4c7e0`; detail in `brownfield.md`)

| Area | Files | Builds |
|---|---|---|
| Email rules, settings, storage | new `shared/email.ts`, `server/installation/emailStore.ts`; `shared/settings.ts`, `server/installation/settingsStore.ts` (165, 307–351), `shared/routes.ts` (285–303, 1081–1140), `shared/refusal.ts`, `shared/activity.ts` | 1 |
| Sending | new `server/email/sender.ts`, `server/email/resend.ts`, `server/email/postmark.ts`, `server/email/messages.ts`; `server/env.ts` (`EMAIL_STAND_IN`); `server/objects/call.ts`; `server-tests/vitest.config.mjs` | 2 |
| Reset links | `server/installation/resetLinkStore.ts` (188, 247, 265, 287, 304, 336, 349), `server/installation/setupStore.ts` (112), `shared/resetLink.ts`, `shared/accounts.ts` (105), `src/admin/resetLinkClient.js`, `src/admin/ResetPasswordPage.jsx` (lead) | 3 |
| The job | new `server/installation/emailJob.ts`; `server/installation/Installation.ts` (constructor); `server/objects/alarmSchedule.ts`, `server/objects/ObjectBase.ts` (131–158), both unchanged | 4 |
| The request | `Installation.ts`, `server/api/handlers.ts` (492), `shared/routes.ts` (289, 504), `server/installation/signInStore.ts` (1794), `server/installation/resetLinkStore.ts` (247) and the callers build 5 names | 5 |
| Invitation and notice | `server/installation/invitationStore.ts` (260), `server/installation/accountAdminStore.ts` (455), `handlers.ts` (654) | 6 |
| Settings page | `src/admin/SettingsPage.jsx` (60–160, 645), `src/admin/settingsClient.js`, `src/admin/settings.css`, `browser-tests/serve.mjs`, `playwright.config.mjs` | 7 |
| Sign-in and reset pages | `src/admin/SignInPage.jsx`, `src/main.jsx` (237–275, 489, 1299), `src/admin/setupState.js`, `src/admin/signInClient.js`, `src/admin/signin.css` | 8 |
| Invite panel, Users | `src/admin/InvitePanel.jsx` (251), `src/admin/invitationClient.js`, `src/admin/usersClient.js` (636–642) | 9 |

## Success signal

With a stand-in service on the local machine, in Chromium and WebKit iPhone: an administrator turns email on, tests it and emails an invitation; a person presses "Forgot password", opens the link the stand-in received, sets a password and signs in with two-step verification still asked; and someone who types an email with no account sees exactly the same page while the stand-in receives nothing. With email off, every earlier flow works as before.

## Assumptions

- No installation in real use exists, so re-creating local and test installations loses nothing (story 1.16's assumption).
- The two services' request shapes are as their documentation read on 2026-12-17; only a real account can confirm them (D-23).
- The local test runtime lets the Worker reach a loopback address; build 2 checks this first and stops if not.
