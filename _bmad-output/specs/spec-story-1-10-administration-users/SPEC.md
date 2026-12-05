---
id: SPEC-story-1-10-administration-users
status: done (built in specs 1 to 7, merged into develop by pull request 21 on 2026-12-04 after a whole-story review and three pull request review rounds; frozen 2026-12-03, on the rulings of D-1 to D-22 (all option (a)): D-7, D-12, D-13, D-14, D-16 and D-17 Kevin's ("(a) for all six"), the rest Claude, accepted on Kevin's instruction, 2026-12-03; later rulings are in decisions.md)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md
  - ../spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/decisions.md
  - ../spec-story-1-8-project-membership-and-the-access-gate/decisions.md
  - ../spec-story-1-4-invite-a-person/SPEC.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.10: Administration: users

The acceptance contract is story 1.10 of epics draft 0.7 (`epics.md`, "### Story 1.10: Administration: users"), read with standing rules 1–15, the definition of done, CA-10 and CA-50, and UX section 17.4 (S-30) and 17.5. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 13 criteria and maps each to a capability and the one build spec that owns it. The decisions of stories 1.2 to 1.9 hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's.

**Status: frozen 2026-12-03.** Every D-n in `decisions.md` (D-1 to D-22) was ruled on 2026-12-03 as its option (a): D-7 (who is recorded as adding an invitee's memberships), D-12 (an email change raises the version), D-13 (the email change's log entry), D-14 (which links an email change cancels), D-16 (sign out everywhere without a version) and D-17 (a role removed while Administration is open) by Kevin ("(a) for all six"), the rest by the orchestrator session (Claude, accepted on Kevin's instruction, 2026-12-03), which read the four Flags (D-2, D-6, D-8, D-10) first; Kevin may overrule any. The spec review (`review-spec.md`: three lenses, 57 findings, then a consistency pass on the frozen files) is applied as its verdicts say. `deferred-intake.md` gives every deferred entry found a verdict, and the dated lines it promises are in `deferred-work.md`, dated 2026-12-03. The Jira key is SCRUM-90 (label `1-10-administration-users`). Nothing is built.

## Why

FR-70 gives administrators one place to manage the installation, Users first: invite; change name and role; sign a person out everywhere; deactivate and reactivate. FR-67 asks that deactivation keep a person's name on their records; CA-50 lets an administrator correct a person's email; UX D10 makes Administration its own area from the account menu. Story 1.9 built the server side of roles and deactivation with no screen; story 1.4 put inviting in the account menu until this story moved it.

## Capabilities

- **CAP-1**
  - **intent:** An administrator opens Administration from the account menu; nobody else can.
  - **success:** As D-1: "Administration" in an administrator's menu opens `/administration/users`, with a left-hand list holding Users (criterion 1). A standard user's menu has none; its addresses show the standard-user page and send no Administration request; every Administration route refuses a standard user `administrator_only`, nothing written (criterion 8).
- **CAP-2**
  - **intent:** The Users table shows each person and each live invitation with what an administrator needs to see.
  - **success:** As D-2 to D-5: name, email, role, state (Invited with its expiry, Active, Deactivated), two-step (On, Off), projects, last sign-in, in `wording.md`'s words (criterion 2); at most 2,000 of each kind, the page saying so beyond (deferred row A3).
- **CAP-3**
  - **intent:** Inviting happens in Users, optionally with projects and a role in each that apply on acceptance.
  - **success:** As D-6 to D-9: the menu has no "Invite a person"; Users opens the panel (criterion 3); an accepted invitation's account is a member of each chosen project with its role, attributed to the inviter (criterion 4); a deactivated account's email is refused `invitation_account_deactivated` with its text (criterion 9).
- **CAP-4**
  - **intent:** A user's detail lets an administrator rename, change the role, sign out everywhere, deactivate and reactivate, with a confirmation that says what follows.
  - **success:** As D-10, D-15, D-16, D-20: each control works on a test account and the table follows (criterion 5); Deactivate's confirmation says their records keep their name (criterion 7); acting on oneself adds the warning of story 1.9's D-6.
- **CAP-5**
  - **intent:** An administrator corrects a person's email, ending every session that person had.
  - **success:** As D-11 to D-14: after `accountEmail` every session and in-flight check of the account is gone and old cookies answer `not_signed_in`; the new email signs in with the same password (criterion 6, in part: no link exists to cancel, the log is story 1.14's); an email another account holds, active or deactivated, is `account_email_taken`, nothing written (criterion 10).
- **CAP-6**
  - **intent:** Administration's controls stay honest when the facts change under them.
  - **success:** As D-17 to D-19: the last active administrator's role and Deactivate controls are disabled with the reason (criterion 11); a save refused after the person lost the role says "Not saved: access changed.", keeps what was entered and sends nothing again (criteria 12, 13); other refusals of a change made underneath say "Not saved:" with their reason.
- **CAP-7**
  - **intent:** The deferred items that bind this story are met and recorded.
  - **success:** Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines are written to `deferred-work.md` with the rulings, and each build spec's record adds its own.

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
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus each page spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request. Each build record says so.

### Ask First

- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.
- Any text not in `wording.md`.

### Never

- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- Reset links, two-step reset and requirement, "Required but not set up", listing reset links, cancelling invitations (story 1.11).
- Administration's Projects, membership changes from Users (story 1.12); Activity, including the email change's entry (story 1.14, D-13); Settings (story 1.15); Reviewer links (story 4.11); Backups (story 8.3); Software (story 9.6); a person's tokens in their detail (story 1.19).
- A person changing their own email on My account (deferred row B8).
- "Email it" in the invite panel (story 1.17).
- Telling a demoted person why the projects page's Create project form closed (D-17's option (c), not ruled).

## Access and restore

Story 1.10 adds two installation records, `invitation_projects` and `users.last_signed_in_at`; a revision restore leaves both unchanged (standing rule 9, D-21).

## Limits recorded

As listed at the end of `decisions.md`; accepted only with the rulings.

## Success signal

- Server tests: the extended read and its cap; last sign-in written by every new session and by nothing else; rename and email change with versions, the email refusals, everything ended by an email change or an administrator's sign out everywhere; inviting with projects and their memberships on acceptance; the deactivated-email refusal; every new or changed route refused for a standard user, signed out, another page's account, without the header and from another origin.
- Unit tests: the users client's mappings; the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: the area and the table; a standard user kept out; inviting from Users with projects; each detail control with its confirmation; the last administrator's disabled controls; "Not saved: access changed." with the entry kept and one request sent; axe on each new screen.

## Assumptions

- No installation used for real work exists before story 1.14, so an email change with no log entry in between is acceptable (D-13).
- A proof-of-concept installation holds far fewer than 2,000 people (D-4).
- The session-ended dialog and the sign-in page pre-fill no email (no email default found in `SignInPage.jsx` or `SessionEndedDialog`, 2026-12-03), so after an email change the person types the new one.
