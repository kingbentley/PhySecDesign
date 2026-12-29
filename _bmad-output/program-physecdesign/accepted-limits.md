# Known, accepted limits of the proof of concept (stories 1.1 to 1.10, and stories 1.16 to 1.19)

Compiled 2026-12-04 from the `story/1.10` checkout. It is read-only research: no repository file was changed. Story 1.16's section was added on 2026-12-16 from the evidence record of its spec, story 1.17's on 2026-12-18 from the limits its spec records, and story 1.18's on 2026-12-19 from the limits its spec records and its evidence record. Story 1.19's section was added on 2026-12-23 from its spec's `decisions.md` and `evidence.md` and the records of pull request 39's two review rounds, after that pull request was merged.

## How to read this file

**Paths.** All paths are relative to `E:\dev\PhySecDesign\.claude\worktrees\story-1-8-b0c79c\`, and the short forms below are used throughout.

| Short form | Path |
|---|---|
| `DW` | `_bmad-output\implementation-artifacts\deferred-work.md` (1,261 lines; line numbers updated 2026-12-10, see below) |
| `IA` | `_bmad-output\implementation-artifacts\` |
| `S12` | `_bmad-output\specs\spec-story-1-2-set-up-a-new-installation\` |
| `S13` | `_bmad-output\specs\spec-story-1-3-sign-in-and-sign-out\` |
| `S4` | `_bmad-output\specs\spec-story-1-4-invite-a-person\` |
| `S5` | `_bmad-output\specs\spec-story-1-5-two-step-verification\` |
| `S6` | `_bmad-output\specs\spec-story-1-6-my-account-and-sessions\` |
| `S7` | `_bmad-output\specs\spec-story-1-7-projects-list-and-creating-a-project\` |
| `S8` | `_bmad-output\specs\spec-story-1-8-project-membership-and-the-access-gate\` |
| `S9` | `_bmad-output\specs\spec-story-1-9-installation-roles-deactivation-and-the-last-administrator\` |
| `S10` | `_bmad-output\specs\spec-story-1-10-administration-users\` |
| `S116` | `_bmad-output\specs\spec-story-1-16-require-two-step-verification-for-everyone\` |
| `S117` | `_bmad-output\specs\spec-story-1-17-optional-email-and-forgotten-passwords\` |
| `S118` | `_bmad-output\specs\spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts\` |
| `S119` | `_bmad-output\specs\spec-story-1-19-personal-access-tokens-for-agents\` |
| `st\` | the `stories\` folder of the story's own spec folder |

**Who ruled.**
- "Claude/K" means the file says "Claude, accepted on Kevin's instruction".
- "Kevin" means Kevin ruled or accepted the item himself.
- "Triager" means a build's own review-triage log rejected or deferred the finding. No person is named there.
- "Unstated" means the file names nobody.

**Columns.**
- "Owner" is the later story the file names. "None" means the item is unowned.
- "DW" is the `deferred-work.md` line of the entry's summary, or "not tracked".
- **DW line numbers, updated 2026-12-10.** The numbers were first taken from the 890-line `deferred-work.md` of 2026-12-04 (`2749bfd`; one row, story 1.10 row 31, from the 945-line one of `d163c17`). Since then lines have been added inside earlier entries, so every "DW" number in this file, including the `L` numbers in the DW column, was moved to the line holding the same text in the 1,261-line file at the story 1.15 freeze (`8651e43`). Four lines whose text appears more than once were placed by their position in an unchanged entry. Lines added to `deferred-work.md` later will move them again.
- "Conf." is how confident we are that the item is truly an accepted limit and still open.

**How the file was made.** Six read-only research passes were run: one each for stories 1.2+1.3, 1.4+1.5, 1.6, 1.7+1.8 and 1.9+1.10, and one for `deferred-work.md`, story 1.1's spec and the `site-studio` documents. The passes were merged here. A restatement in a later story is cross-referenced ("see …") instead of repeated. Every row cites a line that one of the passes read. Story 1.10's "Limits recorded" (`S10\decisions.md` L165–174) and its build note on accented names (L181) were checked again directly. Since then the file has been edited by hand: rows closed in place and counts corrected in pull request 21's review rounds 1 and 2 (`S10\decisions.md`), and story 1.2 row 10 and story 1.9 row 18 closed by SCRUM-312 (`IA\spec-scrum-312-small-fixes.md`). On 2026-12-07 story 1.12's whole-story review (finding 12) recorded what story 1.12 built or ruled: story 1.8 rows 15 and 23 and story 1.9 row 9 closed (built on 2026-12-06), story 1.8 row 10 partly closed (its page part built by 2026-12-07), and story 1.7 row 6 repointed to story 2.1.

**Counts.** Every count in this file is of open rows only: a row marked **Closed** is not counted, and one marked **Partly closed** is, as part of it is still open; so is a row ruled for a fix not yet made, until the fix lands. Grouped rows are counted once.

| Group | Open rows |
|---|---|
| Story 1.1 | 8 |
| Story 1.2 | 16 |
| Story 1.3 | 25 |
| Story 1.4 | 8 |
| Story 1.5 | 34, numbered 13 to 51 (plus a group of minor items) |
| Story 1.6 | 57 |
| Story 1.7 | 22 |
| Story 1.8 | 19 |
| Story 1.9 | 17 |
| Story 1.10 | 20 |
| Story 1.16 | 6 |
| Story 1.17 | 25 |
| Story 1.18 | 31 |
| Story 1.19 | 29 |
| Story 2.1 | 2 |
| Story 2.3 | 7 |
| Story 12.2 | 1 |
| CI, Codacy and housekeeping | 8 |
| Prototype documents | 3 grouped rows |

About 296 open rows remain after merging (three fewer after story 1.12's closures of 2026-12-07; six more with story 1.16's limits; 25 more with story 1.17's, about 321 in all; 31 more with story 1.18's, about 352 in all; 29 more with story 1.19's and two fewer with its closures of 2026-12-23, and one fewer for story 1.10, whose count was one too high, about 378 in all; two fewer with story 2.1's closures of 2026-12-23 and three more with its limits, about 379 in all; one fewer with story 12.1's closure of 2026-12-24, about 378 in all; five fewer with the closures of 2026-12-25 (SCRUM-279, SCRUM-285 and SCRUM-309), about 373 in all; counted again from the rows on 2026-12-25, after the thirteen closures of SCRUM-286, SCRUM-309 and the check of the rows of stories 1.1 to 1.14 and CI: 355 in all, the three grouped rows included; five fewer with the later closures of 2026-12-25, one row each of stories 1.1, 1.3, 1.6, 1.7 and 1.10, 350 in all; nine fewer with the closures of 2026-12-25 and 2026-12-26 by SCRUM-289, SCRUM-291, SCRUM-298, SCRUM-306, SCRUM-307 and SCRUM-308, 341 in all; ten fewer with the closures of 2026-12-26 by SCRUM-290, SCRUM-293, SCRUM-294 and SCRUM-297, and six more with the limits those left, 337 in all; one more on 2026-12-26 with a further SCRUM-290 limit, 338 in all; one more on 2026-12-27 with a story 12.2 limit, 339 in all; seven fewer with the closures of 2026-12-28 by SCRUM-286, SCRUM-287, SCRUM-288 and SCRUM-306, and one more with the limit SCRUM-306 left, and one fewer for CI, whose count was one too high, 332 in all; five more on 2026-12-28 with story 2.3's limits, its first row not counted before, 337 in all; four fewer on 2026-12-28 with SCRUM-440, one of story 2.1 and three of story 2.3, 333 in all; one more on 2026-12-28 with story 2.3's row 6, 334 in all; four more on 2026-12-28 with SCRUM-437, 338 in all). About 45 of them are already tracked in DW; the rest are not. The section "Since closed" lists about 60 more items that are no longer open; they are not counted here.

---

## Ten most worth revisiting

1. **No deployed proof that a write's caller receives the version-stop reason.** This is stories 1.1 and 1.2, D-2 and D-11 (DW 4). Every write in every story since then rests on the "never retry after a bare reset" fallback. (Corrected 2026-12-24, story 12.1: the reason alone was never enough, since a call that was already being served receives it too and may have saved its change. A change is now sent again only when the object refused it, or when the stop's reason names its own release as the caller, and is otherwise answered as one that may have been saved, with or without a reason. Three changes leave the same result when made twice (ending a session, recording a use, recording a project's last activity) and are sent once more after any stop. What stays unproven on Cloudflare is only whether the reason arrives. Without it every reply is still true; only a change whose own call stopped the object is then not sent again by itself, while one the object refused as updating still is.)
2. **Tables are created before the data-format check.** This is story 1.2 (DW 38). Every story has added tables the same way, and it must be fixed before the first update in Epic 9.
3. **Self-hosting trusts the client address and the proxy.** Story 1.3 D-11 means there is no address limit when the address is unknown (DW 180). A self-hosted client could spoof `CF-Connecting-IP` (DW 69; closed by story 1.19, see story 1.2 row 5), and email-failure rows then have no bound (DW 152). Behind a proxy that ends TLS, the origin and public address are wrong (DW 65, 296). Stories 2.21 and 2.22 own all of these.
4. **The password-change ticket is stored raw, not hashed** (DW 695). Story 1.2's set-up tickets are compared by SQL equality, with the same pattern. Neither has an owner. (Closed 2026-12-25 by SCRUM-279: the five ticket tables, `setup_tickets`, `signin_tickets`, `account_check_tickets`, `account_password_tickets` and `account_access_token_tickets`, all held the ticket itself; each now holds only its SHA-256.)
5. **The 60-second tombstone and late-completion window.** In story 1.6, someone holding an old cookie can sign out the new session within 60 seconds. A sign-in whose ticket was written after a sign-out completes anyway. An invitation accepted with a signed-out cookie still starts a session (DW 669, Kevin 2026-11-29).
6. **The self-hosted deployment key is a readable environment variable** (story 1.5 D-16, DW 310). Two deploys at the same time can silently replace the key (DW 301). Installations from before story 1.5 have no key, and an update cannot put one (DW 319).
7. **The Users read is capped at 2,000, and the projects list has no paging.** The accented-name cut-off quirk goes with the cap (story 1.10 D-4, `S10\decisions.md` L167 and L181). The projects list is unpaged (story 1.7 D-13); story 1.12 handed its paging to story 2.1 with a dated DW line (its D-3). An invitation carries at most 200 projects (story 1.10 D-6). The other two are not tracked in DW.
8. **Every project address shows the same browser-held drawings, and an edit made less than 350 ms before leaving the page is lost.** This is story 1.7 D-8 and D-4, until story 2.1. Neither is tracked in DW. (Closed 2026-12-23 by story 2.1, story 2: the shared project comes from the server, and nothing at its address is kept in the browser.)
9. **Many paths were never run against a deployed installation, or on a real phone.** These include the access-gate test routes answering 404 (DW 786), restore keeping members (DW 791), the phone keypad and autofill (DW 305), and the two-step and Administration screens on Cloudflare. Story 1.10's untested browser paths are not in DW at all.
10. **The text sweep for "no access check outside the gate" can be evaded** (story 1.8 D-13). Values built by joining strings, renamed constants and `shared\` are not read. The sweep is the only guard on that rule, and it is not tracked. (Closed 2026-12-25 by SCRUM-285: the sweep reads the parsed code with the TypeScript compiler, `shared\` too, and catches each of these. It found no access check outside the gate.)

---

## Rulings of 2026-12-04 on five rows that had none

Each is "Claude, accepted on Kevin's instruction, 2026-12-04" ("Recommend rulings for the five items and run with them"). Kevin may overrule any.

1. **Story 1.2 row 10: a password with spaces around it passes the "not the same as the email" check** (`deferred-work.md` L52–53).
   - (a) Leave it: the password is taken as typed and only letter case is ignored. Pro: no change. Con: " name@example.com " is accepted as a password for that email, which is the guess the rule exists to stop.
   - (b) **Ruled.** The comparison also ignores spaces around the password; the password itself is still stored and checked exactly as typed. Pro: closes the gap without changing what a password may be. Con: one shared rule to change and its tests, used by set-up, accepting an invitation and changing a password.
   - Not a limit any more: a small fix, to be made after story 1.10 is merged, not in its pull request (Jira SCRUM-312). Made 2026-12-04 (`IA\spec-scrum-312-small-fixes.md`); the row is closed.
2. **Story 1.3 row 18: the `__Host-` session cookie was never checked in Kevin's own Chrome on `http://localhost`** (story 1.3 spec 3).
   - **Ruled: accepted, no action.** Every browser-test run signs in with that cookie in Chromium on `http://127.0.0.1`, and Chromium treats `localhost` the same way. Check by hand only if a sign-in under `npm run dev` ever fails to stick.
3. **Story 1.6 row 2: two departures from CA-19's plain wording on page-open pings** (story 1.6 `decisions.md` L11, L23).
   - **Ruled: stands as accepted on 2026-11-26.** A page loaded hidden sends its page-open ping when first shown; the page-open and sign-in-in-place pings are always sent and only deliberate in-app openings are limited to one a minute. Both read "opening a page" sensibly for a one-page app, and the alternative (a hidden tab counting as use, or a sign-in not counting) is worse. Shown to Kevin on 2026-12-04.
4. **Story 1.8 row 16: the password change answers "account changed" before checking its ticket** (story 1.8 spec 5, build note 3).
   - **Ruled: accepted.** It follows from the gate deciding first (D-2, D-9), which is the rule for every route. It happens only when the page shows a different account from the one signed in; the ticket is used up either way, nothing is changed, and a test pins the order.
5. **Story 1.9 row 18: "the account's unused invitations" could be read as invitations to the account** (`spec-pr-20-review-round-1.md` L50).
   - (a) Leave the wording. Con: an administrator confirming a deactivation or demotion may misread what is cancelled.
   - (b) **Ruled.** Reword to say the invitations this person sent that have not been used yet, in the deactivation and the demotion confirmations alike. Made with ruling 1's fix (Jira SCRUM-312), since both touch story 1.9's wording outside story 1.10's review round. Made 2026-12-04 (`IA\spec-scrum-312-small-fixes.md`): the phrase was only in the two route summaries and code comments, not in the confirmations on screen, which already said "invitations they sent stop working"; the row is closed.

---

