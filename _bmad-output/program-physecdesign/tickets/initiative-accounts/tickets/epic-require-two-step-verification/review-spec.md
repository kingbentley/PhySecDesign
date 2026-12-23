# Story 1.16: spec review (2026-12-14)

Three review subagents, read-only, each briefed at `model: opus` and effort medium (the product owner's instruction). Each reported running on Opus 5.5 (`claude-opus-5-5`); none could see its effort level, so medium is as briefed, not confirmed by the subagents.

- **R1, attacker of the access rule**: 11 findings (1 high, 4 medium, 6 low). It confirmed the spec's line numbers and found no route that lets a confined session do more than set-up.
- **R2, completeness and traceability**: 13 findings (1 high, 4 medium, 8 low).
- **R3, edge cases and page behaviour**: 12 findings (3 high, 6 medium, 3 low).

Verdicts: **Applied** (the spec changed as shown), **Applied as a ruling** (a new or changed D-n, awaiting a ruling), **Recorded** (a limit or note, no behaviour change).

| # | Finding (short) | Verdict | Where |
|---|---|---|---|
| R1-1 high | Completing set-up frees every other session of the account, including one opened by someone holding only the password, which could then act as an administrator | Applied as a ruling: D-19 (end other sessions on completing owed set-up); checked in code (`twoStepStore.ts` ~775–797 ends none) | decisions D-19; SPEC server rule; spec 1; trace 14a |
| R1-2 med | After key loss, administrators with two-step cannot sign in with an authenticator code (mismatch); only a recovery code or an open session lets them turn the setting off | Applied | D-6, limit 1; spec 2 row "Turning off after key loss" |
| R1-3 med | While the setting is on, every routine Sign-in save sends `true`; no row pins "no key refusal unless turning on" | Applied | spec 2 row "Routine save while on" |
| R1-4 med | Limit 3 understates an administrator takeover | Applied | limit 3 |
| R1-5 med | A two-step reset under a broken key confines to an impossible set-up | Recorded, not refused (the reset account's codes fail under the same key anyway) | D-6, limit 1 |
| R1-6 low | The exact-set loop is at ~592–600 and calls `decide` directly | Applied: cited; a Worker-level sweep of every gated route added | spec 1 matrix |
| R1-7 low | `keyRefusal` lives in `twoStepStore.ts` 281 | Applied | spec 2 Code Map |
| R1-8 low | `resetTwoStep` sets the offer unconditionally (a seventh place) | Applied: named; left, since `takeNotices` decides | brownfield §1; spec 1 |
| R1-9 low | An installation without the new column fails every gated request | Applied: checklist and a `PRAGMA` test | spec 1 |
| R1-10 low | Invitation page when the state read fails | Applied: goes to `/` | D-8; spec 4 |
| R1-11 low | Token hand-off should name the MCP endpoint | Applied | deferred-intake line 3 |
| R2-1 high, R3-3 high | Setting-on browser cases spread over files D-14 does not allow; shared server risk | Applied: every setting-on case in `two-step-everyone.spec.mjs`, created by spec 3 | D-14; trace; specs 3, 4 |
| R2-2 med, R3-4 med | A required strict field breaks the page and two restore helpers between specs 2 and 3 | Applied: `requireTwoStep` optional, absent = unchanged | spec 2; brownfield "Older tests at risk" |
| R2-3 med, R3-12 low | `review-spec.md` listed but missing | Applied: this file | — |
| R2-4 med | Same as R1-2 | Applied | D-6 |
| R2-5 med | D-8 is a visible flow change against S-27 | Applied: D-8 is the product owner's | decisions |
| R2-6 low | S-33's order puts the requirement before project creation | Applied as a ruling: D-20 | decisions; spec 3 |
| R2-7 low | Trace preamble | Applied | acceptance-trace |
| R2-8 low | `GROUP_FIELDS.signIn` needs the field | Applied | spec 3 |
| R2-9 low | Same as R1-7 | Applied | spec 2 |
| R2-10 low | Pin the new module's table names | Applied | spec 1 |
| R2-11 low | The offer flag is lost for an account that signed in while required | Recorded: limit 6 | D-9 |
| R2-12 low | Key refusals say "Ask an administrator." to an administrator | Recorded: kept on purpose, flagged for Kevin | D-12 |
| R2-13 low | State that spec 4's hold is display only | Applied | D-18 |
| R3-1 high | Which administrator turns the setting on; shared accounts would break other files | Applied: the file's own invited administrator, one request context, never signed out | D-14 |
| R3-2 high | `settings.spec.mjs`'s restore runs as a confined administrator | Applied: `settings.spec.mjs` never turns the setting on; `afterAll` hook restores and checks; a failed restore fails loudly | D-14 |
| R3-5 med | No status sentence for the change | Applied: two new sentences | wording.md; spec 3 |
| R3-6 med | Reusing `setupHeld` would unmount the offer; the closing button must read the session | Applied | D-15; spec 4 |
| R3-7 med | The hold starts too late | Applied: from "Set up two-step verification" | D-15; spec 4 |
| R3-8 med | Order of the `required` test; `/` behaviour; key and read failures | Applied | spec 4 |
| R3-9 med | Stale wording does not match the code | Applied | wording.md |
| R3-10 low | Remove and Require outcomes while on; note after a change | Applied: intended outcomes stated, matrix row | D-10; spec 3 |
| R3-11 low | A set-up in the dialog dropped when the setting is turned off; WebKit focus | Recorded in limit 5; event triggers named | D-9 limit 5; spec 4 |

Nothing was rejected.
