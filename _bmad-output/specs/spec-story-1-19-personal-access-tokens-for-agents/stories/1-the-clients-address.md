---
title: 'Story 1.19, spec 1: The client''s address'
type: 'feature'
created: '2026-12-19'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/wording.md'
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

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, the new script, and `browser-tests/signin.spec.mjs` in both projects.

**Done:** every row passes; every existing address test passes unchanged. Each change to an earlier test is listed in the build record with its reason.
