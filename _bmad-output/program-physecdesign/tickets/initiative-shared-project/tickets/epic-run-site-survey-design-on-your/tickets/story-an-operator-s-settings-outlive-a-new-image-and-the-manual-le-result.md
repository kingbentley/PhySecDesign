---
title: "An operator's settings outlive a new image, and the manual leads to a working server"
ticket: 4
status: done
interactive: false
review: "medium by the builder; a separate review by a fresh agent, its nine rulings built; the orchestrator's walk; that fix round is read in the review of the whole story"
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
| E21-REQ-56 | manual 2, 3, `COVERAGE.md`, `images/setup.png`, the PDF | The builder followed the steps on a fresh copy (what was not walked: `COVERAGE.md`); PDF built, 83 pages | Pass |
| E21-REQ-57 | `Dockerfile`, `licenses/` | N; H: every module `caddy build-info` names has its text, Node's and each Debian package's are there | Pass; see Limits |
| E21-REQ-58 | - | The orchestrator's walk, below | Pass |
| INV-2 | `prepare.mjs` | M, S: each refusal before the records | Pass |
| INV-6 | `Dockerfile` | The bundle is `npm run build`'s; no server code changed | Pass |

Runs: `npm run typecheck`; `npm test` 2,398 pass, 2 skipped; `npm run test:server -- host-config client-address` 52 pass; `smoke:selfhost`, `smoke:selfhost-email`, `test:sites` pass; `smoke:selfhost-certificates` pass (329 s); the image check, all three groups, amd64, finished bundle, pass (501 s); after the last edits of the `settings` group, that group again (63 s). One earlier full run failed in `https`: 1 of 2,036 requests during a renewal got `ECONNRESET`; the group then passed (first deferred to 2.24; a fault of Caddy's reload, mended in part 3's fix round). The browser suite was not run: no page changed.

**Time in CI.** Two jobs of `.github/workflows/selfhost-image.yml`, side by side: `check`, the image check, on x64 and on arm64, with a limit of 20 minutes; and `certificates`, the certificates check, on x64, with a limit of 18 minutes. Measured on the builder's machine (x64, a finished bundle), not in CI: the image check with all three groups 501 s, the certificates check 329 s. In CI the images are also built from source, and again for `--no-cache`. Not measured there; neither limit was raised.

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

E21-REQ-58. Walked by the orchestrator on 2027-01-01, on commit 4964036, on Linux x64 with Docker 29.10.2, ports 80 and 443, Chromium, and certificates of an authority made for the walk and trusted by the browser. The commands are those of `02-install.md`, run by a script that holds every code, key and password in memory; 72 checks, all passed. A first walk on 2840d73 had marked two lines failed, both for a wrong text in the walk's own script; they were corrected and the whole walk was run again.

| Step | As written? | What was seen |
| --- | --- | --- |
| Start without a host name | Yes | The Compose file's own sentence |
| Install, steps 1 to 10, own certificate files | Yes | Healthy twice, one code printed, the address to open named, no deployment key in the log |
| Chapter 3 | Yes | `http://` leads to the set-up page over HTTPS, trusted. An empty code and a wrong one: the manual's words. After a restart the earlier code is refused and the newest makes the administrator. Sign-in, a project, the public address recorded as `https://` |
| Restart | Yes | No code printed; still signed in; the project is there |
| Plain HTTP, another name | - | A page: 308. A server address: 403, `https_required`. Another host name: 421. HSTS is sent. The application publishes no port |
| A second installation on ports 8080 and 8443 | No, see the correction below | A code of its own. The first's account is refused, its session cookie answers 401, its project is not listed |
| Renew your own certificate | Yes | Taken within two minutes, no restart, the line in the log |
| Copy your data | Yes | The copy passes its check |
| Change the host name | Yes | With `COMPOSE_PROJECT_NAME` left out: refused, no code. With it: every record at the new address |
| Remove an installation | Yes | Its volumes are gone, the other goes on |
| All logs at the end | - | No password, key, session value or private key |

