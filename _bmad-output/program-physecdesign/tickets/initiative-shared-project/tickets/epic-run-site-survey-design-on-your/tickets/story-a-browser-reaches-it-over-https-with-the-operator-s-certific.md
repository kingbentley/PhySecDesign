---
tracker_id: "SCRUM-452"
id: 2
type: story
title: "A browser reaches it over HTTPS with the operator's certificate"
parent: "epic-run-site-survey-design-on-your"
covers: ["E21-REQ-21", "E21-REQ-22", "E21-REQ-23", "E21-REQ-24", "E21-REQ-25", "E21-REQ-26", "E21-REQ-27", "E21-REQ-28", "E21-REQ-29", "E21-REQ-30", "E21-REQ-31", "E21-REQ-32", "E21-REQ-33", "E21-REQ-34", "E21-REQ-35", "E21-REQ-36", "E21-REQ-37", "E21-REQ-38", "E21-REQ-39", "E21-REQ-40", "E21-REQ-41"]
invariants: ["INV-2", "INV-3", "INV-4", "INV-5", "INV-6"]
context: ["_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md"]
after: [1]
refined: true
hitl: false
risk: high
---

# A browser reaches it over HTTPS with the operator's certificate

## Description

The Compose file starts the application and the web server, with certificate files the operator supplies. This part has `CERTIFICATES=files` alone; `automatic` comes with story 3.

**The connection.** The web server reaches the application through a Unix socket that nobody else can open. The server believes the forwarded address on it, and on nothing else (`decisions.md`, D-3).

**Apart.** Each host name is a Compose project of its own (D-5).

Source criteria of the epic met here: A Compose file starts the application and a bundled web server; certificate files the operator supplies, shown to work; plain HTTP is redirected (D-6); only the web server's ports are published; two installations share no users or projects.

## Requirements

- **E21-REQ-21 — Two containers, two ports (parent R25):** The Compose file shall start the application and the web server, publish the web server's two ports and no port of the application.
- **E21-REQ-22 — The operator's files (parent R25):** WHERE the operator supplies certificate files, the web server shall serve the installation with that certificate and ask no authority for one.
- **E21-REQ-23 — Files that do not fit (parent R25):** IF a certificate file is missing, cannot be read, does not belong to its key or is for another name, THEN the web server shall serve nothing and name the file and the fault.
- **E21-REQ-24 — A renewed file (parent R25):** WHEN the operator replaces both files, the web server shall use the new pair within two minutes without a restart, or keep the old one and say why.
- **E21-REQ-25 — The public address (parent R25):** WHEN set-up is completed through the web server, the server shall record the installation's public https address, with its port where that is not 443.
- **E21-REQ-26 — Another name (parent R25):** IF a request is for another host name, THEN the web server shall refuse it and neither pass it on nor redirect it.
- **E21-REQ-27 — Through to the page (parent R25):** WHEN a browser opens the installation's https address, it shall get the set-up page before set-up and the sign-in page after it, and signing in shall work.
- **E21-REQ-28 — Its own address (parent R25):** The server shall count and show each IPv4 client that reaches the web server from outside at that client's own address.
- **E21-REQ-29 — Nothing made up (parent R25):** The web server shall drop what a client sends as `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`, `Forwarded` and `CF-Connecting-IP`.
- **E21-REQ-30 — Only the web server is believed (parent R25):** As delivered, the server shall believe a forwarded address only on the connection that the bundled web server alone can open.
- **E21-REQ-31 — IPv6 (parent R25):** WHERE the operator turns IPv6 on, the server shall see each IPv6 client at its own address; as delivered, no IPv6 port shall be published.
- **E21-REQ-32 — Two installations (parent R25):** Two installations started from the same images with different host names shall share no user, project or session.
- **E21-REQ-33 — It waits (parent R25):** The web server shall wait at least 60 seconds for an answer of the application.
- **E21-REQ-34 — Its log (parent R25):** The web server's log, its error lines included, shall hold no query string, cookie, header or code, so no token sent in one of them; a token in the path itself stays visible, as on Cloudflare.
- **E21-REQ-35 — Plain HTTP, a page (parent R25):** WHEN a page is asked for over plain HTTP, the web server shall redirect to the same address over HTTPS.
- **E21-REQ-36 — Plain HTTP, a server address (parent R32):** IF an address under `/api`, `/mcp` or `/.well-known` is asked for over plain HTTP, THEN the web server shall refuse it with `https_required`, as on Cloudflare.
- **E21-REQ-37 — Only HTTPS from then on (parent R32):** The web server shall send with every answer of the installation the same `Strict-Transport-Security` header as on Cloudflare.
- **E21-REQ-38 — A project of its own (parent R25):** The Compose file shall give each host name containers, networks and volumes of its own, whatever its folder is called. Two host names that differ only in where their dots stand get one Compose project; the records volume's guard then refuses the second and keeps the records (`decisions.md`, Limits 9).
- **E21-REQ-39 — Not ready yet (parent R25):** WHILE the application does not answer, the web server shall say that the installation is not available for the moment.
- **E21-REQ-40 — Nothing else open (parent R25):** The web server shall offer no administration interface.
- **E21-REQ-41 — The host name (parent R25):** IF the host name is missing or is not a plain DNS name, THEN the start shall end with what is wrong.

## Invariants & Boundaries

