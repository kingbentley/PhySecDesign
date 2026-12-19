---
title: 'Story 1.18, spec 6: SMTP on the Settings page'
type: 'feature'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches a secret in the page (the password as it is typed): build with an Opus implementer. Owns criteria 1, 6 and 10.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build` once its condition below is met.**
> **Does not start before the product owner has ruled build 4's result a pass on both hosts.**

## Intent

**Problem:** An administrator cannot enter a mail server.

**Approach:** The fourth choice, its fields, notes and answers. Builds to D-4 (the form), D-7, D-8, D-9, D-14, D-15, D-19.

## Boundaries & Constraints

**Always:**
- First task: the browser tests' mail server and its certificate. `wrangler dev` gets `NODE_EXTRA_CA_CERTS` from `serve.mjs` for the second sign-in server only. If it does not trust the authority, stop and report.
- Fields in this order: service, server, encryption, port, user name, password, sender. Changing the service clears the typed secrets. Choosing SMTP starts with "From the start" and 465. Changing the encryption changes the port only when it is empty or the other form's usual one.
- The password field is emptied as a save is sent, like the key. "Leave this empty" shows only while host, port and user name are the saved ones; changing one asks for the password before anything is sent.
- Notes by host (D-15); both when not known. The private-network sentence joins "not reached" on a self-hosted installation.
- Every outcome has its line from `wording.md`, the words drawn as text. The HTTP services' lines do not change. The test waits 65 seconds (D-10).
- The unknown service's state (D-14): the list shows no choice as selected until one is made; Save is held until then.
- The question before Off, with its SMTP text.
- Standing rules 16 and 17. The field for the port is a text field for digits.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Show or keep the password after the save is sent.
- Put a rule only on the page.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Set up an SMTP server and test it (1) | both forms | saved, the note, the test accepted, "Email is working" |
| Each failure's line | two from the real test server (wrong password; nothing listening), the rest by an answered reply | the line of `wording.md` |
| The note for each host (6, 10) | the read answered with each host, and with none | the right note; on Cloudflare no word of a deployment setting |
| Another host with a saved password | save without it | "Enter the password for this server and user name.", nothing sent |
| SMTP, then Resend, then Off | each | only the chosen one's fields; the question before Off |
| Unknown service | an answered read | its state; choosing one works |
| Stale, no answer, signed out meanwhile | as 1.17's | the same behaviour |
| Forgot password by SMTP | from the sign-in page to a new password (chromium) | works |
| Style and axe | the group with every field and an error | no serious violation; `expectSharedClasses` |

## Code Map

`src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`; `browser-tests/email.spec.mjs` or a new `email-smtp.spec.mjs` (one file turns email on at a time on that server: follow 1.17's rule and say which), `serve.mjs`, `playwright.config.mjs`, a mail server for the browser tests that reuses build 1's; `tests/settings-client.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and the Settings and email browser files in both projects.

**Done:** every row passes in both projects; screenshots of the group at both sizes are in the hand-over. Each change to an earlier test is listed in the build record with its reason.
