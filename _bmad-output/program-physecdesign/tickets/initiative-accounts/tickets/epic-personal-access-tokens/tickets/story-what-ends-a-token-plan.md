---
ticket: 4
title: 'Story 1.19, spec 4: What ends a token'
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

> **Touches access rules. Build with an Opus implementer (D-1). Owns criteria 22, 29, 30, 38, 51; supports 40.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 3.

## Intent

**Problem:** A token ends only when someone revokes it.

**Approach:** One function of the store ends a set of tokens with a reason; each event calls it in its own step. An alarm kind records expiries. Builds to D-3, D-17, D-18, D-22.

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
- `TokenStore.end(which, reason, actor, at)`: for each token of the set with no recorded end, writes when and why, deletes the hash, appends one entry. One already past its own expiry is recorded as expired, whatever the event (the second to last row).
- Who acts, and the mark "Administrative change" (`viaAdministration`); the token's owner is always the subject:

  | Reason | Kind | Actor | Marked |
  |---|---|---|---|
  | owner | `token_revoked` | the owner | no |
  | administrator; deactivated | `token_revoked` | the administrator | yes |
  | reset link; recovery code | `token_revoked` | link holder; code holder | no |
  | maximum lowered, the new expiry is past | `token_expired` | the administrator | yes |
  | maximum lowered, the new expiry is to come | `token_shortened` | the administrator | yes |
  | past its own expiry, found by the alarm or by any event above | `token_expired`, with no further reason | `installation` | no |

- Deactivation: in `AccountAdminStore.deactivate`'s step, the administrator acting. Reset link and recovery code: in each `use` step, the actor that entry already has (link holder, code holder). Not inside `endAllSessions`, which other changes use too.
- Removal from a project: `MembershipStore.removeMember`'s step deletes the project from that person's chosen lists. The token stays, even with nothing left. No entry beyond `member_removed`.
- A lower maximum, in build 2's save step: every live token whose expiry is later than its creation plus the new maximum gets that expiry, `shortened_at`, and one `token_shortened`; one whose new expiry is not later than now ends as expired. The reply counts both. A higher maximum changes no token.
- The alarm kind `access_tokens`, in a small job beside `emailJob.ts`: at a token's expiry, ends it as expired with the actor `installation`; deletes rows 30 days after their end, with their projects. The end of a token past its own expiry is that expiry time, however late the alarm. The end of one that a lower maximum makes expire is the time of the save, so that it stays listed for 30 days; Activity gives that time as its expiry. Like `EmailJob.moveTo`, it never sets again the time that fired. Its due time is the earliest of those, set after each step that can change it, in the same turn. It never throws for one row; a fault comes again in a minute with one log line naming the event only.
- A token is refused, listed and counted as expired from its time on, whether or not the alarm has run. Any event that ends tokens also records those past their expiry, so no hash outlives a revocation.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Ending tokens on any other account change than D-3 rules.

**Never:**
- End a token outside the step of the change that causes it.
- Delete or change a log entry.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Deactivate with 3 live and 1 ended; reactivate | the administrator | 3 entries; all stay ended |
| Last administrator refused | deactivate | nothing ended |
| Removed from a project, then added back | a chosen list of two, of one; an "all" token | gone from both lists; "None left"; the "all" token unchanged |
| Reset link used (issued, emailed); recovery code used | 2 live tokens | ended, with their reason; a refused use ends none |
| Own password change, both "sign out everywhere", email, role and two-step changes | 1 live token | still live |
| 365 to 30 with tokens made 1, 40 and 400 hours ago and 40 days ago | the save | shortened, or ended, by the rule; one entry each; the counts |
| 365 to 30 with a token made 100 days ago | the save; 29 and 31 days later | expired now, with its reason; still listed; gone |
| A shortened token | the list before and after it expires | "The longest lifetime was lowered." both times |
| A token past its own expiry, unrecorded | owner's and administrator's revoke, deactivation, a lower maximum | one `token_expired` by the installation, not marked, each time |
| 30 to 365 | the save | no token changed |
| The alarm at, before and after an expiry; two at the same time; the object restarted between | an injected clock | one entry for each token, once |
| The clock set back during a run; an alarm an hour late | the job | the next expiry still recorded; the end is the expiry time |
| The email job due at the same time | both kinds | both run; neither removes the other |
| 30 days after the end, less and more a second | the list | there; gone, with its projects |
| An inactive account (deferred row 903 (d)) | any way to a live token | none |

