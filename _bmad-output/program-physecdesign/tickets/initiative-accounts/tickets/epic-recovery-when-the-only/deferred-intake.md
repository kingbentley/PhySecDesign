# Story 1.13: deferred-work intake (frozen 2026-12-07)

Every piece of deferred work found for story 1.13, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it; only limits no later story will fix go to Jira's Epic 12. Numbers are each entry's first line (`source_spec`) in `_bmad-output/implementation-artifacts/deferred-work.md` (DW, 1,066 lines) or its row in `accepted-limits.md` (AL, 644 lines), as read on 2026-12-07 at `b86911a` (`develop`). Every decision cited was ruled on 2026-12-07 as its option (a), so each verdict holds as written. The dated lines listed last were written to `deferred-work.md` with the freeze, dated 2026-12-07; nothing is written to `accepted-limits.md` (post-proof-of-concept limits go to Jira's Epic 12 when the story is finished).

## What was searched

- `deferred-work.md`, all lines: for `1.13` (entries 170, 203, 208, 299, 978), then `recovery code`, `administrator recovery`, `locked out`, `recovery command`, `set-up code`, `SETUP_CODE`, `deploy command`, `deploy-cloudflare`, and the sections added since story 1.11 (966–1066).
- `accepted-limits.md`, all lines: for `1.13`, `recovery`, `locked out`, `set-up code` (story 1.2 rows 3, 4, 16; story 1.5 rows 23, 37).
- Earlier spec folders under `_bmad-output/specs/` for `1.13`: story 1.11's decisions (D-23, limits 10 and 13) and deferred intake (R6), story 1.3's SPEC (non-goal "The recovery code clearing the wait"), story 1.5's D-9 and review finding 37.
- The shared notes folder of this session group: nothing names story 1.13 beyond the files above.

Counts: **16 items**. **Taken: 5** (I1–I5), **taken in part: 0**, **handed on: 0**, **not this story's: 8** (I8–I15), **already done: 3** (I6, I7, I16).

## Items

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| I1 | DW 978 (story 1.11's D-28, limit 13) | An administrator who lost their authenticator and two-step recovery codes while still signed in needs another administrator, or story 1.13 for the only one | story 1.13 | **Taken** (D-18): any active administrator is recovered, signed in or not; spec 3 tests a use while the account holds a live session. Closes the entry | 3 |
| I2 | DW 170 (story 1.3's D-2 v) | Stories that clear an account's sign-in wait also clear its marker count | 1.11, 1.13, 1.17 | **Taken** (D-6): the use clears the email count and sets the marker floor, as story 1.11's D-5 did; owner 1.17 remains | 2 |
| I3 | DW 203 (story 1.3's D-2 i, ii) | Recovery-code counts keep set-up's clearing rules, not sign-in's | 1.13 | **Taken** (D-5): set-up's tables and rules, unchanged | 2 |
| I4 | DW 208 (story 1.3's D-5) | Every story that hashes a password uses the one hash queue and its `signin_busy` | 1.4–1.6, 1.11, 1.13, 1.17 | **Taken** (D-11): the use hashes through the queue, refusing busy before counting; owner 1.17 remains | 3 |
| I5 | (story 1.3 SPEC non-goal; CA-44) | "The recovery code clearing the wait (story 1.13)" | 1.13 | **Taken** (D-6) with I2 | 2 |
| I6 | DW 57 (story 1.2, the rollout window) | Old Worker copies alternating set-up fingerprints | closed 2026-11-20 (D-7, observed on Cloudflare) | **Already done** for set-up; D-4 applies the lesson to recovery and fixes the never-seen-older-code case | — |
| I7 | story 1.11's D-23 | `hash_identity` on password tickets, kept so that a later writer of hashes (story 1.13) leaving tickets alive is still caught | done in story 1.11 | **Already done**; the use also ends every ticket (D-6) | — |
| I8 | DW 299 (story 1.5, finding 37) | AD-12's "recovery codes at least 20 characters" should say "the administrator recovery code" | the next edit of `architecture.md` | **Not this story's**: a planning-document edit, which no build spec makes; the spec uses the precise name (D-10) | — |
| I9 | DW 326 (story 1.5 spec 6) | Operator documentation for the deploy command's key | story 9.1 | **Not this story's**; this story adds its own README section (D-15) and hands the published form to story 9.1 (D-17) | — |
| I10 | DW 73 (story 1.2) | The deploy command's wiring is tested only with stand-ins | resolved by deployed runs | **Not this story's**; the recovery command has the same property, met by spec 5 (D-14) | — |
| I11 | AL 1.2 row 3 | After a rollback restores an older set-up code, set-up is refused until the next deploy | Kevin (accepted) | **Not this story's**; limit 3 is recovery's like cost | — |
| I12 | AL 1.2 row 16 | CI trace artifacts may hold the per-run set-up code | none (accepted) | **Not this story's**; the same holds for spec 4's per-run administrator recovery code on a throwaway local server (limit 12) | — |
| I13 | story 1.11's limit 10 | A lost deployment key with two-step required confines accounts | none (post-proof of concept) | **Not this story's**: recovery leaves the requirement (D-6, limit 5) | — |
| I14 | DW 1006, 1020 (story 1.11, pull request 23) | Two-step recovery codes lost when a session ends while shown | none / later | **Not this story's**: two-step recovery codes, not this code | — |
| I15 | DW 295 (story 1.5 spec 5) | Self-hosted deployment key in an environment variable | story 2.23 | **Not this story's**; story 2.23 also gets the self-hosted recovery command (D-17) | — |
| I16 | DW 128 (story 1.2) | Set-up page wording assumes Cloudflare | stories 2.21, 2.22 | **Already done** as far as this story goes: the recovery page's wording names "the recovery command" and no host; nothing to take | — |

## Dated lines written at the freeze (2026-12-07)

- Updates on DW 978 (I1, closes when spec 3 is built), DW 170 (I2: "met for story 1.13 by its spec 2"), DW 203 (I3), DW 208 (I4).
- A new section "Deferred from: story 1.13 spec, frozen (‹date›)" with D-17's hand-offs: story 1.14 (log entries), story 1.19 (tokens and refresh grants on recovery; the routes with a bearer token), story 2.23 (self-hosted command), story 9.1 (published instructions), Epic 8 / story 8.7 (an installation restore within a code's hour). It also holds a line for I5 (no entry of its own) and, on the orchestrator's instruction at the freeze, a line handing DW 299's architecture wording to a planning correction through `bmad-correct-course`, Kevin's to start; DW 299 gains an update pointing to it.
