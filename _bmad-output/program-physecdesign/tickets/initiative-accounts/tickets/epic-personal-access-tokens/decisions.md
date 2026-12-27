# Story 1.19: decisions (ruled and frozen 2026-12-19)

**Ruled 2026-12-19: every item is ruled as its option (a).** The product owner ruled D-1 beforehand, and D-2, D-3, D-5, D-7 to D-12, D-14, D-16 to D-22, D-24, D-25 (with `wording.md`) and D-27 together: "Yes, all recommended", on the orchestrator's summary and recommendation. The orchestrator passed the answer on to the session that wrote this file. The rest, D-4, D-6, D-13, D-15, D-23 and D-26, are "Claude, accepted on the product owner's instruction, 2026-12-19"; the product owner may overrule any. Rejected options are kept for the record.

**Not covered by these rulings, and still the product owner's:** the go-ahead for the run on Cloudflare, on the day (build 13; D-24 approves its plan only), and its result.

**The orchestrator's notes, part of the rulings:**

- On D-3: an administrator who signs a person out everywhere after a suspected break-in must also revoke that person's tokens by hand. Accepted, with the sentences beside those actions.
- On D-27: accepted because D-2 (a) asks for the password when a token is made.

**Earlier rulings and criteria amended, recorded here only; the other stories' folders and the epics are unchanged:** D-5 takes the rename out of criterion 36. D-8 limits CG-05 to gated routes. D-10 leaves out a check AD-22 mentions and differs from 1.3's D-11 for an unknown address. D-11 replaces 1.3's D-11 as to what is believed self-hosted. D-14 reads "per token" in criterion 18 as within one project. D-20 amends criterion 3. D-22 hands criterion 40 to story 8.7. D-25 replaces the members page's line on administrators (story 1.12) and the last line of the reset page (1.11) and of the recovery page (1.13).

Each item keeps the kind it was put forward as:

- **Product owner's**: security, access, what a token may reach, lifetimes, visible wording, a change to an earlier ruling, or a deployed run.
- **Orchestrator's**: design within those.

**Flag** marks a change to an earlier ruling, table, reply shape or criterion. "1.16's D-n" is that story's decision; a bare "D-n" is this story's. Code references are to `site-studio/` at `2eb16e5`. "Measured" means seen on 2026-12-19 on the product owner's workstation (`brownfield.md`, section 7). [n] is a source listed at the end.

Already ruled in the epics and not asked again: CG-01 to CG-07, CG-10, CG-13, CG-14, CG-20, CG-22, CG-24, CG-25, CG-27, CG-28, CG-33 and CA-43.

## At a glance