## Files in scope

`server/installation/tokenStore.ts`, new `server/installation/tokenJob.ts`, `agentAccessStore.ts`, `accountAdminStore.ts`, `membershipStore.ts`, `resetLinkStore.ts`, `adminRecoveryStore.ts`, `Installation.ts`; `shared/activity.ts` (`token_shortened`); new `server-tests/access-tokens-ending.test.ts`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; the existing tests of each changed store pass unchanged. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 3, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- A token's name (`accessTokenNameField` in `shared/accessTokens.ts`) is also refused when it holds a double quote or a hidden character:
  - a double quote: U+0022, and any other quotation mark that the Activity sentences put around a token's name (read `shared/activity.ts`; if they use only U+0022, the curly double quotes U+201C and U+201D are refused with it all the same, since they read as one);
  - a hidden character: any character of Unicode's general category Cf (format characters, the zero-width ones among them), anywhere in the name. An emoji joined with U+200D is refused with them; that is accepted.
- The rule is one shared definition, used by the server's input and, in build 10, by the Create panel. Tests in `server-tests/access-tokens-store.test.ts` or the shared unit tests: each refused character at the start, in the middle and at the end; ordinary names with an apostrophe, a hyphen, brackets, accents and an emoji without a joiner still pass; the example of build 3's question 1 is refused.
- The sentence for a name that is not valid is the one now in `wording.md`. This build writes no screen; if a constant or a comment carries the old sentence, it is corrected.
- A name already stored is not changed or refused later: the rule applies when a token is made.

## Build record

Building on branch `claude/story-1-19-build-4-99e618`, from `story/1.19` at `dd4eb64` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

How the building session reads the points the spec leaves open:

- **`TokenStore.end(which, reason, actor, at)`**: `which` is one token's id or one account's id; `reason` is one of `ACCESS_TOKEN_REVOKED_REASONS`; `actor` is the actor as the caller's own entry has it (`ActivityAppend["actor"]`). `viaAdministration` follows from the reason (`administrator`, `deactivated`). No "every token" form is built: story 8.7, its only caller, adds it (D-22). `revoke` keeps its own checks and ends through `end`. The administrator's revoke is tested by calling `end`; its route is build 4b's.
- **A lower maximum** is a second method of the store, over every token with no recorded end, by the same private writer of an end. One already past its own expiry is recorded first, as everywhere, and is in neither count. One that expires now gets `expires_at`, `shortened_at` and `ended_at` all at the save's deciding time, so the list, its 30 days and Activity agree. "Not later than now" includes exactly now. It runs only when the saved maximum is lower than the stored one, whether agent access is on, off or changed by the same save. A shortened token that later passes its expiry is recorded by the installation without `maximumLowered`; the list still shows `expiryLowered`.
- **Order of entries in a step:** the change's own entry, then the tokens', oldest token first.
- **Removal from a project:** a method of `TokenStore`, the tables' one writer, deletes the project from all of that person's tokens, ended ones too.
- **Construction:** `TokenStore` is built after the stores that now call it. A store built before it gets what it needs as a constructor argument that is called late, as `TwoStepStore` does.
- **`token_shortened`**: detail `{ name, from, to, viaAdministration? }`, the owner the subject; last kind of the group `access_tokens`; words exactly as in `wording.md`, Activity, "Expires sooner". Only an account may be its actor.
- **`TokenJob`** (kind `access_tokens`), built with the storage, the schedule, the token store and a clock that tests replace. A run: (1) each token with no recorded end whose expiry is not later than now is ended as expired; (2) then each row whose end is 30 days ago or more is deleted with its projects, in the same run if both are due; (3) then the next due time, or the kind is cancelled when no token is left. Each row is a step of its own: one that fails is rolled back, costs one log line that names the event only (`access_token_row_failed`), and comes again in a minute; a fault of the run itself likewise (`access_token_job_failed`). Nothing escapes the job but a storage that also refuses the last write, as `EmailJob.run`.
- **The due time** is the earliest of every unrecorded expiry and every end plus 30 days. One method of the job sets it, called in the same turn after each operation that may have changed a token: create, revoke, deactivate, both `use` operations, the agent-access save. A refused operation sets nothing. If rows are held back by a fault (the earliest due is already past and the kind is set within the next minute), that time is kept, so no other operation makes the failing row run at once. Never the time that fired (`EmailJob.moveTo`).
- **The name rule:** one refused set in `shared/accessTokens.ts`: U+0022, U+201C, U+201D and `\p{Cf}`, which contains every `Bidi_Control` character. It is asked after trimming, as the rest of the rule; `trim()` removes U+FEFF at either end, so a name with it there is accepted without it and nothing hidden is stored. Every other character of the set is refused at the start, in the middle and at the end. Replies and stored names keep their wider bound.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check. No Wrangler deploy or Cloudflare call. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once. Write the tests first, check by check: add empty or wrong stand-ins for new modules and methods where needed so that each new test fails for its own rule and not because something is missing. Where that is not possible, break the finished rule afterwards, one at a time, see the test fail, and restore it. Report which tests failed first for their own rule, which were shown by a break, and which by neither. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, and is reported with the reason. `browser-tests/activity.spec.mjs`, if affected, is run by its full path with forward slashes, with `--config browser-tests/playwright.config.mjs`, `--project=chromium` and then `--project=webkit-iphone`, and `--output` in a folder outside the repository; never the whole suite. Report a contradiction or a gap instead of filling it.

