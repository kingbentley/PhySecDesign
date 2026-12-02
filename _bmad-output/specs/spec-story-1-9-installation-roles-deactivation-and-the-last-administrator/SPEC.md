---
id: SPEC-story-1-9-installation-roles-deactivation-and-the-last-administrator
status: draft, awaiting rulings (D-1 to D-12 are Claude's recommendations; D-3 is Kevin's to rule; written 2026-12-02 at 3e7614b)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-8-project-membership-and-the-access-gate/SPEC.md
  - ../spec-story-1-8-project-membership-and-the-access-gate/decisions.md
  - ../spec-story-1-6-my-account-and-sessions/decisions.md
  - ../spec-story-1-3-sign-in-and-sign-out/SPEC.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.9: Installation roles, deactivation and the last administrator

The acceptance contract is story 1.9 of epics draft 0.7 (`epics.md`, "### Story 1.9: Installation roles, deactivation and the last administrator"), read with standing rules 1–15, the definition of done and CA-23. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 13 criteria and maps each to a capability and the one build spec that owns it. The decisions of stories 1.2 to 1.8 hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's.

**Status: draft, awaiting rulings.** Every D-n in `decisions.md` (D-1 to D-12) is Claude's recommendation, not ruled. D-3 touches standing rule 1 and story 1.6's reading that Kevin was asked to confirm, so it is Kevin's; the others are for the orchestrator, with D-2, D-5, D-7, D-8, D-9 and D-10 flagged for touching another story's rulings or a CA choice. The review (`review-spec.md`) is applied as its verdicts say. `wording.md` holds every text. `deferred-intake.md` gives every relevant deferred entry a verdict; no dated line has been added to `deferred-work.md` (left for after the rulings). Nothing is built. Jira: look up the key by the label `1-9-installation-roles-deactivation-and-the-last-administrator` (AGENTS.md); not looked up here.

## Why

FR-67 says deactivating an account ends its sessions and prevents sign-in without removing its name from records; FR-68 gives each account one installation role and says the last administrator cannot be demoted or deactivated; NFR-5 and FR-2's check require a deactivated account to be rejected on its next request; AD-12 makes the installation object enforce the last-administrator rule. Story 1.8 built the gate that reads role and account state on every request and left two hooks for this story: telling a deactivated account's session apart (`access_changed`), and the rule's place beside the source sweep. Story 1.10's Users screen, story 1.11's link cancelling and story 1.19's token revocation build on these functions.

## Capabilities

- **CAP-1**
  - **intent:** An administrator changes a person's installation role, and the change decides that person's next request.
  - **success:** As D-3, D-4: `accountRole` with the current version changes the role and raises the version; with another version `user_changed`, nothing written; a standard user calling it (or the read, deactivate, reactivate) is `administrator_only`, nothing written (criterion 8). A test demotes an administrator and shows their very next request to an administrator-only route refused `administrator_only` and their project list scoped by membership; promotes a standard user and shows their next administrator-only request admitted (criterion 6).
- **CAP-2**
  - **intent:** An administrator deactivates an account: it cannot sign in, and every session it had ends at that moment and is refused, with the access-changed reason, on its next request.
  - **success:** As D-1, D-2: after `accountDeactivate`, the account's session rows, pending second steps and tickets are gone in the same step (criterion 3); each old cookie on every gated class answers `access_changed` 403, never `not_signed_in` (criteria 3, 10); the gate's matrix of story 1.8 gains the deactivated caller, refused (criterion 9); a sign-in with the right password is `signin_failed`, and one begun before the deactivation fails at completion or the second step (criterion 2, D-9).
- **CAP-3**
  - **intent:** An administrator reactivates an account; sessions from before stay ended, and the same password signs in.
  - **success:** As D-1, D-8: after `accountReactivate`, a cookie from before the deactivation is `not_signed_in` and the session read answers signed out (criterion 4); a sign-in with the unchanged password succeeds, two-step verification on or off as it was (criterion 5).
- **CAP-4**
  - **intent:** One active administrator always remains.
  - **success:** As D-5: demoting or deactivating the only active administrator is `last_administrator`, nothing written (criterion 11); a deactivated administrator and an unaccepted invitation with the administrator role do not count, so with one active administrator beside them the rule still refuses (criterion 12, CA-23); two requests at once that would together leave none leave one, the second refused (`last_administrator`, or `administrator_only` when the first demoted its caller), in both orders (criterion 13).