| D | Question | Ruled (a) | Kind; whose ruling |
|---|---|---|---|
| D-1 | Models | Opus builds every spec; reviews on Opus at medium effort | **Ruled** by the product owner, 2026-12-19 |
| D-2 | Creating a token and the password | Ask for the current password in the Create panel | **Product owner's** (security, visible); the product owner |
| D-3 | What else ends a person's tokens | Using a reset link or an administrator recovery code; nothing else beyond the story's list | **Product owner's** (security); the product owner |
| D-4 | The owner owes two-step set-up | Refused with the existing code | Orchestrator's (the refusal itself is 1.16's D-7, ruled); Claude |
| D-5 | Renaming a token | Not offered | **Product owner's**, **Flag** (criterion 36); the product owner |
| D-6 | Where a token is checked | A first call that checks and counts, then the gate again in the work's own step | Orchestrator's; Claude |
| D-7 | Refusals: order, codes, statuses | One fixed order, ten new codes | **Product owner's** (access, wording); the product owner |
| D-8 | What counts as carrying a token | `Authorization: Bearer` only; with a session cookie beside it, refused on gated routes | **Product owner's** (security), **Flag** (CG-05); the product owner |
| D-9 | A project the token cannot reach | Reads as "not found", for reading and changing | **Product owner's** (access); the product owner |
| D-10 | How requests are counted | A sliding minute in the object's memory; no check in the Worker | **Product owner's** (security), **Flag** (AD-22; 1.3's D-11); the product owner |
| D-11 | The client's address self-hosted | From the connection, and from `X-Forwarded-For` only behind a listed proxy, built now | **Product owner's** (security), **Flag** (1.3's D-11; stories 2.21, 2.22); the product owner |
| D-12 | A token sent in an address, and Cloudflare's log | Refused on every server address; query strings left out of Cloudflare's log | **Product owner's** (security, deployment); the product owner |
| D-13 | The form of an operation identifier | A field, `operationId`: a UTC time, a dot and random characters | Orchestrator's; Claude |
| D-14 | Where an operation's result is kept | With the change, in the object that makes it | **Product owner's**, **Flag** (the "per token" criterion across projects); the product owner |
| D-15 | Storage | Four new tables; an ended token's hash is deleted | Orchestrator's; Claude |
| D-16 | What Create accepts | Name of 1 to 80 characters, whole days, 1 to 200 chosen projects | **Product owner's** (lifetimes); the product owner |
| D-17 | Lowering the maximum, turning off | Each asks first; raising the maximum lengthens nothing | **Product owner's** (lifetimes, visible); the product owner |
| D-18 | Activity's entries | Four kinds, one entry for each token; refused requests are not logged | **Product owner's** (visible, security); the product owner |
| D-19 | Showing and filtering agent actions | "‹name› via agent ‹token›"; a checkbox | **Product owner's** (visible); the product owner |
| D-20 | The addresses shown | The API's now; the MCP endpoint's as soon as it exists | **Product owner's**, **Flag** (criterion 3); the product owner |
| D-21 | Administrators and membership | Reword the members page's line; keep Viewer as the starting role | **Product owner's** (visible); the product owner |
| D-22 | Recovering the whole installation | Handed to story 8.7 | **Product owner's**, **Flag** (criterion 40); the product owner |
| D-23 | The issuer's mark on emailed notices | Nothing to build | Orchestrator's; Claude |
| D-24 | The run on Cloudflare | One short run after the server builds and screens | **Product owner's** (deployed run); the product owner |
| D-25 | Wording | `wording.md` as written | **Product owner's**; the product owner |
| D-26 | Build split | 15 builds | Orchestrator's; Claude |
| D-27 | Telling the owner that a token was made | Not by message; it is in their list and in Activity | **Product owner's** (security); the product owner |

## Decisions

1. **D-1 Models** — **Ruled by the product owner, 2026-12-19.** Every build of this story uses an `opus` implementer. Review subagents run on `opus` at medium effort. Each build report says which model and effort each review ran on.

2. **D-2 Creating a token and the password** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security, visible).** The story's Create token asks for a name, a kind, projects and an expiry. It does not ask for the password.
   - Why it matters: a token outlives the session that made it. With an unlocked computer or a stolen session, someone could make a token that still works for up to a year after the person signs out everywhere.
   - (a) **Ruled.** The Create panel also asks for the current password, checked and counted as My account's other password checks are. Revoking never asks for it.
     - Pros: a session alone cannot become a lasting credential.
     - Cons: one more field; a wrong password counts towards the sign-in wait, as it does today for turning two-step verification off.
   - (b) No password, as the story reads. Pros: nothing added. Cons: the above.
   - (c) The password and, where two-step verification is on, a code. Pros: strongest. Cons: more to type each time; turning two-step off asks for the password alone.

3. **D-3 What else ends a person's tokens** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security).** The story ends tokens on expiry, revocation, deactivation and recovery of the whole installation. It says nothing of password changes and similar. Story 1.13 left the recovery code's case to this story.
   - (a) **Ruled.** Using a reset link (issued or emailed) and using an administrator recovery code revoke all of the account's tokens. Both mean that control of the account was lost or may have been. The other changes leave tokens alone: the person's own password change, "Sign out everywhere else", an administrator's "Sign out everywhere", an email change, a role change, a two-step change. The password change and both "Sign out everywhere" say so in a sentence.
     - Cons: someone who only forgot a password has to make their agents new tokens. And someone who **knew the password** and made a token keeps it when the owner changes the password in My account, presses "Sign out everywhere else", or has an administrator sign them out or reset two-step verification. AD-12 ends sessions in those cases, so people may expect it of tokens too. The sentences beside those actions are the only guard: revoke what you do not recognise.
   - (b) Also the person's own password change and both "Sign out everywhere". Pros: one gesture ends everything. Cons: a routine password change silently stops every agent.
   - (c) As (a), and a box in the password change and in both "Sign out everywhere": "Revoke access tokens too", not ticked. Pros: the right tool at the right moment. Cons: one more choice in three places, and a person in a hurry may not see it.
   - (d) Nothing beyond the story. Cons: after a takeover and a reset, a token the intruder made still works.

4. **D-4 The owner owes two-step set-up** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's. 1.16's D-7 (the product owner's) rules that such an account's tokens are refused on every route, whichever rule requires set-up.
   - (a) **Ruled.** Refused with the existing `two_step_setup_required` and its wording, decided by the rule's own SQL (`twoStepOwedSql`). Tokens are kept and work again once set-up is done. There is no exception for the routes of set-up, which are person only. The text speaks to the owner ("Set up two-step verification to continue…"), and an agent would pass it on; `wording.md` shows it.
   - (b) A new code. Cons: a second name for one state.

5. **D-5 Renaming a token** — Ruled (a): the product owner, 2026-12-19. **Product owner's. Flag**: criterion 36 tests a rename route, which would then not exist. The story and standing rule 2 list "renaming" among person-only routes, but no criterion and no screen offers it.
   - (a) **Ruled.** Not offered. A token is revoked and made anew. Pros: the name in the list and in old records stays the same. Cons: a typing mistake in a name costs a new token.
   - (b) A Rename button. Records keep the name of their time. Cons: a route, a form, an Activity kind and a version for little use.

6. **D-6 Where a token is checked** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's. The gate decides inside the operation that does the work, so that nothing can change in between. Some handlers call several operations, and some do costly work first (checking a password).
   - (a) **Ruled.** For a gated route, the router first calls the installation object's new `admitToken`, with the token's hash, the route and the address. It answers every refusal that needs no project, and counts the request once. Then the route runs as for a session, with the token's hash in the gate input in place of cookies, and the gate decides everything again in the work's own step, without counting.
     - The Worker hashes the token. The object never receives it.
     - Pros: counted once; a refused token never reaches a handler; nothing is remembered between the two calls.
     - Cons: two object calls for each token request, like a counted use of a session today.
   - (b) Count inside the gate's own step. Cons: a route with two operations counts twice, and a handler may work before the gate refuses.

7. **D-7 Refusals: order, codes and statuses** — Ruled (a): the product owner, 2026-12-19. **Product owner's (access, wording).** The story gives the reasons, not the order.
   - (a) **Ruled.** The first that applies, on a gated route:

     | # | Reason | Code | Status |
     |---|---|---|---|
     | 1 | A value starting with `ssat_` in the query string | `token_in_address` | 400 |
     | 2 | No such route, or another method | existing | 404, 405 |
     | 3 | A session cookie and a token | `session_and_token` | 400 |
     | 4 | Agent access is off | `agent_access_off` | 403 |
     | 5 | Unknown, malformed, expired or revoked | `token_not_accepted`, or `too_many_requests` after 20 a minute from the address | 401 with `WWW-Authenticate: Bearer`, or 429 |
     | 6 | Over 300 for the token or 600 for the person | `too_many_requests`, with `Retry-After` | 429 |
     | 7 | The owner owes two-step set-up | `two_step_setup_required` | 403 |
     | 8 | A person-only or administrator-only route | `needs_a_person` | 403 |
     | 9 | A read-only token on a draft change | `token_read_only` | 403 |
     | 10 | The input does not match | `invalid_input` | 400 |
     | 11 | An operation identifier from the future, or too old | `operation_from_future`, `operation_expired` | 400 |
     | 12 | The project (D-9) | `project_not_found` | 404 |
     | 13 | The owner is a Viewer, on a draft change | `access_changed` | 403 |
     | 14 | An identifier reused with another request | `operation_reused` | 409 |

     - A refusal before step 8 says nothing about the route's class. With agent access off, a token is not looked up, so nobody learns whether it is valid.
     - A token whose owner is not active answers as an unknown one too, so its holder does not learn of the deactivation.
     - An expired token answers as an unknown one. The owner sees "Expired" in My account.
     - Step 11 is judged in the object, with the same clock reading as the stored results (build 8).
   - (b) `needs_a_person` before the limits (8 before 6). Pros: an agent learns it sooner. Cons: refused calls would be free of any limit.

8. **D-8 What counts as carrying a token** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security). Flag**: CG-05 says that a request with both a session cookie and a token is refused, and CG-22 that a public route ignores a token. On a public route the two disagree; (a) follows CG-22 there.
   - (a) **Ruled.** An `Authorization` header whose scheme is `Bearer` (in any case). Any other scheme is ignored, as today: a proxy in front of a self-hosted installation may use `Basic`, and the browser then sends it with every request. A `Bearer` value that is not shaped as our tokens is still a token request, and malformed. Two headers arrive joined and are malformed.
     - One exception: beside a session cookie, a `Bearer` value that does not start with `ssat_` is ignored. Some sign-in proxies add a token of their own to every request; without the exception, every signed-in page behind one would stop working. It is safe: the request stays a session's, with its origin rule.
     - Con: behind such a proxy, once the cookie is gone, a page left open gets a token's refusal instead of "signed out", and does not offer to sign in again until it is reloaded (limit 14). The better cure is a proxy that does not send its token on; the README says so.
     - One of ours (starting `ssat_`) beside a cookie named as a session cookie, live or not, is refused on a gated route, before anything else is asked. The cookies of a finished sign-in step or a known browser do not count.
     - A token request never passes cookies on, never counts as use of a session, and skips the origin rule. A public route reads no token: its own origin rule and cookies work as before.
   - (b) Any `Authorization` header is a token. Cons: an installation behind `Basic` stops working.

9. **D-9 A project the token cannot reach** — Ruled (a): the product owner, 2026-12-19. **Product owner's (access).** Today a non-member who reads a project gets "not found", and one who tries to change it gets "access changed", which shows that it exists.
   - (a) **Ruled.** For a token, a project that does not exist, is outside its list, or that its owner is not a member of is `project_not_found`, for reading and for changing. The owner being a Viewer is `access_changed`. Sessions do not change.
     - Pros: an agent learns nothing of projects it was not given. Cons: a limited token's owner may wonder why; My account shows the list.
   - (b) A code of its own for "not in this token's list". Pros: clearer. Cons: tells whoever holds the token that the project exists.

10. **D-10 How requests are counted** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security). Flag**: the values are ruled (300, 600, 20), but (a) leaves out a check AD-22 mentions and treats an unknown address differently from 1.3's D-11.
    - (a) **Ruled.** A sliding minute: the times of the admitted requests of the last 60 seconds, for each token and each address, in the object's memory. `Retry-After` is the time until the oldest leaves.
      - Every request that reaches step 6 of D-7 counts, whatever is answered afterwards. A request refused by the limit is not added.
      - Only `token_not_accepted` counts for an address. A valid token is found first, so it is never held up by an address. Refusals for other reasons (agent access off, a person is needed) do not.
      - Requests whose address is not known share one count. For sign-in, 1.3's D-11 applies no limit there, because one person could lock out everybody. Here only tokens that are refused anyway are held up, so that danger does not exist.
      - At most 10,000 addresses are kept; the one seen longest ago goes first. Times ahead of the clock, after it stepped back, are dropped.
      - The check in the Worker's own memory is not built. The story says it "may" run first; one line of AD-22 says it "runs", another that it may. Without it, every guess costs the installation object one small call.
    - (b) Fixed minutes. Pros: one number for each token. Cons: 600 requests can pass in a few seconds around the turn of a minute, against the story's words.

