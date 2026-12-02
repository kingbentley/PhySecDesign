---
title: "Story 1.9, spec 3: Sign-in, memberships and names after deactivation"
type: 'feature'
created: '2026-12-02'
status: 'draft'
route: 'dispatch'
baseline_commit: '3e7614b'
story_key: '1-9-installation-roles-deactivation-and-the-last-administrator'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/brownfield.md'
---

> Builds to D-7, D-8 and D-9 once ruled. Needs spec 2. Owns criteria 2, 5 and 7. Takes deferred rows A4, B3 (the tests) and C1.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing shows that sign-in respects deactivation end to end, the membership functions treat a deactivated account like any other, and nothing shows that records keep a deactivated person's name.

**Approach:** Route tests for sign-in; `account_deactivated` on the membership add and `active` in the members read; record tests. Covers CAP-2 (sign-in), CAP-3 (same password) and CAP-5.

## Boundaries & Constraints

**Always:**
- No sign-in code change (D-9): `attempt`, `complete` and `secondStep` already refuse an inactive account or a removed pending row; tests show it through the routes.
- `MembershipStore.addMember`: an inactive account `account_deactivated`, nothing written, after `account_not_found` and before `member_exists`; role change and removal unchanged for an inactive member.
- Members read: each member gains `active` (boolean) in `shared/projects.ts`'s reply schema; the members-read tests that pin the shape change, named in the build record.
- Membership rows untouched by deactivation and reactivation (D-7).
- New refusal `account_deactivated` with `wording.md`'s text.

**Ask First:** any change to sign-in code; hiding deactivated members from the read.

**Never:** cancelling invitations (spec 2 does it under D-8); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Sign-in while deactivated | right password | no session | `signin_failed` |
| Deactivated mid sign-in | password step done, then deactivated, then completion | no session | `signin_failed` |
| Deactivated at second step | two-step on: password step done, deactivated (the pending row removed), second step with a right code | no session; any other answer is stop-and-raise | `second_step_expired` |
| Reactivated | right original password | session; two-step asked if it was on | N/A |
| Add deactivated | administrator adds inactive E | nothing written | `account_deactivated` |
| Existing member deactivated | E was Viewer of P, deactivated | row kept; members read shows E `active: false`; reactivated, E reads P | N/A |
| Change inactive member | role change or removal of E with version | succeeds | N/A |
| Names kept | administrator C invited, created P, added a member; C deactivated | the invitation row keeps `inviter_name` (cancelled under D-8 (a); under (b) the invitation read answers C's name); `created_by_name`, `added_by_name` are C's | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/membershipStore.ts`, `signInStore.ts` (`attempt`, `complete`, `secondStep`; read only), `invitationStore.ts` (read only), `shared/projects.ts`, `shared/refusal.ts`, `server-tests/signin-routes.test.ts`, `second-step-routes.test.ts`, `membership-store.test.ts`, `membership-routes.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: additions to `signin-routes.test.ts`, `second-step-routes.test.ts`, `membership-store.test.ts`, `membership-routes.test.ts`; new `account-deactivation-records.test.ts`.
- [ ] `membershipStore.ts`, `shared/projects.ts`, `shared/refusal.ts`.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 2: a deactivated account cannot sign in, also in mid-flight. → Test:
- Criterion 5: a reactivated user signs in with the same password. → Test:
- Criterion 7: records keep a deactivated person's name. → Test:
- Deferred rows A4, B3 (tests), C1. → Test:

**Deliberate breakages:** the add's active check removed; `active` dropped from the read; the completion's active re-check removed (in a scratch run only, to show the test fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file.

## Done looks like

Criteria 2, 5, 7 proven; the members read shape change recorded.