- **CAP-5**
  - **intent:** A deactivated person's records keep their name, and their memberships survive deactivation.
  - **success:** As D-7, D-8: after deactivation, the invitation read still answers their name as sender, a project they created keeps `created_by_name`, and a membership they added keeps `added_by_name` (criterion 7); their membership rows remain, the members read marks them `active: false`, and adding a deactivated account is `account_deactivated`.
- **CAP-6**
  - **intent:** The open page of a deactivated or demoted person reacts on its next request.
  - **success:** As D-10: browser tests show a deactivated person's next action on an open page bringing the session-ended dialog, and a demoted administrator's menu losing "Invite a person" without a reload, an open invite panel closing with focus returned.
- **CAP-7**
  - **intent:** The deferred items that bind this story are met.
  - **success:** Every row of `deferred-intake.md` marked Taken has its verdict met by the spec it names.

## Constraints

- One server build, two Durable Object classes; no new dependency. `users.version` and `sessions_deactivated` are created with the other installation tables under data format 1; before the first release the changed shape re-creates development and test installations (standing rule 8), so no conversion is written (D-3).
- Every access decision stays in the gate (`server/installation/gate.ts`); the source sweep (`tests/access-checks.test.mjs`) keeps passing with no entry unless the build record names one with its reason (D-12).
- Each change decides, checks its version and the last-administrator rule, and writes in one `transactionSync` after the gate's only await (D-5).
- Refusal codes kept: `access_changed`, `administrator_only`, `not_signed_in`, `account_changed`, `account_not_found`, `signin_failed`; new: `user_changed`, `last_administrator`, `account_deactivated` (`wording.md`). No refusal repeats an entered value (AD-22).
- `callObject`: the accounts read retried once; role change, deactivate and reactivate never retried after a bare reset (deferred rows B1, B2).
- New routes are under `/api/v1/`, declared in `shared/` with input, reply and class, administrator only, the changes with the page binding and counted use (D-4; deferred rows B5, B6).
- No session is ever revived: reactivation creates none, and a cookie from before deactivation is refused for good (D-1, D-8).
- Page: only D-10's client mapping and the invite panel change; no new text. Browser tests in Chromium and WebKit iPhone; real accounts only on `signInServers(project)[1]` (story 1.7's D-11). No spec changes `browser-tests/playwright.config.mjs` or `serve.mjs`. Browser runs one at a time on the machine.
- Earlier stories' tests change only where `brownfield.md` lists them or the build record names each change with its reason.

### Always

- Build to the decisions in `decisions.md` once ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 4): specs 1–3 share `shared/routes.ts`, `server/api/handlers.ts` and `server/installation/Installation.ts`.
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, plus, only in spec 4, its browser files in both projects. The whole browser suite runs in CI on the story's pull request. Each build record says so.

### Ask First

- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.

### Never

- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- The Users screen, its state chips, disabled last-administrator controls and the administrator's rename and email change (story 1.10); D-3 records only the rename's reading.
- Cancelling a deactivated account's invitation and reset links (story 1.11, CA-28); revoking its tokens (story 1.19).
- Activity-log entries for role changes and deactivation (story 1.14).
- Approval assignments of a deactivated account shown as unavailable (story 4.x, AD-12); installation recovery's notice (Epic 8).
- A message telling a deactivated person they are deactivated (D-9 keeps story 1.3's one message).

## Access and restore

Story 1.9 adds no kind of project record; roles, account state, versions and kept session hashes live in the installation object, which a revision restore leaves unchanged (standing rule 9, D-11).

## Limits recorded

As listed at the end of `decisions.md`; accepted only with the rulings.

## Success signal

- Server tests: role change, deactivate and reactivate with their versions and refusals; a deactivated account's old cookies refused `access_changed` on every gated class and `not_signed_in` after reactivation; sign-in refused while deactivated and in mid-flight, accepted with the same password after; the gate's matrix with a deactivated caller; the last-administrator rule, CA-23's counting and two simultaneous requests in both orders; names kept and memberships marked.
- Unit tests: the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: a deactivated person's open page shows the session-ended dialog on its next action; a demoted administrator's menu and invite panel follow the role without a reload.

## Assumptions

- `liveSessionCondition`'s two limits are the session's whole life, so a kept hash is useless after its `until` (D-1).
- No production route besides those listed in `brownfield.md` reaches a deactivated account's session in a way the page must handle before Epic 2 (D-10).
- Two requests through `SELF.fetch` with `Promise.all` reach the installation object concurrently enough to interleave at the gate's await (not verified); the expected outcome is the same if they do not, so the test cannot pass falsely, only fail to exercise the interleaving (D-5).