11. **D-11 The client's address self-hosted** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security). Flag**: the story asks for this now; 1.3's D-11 and the notes in `clientAddress.ts` left it to stories 2.21 and 2.22, and story 2.22 has the trusted-proxy setting.
    - Today the server believes a `CF-Connecting-IP` header. On Cloudflare nobody can forge it. Self-hosted, anybody can, so the limit for an address could be walked around.
    - Measured: the self-hosted runtime gives the connection's own address in `request.cf.clientIp`, which a client cannot set. The code's notes say it gives nothing.
    - (a) **Ruled.** Build it now, in the one function every address uses. Self-hosted, known by the new value below being present at all, `CF-Connecting-IP` is never believed. The address is the connection's, or "not known" if the runtime gives none. If the connection comes from an address in a new self-hosted value, `TRUSTED_PROXIES` (single addresses, or ranges that hold proxies only; empty as delivered), it is the last entry of `X-Forwarded-For` that is not itself a listed proxy. Stories 2.21 and 2.22 then only fill the list and write the instructions.
      - Side effect, wanted: sign-in, "Forgot password", sessions and Activity use the same address, so they can no longer be fooled self-hosted either.
      - Cons: any machine inside a listed range can forge its address, so a range such as a whole private network would undo the protection; the comment in the configuration and the README say so. This keeps CB-28, which rejected trusting private networks.
      - Also: behind a proxy that is not listed, everybody shares the proxy's address and its sign-in waits. Nothing is offered self-hosted before story 2.21, so this can affect only tests now.
    - (b) Leave it to stories 2.21 and 2.22. Criterion 50 moves there, and the limit for an address does not hold self-hosted until then.