## Story 1.1: Run the app on Cloudflare (`IA\spec-1-1-run-the-app-on-cloudflare-with-a-portable-server-core.md`)

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | A write may not be retried cleanly through a version stop | `callObject` retries a write only when the version-stop reason is present. It is unproven on Cloudflare that the caller receives that reason. Writes fail safe and are never retried after a bare reset. (Corrected 2026-12-24, story 12.1: a stop does not always come before anything is written. It also ends a call of the object's own release that is being served, which may have saved its change and receives the same reason, so a write could be made twice. A change is now sent again only when the object refused it, or when the stop's reason names its own release as the caller; otherwise the reply says that it may have been saved. Three changes leave the same result when made twice (ending a session, recording a use, recording a project's last activity) and are sent once more after any stop. Shown locally with two releases, not on Cloudflare.) | E4; 1.2 D-2, D-11 | DW 4–17, 86–97 | Kevin (D-11, DW 9) | None (the deployed proof is "future work") | DW 4 | high |
| 2 | The data-format check blocks calls that do not depend on the version | An update may have no way to reach an object whose data is not yet converted. | B4 (defer) | spec L153; DW 20–21 | Unstated | Story 9.4 | DW 20 | medium |
| 3 | Nothing checks that the dev review middleware runs before the Worker | Swapping the order of the Vite plugins would break review links in development without anyone noticing. It is checked by hand. | V3 | DW 24–25 | Unstated | None | DW 24 | medium |
| 4 | Review links work only in the Vite development server | Deployed, the Worker answers `not_available`. | Kevin's decision | spec L55; `site-studio\README.md` L48 | Kevin | Stories 4.10 and 4.11 (DW 243) | Mentioned at DW 237–243 | high |
| 5 | The release is always 0.0.0 before the first release | The version rule never fires between deployments. | B1 (rejected) | spec L151 | Triager | Story 9.2 | Not tracked | medium |
| 6 | **Closed 2026-12-28.** HEAD on a GET route answers 405 | Fixed by SCRUM-286: HEAD takes the GET route's whole path, access checks included, and answers its status and headers with no body; every other answer to HEAD has no body either (`site-studio/server/api/router.ts`, `withoutBody` in `server/index.ts`). It is no more a use of the session than that GET is. `Allow` names HEAD beside GET. Tested by `server-tests/head-requests.test.ts` and the self-hosted smoke test; not seen through Cloudflare itself. | E8 | spec L137 | Triager | None | Not tracked | medium |
| 7 | A wrong content type, an oversized body and bad JSON all answer one `invalid_input` with no field | | B6d | spec L138 | Triager | None | Not tracked | medium |
| 8 | **Closed 2026-12-28.** A repeated query parameter keeps only its last value | Fixed by SCRUM-286: a query that names a parameter twice is refused `invalid_input`, whatever the values (`readInput` in `site-studio/server/api/router.ts`). Tested by `server-tests/api.test.ts`. | B6e | spec L139 | Triager | None | Not tracked | medium |
| 9 | **Closed 2026-12-25.** A chunked body is buffered before the size check | Fixed by SCRUM-286: `textWithin` in `site-studio/server/api/router.ts` reads the body as a stream and cancels it at the first chunk that goes over the route's limit, or over the declared length where that is smaller. The refusals are the same. It is the only public route code that reads a request's body. Tested by `server-tests/api.test.ts`, which counts how much of an endless stream was pulled. Before: only the byte count was patched. | E6 | spec L135 | Triager | None | Not tracked | medium |
| 10 | **Closed 2026-12-25.** Self-hosted pages and assets carry no security headers | Fixed by SCRUM-286, on both hosts: `serveAsset` (`site-studio/server/assets.ts`, `PAGE_PROTECTION`) puts `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'` and `X-Content-Type-Options: nosniff` on every page and asset. Tested by `server-tests/page-headers.test.ts`, `browser-tests/page-headers.spec.mjs` and the self-hosted smoke test, which also checks one built file of each kind for its content type. Nothing legitimate frames the app: the one frame in it, Google Maps' (`src/MapCanvas.jsx`), has no address. Not part of it: a full content security policy, which needs a study of map tiles, Google Maps, PDF.js and inline styles first, and `Referrer-Policy` on pages other than the link pages. | B10b | spec L144 | Triager | "First story serving account pages" | Not tracked | low |
| 11 | Smoke-test leftovers | There is a rare port race (E16, L148). The clean-up after a failed check was read, never run (L115). | E16 | spec L148, L115 | Triager | None | Not tracked | low |
| 12 | **Closed 2026-12-28** (its CI part on 2026-12-25). Object-call retries have no wait; CI runs on both push and pull request | The second sending of an object call follows a wait of 100 to 150 milliseconds (SCRUM-286, `retryPause` in `site-studio/server/objects/call.ts`; tested by `server-tests/call-retry.test.ts`). CI no longer runs twice: `push` is limited to `main` and `develop`, and a newer commit cancels a pull request's older run (`.github/workflows/test.yml`). Before: B13a is partly overtaken by the CI speed-up. | B12c, B13a | spec L158–159 | Triager | None | Not tracked (see DW 721) | low |
| 13 | **Partly closed 2026-12-28.** `config.capnp` mixes default path bases, `data/do` is not ignored, and preview URLs are on by default | SCRUM-286: git ignores `site-studio/data/do/`, where a self-hosted server started from `site-studio/` keeps its data. Still open: the path bases and the preview URLs. | B11a | spec L156, L119 | Triager | None | Not tracked | low |

## Story 1.2: Set up a new installation

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | No deployed proof that a write's caller receives the version-stop reason | This is the same item as story 1.1 row 1. On Cloudflare no stop ever met a write. Accepted as fail-safe, because writes in the update window got 503 or a normal reply, never a 500. (Corrected 2026-12-24, story 12.1: it was not fail-safe where the reason did arrive, since a change saved just before the stop was then sent again; see story 1.1 row 1. Now a change whose reply is lost is answered 500 `may_have_been_saved`, whether or not the reason arrives.) | D-2, D-11(1) | S12 `SPEC.md` L124, 129, 134; st `4-acceptance-on-cloudflare.md` L141, 185 | Kevin | None | DW 4 / 86 | high |
| 2 | "Counts hold across Worker copies" was never observed | Accepted as true by design, because one object holds the counts. | Criterion 22, D-11(3) | S12 `SPEC.md` L134; st 4 L175, 187 | Kevin | None | DW 108 (update L113) | high |
| 3 | After a Cloudflare rollback restores an older set-up code, set-up is refused until the next deploy | This is D-7's stated "known cost". | D-7 | S12 `SPEC.md` L130; `.memlog.md` L80; st `5-code-review-fixes.md` L24 | Kevin | None | Not tracked (DW 80 names the cost for the rejected design) | high |
| 4 | Self-hosted set-up is refused, and the page wording assumes Cloudflare | Self-hosted set-up waits for story 2.21's set-up code. | Spec assumption | S12 `SPEC.md` L116; st 3 L81 | Unstated | Stories 2.21 and 2.22 | DW 128 | high |
| 5 | **Closed 2026-12-25.** A self-hosted client can choose its own `CF-Connecting-IP` and get fresh per-address counts | Overtaken by story 1.19 (D-11, builds 1 and 7): self-hosted, the address is the connection's own, which a client cannot choose; `X-Forwarded-For` is read only behind a proxy listed in `TRUSTED_PROXIES` (`clientAddress` in `site-studio/server/api/clientAddress.ts`; `deploy/selfhost/config.capnp` ships the line). Tested by `server-tests/client-address.test.ts` and `npm run smoke:selfhost-address`. A configuration whose `TRUSTED_PROXIES` line was deleted still believes the header, and logs `trusted_proxies_missing`. Before: The cap of 100 per hour still holds. Story 1.6 D-4 adds that the client also chooses the address its session list shows. | Spec 2 notes | S12 st 2 L99, 108 | Unstated | Stories 2.21 and 2.22 | DW 69 | high |
| 6 | Self-hosted behind a proxy that ends TLS, the origin rule may refuse every set-up and record the wrong public address | Unverified. | Spec 2 deferral | DW 64–66 | Unstated | Stories 2.21 and 2.22 | DW 65 | medium |
| 7 | The public address is taken from the request's own origin | Finding B4 ("may be `http:`") was rejected. Story 1.4 later found invitation links starting with `http://` (see story 1.4 row 2). | B4 | S12 st 1 L126 | Triager | Unclear | DW 296 | medium |
| 8 | Without a client address, every request shares one wrong-code bucket | This was an assumption for local runs. DW 434 later found that Miniflare sets 127.0.0.1. | Assumption | S12 `SPEC.md` L115 | Unstated | None | DW 434 (related) | medium |
| 9 | Tables are created before the data-format check | Harmless before the first release (standing rule 8). Every later story adds tables the same way. | Spec 1 | S12 st 1 L84 | Unstated | Epic 9 | DW 38 (also DW 811) | high |
| 10 | **Closed 2026-12-04.** A password with spaces around it passed the "not equal to the email" check | Fixed by SCRUM-312 (`IA\spec-scrum-312-small-fixes.md`), as ruled on 2026-12-04 (section "Rulings of 2026-12-04 on five rows that had none", ruling 1): `passwordEqualsEmail` in `shared/setup.ts` also ignores spaces around the password, so set-up, accepting an invitation and changing a password, on the page and on the server, all refuse it; the password itself is still stored and checked as typed. Checked in `setup-rules.test.ts`, `setup-routes.test.ts`, `invitation-routes.test.ts` and `account-change-routes.test.ts`. | Spec 1 | DW 52–53 | Claude/K (2026-12-04) | SCRUM-312, after story 1.10 | DW 52 | medium |
| 11 | **Partly closed 2026-12-25.** Turkish dotless i and combining marks are counted imperfectly | The other part, that names accept control and bidirectional characters, is fixed by SCRUM-287: a new name of a person or of the installation refuses control, bidirectional and other hidden characters (`site-studio/shared/showableName.ts`), except the joiners and selectors that real names and emoji need. A name stored before is still read. A person's is checked whenever it is entered or saved again, the installation's only when it is changed. A joiner between two letters of a script that writes with joiners is allowed even where it changes nothing one can see, so two such names can still look the same: an exact rule needs Unicode's joining data. Flags made of tag characters (England, Scotland, Wales) are refused too. Tested by `tests/showable-name.test.mjs` and `server-tests/hidden-names.test.ts`. | B7, B11 | S12 st 1 L129, 133 | Triager | None | Not tracked | medium |
| 12 | **Closed 2026-12-25.** Set-up tickets are stored as they are and matched by SQL equality, not in constant time | Fixed by SCRUM-279: only a ticket's SHA-256 is stored, and the hash of the presented ticket is what SQL compares, so neither the rows nor the time taken gives a ticket away. Administrator recovery's tickets share the table. | B13 | S12 st 1 L144 | Triager | None | Not tracked (similar to DW 695) | medium |
| 13 | **Closed 2026-12-28.** The `setup_code_replaced` table is never pruned | Fixed by SCRUM-287: its rows go in the step that completes set-up, and at the start of an object already set up. Until then they stay: only a deployment adds one, never a visitor, and dropping one would let that code work again after a rollback. After set-up every attempt is refused `setup_closed` before a fingerprint is looked at. Tested by `server-tests/setup-store.test.ts`. Before: It gains one row per redeploy before set-up. | Spec 5 #1 | S12 st 5 L94 | Triager | None | Not tracked | high (low impact) |
| 14 | **Closed 2026-12-28.** A code made only of spaces or dashes counts as a wrong attempt | Fixed by SCRUM-287: such a code is refused `invalid_input` for the field `code` and not counted (`setup` in `site-studio/server/api/handlers.ts`); a completed set-up is told instead. An administrator recovery code was refused so already. Tested by `server-tests/setup-routes.test.ts`. Before: The page refuses it first. | Spec 5 #7 | S12 st 5 L100 | Triager | None | Not tracked | high (low impact) |
| 15 | While set-up is open, the address becomes `/setup` and a review-link hash is dropped | | Spec 3 #6 | S12 st 3 L106 | Triager | None | Not tracked | medium |
| 16 | CI trace artifacts may hold the per-run set-up code | The installation is throwaway. | Spec 3 #7 | S12 st 3 L107 | Triager | None | Not tracked | medium |
| 17 | An empty alert region uses `display:none` and may not be announced | See story 1.5 row 41. | Spec 3 #12 | S12 st 3 L112 | Triager | Story 3.4 (via DW) | DW 404 | medium |
| 18 | The installation-wide cap of 100 per hour was never exercised on Cloudflare | Shown by server tests only. | Row 21 | S12 st 4 L32, 174 | Orchestrator (frozen) | None | Not tracked | medium |
| 19 | On Windows, browser tests fail from a checkout path longer than about 60 characters | Caused by the 260-character path limit. | Spec 4 | S12 st 4 L111, 145 | Unstated | None (operational) | DW 139 | high |
| 20 | On Windows, builds fail now and then on an esbuild file lock | A retry works. | Spec 4 | S12 st 4 L117, 146 | Unstated | None | DW 146 | high |
| 21 | **Closed 2026-12-28.** The deploy command refuses `--name=foo`, and a repeated option keeps its last value | Fixed by SCRUM-288: `parseDeployArgs` (`site-studio/scripts/deploy-cloudflare.mjs`) takes `--name=value` and `--url=value`, and refuses an option given twice, an empty value, and a name that starts with `-` or has spaces around it, as the recovery command does, before anything is built. Tested by `tests/deploy-cloudflare.test.mjs`. | Spec 4 review #2, #3 | S12 st 4 L210–211 | Triager | None | Not tracked | medium |
| 22 | The Worker's HTTPS redirect and HSTS never act when self-hosted | The bundled web server is relied on (AD-16). | D-1, D-8 | S12 `SPEC.md` L123, 131 | Kevin | Story 2.21 era | Not tracked | low |

## Story 1.3: Sign in and sign out

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | "Busy" refusals under load, and an unproven memory claim behind the hash queue | One scrypt hash runs at a time, with at most 20 waiting, then `signin_busy` (503). Nothing was run on Cloudflare without the queue. | D-5 amended | S13 `SPEC.md` L125, 179–180, 205; st 4 L92 | Kevin | Every story that hashes, and 9.4 | DW 216 | high |
| 2 | A counted attempt stays counted after an infrastructure failure or a race into a full queue | This keeps the rule that an attempt is counted before it is checked. | E-17 | S13 `SPEC.md` L156, 205; st 1 L126 | Kevin / triager | None | Only within DW 248 | high |
| 3 | No per-address limit when the address is unknown, so self-hosted sign-in has no address limit | The email and marker counts are relied on. (Update 2026-12-23, story 1.19, D-11: reworded. "When the client's address is unknown there is no per-address limit at sign-in." Self-hosted, the address now comes from the connection, or from `X-Forwarded-For` behind a proxy listed in `TRUSTED_PROXIES`, and the limit holds (`npm run smoke:selfhost-address`). It stays unknown where the connection has none, such as a Unix socket. Tokens that are not accepted share one count there. Stories 2.21 and 2.22 fill the list.) | D-11 | S13 `SPEC.md` L80, 188 | Kevin | Stories 2.21 and 2.22 (also 1.14, 1.17, 1.19) | DW 180 | high |
| 4 | Email-failure rows have no bound when the address is unknown | | Code review group 1 | S13 `code-review.md` L55–58 | Review (defer) | Story 2.22 | DW 152 | high |
| 5 | Installations on one host name with different ports are not cookie-isolated | Isolation needs separate host names. | D-12 | S13 `SPEC.md` L53, 189 | Kevin | Stories 2.21 and 9.1 (docs) | DW 189 | high |
| 6 | Sign-in is not refused while an update is under way | This waits for story 9.3's update record. | Non-goal | S13 `SPEC.md` L141, 166 | Unstated | Story 9.3 | Not tracked as its own entry | high |
| 7 | A full copy of the storage includes the HMAC key for the email counts | Keyed hashing protects only a partial copy. | A-13 | S13 `SPEC.md` L154 | Unstated | None | Not tracked | high |
| 8 | One marker per browser per installation, so people sharing a browser displace each other's marker | | D-3 note | S13 `SPEC.md` L209–210 | Claude ("Notes for Kevin") | None | Not tracked | medium |
| 9 | The marker carries the account id in clear text | The id is a random UUID. | Code review group 1 | S13 `code-review.md` L73 | Kevin (D-3) / triager | None | Not tracked | medium |
| 10 | A well-formed reviewer link skips sign-in on the page | | D-7, D-14 | S13 `SPEC.md` L41, 191 | Kevin | Story 1.8 (gate), stories 4.10 and 4.11 | DW 237 | medium |
| 11 | Emails are not Unicode-normalised, so two forms of one email are two accounts | Emails are only trimmed and lower-cased. | D-15 | S13 `SPEC.md` L192; S12 st 5 L96 | Kevin | Stories 1.4, 1.10 and 1.17 keep the rule | DW 237 / 244 | high (by design) |
| 12 | The refusal timing test may be flaky on a slower runner | | Spec 2 #15 | S13 st 2 L158 | Triager | None | DW 265 | medium |
| 13 | A correct 20th attempt from an address stretches the clearing time of the other 19 rows | | Spec 1 #11 | S13 st 1 L127 | Triager | None | Not tracked | medium |
| 14 | **Closed 2026-12-26.** A session cookie over 512 characters is ignored and never cleared by the session read | Fixed by SCRUM-289: `prefixedCookies` (`site-studio/server/auth/session.ts`) passes such a value on as present and empty, so it still names no session and the session read clears it. A usable cookie of the same name is preferred. The cookies kept on purpose all hold a well-formed token and are unchanged. Tested by `server-tests/session-token.test.ts` and `server-tests/signin-routes.test.ts`. | Spec 2 #19 | S13 st 2 L162; `code-review.md` L78 | Triager | None | Not tracked | medium |
| 15 | The declaration sweep does not stop a handler from reading the raw `Cookie` header | | Spec 2 #8 | S13 st 2 L151 | Triager | Story 1.8 | Not tracked | low |
| 16 | The password fixture was made under workerd on Windows, not Docker on Linux | | Spec 2 #10 | S13 st 2 L153 | Triager | Story 2.24 | Not tracked | medium |
| 17 | Probe tool quirks | `/make` was public while deployed, and the JSONC was parsed with regular expressions. | Spec 2 #11, #12 | S13 st 2 L154–155; `code-review.md` L178, 183 | Triager | None | Not tracked | low |
| 18 | Kevin's own Chrome on `http://localhost` was never checked for the `__Host-` cookie | | Spec 3 #6 | S13 st 3 L83, 118 | Triager (reported for Kevin) | Kevin | Not tracked | high |
| 19 | **Partly closed 2026-12-26.** On a phone, the account trigger shows only a few letters of the name | SCRUM-290. On the projects list and in Administration the button is now up to 180 px wide on a phone, where 76 px left the name 39 px (`site-studio/src/account-menu.css`). Still open: the project page's header has no room, so its button stays 76 px. Tested by `browser-tests/signin.spec.mjs` "a long name has the header's room". | Spec 3 #12 | S13 st 3 L124 | Triager | None | Not tracked | medium |
| 20 | **Closed 2026-12-26.** The account menu does not close when focus leaves it, and one Escape closes both the menu and a prototype dialog | Fixed by SCRUM-290: focus moving to an element outside the menu closes it, without moving focus or cancelling a My account dialog already asked for, and one Escape closes one thing, a dialog before the menu (`site-studio/src/AccountMenu.jsx`). Focus going into a dialog does not close the menu, so the dialog can give focus back to it. Tested by `browser-tests/signin.spec.mjs` (the "SCRUM-290" tests). | Spec 3 #13 | S13 st 3 L125; `code-review.md` L195 | Triager | None | Not tracked | medium |
| 21 | **Closed 2026-12-25.** Overlapping session reads can be applied out of order | Fixed by story 1.6 (specs 5, 7a1 and 7b): every session read after the first is dropped when a newer one was made or applied (`readConfirmed`, `signedInAgain`, `readFromPage` and `checkSession` in `site-studio/src/main.jsx`). Tested by `browser-tests/session-in-place.spec.mjs`, "Spec 5's row 10" and "Round 1, the sign-in page's own read made stale". Before: Story 1.6 later re-found the same class of problem. | Spec 3 #14 | S13 st 3 L126 | Triager | None | Related to DW 570 | medium |
| 22 | **Closed 2026-12-26.** The page is blank while the set-up and session reads are pending, up to 5 seconds each | Fixed by SCRUM-290: after half a second the page shows "Opening Site Survey Design…" in a status region that was there from the start (`site-studio/src/Opening.jsx`), one line for both reads and for the page's own code. Tested by `browser-tests/signin.spec.mjs` "a slow set-up read and session read" and "a load whose reads answer before half a second". | Code review group 2 | S13 `code-review.md` L197 | Triager | None | Not tracked | medium |
| 23 | **Closed 2026-12-26.** The set-up done page's "Sign in" link may be under 44 px on an iPhone | Fixed by SCRUM-290: it measured about 22 px high, and is now 44 px on a phone and 32 px elsewhere (`site-studio/src/admin/setup.css`). Tested by `browser-tests/signin.spec.mjs` "the set-up done page says to sign in". | Code review group 2 | S13 `code-review.md` L206 | Triager (citing D-9) | None | Not tracked | medium |
| 24 | Page-level browser-test gaps | No 200% zoom test, no width check of Sign out, `signin_busy` and network failure are not shown in a browser, and the serial file stops at its first failure. | Code review group 2 | S13 `code-review.md` L202–208; st 3 L123 | Triager | None | Not tracked | low |
| 25 | **Closed 2026-12-25.** Smaller server-side items | SCRUM-289. The index is there since story 1.6, spec 2b (`sessions_user_id` in `site-studio/server/installation/signInStore.ts`; no test names it). `hash_identity` now holds a SHA-256 digest of the salt and hash (`hashIdentity` in the same file), computed in each step from the row that step reads (a pending sign-in copies the ticket's, just compared in the same step). A non-scrypt hash cannot be stored: all five writers (set-up, invitation, password change, reset link, administrator recovery) take `passwordHashInput` (`setupStore.ts`), which accepts only the scrypt algorithm. Before: There is no index on `sessions.user_id`. A non-scrypt hash skips the queue. `hash_identity` copies the salt and hash into tickets for up to 5 minutes. | Code review group 1 | S13 `code-review.md` L62, 74, 76 | Triager | None | Not tracked | medium |
| 26 | The marker's own count was not shown on Cloudflare | | Check 9 | S13 st 4 L82, 91 | Kevin | None | DW 275 | high |
| 27 | The browser part of the success signal was never driven on a deployed installation | | Spec 4 | S13 st 4 L90 | Kevin ("Accept local coverage") | None | DW 279 | high |
| 28 | An aborted queued request and the fail-closed start-up were not shown on Cloudflare | | Spec 4 follow-up | S13 st 4 L116–119 | Unstated | None | Not tracked | medium |
| 29 | The reset notice or two-step offer is lost if the tab closes, or its next load fails, during the reload after another account signs in | The notice crosses that reload in `sessionStorage`, with no secret, for at most a minute (`site-studio/src/signInHandover.js`). A tab closed right after any sign-in loses it too. | SCRUM-321 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |
| 30 | Two account menu cases in a narrow window | A sign-out that is not confirmed is not told when the person has moved to another page meanwhile, as the menu is drawn anew. With the menu closed by focus leaving it, Escape does not cancel a My account dialog still loading; a press does. | SCRUM-290 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |
| 31 | A sign-out from the account menu that is confirmed only after signing in again in the session-ended dialog still shows the sign-in page | It was so before SCRUM-290. When the reply that clears the cookie arrives after the new sign-in, the new cookie is cleared with it and the new session stays, unused, until its idle limit. When only the reply's body is late, the page shows signed out while the browser is signed in, until the tab is shown again or the page is loaded again. | SCRUM-290 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |

## Story 1.4: Invite a person

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | The browser's history may keep the invitation address with its secret | The secret is single-use and expires after the invitation life set in Settings (7 days by default; update 2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I22). | Review finding 26 | S4 `SPEC.md` L129; `review-spec.md` L279 | Kevin ("Apply all 29") | None | Not tracked | high |
| 2 | Invitation links start with `http://` when the Worker sees http, for example behind a proxy that ends TLS | | Spec 3, ruling 3 | S4 st 3 L133, 143, 223 | Kevin | A future public-address or self-hosting story | DW 296 | high |
| 3 | **Closed 2026-12-24.** After an accept that timed out but succeeded, Try again says "no longer works" with no hint to sign in | Closed by story 12.1, story 2 (E01-REQ-11): after an accept with no answer, or one that may have been saved, a used link says that the account may already exist and offers sign-in. A page opened again from the used link still says "no longer works". | Spec 3 row 2 | S4 st 3 L142, 188, 223 | Kevin | None | Not tracked | high |
| 4 | **Closed 2026-12-25.** A secret over 256 characters gets 400 `invalid_input` instead of "no longer works" | The server still answers so, and the size bound stays. The page says that the link no longer works without asking the server, and treats that refusal as such a link too, on opening it and, from SCRUM-291, on accepting. Tested by `browser-tests/invitation.spec.mjs` and `tests/invitation-client.test.mjs`. | Spec 2 B9 | S4 st 2 L115; `SPEC.md` L124 | Kevin | None | Not tracked | high |
| 5 | **Closed 2026-12-25.** Nothing caps the number of pending invitations | Fixed by SCRUM-291: at most 2,000 wait at once (`WAITING_INVITATIONS_LIMIT` in `site-studio/server/installation/invitationStore.ts`), decided in the step that creates one; one more is refused `invitations_full`, which says to cancel some or wait. Expired, cancelled, accepted and replaced ones do not count, and inviting the same email again is allowed at the cap. 2,000 is what Users lists at most, so every waiting invitation can be seen and cancelled there. Tested by `server-tests/invitation-store.test.ts`. | Spec 1 B15 | S4 st 1 L122 | Triager | None | Not tracked | medium |
| 6 | A client that aborts after the password is hashed can still have its account created | | Spec 2 E2 | S4 st 2 L123 | Triager | None | Not tracked | medium |
| 7 | **Closed 2026-12-25.** The invitation read and accept have no guessing limit | Fixed by SCRUM-291: one network address may ask about invitations 300 times a minute (`INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE`), counted apart from reset links and before any password is hashed; more is refused with the wait. 300 lets 100 people of one office join in the same minute, each trying twice. An unknown address is not counted, as for reset links. Tested by `server-tests/invitation-store.test.ts` and `server-tests/invitation-routes.test.ts`. Before: A 32-byte secret was judged enough. | Assumption | S4 `SPEC.md` L123 | Kevin | None | Not tracked | low |
| 8 | Reloading the invitation page loses the link | | D-8 | S4 `SPEC.md` L153 | Kevin | None | Not tracked | medium |
| 9 | Story 1.4 was never checked on a deployed installation | | D-12 | S4 `SPEC.md` L162 | Kevin | None | Not tracked | medium |
| 10 | After sign-in, the session re-read has no busy state or generation guard | This may be covered by story 1.6's change at DW 506. Not verified. | Spec 3 rows 6, 21 | S4 st 3 L192, 207 | Triager | None | Not tracked | low |
| 11 | **Partly closed 2026-12-25.** The invite panel's focus trap is untested, and the page behind it is not inert | The focus trap is tested since story 1.21: `browser-tests/users-invite.spec.mjs` "Story 1.21 spec 4: invite panel, Tab from the last item …". Still open: the page behind the panel is not inert. | Spec 3 row 8 | S4 st 3 L194 | Triager | None | Not tracked | medium |
| 12 | The sign-in work counters were not fixed; `lastWork()` mixes sign-in and accept work | Kevin declined the fix in pull request 12. | Spec 1 E1/B1 | S4 st 1 L107; st 3 L223 | Kevin | None | Not tracked | medium |

## Story 1.5: Two-step verification

D-1 to D-22 are all Claude/K (`S5\decisions.md` L3).

### Deployment key and deploy command

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 13 | Self-hosted, `docker inspect` can read the deployment key | It is an environment variable until story 2.23. | D-16 | S5 `decisions.md` L35; `site-studio\README.md` L70 | Claude/K | Story 2.23 | DW 310 | high |
| 14 | Two deploys at the same time can each generate a key, and the second silently replaces the first | | D-17 | S5 `decisions.md` L37; st 6 L175, 197, 231 | Claude/K | Epic 9 (stories 9.3 and 9.12) | DW 301 | high |
| 15 | `--url` is refused for wildcard, path-limited, proxy, Unicode and trailing-dot hosts | It also trusts that no other Worker covers `/api/v1/`, and any `.workers.dev` host qualifies. | D-17, R3, R22, A3 | S5 `decisions.md` L37; `review-round-1.md` L123, 142; `review-round-4.md` L131; README L90 | Claude/K | Story 9.12 | DW 455 | high |
| 16 | Installations from before story 1.5 have no key, and an update cannot put one (AD-21) | | Finding 40 | S5 `SPEC.md` L178 | Claude/K | Stories 9.3 and 9.12 | DW 319 | high |
| 17 | Nobody has shown that a failed `wrangler secret put` exits non-zero | | Spec 9 check 10 | S5 st 9 L225, 236, 295–299 | Claude/K | None | DW 358 (closed with this point left at L372) | high |
| 18 | Nothing bounds how long stale Worker copies keep answering, and the 60-second settle was never stressed | | Spec 9; spec 6 row 41 | S5 st 9 L238, 310; st 6 L227 | Claude/K | None | Not tracked | high |
| 19 | Requests slower than about 5.5 seconds end with the key "not confirmed", and the deadline can overrun by 10 seconds | | Spec 6 rows 22, 42 | S5 st 6 L199, 228, 247 | Triager | None | Not tracked | medium |
| 20 | Deploy-command messages are imprecise | New wording is forbidden by D-21. | Round 4 A2, A10; round 2 T15 | S5 `review-round-4.md` L112, 120, 130, 132; `review-round-2.md` L90 | Claude/K | None | Not tracked | high |
| 21 | Operator guidance for the key is incomplete | The Docker key supply and the published instructions are still to write. | Spec 6 row 16; spec 5 row 18 | S5 st 6 L184; st 5 L120 | Claude/K | Stories 9.1, 2.21 and 2.23 | DW 338, 342 | high |
| 22 | Off Windows, the acceptance script stops its tail badly | | Spec 9 fix; round 2 T7 | S5 st 9 L351–358; `review-round-2.md` L81 | Claude/K | The first person to run it off Windows | DW 439 | high |
| 23 | AD-12 reads as if two-step recovery codes needed 20 characters | This is a gap in the architecture wording. | D-9 | S5 `decisions.md` L21 | Claude/K | The next edit of the architecture | DW 314 | high |
| 24 | The public key-state route tells anyone whether two-step was ever turned on and whether the key matches | | D-18 | S5 `decisions.md` L39 | Claude/K | None | Not tracked | medium |
| 25 | Parts of the self-hosted smoke suite never ran | These are the replay retry loop and the start-up filter. | Round 2 T10; spec 5 | S5 `review-round-2.md` L65, 85; `review-round-3.md` L69; st 5 L127 | Accepted | None | Not tracked | medium |

### Sign-in and second step

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 26 | After another tab's password step, this tab's code is refused and the person starts that sign-in again | A browser holds one pending sign-in. (Since 2026-12-26, SCRUM-293, the refusal says that the sign-in expired, counts no wrong code, and leaves the other tab's sign-in as it is; before, the code went to that sign-in and was refused as wrong.) | Finding 33 | S5 st 8 L36; st 3 L39; `review-spec.md` L461 | Claude/K | None | Not tracked | high |
| 27 | **Closed 2026-12-26.** "Back to sign in", or a failed read, signs out a sign-in made meanwhile in another tab | Fixed by SCRUM-293. The page names each password submit with a random run, held in memory only, and leaving the second step sends it to `POST /api/v1/session/leave-sign-in`, which ends that run's pending sign-in and session and touches no other (`SignInStore` in `site-studio/server/installation/signInStore.ts`; the table `signin_runs` holds hashes only, for an hour). A leave that is not confirmed is tried again at each later submit or leave. Tested by `server-tests/leave-sign-in.test.ts` and `browser-tests/second-step.spec.mjs` ("Leaving keeps another tab's sign-in", "A leave the server does not confirm is kept"). | Round 2 T18; round 4 T7 | S5 `review-round-2.md` L28, 93; `review-round-4.md` L39, 98 | Claude/K | None | Inside DW 483 | high |
| 28 | A correct code is spent when the reply body is lost and the session read fails | | Round 4 | S5 st 8 L221 | Claude/K | None | Not tracked | high |
| 29 | An unconfirmed sign-out leaves the session in the browser behind the sign-in form | Story 1.6 narrowed it (see story 1.6 row 26). | Rounds 2 and 4 | S5 st 8 L205, 221 | Claude/K | None | DW 482, 499 | high |
| 30 | The code form can show "Checking…" for up to about 65 seconds | | Round 4 leftover 1 | S5 `review-round-4.md` L128 | Claude/K | None | Not tracked | high |
| 31 | A visibility read that found another tab's newer sign-in is dropped if it started before the sign-out was confirmed | | Round 5 T6 | S5 `review-round-5.md` L73, 99 | Claude/K | None | Not tracked | high |
| 32 | A reload during the second step goes back to the sign-in page | | D-3 | S5 `decisions.md` L9; `review-round-3.md` L27 | Claude/K | None | Not tracked | medium |
| 33 | **Closed 2026-12-26.** Refusals at the router do not clear the pending cookie | Fixed by SCRUM-297: a sign-in or second step the router refuses as invalid clears the pending cookie when it names nothing usable (no live row, or one the second step would refuse as expired). A usable one is kept on purpose, so that a malformed request does not end a sign-in under way. Tested by `server-tests/leave-sign-in.test.ts` "keeps a usable cookie" and "clears a cookie naming an expired row". | Spec 4 | S5 st 4 L126 | Unstated | None | Not tracked | medium |
| 34 | **Closed 2026-12-26.** Turning two-step off leaves pending rows, which expire in 5 minutes | Fixed by SCRUM-297: turning off one's own two-step verification deletes the account's pending second steps in the same step, as an administrator's reset does (`deletePendingSignIns`). Tested by `server-tests/leave-sign-in.test.ts` "turning two-step verification off deletes". | Spec 3 row 9 | S5 st 3 L136 | Triager | None | Not tracked | medium |
| 35 | A correct password resets no counts, which leaves about 4 code guesses, about 0.1% a day | This is an accepted residual guessing risk. | D-4 | S5 `decisions.md` L11 | Claude/K | None | Not tracked | medium |
| 36 | Turning two-step on or off, or making fresh codes, ends no other session | Whether story 1.6 changed this was not checked. | D-10 | S5 `decisions.md` L23 | Claude/K | Story 1.6 | Not tracked | low |

### My account, pages and test harness

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 37 | **Closed 2026-12-26.** A tab whose recovery codes were replaced in another tab keeps showing the dead codes | Fixed by SCRUM-294: making fresh codes or turning two-step verification off tells the other tabs, with a message that carries its kind and nothing else (`recovery-codes-ended` in `site-studio/src/sessionChannel.js`). A view showing that account's codes then says that they no longer work, or that they may no longer work when the change's outcome is not known. Tested by `browser-tests/two-step.spec.mjs` "Fresh codes made in another tab" and the four tests after it. See row 50 for what is left. | Finding 33 | S5 st 7 L38; `SPEC.md` L147 | Claude/K | None | Not tracked | high |
| 38 | Codes can go unseen when a confirm reply is lost after the server committed | | Spec 7 row 2; R9 | S5 st 7 L161; `review-round-1.md` L129 | Triager | None | Not tracked | high |
| 39 | If the set-up chunk fails to load, the app opens silently | | Spec 7 row 7 | S5 st 7 L166 | Triager | None | Not tracked | high |
| 40 | **Closed 2026-12-26.** An unknown refusal or a malformed 2xx shows the network message | Fixed by SCRUM-297: an unknown refusal or a malformed start says "Something went wrong on the server. Try again.", and a malformed success, or a server fault of no known code, of a change says that it may have been made (`site-studio/src/account/twoStepClient.js`). Tested by `server-tests/two-step-page-text.test.ts`. The other forms of My account are story 1.6 row 65. | Spec 7 row 15 | S5 st 7 L174 | Triager | None | Not tracked | medium |
| 41 | Empty status and alert regions use `display:none` and may not be announced | This waits on Kevin's decision on a criterion. | Spec 7 row 5 | S5 st 7 L164 | Claude/K | Story 3.4 (VoiceOver part 10.6) | DW 404 | medium |
| 42 | The numeric keypad and code autofill were never checked on a real phone | | D-20 | S5 `decisions.md` L43; st 9 L237, 300 | Claude/K | Story 10.6 | DW 305 | high |
| 43 | The two-step screens were never driven on Cloudflare | | Spec 9 | S5 st 9 L239 | Frozen block | None | Not tracked | medium |
| 44 | The code lead falls back to "Site Survey Design" when no name is read | | Spec 8 | S5 st 8 L153 | Claude/K | None | Not tracked | low |
| 45 | Browser runs fail under machine load (`ERR_NO_BUFFER_SPACE`, `ERR_TOO_MANY_RETRIES`) | | | S4 st 3 L219; S5 st 9 L301 | Claude/K | Story 10.1 | DW 375 | high |
| 46 | Each browser connection logs a "TLS handshake failed" line | | | S5 st 8 L158 | Claude/K | Story 10.1 (proposed) | DW 430 | high |
| 47 | The CI browser job's limit was raised to 30 minutes, which can hide a slower suite | | Round 5 | S5 `review-round-5.md` L29, 80 | Claude/K | None | Not tracked | medium |
| 48 | Known test gaps | Focus effects are not told apart. The `afterLast` Tab trap is untested (the `sessionEnded` reload and the unmount path are tested since story 1.6, spec 5, and SCRUM-293). The invite panel's keydown has no test of its own. The address tests are unsafe under `--repeat-each`. | | S5 st 8 L155; `review-round-5.md` L97; `review-round-2.md` L85; `IA\spec-1-5-follow-up-focus-and-test-addresses.md` L81, 85 | Claude/K | None | Not tracked | medium |
| 49 | A session made by a second step whose answer was lost can stay, unused, until its idle limit | When the tab is then closed or reloaded, when the code form is left for more than an hour before "Back to sign in", or when the server confirms neither the leave nor its one more try at each later submit before the sign-in page goes. No browser holds its cookie; My account lists it, and "Sign out everywhere else" ends it. | SCRUM-293 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |
| 50 | Two tabs of one account that make fresh codes within one round trip can be told wrongly, or not at all, whose codes ended | A message is not ordered against the other tab's reply. It needs two authenticator codes and overlapping replies. | SCRUM-294 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |
| 51 | A second step whose cookie arrives just as the page stops waiting can sign the person out again | The page counts the step as unanswered. If the visibility check then opens the app with that session, leaving the sign-in page ends it, and the person signs in once more. | SCRUM-293 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |

**Minor items rejected as low.** All are untracked and have no owner.
- The derived-key cache thrashes when keys alternate (`S5\st\1` L122).
- A lone surrogate in a name makes the URI builder throw (`S5\st\1` L132).
- A throwing `sessionInfo` turns a refusal into a 500 (`S5\st\4` L135).
- A fixed wrong code may collide with a valid one (`S5\st\4` L137).
- Arrow keys add escape characters to the hidden prompt (`S5\st\9` L272). Closed 2026-12-28 by SCRUM-292: escape sequences are left out (`createCharacters` in `site-studio/deploy/acceptance/typed-characters.mjs`, used by both acceptance prompts; the deploy command has no hidden prompt).
- Ctrl-D is ignored in the hidden prompt, and `main()` does not run under a symlink or `subst` drive (`S5\review-round-1.md` L135, L146). Ctrl-D closed 2026-12-28 by SCRUM-292: it ends the prompt, and what was typed is dropped. Still open: a symlink or a `subst` drive.

## Story 1.6: My account and sessions

### Sessions, use and the idle limit

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | Reading an open view for 24 hours without acting signs you out | Only deliberate actions count as use, and a GET never writes. | D-1 / CA-19 | S6 `SPEC.md` L122; `decisions.md` L11, 25 | Claude/K | None | Not tracked | high |
| 2 | Two departures from CA-19's wording on page-open pings | | D-1 | S6 `decisions.md` L11, 23 | Claude/K ("Kevin should see first") | None | Not tracked | medium |
| 3 | Any click counts as the first deliberate action; a keyboard-only undo or Escape does not | | 7a1 | S6 st 7a1 L133, 152, 194 | Claude/K | None | Not tracked | medium |
| 4 | No page-open ping after "Sign-in cannot be checked", then Try again | | 7b row 11 | S6 st 7b L186, 222 | Claude/K | None | Not tracked | medium |
| 5 | **Partly closed 2026-12-25.** The idle period cannot be set, it is not paused during an update, and an upload does not count as use | The idle period can be set since story 1.15 (Settings, Sign-in; `SettingsStore.idleMinutes`; `server-tests/settings-sign-in.test.ts`). Still open: the pause during an update (story 9.3) and uploads (story 2.9). | Non-goals | S6 `SPEC.md` L151; `deferred-intake.md` L12 | Spec | Stories 1.15, 9.3 and 2.9 | DW 196–197 | medium |
| 6 | The first deploy of the idle limit ended every session unused for 24 hours | | 2a row 11 | S6 st 2a L165 | Claude/K | None | Not tracked | low |

### The session list

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 7 | **Closed 2026-12-25.** Self-hosted, a client can choose the address its session shows | Overtaken by story 1.19, as story 1.2 row 5. Before: See story 1.2 row 5. | D-4 | S6 `decisions.md` L12, 43 | Claude/K | Stories 2.21 and 2.22 | DW 69 | high |
| 8 | **Post-proof-of-concept limit 2026-12-10.** The list shows where a session last acted, not where it was last seen, so a copied cookie used only to read is invisible | Story 1.14 does not log reads (its D-13, Kevin's, 2026-12-09: a GET writes nothing by design, and logging reads would grow the log with ordinary use); the limit stands as story 1.14's limit 7, after the proof of concept. Updated by story 1.14's whole-story review #6 (Claude, accepted on Kevin's instruction). | D-4, finding 28 | S6 `decisions.md` L14, 46; `SPEC.md` L124 | Claude/K | None (story 1.14's limit 7) | DW 520 | high |
| 9 | Most iPads show as "Safari on macOS" | | 2a row 6 | S6 st 2a L160 | Claude/K | None | Not tracked | high |
| 10 | **Closed 2026-12-25.** IPv4-mapped addresses are shown in hex | Fixed by story 1.19, build 7: `canonicalAddress` in `site-studio/server/api/clientAddress.ts` writes an IPv4-mapped address as plain IPv4. Tested by `server-tests/client-address.test.ts` "is stored and shown as plain IPv4, however it is written". | 2a row 7 | S6 st 2a L161 | Claude/K | None | Not tracked | medium |
| 11 | "Last used now" depends on the browser's clock | | Spec 6 row 12 | S6 st 6 L138, 189 | Claude/K | None | Not tracked | medium |
| 12 | **Closed 2026-12-25.** The page can say "Signed out of 0 other sessions." | Fixed by SCRUM-296: it says "No other session was signed in." Tested by `server-tests/account-page-text.test.ts`. | Spec 6 row 9 | S6 st 6 L139, 186 | Claude/K | None | Not tracked | medium |
| 13 | Only "US" places were seen on Cloudflare, and the screens were not run there | | Spec 9 | S6 st 9 L121–124 | Unstated | None | Not tracked | medium |
| 14 | There is no per-session Sign out | | D-7 | S6 `decisions.md` L68, 71 | Claude/K | None | DW 491 | medium |

### Sign-out, rotation and the 60-second tombstone

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 15 | A lost reply to a password change or "Sign out everywhere else" signs this device out too | | 2b row 10 | S6 st 2b L169; st 3 L109; st 4b L127 | Claude/K | None | DW 552 (closed as an accepted cost) | high |
| 16 | For 60 seconds a browser can hold a dead cookie that the session read does not clear | | C1 | S6 `SPEC.md` L128 | Claude/K | None | Not tracked | high |
| 17 | A sign-out reaches a successor only within 60 seconds and at most 4 replacements deep | | Round 1 finding 1 | S6 `decisions.md` L135; st `review-round-1.md` L76, 121 | Kevin (decision a) | None | Not tracked | high |
| 18 | A holder of the old cookie can sign out the new session within 60 seconds, even after a password change | | Round 1 F3; round 2 E7 | S6 `decisions.md` L140, 153, 172 | Kevin (2026-11-29) | None | Not tracked | high |
| 19 | An invitation accepted with a signed-out cookie still starts a session | | Round 2 finding 7 (c) | S6 `decisions.md` L148, 173 | Kevin (2026-11-29) | "A later story" | DW 669 | high |
| 20 | A sign-in that loses this race is told "do not match", which is untrue here | | Finding 7 | S6 `decisions.md` L149 | Claude/K | None | DW 669 | high |
| 21 | That late sign-in's attempt stays counted | | Finding 7 | S6 `decisions.md` L150 | Claude/K | None | DW 669 | high |
| 22 | A sign-in whose ticket is written after the sign-out decides is not cancelled | | Round 2 E3 | S6 `decisions.md` L151, 173 | Kevin (2026-11-29) | "A later story" | DW 669 | high |
| 23 | Walking back through tombstones reaches only 60 seconds, while a ticket lives 5 minutes | | Finding 7 | S6 `decisions.md` L152 | Claude/K | None | DW 669 | high |
| 24 | **Closed 2026-12-26.** "Back to sign in" after a decided second step can leave a session no cookie holds, until the idle limit | Fixed by SCRUM-293: "Back to sign in" names its own sign-in to the server and needs no cookie, so the session is ended also when the browser never stored it; see story 1.5 row 27. A second step whose answer never came is left in the same way. Tested by `browser-tests/second-step.spec.mjs` "A second step the server took but never answered". See story 1.5 row 49 for what is left. | Round 3 R1 | S6 `decisions.md` L159 | Claude/K | None | Not tracked | high |
| 25 | A sign-in bound to a rotated cookie leaves an orphaned live session | | Round 2 E6 | S6 st 2b L174; st `review-round-2.md` L121 | Claude/K | None | DW 675 | high |
| 26 | An unconfirmed sign-out can leave the session live behind the sign-in form | | D-12 | S6 `decisions.md` L103–105 | Kevin (1.5 residual risk) | None | DW 482 | high |
| 27 | A visible tab can briefly show one account while its requests run as another | BroadcastChannel only narrows the window. | D-11 | S6 `decisions.md` L98–101 | Claude/K | None | DW 486, 498 | medium–high |
| 28 | **Closed 2026-12-26.** Accepting an invitation is not announced to other tabs | Fixed by SCRUM-297: a completed accept posts `session-changed`, as a sign-in does (`site-studio/src/admin/InvitationPage.jsx`), also when its success could not be read. Tested by `browser-tests/invitation.spec.mjs` "a completed accept tells the other tabs once". | 7b | S6 st 7b L222 | Claude/K | None | Not tracked | medium |

### Password change, markers and security

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 29 | A second password change in flight is refused and leaves one address count raised | | D-5 | S6 `decisions.md` L54 | Claude/K | None | Not tracked | high |
| 30 | **Closed 2026-12-25.** `hash_identity` on the password ticket is stored but never compared | Fixed by story 1.11, spec 2: `changePassword` in `site-studio/server/installation/accountStore.ts` refuses a ticket whose `hash_identity` is not the stored hash's. Tested by `server-tests/account-store.test.ts` "Ticket identity". Before: It becomes reachable with reset links. | Spec 3 row 4 | S6 st 3 L151 | Claude/K | Story 1.11 | DW 561 | high |
| 31 | A marker issued in the same millisecond as a password change still counts | | Spec 3 row 8 | S6 st 3 L155 | Claude/K | None | Not tracked | medium |
| 32 | `marker_floors` is never pruned | | Spec 3 row 9 | S6 st 3 L156 | Claude/K | None | Not tracked | low |
| 33 | The email is read apart from the password check, so it could race an email change | | Spec 3 row 6 | S6 st 3 L153 | Claude/K | Story 1.10 (noted) | Not tracked | medium |
| 34 | An open, possibly stolen, session can rename the account, sign out other devices and read their addresses without the password | | Spec | S6 `SPEC.md` L163; `review-spec.md` L585–591 | Claude/K | None | Not tracked | medium |
| 35 | **Closed 2026-12-25.** Story 1.5's two-step routes did not get the `accountId` page binding | Fixed by SCRUM-298: starting, confirming, turning off and making fresh recovery codes send the account the page shows, and the access gate refuses `account_changed` before a password or a code is looked at or counted, writing nothing (`bindsAccount` in `site-studio/shared/routes.ts`). My account, the sign-in's offer and the set-up-only dialog then read the session, as after any other such refusal; the invitation page, which reads none, opens the app as the account now signed in. Tested by `server-tests/two-step-routes.test.ts`, and on the pages by `browser-tests/session-in-place.spec.mjs`, `browser-tests/two-step-required.spec.mjs` and `browser-tests/two-step.spec.mjs`. | D-8 | S6 `decisions.md` L79 | Claude/K | Possibly the story 1.8 gate | DW 655 (unclear) | medium |
| — | **Closed 2026-12-25.** The password-change ticket is stored raw | Fixed by SCRUM-279: only the SHA-256 of a one-time ticket is stored, in all five ticket tables, through `site-studio\server\auth\ticket.ts`; tested by `server-tests\ticket-hashes.test.ts`. | Codacy fix | DW 695–698 | Unstated | None | DW 695 | high |

### Unsaved name (pending input)

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 36 | An unsaved name stays in localStorage up to 7 days on a shared machine | | D-14 | S6 `decisions.md` L13, 114 | Claude/K | None | Not tracked | high |
| 37 | A name held only in memory is lost on sign-out with no warning | | Spec 8 row 1 | S6 st 8 L202, 225 | Claude/K | None | Not tracked | high |
| 38 | After a refused sign-out, another tab writes its overwritten entry back | | Spec 8 row 18 | S6 st 8 L203 | Claude/K | None | Not tracked | high |
| 39 | Compare-and-delete is not atomic across tabs | | Round 1 #26 | S6 st `review-round-1.md` L61 | Kevin approved | None | DW 635 | high |
| 40 | A failed removal on sign-out is silent | | Round 1 #27 | S6 st `review-round-1.md` L62 | Kevin approved | None | DW 641 | high |
| 41 | Tab A's typed name is sent under B's cookie and then refused | | Round 1 #6 | S6 st `review-round-1.md` L41; st 8 L230 | Kevin approved | None | DW 649 | medium–high |
| 42 | The notice and the red confirm button were never checked by eye | | Spec 8 notes 10–11 | S6 st 8 L211–212, 226 | Claude/K | None | Not tracked | high |
| 43 | **Closed 2026-12-25.** On short screens the map card can hide the lower items of the account menu | Fixed in story 1.6's own spec 8: `.app-header:has(.account-panel)` in `site-studio/src/account-menu.css` raises the header above the map card while the menu is open. Tested by `browser-tests/pending-input.spec.mjs` "Header stacking". | Spec 8 note 9 | S6 st 8 L210 | Claude/K | None | Not tracked | medium |
| 44 | A hand-edited entry of any length is accepted; `localStorage.clear()` in another tab is not seen | | Spec 8 rows 10, 16 | S6 st 8 L188, 193 | Claude/K | None | Not tracked | low |

### Session reads, clock, platform and tests

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 45 | A refused request can end on "Sign in to do this." while the session is live, if three retirements land | | V3, V6, V8 | S6 `decisions.md` L166; st `ci-unsteady-tests-2026-11-29.md` L63, 77, 81–82 | Claude/K | None | Not tracked | high |
| 46 | A failed re-read after `signed-out` stays on the sign-in page, and a stale `signed-out` still counts | | Round 4 F3, F4 | S6 `decisions.md` L180; st `review-round-4.md` L60–61 | Claude/K | None | Not tracked | high |
| 47 | A generation bump retires a correct read | | Spec 5 row 5 | S6 st 5 L137, 161 | Claude/K | None | Not tracked | medium |
| 48 | A message retires a read in flight, costing a try, and receiving tabs read twice | | 7b rows 4, 10 | S6 st 7b L179, 185 | Claude/K | None | Not tracked | medium |
| 49 | If the `accountChanged` read fails, the menu keeps the old name | | Spec 6 row 18 | S6 st 6 L195 | Claude/K | None | Not tracked | medium |
| 50 | A kept two-step view shows no line if its resume read is refused | | 7a2 row 7 | S6 st 7a2 L165 | Claude/K | None | Not tracked | medium |
| 51 | The dialog flickers for one frame when reopened, and a pop-up could go above it | | 7a1 round 2 | S6 st 7a1 L212, 214 | Claude/K | None | Not tracked | medium |
| 52 | Android back and VoiceOver escape are unverified with the dialog | | 7a1 round 2 row 3 | S6 st 7a1 L213, 227 | Claude/K | Story 10.6 | DW 618 | high |
| 53 | Reads are not deferred on the full sign-in page | | 7b | S6 `SPEC.md` L100; st 7b L104–110 | Claude/K ("Kevin can overrule") | None | DW 602 (closed, not built) | low |
| 54 | `Date.now()` may not advance during crypto in workerd | It was not measured in spec 9. (Update 2026-12-19, story 1.18: measured by its real run. Inside a Durable Object the clock after a hash was 0 ms later on Cloudflare and about 207 ms later self-hosted; `S118\evidence.md`. The ruling on story 1.6's D-15 guard stays open.) | Spec 1 row 8 | S6 st 1 L138 | Claude/K | Story 1.18 (next deployed run) | DW 543 | high |
| 55 | Not shown: a really failed secret put exits non-zero | Same as story 1.5 row 17. | Spec 9 | S6 st 9 L108, 122 | Orchestrator | None | DW 358/372 | medium–high |
| 56 | The CI fix for the inspector-port race was verified only locally | | ci-unsteady | S6 st `ci-unsteady-tests-2026-11-29.md` L138 | Unstated | None | Not tracked | medium |
| 57 | Many review fixes' tests never ran against the code with the fix removed, and some fixes have no test | | Various | S6 st 7b L202; st 8 L211, 226; st 6 L165, 218; st 5 L125, 161 | Claude/K | None | Not tracked | high |
| 58 | Four branches of My account have no browser test | | Round 1 R7, R8 | S6 st `review-round-1.md` L93–94 | Claude/K | Story 1.6's next round, else 10.1 | DW 661 | high |
| 59 | The real-clock sweep did not cover route tests or the browser suite | | 1.6.3 | `IA\spec-1-6-3-tests-no-longer-depend-on-the-date.md` L26 | Claude/K | Story 10.1 | DW 586 | high |
| 60 | Browser harness flakes, including an unstyled page when a stylesheet fails | | ci-unsteady | S6 `deferred-intake.md` L20; st 8 L224 | Claude/K | Story 10.1 / none | DW 375, 681 | high |
| 61 | The busy-hash test depends on microtask order, a `sed` bulk edit was used, and review layers ran at lower effort | | 4b | S6 st 4b L199 | Kevin | None | Not tracked | medium |
| 62 | Held reads in tests have a 5-second real deadline | | Round 5 | S6 st `review-round-5.md` L67 | Unstated | None | Not tracked | low–medium |
| 63 | The cause of the stalled reload is unproven | | ci-unsteady | S6 st `ci-unsteady-tests-2026-11-29.md` L154, 163 | Unstated | None | Not tracked | low |
| 64 | Minor accepted items | A tombstone ends a few milliseconds early. An unconfirmed two-step set-up survives a sign-out. The account read is two calls, not one. | 2b rows 4, 16; 4a row 4 | S6 st 2b L163, 175; st 4a L153 | Claude/K | None | Not tracked | low |
| 65 | The name, password and "Sign out everywhere else" forms call a reply they do not understand a network failure | `site-studio/src/account/accountClient.js`; the two-step forms no longer do (story 1.5 row 40). | SCRUM-297 | `_bmad-output/spec-epic-12-limits-5-*.md` | Claude, accepted on the product owner's instruction, 2026-12-26 | None | Not tracked | high |

## Story 1.7: Projects list and creating a project

D-n are Claude/K (`S7\decisions.md` L3).

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | **Closed 2026-12-23.** Every project address shows the same browser-held drawings, under the draft's own name | Closed by story 2.1, story 2: a project's address shows the project read from its own store, with the testing notice, and never the browser's draft. CA-49 accepted this. The testing notice is on the list but not on the project page. | D-8, A15 | S7 `decisions.md` L81, 83–84; `SPEC.md` L97 | Claude/K | Story 2.1 | Not tracked | high |
| 2 | **Closed 2026-12-23.** An edit made less than 350 ms before leaving the page is lost | Overtaken by story 2.1, story 2: a project's address no longer saves to the browser, and its notice says what is lost when the page closes. It still holds where there is no server (the Sites package). | D-4, D-6; PR 18 #12 | S7 `decisions.md` L61, 71; `SPEC.md` L98; st `review-round-1.md` L52, 91 | Claude/K | Story 2.1 (implied) | Not tracked | high |
| 3 | The first sign-in after story 1.7 wiped any draft with no owner | | D-4 | S7 `decisions.md` L53; `SPEC.md` L99 | Claude/K | None | Not tracked | low (already past) |
| 4 | A review-owner key written by a stale tab survives | Development review server only. | D-4 amended | S7 `decisions.md` L48; `SPEC.md` L100–101 | Claude/K | None | Not tracked | high |
| 5 | A stale tab's last edits are refused, not kept | | D-4 | S7 `decisions.md` L57 | Claude/K | None | Not tracked | medium |
| 6 | The projects list is unpaged | Story 1.12 handed the paging to story 2.1 (its D-3, 2026-12-06), which reshapes that list's reply; story 1.12 capped only its own Administration table. | D-13; spec 1 B4; 1.12 D-3 | S7 `decisions.md` L105; `SPEC.md` L102; st 1 L130; `_bmad-output\specs\spec-story-1-12-administration-projects-and-members\decisions.md` (D-3) | Claude/K | Story 2.1 | DW, section "Deferred from: story 1.12 spec, frozen (2026-12-06)" | high |
| 7 | **Closed 2026-12-25.** Project creation has no rate limit beyond the administrator role | Fixed by SCRUM-301: one account, an administrator's too, creates at most 200 projects in a sliding hour, counted from the stored projects in the step that creates (`checkCreateLimit` in `site-studio/server/installation/projectStore.ts`). The Create form says how long to wait. Deleting projects for good must keep their creation counted (`deferred-work.md`). | D-13 | S7 `decisions.md` L106 | Claude/K | None | Not tracked | high |
| 8 | A create that failed says "may have been created", so a retry can make a duplicate | | D-9; B3; B14 | S7 `decisions.md` L87; st 1 L129; st 3 L208 | Claude/K | None | Not tracked | medium |
| 9 | A user with one project who signs in at `/projects` lands in the project | | D-5 | S7 `decisions.md` L63, 65 | Claude/K | None | Not tracked | medium |
| 10 | "Two installations" was proved only on two local servers | Spec 5 (deployed) is still a draft. | D-10 | S7 `decisions.md` L93; st 5 L6, 13 | Claude/K | None (spec 5 needs Kevin) | Not tracked | high |
| 11 | An account dialog opened while a project loads closes by itself | | PR 18 #13 | S7 st `review-round-1.md` L53, 92 | Claude/K | None | DW 771 | high |
| 12 | The prototype header fails the axe colour-contrast check in 3 places | | Spec 4 | S7 st 4 L133 | Unstated | None | DW 755 | high |
| 13 | An IndexedDB open that never ends would hold every save on "Saving…" | | Round 2; E2 | S7 st `review-round-2.md` L83, 89; st 4 L157 | Unstated | None | Not tracked | medium |
| 14 | A pending review-key removal can be lost in a race | | Round 3 | S7 st `review-round-3.md` L30, 85 | Unstated | None | Not tracked | high (rare) |
| 15 | A newer database version, or rolled-back code, fails with the generic claim error | | Spec 2 EC3, EC4 | S7 st 2 L99–100 | Unstated | Epic 9 (implied) | Not tracked | medium |
| 16 | A name refused for invisible characters is told "Enter a project name." | | B15/E5 | S7 st 3 L209, 215 | Unstated | None | Not tracked | medium |
| 17 | The Create form stays open after an `administrator_only` refusal | | B4 | S7 st 3 L198 | Unstated | None | Not tracked | low (see story 1.9 row 10) |
| 18 | A row shown from the create reply is dated by the browser's clock | | B5 | S7 st 3 L199 | Unstated | None | Not tracked | low |
| 19 | A kept list replaces the failure line with no warning | | Round 1 | S7 st `review-round-1.md` L105 | Unstated | None | Not tracked | low |
| 20 | A failed write after the workspace is gone is silent | | Round 3 | S7 st `review-round-3.md` L83 | Unstated | None | Not tracked | low |
| 21 | Sorting depends on the host's ICU data | | B5 | S7 st 1 L131 | Unstated | None | Not tracked | low |
| 22 | Private-use and unassigned characters are accepted in names | | E2 | S7 st 1 L142 | Unstated | None | Not tracked | low |
| 23 | Test gaps | Try again at `/index.html`, the 320 px width, a stale title, the claim's sequencing and the store-status hook have no test. | Various | S7 st 3 L206; st 4 L150, 154; st `review-round-2.md` L32 | Unstated | None | Not tracked | low |
| 24 | Duplicated test and client helpers were kept | | Various | S7 st 4 L135; st 1 L137; st `review-round-1.md` L54 | Unstated / Claude/K | None | Not tracked | low |
| 25 | The origin rule behind a self-hosted proxy that ends TLS | Inherited; see story 1.2 row 6. | Intake row 9 | S7 `deferred-intake.md` L30 | — | Stories 2.21 and 2.22 | DW 65 | medium |

## Story 1.8: Project membership and the access gate

D-n are Claude/K except D-8, which is Kevin's (`S8\decisions.md` L3).

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | A non-member's change answers "access changed", which shows that the project id exists | | D-3 | S8 `decisions.md` L88, 181 | Claude/K | None | Not tracked | high |
| 2 | Reviewer-link and update-secret routes refuse everyone | | D-3 | S8 `decisions.md` L66–67, 182 | Claude/K | Stories 4.10 and 4.11; Epic 9 | Not tracked | high |
| 3 | One SQL read per gated request, with nothing held between requests | | D-1 | S8 `decisions.md` L42, 180 | Claude/K | None | Not tracked | medium |
| 4 | A development installation made before spec 4 fails with an SQL error until it is re-created | | D-8; E13 | S8 `decisions.md` L141, 183; `review-spec.md` L48 | Kevin (D-8) | Epic 9 | DW 38 | medium |
| 5 | **Closed 2026-12-25.** "Test routes answer 404 when deployed" was proved only on the local production build | Shown on Cloudflare by story 1.18. Before: (Update 2026-12-19, story 1.18: answered by its real run. The six test routes and a made-up path each answered "not found" on the deployed installation; run record `site-studio\deploy\acceptance\runs\smtp-2026-12-19-4.md`.) | D-6, A8 | S8 `decisions.md` L29 | Claude/K | Story 1.18 or Epic 10 | DW 786 | high |
| 6 | "A restore leaves members unchanged" is proved by construction only | | D-12 | S8 `decisions.md` L170 | Claude/K | A story 2.x | DW 791 | high |
| 7 | **Closed 2026-12-25.** Creating a project is administrator-only | Built by story 1.15: an administrator can let standard users create projects (`mayCreateProject` in `site-studio/server/installation/gate.ts`; off by default). Tested by `server-tests/project-creation-setting.test.ts` and `browser-tests/projects-standard-create.spec.mjs`. | D-3 | S8 `decisions.md` L28 | Claude/K | Story 1.15 | DW 803 | high |
| 8 | The gate's decision and the room's write are one request apart | A change by a person removed, or made a Viewer, between the two calls of one request is still saved; the next request is refused. Since story 2.1, story 3, this is so for buildings and floors. Ruled accepted with that story's epic (AD-12, step 4; FR-68). | D-2 | S8 `decisions.md` L52 | Claude, accepted on the product owner's instruction, 2026-12-23 | None | Not tracked | high |
| 9 | **Closed 2026-12-25.** The text sweep for "no access check outside the gate" can be evaded | It missed values built by joining strings, renamed constants, regular expressions, nested templates and `shared\`. Fixed by SCRUM-285: `site-studio\tests\access-sweep.mjs` reads the parsed code with the TypeScript compiler and follows each of them, with a sample of each in `tests\access-checks.test.mjs`. It found no access check outside the gate. What it still cannot know is listed at the top of that test: a value the source does not fix (a parameter, a function's answer, stored data), a role used as a look-up key or met only as the item of a loop or callback, and in SQL anything but `!=`, `==` and `<>` beside a written role. The two-step sweep in the same file still reads text. | D-13; spec 6 | S8 `decisions.md` L175; st 6 L104, 124–125; st `review-round-1.md` L30, 65 | Claude/K | None | Not tracked | high |
| 10 | **Partly closed 2026-12-07.** A retried membership change after a reset answers "already a member" or "changed" | The page's part was built by story 1.12 (`deferred-intake.md` row I9): spec 3a shows those answers as stale with Read again (`da7a823`), and spec 3b checks a change with no answer by reading again (`b46a8d4`), so the screen shows what had landed when that read answered. A change with no answer may still land after that read, and the screen then shows it not landed until the next read: story 1.12's limit 9 (`_bmad-output\specs\spec-story-1-12-administration-projects-and-members\decisions.md`, "Limits recorded"; D-12), recorded there and not counted here (pull request 24, review round 1). Still open and accepted: the server's answer itself (post-proof-of-concept). | D-10, E14 | S8 `decisions.md` L153; `review-spec.md` L49 | Claude/K | None | DW, story 1.12 entry for rows I4, I8, I9 | high |
| 11 | A 405 on an update-secret path reveals that the path exists | | Spec 2 E1 | S8 st 2 L146, 154 | Unstated | Epic 9 | DW 837 | high |
| 12 | The source map and the bundle still hold test-route strings | | Spec 2; spec 7 | S8 st 2 L141, 144; st 7 L97 | Unstated | Named "spec 7" but left as is | DW 818 | high |
| 13 | A page opened before a release cannot read a strict reply that gained a field until it reloads | Widened 2026-12-26 by SCRUM-321 and SCRUM-293: a page opened before that release takes a sign-in reply, which now names its account, as a failed sign-in until it reloads; and a page newer than its server (after going back to an older release) is refused at sign-in until it reloads, as the older server does not know `run`. | Spec 7 E2 | S8 st 7 L128, 155 | Unstated | Epic 9 | Not tracked | high |
| 14 | **Partly closed 2026-12-23.** Gated handlers still receive the raw session cookies | Closed for tokens by story 1.19, build 5: a token request carries no cookies. Still open: a session's cookies reach every gated route's handler, GET routes that record no use among them. | Spec 6, 7 | S8 st 6 L105; st 7 L126 | Unstated | Story 1.19 | DW 861 | high |
| 15 | **Closed 2026-12-06.** The members read shows an administrator's stored role while the gate treats them as Editor, and the removal reply has no version | Taken by story 1.12 spec 3a (`da7a823`; `deferred-intake.md` row I4): the members page shows the stored role with the Administrator chip and a line saying what it means (D-9, Kevin's), and reads the members again after every change, so the removal needs no version (D-11). | Spec 3 | S8 st 3 L136–137 | Claude/K (D-10) | Story 1.12 | DW, story 1.12 entry for rows I4, I8, I9 | medium |
| 16 | The password change answers "account changed" before checking its ticket | Kevin may want to confirm. | Spec 5 | S8 st 5 L94–95 | Builder | None | Not tracked | medium |
| 17 | WebKit reads "Your role:Editor" | Not checked with a screen reader. | Spec 7 | S8 st 7 L127 | Unstated | None | Not tracked | medium |
| 18 | **Closed 2026-12-04.** `invite` has no page binding | Fixed by story 1.10 (D-6), checked in the code on 2026-12-04 (pull request 21, review round 1): the `invite` route declares `bindsAccount: true` and takes `accountId` (`site-studio\shared\routes.ts`, `site-studio\shared\invitation.ts`), and the gate refuses `account_changed` when it is not the session's account (`site-studio\server\installation\gate.ts`); the "Binding" test in `site-studio\server-tests\invitation-projects.test.ts` pins it. | D-9 | S8 `decisions.md` L149 | Claude/K | Story 1.10 | Not tracked | medium |
| 19 | **Closed 2026-12-23.** The token `via` shape is still to be decided | Closed by story 1.19, D-15, build 5: `via` is null or the token's id and name. | B5; PR 19 #3 | S8 st 4 L131; st `review-round-1.md` L43 | — | Story 1.19 | DW 844 | medium |
| 20 | Builds are about 5 to 8 seconds slower | | D-5 | S8 `decisions.md` L105 | Claude/K | None | Not tracked | low |
| 21 | Gaps in the declaration checks | | Spec 1 | S8 st 1 L92–93, 108, 129, 141–143 | Unstated | None | Not tracked | low |
| 22 | Small code leftovers, including an import cycle | | Spec 3, 4, 6 | S8 st 6 L106, 114; st 3 L153; st 4 L146 | Unstated | None | Partly DW 853 | low |
| 23 | **Closed 2026-12-06.** A role change on the list is not browser-tested | Taken by story 1.12 spec 3a (`da7a823`; `deferred-intake.md` row I8): `project-members.spec.mjs` "Role change: …" opens the member's projects list in another browser context and finds the new role. | Spec 7 B6 | S8 st 7 L147 | Unstated | Story 1.12 | DW, story 1.12 entry for rows I4, I8, I9 | low |
| 24 | `stories.yaml` L28 contradicts D-10 | | PR 19 | S8 st `review-round-1.md` L69 | — | Orchestrator | Not tracked | low |
| 25 | Codacy edge cases, not checked locally | | PR 19 round 2 | S8 st `review-round-2.md` L30–31, 59 | Kevin | Orchestrator | Not tracked | low |
| 26 | The origin rule behind a proxy that ends TLS | Inherited. | Intake row 9 | S8 `deferred-intake.md` L39 | — | Stories 2.21 and 2.22 | DW 65 | medium |

## Story 1.9: Installation roles, deactivation and the last administrator

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | After about a day, a deactivated person's old cookie answers "signed out", not "access changed" | | D-1 | S9 `decisions.md` L141; L40, 42 | Claude/K | None | Not tracked | high |
| 2 | A deactivation that lands mid-request answers "signed out" | | D-2; spec 2 B2 | S9 `decisions.md` L142, 51; st 2 L186 | Claude/K | None | Not tracked | high |
| 3 | A deactivation refusal on a read is 403, not 401, and the public read clears the kept cookie | | D-2; E5 | S9 `decisions.md` L50, 53; `review-spec.md` L38 | Claude/K | None | Not tracked | medium |
| 4 | An administrator's role change is refused right after the person renamed themselves | There is one version for the whole account. Story 1.10 D-12 extends this to email changes. | D-3 | S9 `decisions.md` L60, 143; S10 `decisions.md` L118 | Kevin | None | Not tracked | high |
| 5 | A deactivated person is told only that the email and password do not match | | D-6, D-9 | S9 `decisions.md` L98, 118, 145; `SPEC.md` L93 | Claude/K | None | Not tracked | high |
| 6 | **Partly closed 2026-12-25.** Invitees of a deactivated or demoted administrator must be invited again, and see the general "no longer works" | The wording was fixed by story 1.11 (D-8): the link says that it was cancelled (`invitation_cancelled`, `site-studio/server/installation/invitationStore.ts`; `browser-tests/account-state.spec.mjs` "Demoted with link shown"). Still so, by design: they must be invited again. | D-8 | S9 `decisions.md` L107–110, 146 | Product owner | Story 1.11 (wording) | Not tracked | high |
| 7 | A cookie rotated away twice within 60 seconds answers `not_signed_in` | | Spec 2 B1/E1/E3 | S9 `decisions.md` L153; st 2 L165, 183 | Claude/K | None | Not tracked | high |
| 8 | Another account's dead cookie can answer `access_changed` for up to 60 seconds | | Spec 2 E2 | S9 `decisions.md` L154; st 2 L166, 185 | Claude/K | None | Not tracked | high |
| 9 | **Closed 2026-12-06.** Replies to a membership add or role change carry no `active` | Taken by story 1.12 spec 3a (`da7a823`; `deferred-intake.md` row I1, D-11): the replies are unchanged, and the members page reads the members again after every change, so each member's `active` comes from the read. | D-7; B3 | S9 `decisions.md` L158; st 3 L123, 141 | Claude/K | Story 1.12 | DW 881 | high |
| 10 | A demoted person's Create project form closes with no reason shown | Story 1.10 D-17 (c) left this unruled. | Spec 4 B1; 1.10 D-17 | S9 `decisions.md` L163; st 4 L132, 157; S10 `decisions.md` L145 | Kevin (D-17) | None | Not tracked | high |
| 11 | **Closed 2026-12-28.** An invite or create whose reply arrives after its panel closed is ignored, and the link is never shown | Fixed by SCRUM-306: a notice in Administration tells of the invitation and offers **Show the link**, for the account that sent it and only while it is an administrator; one that may have been made is told too, without a link (`site-studio/src/admin/lateInvitations.js`, `LateInvitationNotices.jsx`). A created project needed nothing: Create project cannot be closed while it sends, a project has no one-time link, and the list is read again. Tested by `tests/late-invitations.test.mjs` and `browser-tests/users-invite.spec.mjs`. See row 21 for what is left. | D-10; spec 4 | S9 `decisions.md` L164; st 4 L133, 158–159; `IA\spec-pr-20-review-round-1.md` L43 | Claude/K | None | Not tracked | medium |
| 12 | Browser tests break if the second server's administrator has exactly one project | | Spec 4 | S9 `decisions.md` L166; st 4 L124 | Claude/K | None | Not tracked | medium |
| 13 | After `access_changed` with an unchecked read, most forms' fallback is untested | | V2; 1.10 A6 | S9 st 4 L167; S10 `deferred-intake.md` L22 | Claude/K | "A later story" | DW 888 | high |
| 14 | Hardening left undone (index on `inviter_id`: **closed 2026-12-25**) | There is no index on `inviter_id`, and none is needed (SCRUM-306): only a role change that demotes and a deactivation, both rare, look invitations up by sender; expired invitations are pruned and those waiting are capped at 2,000 (SCRUM-291), so the scan is short, while an index would cost a write for every invitation. Still open: The sweep prunes only on two paths. (Closed 2026-12-23: deactivating an already-inactive account sweeps nothing, and has nothing to take, as an inactive account gets no live token; tested by story 1.19, build 4.) | Whole-story review 4, 8 | S9 `decisions.md` L177, 181 | Claude/K | Epic 8 | DW 898 | high |
| 15 | Extra, harmless session or list reads | | B5; PR 20 | S9 st 4 L161; `decisions.md` L192 | Claude/K | None | Not tracked | medium |
| 16 | **Closed 2026-12-25.** Invitations left live by demotions made before the fix are not swept, and accept does not check that the sender is still an administrator | It can no longer happen on any installation, so no check was added (SCRUM-306). (1) An invitation has one source: `createInvitation`, whose route is for administrators only, refuses an access token, and has the sender checked by the access gate in the same step. (2) An administrator stops being an active one in two ways, a role change and a deactivation, and each cancels the invitations they sent in the same transaction (`cancelSentBy`); administrator recovery demotes nobody. Tested by `server-tests/account-demotion-invitations.test.ts` and `server-tests/account-deactivation.test.ts`. (3) An installation made before the demotion fix (5bbe19f, 2026-12-03) cannot run today's build with its old data: `accounts.last_signed_in_at` (3f0e46b, ten hours later), `invitations.link_id` (2026-12-04) and `accounts.two_step_required` (2026-12-05) are columns of tables made with `CREATE TABLE IF NOT EXISTS`, nothing adds them to a table that exists, and signing in, inviting and the access gate need them. Such an invitation also lived 7 days, so the last one ended by 2026-12-10. | Demotion fix 7, 8 | `IA\spec-1-9-demotion-cancels-invitations.md` L30–31, 45–46 | Claude/K; one point left for Kevin | None | Not tracked | medium |
| 17 | On WebKit, focus does not move to the menu button after a role drop | | Whole-story fix | `IA\spec-1-9-whole-story-review-1.md` L28 | Claude/K | None | Not tracked | medium |
| 18 | **Closed 2026-12-04.** The wording "the account's unused invitations" is ambiguous | Reworded by SCRUM-312 (`IA\spec-scrum-312-small-fixes.md`), as ruled on 2026-12-04 (ruling 5): the `accountRole` and `accountDeactivate` route summaries now say "the invitations the account sent that have not been accepted" (story 1.9 `wording.md`, pinned in `account-demotion-invitations.test.ts`). The on-screen confirmations already said "invitations they sent stop working" (story 1.10 `wording.md`) and are unchanged. | PR 20 triage 12 | `IA\spec-pr-20-review-round-1.md` L50 | Claude/K (2026-12-04) | None | Not tracked | high |
| 19 | The frozen spec 4 story file describes removed behaviour | | PR 20 triage 2 | `IA\spec-pr-20-review-round-1.md` L32, 40 | Claude/K | Orchestrator | Not tracked | medium |
| 20 | Process gaps, such as tests not written first | | Specs 2, 3 | S9 `decisions.md` L155, 157; st 2 L151, 168 | Claude/K | None | Not tracked | high (minor) |
| 21 | The notice of an invitation whose reply came after its panel closed, with its link, is lost at a full page load | It is held in the page's memory only, because the link is a secret. The items on the left of Administration, "Back to Users" and a reload are full loads; opening a person from the table, Back and Forward are not. Unused links still lists the invitation, which can be cancelled or sent again. The notice can also be missing when two invitations of one email are under way at once, one has no answer and the server makes them in another order than they were sent; and missing, or offering a dead link, when the invitation life is shortened between two such invitations. | SCRUM-306 | `_bmad-output/backlog/story-epic-12-limits-6-plan.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | Not tracked | high |

## Story 1.10: Administration, Users

The "Limits recorded" list is at `S10\decisions.md` L165–174. Rows 1, 2 and 4 to 13 below are from that list, its build notes, or the decisions it cites.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | Users shows at most 2,000 accounts and 2,000 invitations; an account cut from the table opens only by its detail address, and a cut invitation cannot be opened at all, as an Invited row has no detail address (D-20) | Paging was judged too much for proof-of-concept sizes. | D-4 | S10 `decisions.md` L167, 70–75; `SPEC.md` L114 | Claude/K (new value) | None | DW 898 (b), taken at L901 | high |
| 2 | Past 2,000 accounts, a name starting with an accented letter can be cut while a later ASCII name is kept | `NOCASE` folds only ASCII. "Kevin may overrule." | D-4; spec 1 note 1 | S10 `decisions.md` L181; st 1 L106, 139, 147–148 | Claude/K | None | Not tracked | high |
| 3 | An invitation can carry at most 200 projects | | D-6 | S10 `decisions.md` L83; `review-spec.md` L24, 26 | Claude/K (new value) | None | Not tracked | high |
| 4 | "Last sign-in" is "Never" until the first sign-in after this build | | D-3 | S10 `decisions.md` L168, 65 | Claude/K | None | Not tracked | high |
| 5 | Every existing installation must be re-created, or every sign-in fails | | D-3 cost | S10 `decisions.md` L67, 184, 204; st 1 L135, 149 | Claude/K | None | Not tracked | high |
| 6 | **Closed 2026-12-10.** An email change before story 1.14 leaves no log entry | Fixed by story 1.14 (spec 3b, `54ac1f1`): an email change writes `email_changed` with the earlier and new address; tested by `server-tests/activity-administration.test.ts` "Email (I1)". Changes made before the log existed have no entry: the log is not backfilled. Updated by story 1.14's whole-story review #6 (Claude, accepted on Kevin's instruction). | D-13 | S10 `decisions.md` L169, 122–123; `SPEC.md` L113 | Kevin | Story 1.14 | DW 913 | high |
| 7 | A sign-in under way when an email change or administrator sign-out lands fails with `signin_failed`, and its counts rise | | D-11, D-16; E22 | S10 `decisions.md` L170, 112, 135; `review-spec.md` L59 | Claude/K | None | Not tracked | high |
| 8 | The old address's failure counts lapse on their own, so a later holder of that address may meet a wait | | D-11 | S10 `decisions.md` L171; st 2 L149, 160 | Claude/K | None | Not tracked | high |
| 9 | An email change is refused while a live invitation exists for the new address | | D-11 cost | S10 `decisions.md` L112 | Claude/K | Story 1.11 | Not tracked | medium |
| 10 | **Closed 2026-12-25.** An email change cancels nothing until reset links exist | Built by story 1.11, spec 1: `AccountAdminStore.changeEmail` cancels the account's reset links in its step (`ResetLinkStore.cancelForAccount`). Tested by `server-tests/reset-links.test.ts` "Email change". | D-14 | S10 `decisions.md` L127 | Product owner | Story 1.11 | DW 921 | high |
| 11 | A demoted administrator's open Administration page stays, with its controls refused, until they leave it | | D-17 | S10 `decisions.md` L172, 143, 220; st 5 L125, 138 | Kevin | None | Not tracked | high |
| 12 | A deactivated administrator's unsaved Administration entry is lost, except My account's name | | D-18 | S10 `decisions.md` L173 | Claude/K | None | Not tracked | high |
| 13 | **Closed 2026-12-23.** The new administrator routes are untested with tokens | Closed by story 1.19, build 6: every administrator-only route is walked with both kinds of token and refuses them. | Standing rule 2 | S10 `decisions.md` L174 | Claude/K | Story 1.19 | DW 927 | high |
| 14 | **Closed 2026-12-26.** Changing one's own email, or signing oneself out everywhere, answers success without clearing the cookie | Fixed by SCRUM-307: when the change ended the session that asked for it, its reply clears the cookie, with the same line as sign-out (`withEndedSession` in `site-studio/server/installation/Installation.ts`). A tab that signed in again before the change is not affected: the older cookie's request is refused and clears nothing. Accepted: a sign-in whose own reply reaches the browser while the change's is on its way can lose its cookie, when it completed after the change was decided, or did not present the ended cookie (two sign-ins sent at once on one older cookie); so can one in the same tab, when the change's reply comes late (up to the page's 15 second wait) and the person has signed in again meanwhile. Each costs that sign-in alone and grants nothing. Deactivating oneself still keeps the cookie, on purpose. Tested by `server-tests/account-admin-changes.test.ts`. | Spec 2 note 1 | S10 `decisions.md` L188; st 2 L159 | Claude/K | None | Not tracked | high |
| 15 | Membership records from an invitation pair the inviter's name at invite time with the acceptance time | | D-7 cost | S10 `decisions.md` L91 | Kevin | None | Not tracked | medium |
| 16 | The Projects column shows only a count | | D-5 cost | S10 `decisions.md` L79 | Claude/K | None | Not tracked | medium |
| 17 | The administrator's sign-out everywhere carries no version | | D-16 cost | S10 `decisions.md` L137 | Kevin | None | Not tracked | medium |
| 18 | Accepted server internals | One HMAC runs even for refused callers. The change routes answer the bare entry. There is an import cycle. The invite runs one query per project. A removed project is tested by a direct write only. | Spec notes | S10 `decisions.md` L183, 190, 191, 199, 201, 202 | Claude/K | None | Not tracked | medium |
| 19 | `deploy\acceptance\two-step.mjs` was changed and not run on Cloudflare | | Spec 3 note 8 | S10 `decisions.md` L203 | Claude/K | Kevin's go-ahead | Not tracked | high |
| 20 | **Closed 2026-12-04.** Administration sets no tab title | Fixed by the whole-story review, round 1 (`e45112c`, ruling 4): the title is "Administration · Site Survey Design", checked in `administration.spec.mjs` and `user-detail.spec.mjs`. | Spec 4 note 1 | S10 `decisions.md` L208; st 4 L133 | Claude/K (raised with Kevin) | None | Not tracked | high |
| 21 | **Partly closed 2026-12-26.** Administration page polish gaps | Fixed by SCRUM-308: a standard user sees the heading Administration; Users and a person say that they are loading; after Try again, focus is on the page's heading or its loading line; a plain click on a name in the Users table opens the person in the page, with Back and Forward, and any other click is left to the browser. Tested by `browser-tests/administration.spec.mjs` and `user-detail.spec.mjs`. Still open and accepted: the failure text is generic, as on every other page; the left-hand links, Back to Users and the names in Projects are full page loads, as is a name in Users while My account holds an unsaved name, so that the notice offers it again. | Spec 4 | S10 `decisions.md` L209–211, 213; st 4 L130, 134–135 | Claude/K | None | Not tracked | high |
| 22 | **Partly closed 2026-12-04.** Two rare double-load cases (panel over menu; My account and panel together) | My account opening beside the invite panel was fixed by the whole-story review, round 1 (`e45112c`, ruling 8), with a test in `account-state.spec.mjs`. Still open and accepted: the account menu can stay open while the panel loads over it. | Spec 5 note 2 | S10 `decisions.md` L221; st 5 L126, 140 | Claude/K (for the whole-story review) | None | Not tracked | high |
| 23 | **Partly closed 2026-12-26.** Failure views for the panel and table | Fixed by SCRUM-308 (spec 5 note 3): when the invite panel's projects read is refused as not signed in, the page reads the session, so the session-ended dialog appears; tested by `browser-tests/users-invite.spec.mjs`. Still open and accepted (note 4): a failed Users read replaces the table, rather than leaving older rows on it. | Spec 5 notes 3, 4 | S10 `decisions.md` L222–223; st 5 L153–154 | Claude/K | None | Not tracked | high |
| 24 | **Closed 2026-12-26.** The last administrator's controls are enabled while Users is loading or has failed | Fixed by SCRUM-308: until the count of active administrators is known, Change role and Deactivate are disabled on an active administrator, with the reason beside them and, after a failure, Try again. The server's refusal stays the guard. Tested by `browser-tests/user-detail.spec.mjs`. | Spec 6 note 1 | S10 `decisions.md` L231; st 6 L119 | Claude/K | None | Not tracked | high |
| 25 | **Closed 2026-12-04.** "Users" stays marked as the current page on a detail | Fixed by the whole-story review, round 1 (`e45112c`, ruling 7): `aria-current="true"` at a detail. | Spec 6 note 2 | S10 `decisions.md` L232; st 6 L130 | Claude/K | Whole-story review | Not tracked | high |
| 26 | Untested browser paths for specs 6 and 7: refusals, no answer, Read again | The build records say these were not written to DW. | V3; V4 | S10 `decisions.md` L233, 235, 244; st 6 L107, 109, 139; st 7 L94, 97, 123 | Claude/K | Whole-story review | **Not tracked** | high |
| 27 | **Closed 2026-12-26.** No client check for an empty name or email | Fixed by SCRUM-308: an empty or unusable name or email is refused on the page before anything is sent, with the invite panel's check and wording. Tested by `browser-tests/user-detail.spec.mjs`. | Specs 6, 7 | S10 `decisions.md` L234, 246 | Claude/K | None | Not tracked | high |
| 28 | **Closed 2026-12-25.** Wording gaps | Fixed by SCRUM-308: on an administrator's own details the confirmations, the email lines and the access tokens speak of "you" and "your", and the unchanged email is a status. The lines for a stale or unanswered change still say "this person". Tested by `browser-tests/user-detail.spec.mjs` and `tests/users-client.test.mjs`. Before: "Their sessions have ended." shows on one's own account, and an unchanged email is announced as an alert. | Spec 7 notes 1, 2 | S10 `decisions.md` L242–243; st 7 L106, 110 | Claude/K (named to Kevin) | None | Not tracked | high |
| 29 | **Closed 2026-12-25.** A sign-out confirmation left open can reappear after deactivation and reactivation | Fixed by pull request 21, round 1: a read that finds the person deactivated closes an open Sign out everywhere step, as it does Deactivate's (`install`, `fits`, in `site-studio/src/admin/UserDetail.jsx`). Tested with the Deactivate step, by `browser-tests/user-detail.spec.mjs` "A step that no longer fits closes on a read"; the sign-out step has no test of its own. | Spec 7 note 4 | S10 `decisions.md` L245; st 7 L114 | Claude/K | None | Not tracked | high |
| 30 | A person cannot change their own email on My account | | Intake B8 | S10 `deferred-intake.md` L38; `SPEC.md` L93 | Spec (CA-50 reading) | None ("no later owner named by the epics") | Not tracked | medium |
| 31 | **Closed 2026-12-25.** Change role and Deactivate can be wrongly disabled on a person just made an administrator, until the Users read runs again | SCRUM-313. Fixed by story 1.11, spec 5: the reason is given only when the detail and the Users read agree about the person (`usersAgree` in `site-studio/src/admin/UserDetail.jsx`), and Users is read again when they do not. Tested by `browser-tests/user-detail.spec.mjs`, both "R14" tests. The count can still be old when another person was made an administrator elsewhere. Before: The detail's "last administrator" check combines the detail read's role with the Users read's `activeAdministrators`, which can be older. The server's `last_administrator` guard is unaffected. Also, a role step closed by a read that finds the person made an administrator moves focus (when it was in the step) to Change role, which can then be shown disabled with that wrong reason. Deferred by pull request 21, review round 1 (CodeRabbit, `UserDetail.jsx` `lastAdministrator`). | D-19 | `IA\spec-pr-21-review-round-1.md` | Claude/K (2026-12-04) | A later story touching `UserDetail.jsx` | DW 982 | high |

## Story 1.16: Require two-step verification for everyone

The limits are at `S116\decisions.md` ("Limits recorded"). Limits 1 to 6 were accepted with the rulings of 2026-12-14; limit 7 was accepted by the product owner on 2026-12-16. Row numbers below are this file's; "Ref" gives the number in `decisions.md`. DW numbers in this section are lines of `deferred-work.md` as of 2026-12-16 (1,451 lines), not of the 1,261-line version the legend above names.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | A deployment key lost or replaced after the setting was turned on confines every account without two-step until the operator restores it | Administrators with two-step can turn the setting off only from a session still open or after signing in with a recovery code; an administrator's two-step reset meanwhile confined its account (refused since 2026-12-25, SCRUM-321: see "Since closed", story 1.11). Widens story 1.11's limit 10 from chosen accounts to everyone without two-step. | Limit 1; D-5, D-6 | S116 `decisions.md` D-5, D-6 and limit 1 | Product owner, 2026-12-14 | None | DW 1449 | high |
| 2 | An open page that only pings `sessionUse` keeps showing its page until its next gated request or session read | Nothing is pushed to open pages when the setting is turned on. | Limit 2; D-4 | S116 `decisions.md` D-4 and limit 2 | Claude/K | None | DW 1449 | high |
| 3 | Someone holding an account's password while it owes set-up can set up two-step first and so lock the owner out; the same set-up also ends the owner's other sessions | For an administrator without two-step this is a takeover with two-step-backed rights, including turning the setting off. The confirm that completes owed set-up ends every other session of the account, the owner's included (D-19 as ruled 2026-12-14); since the extension of 2026-12-16 it also gives the confirming session a new token and, when it ended a live session, writes one `signed_out_elsewhere` entry. The `two_step_on` entry records the set-up; the owner needs another administrator's two-step reset. | Limit 3; D-1, D-19 | S116 `decisions.md` D-1, D-19 and limit 3 | Kevin, 2026-12-14 (D-19's extension, 2026-12-16) | None | DW 1449 | high |
| 4 | An open set-up-only dialog stays up after the setting is turned off until its next session read; a set-up started in it and not yet confirmed is then dropped silently | | Limit 5; D-9 | S116 `decisions.md` D-9 and limit 5 | Claude/K | None | DW 1449 | high |
| 5 | An account that signed in while required has lost its pending set-up offer when the setting is turned off; My account still offers set-up | `takeNotices` clears the offer either way. | Limit 6; D-9 | S116 `decisions.md` D-9 and limit 6 | Claude/K | None | DW 1449 | high |
| 6 | Two-step set-up that is not owed ends no other session, so an administrator who sets up their own two-step in order to turn the setting on keeps sessions opened earlier with the password alone | Someone already signed in with that password keeps full access until that session ends. "Sign out everywhere else" in My account ends such sessions. | Limit 7; D-5, D-19 | S116 `decisions.md` limit 7; `.memlog.md` 2026-12-16 | Kevin, 2026-12-16 | None | Not tracked | high |

## Story 1.17: Optional email and forgotten passwords

The limits are at `S117\decisions.md` ("Limits recorded"), entered here on 2026-12-18 after pull request 34 was merged. Limits 6 and 10 are left out: later stories fix them (stories 2.21 and 2.22, and story 1.19). Row numbers below are this file's; "Ref" gives the number in `decisions.md`. "Ruled" names Kevin where a decision the limit comes from is his own ruling, and Claude/K otherwise, the limits added by build reviews among them. The limit text is as `decisions.md` words it, so the "What and why" column is empty. The DW column was not checked against `deferred-work.md`.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | **Partly closed 2026-12-19.** Only Resend and Postmark; a key of neither cannot be used | Closed for SMTP by story 1.18 (`S118\evidence.md`, "Deferred items taken"). Another service is still a new adapter. | Limit 1; D-1 | S117 `decisions.md` limit 1 | Kevin, 2026-12-17 | Story 1.18 for SMTP; another service is a new adapter | Not checked | high |
| 2 | "Accepted" is the service's word; a bounce or a spam folder is not seen | | Limit 2; D-3 | S117 `decisions.md` limit 2 | Claude/K | None | Not checked | high |
| 3 | An unconfirmed message, or one cut off by a restart, is not repeated | | Limit 3; D-4 | S117 `decisions.md` limit 3 | Kevin, 2026-12-17 | None | Not checked | high |
| 4 | A stranger can cause up to 3 messages an hour to a person, and cancel an administrator's link by it | | Limit 4; D-6, D-7 | S117 `decisions.md` limit 4 | Kevin, 2026-12-17 (D-7) | None | Not checked | high |
| 5 | A stranger with many emails and addresses can use up the 100 messages for an hour, or send more than 200 requests in 2 seconds, so that a real request made then is dropped without a word. The 100 can also tell whether an email has an account, since only an active account's request uses a place: a person with an account of their own who knows about 33 other accounts' emails can fill the hour but for one place, ask for an email, then ask for their own, whose message comes only if that email has no account (widened 2026-12-18, the product owner; fix round, F1) | | Limit 5; D-5, D-6, D-29 | S117 `decisions.md` limit 5 | Kevin, 2026-12-17 and 2026-12-18 | None | Not checked | high |
| 6 | An administrator can avoid the owner's notice by turning email off before issuing; Activity shows both | | Limit 7; D-8 | S117 `decisions.md` limit 7 | Claude/K | None | Not checked | high |
| 7 | Whoever runs the email service can read a reset link while it works | | Limit 8; D-17 | S117 `decisions.md` limit 8 | Claude/K | None | Not checked | high |
| 8 | A person who reads someone's mailbox can reset that person's password; two-step verification still stands | | Limit 9; D-9 | S117 `decisions.md` limit 9 | Claude/K | None | Not checked | high |
| 9 | An administrator can send one person many invitations or notices, up to the 100 an hour | | Limit 11; D-10 | S117 `decisions.md` limit 11 | Claude/K | None | Not checked | high |
| 10 | For some minutes after the deployment key is first set, "on its way" can be said when nothing can be sent | | Limit 12; D-12 | S117 `decisions.md` limit 12 | Claude/K | None | Not checked | high |
| 11 | A typed email stays in storage past 15 minutes while no run of the job happens | | Limit 13; D-5 | S117 `decisions.md` limit 13 | Claude/K | None | Not checked | high |
| 12 | A signed-in person who watches how long their own reset message takes may learn whether an email asked for just before it has an account. The number of their own messages can tell too: while a known email's message is being sent the job waits, so two requests of their own, timed around it, bring one message instead of two (read from the code, not measured; widened 2026-12-18, the product owner; fix round, F2). A signed-out person who polls the session read may notice the job's later work for an email that has one, since both use the same object; whether the delay can be measured is not known (widened 2026-12-18, the product owner; whole-story review, finding 8) | | Limit 14; D-4, D-5 | S117 `decisions.md` limit 14 | Kevin, 2026-12-18 | None | Not checked | high |
| 13 | A stolen administrator session can divert later reset links | | Limit 15; D-24 | S117 `decisions.md` limit 15 | Kevin, 2026-12-17 | None | Not checked | high |
| 14 | The log names a limit at most once an hour for each key | | Limit 16; D-15 | S117 `decisions.md` limit 16 | Claude/K | None | Not checked | high |
| 15 | A request dropped because something newer overtook it leaves no trace, and the person is not told | | Limit 17; D-26 | S117 `decisions.md` limit 17 | Kevin, 2026-12-17 | None | Not checked | high |
| 16 | The first test message after a deployment can say "not known" when nothing was sent, if that call itself makes the object stop; pressing again works | | Limit 18; D-4 (review of build 2) | S117 `decisions.md` limit 18 | Claude/K | None | Not checked | high |
| 17 | Postmark's 200 whose body cannot be read, or is longer than 8 KB, counts as accepted | | Limit 19; D-3 (review of build 2) | S117 `decisions.md` limit 19 | Claude/K | None | Not checked | high |
| 18 | Joining characters in names (U+200C, U+200D) become spaces in messages, so Persian and some Indic names and joined emoji look slightly wrong | | Limit 20; D-17 (review of build 2) | S117 `decisions.md` limit 20 | Claude/K | None | Not checked | high |
| 19 | A send cut off by a stop is recorded as not confirmed at the next run's time, so Settings can show that failure although a later message was accepted in between; the next accepted message clears it | | Limit 21; D-4 (review of build 4) | S117 `decisions.md` limit 21 | Claude/K | None | Not checked | high |
| 20 | A send whose result cannot be stored (a storage fault) loses its Activity entry, and an accepted one does not cancel an earlier administrator's link; one log line says a row failed | | Limit 22; D-4, D-7 (review of build 4) | S117 `decisions.md` limit 22 | Claude/K | None | Not checked | high |
| 21 | Behind one shared network address (an office, a mobile carrier), 10 "Forgot password" requests in an hour from anyone there drop everyone else's for that hour; each is still told a message is on its way | | Limit 23; D-6 (review of build 5) | S117 `decisions.md` limit 23 | Claude/K | None | Not checked | high |
| 22 | While the job cannot send (up to 15 minutes), a request typed for an email with no account can reach an account made for that email in those minutes | | Limit 24; D-5, D-12 (review of build 5) | S117 `decisions.md` limit 24 | Claude/K | None | Not checked | high |
| 23 | An invitation cancelled, accepted or replaced while its "Email it" send is under way still receives the message; its link refuses on opening | | Limit 25; D-10 (review of build 6) | S117 `decisions.md` limit 25 | Claude/K | None | Not checked | high |
| 24 | An invitation whose email has since become an account's can still be emailed; its link refuses on acceptance | | Limit 26; D-10 (review of build 6) | S117 `decisions.md` limit 26 | Claude/K | None | Not checked | high |
| 25 | Self-hosted sending was shown once, on 2026-12-18, and is not checked by CI | (Update 2026-12-19, story 1.18: a standing check exists, `npm run smoke:selfhost-email` and a CI step. The step has now run and passed on Linux, in pull request 35 on 2026-12-19. Then story 2.24.) | Limit 27; Build 10; whole-story review, placement 2 | S117 `decisions.md` limit 27 | Claude/K | Story 1.18, then story 2.24 | Not checked | high |

## Story 1.18: Email by SMTP on both hosts

The limits are at `S118\decisions.md` ("Limits recorded", limits 1 to 17, and the last "Rulings made during the builds") and `S118\evidence.md` ("Accepted limits"), entered here on 2026-12-19 after pull request 35 was merged. Near-duplicates are merged into one row. Left out: limits that later stories fix (a release's `config.capnp` dropping the private mail server setting, story 2.21; Settings saying email works with the `email_smtp` row damaged or missing, the update stories of Epic 9; the self-hosted check's one port for all starts and its few words when the runtime does not start, and no test holding a send open past 10 seconds through the whole request path, story 2.24; the prototype's "Connect Google Maps" dialog taking a key in a password field, the story that replaces that dialog), and the `AUTH PLAIN` line over 512 bytes, which pull request 35's round 1 closed (the command now goes in two lines). Limit 8's open point is answered by limit 15 and merged with it. Row numbers below are this file's; "Ref" gives the limit in `decisions.md`, or the build and finding in `evidence.md`. "Ruled" names Kevin where a decision or ruling the limit comes from is his own, and Claude/K otherwise. The limit text follows `decisions.md` and `evidence.md`, so "What and why" holds only merged or added points. The DW column was not checked against `deferred-work.md`.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | Someone with an administrator's session can use the test message to learn whether an address and port answer and with which number, and can send later messages through a server of their own | As story 1.17's D-24. | Limit 1; D-3 | S118 `decisions.md` limit 1 | Kevin, 2026-12-18 | None | Not checked | high |
| 2 | Only sign-in by user name and password: no server without sign-in, and none that needs OAuth. Microsoft 365 is expected to stop accepting this | | Limit 2; D-6 | S118 `decisions.md` limit 2 | Kevin, 2026-12-18 | None | Not checked | high |
| 3 | On Cloudflare no private mail server, no port 25, and no server at one of Cloudflare's own addresses | The platform's rules. Port 25 can still be saved on Cloudflare; the page's note says it cannot work. | Limit 3; D-3; build 6 B7 | S118 `decisions.md` limit 3; `evidence.md` build 6 | Kevin, 2026-12-18 | None | Not checked | high |
| 4 | "Accepted" means the server took the message; a bounce or a spam folder is not seen | Same as story 1.17 row 2, now for SMTP too. | Limit 4 | S118 `decisions.md` limit 4 | Claude/K | None | Not checked | high |
| 5 | A password shorter than 8 or longer than 256 characters cannot be used, and one that really begins or ends with a space cannot be used either | Spaces around a password are removed when saved, without a word on the page. | Limit 5; D-7; build 2; build 6 B6 | S118 `decisions.md` limit 5; `evidence.md` builds 1a to 3 and 6 | Kevin, 2026-12-18 | None | Not checked | high |
| 6 | A send may take 50 seconds; meanwhile the job sends nothing else, and more requests can gather | | Limit 6; D-10 | S118 `decisions.md` limit 6 | Kevin, 2026-12-18 | None | Not checked | high |
| 7 | The private mail server setting applies to every outgoing connection and needs a restart | A separate network for email, D-16's option (c), if a later story needs it. | Limit 7; D-16 | S118 `decisions.md` limit 7 | Kevin, 2026-12-18 | None | Not checked | high |
| 8 | Whoever runs a mail server on the way can read the messages | Same as story 1.17 row 7, by design. | Limit 9 | S118 `decisions.md` limit 9 | Claude/K | None | Not checked | high |
| 9 | An installation with SMTP saved, returned to story 1.17's version, cannot open Settings | No release exists, so only test installations. | Limit 10; D-14 | S118 `decisions.md` limit 10 | Claude/K | None | Not checked | high |
| 10 | If the connection breaks after the message is handed over, it counts as not confirmed and is not repeated | After "not confirmed" because the server stopped reading, the message may still arrive once it reads again (build 1b). Same as story 1.17 row 3. | Limit 11; D-11; build 1b | S118 `decisions.md` limit 11; `evidence.md` builds 1a to 3 | Kevin, 2026-12-18 | None | Not checked | high |
| 11 | A signed-in person can tell from the delay of their own reset message whether an email asked for just before has an account; easier by SMTP than by the HTTP services | Widens story 1.17 row 12. | Limit 12; D-10 | S118 `decisions.md` limit 12 | Kevin, 2026-12-18 (D-10) | None | Not checked | high |
| 12 | A later version's email details that this version cannot name (its secrets excepted) stay in storage after a return to this one | After a choice, the unknown service cannot be chosen again before a reload (build 6 B15). | Limit 13; D-14; build 6 B15 | S118 `decisions.md` limit 13; `evidence.md` build 6 | Claude/K | None | Not checked | high |
| 13 | A mail server that refuses the sign-in without a number (it hangs up or stays silent) does not stop email: each "Forgot password" for a real account signs in again with the same password, up to 100 times an hour | A dropped connection does not show that the password is wrong (D-25 kept as ruled). One run can also make up to five refused sign-ins before email stops, as five messages start together (build 3 B2). | Limit 14; D-25; build 3 B2 | S118 `decisions.md` limit 14; `evidence.md` builds 1a to 3 | Kevin, 2026-12-19 | None | Not checked | high |
| 14 | On Cloudflare the reason for a failed secure connection is never shown: a server whose certificate names another host shows as a connection closed while the secure connection was being set up, and the log gives no reason. A server that hangs up at that moment for another reason gets the same line | Answers limit 8 (whether Cloudflare's log shows the reason): it does not. Self-hosted, the reason is in the runtime's log only. | Limits 8, 15; D-1's run; D-9 | S118 `decisions.md` limits 8 and 15 | Kevin, 2026-12-19 | None; the platform | Not checked | high |
| 15 | A connection closed while the secure connection was being set up is tried again, where a refused certificate on a self-hosted installation is not: a wrong server name on Cloudflare costs the retries before the failure stays. Nothing is sent meanwhile | | Limit 16; build 4's fix; D-11 | S118 `decisions.md` limit 16 | Kevin, 2026-12-19 | None | Not checked | high |
| 16 | The gate's evidence is one mail provider (Gmail), one Cloudflare location, and a self-hosted run on Windows without Docker | The standing self-hosted check has since run on Linux in CI (pull request 35, 2026-12-19). Nothing for other providers or locations. | Limit 17; D-1's run | S118 `decisions.md` limit 17 | Kevin, 2026-12-19 | None | Not checked | high |
| 17 | A connection whose encryption never finishes stays open at the server, however it is closed | How long was not measured beyond 3 seconds; build 5 saw 0 of 1 open after 3 seconds, which is weak evidence. | Build 1b | S118 `evidence.md` builds 1a to 3 | Claude/K | None | Not checked | medium |
| 18 | A surplus reply that arrives late is not seen | | Build 1b B1 | S118 `evidence.md` builds 1a to 3 | Claude/K | None | Not checked | high |
| 19 | An IPv6 number cannot be the mail server | The runtime cannot check a certificate against it, so it is refused as the host. | Build 2 | S118 `evidence.md` builds 1a to 3; st `2-smtp-settings-in-the-store.md` | Kevin, 2026-12-19 | None | Not checked | high |
| 20 | A password or user name saved before build 3 with a fault build 3 now refuses (equal to the user name; an invisible character) is not found or reads as no details | Test installations only. | Builds 2 and 3 | S118 `evidence.md` builds 1a to 3 | Claude/K | None | Not checked | high |
| 21 | The cleaning of a server's reply is not exact: a mail server that repeats the password in another form (percent-encoded, in hex, in other capitals, in base64 that starts elsewhere, in short pieces) gets past it, and a password with fewer than 8 characters besides its spaces is searched for whole, so it hides ordinary letters of the reply | Only the administrator who sent the test message sees the reply; it is never stored or logged. | Whole-story review, ruling 3; build 3 B7 | S118 `decisions.md`, rulings made during the builds; `evidence.md` builds 1a to 3 and the whole-story review | Kevin, 2026-12-19 | None | Not checked | high |
| 22 | A password equal to the sender address, or to the user name in other letters, is accepted | One equal to the user name is refused (Kevin, 2026-12-19). | Build 3 B13 | S118 `evidence.md` builds 1a to 3 | Claude/K | None | Not checked | high |
| 23 | A refused `STARTTLS` is logged without its number, so in the log a 454 looks like a server that never offers it | | Whole-story review's fixes | S118 `decisions.md`, rulings made during the builds | Claude/K | None | Not checked | high |
| 24 | The log reasons for a failed secure connection are not all covered: no standing check fails if the runtime changes the word `InvalidContentType`; the README does not explain an expired certificate or the server's own certificate given as the authority, and what the runtime logs for each was not seen; with the usual authorities turned off, a wrong name is logged in other words | The last only for a setting the README says not to use. | Whole-story review's fixes; build 5 E2, V3 | S118 `decisions.md`, rulings made during the builds; `evidence.md` build 5 | Claude/K | None | Not checked | high |
| 25 | Switching the service away and back during a save leaves the earlier values in the fields | The save is right and a reload shows it. | Build 6 B2, E1 | S118 `evidence.md` build 6 | Claude/K | None | Not checked | high |
| 26 | "Email has stopped" also shows when the very first test is refused at the sign-in | As D-25 is written. | Build 6; D-25 | S118 `evidence.md` build 6 | Claude/K | None | Not checked | high |
| 27 | What is typed in a masked secret field can be copied from it, a screen reader may speak it, and a phone's keyboard may learn or suggest it | D-18 (a)'s named cost. A saved secret is never in the field. | D-18; build 7 B4, B5, E3, E4; whole-story review, finding 15 | S118 `decisions.md` D-18 and rulings made during the builds; `evidence.md` build 7 and the whole-story review | Kevin, 2026-12-18 and 2026-12-19 (D-18); Claude/K (the phone's keyboard) | None | Not checked | high |
| 28 | **Closed 2026-12-19.** If `shared/email.ts` stalls while loading, the wait is outside the 65 seconds | Closed by pull request 35, round 1: "Email it" waits for the rules only within the request's own 65 seconds, and a refusal does not wait for them. | Build 7 B3, E2, O1 | S118 `evidence.md` build 7 | Claude/K | None | Not checked | medium |
| 29 | The standing self-hosted check has gaps: macOS has no `127.0.0.2`, which the narrow-address row uses; the machine's own private address is only observed, never a failure; the runtime logs "not allowed" once for each process, so a second attempt adds no line | | Build 5 B10, E9, V4 | S118 `evidence.md` build 5 | Claude/K | None | Not checked | high |
| 30 | The real run's script (`deploy/acceptance/smtp.mjs`) has rough edges: a lone Escape at a prompt followed by certain characters loses characters; another local program could take the port just before `workerd` starts; silence in the reply window cannot be told from silence at the sign-in; a drop in the middle of the first secured reply reads as dropped while securing; a drop on a form that did not deliver is in the record's table only; the hidden prompts took a stray key once; it can leave things behind on rare interrupted paths | No sign-in is sent in the drop cases. The provider's app passwords have small letters only. | Build 4 E1, E2, B10, E9, B8, B2, B5; whole-story review, finding 17 | S118 `evidence.md` build 4 and the whole-story review; `decisions.md`, rulings made during the builds | Claude/K | The next story that uses the script (the leftovers) | Not checked | high |
| 31 | Test gaps: the 50-second limit was tested with shortened timers; the page's rules have browser tests only; the look for a secret on a page reads the names of caches, not their content; the fixes after each review, and the patches after the fixing session's review, had no second review; a test file that loads a store before `server/index` can get a 500 from the invite route (not investigated); the test runtime crashed once while running `email-smtp-settings.test.ts` (cause not found); the CI step's 8-minute limit, the self-hosted check's 10-second limit and the test helper's second try were not seen at work | | Builds 3, 6 B12, B13, 7; whole-story review's fixes | S118 `evidence.md` "Accepted limits"; `decisions.md`, rulings made during the builds | Claude/K | None | Not checked | high |
| 32 | Minor accepted items | In the real run the Durable Object ran another script version id than the stateless Worker in the same second, as experiment R11 found (same code, no effect). A developer's own `NODE_EXTRA_CA_CERTS` is replaced for the two test servers, which call this machine only. | Build 4; build 6 B14 | S118 `evidence.md` builds 4 and 6 | Claude/K | None | Not checked | low |

## Story 1.19: Personal access tokens for agents

The limits are at `S119\decisions.md` ("Limits accepted", limits 1 to 19, and "Rulings made during the builds"), `S119\evidence.md` ("Accepted limits" and "What is not shown") and the records of pull request 39's two review rounds (`pr-39-round-1.md`, `pr-39-round-2.md`), entered here on 2026-12-23 after pull request 39 was merged. `S119` is `_bmad-output\specs\spec-story-1-19-personal-access-tokens-for-agents`. Near-duplicates are merged into one row. Left out, because later stories fix them: limit 1 (a token can only list projects and read a project's name: story 2.1), limit 5 (tokens depend on the machine's clock: story 2.26), limit 10 (cross-origin pages cannot read replies: Epic 11), and the whole-story review's findings 14 and 15, which are in `deferred-work.md`. Of the older sections above, rows 19 (story 1.8) and 13 (story 1.10) were closed, row 14 (story 1.8) partly closed, and rows 3 (story 1.3) and 14 (story 1.9) reworded on the same day. Row numbers below are this file's. "Ruled" names Kevin only where the decision the limit comes from is recorded as his own, and Claude/K otherwise; it was not checked item by item. The DW column was not checked against `deferred-work.md`.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | Request counts start again when the installation object restarts |  | Limit 2; CA-43 | S119 `decisions.md` limit 2 | Claude/K | None | Not checked | high |
| 2 | Guessing is slowed for each address only, with no ceiling for the installation: someone with very many addresses can keep guessing and can push a blocked address out of the 10,000 kept | A token holds 256 random bits, so a guess cannot succeed, and a ceiling would let an attacker lock real agents out. | Limits 3, 17; build 7, question 2 | S119 `decisions.md` limits 3 and 17 | Claude/K | None | Not checked | high |
| 3 | Last use can be up to a minute old. The expiry's Activity entry can be late if the alarm is | The token is refused on time in any case. | Limit 4 | S119 `decisions.md` limit 4 | Claude/K | None | Not checked | high |
| 4 | Someone who can read the installation's storage sees hashes, names, owners and times, never a token |  | Limit 6 | S119 `decisions.md` limit 6 | Claude/K | None | Not checked | high |
| 5 | Lowering the longest lifetime writes one Activity entry for each affected token, in one step |  | Limit 7 | S119 `decisions.md` limit 7 | Claude/K | None | Not checked | high |
| 6 | If the reply to Create is lost, a token exists that nobody has seen | It is in the list and can be revoked. | Limit 8 | S119 `decisions.md` limit 8 | Claude/K | None | Not checked | high |
| 7 | An operation identifier reused in another project is a new operation |  | Limit 9; D-14 | S119 `decisions.md` limit 9 | Kevin, 2026-12-19 (D-14) | None | Not checked | high |
| 8 | A token typed into the path of an address is not recognised as one and may stay in a server's log | One in the query string is refused (D-12). | Limit 11; D-12 | S119 `decisions.md` limit 11 | Kevin, 2026-12-19 (D-12) | None | Not checked | high |
| 9 | While agent access is off, requests with tokens are refused without being counted |  | Limit 12 | S119 `decisions.md` limit 12 | Claude/K | None | Not checked | high |
| 10 | A person is not told when a token is made in their name | Story 11.7's spec puts this to the product owner again for a connector's token. | Limit 13; D-27 | S119 `decisions.md` limit 13 | Kevin, 2026-12-19 (D-27) | None | Not checked | high |
| 11 | Behind a sign-in proxy that adds its own bearer header, an open page does not notice that its session ended until it is reloaded |  | Limit 14; D-8 | S119 `decisions.md` limit 14 | Claude/K | None | Not checked | high |
| 12 | A person may make any number of tokens over time; only ten may be active at once | Each costs that person's own password check, and Activity shows every one. | Limit 15; build 3, question 2 | S119 `decisions.md` limit 15 | Claude/K | None | Not checked | high |
| 13 | A token's name may hold letters of other scripts that look like Latin ones, so two names can still look the same | Refusing them would refuse real names in those languages. | Limit 16; build 4b, question 1 | S119 `decisions.md` limit 16 | Claude/K | None | Not checked | high |
| 14 | A token written into an operation identifier without its `ssat_` prefix is not recognised and is stored with the identifier for a day or longer | Nothing can tell such text from an agent's own. | Limit 18; build 9, question 2 | S119 `decisions.md` limit 18 | Claude/K | None | Not checked | high |
| 15 | A person can name their account so that their own entries in Activity read like an agent's | The filter and the export's Via column tell the two apart. | Limit 19; build 9, question 3 | S119 `decisions.md` limit 19 | Claude/K | None | Not checked | high |
| 16 | Behind a proxy that is not listed in `TRUSTED_PROXIES`, everyone has the proxy's address, so the limits for an address count them as one |  | Build 1; D-11 | S119 `evidence.md` "Accepted limits" | Kevin, 2026-12-19 (D-11) | None | Not checked | high |
| 17 | A Settings or Activity page left open across an update can say that it could not load until it is reloaded | So it was with stories 1.17 and 1.18. | Builds 2 and 3 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 18 | If the dialog that allows two-step set-up only opens while a token is on the screen or being made, both panels close, the token is never seen again, and it must be revoked |  | Build 10 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 19 | My account's list can be behind: after a failed read it stays as last read, under its line and Try again; a row stays Active when its time passes while the dialog stays open; a longest lifetime raised after the list was read is not known to the open panel; the question "Revoke …?" stays open after a read shows that the token has ended | The server refuses an ended token in any case. | Build 10 E3, E4; whole-story review, finding 13 | S119 `evidence.md` "Accepted limits"; S119 `decisions.md`, rulings made during the builds | Claude/K | None | Not checked | high |
| 20 | When another administrator changes the public address between two overlapping reads on one Settings page, the older read can win until the next one |  | Build 11 B4, E3 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 21 | In a user's detail: Reactivate pressed during the read that follows Deactivate is dropped and must be pressed again; a token whose time passed since the last read can show as revoked by the deactivation until the next read; a token that its owner revoked shows Revoked and no reason |  | Build 12 V5, E1 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 22 | At 1280 pixels the Users table scrolls sideways to its last column | By the widths it did so before this story, which was not run. | Build 12 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 23 | Two tokens of one name made in the same minute have the same Created line in the question that Revoke asks |  | Build 12b B5 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 24 | After a return to an older release, an Activity entry that holds a token's id shows as an unknown kind | No release exists, so only test installations. | Whole-story review, question 2 | S119 `review-fixes.md`, the orchestrator's verdicts | Claude/K | None | Not checked | high |
| 25 | The run on Cloudflare counts its 60 refusals without their origin, so a 429 from Cloudflare itself would count as one; the run alone does not prove that the installation object made them | The server tests show the object's own limit. An object that restarts during the burst fails a good run. | Build 13; pull request 39, round 1 | S119 st `13-the-run-on-cloudflare.md`; `pr-39-round-1.md` | Claude/K | None | Not checked | high |
| 26 | If the access tokens' job cannot be given its due time after a change was stored, the change stands and a line is logged; until the next token operation a run may come late or not at all | No token's use changes; an expiry's Activity entry and an ended token's deletion wait for it. A real storage failure on Cloudflare was not seen; the object might restart instead. | Pull request 39, round 1 | S119 `pr-39-round-1.md` | Claude/K | None | Not checked | high |
| 27 | A user's detail can still ask for the Users list once more than needed in three rarer cases: after a change without an answer that did land; when a link, two-step or token change meets a role or state changed elsewhere; when a dialog closes over a person changed elsewhere | Older than story 1.19 (story 1.11's R14); each costs one request. | Pull request 39, round 2 | S119 `pr-39-round-2.md` | Claude/K | None | Not checked | high |
| 28 | The self-hosted check `npm run smoke:selfhost-address` needs 127.0.0.2 and 127.0.0.3, which macOS does not have | As story 1.18's row 29. | Build 1 | S119 `evidence.md` "Accepted limits" | Claude/K | None | Not checked | high |
| 29 | Evidence gaps: on Cloudflare only one burst of refusals and a made-up value in an address were run; self-hosted, a token is not used again after a restart; no real web server as the proxy, Docker network or Unix socket; constant-time comparison and equal refusal times are not measured; the fixes after each review had no second review; no real Safari, phone or screen reader, also not for the `required` marks | Listed in full in `evidence.md`, "What is not shown". The whole browser suite has since passed in CI on pull request 39's last head. | Build 14; pull request 39 | S119 `evidence.md` "What is not shown"; `pr-39-round-1.md` | Claude/K | None | Not checked | high |

## Story 2.1: Open a project as a member and work in it together

Entered on 2026-12-23 with story 3 of its epic ("Editors save buildings and floors for everyone"). The rulings are in that story's result file.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | A project holds at most 100 buildings and 250 floors | The workspace opens no more, so the server refuses the next one rather than save a project that no page can open. | Rulings | `story-editors-save-buildings-and-floors-for-everyone-result.md` | Claude/K | None | Not tracked | high |
| 3 | Two names that differ only in how an emoji is joined count as one name | Characters that show nothing are left out of the comparison, and the joiner is one of them. | Rulings | The same | Claude/K | None | Not tracked | high |

## Story 2.3: Keep unsaved edits

Row 1 was entered with the fourth part (SCRUM-436), rows 2 to 5 on 2026-12-28, after its last checks, and row 6 on 2026-12-28 with the fix round of the eighth story, and rows 7 to 10 on 2026-12-28 with the fifth story (SCRUM-437). Rows 2, 3 and 5 were of the form's own saver for names and closed with it (SCRUM-440): see "Since closed".

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | The session-ended dialog can offer a deactivated person's unsaved edits to another person, in a browser without a tab channel | The dialog offers them when a reading of the project answers `access_changed`, which the browser's cookie decides. If another account signed in in a hidden tab and was then deactivated, the page shown again would offer the first person's edits to whoever sits there. | E03-REQ-18, INV-1 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-an-edit-that-lost-its-access-stays-and-is-never-sent-by-itse-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | high |
| 4 | Two tabs that give one floor the same name at once can take each other's save for their own | When one tab's request gets no answer and never arrives, and the other tab then saves the same name, the reading finds the item as the first tab asked. A look compares the values and the version, which do not say which tab made the save. It is so for every kind of item. | INV-3 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | medium |
| 6 | "Save again" can need a second press | An Editor who was refused for access twice, with nothing saved in between, and whose first lost request arrives late: a role given back is believed only once (`lookFor` in `site-studio/src/projects/projectChanges.js`). Older than story 2.3. Seen in 9 of 115,231 random runs weighted towards it. Nothing is lost. | E03-REQ-13 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | medium |
| 7 | A page shows its unsaved edits until it has read that the session is another account's | The page hears of another sign-in from a tab's message, from being shown again or from an answer, and until that reading is answered it is as it was, for whoever sits there. A sign-in in the session-ended dialog whose reply is lost is heard of only when the page is shown again or a tab says so; the dialog covers the page meanwhile. | E03-REQ-20, INV-1 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | high |
| 8 | A sign-out in another tab is taken as the page's account's | The message names no account. Where another account signed in and out again before the page had read its sign-in, the page is covered in place of keeping its edits. Nothing is lost. | E03-REQ-23 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | high |
| 9 | The session-ended dialog's sign-out says how many edits are unsaved before the page has heard of another sign-in | "Sign out" in that dialog warns with the number, to whoever presses it. No edit is shown. Once the page is covered for another account the dialog has no "Sign out". | E03-REQ-20, INV-1 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | high |
| 10 | Other tabs are not told of a sign-out whose answer is lost | The tab that signed out writes nothing after it was confirmed. Another tab with unsaved edits does not hear of it, and keeps them when another account signs in, as for an ended session. | E03-REQ-23, INV-4 | `tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits-result.md` | Claude, accepted on the product owner's instruction, 2026-12-28 | None | not tracked | high |

## Story 12.2: Common passwords are refused

The limit is from the second review of the first part (SCRUM-431), entered here on 2026-12-27. Its ruling is the orchestrator's (Claude, accepted on the product owner's instruction).

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | At set-up, the message for a dropped connection says that the server could not be reached and offers no sign-in link, though set-up may have been completed | The message asks the person to try again, and the next try then says that an earlier request of theirs may have completed set-up, with "Sign in". | E02-REQ-13 | `tickets/initiative-fixes/tickets/epic-common-passwords-are-refused/tickets/story-a-common-password-is-refused-at-set-up-and-when-accepting-an-invitation-result.md` | Claude/K | None | not tracked | high |

## CI, Codacy and housekeeping (not tied to one story)

| # | Limit | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|
| 1 | **Closed 2026-12-25.** A new commit does not cancel the superseded CI run (no concurrency group). Fixed by SCRUM-309, first item: a newer commit on a pull request cancels that pull request's older run; a push to `main` or `develop` is never cancelled | `IA\ci-speedup-2026-11-29.md` L141–142, 165 | Unstated | None | DW 721 | high |
| 2 | **Closed 2026-12-26.** `second-step.spec.mjs` bounds the slowest shard at about 14 minutes. Split into four files and shortened; seven shards per project (`story-ci-browser-shards`) | ci-speedup L158–160 | Unstated | None | DW 715 | high |
| 3 | A branch with no pull request gets no CI | ci-speedup L120 | Unstated | None | Not tracked | medium |
| 4 | A pull request that changes only records skips the browser shards | ci-speedup L187–188 | Unstated | None | Not tracked | low |
| 5 | 14 Codacy findings are left for Kevin to mark | `IA\codacy-fix-2026-11-29.md` L65–71; `codacy-fix-2026-11-30.md` L46 | Claude/K | Kevin | DW 701 | high |
| 6 | Whole test folders are excluded from Codacy | codacy-fix-2026-11-30 L27, 64 | Unstated | None | Not tracked | medium |
| 7 | Codacy's own ignore list was not checked, and `.codacy.yaml` was never validated | codacy-fix-2026-11-29 L37–38, 98 | Unstated | Kevin | Not tracked | medium |
| 8 | `experiments\r7-vite-plugin` pins the vulnerable vite 6.4.2 | codacy-fix-2026-11-29 L49 | Claude/K | None | Not tracked | medium |
| 9 | `deploy\probe\` is still analysed by Codacy | DW 763–766 | — | None | DW 763 | medium |
| 10 | `makeId` throws with no crypto, and plain HTTP is not browser-tested | codacy-fix-2026-11-30 L29, 68 | Unstated | None | Not tracked | low |
| 11 | **Closed 2026-12-25.** THIRD_PARTY_NOTICES is inaccurate. Fixed by SCRUM-309: one table lists the packages whose code is in the built application (found from the source maps of a build: `scheduler`, `qrcode-generator` and `zod` were missing), another those used only to develop, build, test and deploy (`vite` and `@vitejs/plugin-react` were listed as shipped), each with the license its package file declares; `site-studio/tests/third-party-notices.test.mjs` keeps both true | DW 707–710 | — | None | DW 707 | medium |
| 12 | **Closed 2026-12-25.** The password-change ticket is stored raw (see story 1.6): fixed by SCRUM-279 for every one-time ticket | DW 695–698 | — | None | DW 695 | high |

## Prototype documents (`site-studio\`)

These name no story, no ruler and no owner. Confidence that each is still a current limit is medium.

- `README.md`:
  - L48: review links work in development only.
  - L70: the deployment-key environment variable.
  - L90: the `--url` restriction.
  - L146: at most 20 named revisions and a 100 MB project file.
  - L155: review links are bearer links, the proof of concept should stay on a trusted network, and review snapshots are capped at 64 MB.
  - L161: risers and power budgets are not engineered.
  - L183, 187, 219: coverage is a sampled 2.5D estimate.
  - L232: no skew or perspective correction.
  - L240: one PDF page per floor, rasterised to at most 3200 px.
- `design-qa.md`:
  - L45, 83: the bundle-size warning, with code splitting left for production.
  - L48, 95, 248, 281: Google Maps was never verified with live credentials.
  - L52: PSP requirements are not traced to licensed sources.
  - L92–94: no-key imagery covers U.S. sites only, and Photon has no availability guarantee.
  - L167–170: PDF raster limits.
  - L214: browser and scale testing were not exhaustive.
  - L245–247, 279–280: limits of the coverage model.
  - L51 is dated 2026-11-16 and is partly overtaken.
- `AGENTS.md`:
  - L24: production hosting, live catalogs and certified calculations are out of scope.

## Other DW entries still open but not counted as accepted limits

- **DW 265:** a possible flaky timing test.
- **DW 818:** the source map. Listed above as story 1.8 row 12.
- **DW 834:** a deactivated account added as a member. It is shown done in story 1.9 spec 3, but the DW status line is stale.
- **DW 921:** listed above as story 1.10 row 10.

---

## Since closed (evidence that a later story fixed or overtook it)

**Story 1.2**
- The CI browser job and WebKit had never run: closed at DW 105 (sharded CI since pull request 15).
- The deploy command's wiring: resolved (DW 76).
- `nodejs_compat` not exercised: closed in story 1.2 spec 2 (DW 34).
- IPv6 addresses rotating within a /64: fixed in spec 2 (S12 st 2 L80, 101).
- The D-7 fingerprint window: observed on Cloudflare (DW 58–62, 132–136).
- HSTS: shown deployed (S12 st 4 L108).
- Two scrypt hashes at once: no longer reachable, because of the hash queue (DW 31).
- `users` had no version column: added by story 1.9 (DW 44).
- Workers Paid: confirmed (DW 118).

**Story 1.3**
- The idle limit and use recording: built by story 1.6 (DW 195–205).
- Whether a password change ends markers: ruled in story 1.6 D-6 (DW 173).
- The local project stayed for whoever signed in next: superseded by story 1.7's CA-49 (DW 165–167).
- Accounts were told apart only by display name: closed by story 1.4 (DW 269).
- `HashQueueBusy` at set-up: resolved (DW 262).
- Fail-open start-up: fixed (S13 `code-review.md` L101–116).
- The HMAC key cache: fixed (L50–54).
- An aborted request logged a 500: fixed (L36–39).

**Story 1.4**
- A role change on the re-read: closed by story 1.9 spec 4 (DW 283).
- A demoted inviter's invitations stayed usable: fixed by story 1.9 (DW 905/907).
- D-10 was superseded by story 1.8's D-8.
- The local project left for the next account: taken by story 1.7.
- The "updating" wording: resolved (DW 291–293).
- A visibility reload dropped the secret: fixed in pull request 12.
- The panel's lazy load: fixed in story 1.5 round 1.

**Story 1.5**
- No key for local dev: fixed by the README (DW 323).
- The `secondStep` reply: handled by spec 8 (DW 333).
- The pending labels: fixed (DW 463).
- The wrong-account codes file: fixed (DW 472).
- The entry-time clock: fixed (DW 509).
- Rounds 4 and 5 items: closed by story 1.6 spec 5.
- Passive focus effects: fixed (DW 412/419).
- The shared test address: fixed (DW 424).
- The comment in `clientAddress`: fixed (DW 434).
- Spec 9 checks 9 to 14: passed (DW 353).
- The spaced-name secret put: settled (DW 371).
- `matchingStep` and the interim refusal: taken (DW 327/330).
- Codes discarded on Escape: fixed (S5 st 7 L203).
- A late success after Back: changed (S5 st 8 L204).
- The smoke-test code wait: fixed (S5 st 5 L126).

**Story 1.6**
- A new password equal to the email: fixed in round 1 #13.
- No generation check on `onSignedIn`: closed by 7a1 (DW 570).
- Two changes in flight at once: closed by 7a2 (DW 594).
- Resume reset the two-step view: closed by 7a2 (DW 610).
- Spec 6's untested fixes: closed (DW 627).
- The CI 30-minute limit: closed (DW 577).
- Typing during a save was overwritten: fixed in round 1 #17.
- The 2-second window: browser-tested (S6 st 7b L196).
- The 9.1-second flake: hardened (DW 687).

**Story 1.7**
- `ERR_TOO_MANY_RETRIES` on the list page: retry added (S7 st 3 L150–187).
- No save after a re-claim: fixed (DW 777).
- A save during a claim was refused: fixed.
- Try again on a blocked claim: fixed.
- The review-key sweep on every claim: fixed by amending D-4.
- Create project and role changes: taken by story 1.9 spec 4 (DW 876).
- The `aria-current` and account-id test gaps: covered (DW 737, 746).
- Stop-gap checks: moved into the gate (DW 729).

**Story 1.8**
- An inactive account was answered "not signed in": fixed by story 1.9 spec 2 (DW 796).
- A deactivated account could be added as a member: fixed by story 1.9 spec 3, where the matrix row "Add deactivated" answers `account_deactivated`. The DW 830–834 status line is stale.
- Route ids were typed as strings: fixed (DW 853).
- The role-before-project order: shown (DW 823).

**Story 1.9**
- The D-5 race "by construction only": a held test was added (S9 st 1 L149).
- The accounts read was uncapped: replaced by story 1.10's 2,000 cap (DW 901).
- The invite panel showed a cancelled link: the panel now closes (DW 905–908).
- A late `adminOnly` brought no read: fixed in pull request 20.
- Telling a demoted person why: closed for Administration by story 1.10 D-17. The projects page is still open; see story 1.9 row 10.
- The self-action warning: done by story 1.10 D-15.
- A same-name rename raised the version: fixed (S9 `decisions.md` L175).

**Story 1.10**
- Spec 3 notes 1 to 3 were handed to spec 5 and done there (S10 st 5 L91, L142).

**Story 1.11** (stories 1.11 to 1.14 have no table above: their open limits are in their epics' `decisions.md` and in Epic 12 in Jira)
- The public reset routes had no per-address request count: closed 2026-12-25 by SCRUM-322. Reading and using a reset link each count one look by network address (`ResetLinkStore.info` in `site-studio/server/installation/resetLinkStore.ts`, `AddressRate` in `tokenRates.ts`). Over 120 in a minute from one address the answer is sign-in's wait (`signin_wait`), the same for every link, and the reset page says how long. The count is in the object's memory: no table, at most 10,000 addresses, old ones removed. An unknown address is not counted, as at sign-in, so nobody can keep everyone out. Tested by `server-tests/reset-link-use.test.ts` "the count of looks at links by address", `tests/reset-link-client.test.mjs` and `browser-tests/reset-page.spec.mjs`.
- A required account could be confined to a set-up that cannot succeed (story 1.11's limit 10): partly closed 2026-12-25 by SCRUM-321. An administrator's two-step reset of a required account is refused while the deployment key is missing or another one (`AccountAdminStore.resetTwoStep`), so its recovery codes go on signing it in; removing the requirement, or turning the setting off, needs no key, and then the reset goes through. The set-up-only dialog (`site-studio/src/account/TwoStepRequiredDialog.jsx`) says that set-up is not available in place of the steps, with Try again and Sign out. Tested by `server-tests/two-step-admin.test.ts` "Reset impossible", `server-tests/two-step-everyone.test.ts` "a reset under the setting while the key cannot be used" and `browser-tests/two-step-everyone.spec.mjs` "Key missing", "Key mismatched" and "Key found missing by a step". Still open: a required account that has no two-step verification when the key is lost, or that administrator recovery signs in meanwhile, is confined until the key is restored or the requirement removed.
- Two people with the same name had identical Cancel button names in Unused links: closed 2026-12-25 by SCRUM-322. `cancelLabel` in `site-studio/src/admin/usersClient.js` names the person as the For column does, with the email. Tested by `tests/users-client.test.mjs` and `browser-tests/users-links.spec.mjs` "Same name". Two password reset links waiting for one account still had one name: closed 2026-12-28 by SCRUM-322, `cancelLabels` adds who issued each, or that it was asked for with Forgot password, and when it expires.
- After a lost reply to issuing a reset link, the page showed a waiting link without saying that its address had not been received (SCRUM-322): closed 2026-12-28. When the page then finds a new link under the administrator's own name, the line says that a link is waiting under that name, that this page did not receive its address and that a new one must be issued; and a waiting link always says that its address cannot be shown again (`site-studio/src/admin/UserDetail.jsx`, `usersClient.js`). Tested by `browser-tests/user-detail-security.spec.mjs` and `browser-tests/may-have-been-saved.spec.mjs`.
- Focus moved behind an open dialog on a person's page (SCRUM-322): fixed by story 1.12, spec 4 (`UserDetail.jsx`'s focus layout effect does nothing while an `[aria-modal="true"]` dialog is open; `browser-tests/user-detail.spec.mjs` "Guard"). Checked in the code on 2026-12-25.
- The two-step offer could lose its recovery codes when the requirement was turned on during its set-up (SCRUM-321): fixed by story 1.16, build 4 (`onHold` in `site-studio/src/account/TwoStepOffer.jsx`, `offerHolding` in `src/main.jsx`; `browser-tests/two-step-everyone.spec.mjs` "Offer hold"). Checked in the code on 2026-12-25. Codes lost when the session itself ends are another limit, still open.
- An accept refused `invitation_cancelled` had no page-level test: added by story 12.1 (`browser-tests/invitation.spec.mjs` "after an accept that was not settled"). Checked on 2026-12-25.
- The reset notice and the two-step offer could reach another account, or be lost when another account signed in from the session-ended dialog (SCRUM-321): closed 2026-12-26. A completed sign-in's reply names its account, and the page binds both to it; they cross the reload for that account only, in `sessionStorage` for at most a minute, with no secret (`holdSignInInfo` in `site-studio/src/main.jsx`, `site-studio/src/signInHandover.js`). Tested by `browser-tests/reset-page.spec.mjs` (the "SCRUM-321" tests) and `tests/sign-in-handover.test.mjs`. See story 1.3 row 29 for what is left.

**Story 1.12**
- A project's members page showed three failures under the set-up dialog, did not announce a result that came under a dialog, and dropped the Administrator chip without a word when the people could not be read (SCRUM-328): closed 2026-12-26. Reads refused because two-step verification must be set up first wait for the dialog to close; a result is put in the status line again once no dialog is open, moving no focus; and the page says that administrators are not marked, and in the Remove step that the person may be one (`site-studio/src/admin/ProjectMembers.jsx`). Tested by `browser-tests/project-members.spec.mjs` (the "SCRUM-328" tests). No screen reader was tried.

**Story 1.14**
- Self-hosted, a client could choose the network address its Activity entries show (limit 5): overtaken by story 1.19, as story 1.2 row 5. Checked in the code on 2026-12-25.
- A correct password whose second step never came left no Activity entry (limit 20): closed 2026-12-28 by SCRUM-345. Each sign-in that ends without its second step, however it ends, is counted once in a "Failed sign-in" entry, as "second step not completed after a correct password", with the account and the network address of the password step (`endPending` in `site-studio/server/installation/signInStore.ts`; expiry by the object's alarm, `pendingSignInJob.ts`). The person signing in is told nothing new. An older build, after a rollback, shows an entry that holds this reason as an unknown entry, and an Activity page left open from before the update must be loaded again. Tested by `server-tests/activity-signin.test.ts`.
- A spreadsheet that splits the exported file on `;` could start a cell inside a value, past the formula guard (limit 19): closed 2026-12-28 by SCRUM-345. The guard's apostrophe also goes before a formula character that follows a `;` or a line break inside a value (`csvCell` in `site-studio/src/admin/activityExport.js`). Tested by `tests/activity-export.test.mjs` with a reader that splits on `;` and one that splits on commas.

**Story 2.1**
- After a reply was lost, closing the form with Cancel left the page without a building or floor that may have been saved, and a request still on its way could be saved after all (limit 2): closed 2026-12-28 by SCRUM-440 (version 6 story 2.3, story 8). The form closes at Save and the name is an unsaved edit of the page until the store has it or the person removes it, which is offered only where no addition of it may still arrive. Tested by `server-tests/project-save-names.test.ts`.

**Story 2.3**
- A held name could need a second Cancel to be given up, a request that arrived after its time-out could let a held name go unsaved, and a name the store had had could be listed as not saved (limits 2, 3 and 5): closed 2026-12-28 by SCRUM-440. The form's own saver and its records of held names are gone; names are saved by the queue as every other item is. Tested by `server-tests/project-save-names.test.ts` and `server-tests/project-save-names-random.test.ts`, in which a request without an answer arrives later.

---

## Places not read or not finished

**Frozen opening sections.** The upper, frozen part of most `stories\*.md` files (the input-output matrix and intent) was skipped, and only the build records, triage logs and notes were read.

**Files not read:**
- `acceptance-trace.md`, `brownfield.md` and `wording.md` in most folders.
- `stories.yaml`.
- `IA\spec-pr-12-review-round-1.md`, which holds the details of story 1.4 row 12. It was opened for the story 1.6 pass but not for story 1.4.

**Story 1.5 has no rows 1 to 12.** Its rows have been numbered 13 to 48 since the file was made (`093eaee`), and its count was given as 48. It now counts the 36 rows present (noted 2026-12-04, pull request 21, review round 2). Whether rows 1 to 12 were left out of the merge, or the numbering simply starts at 13, was not checked.

**Files only searched, or read only in part:**
- Story 1.3's three spec reviews. Their `.memlog.md` says every finding was applied or became a decision.
- Story 1.4's and story 1.5's `review-spec.md`.
- Story 1.6's `review-spec.md`: L470–609 read.
- Story 1.5's review rounds 3 to 5, in part.
- Story 1.8's `.memlog.md`: L18–37 read.
- Story 1.1's spec: L1–39 were seen only through search matches.
- The `site-studio` documents: only the lines around search matches.

**Not checked against later stories:**
- Story 1.4 row 10.
- Story 1.5 rows 36 and 37.
- Story 1.1 row 10 (security headers): checked and closed on 2026-12-25.
- Story 1.10 row 26 against its whole-story review. That review exists (`S10\decisions.md`, "Whole-story review, round 1 (2026-12-04)"), and rows 22 and 25 were updated from it; row 26 was not re-checked (noted 2026-12-04, pull request 21, review round 1).

**Who ruled.** "Triager" rows are build-review rejections that the record leaves unattributed. Treat their ruler as unknown, not as Kevin.
