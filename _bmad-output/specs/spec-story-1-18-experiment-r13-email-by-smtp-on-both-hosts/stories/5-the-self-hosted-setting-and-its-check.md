---
title: 'Story 1.18, spec 5: The self-hosted setting and its standing check'
type: 'feature'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches what the server may reach: build with an Opus implementer. Owns criteria 4, 5, 14 and 15.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> May go ahead of build 4 (D-22).

## Intent

**Problem:** A private mail server cannot be used, and no check covers self-hosted email.

**Approach:** A documented, commented block in `config.capnp` and a script that proves it on the built bundle. Builds to D-16, D-20.

## Boundaries & Constraints

**Always:**
- `config.capnp`: two marked, commented pieces, the network service and the `globalOutbound` line, with a placeholder address and certificate file. The active text stays as delivered; `host-config.test.ts` asserts that no network is active and that the block keeps `trustBrowserCas = true`.
- `server-tests/selfhost-email.mjs` follows `smoke.mjs`: the built bundle, a temporary copy of the configuration beside the original, secrets made at run time, `workerd`'s output held in memory and never echoed. It uncomments the block by its markers and fills in `127.0.0.1/32` and the run's authority. It fails if the markers are missing.
- The HTTP cases use the same temporary configuration with the block filled in, since the delivered network refuses the stand-in's loopback address too, and add `EMAIL_STAND_IN`. The script stays outside `deploy/`.
- The settings read answers `selfhost`.
- `npm run smoke:selfhost-email`, and a CI step after "Self-hosted smoke test". It also runs on Windows.
- README: the section `wording.md` describes.
- The private server is on a loopback address, which the runtime treats as private. If CI's Linux runner has another private address of its own, use that one too and record it; do not require it.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Open the default network.
- Print `workerd`'s output or a secret, also on failure.
- Commit a certificate or a key.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| As delivered (5) | the private server, both forms | `not_reached`; the server saw no connection; the log says the address is not allowed |
| With the block (4, 14) | the same | the message arrives, signed in |
| The block without the certificate | only the address | `secure_failed`; the log names the unknown issuer |
| The log holds the reason (15) | with the block: a certificate for another name, and one of a second authority; both forms | `secure_failed`; the log holds "NotValidForName" and "UnknownIssuer" and nothing of the password, user or link |
| The narrow address | the block for `127.0.0.1/32`, a server on `127.0.0.2` | `not_reached` |
| HTTP service | "Forgot password"; again with a stop between request and send | the stand-in receives the message (1.17's evidence C7) |
| SMTP job | "Forgot password" through the private server, with a stop between request and send | arrives once |

## Code Map

`deploy/selfhost/config.capnp`, new `server-tests/selfhost-email.mjs`, `server-tests/host-config.test.ts`, `package.json`, `.github/workflows/test.yml`, `site-studio/README.md`. Starting point: story 1.17's one-off run, described in its `evidence.md`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, `npm run smoke:selfhost-email`.

**Done:** every row passes here; the CI step is seen to pass once the story's pull request exists, and build 8 says if it has not been seen. Each change to an earlier test is listed in the build record with its reason.