12. **D-12 A token sent in an address, and Cloudflare's log** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security, deployment configuration).** The story: such a value "is never logged".
    - Our code logs no query string. Cloudflare's own log keeps each request's address. It hides long random parts by a guess: at least two capitals, two small letters and two digits [1]. By calculation, about 6 of 1,000 of our tokens would not match and would be kept.
    - (a) **Ruled.** Refuse it on every server address (`/api`, `/mcp`, `/.well-known` and everything under them, known or not), public routes included, before the route is looked up; a name starting with `ssat_` counts too. And set `redact_query_string` in the Cloudflare configuration, which leaves query strings out of the log [2]. The installed Wrangler knows the setting.
      - Cons: the log no longer shows query strings, which can help when looking for a fault. A web server in front of a self-hosted installation keeps its own log (story 2.21).
      - A token put in the path itself is answered "not found" and may stay in the log (limit 11).
      - The app's own pages are not checked: they read no token, and the setting covers them.
    - (b) Refuse only. Cons: the above.

13. **D-13 The form of an operation identifier** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's. It must carry its time (CG-33). In Epic 11 a language model may have to write it.
    - (a) **Ruled.** A body field, `operationId`: a UTC time to the second, a dot, and 8 to 64 letters, digits, `-` or `_`; for example `2026-12-19T14:05:00Z.4fQ9c1xT`. Declaring a draft-change route without the field fails when the module loads. It is required from a token. From a session it is refused until story 2.1 rules on it, so that no page believes itself protected against a double change when it is not.
      - Pros: readable, made in one line in any language, part of the declared schema and so of the API description and the MCP tools.
    - (b) A UUID of version 7. Pros: a standard. Cons: a person or a model cannot write one by hand.
    - (c) A header. Cons: outside the declared input, so later tools would not show it.

14. **D-14 Where an operation's result is kept** — Ruled (a): the product owner, 2026-12-19. **Product owner's. Flag**: the story says identifiers are held "per token".
    - A result must be kept in the same step as the change, or a crash could lose one of the two. From story 2.1 on, changes are made in each project's own store, not in the installation object. In Epic 1 no real route changes a draft; only the test build has one.
    - (a) **Ruled.** One small class keeps results (token, identifier, a hash of the request, the result, until when) in whichever object makes the change. This story uses it in the installation object, with the test route. Story 2.1 uses it in the project's store.
      - Consequence: an identifier used for one project and then for another is seen as two operations and both are applied. "Reused" is detected within one project.
      - Only an applied change is kept. A refused one wrote nothing, so a retry is judged afresh.
    - (b) The installation object also records every identifier with its request's hash, so a reuse in another project is refused too. Pros: the criterion to the letter. Cons: a write to the one shared object for each change by an agent, for a mistake that costs nothing: both changes were asked for.

15. **D-15 Storage** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's.
    - (a) **Ruled.** New tables only, so no installation is re-created:
      - `access_tokens`: a random id, the hash (unique), owner, name, kind (`read`, `draft`), reach (`all`, `chosen`), made, expires, last used, when a lower maximum shortened it, ended and why. When a token ends its hash is deleted, so nothing can make it work again. The row goes 30 days later.
      - `access_token_projects`: the chosen projects. The reach is a column of its own, so a list that becomes empty means "no project", never "all".
      - `agent_access`: one row: version, on or off, maximum days. No row means off and 365.
      - `access_token_operations`: D-14's results.
      - One class, `TokenStore`, writes the first two; `AgentAccessStore` the third.
      - `via` becomes `{ tokenId, tokenName }`, written by the one existing helper.
    - (b) Columns in `installation_settings`. Cons: every local and test installation is re-created.

16. **D-16 What Create accepts** — Ruled (a): the product owner, 2026-12-19. **Product owner's (lifetimes).**
    - (a) **Ruled.**
      - Name: 1 to 80 characters after trimming, with a project name's rules (no control characters, something visible) and none of the characters that reverse the direction of text, so that a name cannot disguise an entry in Activity. Two tokens may share a name.
      - Expiry: a whole number of days from 1 to the installation's maximum, starting at 90, or at the maximum if lower. The date it gives is shown beside it. One day is 24 hours.
      - Projects: "All of my projects", or 1 to 200 chosen from those the person is a member of. An administrator chooses from the same list, with a line that says why (CG-10).
    - (b) A date to pick. Cons: a day that ends at midnight in the person's time zone or the server's, and no match with the maximum, which counts from creation.

