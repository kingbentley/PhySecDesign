---
id: SPEC-story-1-18-experiment-r13-email-by-smtp-on-both-hosts
status: done (built in specs 1a to 8, spec 4b not needed, with a whole-story review fix round, merged into develop by pull request 35 on 2026-12-19 after one pull request round); frozen 2026-12-18 on the rulings of D-1 to D-25 (all option (a)); D-1 to D-4, D-6 to D-11, D-15, D-16, D-18, D-19, D-21 and D-23 to D-25 the product owner's, the rest Claude, accepted on Kevin's instruction, 2026-12-18; spec review and check review applied (review-spec.md). The real run of build 4 still needs the product owner's go-ahead on the day
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md
  - ../spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md
  - ../spec-story-1-17-optional-email-and-forgotten-passwords/wording.md
  - ../spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../experiments/README.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test and validate. Source documents are for traceability only.

# Story 1.18: Experiment R13, email by SMTP on both hosts

The acceptance contract is story 1.18 of epics draft 0.7 (`epics.md`, "### Story 1.18"), read with standing rules 1–17, the definition of done, AD-12, AD-16, AD-18, experiment R13, and choices CA-35, CA-40 and CA-42. Where this spec summarises a criterion, the story's wording governs, except where a ruled decision says otherwise. `acceptance-trace.md` numbers the criteria. Story 1.17's decisions hold except where a **Flag** in `decisions.md` changes one. Jira: SCRUM-163 (label `1-18-experiment-r13-email-by-smtp-on-both-hosts`).

**Status: frozen 2026-12-18.** Every decision, D-1 to D-25, is ruled as its option (a); `decisions.md` says whose each ruling is, which earlier rulings they amend, and what stays the product owner's: the go-ahead for the real run, its result, and two points that depend on it. The dated lines of `deferred-intake.md` are in `deferred-work.md`. Code references are to `site-studio/` at `9fff12e`.

## Why

An organisation that hosts its own software often has its own mail server and no account with an email service. AD-18 does not promise SMTP until experiment R13 passes on both hosts. R13 is half shown: a delivery from a server, and from Cloudflare only a connection up to signing in. This story finishes the experiment and, if it passes, offers SMTP. It also ends a protection story 1.17 had: until now the server calls only addresses fixed in its code.

## The gate

Build 4 is the real run of D-1. Builds 1 to 3 make the server able to send by SMTP, on the story's own branch. Nothing on any screen offers it before build 6, and nothing reaches `develop` before the run's result is ruled a pass on both hosts. If it is not, build 4b takes the code out again and the story ends as D-1 says, with the HTTP services only.

## The server's rules first

- **Who may do what.** Unchanged from story 1.17: saving and testing are administrator-only, bound to the page's account, on the group's version. No new route.
- **Where the server connects.** Only to the saved host and port, only for a message, only from the installation object. The runtime refuses private addresses on both hosts unless a self-hosted deployment allows one (D-3, D-16).
- **Order of a send.** Connect (10 seconds); for STARTTLS the greeting, `EHLO`, `STARTTLS`; encryption with the certificate checked against the saved host (10 seconds); the greeting if not yet had, `EHLO`; sign in; sender; recipient; the message; its answer. Each reply has 30 seconds, the whole 50 (D-4, D-10). Nothing about the installation, its people or the password is sent before encryption: the name given in `EHLO` is a fixed word.
- **The point of no return** is the moment just before the write that holds the message's closing line is started. Until then every failure is "nothing was sent". From then on only a whole reply counts: 250 is accepted, 400 to 599 is refused, and anything else, or nothing, is "not confirmed" and never repeated.
- **A refused sign-in** ends the "working" mark (D-25).
- **The goodbye afterwards is not waited for** and cannot change the result.
- **What a failure may say** is D-9's.

**Never logged, returned, stored in clear or put in an error:**

| Value | Rule |
|---|---|
| The SMTP password | Encrypted through `KeyGuard` with associated data that names the host, port and user name (D-8). No characters of it are stored or shown (D-7). Removed, with its base64 forms, from any reply shown (D-9). |
| The user name, host and port | Settings, for administrators only, and Activity's Detail. Never in our runtime log lines. The runtime itself may write the address in its own log. |
| A link, a recipient, a message's text | Story 1.17's rules, unchanged. |
| The server's reply | Only in the test message's reply, cleaned. |

## Capabilities

- **CAP-1**
  - **intent:** The product owner learns whether SMTP works from both hosts.
  - **success:** For each host a recorded result: a signed-in message arrived in a real mailbox, or did not and why (criteria 3, 12, 13).
- **CAP-2**
  - **intent:** An administrator sets the installation to send through a mail server of their own.
  - **success:** Host, port, encryption, user name, password and sender save as one versioned change, logged without the password; the password is kept only for the same server and user (criteria 1, 16, 17).
- **CAP-3**
  - **intent:** Every message story 1.17 sends also goes by SMTP.
  - **success:** The test message, a reset link, an invitation and an owner's notice arrive at the throwaway mail server with both forms of encryption, whole and readable, and the limits, counts and retries of story 1.17 hold (criteria 1, 18).
- **CAP-4**
  - **intent:** An administrator can tell from the test message what is wrong.
  - **success:** Each failure gives its own line; none guesses a reason or shows a secret (criteria 7, 8, 9, 11, 15).
