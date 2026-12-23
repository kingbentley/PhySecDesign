---
ticket: 3
title: "Story 1.14, spec 3: Own account, two-step and reset link events"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md'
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
- [x] Tests first, run failing.
- [x] Name and password; two-step; the reset link's use.

**Acceptance Criteria:**
- Supporting 3: → "Password change", "Reset link used", "Recovery codes", "Two-step on / off". Supporting 1: entries for the page.
- Deferred I2 (a reset link used): → "Reset link used". I11 (on, off, renewed): → "Two-step on / off", "Recovery codes". I12 (password changes): → "Password change".

**Deliberate breakages:** appending before the current-password check; naming the account as the actor of a reset link's use; "The unused reset link was cancelled." when none was.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; existing tests pass, changed only where they count rows an entry now adds.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-3-7c00de` (cut from `story/1.14` at `5e232b0`, spec 2b merged). Implementation by a subagent on `opus` (the session's model); the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `5e232b0` and holds `site-studio/` only.

- **What was built.**
  - `AccountStore.changeName` reads the account's row in its step; the update answers whether it changed a row, and only a real change appends `name_changed`: the account acting under the name it had, no subject, no `viaAdministration`, the old and new names. The same name writes nothing.
  - `AccountStore.changePassword` appends `password_changed` after every refusal, its detail from what the step did: `sessionsEnded` from `endOthersAndRotate`'s count, `resetLinkCancelled` from `cancelForAccount`'s count.
  - `TwoStepStore` gains a private `recordOwn`; `confirmTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` append `two_step_on`, `two_step_off` and `recovery_codes_renewed`, the actor from the gate's decision in that step.
  - `ResetLinkStore.use` appends `password_reset`: actor `link_holder`, subject the account as the link row names it, the issuer's name stored at issue, the network address. `useResetLinkInput` takes `address` as optional, defaulting to `unknown`, as spec 2 did for `completeSignIn`; the handler `resetLinkUse` sends `clientAddressKey(request)`. `Installation.ts` passes the input whole and needed no change.
  - Every append is inside its step's `transactionSync`, at its deciding clock. `shared/activity.ts` and `activityLog.ts` were not changed.
- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 885 of 885; `npm run test:server` 1,321 of 1,321 in 78 files (`activity-own-account.test.ts` 16); `npm run build` passed (the usual chunk-size warning). No browser test: nothing under `src/` changed. Every matrix row is covered by a named test that ran and passed.
- **Matrix rows and their tests** (`activity-own-account.test.ts`):
  - Own name: "Own name: a change writes one name_changed entry …; the same name again writes nothing".
  - Password change: "Password change: with another session live and a reset link live …".
  - Password change, alone: "Password change, alone …"; also "Password change, a link and no other session …" (the other detail variants, and an already cancelled link not counted).
  - Wrong current password: "Wrong current password: refused account_password_wrong, writing no entry".
  - Recovery codes: "Recovery codes: renewing writes one recovery_codes_renewed entry …; a wrong code writes none".
  - Two-step on / off: "Two-step on / off …" (a wrong confirming code and a wrong turn-off password each write nothing).
  - Reset link used (I2): "Reset link used (I2) …", "Reset link used without a client address …", "Reset link used with no address in the object's input (an older Worker)".
  - Reset link refused: "Reset link refused: a used, a cancelled and an expired link each write no entry".
  - Actor: "Actor: the entry's actor is the session's account; a body naming another account is refused, writing nothing"; every entry test asserts the actor from the gate or the link row.
  - D-1 rollbacks: four "Rollback (D-1)" tests (name; password; two-step confirm, renew and turn-off; reset link use).
  - No password, stored hash, link secret, its hash, link id, two-step secret, confirming code or recovery code in any stored column of either log table: "Password change: with another session live …", "Two-step on / off", "Recovery codes", "Reset link used (I2)".
