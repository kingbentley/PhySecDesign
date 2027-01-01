---
title: "A browser reaches it over HTTPS with the operator's certificate"
ticket: 2
status: done
interactive: false
review: "medium, by the builder; then a separate review by a fresh agent and CodeRabbit, second round; findings fixed"
baseline_revision: "b290f465b7a1d9119558dc4997de084ea4efb6af"
---

# A browser reaches it over HTTPS with the operator's certificate: result

Paths are under `site-studio/`. `docker compose up -d` in `deploy/selfhost/` starts the application and a web server that serves it over HTTPS with the operator's certificate files. The application listens on a Unix socket alone, and believes a forwarded address on that socket alone. Each host name is a Compose project of its own.

## What was built

| File | What |
| --- | --- |
| `deploy/selfhost/docker-compose.yml`, `docker-compose.ipv6.yml`, `.env.example`, `certificates/`, `authorities/` | The two services, their rights and volumes |
| `deploy/selfhost/Caddyfile`, `Dockerfile` (target `web`) | The web server |
| `deploy/selfhost/start-web.mjs`, `web/*.mjs`, `health-web.mjs` | The settings, the checks of the certificate files, the renewal |
| `deploy/selfhost/image.capnp`, `config.capnp` | The image's socket with `forwardedProtoHeader`; `TRUSTED_PROXIES` is `unix` |
| `deploy/selfhost/start/host.mjs`, `settings.mjs`, `lines.mjs` | The host name and port rules for both containers; the code's line names the port |
| `server/api/clientAddress.ts` | The word `unix` |
| `server-tests/selfhost-https.mjs` (group `https` of `smoke:selfhost-image`) | The running images |
| `tests/selfhost-web.test.mjs` | The web server's rules and the delivered files |

## Verification & AC Proof

`C` is `server-tests/client-address.test.ts`, `H` `server-tests/host-config.test.ts`, `U` `tests/selfhost-web.test.mjs` with `tests/selfhost-start.test.mjs`, `I` `npm run smoke:selfhost-image -- https`. `I` passed on linux/amd64 and, emulated, linux/arm64 (393 s; that run was before the last fix, the body over the limit), with a finished bundle.

| ID | Implementation | Test | Observed |
| --- | --- | --- | --- |
| E21-REQ-21 | `docker-compose.yml:44` | U; I: the published ports and the kernel's list of listeners in both containers | Pass |
| E21-REQ-22 | `Caddyfile:5`, `web/settings.mjs` | U; I | Pass |
| E21-REQ-23, INV-2 | `web/certificate.mjs`, `web/run.mjs` | U: each fault; I: missing, another user's key, unreadable, no certificate, another key, another name | Pass |
| E21-REQ-24 | `web/watch.mjs`, `web/run.mjs`, `web/caddy.mjs` | U; I: by rename and written over, one file, another name; about 2,000 requests, none lost | Pass |
| E21-REQ-25 | `Caddyfile:51`, `image.capnp` | I: a port other than 443, the recorded address | Pass |
| E21-REQ-26 | `Caddyfile:44` | I: greeting, `Host`, both, bare address, trailing dot, plain HTTP | Pass |
| E21-REQ-27 | as above | I: page, set-up, sign-in, sign-out; the walk below | Pass |
| E21-REQ-28, INV-4 | `clientAddress.ts` | C; I: a client on a veth pair; its wait does not hold a second address | Pass for IPv4 |
| E21-REQ-29 | `Caddyfile:52` | U; I: the five headers, also named in `Connection` | Pass |
| E21-REQ-30, INV-4 | `clientAddress.ts`, `config.capnp` | C: every row of the ticket's table; H; I: from the host, a neighbouring container, another user at the socket (`EACCES`) | Pass |
| E21-REQ-31 | `docker-compose.ipv6.yml` | I: no IPv6 port as delivered | Pass as delivered. With the IPv6 file: NOT VERIFIED, this machine has no IPv6 |
| E21-REQ-32, INV-3 | `docker-compose.yml:9` | I: account, session cookie, code, project; `down -v` of one | Pass |
| E21-REQ-33 | `Caddyfile`, `response_header_timeout` | U: 120 s. By hand: an answer after 65.0 s arrived | Pass |
| E21-REQ-34, INV-5 | `Caddyfile:20` | I: a token, cookie, `Authorization`, `Referer`, the set-up code, running and stopped, HTTP and HTTPS; each request in the log. By hand: malformed requests, a client that breaks off | Pass |
| E21-REQ-35, E21-REQ-36 | `Caddyfile:87` | U: the body against `shared/refusal.ts`; I | Pass |
| E21-REQ-37 | `Caddyfile:41` | U: against `server/httpsRedirect.ts`; I: page, file, refusal, 503 | Pass |
| E21-REQ-38 | `docker-compose.yml:9` | U; I: two folders named `selfhost`. By hand: capitals, hyphens, a digit first, a 246 character name | Pass. Dots: see Limits |
| E21-REQ-39 | `Caddyfile`, `handle_errors` | U; I: `GET` and `HEAD` 503 with the sentence and `Retry-After`; every other method `may_have_been_saved`; HSTS | Pass |
| E21-REQ-40 | `Caddyfile:5` | U; I: the listeners | Pass |
| E21-REQ-41 | `start/host.mjs`, `docker-compose.yml:9` | U; I: no `SITE_HOST`, a URL | Pass |
| INV-6 | `image.capnp` | The bundle is `npm run build`'s; the server change is in `clientAddress.ts` | Pass |

