# Story 1.19: acceptance trace (frozen 2026-12-19)

Criteria 1–54 are the story's lines in order; 55–57 follow from the standing rules, deferred items and this spec's decisions. One build owns each. "both" means `chromium` and `webkit-iphone`. Server tests are in `server-tests/`, browser tests in `browser-tests/`; the names are proposals.

| # | Criterion | Source | Owner | Supports | What shows it |
|---|---|---|---|---|---|
| 1 | Settings gains Agent access: a switch, off in a new installation, and the maximum lifetime | core 1; CG-03 | 11 | 2 | `settings-agent-access.spec.mjs` (both); `agent-access-settings.test.ts` "A new installation is off, 365 days" |
| 2 | My account gains Access tokens; while on, Create asks for name, kind, projects, expiry | core 2; CG-01 | 10 | 3 | `access-tokens.spec.mjs` "Create" (both) |
| 3 | Shown once with Copy, beside the addresses, and "You will not see this token again." (D-20 amends "addresses") | core 3 | 10 | 3 | the same file, "Shown once"; the second address with a stand-in reply |
| 4 | Only the SHA-256 is stored, with owner, name, kind, projects, expiry, last use; found by hash, compared in constant time | core 4 | 3 | 5 | `access-tokens-store.test.ts`; the lookup in build 5 |
| 5 | Accepted only in `Authorization: Bearer` | core 5 | 5 | 6 | `token-gate.test.ts`: cookie, body, query, other schemes |
| 6 | Decided by the gate as its owner, limited by kind and projects | core 6 | 5 | — | `token-gate.test.ts`, the table |
| 7 | "All of my projects" follows membership at each request | core 7 | 5 | — | the same, "Joined later, left" |
| 8 | An administrator's token reaches only projects they are a member of; the list too | core 8; CG-10 | 5 | 12 | the same, "Administrator" |
| 9 | An administrator becomes a member as anyone does | core 9 | 5 | — | the same: added through `projectMemberAdd`, then reached |
| 10 | Read-only on read routes only; read-and-draft also on draft changes | core 10 | 5 | 6 | the table |
| 11 | Decided by the owner's role in each project | core 11 | 5 | — | the table: Editor in one, Viewer in another |
| 12 | A person-only test route refuses every token with "needs a person" and accepts the owner signed in | core 12 | 6 | 5 | `token-routes.test.ts` |
| 13 | An administrator-only route refuses every token | core 13 | 6 | 5 | the same, every such route |
| 14 | A public route ignores a token; reviewer-link and update-secret routes refuse one | core 14; CG-22 | 6 | 5 | the same, every public route and the two test routes |
| 15 | A draft change carries an identifier, held for 24 hours; a repeat returns the stored result, applied once | core 15; CG-33 | 8 | — | `token-operations.test.ts` |
| 16 | More than 5 minutes ahead: "identifier from the future"; more than 24 hours old: "identifier expired" | core 16 | 8 | — | the same, at each bound |
| 17 | A result is kept until 24 hours after its identifier's time | core 17 | 8 | — | the same |
| 18 | Reused with a different request: "identifier reused" (D-14: within one project) | core 18 | 8 | — | the same |
| 19 | Recorded under the owner and their name then, with `via` naming the token | core 19 | 5 | 8, 9 | `token-gate.test.ts` "Actor"; `gate-input-and-via.test.ts` through a store |
| 20 | My account lists tokens with name, kind, projects, expiry, created, last used, Revoke, on or off | core 20 | 10 | 3 | `access-tokens.spec.mjs` "List", "Off" (both) |
| 21 | A user's detail lists tokens with Revoke; the Users table counts active ones | core 21 | 12 | 4b | `user-tokens.spec.mjs` (both) |
| 22 | Activity records creation, revocation and expiry, the last by an alarm at its time | core 22 | 4 | 3 | `access-tokens-ending.test.ts`; `access-tokens-store.test.ts` |
| 23 | An entry made with a token shows "via agent" and its name; an "Agent actions" filter | core 23 | 9 | — | `activity-agents.test.ts`; `activity-agents.spec.mjs` (both) |
| 24 | Off: every token request is 403, "agent access is off" | refusal 1 | 5 | 2 | `token-gate.test.ts` |
| 25 | On again restores the live tokens | refusal 2 | 5 | 2 | the same |
| 26 | Refused after expiry or revocation | refusal 3 | 5 | 3, 4 | the same, at the second of expiry |
| 27 | Refused for a project outside its list or left by its owner, from the next request | refusal 4 | 5 | 4 | the same |
| 28 | A role change, deactivation or removal applies on the next request | refusal 5 | 5 | 4 | the same |
| 29 | Deactivating revokes all; reactivating brings none back | refusal 6; CG-27 | 4 | — | `access-tokens-ending.test.ts` |
| 30 | Removal from a project drops it from chosen lists; adding back does not restore it | refusal 7; CG-28 | 4 | 5 | the same |
| 31 | Unknown, malformed or revoked: one code, "token not accepted" | refusal 8 | 5 | — | `token-gate.test.ts`: equal replies |
| 32 | `ssat_` in a query string: "token in address", never logged | refusal 9 | 5 | 6, 13 | the same; `host-config.test.ts` for the log setting |
| 33 | A token request is not subject to the origin rule; a session request still is | refusal 10 | 5 | — | the same |
| 34 | A session cookie and a token: refused (on gated routes: D-8) | refusal 11; CG-05 | 5 | — | the same |
| 35 | A token cannot create a project: "needs a person" | refusal 12; CG-24 | 6 | — | `token-routes.test.ts` |
| 36 | Each token route (create and revoke; there is no rename: D-5), each My account change and the agent-access setting refuse a read-and-draft token with "needs a person" | refusal 13 | 6 | 5 | the same |
| 37 | An expiry not later than now or beyond the maximum: refused, with the reason and the maximum | refusal 14 | 3 | 10 | `access-tokens-store.test.ts` |
| 38 | Lowering the maximum shortens longer tokens, counted from creation; one already past it expires at once; each logged | refusal 15; CG-20 | 4 | 11 | `access-tokens-ending.test.ts` |
| 39 | With a maximum below 90, Create offers the maximum | refusal 16 | 10 | 3 | `access-tokens.spec.mjs` |
| 40 | Recovering the whole installation revokes every token | refusal 17; CG-25 | story 8.7 (D-22) | 4 | the dated line; the store's function, used by deactivation |
| 41 | No log, record or export contains a token | refusal 18 | 6 | 3, 5 | `token-secrets.test.ts`; `activity-secrets.test.ts` |
| 42 | 90 days unless changed, at most 1 year, a lower maximum possible | limit 1; CG-02 | 3 | 2 | `access-tokens-store.test.ts` |
| 43 | `ssat_` and at least 32 random bytes | limit 2; CG-06 | 3 | — | the same |
| 44 | 300 a minute for a token, then 429 with `Retry-After` (calls inside an MCP tool call: Epic 11) | limit 3; CG-04 | 7 | — | `token-rates.test.ts` |
| 45 | 600 a minute for a person's tokens together | limit 4; CG-13 | 7 | 3 | the same. At most 10 active: row 46 |
| 46 | An eleventh active token is refused, with the limit | limit 5 | 3 | 10 | `access-tokens-store.test.ts` |
| 47 | After 20 refused in a minute from one address, 429 for unknown or refused tokens; valid ones unaffected | limit 6; CG-14 | 7 | 1 | `token-rates.test.ts` |
| 48 | Counters in the object's memory, reset by a restart; last use written at most once a minute | limit 7; CA-43 | 7 | 5 | the same |
| 49 | A check in the Worker's memory may run first | limit 8; CA-43 | — | — | Allowed, not required: not built (D-10) |
| 50 | Self-hosted, `X-Forwarded-For` only from a listed proxy, else the connection | limit 9 | 1 | — | `client-address.test.ts`; `selfhost-address.mjs` |
| 51 | An expired or revoked token stays listed, greyed, for 30 days | limit 10; CG-07 | 4 | 10 | `access-tokens-ending.test.ts`; `access-tokens.spec.mjs` |
| 52 | A revision restore leaves tokens and the setting unchanged | access 1 | 14 | 3 | by structure: no operation of the object is on a restore path; story 4.2 tests it, as for settings |
| 53 | The gate's tests of stories 1.8 and 1.9 repeated with both kinds of token, for each class and caller, a Viewer's and an administrator's included | evidence 1 | 6 | 5 | `token-routes.test.ts`, the table |
| 54 | On a deployed installation, above 300 a minute over several connections: 429 | evidence 2; CA-43 | 13 | 7 | the run's record |
| 55 | A token whose owner owes two-step set-up, by either source, is refused on every route | 1.16's D-7 | 5 | 6 | `token-gate.test.ts` |
| 56 | Deferred items taken are met; every criterion has its evidence | CAP-7 | 14 | all | `evidence.md` |
| 57 | Creating a token needs the current password (D-2) | D-2 | 10 | 3 | `access-tokens-store.test.ts`; `access-tokens.spec.mjs` |

Standing rules 15 to 17 apply to builds 9 to 12: browser tests in both projects, the style and class tests green, `expectSharedClasses` and axe on each new or changed screen.

Every decision is ruled as its option (a), so no row changes. Rows that a ruling shaped: 3 (D-20), 18 (D-14), 34 (D-8), 36 (D-5), 40 (D-22), 49 (D-10), 50 (D-11) and 57 (D-2). Row 54 waits for the go-ahead on the day.
