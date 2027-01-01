---
title: "A certificate comes and is renewed for the host name alone"
ticket: 3
status: done
interactive: false
review: "medium, both passes by the builder; then a separate review by a fresh agent and CodeRabbit, fourth round; findings fixed; a second review of the fixes, its findings fixed"
baseline_revision: "a7c1603909d925f9069f0482365dd88f22febee3"
---

# A certificate comes and is renewed for the host name alone: result

Paths are under `site-studio/`. With only `SITE_HOST` set, the web server asks Let's Encrypt for a certificate, keeps it in the volume `certificates-kept` and renews it. `ACME_DIRECTORY` names another authority. `CERTIFICATES=files` still uses the operator's files and asks nobody.

## What was built

| File | What |
| --- | --- |
| `deploy/selfhost/web/automatic.mjs` | Names nobody certifies, the private authority's root, the issuer for the site, what is said |
| `deploy/selfhost/web/settings.mjs`, `run.mjs`, `caddy.mjs`, `lines.mjs`, `paths.mjs`, `certificate.mjs` | The settings and the two ways |
| `deploy/selfhost/Caddyfile`, `Dockerfile`, `docker-compose.yml`, `.env.example` | Storage, interval, the volume, the folder `authorities/` |
| `server-tests/selfhost-certificates.mjs` (`npm run smoke:selfhost-certificates`) | The running images with `step-ca` 0.31.0, pinned by digest |
| `tests/selfhost-web.test.mjs`, `server-tests/selfhost-https.mjs` | Rules, delivered files; the refusals of `automatic` now |
| `.github/workflows/selfhost-image.yml` | The check as a step on x64 |

No public authority was asked. Every container of the web server that ran did so with no network, on an `--internal` network, or with a name server at `192.0.2.1` and hosts entries that point the public authorities' names at itself; the check reads the rendered Compose file for this before each start and looks the names up inside the container after the first. The delivered default was read with `caddy adapt` alone.

## Verification & AC Proof

`S` is `npm run smoke:selfhost-certificates` (passed on linux/amd64, 331 s, with a finished bundle, also with other ports than 80 and 443), `U` `tests/selfhost-web.test.mjs`.

