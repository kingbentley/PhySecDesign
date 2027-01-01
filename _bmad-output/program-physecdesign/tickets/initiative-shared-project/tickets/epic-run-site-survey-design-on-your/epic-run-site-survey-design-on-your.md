---
tracker_id: "SCRUM-193"
type: epic
title: "Story 2.21: Run Site Survey Design on your own server over HTTPS"
parent: "initiative-shared-project"
covers: ["R25", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md"]
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6"]
refined: true
status: done
risk: high
---

# Story 2.21: Run Site Survey Design on your own server over HTTPS

## Description

As an organisation's administrator, I want to start Site Survey Design on a Linux server with Docker and reach it over HTTPS, so that our data stays on our own machine.

Today the built server starts under the open-source runtime by a command, with no set-up code, so nobody can become its first administrator, and with no HTTPS. This story builds the two images, the Compose file and the scripts that start them. The application itself changes in three small places: how it knows the bundled web server, where it takes the set-up code from, and the words of the set-up page.

## Outcome

Our data stays on our own machine: a server with Docker and a host name of its own is enough to reach the sign-in page over HTTPS.

## Invariants

- **INV-1 — One code:** At any time at most one set-up code shall work, the last one printed; none once an administrator exists.
- **INV-2 — Refuse, and lose nothing:** IF a start cannot make sure of what it needs, THEN it shall end with the reason, before the runtime touches a record.
- **INV-3 — Its own data:** An installation shall never read, change or serve the records of another.
- **INV-4 — The true address:** No client shall be able to choose the address it is counted and shown under.
- **INV-5 — No secret left lying:** No password, key, token, cookie or code shall stand in a log, a file of ours, a process's arguments or an image. The exceptions are the set-up code in the application's output and, until version 6 story 2.23, the deployment key in the operator's `.env` and the container's settings; and the private keys of certificates where the web server needs them: the operator's own key file, the checked copy in memory, and, with the authority's account, the volume `certificates-kept`; and a token in an address's path, which stays visible in the web server's log as on Cloudflare (E21-REQ-34).
- **INV-6 — One product:** The Worker bundle shall be the one that runs on Cloudflare, with the same rules and refusals.

INV-2 has one step before it can end: to learn whether an administrator exists, the runtime opens the records, after the checks of host name and lock.

## Requirements

"The start" is what the start script of a container does before it serves. "The application" is the container with the runtime and the Worker, "the web server" the bundled one. "Printed" means written to the container's output, which `docker compose logs` shows. An "installation" is one records volume with its host name.

**The image**

- **E21-REQ-01 — One image (parent R32):** The application's image shall hold the open-source runtime at the version of the lock file, the Worker bundle that the deploy command would send to Cloudflare, the app's files and the configuration.
- **E21-REQ-02 — Both platforms (parent R25):** The image shall be built for x64 and for arm64 on a glibc base and start on both.

**The set-up code**

- **E21-REQ-03 — Printed (parent R25):** WHEN the server starts and no administrator exists, it shall print a new set-up code once the server that takes this code answers.
- **E21-REQ-04 — The earlier one ends (parent R25):** WHEN a start has printed a set-up code, the server shall refuse every earlier one.
- **E21-REQ-05 — It works (parent R25):** WHEN set-up is sent with the printed code, the server shall create the first administrator.
- **E21-REQ-06 — None afterwards (parent R25):** WHILE an administrator exists, no start shall make or print a set-up code.
- **E21-REQ-07 — Not known, no code (parent R25):** IF a start cannot learn whether an administrator exists, THEN it shall end with the reason and make no code.
- **E21-REQ-08 — Where the code is (parent R25):** The server shall hold the set-up code nowhere but in its output and in the memory of its own processes.
- **E21-REQ-09 — The runtime ends (parent R25):** IF the runtime ends by itself, THEN the container shall end too, so that the next start decides about the code again.

**Whose data**

- **E21-REQ-10 — Another installation's data (parent R25):** IF the records belong to an installation with another host name, THEN the start shall end with both names and change nothing.
- **E21-REQ-11 — A real change of name (parent R25):** WHERE the operator has confirmed the earlier host name, the start shall take the new one and keep every record.
- **E21-REQ-12 — In use (parent R25):** IF another container uses the records, THEN the start shall end with an explanation, and the other shall go on.

**What it runs as**

- **E21-REQ-13 — No acceptance build (parent R25):** IF the Worker bundle holds an address under `/api/v1/acceptance/` or cannot be read, THEN the start shall be refused.
- **E21-REQ-14 — Few rights (parent R25):** The containers shall run as a user other than root, without capabilities and with a read-only file system.
- **E21-REQ-15 — A clean stop (parent R25):** WHEN the container is stopped, the server shall finish the requests in progress for up to 60 seconds and end.
- **E21-REQ-16 — Health (parent R25):** The container shall report itself healthy only while the installation answers and the start has decided about the code.
- **E21-REQ-17 — No secret in the image (parent R25):** The image's layers and history shall hold no file or value from outside the list of what goes in.
- **E21-REQ-18 — True words on both hosts (parent R32):** The set-up page and the refusals of set-up shall say where the code is found in words that are right on both hosts and do not say which host it is.
- **E21-REQ-19 — The deployment key (parent R25):** WHEN the server starts without a deployment key, it shall say what is not available and how to make one; IF the key has a wrong form, THEN the start shall be refused.
- **E21-REQ-20 — Checked on each change (parent R32):** Continuous integration shall build the image and run its checks on an x64 and on an arm64 machine.

**HTTPS with the operator's certificate**

- **E21-REQ-21 — Two containers, two ports (parent R25):** The Compose file shall start the application and the web server, publish the web server's two ports and no port of the application.
- **E21-REQ-22 — The operator's files (parent R25):** WHERE the operator supplies certificate files, the web server shall serve the installation with that certificate and ask no authority for one.
- **E21-REQ-23 — Files that do not fit (parent R25):** IF a certificate file is missing, cannot be read, does not belong to its key or is for another name, THEN the web server shall serve nothing and name the file and the fault.
- **E21-REQ-24 — A renewed file (parent R25):** WHEN the operator replaces both files, the web server shall use the new pair within two minutes without a restart, or keep the old one and say why.
- **E21-REQ-25 — The public address (parent R25):** WHEN set-up is completed through the web server, the server shall record the installation's public https address, with its port where that is not 443.
- **E21-REQ-26 — Another name (parent R25):** IF a request is for another host name, THEN the web server shall refuse it and neither pass it on nor redirect it.
- **E21-REQ-27 — Through to the page (parent R25):** WHEN a browser opens the installation's https address, it shall get the set-up page before set-up and the sign-in page after it, and signing in shall work.

**The client's address**

- **E21-REQ-28 — Its own address (parent R25):** The server shall count and show each IPv4 client that reaches the web server from outside at that client's own address.
- **E21-REQ-29 — Nothing made up (parent R25):** The web server shall drop what a client sends as `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`, `Forwarded` and `CF-Connecting-IP`.
- **E21-REQ-30 — Only the web server is believed (parent R25):** As delivered, the server shall believe a forwarded address only on the connection that the bundled web server alone can open.
- **E21-REQ-31 — IPv6 (parent R25):** WHERE the operator turns IPv6 on, the server shall see each IPv6 client at its own address; as delivered, no IPv6 port shall be published.

**Apart from each other**

- **E21-REQ-32 — Two installations (parent R25):** Two installations started from the same images with different host names shall share no user, project or session.
- **E21-REQ-38 — A project of its own (parent R25):** The Compose file shall give each host name containers, networks and volumes of its own, whatever its folder is called. Two host names that differ only in where their dots stand get one Compose project; the records volume's guard then refuses the second and keeps the records (`decisions.md`, Limits 9).

**The web server's manners**

- **E21-REQ-33 — It waits (parent R25):** The web server shall wait at least 60 seconds for an answer of the application.
- **E21-REQ-34 — Its log (parent R25):** The web server's log, its error lines included, shall hold no query string, cookie, header or code, so no token sent in one of them; a token in the path itself stays visible, as on Cloudflare.
- **E21-REQ-35 — Plain HTTP, a page (parent R25):** WHEN a page is asked for over plain HTTP, the web server shall redirect to the same address over HTTPS.
- **E21-REQ-36 — Plain HTTP, a server address (parent R32):** IF an address under `/api`, `/mcp` or `/.well-known` is asked for over plain HTTP, THEN the web server shall refuse it with `https_required`, as on Cloudflare.
- **E21-REQ-37 — Only HTTPS from then on (parent R32):** The web server shall send with every answer of the installation the same `Strict-Transport-Security` header as on Cloudflare.
- **E21-REQ-39 — Not ready yet (parent R25):** WHILE the application does not answer, the web server shall say that the installation is not available for the moment.
- **E21-REQ-40 — Nothing else open (parent R25):** The web server shall offer no administration interface.
- **E21-REQ-41 — The host name (parent R25):** IF the host name is missing or is not a plain DNS name, THEN the start shall end with what is wrong.

**Certificates by themselves**

- **E21-REQ-42 — Obtained (parent R25):** WHERE only the host name is set, the web server shall obtain a certificate for it without another step.
- **E21-REQ-43 — Renewed (parent R25):** WHEN a third of its lifetime is left, the web server shall renew the certificate and use the new one without a restart.
- **E21-REQ-44 — Kept (parent R25):** WHEN the containers are recreated, the web server shall use the certificate and the authority's account it has.
- **E21-REQ-45 — Another authority (parent R25):** WHERE the operator names a certificate authority, the web server shall ask that one alone.
- **E21-REQ-46 — A name nobody certifies (parent R25):** IF the host name cannot have a public certificate and no authority is named, THEN the start shall end with the two ways out.
- **E21-REQ-47 — No silent change (parent R25):** The web server shall never serve a certificate that comes from another source than the one chosen.
- **E21-REQ-48 — Not obtained (parent R25):** IF the authority refuses or cannot be reached, THEN the web server shall say so in its output and try again by itself.
- **E21-REQ-49 — The authority's question (parent R25):** WHILE a certificate is being asked for, the web server shall answer the authority's question over plain HTTP.

**What outlives an image**

- **E21-REQ-50 — A private mail server (parent R25):** WHERE the operator names one private mail server, and its authority's certificate if it needs one, the server shall be able to send through it and reach no other private address.
- **E21-REQ-51 — Settings stay (parent R25):** WHEN a new image is started, the server shall use every setting of the operator as before.
- **E21-REQ-52 — A setting that cannot be read (parent R25):** IF a setting has a wrong form, THEN the start shall end with its name and what is wrong, and without a secret value.
- **E21-REQ-53 — Records stay (parent R25):** WHEN the containers are removed and made again, from the same or a newer image, the server shall have every record, and the web server its certificate.

**Written down**

- **E21-REQ-54 — The README (parent R32):** `README.md` shall list each setting, file, volume and refusal of a start.
- **E21-REQ-55 — What an operator must know (parent R25):** The README and the manual shall say that each installation needs its own host name, what deletes the records for good, and that the deployment key must be kept and not changed.
- **E21-REQ-56 — The manual (parent R25):** The manual's chapters 2 and 3 shall lead from a server with Docker to a signed-in administrator, and `COVERAGE.md` shall say what of it was walked.
- **E21-REQ-57 — Licences (parent R25):** The images shall hold the licences of what they contain, and `THIRD_PARTY_NOTICES.md` shall list it.
- **E21-REQ-58 — The walk (parent R25):** The orchestrator shall have followed the manual on the running images, from an empty volume to a signed-in administrator.

## Source criteria

As an organisation's administrator, I want to start Site Survey Design on a Linux server with Docker and reach it over HTTPS, so that our data stays on our own machine.

Covers: FR-66 (self-hosted), NFR-7, AD-1, AD-16, AD-17.

**Core behaviour**
- One Docker image holds Cloudflare's open-source runtime at a pinned version, the same Worker bundle that is deployed to Cloudflare, and its configuration.
- The image is built for x64 and arm64 on a glibc base, and it starts on both.
- A Compose file starts the application and a bundled web server that provides HTTPS.
- With only a host name set, a browser reaches the sign-in page over HTTPS.
- The bundled web server obtains and renews a certificate for the configured host name automatically, and that is shown to work. (CB-26 · decision)
- The bundled web server uses certificate files the operator supplies instead, and that is shown to work.
- First-run set-up (story 1.2) works with the set-up code printed in the server output.
- Two installations started from the same image with separate volumes share no users or projects: an account on one cannot sign in to the other, and a project on one is not listed on the other.
**Refusals and edge cases**
- A plain HTTP request to the bundled web server is redirected to HTTPS.
- By default the application's own port is not published on the host; only the web server's ports are.
- A start while no administrator exists prints a new set-up code, and the earlier code stops working.
- Once an administrator exists, no start generates or prints a set-up code.

Notes: Left to later stories: an operator's own proxy (story 2.22); the deployment key and administrator recovery (story 2.23); the smoke suite (story 2.24); files on disk (story 2.25); durability (story 2.26); the published installation instructions (story 9.1); the updater container (story 9.7). The Compose file, the bundled web server, certificate handling, the HTTP-to-HTTPS redirect and the unpublished application port are deployment packaging outside the application build, a host difference that the architecture's AD-16 lists.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | The image starts, prints one set-up code and guards its data | E21-REQ-01 to 20 | INV-1, INV-2, INV-3, INV-5, INV-6 |
| 2 | A browser reaches it over HTTPS with the operator's certificate | E21-REQ-21 to 41 | INV-2, INV-3, INV-4, INV-5, INV-6 |
| 3 | A certificate comes and is renewed for the host name alone | E21-REQ-42 to 49 | INV-2, INV-5 |
| 4 | An operator's settings outlive a new image, and the manual leads to a working server | E21-REQ-50 to 58 | INV-2, INV-3, INV-5, INV-6 |

## Done when

- Every criterion under Source criteria is met, as D-6 of `decisions.md` reads the one on plain HTTP, and the program's definition of done (C18) holds.
- On a machine with Docker and nothing else of ours, the steps of the manual lead to a signed-in administrator over HTTPS.
- Two installations run side by side on one machine; an account, a session and a project of one are not found on the other.
- A certificate was obtained and renewed by itself from a private authority, and the result files say what that leaves unproven.
- The image starts on an x64 and an arm64 machine in continuous integration.
- Each entry that `decisions.md` marks as taken is closed or narrowed in `deferred-work.md` and `accepted-limits.md`.

## Boundaries

- Non-goal: an operator's own HTTPS proxy, and the refusal of plain HTTP in the server itself (version 6 story 2.22).
- Non-goal: the key file, and a way back in for a locked-out administrator (2.23).
- Non-goal: the smoke suite of what the application does (2.24), files on disk and the backup location (2.25), forced kills, full disks and network disks (2.26). The lock of E21-REQ-12 is built here; 2.26 keeps its own criterion on it.
- Non-goal: publishing an image, signatures (9.2), published instructions and supported kinds of server (9.1), the updater (9.7).
- Non-goal: Windows and macOS as the host, Podman, Kubernetes, rootless Docker, HTTP/3, compression of answers.
- Must not change: how an installation on Cloudflare is deployed, set up and reached, but for the words of the set-up page. And `src/sync`, `src/projects`, `src/account`, `src/App.jsx` and `server/project-room`, where version 6 story 2.5 is at work.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.21: Run Site Survey Design on your own server over HTTPS"
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-66, NFR-5, NFR-7
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in (S-25)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-1, AD-16, AD-17, AD-20, AD-21
- decisions — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md

## Notes

- Decision (2026-12-31; Claude, accepted on the product owner's instruction): the design, with what was tried and what was weighed, is in `decisions.md`, D-1 to D-12. Its first section names four points for the product owner's eye (F-1 to F-4).
- Source conflict: the criterion "a plain HTTP request is redirected to HTTPS" and the product owner's D-8 of story 1.2, which refuses server addresses over plain HTTP. Settled for D-8 (F-2), by NFR-7.
- Source conflict: AD-20 and version 6 story 9.7 want no restart policy for the application; until 9.7 there is one (F-3).
- Decision (2026-12-31; Claude, accepted on the product owner's instruction): no prerequisite. Everything it builds on is on `develop`. Version 6 story 2.5 is built at the same time and touches other files; both edit `deferred-work.md` and the manual, and may both touch `shared/refusal.ts`, in different lines.
- Decision (2026-12-31; Claude, accepted on the product owner's instruction): four stories in one lane, one writer at a time, one pull request. 1 comes first because its promise about the code is the riskiest and needs no HTTPS to be shown. 2 uses certificate files, so that addresses, names and separation are shown without an authority. 3 adds the authority. 4 brings what an operator keeps, the documents and the walk.
- Decision (2026-12-31; Claude, accepted on the product owner's instruction): stories 1 and 2 carry the risk that data is lost, overwritten or seen by the wrong person: 1 by whose records a start uses and who can become administrator, 2 by whose address is believed and by two installations beside each other. Every part gets its separate `bmad-code-review`; for these two the reviewer also tries the attacks named in the story's Notes. A review of the whole by a fresh agent comes before the pull request.
- Decision (2026-12-31; Claude, accepted on the product owner's instruction): no epic PRD, UX or architecture document. The PRD and the architecture settle what is wanted, and the only screen that changes, changes in words.
- Closed on 2027-01-01, before the merge. Certificates by themselves are shown with a private authority and, on the same day, with Let's Encrypt on a public server; only the renewal at its real time is left, to story 9.1 (`deferred-work.md`, "story 2.21, part 3").
- Not checked by a separate agent. The refining agent went through the ticket, set and dependency checks itself.
