> **Third run, from the code before the fix (commit `4d5e6ba`), made by mistake and kept as evidence; otherwise the script's output unchanged.** It repeats the second run's result (`smtp-2026-12-19-2.md`). The run with the fix is `smtp-2026-12-19-4.md`.
# Email by SMTP on both hosts: run record

Story 1.18, spec 4: experiment R13 (criteria 2, 3, 12 and 13; D-1, D-2, D-5, D-21). Written by `deploy/acceptance/smtp.mjs`. It holds no address, user name, password, key, code or cookie, and none of the mail server's words.

- Started 2026-12-19T17:20:19.906Z, finished 2026-12-19T17:27:16.982Z
- Source: commit 4d5e6ba9b2ceaa0de91d7fa64f2ab7af712e9c26, local changes in site-studio/ (run records aside): no
- Versions: Wrangler 4.164.0, workerd 1.20261117.1, Node 24.18.0
- Mail server: smtp.gmail.com, by its number 142.251.116.108
- Workers: site-studio-test-18a (the installation), site-studio-test-18b (the clock probe)
- Account check: pass; both names free before the run: yes

## Result

- Cloudflare: not a pass. the wrong certificate was not shown to be refused on port 465 (From the start) (the attempt ended after encryption was reported as ready: look closer); the wrong certificate was not shown to be refused on port 587 (STARTTLS)
  - This goes back to the product owner with D-1's choices: one form alone, D-5 (b), or a failure
- Self-hosted: pass
- The run: not a pass on both hosts, or not complete
- The gate is the product owner's to rule, in `decisions.md`: only that opens builds 6 and 7.

A pass on a host is D-1's: both forms delivered (a spam folder counts), and for both the server called by its number refused while encryption was being set up.

## Cloudflare

- Set-up and sign-in: done
- Settings names the host as `cloudflare`

| Attempt | Port | Encryption | Started (UTC) | Outcome | Number | Step | Seconds | Tries | Seen |
|---|---|---|---|---|---|---|---|---|---|
| Message to the mailbox | 465 | From the start | 2026-12-19T17:22:39.645Z | accepted | 250 | – | 1.0 | 1 | arrived; both right |
| Message to the mailbox | 587 | STARTTLS | 2026-12-19T17:22:41.074Z | accepted | 250 | – | 1.2 | 1 | arrived; both right |
| Wrong password | 465 | From the start | 2026-12-19T17:22:42.785Z | refused | 535 | sign_in | 0.6 | 1 | refused, as expected |
| Server by its number | 465 | From the start | 2026-12-19T17:22:43.572Z | connection_lost | – | – | 0.1 | 1 | wrong certificate: not shown |
| Server by its number | 587 | STARTTLS | 2026-12-19T17:22:44.114Z | connection_lost | – | – | 0.3 | 1 | wrong certificate: not shown |

## Self-hosted

- Set-up and sign-in: done
- Settings names the host as `selfhost`

| Attempt | Port | Encryption | Started (UTC) | Outcome | Number | Step | Seconds | Tries | Seen |
|---|---|---|---|---|---|---|---|---|---|
| Message to the mailbox | 465 | From the start | 2026-12-19T17:24:02.739Z | accepted | 250 | – | 1.2 | 1 | arrived; both right |
| Message to the mailbox | 587 | STARTTLS | 2026-12-19T17:24:03.990Z | accepted | 250 | – | 1.0 | 1 | arrived; both right |
| Wrong password | 465 | From the start | 2026-12-19T17:24:05.047Z | refused | 535 | sign_in | 0.4 | 1 | refused, as expected |
| Server by its number | 465 | From the start | 2026-12-19T17:24:05.449Z | secure_failed | – | – | 0.2 | 1 | wrong certificate: refused |
| Server by its number | 587 | STARTTLS | 2026-12-19T17:24:05.609Z | secure_failed | – | – | 0.3 | 1 | wrong certificate: refused |

- workerd's log held NotValidForName: yes; UnknownIssuer: no. Nothing else of it was kept.
- The self-hosted configuration was `deploy/selfhost/config.capnp`, its network included, with one line more in a temporary copy: a `SETUP_CODE` binding read from the environment, since set-up needs a code and the delivered file has no binding for one.

## Cloudflare's log

- The installation's log showed the reason: no (read by the product owner in the dashboard)
- The line for a failed secure connection on Cloudflare (`wording.md`) needs a ruling before build 6.

## Two older questions (D-21)

They do not decide the gate.

- On Cloudflare every test route answered as the made-up one: yes, not found
  - GET /api/v1/test/no-such-route: not found
  - GET /api/v1/test/project-read: not found
  - POST /api/v1/test/project-change: not found
  - POST /api/v1/test/person-only: not found
  - GET /api/v1/test/reviewer-link: not found
  - POST /api/v1/test/update-secret: not found
  - POST /api/v1/test/unclassified: not found
- The clock after a password hash inside a Durable Object, less the clock before, Cloudflare: 0 ms, 0 ms, 0 ms
- The clock after a password hash inside a Durable Object, less the clock before, Self-hosted: 206 ms, 207 ms, 205 ms

## Clean-up

- Email turned off, Cloudflare: confirmed
- Email turned off, Self-hosted: confirmed
- Worker site-studio-test-18a deleted: confirmed
- Worker site-studio-test-18b deleted: confirmed
- workerd stopped: confirmed
- The temporary folder deleted: confirmed
- The app password or the mailbox removed: confirmed by the product owner

## Not shown

- Whether the server ever answered with a number alone: the product's answer does not tell.
- `expectedServerHostname`: the product does not give one, so the attempts by number show what each host does without it.
- The attempts by number used a made-up user name and password, so that a certificate wrongly taken could not cost the mailbox a failed sign-in.
- Any other mail provider, port or kind of sign-in; a self-hosted installation on Linux or in Docker.
