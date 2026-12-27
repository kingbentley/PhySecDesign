---
tracker_id: "SCRUM-156"
type: epic
title: "Story 1.17: Optional email and forgotten passwords"
parent: "initiative-accounts"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/evidence.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.17: Optional email and forgotten passwords

## Description

As an administrator, I want Site Survey Design to send invitations and password resets by email when I connect an email service, so that I do not have to pass every link on by hand.

An administrator must pass on every invitation and reset link by hand, and a person who forgets a password can do nothing alone. FR-67 asks that an installation able to send email deliver a reset by email, and FR-70 that email stay optional. Email also opens two new risks: a request anyone can make that causes a message, and a server that calls an outside service with a key.

## Outcome

I do not have to pass every link on by hand.

## Requirements

- R1 (CAP-1): An administrator turns email on with a named service, a sender and a key, or turns it off. Success: The group saves on its own version; the key is stored encrypted and shown by its last 4 characters; changing the service without a key is refused; off deletes the key and the sender; each change is in the activity log without the key (criteria 1, 2, 22, 24).
- R2 (CAP-2): An administrator finds out whether the service works. Success: The test goes to the administrator's own email and reports accepted, refused with the service's cleaned words, or not confirmed; the first accepted one makes email working (criteria 3, 23).
- R3 (CAP-3): An administrator emails an invitation link instead of copying it. Success: The stand-in receives the live invitation's own link at its own email; every failure is reported with the link still on screen (criteria 4, 15, 20).
- R4 (CAP-4): A person who forgot their password gets a link by email without an administrator, and a stranger learns nothing. Success: Same status, body, headers and stored row for a known, an unknown and a deactivated email; median times within 100 ms; only the active account's email receives a message; the link starts with the stored public address under a forged host (criteria 5, 6, 7, 8, 14, 16).
- R5 (CAP-5): The emailed link sets a new password once, within the hour. Success: Used once it works, then is refused; refused after 1 hour; earlier links stop on acceptance and survive a failed send; sessions, wait and markers as story 1.11; two-step still on (criteria 9, 11, 11a, 11b, 12, 17, 18, 19).
- R6 (CAP-6): The owner learns that an administrator issued a reset link. Success: The notice arrives without the link; one that cannot be sent leaves an activity entry; none without email working (criterion 10).
- R7 (CAP-7): A stranger cannot use the installation to flood a person or get its service suspended. Success: The 4th message to an account, the 11th request from an address and the 101st message in an hour are not sent, with the usual reply or the administrator's message, and one entry each (criteria 19a, 19b, 20, 21).
- R8 (CAP-8): Everything works without email. Success: With email off, every existing test passes unchanged except those `brownfield.md` lists, no request leaves the server, and "Forgot password" points to an administrator (criteria 13, 14a).
- R9 (CAP-9): Deferred items that bind this story are met, and later stories find what they need. Success: Each row marked Taken in `deferred-intake.md` is met by its build; stories 1.18 and 1.19 have their dated lines (criterion 25).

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

### The server's rules first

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

### States and refusals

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

## Done when

- With a stand-in service on the local machine, in Chromium and WebKit iPhone: an administrator turns email on, tests it and emails an invitation; a person presses "Forgot password", opens the link the stand-in received, sets a password and signs in with two-step verification still asked; and someone who types an email with no account sees exactly the same page while the stand-in receives nothing. With email off, every earlier flow works as before.

## Boundaries

- SMTP (story 1.18) and any service but the two of D-1.
- "Email it" for an administrator's reset link: the story sends only a notice.
- A message after a completed reset, an email change or a deactivation (D-9 (c)).
- HTML messages, templates an administrator can edit, other languages, delivery or bounce tracking.
- A challenge (CAPTCHA) on "Forgot password".
- Changing one's own email.

### Access and restore

The email settings, waiting rows, counts and reset links are installation records; a revision restore leaves them unchanged (standing rule 9). No revision restore exists yet: story 4.2 tests it. A recovery of the whole installation (Epic 8) should drop waiting rows and counts; handed on.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.17: Optional email and forgotten passwords"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/evidence.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation in real use exists, so re-creating local and test installations loses nothing (story 1.16's assumption).
- Assumption: The two services' request shapes are as their documentation read on 2026-12-17; only a real account can confirm them (D-23).
- Assumption: The local test runtime lets the Worker reach a loopback address; build 2 checks this first and stops if not.
