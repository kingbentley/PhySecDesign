---
title: "Story 1.13, spec 1: The recovery command"
type: 'feature'
created: '2026-12-07'
status: 'draft'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/wording.md'
---

> Builds to D-1, D-2, D-3 (the secret's content), D-10, D-15 as ruled. Owns criteria 1, 2, 12 and 13. **Draft, awaiting rulings: not ready for `bmad-build` until the spec is frozen.**

## Intent

**Problem:** Nothing lets the person who controls the Cloudflare account give a locked-out administrator a way back in.

**Approach:** A Node script beside the deploy command, reusing its Wrangler plumbing, that makes the code locally, puts only `{ v, email, codeHash, expiresAt }` as `ADMIN_RECOVERY`, and prints the code only after the put succeeds (D-1).

## Boundaries & Constraints

**Always:**
- `scripts/recover-administrator.mjs`, exporting its pieces for tests as the deploy command does; `package.json` gains `"recover:cloudflare": "node scripts/recover-administrator.mjs"` (no build).
- Arguments: `--email <address>` (required), `--name <worker>`, `--url <https address>` (only to print the page's address; never fetched). Unknown arguments refused with the usage line.
- Imports `wranglerSpawn`, `runWrangler`, `childEnvironment`, `SETUP_CODE_ALPHABET` and `SETUP_CODE_LENGTH` from `deploy-cloudflare.mjs` without changing its behaviour (export only if not already exported).
- Email: trimmed and checked by a copy of `shared/setup.ts`'s `normaliseEmail` and `isLightlyValidEmail`; a unit test imports both and pins them equal on a table of inputs.
- Code: `SETUP_CODE_LENGTH` (24) symbols, one random byte each, `byte & 31`; printed in six groups of four joined by dashes; `codeHash` = SHA-256 hex of the code without dashes, upper case (the normalised form `normaliseSetupCode` gives).
- Secret value: exactly `JSON.stringify({ v: 1, email, codeHash, expiresAt })`, `expiresAt` = the clock reading taken just before the put plus 3,600,000 ms; on Wrangler's standard input only, `wrangler secret put ADMIN_RECOVERY [--name <worker>]`.
- Output in `wording.md`'s order; the code only after an exit-0 put; on failure no code and exit 1. The code is in no argument, environment variable, file or log; the child's environment is `childEnvironment(process.env)`.
- README section "When the only administrator is locked out" (D-15), placeholders only.

**Ask First:** running Wrangler for real; any change to `deploy-cloudflare.mjs` beyond exports.

**Never:** server, shared or page files (spec 2 writes the parser); a Cloudflare call; printing a code before the put.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Issue | `--email` valid; stand-in put exits 0; fixed clock and random bytes | stdin holds the JSON with four keys; `codeHash` matches the printed code; lines in order; exit 0 | N/A |
| Expiry | fixed clock T | `expiresAt` = T + 3,600,000; printed local and UTC | N/A |
| Code form | 24 random bytes | 24 symbols of the alphabet, six groups of four | N/A |
| Put fails | stand-in exits 1 | no code printed; the put-failed line; exit 1 | N/A |
| No email | missing or invalid | usage line; Wrangler not called; exit 1 | N/A |
| Name | `--name w` | `--name w` passed to Wrangler | N/A |
| URL | `--url https://x` | "Open https://x/recover"; without it the general line | N/A |
| Secrets kept out | any run | the code absent from Wrangler's argv and env | N/A |
| Email copy pinned | the shared table | script and `shared/setup.ts` agree | N/A |
| Twice | two runs | two different codes and hashes; the later expiry larger | N/A |

## Code Map

- `scripts/deploy-cloudflare.mjs` 65–67, 266, 275, 679, 693, 725–739; `tests/deploy-cloudflare.test.mjs` (stand-in patterns).
- `shared/setup.ts` 88 (`emailField`), `normaliseSetupCode`; `site-studio/README.md` 62–93; `package.json` 19.
- New: `scripts/recover-administrator.mjs`, `tests/recover-administrator.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Script, package script, README section.

**Acceptance Criteria:**
- Criterion 1: → "Issue", "Put fails", "No email", README. Criterion 2: → "Issue", "Secrets kept out". Criterion 12: → "Expiry". Criterion 13: → "Code form".
- Supporting criterion 6: → "Twice".

**Deliberate breakages:** printing before the put; putting the code instead of its hash; an expiry of 24 hours; passing the value as an argument.

## Verification

`npm run typecheck`, `npm test`. No server or browser file.

## Done looks like

The matrix passes with a Wrangler stand-in; `deploy-cloudflare.test.mjs` still passes; the README section reads as D-15.
