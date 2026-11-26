---
title: 'Story 1.6, spec 9: Acceptance on Cloudflare (optional)'
type: 'acceptance'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-5-two-step-verification/stories/9-acceptance-on-cloudflare.md'
---

> Builds to D-16 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; premise corrected for review findings 32 and 36). Needs specs 1 to 8. **Runs only with Kevin's explicit go-ahead for this run.** If Kevin does not give it, this spec is not built and `deferred-intake.md` row 11 is deferred again to story 1.18, with a dated line in `deferred-work.md` written then. Owns no criterion: supporting evidence for criterion 6 and row 11.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Server tests set `request.cf` themselves, and local runs get Miniflare's (fetched from `workers.cloudflare.com`, or a stand-in with city "Austin"), not Cloudflare's own for the request; whether Cloudflare fills `cf.city` and `cf.country` for a workers.dev request, and what the session list then shows, is unseen; story 1.5 left one deployed check (a failed `wrangler secret put` exiting 0) to the next story with a deployed run.

**Approach:** A record builder tested first (`tests/acceptance-sessions.test.mjs`, written and seen failing before the script: the record keeps outcomes and the country code only, never a city, address, cookie or password), then a script in `site-studio/deploy/acceptance/sessions.mjs`, modelled on story 1.5's `two-step.mjs` but without `wrangler tail`, deploys a fresh test Worker with the deploy command, completes set-up through the API, signs in twice (two cookie jars), reads `GET /api/v1/account`, records for each session whether `city` and `country` are present (never their values in the record beyond the country code) and the address shown as present or absent, ends the other session, then runs story 1.5's check: a `wrangler secret put` under a name with spaces, then `wrangler secret list` for that Worker, recording whether the name appears. It deletes the Worker at the end.

## Boundaries & Constraints

**Always:** the "PhySec Site Studio" account only; the Worker name `site-studio-test-16a` checked free first; the pinned Wrangler; every secret (set-up code, password) generated in memory and never printed, logged or stored; the run record holds outcomes only.

**Ask First:** the run itself (Kevin's go-ahead), any second Worker, any re-run.

**Never:** `wrangler tail` (so row 16's tail code is not reused); a real person's account or address in the record. Local state and traces from earlier local runs may hold the developer's own city (Miniflare's `cf`); none of it goes into the record.

## Checks

| # | Check | Pass |
|---|---|---|
| 1 | Two sign-ins, account read | two sessions, one current; device labels present |
| 2 | Place | `country` present on each (city recorded as present or absent); if absent on both, recorded as "Cloudflare supplied none", not a failure |
| 3 | Sign out everywhere else | the other jar's next session read answers signed out |
| 4 | Failed put | the invalid-name put's exit code and whether the name is in the next list, recorded (row 11) |
| 5 | Clean-up | the Worker deleted and gone from the list |

</frozen-after-approval>

## Verification

Before the run, in `site-studio/`: `node --test tests/acceptance-sessions.test.mjs` (written first and seen failing), then `npm test`. After it: the run record in this spec file under "Run record", with times in UTC; the Worker confirmed deleted.

## Done looks like

Checks 1 to 5 recorded; row 11 closed or re-deferred with the outcome; nothing secret in the record.