| ID | Implementation | Test | Observed |
| --- | --- | --- | --- |
| E21-REQ-42 | `web/run.mjs:74` | S: `SITE_HOST`, the authority's two settings and the interval for tests, `CERTIFICATES` unset; set-up and sign-in over HTTPS | Pass |
| E21-REQ-43 | `Caddyfile:13` (Caddy's own rule) | S: two serial numbers, 55 s of 180 left, 457 requests with none failed, no restart | Pass |
| E21-REQ-44 | `Caddyfile:11`, `docker-compose.yml:68` | S: `down` and `up`, a new image, both with the authority stopped: same serial, account and files; three restarts order nothing | Pass |
| E21-REQ-45 | `web/automatic.mjs:49` | S: `caddy adapt` inside the image; with a named authority that one alone. U | Pass |
| E21-REQ-46 | `web/settings.mjs:48` | U: every ending and one label; S: `survey`, `survey.internal`, `survey.local` with no network | Pass |
| E21-REQ-47 | `web/run.mjs:74`, `Caddyfile:8` | S: operator's files in place with `automatic`, never served; `files` asks nothing and serves its own or nothing; back again; another authority named serves nothing of the first's | Pass |
| E21-REQ-48 | `web/automatic.mjs:83` | S: authority stopped, then refusing the name, then taking it; the lines; the certificate came by itself | Pass |
| E21-REQ-49 | Caddy's own handlers | S: TLS-ALPN for the first, HTTP for the renewal; the path is 403 with nothing asked, another name 421 | Pass |
| INV-2 | `web/run.mjs:74` | U: each refusal starts nothing; S: one line each | Pass |
| INV-5 | Caddy's log filter | S: no key block and no part of the account's or a certificate's key in either container's output or on the records volume | Pass |

Each check was seen to fail, with one fault put in at a time (the adapted-settings part left out, as it catches the first four too):

| Fault | Caught by |
| --- | --- |
| Certificates in memory, not on the volume | S "The account is not on the volume" |
| The authority named only globally | S: a certificate of the web server's own served (`UNABLE_TO_GET_ISSUER_CERT_LOCALLY`) |
| Renewal later than the certificate's end (`renewal_window_ratio 0.0001`) | S "renewed with 11 % of its lifetime left". The first run passed: Caddy renews at the last moment whatever its rule says. The bound on the lifetime left was added for this |
| The authority's root dropped | S: the authority's refusal never appears, as it is never reached |
| `automatic` takes the operator's files | S: the operator's certificate served |
| The account's key printed | S "The output holds a key block" |

Other runs: `npm run typecheck`; `npm test` 2,389 pass, 1 skipped; `npm run build`; `npm run test:sites`; `npm run smoke:selfhost-image -- https` on amd64 (269 s).

## Rulings

Claude, accepted on the product owner's instruction; `decisions.md`, D-2, 16 to 21.

- Caddy's rehearsal of a retry at Let's Encrypt's staging directory was kept at the build and proved wrong in the separate review (D-2, 16, as corrected).
- The authority's root without `ACME_DIRECTORY` is refused. Cost if wrong: one line to remove.
- `RENEW_INTERVAL` from 5s to 10m. `skip_install_trust` taken out, as it made a certificate authority with its key in the volume.

## What stays unproven (D-2, 9)

Update, the public test (on 2027-01-01, on commit 8189119, a rented Linux server (x64, Ubuntu 24.04) with a public host name, set up by the product owner; read by the orchestrator from the output the product owner sent):

| Seen | Result |
| --- | --- |
| With `SITE_HOST` alone set, `docker compose up -d` builds both images and starts them; both are healthy | Pass |
| Let's Encrypt checks the server from outside (TLS-ALPN-01, from seven addresses) and gives a certificate about five seconds after the start, valid for 90 days | Pass |
| The product owner's browser opens the site without a warning; set-up and sign-in work | Pass, as reported |
| `docker compose down`, then new containers: the same serial, both healthy, and sign-in works | Pass |
| Visitors from the internet are in the log at their own addresses; their guesses at secret files got 404 | Pass |

Of the list below there remain its limits, a router or firewall in between, and the renewal at its real time. Let's Encrypt's renewal information was read, and named about 2027-03-01.

Let's Encrypt's own service, its limits and its renewal information; validation from outside; DNS; a router or firewall in between; the renewal of a 90-day certificate at its real time; a browser's trust in the public root. Version 6 story 9.1's walk on a real server is the place (`deferred-work.md`).

## Limits

- While there is no certificate a browser shows its own error for a failed secure connection; the log says why. The container is healthy.
- Each restart of a web server that has no certificate tries once more at the authority, at the real one.
- A volume that fills while the server runs does not surely keep Caddy from ordering (D-2, 24; epic limit 12).
- The web server's log holds the path of the authority's question, with its token, which is of no use without the account's key.
- Caddy's own lines are JSON, and warn at each start of `header_up X-Forwarded-For` and HTTP/2 without TLS.

## Not verified

The CI step and its time on GitHub (here the check takes 331 s after the image check's builds, limit 12 minutes in a job of 20). arm64 for this check (it runs on x64 alone). A build of the images without a finished bundle. A power loss while a certificate is being written.

## Review

Medium, two passes by the builder over the changes since the baseline, as no agent could be started. Found and fixed: the renewal check passed on Caddy's last-moment renewal; a certificate authority and its key in the volume; `ACME_EMAIL` was not checked against Caddy. Rejected: none. A separate `bmad-code-review` is owed.

## Separate review

By a fresh agent (2027-01-01); the rulings are the orchestrator's. Claude, accepted on the product owner's instruction; `decisions.md`, D-2, 22 to 27. The references and the run figures above are of the first build; the files changed since. Paths under `deploy/selfhost/`.

| Finding | Done | Test that fails without it |
| --- | --- | --- |
| F1, high: a rehearsal that passes before a real order that fails ends the asking until a restart | `test_dir` is the authority itself (`web/automatic.mjs`). The other ends (30 days; a failed storage test or lock before the first try): the authority is asked anew after 7 days without a certificate and when the volume can be written again (`web/automatic-state.mjs`). The line says that a restart tries at once. Costs at the authority's limits: D-2, 22 | Unit: the issuer's text; L4, L5. Check: `test_ca` in the adapted settings; two authorities; the volume that fills |
| F2, high: 1 byte passed a nearly full volume | 1 MiB, removed also after a failure; while no certificate or late, the line names the volume or the disk. Keeping Caddy from ordering: not simply possible, a limit | Unit: the try of the volume; L3, L9. Check: the volume that fills |
| F3: a damaged or unreadable kept certificate was never replaced | Read before the start (`web/kept.mjs`): unreadable refuses with the command; damaged is moved to `set-aside/` | Unit: S7, S9, the kept certificate's cases. Check: damaged, and a key of another user mended by the line's own command |
| F4: with `ACME_DIRECTORY` the line said nothing of its root | It does | Unit: L2, named |
| F5: a volume that cannot be written stopped a server with a good certificate | Refused only without one that holds now | Unit: S4, S6, S8. Check: a read-only volume |
| F6: `ACME_EMAIL` in the log | Five fields left out and addresses in `error` replaced; said in `.env.example`, `README.md`, D-9. The field filter alone missed the address in a file's path, which the check found | Unit: the Caddyfile. Check: the log with the setting, and after it is removed |
| F7: "has not been renewed" at once after a start | Waits 30 s; "Any answer is in the lines above" | Unit: L10, L8 |
| F8: a new root at the same address | A sentence and a command in `README.md` | Check: the command brings a new certificate |
| `.home`, `.corp` | Refused without an authority | Unit; check |
| External account binding | Not taken: `deferred-work.md`, 9.1 | - |

## CodeRabbit, fourth round

On 00facb7; both valid.

| Finding | Done | Test |
| --- | --- | --- |
| The bare `home.arpa` passed as a public name | Refused | Unit; check |
| The runs' private keys written with the default mode in folders others can read | Mode 0600 in `selfhost-certificates.mjs`, `selfhost-https.mjs` and `selfhost-settings.mjs`; in the last, the keys that containers read are given to user 65532 with mode 0400 | The runs themselves |

### Found by part 4, mended in the same round

- `ECONNRESET` during a renewal of the operator's files: a fault of Caddy's reload, not the keep-alive race (the check already used a new connection each time). Fixed by D-2, 25; the deferral to 2.24 is taken out. The check is unchanged: no request may be lost.
- The statements that without the CA list no certificate would come are corrected (D-8, 10).
- The CI job is split into `check` and `certificates`.

## Second review

Of 83c5f77, by a fresh agent (2027-01-01); the rulings are the orchestrator's, all taken. Claude, accepted on the product owner's instruction; `decisions.md`, D-2, 28 to 30, and D-9. Paths under `deploy/selfhost/`.

| Finding | Done | Test that fails without it |
| --- | --- | --- |
| G1: only the volume's top folder was tried; with `certificates/` owned by root, certificates were issued and lost | Every folder Caddy writes in is tried, and named (`web/kept.mjs`, `web/automatic.mjs`) | Unit: the folders of the volume. Check: `certificates/` of another user refuses the start, and nothing is asked |
| G2: a hanging operator's folder stopped HTTPS, with health green | Reads off the main thread with 10 s, no second one while one hangs, the pair from memory (`web/certificate.mjs`, `run.mjs`, `watch.mjs`); health greets over TLS (`health-web.mjs`) | Unit: files not read in time, at a look and at the start; the pair with every thread hanging. Image check `https`: the health check with the start script standing still |
| G3: room hovering about 1 MiB asked anew 60 times in an hour | At most once in an hour (row L4) | Unit: L4, hovering |
| G4: the address in a stale lock's line | Not filtered (plain text in the message): named in D-9, `.env.example`, `README.md` | - |
| G5: the filter cuts any word with an `@` | Accepted; D-9 | - |
| G6: two assertions missing | The check asserts the root file in the line; two starts use different paths | Check; unit |

The certificates check takes `SELFHOST_OTHER_PORTS=1`, which leaves ports 80 and 443 alone on a machine where something else comes and goes on them.