- **Tests first.** The implementing subagent ran the new tests before the store changes (14 of 15 failed). The orchestrating session repeated it with the four server files put back to `5e232b0`: 14 of 15 failed; the one that passed checks only that a wrong current password writes nothing. The files were restored.
- **Deliberate breakages,** each planted by the orchestrating session, run against `activity-own-account.test.ts`, then restored and checksums compared:
  - Appending `password_changed` before the current-password check, in a committed step after the ticket's consumption: "Wrong current password" and "Password change: with another session live …" failed. (An append inside the deciding transaction before the check is rolled back by the refusal's throw, so it is not a reachable breakage there.)
  - Naming the account as the actor of a reset link's use: "Reset link used (I2)" failed.
  - "The unused reset link was cancelled." when none was: "Password change, alone" and "Password change, a link and no other session" failed.
- **Older tests:** none changed. No existing account, two-step or reset-link test counts the rows these entries add; they all pass.
- **Cross-version input.** A new Worker sending `address` to an object still on older code during a deploy is refused by the older strict schema; spec 2's review deferred that exposure to Epic 9 (`deferred-work.md`), and no second entry is added.

## Review Triage Log

Layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), each on `opus` at medium effort. None was skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| V1 | Gap | No test reaches the store's `address ?? unknown` fallback; the handler always sends a key | low (pre-verified) | `clientAddressKey` answers `unknown` itself, so the handler test never omits `address` | patch: a use through `callObject` with no `address` asserts `unknown` |
| B1, E1 | Blind, Edge | A new Worker sending `address` to an older object is refused by its strict schema during a deploy | false (for this spec) | The exposure spec 2's review deferred to Epic 9 in `deferred-work.md` | rejected (already deferred) |
| B2 | Blind | The old one-line JSDoc stays stacked above `useResetLinkInput`'s new one | low | `resetLinkStore.ts` | patch: old line deleted |
| B3 | Blind | `changeName` takes the actor's name from the row, the others from the gate | false | The gate reads the account's name in the same deciding step (`gate.ts`, D-8), so both are the stored name at that step | rejected |
| B4 | Blind | No test of a password or two-step change after a rename | false | As B3: the name is read in the step, so no drift is possible | rejected |
| B5 | Blind | Refusals of turn-on and turn-off not shown to write nothing; `changePassword`'s integrity refusals untested | low | The appends follow every throw in one `transactionSync`, and the D-1 tests show a throw undoes the step | patch: a wrong confirming code and a wrong turn-off password each leave the log unchanged; the integrity refusals rejected (covered by the transaction's rollback) |
| B6, E3 | Blind, Edge | The turn-on rollback accepts any thrown error | low | `toBeInstanceOf(Error)` | patch: asserts the confirm's 500 `internal_error` |
| B7 | Blind | The turn-off rollback checks only the two-step table | low | Turn-off also deletes recovery codes | patch: recovery codes compared with `codesBefore` |
| B8 | Blind | The header says every row runs through the routes; the expired case calls the store | low | Test file header | patch: header names the two store-level cases |
| B9 | Blind | No test passes a non-null `via` | false | No path makes a non-null `via` before story 1.19; the gate sets `via: null` for a person | rejected |
| B10 | Blind | Log table names and scrypt parameters are literals in the test | false | The earlier activity tests name the tables the same way; `newHash` is a random stand-in nothing checks against settings | rejected |
| B11 | Blind | The spec file's change is not in the reviewed diff | false | The reviewed diff is `site-studio/` only by instruction; the spec's state is recorded here | rejected |
| B12 | Blind | `twoStepStore.ts` and `resetLinkStore.ts` gain no header line | false | Both already say beside the import that the store records its entries through the log (specs 2 to 3b) | rejected |
| E2 | Edge | An `address` of 65 to 100 characters, or `many`, fails the log write | false | The only caller passes `clientAddressKey`: an IPv4 address, an IPv6 /64 or `unknown` (spec 2's E2) | rejected |

Patched 6 (V1, B2, B5 in part, B6 with E3, B7, B8). Nothing deferred.
