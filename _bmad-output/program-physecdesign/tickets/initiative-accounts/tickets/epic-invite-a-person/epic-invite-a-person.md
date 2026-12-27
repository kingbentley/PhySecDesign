---
tracker_id: "SCRUM-28"
type: epic
title: "Story 1.4: Invite a person"
parent: "initiative-accounts"
covers: ["R2"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/review-spec.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md", "_bmad-output/program-physecdesign/archive-v6/epic-1-context.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.4: Invite a person

## Description

As an administrator, I want to invite a colleague who then sets their own password, so that each person has their own account.

FR-67 gives each person their own account, created only by an administrator's invitation, with no open registration; the invited person sets their own password. After story 1.3 an installation has exactly one account. Every later Epic 1 story that involves a second person (two-step verification for a designer, projects and members, deactivation) needs invitations first.

## Outcome

Each person has their own account.

## Requirements

- R1 (CAP-1): An administrator invites a person from the account menu and gets a link to pass on. Success: - An administrator's account menu holds "Invite a person", which opens the invite panel (the S-30 invite panel on the design canvas, without its projects list, story 1.7). The panel asks for email, name and role (Standard user or Administrator).
  - Submitting creates an invitation and shows its link once, with Copy and the expiry as local date and time (D-9, D-11 as amended). The link is built on the installation's recorded public address (CA-57, AD-12), never on a request header: `<public address>/invite#<secret>` (D-1).
  - The invitation expires 7 days after it is issued (CA-09); tests just under and just over 7 days use an injected time.
  - The email is compared as `normaliseEmail` (trim, lower case, no Unicode normalisation; story 1.3's D-15) and passes `emailField`; the name passes `personNameField`.
- R2 (CAP-2): The secret in the link cannot leak from the server, the logs, the address bar or a referrer. Success: - The secret is 32 random bytes, base64url without padding (43 characters). The server stores only its SHA-256; a test reads the invitations table and finds the hash and no secret (standing rule 14, CA-55).
  - The secret travels in the address's fragment, which no browser sends to a server, and in request bodies only, never a query string (D-1).
  - The `/invite` page is served with `Referrer-Policy: no-referrer` (D-2), whichever asset branch answers. At start-up, before any read, the page takes the secret into memory and removes it from the address bar with `history.replaceState`; a browser test finds the address `…/invite` with no fragment once the page has opened, also when the set-up state cannot be checked (review findings 3 and 5).
  - A test watching `console` over inviting, opening, accepting and a refused accept finds no secret, password or password hash.
- R3 (CAP-3): The invited person sees who invited them to which installation, sets a name and password, and is signed in. Success: - The invitation page (S-27) shows the inviter's name and the installation's name, and the invited email (read-only).
  - The person enters a name (prefilled with the administrator's entry, editable; D-7) and a password twice, as at set-up.
  - Accepting creates the account with the invitation's email and role, consumes the invitation, and signs the person in as a sign-in does: a new session cookie and a marker for the new account, and any session the browser presented is ended (D-4). When the browser is signed in already, the page says so before the person submits (D-4 as amended). The page then loads `/` afresh and the app opens with the account menu showing the new name.
- R4 (CAP-4): The new password follows story 1.2's rules and storage. Success: - The password must have 12 to 128 characters after NFKC and must not equal the invitation's email ignoring case (CA-03, story 1.2's D-9); the server refuses otherwise (`invalid_input`, field `password`).
  - The page shows each rule as a list item that changes from not met to met as the person types, with the state in text and shape, not colour alone (standing rule 3), announced politely to screen readers.
  - The password is hashed by the Worker through the one hash queue (story 1.3's D-5 amended) and stored as story 1.2 states: scrypt, N = 131,072, r = 8, p = 1, a 32-byte result, parameters beside the hash. A route test reads the users row and verifies the password with `verifyPassword`; the new person then signs in on the sign-in page.
  - A full queue answers `signin_busy` (503, `Retry-After: 5`) before the hash and leaves the invitation usable.
- R5 (CAP-5): An invitation is single-use, expires, and is replaced by a re-invite; a link that no longer works says so. Success: - A second accept with the same secret is refused; two accepts sent at once create one account.
  - Re-inviting an email that has an unused invitation replaces it: the earlier secret stops working, the new one works (CA-10). There is at most one live invitation per email.
  - A used, replaced, expired, unknown or malformed (as the page or the Worker checks it) secret gets one refusal, `invitation_unusable`, or the same message on the page without a request (D-3; review finding 11). The page shows "This invitation link no longer works" with the advice to ask an administrator for a new one.
  - Expired invitation rows are pruned in bounded steps during invite and accept operations.
- R6 (CAP-6): Only administrators invite, and no account comes into being without an invitation. Success: - A standard user's account menu has no "Invite a person"; a standard user's invite request is refused (`administrator_only`, 403); a request with no live session is refused (`not_signed_in`, 401) (D-6). The check runs inside the installation object in the same operation that writes the invitation.
  - A server test over the installation object's registered operations finds that only `createFirstAdministrator` and `acceptInvitation` insert into `users`. A route sweep calls every declared route, recording the operations each calls, and finds that only the `setup` route reaches `createFirstAdministrator` and only the `acceptInvite` route reaches `acceptInvitation` (review finding 6: the route is `acceptInvite`, the operation `acceptInvitation`).
  - The invite and accept requests are refused (`origin_refused`) without the app's origin and header (standing rule 13); the existing declaration sweep (V-12) covers them, and its pinned list of cookie-reading routes gains `invite` and `acceptInvite` (review finding 1).
- R7 (CAP-7): One account per email. Success: Inviting an email that already has an account (active or not, CA-10) is refused with `invitation_email_taken` naming the field `email`, and the panel says so. Story 1.10 adds the deactivated wording.
- R8 (CAP-8): Invitations are outside project revisions. Success: Invitations live only in the installation object. A server test over its registered operations finds that only `createInvitation`, `acceptInvitation` and the bounded pruning change the invitations table (standing rule 9).
- R9 (CAP-9): The page knows which account is signed in and whether it is an administrator. Success: The session read's signed-in reply adds `accountId` (the account's random identifier) and `role` (D-5); the sign-in reply stays `{ name }`, and the page reads the session after signing in. The page's session read passes both fields on, and a signed-in reply without them cannot be checked, failing closed as story 1.3's D-7 does (review finding 2). The menu shows "Invite a person" only for `administrator`. The visibility re-read (story 1.3's D-16) and the app's key compare `accountId`, not the name; a browser test signs in as a second account with the same name in another tab and finds the first tab reloads as that account (deferred-work item, story 1.3 spec 3).
- R10 (CAP-10): The invite panel and the invitation page get repeatable browser tests. Success: - Playwright tests in Chromium and WebKit iPhone: an administrator invites, reads the link, opens it in a new browser context, finds the inviter and installation, sees the rules met, accepts and finds the account menu with the new name and no "Invite a person"; a used link shows the unusable message, and so does an expired one, with the invitation read's reply mocked because the local server has no test clock (expiry itself is a server test); inviting an existing email shows the refusal.
  - axe finds no serious or critical violation with the invite panel open (form and link states) and on the invitation page (form and unusable states) (standing rule 15).
  - Copy is checked by the link field's value in both browsers, and by the clipboard in Chromium only, where Playwright can grant clipboard permission.
  - Four deliberate breakages each fail the suite: "Invite a person" shown to a standard user; the secret left in the address bar; the rules list not updating; the visibility re-read comparing the name instead of `accountId` (review finding 19). The failing tests' names are recorded in the spec 3 file.

## Constraints

- One server build; exactly two Durable Object classes; no new platform feature (AD-16, standing rule 7). New tables created if absent under data format 1 (standing rule 8).
- Every new route is under `/api/v1/`, declared in `shared/routes.ts` with input and reply schemas. A refusal names at most a field, never an entered value (AD-22). Paths stay exact; the secret is never a path or query parameter.
- Invite and accept are `appOriginOnly` and `readsSessionCookie` (standing rule 13, V-12). The invitation read is `appOriginOnly` too, so another site's page cannot test secrets through the user's browser.
- `callObject` keeps story 1.2's D-2 as amended: the invitation read is idempotent and retried once after a bare reset; creating and accepting an invitation are writes, never retried after a bare reset.
- Rules the page and the server share (the invite input, the accept input, the password rule list) live once in `shared/`, in TypeScript, with tests (standing rule 6). The set-up page and its tests are unchanged.
- Passwords hash only through the existing queue; set-up, sign-in and accept share it (story 1.3's D-5 amended).
- No secret, password, hash or session token in a log, refusal or export, or in a reply body other than the invite reply's link; session tokens only in `Set-Cookie` (NFR-5, standing rule 14; review finding 22).
- New screen parts meet UX section 10 in the white and teal direction with `BrandMark` (standing rule 5).
- Browser tests cover flows and on-screen refusals; rules, expiry, replacement and concurrency are server tests in Cloudflare's runtime (standing rule 15). Story 1.2's and story 1.3's browser tests change only where CAP-9 changes the session reply's comparison.

## Done when

- In local runs: an administrator signs in, invites a colleague, copies the link, and in a second browser the colleague sees the inviter and the installation, watches the password rules turn met, sets a password and lands in the app signed in, with no "Invite a person" in their menu; opening the same link again says it no longer works.
- Server tests show the stored hash only, the 7-day expiry, replacement, single use under concurrent accepts, the refusals, the origin rule and the absence of the secret from logs; the Playwright suite passes in Chromium and WebKit with axe clean.

## Boundaries

- The invite action in Administration, the Users table, pending invitations listed and cancellable (stories 1.10, 1.11).
- Adding the person to projects while inviting (story 1.7 adds memberships; the S-30 panel's project list waits).
- Refusing an invitation for a deactivated account and its wording (story 1.10).
- The administrator changing the invitation period (story 1.15); sending the link by email, "Email it" (story 1.17).
- Offering or requiring two-step verification after accepting (story 1.5).
- Activity-log entries for invitations (story 1.14).
- The access gate and route classes (story 1.8); this story's two refusals are a stop-gap the gate replaces.
- Clearing the browser's local project when a different account signs in (story 1.7, CA-49). Until then, a person who accepts an invitation in a browser another account used sees that browser's local project (story 1.3's D-7).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.4: Invite a person"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/review-spec.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md
- source — _bmad-output/program-physecdesign/archive-v6/epic-1-context.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: The installation object generates the secret inside `createInvitation`, stores its SHA-256 and returns the secret once; the Worker builds the link from the returned public address. Later reads and the accept pass the Worker-computed SHA-256 of the secret, so the object never receives the secret again.
- Assumption: The accept handler runs: busy check → invitation read (idempotent) → the password-not-email rule against the invitation's email → hash through the queue → `acceptInvitation`, one synchronous transaction that re-checks the invitation is live and the email free, inserts the user, deletes the invitation, ends the presented session, stores the new session's hash and returns the token and marker. Two accepts at once both hash; the second is refused `invitation_unusable`.
- Assumption: An invitation row holds the secret's hash, the email (unique), the name, the role, the inviter's account id, the issue time and an indexed expiry. A used or replaced invitation's row is deleted at once (D-3 needs nothing more).
- Assumption: The invitation read answers the inviter's current name, the installation's name, the invited email, the suggested name and the role; anyone holding the secret may read these. With 32 random bytes no guessing limit is needed; the read and the accept are not counted.
- Assumption: The secret's schema accepts any string of 1 to 256 characters; one that is not 43 base64url characters is answered `invitation_unusable`, so a truncated copy gets the page's message rather than "not valid". A secret the input schema rejects (empty, over 256 characters or not a string) is answered `invalid_input` with field `secret`, before the handler runs (the product owner, 2026-11-21).
- Assumption: The inviter must be signed in, active and an administrator at the moment the invitation is written; the invitation stays usable if the inviter later changes (deactivation's effect on invitations is story 1.10).
- Assumption: Accepting while signed in as anyone ends that session and signs in as the new account (D-4); the marker becomes the new account's (story 1.3's D-3: one per installation, for the account last signed in).
- Assumption: `/invite` (and `/invite/`) after set-up shows the invitation page whatever the session; while set-up is open the start-up flow sends every address to `/setup` as now; where there is no server the prototype opens.
- Assumption: The accept reply's busy refusal reuses `signin_busy`, as set-up does.
- Assumption: The browser's own history may keep the address as first opened, with the fragment; single use and the 7-day expiry limit the harm. No test claims otherwise (review finding 26).
