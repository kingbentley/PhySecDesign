---
tracker_id: "SCRUM-454"
id: 4
type: story
title: "An operator's settings outlive a new image, and the manual leads to a working server"
parent: "epic-run-site-survey-design-on-your"
covers: ["E21-REQ-50", "E21-REQ-51", "E21-REQ-52", "E21-REQ-53", "E21-REQ-54", "E21-REQ-55", "E21-REQ-56", "E21-REQ-57", "E21-REQ-58"]
invariants: ["INV-2", "INV-3", "INV-5", "INV-6"]
context: ["_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md"]
after: [3]
refined: true
hitl: false
risk: medium
---

# An operator's settings outlive a new image, and the manual leads to a working server

## Description

What an operator sets and what the installation records outlive the image. A private mail server is now a setting, not an edited file (`decisions.md`, D-8).

The README and the manual say how to install, look after and remove an installation. The part ends with the orchestrator's walk through the running images, following the manual word for word.

Source criteria of the epic met here: The outcome, "our data stays on our own machine"; what `deferred-work.md` asks of 2.21 for the mail server, the deployment key and separate host names; the notes on the published instructions, which stay with 9.1.

## Requirements

- **E21-REQ-50 — A private mail server (parent R25):** WHERE the operator names one private mail server, and its authority's certificate if it needs one, the server shall be able to send through it and reach no other private address.
- **E21-REQ-51 — Settings stay (parent R25):** WHEN a new image is started, the server shall use every setting of the operator as before.
- **E21-REQ-52 — A setting that cannot be read (parent R25):** IF a setting has a wrong form, THEN the start shall end with its name and what is wrong, and without a secret value.
- **E21-REQ-53 — Records stay (parent R25):** WHEN the containers are removed and made again, from the same or a newer image, the server shall have every record, and the web server its certificate.
- **E21-REQ-54 — The README (parent R32):** `README.md` shall list each setting, file, volume and refusal of a start.
- **E21-REQ-55 — What an operator must know (parent R25):** The README and the manual shall say that each installation needs its own host name, what deletes the records for good, and that the deployment key must be kept and not changed.
- **E21-REQ-56 — The manual (parent R25):** The manual's chapters 2 and 3 shall lead from a server with Docker to a signed-in administrator, and `COVERAGE.md` shall say what of it was walked.
- **E21-REQ-57 — Licences (parent R25):** The images shall hold the licences of what they contain, and `THIRD_PARTY_NOTICES.md` shall list it.
- **E21-REQ-58 — The walk (parent R25):** The orchestrator shall have followed the manual on the running images, from an empty volume to a signed-in administrator.

## Invariants & Boundaries

- Binding invariants: INV-2 (refuse, and lose nothing), INV-3 (its own data), INV-5 (no secret left lying), INV-6 (one product).
- Must not change: what an installation may connect to as delivered: public addresses only; email on Cloudflare; the manual's part on Cloudflare, but for the words of the set-up page.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E21-REQ-50 | A test mail server at a private address with a certificate of its own authority; another private address beside it | A test message arrives; the other address is refused by the runtime | Image check, group `settings` |
| E21-REQ-50 | No `PRIVATE_MAIL_SERVER` | The configuration in memory is the image's, but for the socket; private addresses are refused | Unit test; image check |
| E21-REQ-50 | The block as this setting turns it on, and as `selfhost-network.mjs` does for the README's way | The same text | Unit test |
| E21-REQ-51, 53, INV-3 | Set-up done, a project saved, the mail server set; `docker compose down`, a new image under the same name, `up`; the same after `docker compose build --no-cache` | The person signs in, the project and the setting are there, no code is printed, the certificate has its serial number | Image check, group `settings` |
| E21-REQ-52, INV-5 | A range, a name, two addresses, a certificate file that is none, an address missing beside a certificate; a wrong deployment key | Refused with the setting's name; the key's value nowhere in the output | Unit test; image check for one |
| E21-REQ-11, 53 | The manual's steps for a change of the host name | Every record there; the steps for the public address lead to right links | The walk |
| E21-REQ-54, 55, 56 | README, chapters 2 and 3, `COVERAGE.md`, the picture of the set-up page | Each setting and refusal as built; the three warnings of D-12; what was walked and what not; the PDF rebuilt | Read against the scripts; the walk |
| E21-REQ-57 | The notices and the images | The table and the licence texts are there | `third-party-notices.test.mjs`; image check |
| E21-REQ-58 | The orchestrator, with a browser, on an empty volume with the private authority: the manual from its first line to a signed-in administrator, a wrong and an old code, a second installation beside it, a restart, a renewed certificate file, `down` and `up` | Each step as written; what was not as written is corrected and walked again | The walk |

Verify: Follow the manual's chapters 2 and 3 on the running images to a signed-in administrator, rebuild the image, and find the records, the certificate and the mail server's setting as they were.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/epic-run-site-survey-design-on-your.md, sections Requirements, Invariants and Boundaries
- decisions — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-1, AD-16, AD-17, AD-21)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Files: `site-studio/deploy/selfhost/`: `start.mjs` and its rules, `docker-compose.yml`, `.env.example`, `config.capnp` (comments); `server-tests/selfhost-network.mjs` (its functions move to where the image can use them), `selfhost-email.mjs`, `selfhost-image.mjs` (group `settings`); `site-studio/README.md`, `site-studio/TESTING.md`; `docs/user-manual/02-install.md`, `03-first-set-up.md`, `COVERAGE.md`, `images/setup.png` and the PDF; `THIRD_PARTY_NOTICES.md` and its test; `deferred-work.md`, `accepted-limits.md`.
- Tests worth running: `npm run smoke:selfhost-email`, because its functions move; `host-config` on the server side; unit tests of the settings and the notices; the image check in all its groups; `setup.spec.mjs` is not run again, as the page does not change here. Show that the checks can fail by putting in, one at a time: allow the whole private range instead of one address; drop `trustBrowserCas`; keep the records in the container instead of the volume; print the value of a setting that cannot be read.
- The README's way of editing `config.capnp` stays for a server started by hand, and says that the images take the setting instead.
- The manual is for a person who installs from the source files: no image is published. Version 6 story 9.1 rewrites it for published ones.
- The manual must not call a server of one's own supported (D-12).
- Another session edits the manual too: small local changes, no reflowing.
- The walk uses made-up names (`survey.example.test`) and no real host name in any picture.