Other runs after the last edit: `npm run typecheck`; `npm test` 2,362 pass, 1 skipped (it needs a user other than root, and passed run as one); `npm run build`; `test:sites` 4 pass; `smoke:selfhost`, `smoke:selfhost-address`, `smoke:selfhost-email` pass; `test:server` for `client-address`, `host-config`, `https-redirect`, `setup-routes`, `setup-client`, `setup-store`, `token-rates`, `account-routes`, 162 pass; the whole image check, both groups, pass on amd64 (434 s). The rest of the server suite and the browser suite were not run: no page file changed.

**The walk, by hand, kept out of the suite:** Chromium with Playwright, the test authority in its certificate store, port 29443. Plain HTTP went to the https address; set-up page; set-up with the printed code; "Set-up is complete"; sign-in; `__Host-` cookies with `Secure`; a project created and opened; sign-out. The console's errors were the map tiles and Google Fonts, which leave this machine through its certificate-changing proxy. No trace or picture held a code or password; all were removed.

## Faults put in and taken out again

| Fault | Caught by |
| --- | --- |
| The forwarded address believed on any connection | C |
| A peer believed without the runtime's `clientUid` | C |
| The client's `X-Forwarded-For` kept | U, I |
| The client's `Host` passed on | U, I |
| `name:` taken out of the Compose file | U, I |
| Headers left in the log | I |
| Query strings left in the log | I |
| The automatic way steps in for a missing file | U, I |
| A new pair used without the checks | U, I |
| The application's port published | U, I |
| `/api` redirected over plain HTTP | I |
| No `Strict-Transport-Security` | I |
| Another name in the greeting passed on | I |
| No `forwardedProtoHeader` on the image's socket | I |
| `forwardedProtoHeader` in `config.capnp` (a start by hand) | H |
| `TRUSTED_PROXIES` left empty | H |
| No `Expect: 100-continue` | I (2 of 20 tries in the run that showed it; the check now makes 80) |

## Changes to the decisions (in `decisions.md`)

- D-3.11: the web server asks the application before it sends a body. Without it a body over the limit was at times answered 503 in place of the application's refusal.
- D-3.8 to 10: `image.capnp`; what makes a peer `unix`; the socket volume read-only for the web server.
- D-2.11 to 15: a look every 30 seconds; a renewal that does not hold yet, or has expired, is kept out; more refusals; `files` alone in part 2; the health check's own port.

## Limits

- Two host names that differ only in where their dots stand make one Compose project. Starting the second replaces the first one's containers; its records are refused and kept, and the first is down until started again (`decisions.md`, Limits 9).
- A project name from a host name of more than about 230 characters is too long for Docker's volume names.
- The answers of the web server's own HTTP library carry no `Strict-Transport-Security` (`decisions.md`, Limits 10).
- A client that sends a body without asking may get a `100 Continue`, an HTTP/1.0 client too (Limits 11).
- A folder `certificates/` that is itself replaced by a rename is not seen until the container starts again.
- The reason the application did not answer is not in the web server's log; the 503's line is.
- The web server's log has two warnings of Caddy at each start and renewal (`header_up X-Forwarded-For` "unnecessary", HTTP/2 without TLS).

## Left to later (in `deferred-work.md`)