- **CAP-5**
  - **intent:** The password never travels unencrypted or to another server.
  - **success:** With no encryption offered, a stripped STARTTLS, bytes slipped in before encryption, a wrong name or an untrusted authority, the throwaway server receives no sign-in (criteria 7, 15, 17).
- **CAP-6**
  - **intent:** A self-hosted organisation can use a mail server on its private network with its own certificate authority.
  - **success:** Refused as delivered; accepted with the documented block filled in; the page says which is needed, on that host only (criteria 4, 5, 6, 10, 14).
- **CAP-7**
  - **intent:** Deferred items that bind this story are met, and later stories find what they need.
  - **success:** Each row marked Taken in `deferred-intake.md` is met by its build, and self-hosted sending has a standing check (criterion 19).

## Constraints

- One server build for both hosts (standing rule 7). Outgoing TCP sockets are new: AD-16's list of allowed features does not name them, while AD-18 expects them (D-24). This story does not edit the architecture (`deferred-intake.md`, line 1).
- No new dependency. `openssl` is a tool of the tests only (D-17).
- `server/email/smtp.ts` is the only file that opens a socket, as `server/email/sender.ts` holds the only outside `fetch`. `tests/outgoing-requests.test.mjs` checks both.
- The socket is opened in the installation object, outside every storage step, and closed on every path. Five sends at once stay below the platform's six connections opening at once.
- One writer per table: `EmailStore` owns `email_smtp`; `SettingsStore` keeps `settings_secrets`.
- Rules the page and the server share are in `shared/email.ts` (standing rule 6).
- `callObject`'s `stopped` option already keeps a send from running twice; nothing changes there.
- Standing rules 16 and 17 for builds 6 and 7: tokens only, shared classes, `expectSharedClasses`, axe. Browser tests in `chromium` and `webkit-iphone`.
- No test sends a real message or names a mail host other than this machine.

### Always

- Build to the decisions as ruled; record a changed ruling in `.memlog.md` first.
- One `bmad-build` session per build spec, in the order of `stories.yaml`; D-22 says which may swap.
- Targeted local checks: `npm run typecheck`, `npm test`, `npm run test:server` (builds that change the server), `npm run build`, and the affected browser files. The whole browser suite runs in CI.

### Ask First

- Any real mail server, mailbox, account or Cloudflare call: the product owner, each time.
- Any dependency, binding other than `HOST_KIND`, change to the self-hosted default network, or text not in `wording.md`.
- An option to accept a certificate that fails its check, or to send unencrypted.

### Never

- Put a password, user name, key, code, link or real person's address in a file, log, test name, failure output, commit or message. Tests generate their values.
- Retry a send that may have been delivered.
- Show a reason for a failed secure connection that the code does not know.
- Edit planning documents, `sprint-status.yaml` or another story's spec folder from a build.

## Non-goals

- OAuth for mail servers, client certificates, servers without sign-in (D-6).
- Receiving mail, bounces, delivery tracking, HTML, attachments, signing messages (DKIM is the mail server's work).
- A second mail server to fall back to.
- The Docker image and its way of taking this setting (story 2.21).
- A standing check on Cloudflare.

## Access and restore

The SMTP details and the password's ciphertext are installation records. A revision restore leaves them unchanged (standing rule 9); they are part of the installation's backup, as 1.17's email settings are.

## Code Map (detail in `brownfield.md`)

| Area | Files | Builds |
|---|---|---|
| The message and the SMTP conversation | new `server/email/mime.ts`, `server/email/smtp.ts`; `messages.ts`, `sender.ts`; new `server-tests/smtp-stand-in.mjs`, `server-tests/test-certificates.mjs`; `server-tests/vitest.config.mjs`; `tests/outgoing-requests.test.mjs` | 1 |
| Settings | `shared/email.ts`, `shared/settings.ts`, `shared/activity.ts`, `shared/routes.ts`; `server/installation/emailStore.ts`, `settingsStore.ts`, `Installation.ts` (1035); `server/api/handlers.ts` (1426); `server/env.ts`; both host configurations | 2 |
| Sending | `server/email/sender.ts`, `server/installation/emailStore.ts`, `emailJob.ts` (298), `Installation.ts` (1070, `emailInvitation`), `shared/email.ts`, `shared/invitation.ts` | 3 |
| The real run | new `deploy/acceptance/smtp.mjs` and its record in `deploy/acceptance/runs/`; `deploy/probe/` | 4 |
| Only after a failed gate | the files of builds 1 to 3 and 5 | 4b |
| Self-hosted | `deploy/selfhost/config.capnp`, new `server-tests/selfhost-email.mjs`, `package.json`, `.github/workflows/test.yml`, `README.md` | 5 |
| Settings page | `src/admin/SettingsPage.jsx` (859), `settingsClient.js`, `settings.css`, `browser-tests/` | 6 |
| Invite panel, secret fields | `src/admin/invitationClient.js`, `SettingsPage.jsx`, `shared/settings.ts`, `shared/email.ts` | 7 |

## Success signal

Two messages from each host lie in a real mailbox. On a self-hosted installation, an administrator enters a private mail server, reads that it could not be reached and that a deployment setting is needed, has the setting made, presses "Send a test message" again, and "Forgot password" then works through their own server.

## Assumptions

- No installation in real use exists (story 1.16's assumption), so limit 10 harms nobody.
- Cloudflare allows encryption to be started at once on a connection opened in `starttls` mode (D-5). Build 4 finds out.
- The browser tests' local server trusts an extra authority the way the server tests' does (D-17). Build 6 checks this first.