17. **D-17 Lowering the maximum, and turning agent access off** — Ruled (a): the product owner, 2026-12-19. **Product owner's (lifetimes, visible).** The maximum is 1 to 365 whole days.
    - (a) **Ruled.** Saving a lower maximum, and saving Off, each ask first in a dialog that says what happens, as "Turn off email?" does. After a lower maximum is saved, the page says how many tokens now expire sooner and how many expired. Raising it again lengthens no token.
    - (b) Save at once, with the text on the page only. Cons: lowering cannot be undone for tokens already shortened.

18. **D-18 Activity's entries** — Ruled (a): the product owner, 2026-12-19. **Product owner's (visible, security).**
    - (a) **Ruled.** A new kind group, "Access tokens", with four kinds: created, revoked, expired, and expires sooner. One entry for each token, also when several end at once. Each names the token's owner, its name, and why it ended. The two settings are `setting_changed` entries. No entry holds any part of a token.
      - Expiry is recorded by the installation itself, so Who reads "This installation", a new kind of actor. The entry's time is when it was written, and its Detail gives the expiry time.
      - An administrator acts, and the entry is marked as an administrative change, when they revoke, deactivate or lower the maximum, also for a token that this makes expire at once. A token found past its own expiry is recorded by "This installation", whatever brought it to light.
      - Refused token requests are not logged: a forgotten agent would fill the log, which keeps everything for good. The limits hold them back.
      - Last use is shown in the lists, not logged.
    - (b) Also log refused tokens, grouped by address and minute as failed sign-ins are. Pros: shows guessing. Cons: more entries and another part of the log for guesses at 256 random bits.

19. **D-19 Showing and filtering agent actions** — Ruled (a): the product owner, 2026-12-19. **Product owner's (visible).**
    - (a) **Ruled.** Who reads "‹name› via agent ‹token's name›" with a small robot icon, in the table and, as words, in the export. The export's existing Via column holds the token's name. The filter is a checkbox, "Agent actions only", beside Kind, so both can be combined.
      - Nothing real can appear there before Epic 2: no route an agent can use in Epic 1 writes an entry. It is shown with stored test entries.
    - (b) One more choice in Kind. Cons: "member added, by an agent" could not be asked for.

20. **D-20 The addresses shown** — Ruled (a): the product owner, 2026-12-19. **Product owner's. Flag**: criterion 3 and S-39 ask for the API's and the MCP endpoint's addresses. `/mcp` is built in Epic 11; until then it answers "not found".
    - (a) **Ruled.** Both screens show the API address now, built on the recorded public address. The line for the MCP endpoint appears by itself once a route is declared at `/mcp`, with no further change; a test shows both states.
    - (b) Show both now, as written. Cons: the page would give people an address that does not work.

21. **D-21 Administrators and membership** — Ruled (a): the product owner, 2026-12-19. **Product owner's (visible).** Story 1.12 asked this story to look again at the members page. A token of an administrator reaches only projects they are a member of, with the role stored there.
    - (a) **Ruled.** The members page's line also says that the role decides what the administrator's access tokens may do there (`wording.md`). Viewer stays the starting role in Add a member, for everyone: it gives an agent the least.
    - (b) Editor as the starting role for an administrator. Cons: an agent that may change things by default.

22. **D-22 Recovering the whole installation** — Ruled (a): the product owner, 2026-12-19. **Product owner's. Flag**: criterion 40 cannot be shown here, since recovery is built in story 8.7.
    - (a) **Ruled.** This story gives the token store one function that ends a set of tokens with a reason, used by deactivation and D-3. A dated line asks story 8.7 to call it for all tokens, keeping them listed as revoked. Criterion 40 is recorded as story 8.7's.
    - (b) Build and test "end all" now with no caller. Cons: code that nothing runs.

23. **D-23 The issuer's mark on emailed notices** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's. Story 1.17 asked this story to keep the agent's mark "when a token can issue a reset link".
    - (a) **Ruled.** Nothing to build: that route is administrator only and refuses every token. The entry is closed with that reason.

24. **D-24 The run on Cloudflare** — Ruled (a): the product owner, 2026-12-19. **Product owner's (deployed run).** The story asks for proof that the limit of 300 a minute holds on a deployed installation, over several connections.
    - (a) **Ruled.** One short run after the screens are built, with their go-ahead on the day.
      - **Used:** the test account "PhySec Site Studio"; one throwaway installation, `site-studio-test-19a`; Wrangler, signed in as the product owner.
      - **Done:** set-up with made-up values; agent access on; one read-only token; 360 reads of the project list sent at once over at least six connections; the answers counted: 300 accepted and 60 refused with 429 and `Retry-After`. Then one request with a made-up value starting `ssat_` in its address, and the product owner looks in Cloudflare's log to see that it is not there (D-12). The Worker is deleted at the end, also after a failure, and the deletion checked.
      - **Time:** about 15 minutes of their presence (an estimate). **Cost:** no new purchase, if the account is still on the paid plan recorded in November.
      - The password and the token are made in the script's memory, never printed or stored.
    - (b) No run; the limit is shown on this machine only. Cons: the story asks for it.

25. **D-25 Wording** — Ruled (a): the product owner, 2026-12-19. **Product owner's.** `wording.md` as written.

26. **D-26 Build split** — Ruled (a): Claude, accepted on the product owner's instruction, 2026-12-19. Orchestrator's. Fifteen builds (`stories.yaml`); 4b holds the administrator's half of the store. Build 1 may go at any time before build 7. The others go in order. Between builds 5 and 7 tokens work without limits, so nothing is deployed then.

