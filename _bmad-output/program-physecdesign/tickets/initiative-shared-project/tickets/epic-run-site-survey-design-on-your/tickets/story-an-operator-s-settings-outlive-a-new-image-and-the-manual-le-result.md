---
title: "An operator's settings outlive a new image, and the manual leads to a working server"
ticket: 4
status: built
interactive: false
review: "medium, both passes by the builder (no agent could be started); a separate review by a fresh agent is owed; the orchestrator's walk (E21-REQ-58) is open"
baseline_revision: "00facb70ff10d6311e8653a44e8ed83bc7897966"
---

# An operator's settings outlive a new image, and the manual leads to a working server: result

Paths are under `site-studio/` unless they begin with `docs/` or `_bmad-output/`. `PRIVATE_MAIL_SERVER` in `.env` lets the application reach one private mail server, and nothing else private. The README and chapters 2 and 3 of the manual lead from a Linux server with Docker to a signed-in administrator. The images hold their licences.

## The list of certificate authorities in the web server's image

The web server's image held no list of certificate authorities in its file system (its base, `node:24-trixie-slim`, has none). It now copies the list that the official Caddy image ships, as the application's image does, and the `https` group checks for it (`deploy/selfhost/Dockerfile`, target `web`). Corrected by the fix round of 2027-01-01: this section said that no certificate could have come without it. That is wrong. The pinned Caddy is built with a list of its own (`golang.org/x/crypto/x509roots/fallback`), which holds Let's Encrypt's roots. Let's Encrypt was not asked.

## What was built

| File | What |
| --- | --- |
| `deploy/selfhost/start/mail.mjs`, `start/network.mjs` | The one address, the authority's file, the configuration written into `/tmp`; the block's functions, moved from `server-tests/selfhost-network.mjs` |
| `start/settings.mjs`, `prepare.mjs`, `run.mjs`, `runtime.mjs`, `lines.mjs`, `paths.mjs` | The setting, its refusals and line, the runtime's `--import-path` |
| `docker-compose.yml`, `docker-compose.ipv6.yml`, `.env.example` | The setting; `authorities/` mounted read-only in the application; IPv6 for its outgoing network with the IPv6 file |
| `server-tests/selfhost-settings.mjs` (group `settings`) | The running images |
| `scripts/make-image-licenses.mjs`, `deploy/selfhost/licenses/`, `Dockerfile`, `THIRD_PARTY_NOTICES.md` | Licences |
| `README.md`, `TESTING.md`, `docs/user-manual/` | Reference, manual, set-up picture, PDF |

## Verification & AC Proof

`M` is `tests/selfhost-mail.test.mjs`, `S` `npm run smoke:selfhost-image -- settings`, `H` the group `https`, `N` `tests/third-party-notices.test.mjs`.

| ID | Implementation | Test | Observed |
| --- | --- | --- | --- |
| E21-REQ-50 | `start/mail.mjs`, `start/prepare.mjs` | M; S: a test message to a stand-in at a private address under its own authority; by socket and `fetch`, number, name, decimal and hex, the named address alone is reached, not another of its network, another Docker network, the host's address, or the container itself, nor as IPv4 written as IPv6 | Pass |
| E21-REQ-50, as delivered | `start/runtime.mjs` | M: nothing written, the image's configuration served; S: the named address is not reached | Pass |
| E21-REQ-50, the README's way | `start/network.mjs` | M: the same text but for the line that names the bundle; `npm run smoke:selfhost-email`; `host-config` | Pass |
| E21-REQ-51 | `docker-compose.yml` | S: `down`, a newer image under the same name, `up`; and `build --no-cache`: sign-in, project, saved mail server, setting, a message | Pass |
| E21-REQ-52, INV-5 | `start/settings.mjs`, `mail.mjs`, `lines.mjs` | M: 38 values and 6 kinds of file, no value in a line; S: a range and a file that is none, nothing left on the volume; group `start`: a wrong deployment key | Pass |
| E21-REQ-53, INV-3 | as delivered | S: `installation.json` and the certificate's serial unchanged, no code; automatic certificates over `down`, `up` and a new image: `npm run smoke:selfhost-certificates` | Pass |
| E21-REQ-54 | `README.md`, "Your own server with Docker" | Read against `lines.mjs`, `web/lines.mjs`, `settings.mjs`, the Compose files | Pass (read, not a test) |
| E21-REQ-55 | `README.md`, manual 2 | Read | Pass |
| E21-REQ-56 | manual 2, 3, `COVERAGE.md`, `images/setup.png`, the PDF | The builder followed the steps on a fresh copy (what was not walked: `COVERAGE.md`); PDF built, 83 pages | Pass, but for E21-REQ-58 |
| E21-REQ-57 | `Dockerfile`, `licenses/` | N; H: every module `caddy build-info` names has its text, Node's and each Debian package's are there | Pass; see Limits |
| E21-REQ-58 | - | The orchestrator | OPEN |
| INV-2 | `prepare.mjs` | M, S: each refusal before the records | Pass |
| INV-6 | `Dockerfile` | The bundle is `npm run build`'s; no server code changed | Pass |

