---
tracker_id: "SCRUM-90"
type: epic
title: "Story 1.10: Administration: users"
parent: "initiative-accounts"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.10: Administration: users

## Description

As an administrator, I want one place to see and manage people, so that I can give and withdraw access without help.

FR-70 gives administrators one place to manage the installation, Users first: invite; change name and role; sign a person out everywhere; deactivate and reactivate. FR-67 asks that deactivation keep a person's name on their records; CA-50 lets an administrator correct a person's email; UX D10 makes Administration its own area from the account menu. Story 1.9 built the server side of roles and deactivation with no screen; story 1.4 put inviting in the account menu until this story moved it.

## Outcome

I can give and withdraw access without help.

## Requirements

- R1 (CAP-1): An administrator opens Administration from the account menu; nobody else can. Success: As D-1: "Administration" in an administrator's menu opens `/administration/users`, with a left-hand list holding Users (criterion 1). A standard user's menu has none; its addresses show the standard-user page and send no Administration request; every Administration route refuses a standard user `administrator_only`, nothing written (criterion 8).
- R2 (CAP-2): The Users table shows each person and each live invitation with what an administrator needs to see. Success: As D-2 to D-5: name, email, role, state (Invited with its expiry, Active, Deactivated), two-step (On, Off), projects, last sign-in, in `wording.md`'s words (criterion 2); at most 2,000 of each kind, the page saying so beyond (deferred row A3).
- R3 (CAP-3): Inviting happens in Users, optionally with projects and a role in each that apply on acceptance. Success: As D-6 to D-9: the menu has no "Invite a person"; Users opens the panel (criterion 3); an accepted invitation's account is a member of each chosen project with its role, attributed to the inviter (criterion 4); a deactivated account's email is refused `invitation_account_deactivated` with its text (criterion 9).
- R4 (CAP-4): A user's detail lets an administrator rename, change the role, sign out everywhere, deactivate and reactivate, with a confirmation that says what follows. Success: As D-10, D-15, D-16, D-20: each control works on a test account and the table follows (criterion 5); Deactivate's confirmation says their records keep their name (criterion 7); acting on oneself adds the warning of story 1.9's D-6.
- R5 (CAP-5): An administrator corrects a person's email, ending every session that person had. Success: As D-11 to D-14: after `accountEmail` every session and in-flight check of the account is gone and old cookies answer `not_signed_in`; the new email signs in with the same password (criterion 6, in part: no link exists to cancel, the log is story 1.14's); an email another account holds, active or deactivated, is `account_email_taken`, nothing written (criterion 10).
- R6 (CAP-6): Administration's controls stay honest when the facts change under them. Success: As D-17 to D-19: the last active administrator's role and Deactivate controls are disabled with the reason (criterion 11); a save refused after the person lost the role says "Not saved: access changed.", keeps what was entered and sends nothing again (criteria 12, 13); other refusals of a change made underneath say "Not saved:" with their reason.
- R7 (CAP-7): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines are written to `deferred-work.md` with the rulings, and each build spec's record adds its own.

## Constraints

- One server build, two Durable Object classes; no new dependency. `users.last_signed_in_at` and `invitation_projects` are created with their tables under data format 1, re-creating every installation, local, CI and any deployed test one (standing rule 8; an installation not re-created stops signing people in, D-3); no conversion is written.
- Every access decision stays in the gate; every new route is declared in `shared/` with input, reply, class and summary, administratorOnly, the changes with the page binding, counted use and the origin rule, each tested refused without the app's header and from another origin (standing rule 13), and added to `route-classes.test.ts` and `signin-declarations.test.ts`.
- Each change decides, checks its version and writes in one `transactionSync` after the gate's only await (`gatedWithoutProject`); rules are SQL, no role literal compared in TypeScript (D-22).
- `callObject`: the reads retried once; every change never retried after a bare reset.
- No token exists yet: the new routes' refusal of an administrator's token, acting on oneself included (standing rule 2), is handed to story 1.19 by a dated line.
- Emails are normalised and compared as `normaliseEmail` does (story 1.3's D-15).
- Refusal codes reused as `wording.md` lists; new: `account_email_taken`, `account_email_invited`, `invitation_account_deactivated`. No refusal repeats an entered value (AD-22).
- Page: the five clients' mappings of story 1.9's D-10 hold for the new `usersClient.js`; focus moves after a reply are layout effects (deferred row A7); new screens meet the visual foundation (standing rule 5), use the status language (standing rule 3) and pass axe with no serious or critical violation (standing rule 15). Browser tests in Chromium and WebKit iPhone; real accounts only on `signInServers(project)[1]`; WebKit does not focus a clicked or tapped button, so a test never assumes focus moved to a button by clicking it. No spec changes `playwright.config.mjs` or `serve.mjs`. Browser runs one at a time on the machine.
- Earlier stories' tests change only where `brownfield.md` lists them, or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` as ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 7): specs 1–3 share `shared/routes.ts`, `server/api/handlers.ts` and `server/installation/Installation.ts`; specs 3–7 touch `src/admin/` and browser files, so each runs its browser files alone on the machine.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus each page spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request. Each build record says so.

### Ask First
- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.
- Any text not in `wording.md`.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Server tests: the extended read and its cap; last sign-in written by every new session and by nothing else; rename and email change with versions, the email refusals, everything ended by an email change or an administrator's sign out everywhere; inviting with projects and their memberships on acceptance; the deactivated-email refusal; every new or changed route refused for a standard user, signed out, another page's account, without the header and from another origin.
- Unit tests: the users client's mappings; the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: the area and the table; a standard user kept out; inviting from Users with projects; each detail control with its confirmation; the last administrator's disabled controls; "Not saved: access changed." with the entry kept and one request sent; axe on each new screen.

## Boundaries

- Reset links, two-step reset and requirement, "Required but not set up", listing reset links, cancelling invitations (story 1.11).
- Administration's Projects, membership changes from Users (story 1.12); Activity, including the email change's entry (story 1.14, D-13); Settings (story 1.15); Reviewer links (story 4.11); Backups (story 8.3); Software (story 9.6); a person's tokens in their detail (story 1.19).
- A person changing their own email on My account (deferred row B8).
- "Email it" in the invite panel (story 1.17).
- Telling a demoted person why the projects page's Create project form closed (D-17's option (c), not ruled).

### Access and restore

Story 1.10 adds two installation records, `invitation_projects` and `users.last_signed_in_at`; a revision restore leaves both unchanged (standing rule 9, D-21).

### Limits recorded

As listed at the end of `decisions.md`; accepted only with the rulings.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.10: Administration: users"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation used for real work exists before story 1.14, so an email change with no log entry in between is acceptable (D-13).
- Assumption: A proof-of-concept installation holds far fewer than 2,000 people (D-4).
- Assumption: The session-ended dialog and the sign-in page pre-fill no email (no email default found in `SignInPage.jsx` or `SessionEndedDialog`, 2026-12-03), so after an email change the person types the new one.
