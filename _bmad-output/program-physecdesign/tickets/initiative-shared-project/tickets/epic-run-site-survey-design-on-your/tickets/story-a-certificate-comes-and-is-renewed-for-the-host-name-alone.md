---
tracker_id: "SCRUM-453"
id: 3
type: story
title: "A certificate comes and is renewed for the host name alone"
parent: "epic-run-site-survey-design-on-your"
covers: ["E21-REQ-42", "E21-REQ-43", "E21-REQ-44", "E21-REQ-45", "E21-REQ-46", "E21-REQ-47", "E21-REQ-48", "E21-REQ-49"]
invariants: ["INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md"]
after: [2]
refined: true
hitl: false
risk: medium
---

# A certificate comes and is renewed for the host name alone

## Description

With only the host name set, the web server asks Let's Encrypt for a certificate, keeps it and renews it. An organisation can name its own authority instead (`decisions.md`, D-2).

It is shown with a private authority on this machine, `smallstep/step-ca`, whose certificates last a few minutes. Let's Encrypt itself is not asked, by any test or by hand.

Source criteria of the epic met here: With only a host name set, a browser reaches the sign-in page over HTTPS; the web server obtains and renews a certificate automatically, and that is shown to work (CB-26).

## Requirements

- **E21-REQ-42 — Obtained (parent R25):** WHERE only the host name is set, the web server shall obtain a certificate for it without another step.
- **E21-REQ-43 — Renewed (parent R25):** WHEN a third of its lifetime is left, the web server shall renew the certificate and use the new one without a restart.
- **E21-REQ-44 — Kept (parent R25):** WHEN the containers are recreated, the web server shall use the certificate and the authority's account it has.
- **E21-REQ-45 — Another authority (parent R25):** WHERE the operator names a certificate authority, the web server shall ask that one alone.
- **E21-REQ-46 — A name nobody certifies (parent R25):** IF the host name cannot have a public certificate and no authority is named, THEN the start shall end with the two ways out.
- **E21-REQ-47 — No silent change (parent R25):** The web server shall never serve a certificate that comes from another source than the one chosen.
- **E21-REQ-48 — Not obtained (parent R25):** IF the authority refuses or cannot be reached, THEN the web server shall say so in its output and try again by itself.
- **E21-REQ-49 — The authority's question (parent R25):** WHILE a certificate is being asked for, the web server shall answer the authority's question over plain HTTP.

## Invariants & Boundaries

- Binding invariants: INV-2 (refuse, and lose nothing), INV-5 (no secret left lying).
- Must not change: everything story 2 shows with certificate files, by running its group again; the operator's files are never touched.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E21-REQ-42, 45, 49 | Only `SITE_HOST` and the test authority's two settings; the authority asks through the published ports | The sign-in page with a certificate that the authority's root confirms; the authority's log shows the question over HTTP or TLS | Certificates check |
| E21-REQ-43 | Certificates of a few minutes; requests all the time | Another serial number before the first one ends; no request fails; no restart | Certificates check |
| E21-REQ-44 | `docker compose down` and `up`, and a new image, with the authority stopped | The same serial number at once; no new account | Certificates check |
| E21-REQ-48 | The authority stopped at the first start, then started; the authority refuses the name | A line that says so, without a secret; plain HTTP goes on answering; the certificate comes by itself | Certificates check |
| E21-REQ-46 | `survey`, `survey.internal`, `survey.local` without an authority; the same with one | Refused with the two ways out; accepted | Unit test |
| E21-REQ-47 | `automatic` with an internal name and a named authority; `files` with a certificate for another name | The authority's certificate, never one the web server made; refused | Certificates check; https check |
| E21-REQ-42, 45 | The settings the web server gets as delivered, read and not run | One authority, Let's Encrypt's address, no second one; with `ACME_DIRECTORY` that one alone | Unit test on `caddy adapt`'s output |
| INV-5 | The output of the web server and the volumes of the application after all this | No private key, no account key | Certificates check |

Verify: Against a private certificate authority with certificates of a few minutes: the sign-in page opens with a trusted certificate, a later connection shows a renewed one, and recreated containers ask for none.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/epic-run-site-survey-design-on-your.md, sections Requirements, Invariants and Boundaries
- decisions — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-1, AD-16, AD-17, AD-21)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Files: `site-studio/deploy/selfhost/`: `Caddyfile`, `start-web.mjs` and its rules, `docker-compose.yml` (the volume `certificates-kept`, the settings), `.env.example`; `server-tests/selfhost-certificates.mjs`; `.github/workflows/test.yml` (one step, on x64); `package.json`.
- Tests worth running: the certificates check; the image check's group `https` once more, because the same settings file serves both ways; unit tests of the rules. Show that the checks can fail by putting in, one at a time: keep the certificates in memory instead of the volume; name the authority only globally (an internal name then gets a certificate the web server made); set the renewal later than the certificate's end; drop the authority's root.
- The web server looks for certificates to renew every 10 minutes. The test sets a shorter time (`RENEW_INTERVAL`); the README names it as for tests only.
- The authority reaches the web server through the ports published on the host (80 and 443 in continuous integration, where they are free). This way was not tried on 2026-12-31: the trial used the authority's flags for other ports, inside Docker's network. Try it first.
- The result file says in one paragraph what stays unproven (D-2, 9), and that paragraph goes to 9.1 in `deferred-work.md`.
- Before the first run, see that the settings name the test authority: a forgotten setting would ask Let's Encrypt.