Runs: `npm run typecheck`; `npm test` 2,398 pass, 2 skipped; `npm run test:server -- host-config client-address` 52 pass; `smoke:selfhost`, `smoke:selfhost-email`, `test:sites` pass; `smoke:selfhost-certificates` pass (329 s); the image check, all three groups, amd64, finished bundle, pass (501 s); after the last edits of the `settings` group, that group again (63 s). One earlier full run failed in `https`: 1 of 2,036 requests during a renewal got `ECONNRESET`; the group then passed (`deferred-work.md`, 2.24). The browser suite was not run: no page changed.

**Time in CI.** The x64 job runs the image check and the certificates check: about 14 minutes here with a finished bundle. In CI the images are also built from source, and again for `--no-cache`. Not measured there; the limit is 20 minutes and was not raised.

## Faults put in and taken out again

| Fault | Caught by |
| --- | --- |
| Every private address allowed in place of one | S "socket to ... answered" another address |
| `trustBrowserCas` dropped from the written configuration | M, "the same text" |
| The records volume taken out of the Compose file | S: the start refuses, "No volume is mounted" |
| The value of a setting that cannot be read printed | M; S "the refusal quotes the value" |

## Rulings

Claude, accepted on the product owner's instruction. No decision of `decisions.md` proved wrong.

- Refused besides a range, a name and two addresses: loopback, `0.0.0.0` and `::`, link-local (the cloud's metadata address among them), multicast, and an IPv4 address written as IPv6. Cost if wrong: one line each.
- Each certificate of `mail-authority.pem` is written to a file of its own and named as an entry of its own.
- A folder `authorities/` closed to user 65532 stops a start only where `PRIVATE_MAIL_SERVER` is set, as such an installation ran before.
- The IPv6 file now gives the application's outgoing network IPv6 too, or an IPv6 mail server could not be reached. Never run.
- `LICENSE` files and the like are collected, `AUTHORS` files are not (names and addresses that no licence asks for).

## Limits

- The licences of the code compiled into `workerd` are not in its package and not in the image.
- The rest of the story's limits: `accepted-limits.md`, "Story 2.21".

## The orchestrator's walk

E21-REQ-58. To be filled in: follow `docs/user-manual/02-install.md`, "Your own server", and `03-first-set-up.md` word for word on the running images, from an empty volume, with a private authority; then a wrong and an old code, a second installation beside it, a restart, a renewed certificate file, `down` and `up`, and the change of the host name.

| Step | As written? | What was corrected |
| --- | --- | --- |
| | | |

## Not verified

The CI job and its time. A real arm64 machine, and arm64 for the `settings` group. IPv6. A build of the images by `docker compose up` itself (npm cannot be reached inside Docker here). Let's Encrypt. A real mail server.

## Review

Medium, two passes by the builder over the changes since the baseline, as no agent could be started. Found and fixed: the web server's image without a file of certificate authorities (no fault in effect, see above); a closed `authorities/` folder refusing an installation without a mail server; the renewal commands of the manual failing for a person who is not root; the spellings of the check without a control that they work; test hosts that the sweep of outgoing requests could not read; `AUTHORS` files in the licence texts. Rejected: none. A separate `bmad-code-review` is owed.