### Built 2026-12-20

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`; the three reviewers each started on `opus` at medium effort, as asked. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (the implementer's report). The new file had 38 tests before the review: 31 failed first for their own rule, against stand-ins; six were shown by breaking the finished rule afterwards (the last administrator refused; the owner's revoke of a token past its expiry; a higher or equal maximum; the actor the log accepts for `token_shortened`; no due time after a refusal; what ends no token, which had first failed on a wrong field name of its own). One was shown by neither, "An inactive account gets no live token": it passed from the start, since the gate and the ticket rules of earlier builds already give it. The name rule's test and the unit tests of `token_shortened` failed first. The three tests added in the review, and the three made stricter there, were each seen to fail with their rule broken.
- **Outside the files in scope:** `shared/routes.ts` and `shared/settings.ts`, one comment each that said "until build 4"; `tests/activity-describe.test.mjs`, below.
- **Earlier tests changed:** `tests/activity-describe.test.mjs`: 40 kinds instead of 39, the fourth kind in the group "Access tokens", a case for its words and checks of its detail. `server-tests/access-tokens-store.test.ts` gained the name rule's test; none of its tests changed. The existing tests of the changed stores pass unchanged.
- **The actor of `token_shortened`:** the store only ever writes an account. The log's writer refuses the installation and a network address, but, as for every kind, has no rule against a link's or code's holder or the host. Left so: `activityLog.ts` is out of scope.
- **Counts of a lower maximum:** tokens found past their own expiry are recorded by the save and are in neither count.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,501 passed; `npm run test:server` 105 files, 2,203 passed; `npm run build` passed; `browser-tests/activity.spec.mjs` 39 passed in `chromium`, 37 passed and 2 skipped (the existing skips) in `webkit-iphone`.

**Not shown:** Linux and CI; Cloudflare, so also its alarms there; a self-hosted server (the `smoke:selfhost*` scripts were not run). The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 19 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, E1: if setting the due time fails after the step, the reply is an error although the change was made; for a new token, its only reply is lost | low | Rejected: only a failing storage does this, the email job's wake-up behaves the same, and a lost reply to Create is accepted limit 8. Catching it would leave an alarm unset behind a success |
| B2, E2: tokens that exist with no due time get none until the next operation that sets one | low | Rejected: only a local installation with tokens made by build 3 can be so. Such a token is refused and listed as expired in time all the same |
| B3: a token whose account is missing makes a lower maximum fail as a whole | false | Accounts are never deleted, so it cannot be reached; a fault there must undo the save |
| B4: a row that always fails is tried every minute for ever, its line naming no row | low | Rejected: the spec rules the minute and a line that names the event only |
| B5: no limit on the rows of one run or one save | low | Rejected: accepted limit 7 for the save; a run is a few short statements for each token |
| B6: no index for the job's queries | low | Rejected: few rows, kept 30 days |
| B7, E4: hidden characters outside category Cf pass inside a name (U+3164, U+115F, U+034F, U+2800, variation selectors) | medium | Not changed: the ruling names category Cf. Question 1 |
| B8, E3: other marks that look like a double quote pass (U+201E, U+201F, U+2033, U+FF02, U+02BA) | medium | Not changed: the ruling names the three refused. Question 1 |
| B9: the summaries of four routes do not mention tokens | low | Not changed: `wording.md` lists the approved summaries and has none for these. Question 2 |
| B10: the job repeats part of `EmailJob` (the time that fired, the held-back minute) | low | Not changed: sharing it changes `EmailJob` or the object's base, out of scope. Note 1 |
| B11: `end` answers nothing and does not say that it checks no owner | low | Fixed: its comment says so. An answer is added when a caller needs one |
| B12, V1: no test that a token's entry that cannot be written undoes a used reset link or recovery code | medium | Fixed: a test for each |
| B12: the same for a removal from a project | medium | Fixed: a test |
| B13: the real alarm's test is tight on a slow machine, and its last check proves nothing | low | Fixed: 5 seconds, the alarm's time asserted, the check dropped |
| V2: the job's fault tests drop any other console line | medium | Fixed: they compare all that the failing run logs |

**Questions for the product owner:**

1. Should the name rule refuse more than it does now? It follows the ruling to the letter. Two gaps remain: marks that look like a double quote (such as „ or the full-width ＂), and blank characters that Unicode does not class as format characters (such as U+3164). With either, a name can still look as if it ended its quotation in Activity, or look the same as another. Recommended: refuse both, keeping the emoji sign U+FE0F; the sentence stays as it is.
2. Should the route summaries of deactivation, reset link use, recovery code use and removal from a project say what now happens to access tokens? They are text in `shared/routes.ts`, shown on no screen today.

**Notes for the orchestrator:**

1. The rule "never set again the time that fired" now stands in two jobs. A third kind of alarm work should move it into `AlarmSchedule`.
2. Build 4b calls `tokens.end({ tokenId }, "administrator", actor, at)` in its step after its own checks, wrapped in `settingTokenJob`. `end` answers nothing for an unknown or ended token, so 4b decides `access_token_not_found` first.
3. Story 8.7 adds the form of `end` for every token and its own reason; none is built here, since nothing would call it.
4. U+FEFF at either end of a name is taken off by the trimming, not refused; the stored name does not hold it.

## The orchestrator's verdicts (2026-12-20)

Checked: the report; `server/installation/tokenJob.ts` read in full; the changes to `tokenStore.ts`, `shared/accessTokens.ts` and the five stores that call the token store read in the diff; `Installation.ts` and the tests by the report. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. The files changed outside the scope are two comments and one test file: accepted.

- **Question 1** (marks that look like a double quote, and blank characters outside category Cf, still pass in a name): put to the product owner, since it is security; recommended that both be refused, keeping the emoji sign U+FE0F, the approved sentence unchanged, in build 4b.
- **Question 2** (the summaries of four routes do not say what happens to access tokens): put to the product owner, since it is wording; recommended that they say so, with the text proposed for approval in the evidence build.
- The choices the report asks to check: a token that a lower maximum makes expire gets the save's time as its expiry; one found past its own expiry during such a save is in neither count; the change's own entry comes first, then the tokens', oldest first; no form of `end` for every token until story 8.7 needs it. Accepted.
- Review findings rejected or left (B1 to B6, B10): accepted as answered. B2 (a token made by build 3 has no due time until the next operation that sets one) can only be so on a developer's machine, since nothing of the story is released.
- Note 1 (the rule "never set again the time that fired" stands in two jobs): entered in `deferred-work.md` when the story is done, for the story that adds a third kind of alarm work.
- Note 2: for build 4b, which reads this file. Note 3: for story 8.7, with build 3's note 2. Note 4 (U+FEFF at an end of a name is trimmed, not refused): accepted.
- Tests first: one test ("An inactive account gets no live token") never failed, since earlier builds already give it; accepted as a check that stays.
- Not shown, carried to the evidence build: Linux and CI; Cloudflare, its alarms among them; a self-hosted server. The fixes after the review had no second review.