- Binding invariants: INV-2 (refuse, and lose nothing), INV-3 (its own data), INV-4 (the true address), INV-5 (no secret left lying), INV-6 (one product).
- Must not change: the address on Cloudflare, and self-hosted by hand with addresses in `TRUSTED_PROXIES`; the origin rule; the session cookie; the headers that the application sets itself.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E21-REQ-21, 40 | `docker compose up`; the listening ports in both containers; the published ones | Two published ports; the application listens on no network address; no administration interface | https check |
| E21-REQ-22, 25, 27 | A browser and `curl` with the test authority's root; port 443 and another; set-up, sign-in, sign-out | Trusted; set-up page, then sign-in page; the recorded public address is the https one with its port; cookies work | https check; one Playwright run by hand, kept out of the suite |
| E21-REQ-23, 47, INV-2 | Each file missing, unreadable, no certificate, another key, another name, expired | The web server ends with the file's name and the fault, and nothing is served; expired: a line, and it serves. No connection to an authority is tried | Unit test; https check for each kind |
| E21-REQ-24 | Both files replaced; one replaced; a broken pair; by rename and by writing over | The new serial number within two minutes, no request lost; the old one and one line | Unit test; https check |
| E21-REQ-26 | Another name in the TLS greeting, in `Host`, both, and the bare address; `Host` with another port | 421 with no body; the application sees none of them, and with another port only the installation's own address | https check |
| E21-REQ-28, 29, 30, INV-4 | Sign-in from a client in a network of its own, with the five headers made up; failed sign-ins from two clients | My account shows the client's own address; the wait of one does not hold the other | https check; `client-address.test.ts` |
| E21-REQ-30, INV-4 | `unix` in the list with: a network connection, a Unix connection without `X-Forwarded-For`, with one that is no address, with several; `unix` not in the list | The connection's own; not known; not known; the last that is no listed proxy; not known | `client-address.test.ts` |
| E21-REQ-31 | As delivered: the published ports. With the IPv6 file, a client with an IPv6 address | IPv4 only; the client's own address | https check in continuous integration, where the machine has IPv6; the result file says whether it ran |
| E21-REQ-32, 38, INV-3 | Two installations from two folders of one name; an account, a session cookie and a project of one used on the other; the second taken down with `-v` | Both run; `signin_failed`, not signed in, not listed; the first has every record | https check |
| E21-REQ-33, 39 | An answer after 65 seconds; the application stopped | The answer arrives; 503 with one sentence, and `Retry-After` | Once locally; https check |
| E21-REQ-34, INV-5 | A token in the address's query string, a cookie, an `Authorization` header, a `Referer` and a set-up code sent, with the application running and stopped, over HTTP and HTTPS | None of them in the web server's output, though each request is there | https check |
| E21-REQ-35, 36, 37 | Over HTTP: a page with a query, POST to a page, every kind of server address, `/apix`; over HTTPS: a page, a file, a refusal | 308 to the same address with the port; 403 with the body of `shared/refusal.ts`; redirected; the header of `server/httpsRedirect.ts` on each | https check |
| E21-REQ-41 | No `SITE_HOST`, a URL, a port, a wildcard, an IP address, a trailing dot, capitals | The Compose file's own sentence; refused with what is wrong; capitals made small | Unit test; https check for the first |

Verify: Start two installations with different host names and certificate files: each opens over HTTPS, set-up and sign-in work, an account of one is refused by the other, and a made-up X-Forwarded-For changes nothing.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/epic-run-site-survey-design-on-your.md, sections Requirements, Invariants and Boundaries
- decisions — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-1, AD-16, AD-17, AD-21)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Files: `site-studio/deploy/selfhost/`: `docker-compose.yml`, `docker-compose.ipv6.yml`, `.env.example`, `Caddyfile`, `start-web.mjs` with its rules in modules, the `web` part of `Dockerfile`, `certificates/` and `authorities/` (each with only a `.gitignore` that keeps everything else out of git), `config.capnp` (`TRUSTED_PROXIES`), `start.mjs` (the socket's options); `server/api/clientAddress.ts`; `server-tests/client-address.test.ts`, `host-config.test.ts`, `selfhost-image.mjs` (group `https`); unit tests of the web server's rules.
- Tests worth running: `client-address`, `host-config` and `https-redirect` on the server side; `npm run smoke:selfhost-address`, because the same function answers it; unit tests of the certificate and host name rules; the image check, groups `start` and `https`. No browser test of the suite reaches this code. Show that the checks can fail by putting in, one at a time: believe the header on any connection; keep the client's `X-Forwarded-For`; pass the client's `Host` on; take `name:` out of the Compose file; leave the error lines unfiltered; let the automatic way step in for a missing file; use the new files without the checks; publish the application on a port.
- High risk: records or access could reach the wrong person. Beyond the criteria, the separate reviewer tries by hand to be counted under another address from outside, from the host and from another container; reach the socket as another user; make set-up record another address; read one installation with the other's cookie, account or volume; bring a token into the web server's log.
- `redir` comes before `respond` in Caddy's own order: in the trial `/api` was redirected although a refusal stood first. Put the two into `handle` blocks, and test it.
- `openssl s_client` says "0 (ok)" also without a certificate (D-11, 6).
- No test may reach a public authority: in this part automatic certificates are off in the web server's settings altogether.
- Two installations in a test need different ports or addresses. Ask Docker for free ones, or take loopback addresses, so that the check does not depend on 80 and 443.
- The outside client of the trial was a container without a network, given one end of a `veth` pair. A client in another container on the same host is seen as the gateway and proves nothing.
- From part 1: both containers run as user 65532 (decisions D-7.5), so the operator's private key must be readable by it; the set-up code's line in start/lines.mjs has no port yet (HTTPS_PORT); Compose gives no capability, read-only, /tmp in memory, stop_grace_period 60s and both volumes; the web target goes in the same Dockerfile, context the repository root.
- From part 1's separate review: the application's service has `init: true` (a stop in the first moments is otherwise lost, as Node is process 1 without a handler yet; the image check runs it with `--init`); it mounts the whole records volume and nothing inside it (a start refuses that), with a memory folder at `/tmp`.
