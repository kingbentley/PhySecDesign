---
ticket: 1
title: "Story 1.13, spec 1: The recovery command"
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'dispatch'
baseline_revision: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md'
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
- [x] Tests first, run failing.
- [x] Script, package script, README section.

**Acceptance Criteria:**
- Criterion 1: → "Issue", "Put fails", "No email", "No name", "Not an installation", "Argument forms", "Header lines", README. Supporting criterion 11: → "Generator only here". Criterion 2: → "Issue", "Secrets kept out". Criterion 12: → "Expiry". Criterion 13: → "Code form".
- Supporting criterion 6: → "Twice".

**Deliberate breakages:** printing before the put; putting the code instead of its hash; an expiry of 24 hours; passing the value as an argument.

## Verification

`npm run typecheck`, `npm test`. No server or browser file.

## Done looks like

The matrix passes with a Wrangler stand-in; `deploy-cloudflare.test.mjs` still passes; the README section reads as D-15.

## Build Record

Built 2026-12-07 with `bmad-build` on branch `claude/story-1-13-build-1-1d2aef` (cut from `story/1.13` at `60f2074`). Implementation by a subagent on `opus` (the session's model); review layers on `opus` at medium effort (Kevin's instruction). No real Wrangler or Cloudflare call was made: every test uses a stand-in `spawn`.

- **PowerShell check (review E8).** Windows PowerShell 5.1.26100.9818 (`powershell.exe -NoProfile`), whose `npm` resolves to `C:\Program Files\nodejs\npm.ps1`. A scratch package outside the repository had `"recover:cloudflare": "node probe.mjs"`, where `probe.mjs` imported the real `parseRecoverArgs` and printed only the arguments it received and the parse result, so no Wrangler call could be made. `npm run recover:cloudflare -- --email ‹test address› --name ‹test worker›` (a `.invalid` address and a made-up Worker name) delivered `--email` and `--name` and their values intact, and the parse result named both; `--email=… --name=… --url …` did too. The `--` is not lost, so the README gives the plain form. The implementation subagent saw the same under PowerShell 7.6.10. The real `npm run recover:cloudflare -- --email ‹test address›` (no `--name`) under `powershell.exe` printed the header and the usage line and exited 1, with no Wrangler call. Not run on any other machine.
- **Checks after the review's patches** (in `site-studio/`, one at a time): `npm ci` passed (before the build); `npm run typecheck` passed; `npm test` 714 of 714 (41 in `recover-administrator.test.mjs`, `deploy-cloudflare.test.mjs` unchanged and passing), its output scanned and holding no code- or hash-shaped string; `npm run build` passed. `npm run test:server` and browser tests not run: nothing they cover changed. Every matrix row is covered by a test that ran and passed.
- **Deliberate breakages.** Each was tried on a temporary copy of the script and caught by the tests: printing before the put (3 failures), putting the code instead of its hash (9), a 24-hour expiry (2), the value as an argument (2).
- **Imports.** The script reaches `wranglerSpawn` and `childEnvironment` through `runWrangler` and `createWranglerActions` (which apply both) rather than importing them by name; the tests assert each child's command and arguments equal `wranglerSpawn`'s and its environment equals `childEnvironment(env)`. `deploy-cloudflare.mjs` is unchanged: every name used was already exported.
- **Expiry format.** `wording.md` fixes no format for the command's times; the expiry prints as `YYYY-MM-DD HH:MM`, local time and UTC.
- **Tests first.** Written alongside the script rather than run failing first (only the README test failed first); the deliberate breakages stand in for the failing run.
- **README.** Describes `/recover` and its effects, which specs 2 to 4 build; the section is accurate once the story is whole. One sentence beyond D-15's list (only an active administrator can be recovered; D-7, wording's `admin_recovery_account_unusable`) and one restating D-12 are kept as accurate.

## Review Triage Log

Layers: Blind Hunter, Edge Case Hunter, Verification Gap, each on `opus` at medium effort. None skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | Edge | `--name` with surrounding spaces or a leading `-` reaches Wrangler | low | `parseRecoverArgs` checked only `value.trim() === ""`; `" w "` went to `--name " w "` and ended in the misleading "not an installation" line | patch (with 11) |
| 2 | Edge | `--url` under a path loses the path | false | The app is served from the origin's root (`/recover`, `/api/v1/…`); keeping only the origin is correct, and a pasted page address is mapped to the right place | rejected |
| 3 | Edge | A stalled Wrangler hangs the command | low | `runWrangler` has no timeout, the deploy command's shared behaviour; the operator sees the run and can stop it, and a hung put is the same as a failed one (run again). The fix adds a timeout path | rejected |
| 4 | Edge | A throw from `print` after the code line makes `main` print "no code is shown" | low | `main`'s catch-all printed the put-failed line for any throw | patch (with 13) |
| 5 | Gap | The local expiry is checked only against `formatTime` itself | low | Both expiry assertions computed the expected local part with the function under test | patch |
| 6 | Gap | `main` and the run-directly guard are never run by a test | low | No test started the script as a process | patch (a child-process test with no arguments; filed as defer, patched because it is one test) |
| 7 | Blind | The PowerShell check is not recorded | low | The record was not yet written; it is in Build Record above. The README test's `npm(\.cmd)?` accepted an unverified form | patch (README test exact) |
| 8 | Blind | The README describes a page that does not exist yet | low | True until specs 2 to 4; the story merges whole, so the README is accurate when it reaches `main`. The fix (holding or marking the section) would be undone by spec 4 | rejected |
| 9 | Blind | The README lists no prerequisites | false | The README's "Run locally" and deploy paragraphs give `npm ci` and `npx wrangler login`; the section says it is run by anyone signed in to Wrangler, and the frozen "not an installation" line already says "could not be checked" | rejected |
| 10 | Blind | `recoveryCodeHash`'s copied normalisation is not pinned to `normaliseSetupCode` | low | Only ASCII input was compared | patch (table test) |
| 11 | Blind | `--name` is not trimmed | low | Same defect as 1 | patch (with 1) |
| 12 | Blind | `--url` loses its path | false | As 2 | rejected |
| 13 | Blind | A failure before the put prints "may or may not have been stored" | low | Same defect as 4: `main`'s catch-all | patch (with 4) |
| 14 | Blind | The script's imports differ from the spec's list and duplicate `createWranglerActions` | low | `createRecoverActions` copied `createWranglerActions`'s `listSecrets` and `putSecret` (Code Map 725–739); `wranglerSpawn` and `childEnvironment` are applied through `runWrangler` | patch (reuse `createWranglerActions`) |
| 15 | Blind | Wrangler's stdio wiring is not asserted | low | `options.stdio` was recorded but never checked | patch |
| 16 | Blind | The run-directly guard fails through a symlink or junction | low | The guard is the deploy command's; it ran correctly from this worktree under `powershell.exe` (usage line, exit 1). The fix (real paths on both sides) adds complexity for a rare start; the child-process test of 6 covers the guard here | rejected |