27. **D-27 Telling the owner that a token was made** — Ruled (a): the product owner, 2026-12-19. **Product owner's (security).** A token works for up to a year without two-step verification at each use. If someone else makes one in a person's name, how does that person find out?
    - (a) **Ruled.** They see it in My account, and administrators see it in Activity. Nothing is sent. Pros: nothing to build. Cons: few people look there unasked.
    - (b) An email to the owner when a token is made, where email works, after the pattern of story 1.17's notice. Pros: the usual protection for lasting credentials. Cons: another kind of message with its own text, limits and failures: about one more build.
    - (c) A line at the next sign-in, as after an administrator's reset. Pros: works without email. Cons: the intruder may be the next to sign in, and then sees it instead.

## Rulings made during the builds

- **Build 1, question 1 (the product owner, 2026-12-19, "Yes to both", on the orchestrator's recommendation):** a self-hosted server that runs without the `TRUSTED_PROXIES` line logs one line saying so. The rule itself stays: the line's presence decides. Build 7 adds it, knowing a self-hosted runtime by a sign other than that line (the runtime's `clientIp`), and names no address in the log line.
- **Build 1, question 2 (the product owner, 2026-12-19, the same answer):** an IPv4 client that arrives in the IPv4-mapped form is stored and shown as plain IPv4. Build 7 changes it, with the tests of `canonicalAddress`.
- **Build 1, the rest (Claude, accepted on the product owner's instruction, 2026-12-19):** build 7 also makes `clientAddressKey`'s `env` required. Build 14 writes the README's warning about listing whole networks and corrects the out-of-date comments in `deploy/selfhost/smoke.mjs` and `server-tests/account-routes.test.ts`. The verdicts are in `stories/1-the-clients-address.md`.
- **Build 2, question 2 (the product owner, 2026-12-19, "Yes to both", on the orchestrator's recommendation):** turning agent access on is refused unless the stored public address passes the strict rule (`isStrictPublicAddress`: `https:`, or `http:` on a loopback host), as the Email save refuses. New refusal `agent_access_needs_https`, status 409, approved wording: "Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed." Only the change from off to on is refused; saving the lifetime while it is already on, and turning it off, are not. Build 5 adds it, before any token is accepted, with tests first. A public address changed to `http://` afterwards is not possible: the strict rule already governs a changed address.
- **Build 2, the rest (Claude, accepted on the product owner's instruction, 2026-12-19):** the verdicts are in `stories/2-the-agent-access-setting.md`.
- **Build 3, question 1 (the product owner, 2026-12-20, "Yes", on the orchestrator's recommendation):** a token's name is refused when it holds a double quote or a hidden character, besides what D-16 already refuses, so that a name cannot end its own quotation in Activity or look the same as another. The sentence for a name that is not valid changes to "Enter a name of 1 to 80 characters, without double quotes or hidden characters." (`wording.md`). Build 4 changes the rule in `shared/accessTokens.ts`; the detail is in `stories/4-what-ends-a-token.md`.
- **Build 3, question 2 (the product owner, 2026-12-20, the same answer):** no limit on how many tokens a person may make over time, the ended ones included. Accepted as limit 15 below.
- **Build 3, the rest (Claude, accepted on the product owner's instruction, 2026-12-20):** the verdicts are in `stories/3-tokens-in-the-store.md`.
- **Build 4, question 1 (the product owner, 2026-12-20, "Yes to both", on the orchestrator's recommendation):** a token's name is also refused for a mark that looks like a double quote and for a blank character that Unicode does not class as a format character; the sign U+FE0F that emoji need still passes. The sentence in `wording.md` stays. Build 4b changes the rule; the detail is in `stories/4b-tokens-for-administrators.md`.
- **Build 4, question 2 (the product owner, 2026-12-20, the same answer):** the summaries of the routes for deactivation, the use of a reset link, the use of a recovery code and removal from a project say what happens to access tokens. Build 14 proposes the text, which the product owner approves before it is written.
- **Build 4, the rest (Claude, accepted on the product owner's instruction, 2026-12-20):** the verdicts are in `stories/4-what-ends-a-token.md`.
- **Build 4b, question 1 (the product owner, 2026-12-20, "Yes to all", on the orchestrator's recommendation):** the name rule is closed with four more points: U+FE0F passes only directly after an emoji or a keycap's character; a combining mark placed on a space is refused; three more blank characters are refused (U+1D159, U+13441, U+13442); two or more spaces in a row are made one, not refused. Letters of other scripts that look like Latin ones stay allowed: accepted limit 16 below. No further look-alike is added to the rule in this story. Build 5 changes the rule; the detail is in `stories/5-the-gate-accepts-a-token.md`.
- **Build 4b, question 2 (the product owner, 2026-12-20, the same answer):** the summaries of the routes `accounts` and `accountDetail` say that they answer access tokens. Build 14 proposes the text with the other four, which the product owner approves before it is written.
- **Build 4b, the rest (Claude, accepted on the product owner's instruction, 2026-12-20):** the verdicts are in `stories/4b-tokens-for-administrators.md`.
- **Build 5 (Claude, accepted on the product owner's instruction, 2026-12-20):** no question came from the build. A query value that starts as a token after white space or after `Bearer` is also refused as a token in the address (D-12), in build 7. Build 14's smoke test sends one token to the self-hosted server. Build 13 checks the log setting `redact_query_string` against Wrangler and Cloudflare's log. The other verdicts are in `stories/5-the-gate-accepts-a-token.md`.
- **Build 7, question 1 (the product owner, 2026-12-20, "Yes", on the orchestrator's recommendation):** a token in the address is refused when a query name or value starts as one, at once, after white space or after `Bearer`; no wider pattern (a whole pasted header, quotes, a token after other text) is added.
- **Build 7, question 2 (the product owner, 2026-12-20, the same answer):** no ceiling on tokens not accepted across the whole installation. Accepted as limit 17 below.
- **Build 7, the rest (Claude, accepted on the product owner's instruction, 2026-12-20):** build 14's README explains the log line `trusted_proxies_missing`. The other verdicts are in `stories/7-the-limits.md`.
- **Build 8, question 1 (the product owner, 2026-12-21, "Yes, to both", on the orchestrator's recommendation):** an operation identifier whose part after the dot contains `ssat_` is refused as `invalid_input` with the field `operationId`, so that a token an agent wrote into it is never stored. The check is in the shared field, so it holds for every draft change. No new text. Build 9 adds it, tests first.
- **Build 8, question 2 (the product owner, 2026-12-21, the same answer):** the sentence of `operation_expired` becomes "Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied." (`wording.md`). The other two sentences stay. Build 9 changes it.
- **Build 8, the rest (Claude, accepted on the product owner's instruction, 2026-12-21):** the verdicts are in `stories/8-operation-identifiers.md`.
- **Models (the product owner, 2026-12-21):** from build 9, the implementer and the review subagents both run on Opus 5.6 at high effort (first given as extra high, corrected to high the same day; where build 9's spec says extra high, read high). This replaces what D-1 and each build spec say of models and effort.
- **Build 9, question 1 (the product owner, 2026-12-21, "Yes, all four", on the orchestrator's recommendation):** a token's name that contains `ssat_` is refused, so that a token pasted as a name is never kept in the log or shown in Activity. Build 12 adds it to the rule in `shared/accessTokens.ts`, tests first. The sentence for a name that is not valid becomes "Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token." (the product owner, 2026-12-21, "Approve it"; `wording.md`). Until build 12 is merged the product still shows the earlier sentence.
- **Build 9, question 2 (the product owner, 2026-12-21, the same answer):** a token written into an operation identifier without its `ssat_` is not recognised and is stored with the identifier. Accepted as limit 18 below.
- **Build 9, question 3 (the product owner, 2026-12-21, the same answer):** a person may name their account so that Who reads like an agent's entry; the robot icon stays hidden from screen readers. Accepted as limit 19 below.
- **Build 9, question 4 (the product owner, 2026-12-21, the same answer):** the summary of the `activity` route says "filtered by person, kind, agent actions and time", approved wording. Build 14 writes it with the other summaries, and changes the test that pins it.
- **Build 9, the rest (Claude, accepted on the product owner's instruction, 2026-12-21):** the verdicts are in `stories/9-activity-shows-agents.md`.
- **Build 11, question 1 (the product owner, 2026-12-22, "Yes", on the orchestrator's recommendation):** when an address cannot be copied in Settings the page says "Could not copy. Select the address and copy it yourself.", approved wording (`wording.md`). Built in build 11.
- **Build 11, question 2 (the product owner, 2026-12-22, the same answer):** the two Copy buttons beside the addresses are read as "Copy address: API address" and "Copy address: MCP endpoint address", approved wording. Built in build 11.
- **Build 11, question 3 (the product owner, 2026-12-22, the same answer):** when the addresses cannot be read again after the public address changed, Settings hides them, with no line, until the next read that succeeds. Built in build 11.
- **Build 10, question 1 (the product owner, 2026-12-22, the same answer):** when an address cannot be copied beside a new token, the panel says the same sentence as Settings. Build 12 adds it.
- **Build 10, question 2 (the product owner, 2026-12-22, the same answer):** the Name column stays in place while the list of tokens scrolls sideways, and the column that holds Revoke has the heading "Revoke" for screen readers only. Build 12 adds both, in the part the two lists share.
- **Build 10, question 3 (the product owner, 2026-12-22, the same answer):** when a token being revoked had already expired, the page says "‹name›" had already expired. (the name in double quotes, as the line for a revoked token has it), approved wording. Build 12 adds it.
- **Build 10, question 4 (the product owner, 2026-12-22, the same answer):** "Enter your current password." for an empty password and "Choose at least one project." for a refused projects field are approved as build 10 uses them.
- **Build 10, question 5 (the product owner, 2026-12-22, the same answer):** with a longest lifetime of 1 day the hint reads "At most 1 day." Build 12 changes it.
- **Build 10, the review's E6 (the product owner, 2026-12-22, the same answer):** the reply that lists a person's own tokens says whose they are (the account's id), and the page shows a list only when it belongs to the account signed in on that page. Build 12 adds it, tests first.
- **Builds 10 and 11, the rest (Claude, accepted on the product owner's instruction, 2026-12-22):** the verdicts are in `stories/10-tokens-in-my-account.md` and `stories/11-agent-access-in-settings.md`.
- **The six route summaries (the product owner, 2026-12-22, "Yes to all", on the orchestrator's drafts):** the texts for `accountDeactivate`, `resetLinkUse`, `adminRecoveryUse`, `projectMemberRemove`, `accounts` and `accountDetail` are approved as `wording.md` ("Route summaries") now has them. They were drafted from the spec, not from each route's code: build 14 checks each against what the route does, writes it if it is true, and raises any that is not instead of changing the words.
- **Build 12, questions 1 to 7 (the product owner, 2026-12-22, "Yes to both", on the orchestrator's recommendation):** (1) on an administrator's own detail Revoke's text leaves out "They are not told." and an empty list says "You have no access tokens."; (2) Revoke's question has a line "Created ‹date and time›." in both lists; (3) the email change step in a user's detail also says "Their access tokens keep working; revoke them under Access tokens."; (4) the hint under "Issue a reset link" and the recovery page's introduction say that access tokens will be revoked, in words the product owner approves before they are built; (5) the list in a user's detail is named "Their access tokens" for assistive technology; (6) "Enter a whole number of days from 1 to 1." stays; (7) the Name column has a thin line in the border colour on its inner edge. Built by spec 12b.
- **Build 12, the rest (Claude, accepted on the product owner's instruction, 2026-12-22):** the verdicts are in `stories/12-tokens-in-administration.md`.
- **Build 12, question 4, the texts (the product owner, 2026-12-22, "Approve both"):** the hint under "Issue a reset link" becomes "The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens."; the recovery page's introduction becomes "This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›, and revokes the account's access tokens. It works until ‹time›." Sent to build 12b's session.
- **Build 12b, question 1 (the product owner, 2026-12-22, "Yes, add it", on the orchestrator's recommendation):** the reset page says, after its introduction and before the link is used, "Using it revokes the account's access tokens." Build 14 adds it, tests first. The emails stay as they are.
- **Build 12b, the rest (Claude, accepted on the product owner's instruction, 2026-12-22):** the verdicts are in `stories/12b-wording-after-build-12.md`.
- **Build 14, question 1 (the product owner, 2026-12-22, "Approve the texts", typed in the building session).** The README's section "Access tokens", its text on `TRUSTED_PROXIES` and the two command lines stand as written.
- **Build 14, questions 5 and 6 (Claude, accepted on the product owner's instruction, 2026-12-22).** A request with a bearer header before set-up answers `agent_access_off`, not 500: fixed with the whole-story review's fixes. The style capture's states 21, 41 and 42 are left to the next story that uses that file.
- **Build 14, questions 2 to 4 (the product owner, 2026-12-22, "Yes to both").** The three further README texts are approved as proposed; they stand in `wording.md` and are written with the whole-story review's fixes.
- **Whole-story review, question 1 (the product owner, 2026-12-22, "Yes to both", on the review's recommendation):** the refusal `needs_a_person` reads "This needs a person. Someone with the right access can do it in Site Survey Design."
- **Whole-story review, question 2 (the same):** the Activity entries for a token's creation, end, expiry and shortening also store the token's id, shown nowhere. This adds to D-18.
- **Whole-story review, question 3 (the same):** the server's refusal for days out of range keeps the code's sentence, the short one followed by "No token was created."; row 57 of `wording.md` is corrected to speak of the page alone.
- **Whole-story review, the findings (Claude, accepted on the product owner's instruction, 2026-12-22):** findings 1 to 9 are fixed before the pull request; 13 is recorded as a limit; 14 is deferred to the story that adds the MCP address (Epic 11); 15 is deferred to the next story that changes the user detail's replies. The report is `story-1-19-whole-review-report.md` in the orchestrator's notes.
## Limits accepted, to be entered in `accepted-limits.md` when the story is done

1. In Epic 1 a token can only list projects and read a project's name. "Read and draft" has no real route to change before story 2.1.
2. Request counts start again when the installation object restarts (CA-43, ruled).
3. Guessing is slowed for each address only. A token holds 256 random bits, so guessing from many addresses is still hopeless.
4. Last use can be up to a minute old. The expiry's entry can be late if the alarm is; the token is refused on time in any case.
5. Tokens depend on the machine's clock, as sessions and links do (story 2.26).
6. Someone who can read the installation's storage sees hashes, names, owners and times, never a token.
7. Lowering the maximum writes one entry for each affected token, in one step.
8. If the reply to Create is lost, a token exists that nobody has seen. It is in the list and can be revoked.
9. Under D-14 (a), an identifier reused in another project is a new operation.
10. Cross-origin pages cannot read replies to token requests: CORS comes with Epic 11.
11. A token typed into the path of an address is not recognised as one and may stay in a server's log.
12. While agent access is off, requests with tokens are refused without being counted.
13. A person is not told when a token is made in their name (D-27 (a)).
14. Behind a sign-in proxy that adds its own bearer header, an open page does not notice that its session ended until it is reloaded (D-8).
15. A person may make any number of tokens over time; only ten may be active at once. Each costs that person's own password check, and Activity shows every one (build 3, question 2).
16. A token's name may hold letters of other scripts that look like Latin ones, so two names can still look the same. Refusing them would refuse real names in those languages (build 4b, question 1).
17. Tokens not accepted are limited for each address only, with no ceiling for the installation: someone with very many addresses can keep guessing and can push a blocked address out of the 10,000 kept. A guess cannot succeed against 256 random bits, and a ceiling would let an attacker lock real agents out (build 7, question 2).
18. A token written into an operation identifier without its `ssat_` prefix is not recognised and is stored with the identifier for a day or longer. Nothing can tell such text from an agent's own (build 9, question 2).
19. A person can name their account so that their own entries in Activity read like an agent's ("‹name› via agent ‹token›"). The filter and the export's Via column tell the two apart (build 9, question 3).
## Sources (read 2026-12-19)

1. Cloudflare, Tail handler, "TailRequest", and Workers Logs, "Fetch request data": https://developers.cloudflare.com/workers/runtime-apis/handlers/tail/ and https://developers.cloudflare.com/workers/observability/logs/workers-logs/
2. The same Workers Logs page, "Full observability configuration"; and `config-schema.json` of the installed Wrangler 4.164.0.
