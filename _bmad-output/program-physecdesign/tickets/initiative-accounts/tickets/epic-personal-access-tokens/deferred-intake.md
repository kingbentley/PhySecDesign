# Story 1.19: deferred intake (frozen 2026-12-19)

`deferred-work.md` (DW) and `accepted-limits.md` (AL) at `2eb16e5` were searched for "1.19", "1-19" and "token". Line numbers are those files' today; some entries name older row numbers of each other. At the freeze, lines 1 to 7 and 9 below were written to `deferred-work.md` under "Deferred from: story 1.19 spec (2026-12-19)", and an update under each entry that names this story; line numbers here are from before that. Line 8 waits until the story is done.

## Rows that name story 1.19

| Row | Item | Verdict |
|---|---|---|
| DW 849 | Widen `via`, and test a non-null one written through a store | **Taken**: build 5 |
| DW 862–869; AL 406 | Gated handlers still receive raw cookies | **Taken**: build 5. Gated handlers get cookies only where use is recorded; a token request gets none |
| DW 903 (a), (c), (d) | Hardening: an index, pruning, deactivating an inactive account | **(d) nothing to take**: an inactive account cannot hold a live token (`brownfield.md`, section 4), and build 4 tests it. **(a), (c) not taken**: tokens do not make them matter; Epic 8 stays their owner |
| DW 932, 935; AL 463 | Story 1.10's and 1.11's administrator-only routes untested with tokens, an administrator's on their own account included | **Taken**: build 6 |
| DW 1005 | The same for story 1.11's; and whether an account owing two-step set-up may use a token | **Taken**: builds 5 and 6 (D-4) |
| DW 1075 | `allProjects` refuses every token; the members page's line; the starting role | **Taken**: builds 6 and 12 (D-21) |
| DW 1116 | Whether an administrator recovery code revokes tokens; the two public recovery routes ignore one | **Taken**: build 4 (D-3) and build 6 |
| DW 1166 | `activity` refuses every token; "via agent" and the filter | **Taken**: builds 6 and 9 |
| DW 1205 | `activity-secrets.test.ts` classifies tables, not columns | **Taken**: build 6 |
| DW 1234 | Story 1.15's settings routes and `projectCreate` refuse tokens | **Taken**: build 6 |
| DW 1451, 1473 | Refuse a token of an account owing set-up, by either source, with the exported rule | **Taken**: build 5 for every route. The MCP endpoint is Epic 11's (line 2) |
| DW 1522; AL 498 (1.17's limit 10) | `settingsEmail`, `settingsEmailTest`, `invitationEmail` refuse every token; `passwordForgot` ignores one | **Taken**: build 6 |
| DW 1587 | Keep the agent's mark on emailed notices when a token can issue a reset link | **Nothing to take** (D-23): `accountResetLink` is administrator only and refuses every token. Close it |
| DW 1701 (1.18's intake line 4) | `settingsEmail` also carries an SMTP password and stays refused | **Taken**: build 6; the test sends no password |
| DW 181–186; AL 151 | The client's address self-hosted | **Taken in part**: build 1 (D-11). Stories 2.21 and 2.22 fill the list |
| AL 411 | The shape of `via` | **Taken**: build 5 (D-15) |
| AL 437 | 1.9's hardening | As DW 903 |

## Open rows near this story, not taken

| Row | Item | Verdict |
|---|---|---|
| DW near 1500 | `refusalOf` in the server tests can print an entered value when it fails | **Not taken** as a change to that file. This story's tests do not use it with a token (the rule in every build spec) |
| DW 1556–1567 | Counts and links trust the machine's clock | **Not taken**: story 2.26 |
| DW 1591–1597 | A failed browser test's trace holds generated keys | **Not taken**: story 10.1. A generated token joins them; it opens only the local test server |

## Dated lines

1. Story 2.1: "Uses story 1.19's `TokenOperations` in the project's store, in the same step as each change; rules whether a session must send `operationId`; deletes nothing of tokens. Its first draft-change routes are the first an agent can use."
2. Epic 11 (stories 11.2, 11.3): "`/mcp` calls `admitToken` once for each API call inside a tool call, so the limits and the two-step rule hold; once a route is declared at `/mcp`, My account and Settings show its address by themselves (story 1.19, D-20). CORS for token requests (AD-22) is not built. A connector's token (story 11.7) is made without story 1.19's password question, on which the ruling not to tell the owner rests (D-2, D-27): story 11.7's spec puts that to the product owner again."
3. Stories 4.10, 4.11 and 9.3: "The router refuses every reviewer-link and update-secret request today, so a token is refused too. The story that opens the class must refuse a token first and test it (CG-22)."
4. Story 8.7: "Recovering the whole installation calls story 1.19's function that ends tokens, for all of them, and they stay listed as revoked (CG-25, criterion 40 of story 1.19)."
5. Epic 8: "`access_tokens`, `access_token_projects` and `agent_access` are part of the installation's backup; hashes only."
6. Stories 2.21 and 2.22: "`TRUSTED_PROXIES` exists (story 1.19, D-11), empty as delivered. Fill it with the bundled web server, and keep query strings out of that server's log."
7. The story that deletes projects for good: "Delete the project's rows in `access_token_projects`. A chosen list that becomes empty means no project."
8. `accepted-limits.md`, when the story is done: the limits of `decisions.md`; rows 151, 406, 411 and 463 closed or reworded.
9. Architecture, for the orchestrator: AD-22 gains D-14's ruling on where operation results are kept, and D-3's on what ends tokens; its two lines on a check in the Worker's memory, one "may" and one "runs", are made one (D-10).
