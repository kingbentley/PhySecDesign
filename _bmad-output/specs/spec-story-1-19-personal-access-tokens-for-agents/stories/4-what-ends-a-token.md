---
title: 'Story 1.19, spec 4: What ends a token'
type: 'feature'
created: '2026-12-19'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/wording.md'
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

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; the existing tests of each changed store pass unchanged. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 3, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- A token's name (`accessTokenNameField` in `shared/accessTokens.ts`) is also refused when it holds a double quote or a hidden character:
  - a double quote: U+0022, and any other quotation mark that the Activity sentences put around a token's name (read `shared/activity.ts`; if they use only U+0022, the curly double quotes U+201C and U+201D are refused with it all the same, since they read as one);
  - a hidden character: any character of Unicode's general category Cf (format characters, the zero-width ones among them), anywhere in the name. An emoji joined with U+200D is refused with them; that is accepted.
- The rule is one shared definition, used by the server's input and, in build 10, by the Create panel. Tests in `server-tests/access-tokens-store.test.ts` or the shared unit tests: each refused character at the start, in the middle and at the end; ordinary names with an apostrophe, a hyphen, brackets, accents and an emoji without a joiner still pass; the example of build 3's question 1 is refused.
- The sentence for a name that is not valid is the one now in `wording.md`. This build writes no screen; if a constant or a comment carries the old sentence, it is corrected.
- A name already stored is not changed or refused later: the rule applies when a token is made.