2.22 (a proxy of the operator's own), 2.24 (the helpers of the image check). The user manual still says that a self-hosted server cannot be set up: part 4.

## Not verified

Update (2027-01-01): in run 53083319543 on GitHub, 2027-01-01, on 49ca57e, the image check passed on x64 (594 s) and on a real arm64 machine, built from source, and with the IPv6 file an IPv6 client was shown at its own address on both. What follows is as the builder left it.

IPv6 with the second file: never run anywhere; its first run is in CI, if the runner can make an IPv6 network. The CI job and its time. A real arm64 machine. `docker compose build` without a finished bundle (`npm ci` inside Docker does not pass this machine's proxy). A browser's own trust of a public certificate, a real router in front, WebKit.

## Review

Medium. Two passes by the builder over the changes since the baseline, as no agent could be started: a separate `bmad-code-review` with the attacks of the ticket's Notes is still owed. Found and fixed: the health check filling the log; the 503 in place of the application's refusal; the image check leaving out Docker's name server by a range of ports, and building with a context of its own in place of the Compose file's; its IPv6 steps, which could not have worked (IPv6 is off in a container without a network, and the network has to be made anew). Verdict: ready for the separate review.

## Separate review

By a fresh agent, of part 2. Claude's rulings, accepted on the product owner's instruction. Line numbers in the table above are from before these fixes.

| Finding | Fix | Shown to fail without it |
| --- | --- | --- |
| R1, medium: a change the application had taken before it died was answered 503 with `Retry-After` | `GET` and `HEAD` keep the 503; every other method gets `may_have_been_saved` of `shared/refusal.ts` (`decisions.md`, D-6, 7) | U; I, the application killed during changes: "answered 503" |
| R2, low: `x:@other.example/` over plain HTTP named another host in the redirect | 400 for an address that is no path | U; I has both reproductions |
| R3, low: Ed25519 taken, Chromium cannot open the site | Refused as an unsupported key | U |
| R4, low: an unasked `100 Continue`, to HTTP/1.0 too | Not fixed, recorded (Limits 11, `deferred-work.md` 2.22). Asking the application only for bodies of 10,000 bytes or more was built and taken back: I saw 4 of 40 refusals of 9,999-byte bodies lost. A limit in the web server would not refuse as Cloudflare does | I, small bodies from another origin |
| R5, low: the IPv6 file ignored `LISTEN_ADDRESS` | `LISTEN_ADDRESS_IPV6`, default `[::]`; `docker compose config` shows the default and a given address | U |
| R6, low: a frozen application holds a request with a body 150 s | The texts say so (D-8, 5) | - |
| R7, low: faults that nothing caught | U asserts the 120 s, `handle_errors 502 503 504`, `default_sni`, `fallback_sni`, the log filter's cases, both `:ro`, and that the earlier copy stays until the new certificate is seen. A start that serves where it must refuse hung the unit file, as its test waited for an end that never came: these tests have 20 s each | U, each fault put in alone |
| Small | What follows `#` is left out of the log; `CONNECT` is 405; the renewals ask for requests through each in place of 100 in all | U; I |
| Pages | Users and project members: a 5xx with no known code says that it is not known whether this was saved | U; 4 tests failed before |
| Left | My account's name change and "Sign out everywhere else" (`src/account`, story 2.5's): `deferred-work.md`, Epic 12 | - |

## CodeRabbit, second round

| Finding (on `fedd9ac`) | Fix | Shown to fail without it |
| --- | --- | --- |
| The IPv6 branch removed the web server whose log the last checks read | The log is kept before `compose down` and checked with the new one | I, the branch run with IPv4 standing in: a probe missing from the log |
| Bodies over the limit: status 400 alone passed | The application's code and JSON type are asserted; a client cut off while still sending is left out, for less than half | - |
| A failed look at renewed files said "The web server stops" | A line of its own, once for each kind of failure; the copy in use keeps its number | U |

The IPv6 branch was read through and run here with IPv4 in place of the three steps that need IPv6 (the second Compose file, the addresses, the client's address): taking down, bringing up, health, sign-in, the checks after it and the clean-up pass. With IPv6 itself it has still never run.

Runs after the last edit: `npm run typecheck`, `npm test`, `npm run build`, `smoke:selfhost-image` (both groups, amd64, finished bundle), and in Chromium `membership`, `project-members`, `user-detail`, `user-detail-security`, `user-tokens`, `users-links`. Not run again: arm64, the server suite (no server code changed).

## Changed by the fix round of 2027-01-01

Claude, accepted on the product owner's instruction. A renewed pair is no longer taken by a copy and a signal to Caddy, which closed connections (`decisions.md`, D-2, 25): Caddy asks for the pair at each greeting (`web/pair-server.mjs`, port 8082 on 127.0.0.1 alone). The web server now listens there too, and the line "was given to the web server, which has not shown it yet" is gone.

