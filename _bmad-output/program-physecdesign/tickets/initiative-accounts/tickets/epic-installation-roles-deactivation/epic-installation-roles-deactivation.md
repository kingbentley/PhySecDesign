---
tracker_id: "SCRUM-80"
type: epic
title: "Story 1.9: Installation roles, deactivation and the last administrator"
parent: "initiative-accounts"
covers: ["R2", "R3", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.9: Installation roles, deactivation and the last administrator

## Description

As an administrator, I want to change a person's installation role and deactivate an account, so that access ends when it should and one administrator always remains.

FR-67 says deactivating an account ends its sessions and prevents sign-in without removing its name from records; FR-68 gives each account one installation role and says the last administrator cannot be demoted or deactivated; NFR-5 and FR-2's check require a deactivated account to be rejected on its next request; AD-12 makes the installation object enforce the last-administrator rule. Story 1.8 built the gate that reads role and account state on every request and left this story two hooks: telling a deactivated account's session apart (`access_changed`) and the rule's place beside the source sweep. Story 1.10's Users screen, story 1.11's link cancelling and story 1.19's token revocation build on these functions.

## Outcome

Access ends when it should and one administrator always remains.

## Requirements

- R1 (CAP-1): An administrator changes a person's installation role, and the change decides that person's next request. Success: As D-3, D-4: `accountRole` with the current version changes the role and raises the version; with another version `user_changed`, nothing written; a standard user calling any of the four routes is `administrator_only`, nothing written (criterion 8). A demoted administrator's very next administrator-only request is `administrator_only`, their project list is scoped by membership with `canCreate` false; a promoted standard user's next administrator-only request is admitted (criterion 6).
- R2 (CAP-2): An administrator deactivates an account: it cannot sign in, and every session it had ends at that moment and is refused, with the access-changed reason, on its next request. Success: As D-1, D-2: after `accountDeactivate`, the account's sessions, pending second steps, tickets, account checks and set-ups are gone in the same step (criterion 3); each old cookie (live sessions and live tombstones) answers `access_changed` 403 on every gated class while the account is inactive and its kept hash's `until` has not passed (criteria 3, 10; D-2 names the exceptions that answer `not_signed_in`); the gate's matrix of story 1.8 gains the deactivated caller (criterion 9); a sign-in with the right password is `signin_failed`, one past its password step fails at completion (`signin_failed`) or at the second step (`second_step_expired`) (criterion 2, D-9).
- R3 (CAP-3): An administrator reactivates an account; sessions from before stay ended, and the same password signs in. Success: As D-1, D-8: after `accountReactivate`, a cookie from before the deactivation is `not_signed_in` and the session read answers signed out; a fresh sign-in succeeds (criterion 4) with the unchanged password, two-step verification as it was (criterion 5).
- R4 (CAP-4): One active administrator always remains. Success: As D-5: demoting or deactivating the only active administrator is `last_administrator`, nothing written (criterion 11); a deactivated administrator (deactivated through `accountDeactivate`) and an unaccepted invitation with the administrator role do not count (criterion 12, CA-23); two requests that would together leave none leave one, the second refused with the code D-5's table pins for that order (`last_administrator`, `administrator_only` or `access_changed`), each order run (criterion 13).
- R5 (CAP-5): A deactivated person's records keep their name, their memberships survive deactivation, and invitations they sent stop working. Success: As D-7, D-8: after deactivation an invitation they sent keeps `inviter_name` (cancelled, its link answering `invitation_unusable`), a project they created keeps `created_by_name`, a membership they added keeps `added_by_name`, and the members read still names them (criterion 7). Their membership rows remain and the members read marks them `active: false`; adding a deactivated account is `account_deactivated`.
- R6 (CAP-6): The open page of a deactivated or demoted person reacts on its next request. Success: As D-10: a deactivated person's next action on an open page, and a self-deactivated administrator's, bring the session-ended dialog; a demoted administrator's menu loses "Invite a person" and the list loses "Create project" without a reload, an open invite panel closes with focus returned (one showing a just-made link stays until closed); an invite refused `administrator_only` brings the session read.
- R7 (CAP-7): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; the dated lines in `deferred-work.md` (each row's verdict, A2's remaining owner moved to story 1.10, D-13's entry for story 1.10, A5) were added with the rulings, and each build spec's record adds its own when built.

## Constraints

- One server build, two Durable Object classes; no new dependency. `users.version`, `invitations.cancelled_at` (D-8) and `sessions_deactivated` are created with the other installation tables under data format 1; the changed `users` and `invitations` shapes re-create development and test installations (standing rule 8), so no conversion is written.
- Every access decision stays in the gate (`server/installation/gate.ts`); the source sweep passes with only D-12's count change, or the build record names any other entry with its reason.
- Each change decides, checks its version and the last-administrator rule, and writes in one `transactionSync` after the gate's only await (D-5); the rule is SQL.
- Refusal codes reused: `access_changed`, `administrator_only`, `not_signed_in`, `account_changed`, `account_not_found`, `signin_failed`, `second_step_expired`, `invitation_unusable`, `invalid_input`, `origin_refused`; new: `user_changed`, `last_administrator`, `account_deactivated` (`wording.md`). No refusal repeats an entered value (AD-22).
- `callObject`: the accounts read retried once; the three changes never retried after a bare reset.
- New routes are under `/api/v1/`, declared in `shared/` with input, reply and class, administrator only, the changes with the page binding, counted use and the origin rule, each tested refused without the app's header and from another origin (standing rule 13).
- No session or in-flight check is revived: reactivation creates none, and nothing begun before deactivation completes after it (D-1, D-8).
- Page: only D-10's changes; no new text. Browser tests in Chromium and WebKit iPhone; real accounts only on `signInServers(project)[1]` (story 1.7's D-11). No spec changes `browser-tests/playwright.config.mjs` or `serve.mjs`. Browser runs one at a time on the machine.
- Earlier stories' tests change only where `brownfield.md` lists them or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` as ruled on 2026-12-02; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 4): specs 1–3 share `shared/routes.ts`, `server/api/handlers.ts` and `server/installation/Installation.ts`.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, plus, only in spec 4, its browser files in both projects. The whole browser suite runs in CI on the story's pull request. Each build record says so.

### Ask First
- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Server tests: role change, deactivate and reactivate with versions, input checks, origin refusals and their refusals; a deactivated account's old cookies refused `access_changed` on every gated class and `not_signed_in` after reactivation; nothing in flight surviving deactivation; sign-in refused while deactivated and in mid-flight, accepted with the same password after; the gate's matrix with a deactivated caller; the last-administrator rule, CA-23's counting and each concurrent pair in both orders; names kept, memberships marked, sent invitations cancelled.
- Unit tests: the source sweep passes; the client mappings.
- Browser tests in Chromium and WebKit iPhone: a deactivated person's open page shows the session-ended dialog on its next action; a demoted administrator's menu, invite panel and list follow the role without a reload.

## Boundaries

- The Users screen, its state chips, disabled last-administrator controls, the administrator's rename and email change, and "not saved: access changed" on its saves (story 1.10; D-3 and D-13 record the readings).
- Cancelling a deactivated account's own invitation and reset links (story 1.11, CA-28); revoking its tokens (story 1.19).
- Activity-log entries for role changes and deactivation (story 1.14).
- Approval assignments of a deactivated account shown as unavailable (story 4.x, AD-12); installation recovery's notice (Epic 8).
- A message telling a deactivated person they are deactivated (D-9).

### Access and restore

Story 1.9 adds no kind of project record; roles, account state, versions and kept session hashes live in the installation object, which a revision restore leaves unchanged (standing rule 9, D-11).

### Limits recorded

As listed at the end of `decisions.md`; accepted only with the rulings.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R3, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.9: Installation roles, deactivation and the last administrator"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: `liveSessionCondition`'s two limits are a session's whole life, so a kept hash is useless after its `until` (D-1).
- Assumption: No page request besides those of the five clients `brownfield.md` lists (What exists today, Page) can answer a deactivated account's session before Epic 2 (D-10).
- Assumption: Sequenced runs prove each order's outcome; whether `Promise.all` through `SELF.fetch` interleaves at the gate's await is not verified, so the smoke run accepts either order's outcome (D-5).
