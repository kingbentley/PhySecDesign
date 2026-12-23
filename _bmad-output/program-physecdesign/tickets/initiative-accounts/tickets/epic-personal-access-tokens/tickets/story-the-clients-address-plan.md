---
ticket: 1
title: 'Story 1.19, spec 1: The client''s address'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
baseline_revision: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
---

> **Touches what the sign-in limits count by, and the self-hosted configuration. Build with an Opus implementer (D-1). Owns criteria 50.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: none; any time before build 7.

## Intent

**Problem:** Self-hosted, the server believes a `CF-Connecting-IP` header that anyone can send, so a limit for an address can be walked around.

**Approach:** Take the connection's own address, which the self-hosted runtime supplies, and believe `X-Forwarded-For` only behind a listed proxy. Builds to D-11.

## Boundaries & Constraints

**Rules of the story (every build):**
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- A token is stored only as its SHA-256 hash, never in clear, and never sent to the installation object.
- Any screen: theme tokens and shared classes and components (standing rules 16 and 17, `site-studio/AGENTS.md`). Shared components carry generic mechanics only and hold no business state; the page owns content, values, errors, busy and focus.
- No Wrangler or Cloudflare call without the product owner's go-ahead.
- Targeted local checks only, never the whole browser suite.
- An `opus` implementer; review subagents on `opus` at medium effort (the product owner's explicit instruction, D-1). The report says which model and effort each review ran on.
- Commit hooks are never skipped. In repository files write "the product owner", never a name.

**Always:**
- `clientAddress.ts` gains one function that answers a request's raw address; `clientAddressKey` and `requestPlace` both use it, and nothing else reads an address header.
- The name `TRUSTED_PROXIES` existing in `env`, also with an empty text or `null`, is what says "self-hosted": from then on `CF-Connecting-IP` is never read. With a string in `request.cf.clientIp`: take the port off (an IPv6 form is looked at first with a probe, since only IPv4 was measured). Without one, or with one that is not an address: not known, never a header. If that address is in `TRUSTED_PROXIES`, walk `X-Forwarded-For` from its last entry and take the first that is not a listed proxy; with none, or an entry that is not an address, the connection's address.
- Without the value (Cloudflare, and the test runtimes): `CF-Connecting-IP`, as today; `X-Forwarded-For` is never read.
- `TRUSTED_PROXIES`: addresses or ranges (`10.1.2.3/32`, `fd00::5/128`) separated by commas. Read once for each value in the Worker's memory; an entry that cannot be read is left out, with one log line then, naming its place in the list. In `config.capnp` it is an empty text with a comment that shows one address (`/32`), and warns that every machine in a range can choose its address, so a range may hold proxies only, and that the line must not be deleted; `wrangler.jsonc` does not have it.
- IPv4-mapped IPv6 addresses equal their IPv4 form, as `addressKey` already does.
- The wrong comments of `brownfield.md` section 7 are corrected.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A change to how an address is grouped or shown.

**Never:**
- Read `HOST_KIND` for this: the value decides texts only.
- Believe a header because it is present.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Cloudflare's header, no list in the configuration | any | the header, as today |
| Self-hosted, no `clientIp` (a Unix socket), forged headers | empty list; a list | not known |
| The value is `null` | forged headers | the connection's address |
| A client inside a listed range | its own `X-Forwarded-For` | believed, as the comment warns |
| Self-hosted, forged headers | empty list | the connection's address |
| Self-hosted, through a listed proxy | `X-Forwarded-For: a, b` | `b`; `a` when `b` is a listed proxy too |
| The same through a proxy not listed | any | the proxy's address |
| Every entry is a listed proxy; an entry is not an address | listed proxy | the connection's address |
| IPv6 connection; IPv4-mapped; a range's first and last address | each | as the rule says |
| An unreadable entry in the list | beside a good one | the good one works; one log line without the value |
| Under the real self-hosted runtime | forged headers, then a listed local proxy | a session shows the right address each time |

## Files in scope

`server/api/clientAddress.ts`, `server/api/handlers.ts` (`requestPlace`, its comment), `server/httpsRedirect.ts` (comment), `server/env.ts`, `deploy/selfhost/config.capnp`, `server-tests/client-address.test.ts`, `server-tests/host-config.test.ts`, new `server-tests/selfhost-address.mjs` (started as `selfhost-email.mjs` is; added to `package.json` and to CI beside it).

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, the new script, and `browser-tests/signin.spec.mjs` in both projects.

**Done:** every row passes; every existing address test passes unchanged. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-1-191dfb`, from `story/1.19` at `d6a947d` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

How the building session reads the points the spec leaves open:

- **The one function** is `clientAddress(request, env)` in `clientAddress.ts`, with `env` required. `clientAddressKey(request, env)` and `requestPlace(request, env)` use it. The existing tests call `clientAddressKey(request)` with one argument and must pass unchanged, so its second parameter may be left out; a forgotten one would believe the header self-hosted, so a test in `client-address.test.ts` reads the files of `server/` as text and fails on a call in the product without `env`, and on any other file that names either address header. `sessionClient` and `recordUse` pass `env` on. `clientAddress.ts` takes a narrow type (`{ TRUSTED_PROXIES?: string | null }`), and `Env` gains that field with a comment in the style of its neighbours.
- **Self-hosted** is `"TRUSTED_PROXIES" in env`, nothing else. A value that is not a string is an empty list.
- **The connection's address:** `request.cf.clientIp`, text only. Take off a port from `a.b.c.d:port` and `[v6]:port`; accept a bare IPv4 address, and a bare IPv6 one only if the probe shows the runtime writes it so. Everything else (`unix:…`) is not known.
- **Probe first:** a throwaway Worker under the repository's `workerd`, in a temporary folder outside the repository, over `[::1]` and, if it can be had, an IPv4 client on a dual-stack socket and a Unix socket. Record in the report exactly what `request.cf` held. If a form differs from the above, follow what was seen.
- **Matching the list:** both sides are parsed to numbers, never compared as text. An IPv4-mapped address is its IPv4 address. A range whose own address is mapped, with a prefix of 96 or more, is the IPv4 range of prefix less 96; any other IPv6 range matches IPv6 addresses only, so `::/0` never takes in IPv4. The prefix is plain decimal digits, 0 to 32 or 0 to 128. An address with bits set after the prefix is read as its range. A zone (`%`) in a list entry makes it unreadable. A bare address is that one address.
- **The list is read** into one module-level slot, kept with its text, read again only when the text differs. White space around entries is dropped. A blank list has no entries and logs nothing; a blank entry between commas, or after the last one, is unreadable. Each unreadable entry gives one line, `console.error(JSON.stringify({ event: "trusted_proxy_unreadable", entry: ‹place, from 1› }))`, never the value.
- **`X-Forwarded-For`** is split at commas and trimmed; a blank entry is not an address; an entry with a port is not one either. The walk stops at the first entry that is not a listed proxy, so what stands before it is never looked at.
- **How an address is shown does not change** (Ask First): the function answers the address it found, and `addressKey` and `canonicalAddress` treat it as today. If the probe shows that the runtime gives IPv4 clients as mapped addresses, report it and change nothing.
- **`config.capnp`** gains `(name = "TRUSTED_PROXIES", text = "")` with its comment. `host-config.test.ts`'s check that `HOST_KIND` is the one binding with a text has to widen to the two; the other checks there stay, and one is added that `wrangler.jsonc` does not name `TRUSTED_PROXIES`, in a comment or otherwise.
- **`selfhost-address.mjs`** starts `workerd` on a temporary copy of `config.capnp` as `selfhost-email.mjs` does, with its cleaning up, its rule that nothing secret is printed and its fixed-word failures. It imports nothing from that file, which runs when imported, and that file is not changed. Rows: as delivered, a session made with forged `CF-Connecting-IP` and `X-Forwarded-For` shows the connection's address; with `127.0.0.2/32` listed and a small forwarding proxy in the script that connects from `127.0.0.2` and appends its client's address, a client that connects from `127.0.0.3` and sends its own forged headers shows `127.0.0.3`; the same client going to the server directly, with the same list and headers, shows `127.0.0.3`, not what it forged; the same proxy while not listed shows `127.0.0.2`; over `[::1]` the session shows `::1`, skipped with a printed line only where the machine has no IPv6 loopback. Script name `smoke:selfhost-address`; a CI step after "Self-hosted email check" with its own `timeout-minutes`.
- **Comments to correct** (`brownfield.md` section 7): `clientAddress.ts` (head, and the one above `SESSION_CITY_MAX`), `handlers.ts` (`requestPlace`), `httpsRedirect.ts`.

Rules for this build: nothing made up as a password, code, key or cookie is printed, also not by a failing check. No Wrangler deploy or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Run every command in the foreground. Write the new tests first and see them fail. Report a contradiction or a gap instead of filling it.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus` (it reported Opus 5.5; no effort named); the three reviewers on `opus` at medium effort, as asked (they reported Opus 5.5 and could not see their effort). `sprint-status.yaml` and `deferred-work.md` were not changed.

**What the probe saw** (as the implementer reported; workerd 1.20261117.1 on Windows; `request.cf` held only `clientIp`, also with forged headers):

| Connection | `clientIp` |
|---|---|
| IPv4 | `127.0.0.1:56870` |
| IPv6 | `[::1]:60714` |
| IPv4 client on a dual-stack `*` socket | `[::ffff:127.0.0.1]:60717` |
| Link-local IPv6 | the address with its zone, `[fe80::…%15]:57993` |

A bare IPv6 address was never seen, so it counts as not known. A Unix socket cannot be tried on Windows: that row rests on unit tests with assumed forms.

- **Tests first:** 17 new tests seen failing before the code (the implementer's report). The new script fails with the old behaviour patched into the bundle, its limit row too.
- **Earlier tests changed:** `host-config.test.ts`, the check that `HOST_KIND` is the one binding with a text now expects two, since `TRUSTED_PROXIES` is the second. In `client-address.test.ts` the earlier tests are unchanged; only the imports grew.
- **Added in the review:** the script also makes 20 failed sign-ins with changing forged headers and sees the limit hold for that address and no other.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,488 passed; `npm run test:server` 102 files, 2,082 passed; `npm run build` passed; `npm run smoke:selfhost`, `smoke:selfhost-email` and `smoke:selfhost-address` passed; `browser-tests/signin.spec.mjs` 30 passed in `chromium` and 30 in `webkit-iphone`.

**Not shown:** Linux and CI (the new step has never run there); Cloudflare; a real web server as the proxy; Docker's network; a Unix socket. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 20 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, E2: a configuration without the `TRUSTED_PROXIES` line believes the forged header, silently | medium | Not changed: the spec rules that presence alone decides, and forbids reading `HOST_KIND`. No installation in real use exists. Question 1 |
| B2, E1: an IPv4 client on a dual-stack socket, or a mapped forwarded address, is shown as `::ffff:c000:201` but counted as IPv4 | low | Not changed: how an address is shown is under Ask First. The delivered configuration listens on IPv4 only. Question 2 |
| B3: the comment of `canonicalAddress` gives a reason that no longer holds | low | Fixed |
| B4: nothing says what a listed proxy must send; nothing is logged when it sends nothing usable | medium | Comment in `config.capnp` fixed; no log line, since the spec rules the fallback and names one log line only |
| B5, V3: behind a proxy that is not listed everybody shares one address; the comment does not say so | medium | Comment fixed; the behaviour is the matrix's and D-11's accepted cost |
| B6, E6: `README.md` names neither the new command nor `TRUSTED_PROXIES` | low | Not changed: outside the files in scope. Question 3 |
| B7, E3: the source check misses a call with arguments nested two deep, or a function passed on | medium | Fixed: every use must be a call the check can read. An import under another name is still not seen |
| B8, V1: nothing shows at run time that the limit counts by the right address | medium | Fixed: the script's limit row |
| B9: repeated header lines and a chain of proxies not tried under workerd | low | Unit case for repeated lines added; the chain stays with the unit tests |
| B10, E4: the script fails with an unclear error where 127.0.0.2 and 127.0.0.3 are missing (macOS) | low | Rejected: it fails, it does not mislead, and neither CI nor the workstation is macOS |
| B11: the script repeats helpers of `selfhost-email.mjs` | low | Left: that file was not to change. For `deferred-work.md`, if the orchestrator wants it |
| E5, V2: `deploy/selfhost/smoke.mjs` (16, 34, 606) has comments that are now wrong; so has `server-tests/account-routes.test.ts` (27), found by the implementer | low | Left: outside the files in scope, comments only. For a later build of this story |

**Questions for the product owner:**

1. Should the server log one line when it runs self-hosted without the `TRUSTED_PROXIES` line? It would need a sign of self-hosting other than that line, for example the runtime's `clientIp`.
2. Should an IPv4 client that arrives in the mapped form be shown as plain IPv4?
3. D-11 says that the README warns of listing whole networks; this spec leaves the README out. Which build writes it?

## The orchestrator's verdicts (2026-12-19)

Checked: the report, the diff of `clientAddress.ts` and `config.capnp` read in full, the other files by their summary. The checks were the building session's, on the tree that was merged; they were not run again. Accepted.

- **Question 1** (a log line when self-hosted without the `TRUSTED_PROXIES` line): put to the product owner with the recommendation yes; if ruled so, build 7 adds it, since it is the next build that reads addresses.
- **Question 2** (an IPv4 client in the mapped form shown as plain IPv4): put to the product owner, since it changes what a page shows; recommended yes, also in build 7.
- **Question 3** (the README's warning): build 14, whose README section `wording.md` already describes with `TRUSTED_PROXIES` and the warning. Claude, accepted on the product owner's instruction.
- The comment in `config.capnp` on an unlisted proxy and on what a listed proxy must send: read and accepted as written; it states D-11's accepted cost and nothing new. Its sentence "Do not delete this line" stands whatever question 1's answer.
- `clientAddressKey`'s optional `env`: build 7 makes it required and changes the three lines of the earlier test. Until then the source check guards it.
- The out-of-date comments in `deploy/selfhost/smoke.mjs` and `server-tests/account-routes.test.ts`: build 14 corrects them.
- The helpers repeated between `selfhost-address.mjs` and `selfhost-email.mjs` (B11): for story 2.24, which gathers the self-hosted checks; entered in `deferred-work.md` when the story is done.
- macOS without 127.0.0.2 and 127.0.0.3 (B10): accepted as a limit, as for story 1.18's check.
- Not shown, carried to the evidence build: Linux and CI (the new step first runs with the pull request), a real web server as the proxy, Docker's network, a Unix socket. The fixes after the review had no second review.
