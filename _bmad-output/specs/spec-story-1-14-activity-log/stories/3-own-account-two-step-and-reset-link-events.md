---
title: "Story 1.14, spec 3: Own account, two-step and reset link events"
type: 'feature'
created: '2026-12-09'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/deferred-intake.md'
---

> Builds to D-2, D-5, D-6. Needs spec 2b. Supports criteria 1 and 3 (criterion 3's owner is spec 3b). Takes the own-account parts of deferred rows I2 (a reset link used), I11 and I12. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A person's own changes and a reset link's use leave no record.

**Approach:** My account's name and password changes, the two-step changes and a reset link's use each append `wording.md`'s entry in their existing step.

## Boundaries & Constraints

**Always:**
- `AccountStore.changeName` → `name_changed` (own: no subject, no `viaAdministration`; old and new name); the same name writes nothing. `changePassword` → `password_changed`, its detail from what the step did (other sessions ended or none; a reset link cancelled or not). A wrong current password writes nothing.
- `TwoStepStore.confirmTwoStep` → `two_step_on`; `turnOffTwoStep` → `two_step_off`; `renewRecoveryCodes` → `recovery_codes_renewed`. Each actor is the account its own `decide` admitted.
- `ResetLinkStore.use` → `password_reset`: actor `link_holder`, subject the account, the issuer's stored name, the network address (the handler `resetLinkUse` adds `address` to the input).
- Each `append` uses the step's deciding clock; a refusal throws before the append, or rolls it back.

**Ask First:** logging a wrong current password (D-2 says no).

**Never:** a password, code, secret or link in an entry; changing what any operation answers.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Own name | changed; then the same name | one `name_changed`, unmarked, old and new names | N/A |
| Password change | right current password, other sessions live, a reset link live | `password_changed` "Other sessions ended. The unused reset link was cancelled." | N/A |
| Password change, alone | no other session, no link | "No other session was live." | N/A |
| Wrong current password | refused | no entry | as today |
| Recovery codes | renewed | `recovery_codes_renewed` | N/A |
| Two-step on / off | confirmed; turned off | `two_step_on`; `two_step_off` | N/A |
| Reset link used (I2) | a live link used | `password_reset`, Who "Holder of a reset link", the account, the issuer, the address | N/A |
| Reset link refused | expired, used or cancelled link | no entry | as today |
| Actor | every entry above | actor from the gate or the link row, never from the request body | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/accountStore.ts` 145, 189; `twoStepStore.ts` 745, 807, 843; `resetLinkStore.ts` 313; `server/api/handlers.ts` 729 (`resetLinkUse`), 830 (`accountName`), 853 (`accountPassword`).
- Tests: new `server-tests/activity-own-account.test.ts`; existing account, two-step and reset-link tests whose row counts change.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Name and password; two-step; the reset link's use.

**Acceptance Criteria:**
- Supporting 3: → "Password change", "Reset link used", "Recovery codes", "Two-step on / off". Supporting 1: entries for the page.
- Deferred I2 (a reset link used): → "Reset link used". I11 (on, off, renewed): → "Two-step on / off", "Recovery codes". I12 (password changes): → "Password change".

**Deliberate breakages:** appending before the current-password check; naming the account as the actor of a reset link's use; "The unused reset link was cancelled." when none was.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; existing tests pass, changed only where they count rows an entry now adds.
