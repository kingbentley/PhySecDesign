---
ticket: 6
title: 'Story 1.19, spec 6: Every route, with both kinds of token'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
baseline_revision: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
---

> **Touches access rules and secrets (tests, and fixes they call for). Build with an Opus implementer (D-1). Owns criteria 12, 13, 14, 35, 36, 41, 53.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 5.

## Intent

**Problem:** Five stories left their routes untested with tokens, and a new secret column could reach the log unnoticed.

**Approach:** Tests that walk the declared routes, so a later route cannot be forgotten, and a search that knows every column. Product code changes only for a fault they find.

## Boundaries & Constraints

**Rules of the story (every build):**
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- A token is stored only as its SHA-256 hash, never in clear, and never sent to the installation object.
- Any screen: theme tokens and shared classes and components (standing rules 16 and 17, `site-studio/AGENTS.md`). Shared components carry generic mechanics only and hold no business state; the page owns content, values, errors, busy and focus.
- No Wrangler or Cloudflare call without the product owner's go-ahead.
- Targeted local checks only, never the whole browser suite.
- An `opus` implementer; review subagents on `opus` at medium effort (the product owner's explicit instruction, D-1). The report says which model and effort each review ran on.
- Commit hooks are never skipped. In repository files write "the product owner", never a name.

**Always:**
- `token-routes.test.ts` walks `SERVED_ROUTE_LIST`. Each route has a sample input in one table, typed by route id, so a new route without one does not compile. For each gated route, both kinds of token, of an Editor, a Viewer, a non-member and an administrator: the answer its class gives. Person-only and administrator-only: `needs_a_person`, the handler never called and nothing written, seen from the object's calls and the tables' contents.
- An administrator's token on the administrator's own account, for each route of stories 1.10 and 1.11.
- `settingsEmail` is called with no password or key in its sample input.
- Every public route: the same answer with and without a token, valid or not; the two recovery routes, `passwordForgot` and `session` named. A signed-in browser's session read with a bearer header beside its cookie answers signed in.
- The reviewer-link and update-secret test routes refuse both kinds. They refuse everything today: the dated line of `deferred-intake.md` says who adds the check.
- The gate's tables of stories 1.8 and 1.9 (`gate.test.ts`, `gate-routes.test.ts`) are run again for both kinds of token.
- `activity-secrets.test.ts` classifies columns: each table's `PRAGMA table_info` is compared with an expected list, so a new column fails until it is classed. `access_tokens.token_hash` and the ticket table's secret columns are secret-bearing.
- `token-secrets.test.ts`: makes a token, uses it on both read routes and the draft-change test route, gets it refused in each way, sends it in an address, revokes it; then searches every column of every table, every log line the server wrote and the Activity export for it. A failure names the place, never the value.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any fault whose repair changes a rule of build 5.

**Never:**
- Print a token, a hash or a reply that may hold one when a test fails.
- Except a route from the walk without its reason beside it.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Every gated route x both kinds x four owners | the sample input | as its class says |
| A route with no sample | a planted declaration | does not compile, or the walk fails |
| `projectCreate` with each kind | an owner who may create | `needs_a_person`, no project |
| A planted new column; a planted token in a log entry | the search | fails, naming table and column |
| A build without test routes | the production list | the same walk without them |

## Files in scope

New `server-tests/token-routes.test.ts`, new `server-tests/token-secrets.test.ts`, `server-tests/activity-secrets.test.ts`, shared helpers in `server-tests/`; product files only for a fault found, each named in the build record.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`.

**Done:** every row passes; each deferred row marked build 6 in `deferred-intake.md` has its test named in the record. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-6-10319e`, from `story/1.19` at `0bfa136` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first the build record and the orchestrator's verdicts at the end of `5-the-gate-accepts-a-token.md`, the rows of `deferred-intake.md` marked build 6, and both `AGENTS.md` files.

How the building session reads the points the spec leaves open:

- **Helpers.** What `token-gate.test.ts` has of its own and this build needs too (making a token of an account, sending a request as an agent, the reply's code, all tables as one text, the console kept in a list, agent access on or off) moves to a new `server-tests/token-helpers.ts`, and `token-gate.test.ts` imports it: a move, with no change to what any of its tests asserts.
- **The sample table** has two parts, each typed by route id: `Record<keyof typeof ROUTES, ...>` and the test routes' ids. `testUnclassified` is in it. A sample may be a function of the test's world (ids of real accounts, projects, invitations and tokens). Every sample is checked against its route's input schema, since a token is refused before its input is looked at and a wrong sample would prove nothing. No password, key or code is in any sample but as a value made at run time; `settingsEmail` has none at all.
- **The walk** is a function of a list of routes, so that a planted declaration without a sample can be given to it and is seen to fail, named by its id. It takes the answer from the route's declared class and project field. That the class itself is the right one is pinned by `route-classes.test.ts`, which is not repeated.
- **Owners:** an Editor of the project, a Viewer, a person who is no member, and an administrator who is no member. Build 5's table has the administrators who are members.
- **"Never called and nothing written"** for a refused route: the only call to the object is one `admitToken`, and all tables read the same before and after. As a control, so that this is not empty: the same sample sent by a signed-in person the route accepts gets past the gate and calls an operation of the route's own, for every person-only and administrator-only route. The control may run in an installation of its own, since some routes sign out or deactivate.
- **An accepted read route** answers 200 for who may read and names only what the owner reaches. The session's own answer to `projects` for the same owner is the comparison where it applies.
- **The administrator's own account:** every route of stories 1.10 and 1.11 that takes a `userId`, with the token's owner's own id, both kinds. `invitationCancel` takes none and is in the walk.
- **Public routes:** the answer with no header, with a live token, with an unknown one and with a malformed one. The same answer is the same status, body and headers, with cookies compared by name and attributes and values made anew for each reply left out by name, each with its reason. Each route is shown at its success where that can be made, with an invitation, link or code of its own for each request, else with the reason beside it. The object's calls are the same too, `admitToken` never among them. For a route with the origin rule, the same without the app's origin and header: a token does not switch the rule off.
- **The reviewer-link, update-secret and unclassified test routes:** the same refusal as without a token, `admitToken` not called.
- **The gate's tables:** the rows of `gate.test.ts` and `gate-routes.test.ts` (callers by class; a change of role, membership or account between two requests; the page binding; the actor) run for both kinds in `token-routes.test.ts`, with a token's answers by D-7 and D-9. The two files do not change. What build 5's `token-gate.test.ts` already shows for both kinds is named in the report, not written twice.
- **A build without test routes:** one more project in `server-tests/vitest.config.mjs`, with `__SITE_STUDIO_TEST_ROUTES__` false, runs `token-routes.test.ts` alone, so that the walk sees the list a production build has. What needs a test route is skipped there by a condition on `TEST_ROUTES_ON`, and one test states which list is walked, so that neither project can pass with the wrong one.
- **The acceptance seed route** is in no list of these two projects. Its reason stands beside the walk, and `activity-seed.test.ts` gains one test that it answers both kinds as its class says.
- **Columns.** In `activity-secrets.test.ts` every table, the two log tables included, has its full list of columns, each secret-bearing or not; `PRAGMA table_info` must give exactly that list. The column the spec calls `access_tokens.token_hash` is `hash`. The check names table and column for one that is new, missing or unclassed. It is a function that a second, short test runs on an installation with a planted column and with a planted table.
- **`token-secrets.test.ts`** searches for the token, the 43 characters after its prefix, its first and last 8 random characters, and its hash. While the token is live the hash may stand in `access_tokens.hash` alone; after Revoke, nowhere. It searches every column of every table (text, numbers and blobs, the latter as text and as hex), the object's key-value storage, every console line of the Worker and of the object (a planted line of each proves that both are seen), the Activity export as the page makes it, and every reply but Create's. The ways of being refused are all of D-7's that a token can meet today; where one needs another kind, reach or state, with further tokens searched for in the same way. A planted token in an entry, in a log line and in the export is each found, and the failure's text is seen not to hold the value.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check: compare with `includes` or a boolean, never with a matcher that prints the value, and never print a reply that may hold one. `refusalOf` is not used with a token. No Wrangler or Cloudflare call; no real email service. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`, nor any file of the main checkout. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once. These are tests of code that exists, so most pass at once. For each kind of check (each route class admitted or refused for each kind of token, the project limit, public routes, the test classes, the secret search of each place, the columns), break the product's rule or plant the secret, one at a time, see the test fail for that reason, and restore it; report each break with the test that failed and what it said. Show the same for a production route added to `shared/routes.ts` with no sample: the type checker's error, and the walk's failure. At the end `git diff` shows no product file changed but for a reported fault. A fault in the product: where the fix is plainly what the spec rules, fix it and name it with the test that found it; where security, access or visible wording is not settled, do not decide it: mark the test as expected to fail with the reason and report the question. A file outside "Files in scope" is changed only if it must be, and is reported with the reason; so is each change to an earlier test. Report which test covers each matrix row, each criterion of this build and each row of `deferred-intake.md` marked build 6. Keep the tests short and in the manner of `token-gate.test.ts`; comments in plain English, no names of real people. Run `npm run typecheck`, `npm test` and `npm run test:server` at the end and report the exact counts.

### Built 2026-12-20

By `bmad-build` (BMAD 6.12.4). Tests and review fixes by one implementer subagent on `opus`; the three reviewers (Blind Hunter, Edge Case Hunter, Verification Gap) each started on `opus` at medium effort, as asked. No product file changed: the tests found no fault. `sprint-status.yaml` and `deferred-work.md` were not changed. No screen changed.

- **Tests first:** these are tests of code that exists, so they passed at once. Each kind of check was shown to fail instead, by breaking the product's rule or planting the secret one at a time and restoring it (below).
- **Files:** new `server-tests/token-helpers.ts`, `token-routes.test.ts`, `token-secrets.test.ts`. Changed: `activity-secrets.test.ts` (every column classed), `activity-seed.test.ts` (one test), `vitest.config.mjs` (the project "production-routes", test routes off, `token-routes.test.ts` alone). Outside the files in scope: `server-tests/env.d.ts`, the type of the value that tells a test its project; `tests/route-class-build.test.mjs`, from the review, one test that the production-routes project exists, is off and includes a file that exists.
- **Earlier tests changed:** `token-gate.test.ts` imports the helpers moved to `token-helpers.ts`; no assertion changed. `activity-secrets.test.ts`: the table check became a column check (`columnFaults`, reading `PRAGMA table_xinfo`, a superset of `table_info` that also lists generated columns), with a test that plants each kind of fault. `codeOf`, moved, answers "undeclared reply, status N" in place of throwing on a reply that is no declared refusal (from the review).
- **Matrix:** every gated route x both kinds x four owners: `token-routes.test.ts` "Every gated route x both kinds x four owners" (eight walks, two on the administrator's own account, two with a token limited to a project the owner is not in). A route with no sample: the type checker (`TS2741`, shown) and "A route with no sample: the walk fails and names it". `projectCreate`: "projectCreate with each kind…". A planted column; a planted token in a log entry: `activity-secrets.test.ts` "Columns", `token-secrets.test.ts` second test. A build without test routes: the project "production-routes" and "The list walked".
- **Criteria:** 12 and 13 the walk, the signed-in control and the page binding; 14 "Public routes" (each of 15) and the walk for the reviewer-link, update-secret and unclassified routes; 35 the `projectCreate` test; 36 the walk; 41 `token-secrets.test.ts` and `activity-secrets.test.ts`; 53 the walk and "The gate's tables of stories 1.8 and 1.9", with build 5's `token-gate.test.ts` table (Editor, Viewer, no member, three administrators on the test routes; reach), which is not written twice.
- **Deferred rows marked build 6:** DW 932, 935, AL 463 and DW 1005: the walks on the administrator's own account, which assert that the seven routes of stories 1.10 and 1.11 that take a person are among them. DW 1075 (`allProjects`), 1166 (`activity`), 1234 (settings, `projectCreate`), 1522 and AL 498 (`settingsEmail`, `settingsEmailTest`, `invitationEmail`): the walk; `passwordForgot` in "Public routes". DW 1116: "Public routes", `adminRecoveryRead` and `adminRecoveryUse`. DW 1205: the column check. DW 1701: the walk, and "settingsEmail's sample holds no password and no key".
- **Breaks shown** (the implementer's record; each restored): person-only admitted; administrator-only admitted (also the seed route's test); only read-only tokens refused on those classes; the first decision skipping the class ("invite: called admitToken, createInvitation"); last use written before the class check ("wrote something"); a read-only token on a draft change; a Viewer may change; an administrator reaching every project; an administrator's list not cut; an actor without `via`; a public route looking up the token; the origin rule off for any bearer; a bearer hiding the cookies; reviewer-link, update-secret and unclassified routes let through; the gate refusing one route to everyone (the control); a password in `settingsEmail`'s sample; a sample that is no valid input; the Worker logging the header, the object logging the hash, the address check logging the address; the hash in an entry and in the export; the hash in key-value storage, kept in another column after the end, and echoed in a refusal's header; a new column in `access_tokens` and in `activity_log`; a production route without a sample (the type error and the walk in both projects); the production project with test routes on. From the review: email left working (owner's notices waiting); a write on `project_not_found`; a refusal naming the project in a header; the chosen list ignored by the gate and by the list; a refusal answered as plain text; `table_info` for `table_xinfo`, and each new branch of `columnFaults`; the hash's base64url form; the production-routes project renamed, set on, or without its define. One planted break was not caught: a refusal naming the entered keys as its `field`, which `refusalBody` already drops before the reply.
- **Choices to check:** ten person-only and administrator-only routes cannot succeed with a sample, since no sample holds a real password or key; their control expects the route's own operation's refusal (`PAST_THE_GATE`, with reasons). Email counts as working only while `passwordForgot` is tested, set by writing `verified_at`, so no message is sent. Public replies are compared whole but for cookie values. The secret search covers D-7's refusals that exist today; 6, 11 and 14 come with builds 7 and 8.

**Checks** in `site-studio/`, run by the building session on the final tree (Windows): `npm run typecheck` clean; `npm test` 1,503 passed; `npm run test:server` 110 files, 2,358 passed and 6 skipped (the gate-table tests in the production-routes project, which has no test routes). The server log holds no token. `npm run build` not run: no product file changed.

**Not shown:** Linux and CI; Cloudflare; a self-hosted server. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap (its gap finding V1, its other findings V2 to V4). All 28 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, B2: email works while `resetLinkUse` issues links, so owner's notices wait and the job sends them, to no stand-in in the new project; the comment says nothing is sent | medium | Fixed: email works only around `passwordForgot`, put back in `finally`; each public test checks no notice waits |
| V1: the production-routes project can match no file and the run stays green | medium | Fixed: a test in `tests/route-class-build.test.mjs` |
| B5, E1, V2b: the walk does not check that `project_not_found` and `access_changed` write nothing | medium | Fixed: every refusal compared; only the token's last use may differ there |
| B6, E2: refusals are not searched for an unreachable project | low | Fixed: the whole reply, headers included |
| V2a: no walk with a token limited to chosen projects | low | Fixed: two walks, one per kind |
| B7, E3: an undeclared reply throws and ends the walk without naming the route | low | Fixed: `codeOf` answers "undeclared reply, status N" |
| B3, E4, E5: `columnFaults` misses a table listed only in `OTHER_COLUMNS`, and one classified twice | low | Fixed |
| B4, V3: "no such table" and "classified twice" shown by no test | low | Fixed: the planted test shows every kind |
| E6: a generated column is not in `table_info` | low | Fixed: `table_xinfo` |
| B12 (in part): a hash as base64 is not searched for | low | Fixed: base64 and base64url, both planted |
| B11: no once-valid token is sent to a public route; none with agent access off | low | Expired token added. Agent access off not added: each case already shows the object is not called for a public route, so no setting can be read |
| B12 (in part), E7: a `Map` or `ArrayBuffer` in key-value storage reads as `{}` | low | Rejected: the server stores nothing in key-value storage; the search reads it only as a guard |
| B8, E8, E9: `logged` loses an error nested in an object or its cause, misses `console.dir` and others, and throws on a cycle | low | Rejected: every console call of `server/` writes one string (read), so none of these can occur |
| B9: the walk throws away the closed classes' console lines | low | Rejected: the reply and the object's calls are compared there; the line is the existing `route_without_class`, and `token-secrets.test.ts` searches it |
| B10: `secondStep` uses up a list of ten recovery codes | low | Rejected: one run uses seven; a shortage fails loudly as an invalid sample |
| B13: refusal steps 6, 11 and 14 are not in the secret search, with no reminder | low | Not changed here: builds 7 and 8 add them. Note 1 |
| B14: the public samples depend on module state filled in one `beforeAll` | low | Rejected: only "Public routes" sends them; the walk skips public routes |
| V4: the header of `shared/testRoutes.ts` says the test routes are on in the server tests, and one project now turns them off | low | Not changed: a product file, and the sentence still holds for the configuration's own define. Note 2 |

**Questions for the product owner:** none.

**Notes for the orchestrator:**

1. Builds 7 and 8 should add their refusals (limits; operation identifiers) to the flow of `token-secrets.test.ts`, and their routes' samples to `token-routes.test.ts`, which will not compile without them.
2. `shared/testRoutes.ts`'s header could mention the production-routes project when a build next touches it.
3. `token-routes.test.ts` runs twice, once in each project.

## The orchestrator's verdicts (2026-12-20)

Checked: the report; the diff's summary (tests and the server tests' configuration only, no product file); the changes to `server-tests/env.d.ts` and `tests/route-class-build.test.mjs` read; the three new test files by the report, not line by line. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. No question for the product owner. The two files changed outside the scope are a type declaration and a test: accepted.

- The choices the report asks to check: ten person-only and administrator-only routes whose signed-in control expects the route's own refusal, since no sample holds a real password or key; the third Vitest project "production-routes" for a build without test routes; email counted as working only around `passwordForgot`; `PRAGMA table_xinfo` for the column check. Accepted.
- Tests first: tests of code that exists; each kind of check was shown to fail by a break or a planted secret, by the implementer's record, which the building session read and did not watch. One planted break was not caught because the server already drops it before the reply. Accepted.
- Note 1: builds 7 and 8 add their refusals to `server-tests/token-secrets.test.ts` and their routes' samples to `server-tests/token-routes.test.ts`; written into both build specs.
- Note 2 (the header of `shared/testRoutes.ts` could mention the production-routes project): build 7 or 8 corrects it if it touches the file; else entered in `deferred-work.md` when the story is done.
- Note 3 (`token-routes.test.ts` runs twice): accepted; it is the point of the second project.
- Review findings rejected or left (B8 to B10, B12 in part, B13, B14, E7 to E9, V4): accepted as answered.
- The six skipped tests are the gate-table tests in the production-routes project, which has no test routes; they run in the other project.
- Not shown, carried to the evidence build: Linux and CI, Cloudflare, a self-hosted server. `npm run build` and the browser files were not run, since no product file changed. The fixes after the review had no second review.
