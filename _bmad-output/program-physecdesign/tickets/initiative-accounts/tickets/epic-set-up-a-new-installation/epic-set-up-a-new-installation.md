---
tracker_id: "SCRUM-6"
type: epic
title: "Story 1.2: Set up a new installation"
parent: "initiative-accounts"
covers: ["R1", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/sprint-change-proposal-2026-11-20-browser-tests/sprint-change-proposal-2026-11-20-browser-tests.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/brownfield.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md", "_bmad-output/program-physecdesign/archive-v6/epic-1-context.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-run-the-app-on-cloudflare/tickets/story-run-the-app-on-cloudflare-with-a-portable-server-core-plan.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.2: Set up a new installation

## Description

As an organisation's administrator, I want a one-time set-up step that only the person who installed Site Survey Design can complete, so that I become its first administrator and nobody else can.

A mandate and a foundation. FR-66 requires that only the person who installed Site Survey Design can create its first administrator, and that the set-up step is gone once one exists. Story 1.1 left a deployed Worker with no accounts. Every later Epic 1 story (sign-in, invitations, roles) needs this first administrator, an installation name and a recorded public address. Story 1.2 is also the first story with a screen, so under K24 it sets up the Playwright browser tests that every later screen story relies on.

## Outcome

I become its first administrator and nobody else can.

## Requirements

- R1 (CAP-1): The Cloudflare deploy command issues a set-up code only while set-up is open, so the installer alone holds it. Success: Deploying to an installation with no users prints a random code of at least 20 characters once, supplied as a Worker secret. Deploying again with no users prints a new code: the earlier one is refused and the wrong-code counts are reset, and the command says to wait about a minute before using it. While Worker copies with the earlier code still run, a request they handle is refused with `setup_code_replaced` and counts nothing (D-7). Deploying to an installation that has an administrator prints no code and does not reopen set-up. The command decides from CAP-2's route (CA-01, CA-02, CA-45, CA-52).
- R2 (CAP-2): Anyone can learn whether set-up is open, and nothing else. Success: A public read-only route answers only "open" or "closed". A schema test shows the reply has no other field.
- R3 (CAP-3): An installation with no users presents the set-up page (S-25), and only then. Success: Opening a no-user installation shows the page asking for the set-up code, the installation's name and the first administrator's name, email and password, with a statement that the page disappears once an administrator exists. Once any user exists, the set-up address shows "set-up is already complete", its request is refused and the code no longer works; the rest of the app shows the prototype as today (D-5).
- R4 (CAP-4): Completing set-up makes the installer the one first administrator and names the installation. Success: Exactly one administrator exists afterwards. The installation's name and its public address are recorded, the address taken from where the set-up page was opened (CA-57). The page confirms the name and the administrator's email. Of two set-up requests sent at the same moment, one creates the administrator and the other is refused.
- R5 (CAP-5): Set-up input meets the account and naming rules. Success: A password of 11 or 129 characters, or one equal to the email, is refused, with no other composition rule (CA-03). An installation name of 0 or 81 characters is refused (CA-04). An administrator name of 0 or 81 characters, an email failing a light format check or over 254 characters, and a password equal to the email in any letter case are refused; the email is stored lower-cased (D-4). Passwords are measured and hashed after NFKC, names measured and stored after NFC, the same on the page and the server (D-9). A missing code is refused; the code is compared after removing spaces and dashes and upper-casing, on both sides.
- R6 (CAP-6): The password is never stored in recoverable form. Success: Storage holds only a salted scrypt hash (N = 131,072, r = 8, p = 1, 32-byte result) with its parameters beside it. A test reads the stored row and finds no password (K19, AD-12, NFR-5).
- R7 (CAP-7): The set-up code cannot be guessed, and an attacker cannot lock the installer out for good. Success: - A wrong code is refused.
  - After 5 wrong codes from one address, that address waits 1 minute, doubling after each further failure up to 15 minutes. After 100 wrong codes within an hour from all addresses together, every attempt is refused until the hour has passed (CA-05). A per-address count clears 15 minutes after its wait has ended; attempts during a wait are refused and not counted; the cap is a rolling 60 minutes (D-3).
  - Counts are kept in the installation object's storage and raised before the code is checked. They hold across Worker copies, across a restart and under simultaneous requests (CA-43).
  - The page states the wait and that deploying again issues a fresh code (CA-45).
  - Only a never-seen code fingerprint resets the counts and tickets; a replaced one is refused with `setup_code_replaced` and changes nothing (D-7).
- R8 (CAP-8): Another site cannot drive set-up from a visitor's browser. Success: A set-up request from another origin, or without the app's header, is refused (standing rule 13).
- R9 (CAP-9): The deployed installation is reached only over HTTPS. Success: On a deployed Cloudflare test installation, a plain HTTP page request is redirected to HTTPS and a plain HTTP request under `/api/`, `/mcp` or `/.well-known/` is refused with `https_required` (FR-66 check, D-8). Responses to HTTPS requests carry `Strict-Transport-Security: max-age=31536000`. The Worker acts only when Cloudflare's request metadata marks the request, so a self-hosted Worker behind its web server never redirects, refuses or sends HSTS (D-1, D-8).
- R10 (CAP-10): Installations deployed from one build are independent. Success: Two test installations are deployed from the same build. Completing set-up on one leaves the other still offering set-up with its own code.
- R11 (CAP-11): Accounts and the installation's name are outside project revisions. Success: A revision restore leaves accounts and the installation's name unchanged. Both live only in the installation object, which no restore path writes (standing rule 9).
- R12 (CAP-12): Screens get repeatable browser tests from this story on (K24). Success: - `site-studio/browser-tests/` holds Playwright and `@axe-core/playwright`, both pinned. They run against the built app served locally by Cloudflare's runtime, in desktop Chromium and in WebKit with an iPhone viewport, each run from empty local storage.
  - One test completes set-up and finds the installation's name and the administrator's email confirmed. Another shows a wrong code refused with the wait stated.
  - axe finds no serious or critical violation on the set-up page.
  - CI installs the browsers and runs the tests on every push and pull request, keeping a trace when a test fails.
  - A deliberately broken set-up page makes the tests fail.

## Constraints

- One server build for both hosts. Host-specific code goes only in `server/files/` and `server/update/`, and there are no D1, Workflows, Queues, scheduled-trigger or KV bindings (AD-16, standing rule 7).
- Every new route is under `/api/v1/` and declared in `shared/routes.ts` with input and reply schemas. A refusal carries a reason code, may name a field, and never repeats an entered value (AD-22, story 1.1).
- Rate and failure counts live in the installation object's SQLite storage and are raised before the check. A count in a Worker's own memory is only an extra guard (CA-43).
- The set-up code, the password and its hash never appear in logs, records, replies or refusals (NFR-5, AD-17). The code is compared in constant time.
- The set-up code used by local runs and CI is a local secret and is never committed.
- The existing app stays JavaScript, with the set-up screen in `src/admin/`. `shared/` and `server/` stay TypeScript. Dependency versions are exact, and existing tests are unchanged (K6, story 1.1).
- The new screen meets UX section 10: 4.5:1 text contrast, a visible 2 px focus ring, labelled 16 px fields, and usability at 200% zoom. It follows the white and teal direction and the `BrandMark` logo (standing rule 5, `site-studio/AGENTS.md`).
- Browser tests cover the flows and on-screen refusals. Rules and edge cases stay in server tests that run in Cloudflare's runtime (standing rule 15).
- Criteria that name a deployed Cloudflare test installation are checked there (definition of done).
- `callObject` retries a write only on the version-stop reason, once a deployed installation shows that reason reaches the caller; if it cannot be told apart, write operations are never retried. A read (an idempotent call) may be retried once after any reset (D-2 as amended).
- The set-up page ships with its own browser tests in Chromium, WebKit with an iPhone viewport and axe; no page check is manual-only (D-6, standing rule 15).

## Done when

- On a fresh Cloudflare test installation, the installer runs the deploy command and gets a code. Opening the `https://` address shows S-25, and completing it confirms the installation's name and the administrator's email. A second deploy prints no code, and the set-up page is then refused.
- In CI, the Playwright suite shows the same flow and the wrong-code wait passing in Chromium and WebKit, with axe clean.

## Boundaries

- The sign-in page, sessions and showing the installation's name at sign-in (story 1.3).
- Invitations (story 1.4).
- The deployment key and its fingerprint (story 1.5), although choice CA-52 also covers them.
- The self-hosted set-up code printed in the server output (story 2.21), and self-hosted proxy address rules (story 2.22).
- Installation instructions (story 9.1).
- Changing the public address in Settings (story 1.15).
- Route classes (story 1.8) and activity-log entries (story 1.14).
- Two installations sharing no sign-in, project or file (stories 1.3, 1.7 and 2.25).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R1, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.2: Set up a new installation"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/brownfield.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md
- source — _bmad-output/program-physecdesign/archive-v6/epic-1-context.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-run-the-app-on-cloudflare/tickets/story-run-the-app-on-cloudflare-with-a-portable-server-core-plan.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md
- source — _bmad-output/program-physecdesign/sprint-change-proposal-2026-11-20-browser-tests/sprint-change-proposal-2026-11-20-browser-tests.md

## Notes

- Assumption: R11 showed that running Durable Objects keep old code for minutes after a deployment. So the code is checked in the Worker entry against the current secret, and the installation object receives only a fingerprint of the code; counts reset when a never-seen fingerprint arrives, and a replaced one is refused (D-7). Confirm this on a deployed installation.
- Assumption: The password is hashed only after the count is raised and the code verified. Wrong codes therefore cost no scrypt work, and at most one 128 MiB hash runs per accepted attempt.
- Assumption: The no-users check and the administrator insert run in one synchronous installation-object step after hashing, because input gates do not cover non-storage awaits.
- Assumption: The public address is the origin of the accepted set-up request. Standing rule 13 already requires that origin to equal the request URL's origin.
- Assumption: A missing code is refused by schema (`invalid_input`, field `code`) and does not raise the wrong-code count.
- Assumption: On Cloudflare the network address is `CF-Connecting-IP`. Without it, as on the local runtime, requests share one bucket.
- Assumption: Self-hosted, with no set-up code secret configured, set-up is refused until story 2.21.
- Assumption: New installation-object tables are added under data format 1 with create-if-absent. Pre-release installations are re-created, not converted (standing rule 8).
- Assumption: Each Playwright project runs against its own preview server, with its own empty Durable Object state and its own generated code. No test-only reset route ships in the build.
- Assumption: The app header's name and the set-up page's address are implementation choices.
