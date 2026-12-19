---
title: 'Story 1.18, spec 7: The invite panel and the secret fields'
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

> **Touches no server rule; texts, a shared rule and how three fields look: a Sonnet implementer may build it (D-23). Owns no criterion; supports 19.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build` once its condition below is met.**
> After build 6.

## Intent

**Problem:** The invite panel keeps its own copy of outcomes and time, three secrets repeat one rule, and browsers may offer to keep them.

**Approach:** Three deferred items, and the panel's one new line. Builds to D-10 (the wait), D-18, D-19.

## Boundaries & Constraints

**Always:**
- `invitationClient.js` uses `shared/email.ts`' list of outcomes and the one 65-second wait, loaded the way the module loads its other shared rules. A test fails if an outcome has no line. A connection that is not answered still reads "not known".
- One shared helper makes a secret's field: trimmed, a least and greatest length, a pattern. The two keys and the password use it. Each keeps its own limits and sentence; no accepted or refused value changes.
- The panel's one deployment-key line (`wording.md`), whatever the service, so it need not know which is used.
- D-18: look first. Open the built page in each real browser there is, with a throwaway profile and made-up values: what is offered after a save, and what is filled in on a return, with a saved sign-in for the site present. Never the product owner's own profile. Record it in the build record.
- Only if a browser offers or fills: the masked text field for all three, by the plain `@supports` test for the masking style, password fields elsewhere; spelling help, capitals and suggestions off; the label and hint unchanged. No shared component: one screen uses it.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change what a secret may contain.
- Use a real key, password or profile.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each outcome in the panel | answered replies | one line each; the link stays on screen and can be copied |
| An outcome added to the list without a line | a planted one | the test fails |
| Invitation by SMTP | the browser tests' mail server | arrives; "Sent to …" |
| The three rules | the limits' edges for each | as before |
| Masked field, if built | both projects | typed characters not visible; the value saved; axe clean |

## Code Map

`src/admin/invitationClient.js`, `src/admin/SettingsPage.jsx`, `src/admin/settings.css`, `shared/settings.ts`, `shared/email.ts`; `tests/`; the invite and Settings browser files.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server` (shared rules), `npm run build`, and the Settings, email and users browser files in both projects.

**Done:** every row passes; what each browser did is recorded, or which could not be looked at. Each change to an earlier test is listed in the build record with its reason.
