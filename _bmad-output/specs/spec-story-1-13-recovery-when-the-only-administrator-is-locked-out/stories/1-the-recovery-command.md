---
title: "Story 1.13, spec 1: The recovery command"
type: 'feature'
created: '2026-12-07'
status: 'ready-for-dev'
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

> Builds to D-1, D-2, D-3 (the secret's content), D-10, D-15 as ruled. Owns criteria 1, 2, 12 and 13. Kevin's decisions built here: D-1, D-3. **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing lets the person who controls the Cloudflare account give a locked-out administrator a way back in.

**Approach:** A Node script beside the deploy command, reusing its Wrangler plumbing, that makes the code locally, puts only `{ v, email, codeHash, expiresAt }` as `ADMIN_RECOVERY`, and prints the code only after the put succeeds (D-1).

## Boundaries & Constraints

**Always:**
- `scripts/recover-administrator.mjs`, exporting its pieces for tests as the deploy command does; `package.json` gains `"recover:cloudflare": "node scripts/recover-administrator.mjs"` (no build).
- Arguments: `--email <address>` and `--name <worker>` (both required), `--url <https address>` (only to print the page's address; never fetched); `--x=v` and `--x v` both accepted; a repeated, empty or unknown option refused with the usage line (D-1).
- Before anything is generated: `wrangler secret list --name <worker> --format json`, parsed with `parseSecretList`; unless it succeeds and lists `DEPLOYMENT_KEY`, stop with no code and exit 1 (D-1).
- Imports `wranglerSpawn`, `runWrangler`, `childEnvironment`, `parseSecretList`, `SETUP_CODE_ALPHABET` and `SETUP_CODE_LENGTH` from `deploy-cloudflare.mjs` without changing its behaviour (export only if not already exported).
- Email: trimmed and checked by a copy of `shared/setup.ts`'s `normaliseEmail` and `isLightlyValidEmail`; a unit test imports both and pins them equal on a table of inputs.
- Code: `SETUP_CODE_LENGTH` (24) symbols, one random byte each, `byte & 31`; printed in six groups of four joined by dashes; `codeHash` = SHA-256 hex of the code without dashes, upper case (the normalised form `normaliseSetupCode` gives).
- Secret value: exactly `JSON.stringify({ v: 1, email, codeHash, expiresAt })`, `expiresAt` = the clock reading taken just before the put (the issue instant) plus 3,600,000 ms; on Wrangler's standard input only, `wrangler secret put ADMIN_RECOVERY --name <worker>`.
- Output in `wording.md`'s order; the code only after an exit-0 put; on failure no code and exit 1. The code is in no argument, environment variable, file or log; the child's environment is `childEnvironment(process.env)`.
- README section "When the only administrator is locked out" (D-15), placeholders only.

**Ask First:** running Wrangler for real; any change to `deploy-cloudflare.mjs` beyond exports.

**PowerShell check (required, review E8):** before the README is written, the build session runs the command's argument parsing under Windows PowerShell (`powershell.exe`, the `npm` shim it resolves) with the README's exact form, `npm run recover:cloudflare -- --email ‹test address› --name ‹test worker›`, with Wrangler replaced so that no Wrangler call is made (for example an environment switch the unit tests already use, or stopping right after parsing), and records in the build record whether `--email` and `--name` reached the script. If the `--` is lost, the README gives the form that works there (for example `npm.cmd run …` or a quoted `'--'`), checked the same way. No real address, secret or code is used.

**Never:** server, shared or page files (spec 2 writes the parser); a Cloudflare call; printing a code before the put.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Issue | `--email` valid; stand-in put exits 0; fixed clock and random bytes | stdin holds the JSON with four keys; `codeHash` matches the printed code; lines in order; exit 0 | N/A |
| Expiry | fixed clock T | `expiresAt` = T + 3,600,000; printed local and UTC | N/A |
| Code form | 24 random bytes | 24 symbols of the alphabet, six groups of four | N/A |
| Put fails | stand-in exits 1 | no code printed; the put-failed line; exit 1 | N/A |
| No email | missing or invalid | usage line; Wrangler not called; exit 1 | N/A |
| Name | `--name w` | `--name w` passed to list and put; the Worker named in the "Making" line | N/A |
| No name | `--name` missing or empty | usage line; Wrangler not called; exit 1 | N/A |
| Argument forms | `--email=x`; `--email x`; repeated `--email`; `--email` with no value before `--name`; unknown `--foo` | first two accepted; the rest the usage line, exit 1 | N/A |
| Not an installation | list fails, or lists no `DEPLOYMENT_KEY` | its line; no code generated or put; exit 1 | N/A |
| Header lines | any run | the one-at-a-time line first, then "Making …" with email and Worker | N/A |
| Generator only here | source of `server/`, `shared/`, `src/` | does not import the script (spec 3's sweep covers it; here the script exports the generator for tests only) | N/A |
| URL | `--url https://x` | "Open https://x/recover"; without it the general line | N/A |
| Secrets kept out | any run | the code absent from Wrangler's argv and env | N/A |
| Email copy pinned | the shared table | script and `shared/setup.ts` agree | N/A |
| Twice | two runs | two different codes and hashes; the later expiry larger | N/A |

</frozen-after-approval>

## Code Map

- `scripts/deploy-cloudflare.mjs` 65–67, 266, 275, 679, 693, 725–739; `tests/deploy-cloudflare.test.mjs` (stand-in patterns).
- `shared/setup.ts` 88 (`emailField`), `normaliseSetupCode`; `site-studio/README.md` 62–93; `package.json` 19.
- New: `scripts/recover-administrator.mjs`, `tests/recover-administrator.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Script, package script, README section.

**Acceptance Criteria:**
- Criterion 1: → "Issue", "Put fails", "No email", "No name", "Not an installation", "Argument forms", "Header lines", README. Supporting criterion 11: → "Generator only here". Criterion 2: → "Issue", "Secrets kept out". Criterion 12: → "Expiry". Criterion 13: → "Code form".
- Supporting criterion 6: → "Twice".

**Deliberate breakages:** printing before the put; putting the code instead of its hash; an expiry of 24 hours; passing the value as an argument.

## Verification

`npm run typecheck`, `npm test`. No server or browser file.

## Done looks like

The matrix passes with a Wrangler stand-in; `deploy-cloudflare.test.mjs` still passes; the README section reads as D-15.
