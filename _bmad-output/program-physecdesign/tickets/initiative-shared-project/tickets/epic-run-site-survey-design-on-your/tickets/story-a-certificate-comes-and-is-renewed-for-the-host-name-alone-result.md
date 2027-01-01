---
title: "A certificate comes and is renewed for the host name alone"
ticket: 3
status: built
interactive: false
review: "medium, both passes by the builder (no agent could be started); a separate review by a fresh agent is owed"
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

- No decision proved wrong. To know: Caddy rehearses a retry with Let's Encrypt at Let's Encrypt's staging directory (D-2, 16). Kept, as it spares the real limits; not run.
- The authority's root without `ACME_DIRECTORY` is refused. Cost if wrong: one line to remove.
- `RENEW_INTERVAL` from 5s to 10m. `skip_install_trust` taken out, as it made a certificate authority with its key in the volume.

## What stays unproven (D-2, 9)

Let's Encrypt's own service, its limits, its staging rehearsal and its renewal information; validation from outside; DNS; a router or firewall in between; the renewal of a 90-day certificate at its real time; a browser's trust in the public root. Version 6 story 9.1's walk on a real server is the place (`deferred-work.md`).

## Limits

- While there is no certificate a browser shows its own error for a failed secure connection; the log says why. The container is healthy.
- Each restart of a web server that has no certificate tries once more at the authority, at the real one.
- The web server's log holds the path of the authority's question, with its token, which is of no use without the account's key; and `ACME_EMAIL`.
- Caddy's own lines are JSON, and warn at each start of `header_up X-Forwarded-For` and HTTP/2 without TLS.

## Not verified

The CI step and its time on GitHub (here the check takes 331 s after the image check's builds, limit 12 minutes in a job of 20). arm64 for this check (it runs on x64 alone). A build of the images without a finished bundle. A power loss while a certificate is being written.

## Review

Medium, two passes by the builder over the changes since the baseline, as no agent could be started. Found and fixed: the renewal check passed on Caddy's last-moment renewal; a certificate authority and its key in the volume; `ACME_EMAIL` was not checked against Caddy. Rejected: none. A separate `bmad-code-review` is owed.