Correction (2027-01-01, retrospective): the second installation was not walked as written. The script made `.env` first and set the ports after it; the manual then had it the other way round, which lost the ports (CodeRabbit's fifth round, 1). The text was mended and walked again by the builder.

Not walked by the orchestrator: automatic certificates (shown by `smoke:selfhost-certificates`), bringing a copy back (walked by the builder and the reviewer), the public address in Settings after a change of name, a newer version, the private mail server, `nano`, and a person other than root. The images were built from a ready-made application, as npm cannot be reached inside Docker here.

## Not verified

Update (2027-01-01): in run 53083319543 on GitHub, 2027-01-01, on 49ca57e, all three groups passed on x64 (594 s) and on a real arm64 machine, with images built from source by the Compose file, and the certificates check passed on x64 (378 s); each job took 6 to 10 minutes. Let's Encrypt was used on a public server the same day (the result file of the part about automatic certificates). Of the list below there remain a real mail server and an IPv6 mail server.

The CI job and its time. A real arm64 machine, and arm64 for the `settings` group. IPv6. A build of the images by `docker compose up` itself (npm cannot be reached inside Docker here). Let's Encrypt. A real mail server.

## Review

Medium, two passes by the builder over the changes since the baseline, as no agent could be started. Found and fixed: the web server's image without a file of certificate authorities (no fault in effect, see above); a closed `authorities/` folder refusing an installation without a mail server; the renewal commands of the manual failing for a person who is not root; the spellings of the check without a control that they work; test hosts that the sweep of outgoing requests could not read; `AUTHORS` files in the licence texts. Rejected: none. A separate `bmad-code-review` is owed.

## Separate review

A fresh agent reviewed part 4 on 2027-01-01. All nine findings were taken (Claude, accepted on the product owner's instruction) and built in one round. "Manual" is `docs/user-manual/02-install.md`.

| ID | Finding | What was done | Shown by |
| --- | --- | --- | --- |
| R4-1 | The manual's copy of the data could be corrupt with exit code 0, and a failed command emptied the earlier copy | `docker compose build` first; a new folder with date and time; each archive gets its name only when its command succeeded; a check with `tar -tzf`, and "do not go on without it" before an update, a change of name and a removal; the copy is checked before it is brought back | The walk, the images removed first; a failing command leaves a `.part` file alone |
| R4-2 | A change of name without `COMPOSE_PROJECT_NAME` began an empty installation | `SITE_HOST_BEFORE` on a volume without records refuses (D-5, 16); `.env.example` names `COMPOSE_PROJECT_NAME` | Unit tests "an empty volume is a new installation" and "an earlier name on a volume without records" (both fail without the change); group `start` (fails without it); the walk |
| R4-3 | No way to remove an installation | Manual, "Remove an installation"; a sentence in the README | The walk |
| R4-4 | No way to add a second installation | Manual, "A second installation on the same server"; the line "These records belong to …" names `COMPOSE_PROJECT_NAME` | The walk, below |
| R4-5 | The copy left out `authorities/` | Copied and brought back | The walk |
| R4-6 | Bringing back on a new server named the wrong steps | Steps 1 and 2 of Install, the kept `.env` and `authorities/` in place of 3 to 6, step 7 from the kept certificate files, and not step 8 | The walk, onto a fresh source folder with no volumes |
| R4-7 | Long commands could not be copied from the PDF | Broken with `\`; every page with a command of chapter 2 looked at. Two commands under steps 10 and 11 were printed as text with backticks: `tools/build-pdf.mjs` now takes the indent of a two-digit item | The pages, before and after |
| R4-8 | SELinux not named as unchecked | `accepted-limits.md` (Story 2.21, row 17), README, manual | Read |
| R4-9 | `settings` did not show that `certificates-kept` survives | A marker file on the volume, looked for after each new image | Group `settings` fails with the volume made anonymous |

**Found while walking.** A block of the manual pasted whole into a terminal lost its later lines: `docker compose run -T` read them as its own input, so only the records were copied. The two copy commands end with `< /dev/null`. Walked again with the block pasted: both archives and the files are there.

**The unproven case of R4-4.** A folder copied after a change of name holds `COMPOSE_PROJECT_NAME`. `docker compose up -d` there replaces the first installation's two containers with the second's. The application refuses the records ("These records belong to …") and starts again and again; the web server of the second runs on the second's ports; the first installation is down. Its records stay: it was signed in to, with its project, after the line was removed and `up -d` was typed in the first folder. That `up -d` must come before the second is started, as the taken-over web server holds the second's ports. With `CERTIFICATES=automatic` the taken-over web server would also keep the second's certificate in the first's volume `certificates-kept` (not walked).

Runs: `npm run typecheck`; `npm test` 2,426 pass, 5 skipped; the image check, groups `start` and `settings`, amd64, finished bundle, pass (179 s, 64 s). The PDF was built again, 85 pages.

Not verified: a real `sudo` (its prompt may take lines pasted after it, as in steps 4 and 7), "an address of its own" for two installations, Let's Encrypt, arm64, CI, SELinux.

## Review of the whole story

A fresh agent reviewed the whole of story 2.21 on 2027-01-01 (4964036 and the walk's record). What follows was ruled by the orchestrator (Claude, accepted on the product owner's instruction) and built in one round. The reviewer's verdict on the twelve source criteria, on 4964036:

| Source criterion | Verdict |
| --- | --- |
| One image with the pinned runtime, the same bundle and the configuration | Met (the web server is a second image, D-7) |
| x64 and arm64 on glibc, starts on both | Met: on x64 and on a real arm64 machine (run 53083319543 on GitHub, 2027-01-01, on 49ca57e) |
| A Compose file starts the application and a web server with HTTPS | Met |
| With only a host name set, the sign-in page over HTTPS | Met: with a private authority in the checks, and with Let's Encrypt on a public server on 2027-01-01 |
| A certificate obtained and renewed by itself, shown | Met with the same deviation |
| The operator's own files, shown | Met |
| First set-up with the printed code | Met |
| Two installations share no users or projects | Met |
| Plain HTTP redirected to HTTPS | Met with a stated deviation: server addresses are refused (F-2) |
| The application's port is not published | Met: it has none |
| A new code at each start without an administrator, the earlier one ends | Met |
| No code once an administrator exists | Met |

| ID | Finding | What was done | Shown by |
| --- | --- | --- | --- |
| W1, medium | A folder `authorities/` closed to user 65532 (a copy of the source made with `umask` 027 or 077) stopped the web server on the default way, and its line gave a command for a file that was not there | A closed folder is told apart, for `authorities/` and for `certificates/`: the line gives `chmod 755 <folder>` alone, and the start is still refused. Manual, Install step 3, and the README's first start open both folders | Unit tests "a closed folder certificates/ ...", "a folder authorities/ closed to the web server" (as root with a stand-in, and as user 65532); a clone made with `umask` 077, below |
| W2 | AD-1, AD-16 and AD-20 did not say what was built | A dated record in the architecture | Read |
| W3 | `accepted-limits.md`, Story 2.21, row 12, still put `ACME_EMAIL` in the log | Row corrected | Read |
| W4 | The README lacked two refusals | Added; a test finds each refusal of both `lines.mjs` in the README's table | Unit test "names every refusal of both containers" |
| W5 | Stale comments in `start-web.mjs` and `web/paths.mjs` | Corrected, with the exit code after a hung read | Read |
| - | A runtime that hangs without ending stays `unhealthy` | Manual, "If it does not start"; README; `accepted-limits.md`, row 18 | Read |
| P1 | The Users page and a project's members said "Not saved" for `internal_error`, which the router can answer after the work is done | Both now say it is not known whether it was saved, as Settings, projects and tokens do (D-6, 8) | Unit tests in `users-client` and `members-client` |

**A clone made with `umask` 077** (folders 700, files 600, and a finished bundle with the same modes): both images build, and everything in them that they add under `/app` is readable by their user. With `docker compose up`: the application is healthy; the web server refuses the closed `authorities/`, then the closed `certificates/`, then the certificate and the key by name; following the lines, both are healthy and the page answers over HTTPS. The Compose files and `.env` are read by the Docker command of whoever runs it. The build's own stage (`npm ci`, `npm run build`) was not run from that clone; it runs as root, and the last stage sets the modes of what it takes.

Runs: `npm run typecheck`; `npm test` 2,439 pass, 8 skipped; the selfhost unit files as user 65532, 189 pass, none skipped; `npm run build`; the image check, groups `https` and `settings`, amd64, finished bundle, pass (377 s); the browser specs of the Users page and the members (`user-detail`, `user-detail-security`, `users-links`, `project-members`, `user-tokens`), Chromium, 166 pass. The PDF was built again, 86 pages.

Left: `deferred-work.md`, "story 2.21, review of the whole story".

## CodeRabbit, fifth round

On 4964036: nine findings in its comments and one in the review's own text. The orchestrator checked all ten and took them into this round (Claude, accepted on the product owner's instruction).

| No. | Finding | What was done | Shown by |
| --- | --- | --- | --- |
| 1 | Manual, "A second installation": Install's step 3, done again, wiped the ports set before it | Install steps 1 to 3 first, then the ports or the address, then step 4 onwards | The steps walked as written, both ways, below |
| 2 | `installation.json` written by hand as the line said dropped the note that set-up was completed | The line and the README give `"setUp":true` for an installation whose set-up was completed, in the same words | Unit test "the line about a record that cannot be read ..." |
| 3 | A kept certificate's `.json` that the library cannot decode was taken for good | A top-level array, or `sans` that is neither null nor a list of names, is damaged and set aside; other fields are taken | Unit test "metadata that the library cannot decode ..." |
| 4 | A stray file among the accounts' folders made the volume count as not writable | Folders alone are taken for accounts | Unit test "a file among the accounts' folders ..." |
| 5 | The README's command for a new certificate used one destination for ever | Date and time in the name; the certificates check puts them in as a shell would | The certificates check |
| 6 | For two names that make one Compose project, removing `COMPOSE_PROJECT_NAME` does not help | README, manual, Compose file's comment and the refusal's line: a `COMPOSE_PROJECT_NAME` of its own, or another name | Read |
| 7 | A relative `SELFHOST_BUNDLE` failed in the two Compose groups | Made absolute where the kit is made | The image check run with a relative one |
| 8 | The licences test read the versions from a comment | From the `FROM` lines, all Node stages alike | A changed Node stage fails it |
| 9 | "Time in CI" named neither both jobs nor their limits | Rewritten above | Read |
| 10 | After a new image the `settings` group saved the mail server again before sending, so it did not show that the saved password lasts | The test message is sent with the settings as saved; outcome and count are checked | Group `settings`; with another `DEPLOYMENT_KEY` after the new image it fails ("503 deployment_key_mismatch") |

**The second installation, walked** with the manual's commands, on Linux x64 with certificate files made for the walk and a ready-made application (an editor's changes made by `sed`): by other ports, and by an address of its own (127.0.0.1 and 127.0.0.2). Each way both installations say `(healthy)` twice and answer at their own names.

Runs after these: `npm run typecheck`; `npm test` 2,442 pass, 8 skipped; the selfhost unit files as user 65532, 192 pass, none skipped; the image check, groups `https` and `settings`, amd64, a relative `SELFHOST_BUNDLE`, pass (343 s); the certificates check, pass (339 s). The PDF was built again, 86 pages.

## The second review of the whole story and CodeRabbit, sixth round

The last round on story 2.21: the second review of the whole story (Y1 to Y4) and CodeRabbit's sixth round. Taken (Claude, accepted on the product owner's instruction): a kept certificate's `.json` is judged as Go decodes it (`sans` in any letter case, `null` alone or as a name); the line about other records, and the manual, give the order of `docker compose up -d` for names that differ only in dots; the licences test counts every Caddy stage; the deferred entry on changes answered as refused names them all; the walk's row and the retrospective are corrected.

Runs: `npm run typecheck`; `npm test` 2,442 pass, 8 skipped. The two changed tests fail without their change. The PDF was built again, 86 pages. The image checks were not run: only one judgement with unit tests, the words of a line and the manual, a test and records changed, and nothing of how the images are built or started.
