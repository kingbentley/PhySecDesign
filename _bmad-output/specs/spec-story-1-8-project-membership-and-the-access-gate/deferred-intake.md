# Story 1.8: deferred-work intake

Every open entry of `_bmad-output/implementation-artifacts/deferred-work.md` (read in full on 2026-12-01, 710 lines), checked against story 1.8 "Project membership and the access gate". Line ranges are as read today, before this spec adds any dated lines; they move once dated lines are added. An entry with several items that need separate verdicts gets one row per item. Verdicts are proposals for the orchestrator's ruling. Story 1.7's intake (`spec-story-1-7-projects-list-and-creating-a-project/deferred-intake.md`) was the starting point; each verdict was judged again for story 1.8. Where a Taken row goes (the build specs' header lines point here; this table is the one source):

| Row | Spec |
|---|---|
| 1, 11 | 2 (`2-the-gate-and-test-routes`, the gate's reads) and 3 (`3-membership-functions`, the membership writes) |
| 6 | 2 (the membership table is created there) |
| 25 | 1 (`1-route-classes-and-the-build-check`), 4 (`4-projects-and-invitations-on-the-gate`) and 5 (`5-account-and-sessions-on-the-gate`) |
| 28 | 1 |
| 33 | 1 |
| 29 | 1 (declares the class) and 2 (the gate refuses it) |
| 21 | 2 (the gate's checks and tests), 4, 5 and 6 (`6-two-step-on-the-gate-and-the-sweep`) (the routes moved onto them) |
| 52, 62 | 2 (the gate's page binding), 4 and 5 (the routes moved onto it) |
| 71 | 2 (the gate's page binding) and 4 (the create route moved onto it) |
| 72 | 4 (the stop-gaps) and 6 (the source sweep, D-13) |
| 55 | 3 |
| 18 | 7 (`7-projects-list-roles-and-browser-checks`) |
| 44 | 1 (the test-build constant changes no harness file) and 7 (run alone) |

Each build spec's header and its "Deferred rows" acceptance line list exactly the rows this table gives it (review finding S3).

Rows 12, 49 and 50 were given closing lines in `deferred-work.md` on 2026-12-01, on the orchestrator's instruction with the rulings.

Counts: 75 rows (verdicts unchanged by the review; spec numbers remapped to the seven build specs). **Taken: 15**, **deferred again: 18**, **not applicable: 42**. 38 closed entries checked (final section).

Searched for: story 1.8, the gate, route classes, `appOriginOnly`, `readsSessionCookie`, `countsAsUse`, the declaration sweep, the reviewer link, `account_changed`, `not_signed_in`, `administrator_only`, stop-gap, membership, roles, actor, base version, `callObject` retries, table creation, the browser-test harness, project addresses. The file names story 1.8 at lines 144 (D-7), 201 (smaller point (a)), 209 (applied correction (3)), 590 (the create route's page binding) and 661–662 (story 1.7's rulings entry, owner story 1.8). It holds no entry on actors, `via`, rename history, revision restore or test-only routes; those come from the epics, not from this file.

| # | Entry (lines) | Summary | Verdict |
|---|---|---|---|
| 1 | `callObject` retries after a bare reset, story 1.1 (3–12) | Writes are not retried after a bare reset; the deployed proof that the version-stop reason reaches a write's caller is outstanding; story 1.7's create is a write never retried | **Taken** (constraint): add member, change role and remove member are writes called without `idempotent`, never retried after a bare reset (a retried remove after an add in between, or a retried add after a remove, would undo a later change); a server test shows a bare reset during one of them is not retried. The gate's read and the members read may be marked idempotent. Owner of the deployed proof unchanged |
| 2 | Data-format check refuses version-independent operations, story 1.1 (14–16) | An update may not reach an object whose data is not converted | **Deferred again** to story 9.4: the gate and the membership operations go through `ObjectBase.fetch`'s check like every other |
| 3 | Dev review middleware order unchecked, story 1.1 (18–20) | Swapping Vite plugin order would break dev review links unnoticed | **Deferred again**, no owner. If spec 1's test-build flag is set through `vite.config.mjs`, its builder checks by hand that `/api/reviews/` still answers in `npm run dev` |
| 4 | Two scrypt hashes at once, story 1.2 (22–26) | Now queued one at a time (D-5) | **Not applicable**: story 1.8 hashes nothing |
| 5 | `nodejs_compat` not exercised, story 1.2 (28–30) | Was to close in story 1.2 spec 2; no closing line | **Not applicable**: story 1.8 adds no host flag |
| 6 | Tables created before the format check, story 1.2 (32–36) | `CREATE TABLE` runs in the `Installation` constructor before the format check; must be fixed before Epic 9; story 1.7 added the projects table the same way | **Taken** (constraint): the membership table is created the same way and in the same place as the projects table, so Epic 9's fix moves them together; the dated line names it as one more table for that fix. Standing rule 8 applies (a changed shape re-creates test installations). Owner of the fix unchanged (Epic 9) |
| 7 | IPv6 /64 grouping for set-up, story 1.2 (38–40) | Set-up's per-address count | **Not applicable**: story 1.8 counts no addresses |
| 8 | Password trimmed vs email, story 1.2 (42–44) | Product choice for Kevin | **Not applicable** |
| 9 | Self-hosted origin behind a TLS proxy, stories 2.21/2.22 (53–55) | The origin rule could refuse every request when the Worker sees `http://` and an internal host | **Deferred again** to stories 2.21/2.22: spec 1 derives the origin rule from the class but keeps the same comparison, so it shares this limit and adds no new one |
| 10 | Self-hosted client-sent `CF-Connecting-IP` (57–60) | A client can choose its own address | **Not applicable**: story 1.8 neither counts nor shows addresses |
| 11 | Item 1 restated after story 1.2 spec 2 (74–81) | D-2: a write retried only on the version-stop reason; deployed proof outstanding | **Taken** with row 1 (same constraint) |
| 12 | CI `browser` job never run, story 1.2 spec 3 (84–88) | Kept as future work: the first CI run of the browser job | **Not applicable** (overtaken): the browser job runs in CI, sharded five ways since pull request 15 (line 517). Proposed for a closing dated line again; none was written after story 1.7 |
| 13 | Story 1.2 deployed acceptance residue (90–96) | Item 1's proof and the scrypt-overlap caveat remain as future work | **Deferred again**: story 1.8 has no deployed run planned |
| 14 | Code review 1.2: scrypt concurrency (105–107) | Now queued | **Not applicable** |
| 15 | Code review 1.2: WebKit and CI `browser` job (108–110) | Criterion 28 accepted locally | **Not applicable**, as row 12 |
| 16 | Code review 1.2: set-up wording assumes Cloudflare (111) | Reword with the self-hosted set-up code | **Not applicable**, owner stories 2.21/2.22 |
| 17 | Code review 1.2: four re-found items (112) | Pointer to entries above | **Not applicable** (covered by rows 6, 9, 10) |
| 18 | Windows path longer than about 60 characters breaks `npm run test:browser` (121–125) | Local Durable Object state path passes 260 characters; story 1.7 spec 3 ran from a path of about 73 characters without trouble | **Taken** (operational): this worktree's `site-studio` path is about 66 characters. If the browser suite's servers fail to start here, spec 7 runs from a short path rather than change `serve.mjs`; the build record notes which path was used. The limit itself stays open |
| 19 | Windows esbuild file lock (127–129) | Builds fail intermittently; retry works | **Deferred again**, no owner: retry if seen. Spec 1 makes `npm run build` run the typecheck first; a lock failure is still retried, not read as a class error |
| 20 | Unbounded email failure rows with no address (133–136) | Owner story 2.22 | **Not applicable** |
| 21 | Fail-open on a failed session read, story 1.3 D-7 amended (142–149) | Names story 1.8: after the gate, a failed read can no longer open anything server-side; the page shows "Sign-in cannot be checked" | **Taken**: spec 2's gate refuses every request on a gated class (read, draft change, person only, administrator only) without a live session `not_signed_in`, before any store runs; spec 2's gate tests show it for each gated class, and specs 4, 5 and 6's route tests show it for every existing gated route (the projects list, a project record, create, My account's routes). So a page whose session read failed can read and change nothing server-side. The page's "Sign-in cannot be checked" rule is unchanged |
| 22 | Marker count, D-2 (v) (151–155) | Owners 1.5, 1.11, 1.13, 1.17, 1.6 | **Not applicable** |
| 23 | Unknown address, D-11 (157–162) | Stories that count or show addresses | **Not applicable**: story 1.8 does neither |
| 24 | Cookie isolation by host name, D-12 (164–168) | Installations on one host name share cookies | **Not applicable**, owners 2.21 and 9.1: the gate reads the existing session cookie and adds no cookie or cookie name; memberships live in each installation's own object |
| 25 | Last use, D-4 amended; CA-19 (170–177) | Only deliberate actions count as use; `countsAsUse` is required on every non-GET session-reading declaration | **Taken** (constraint): spec 1 keeps `countsAsUse` required on every non-GET declaration whose class reads the session cookie (now derived from the class), and the build fails without it as without a class; specs 4 and 5 keeps each existing route's value unchanged (route tests for use stay green). The gate's own session lookup records no use; the test routes declare `countsAsUse` like any other |
| 26 | Clearing rules, D-2 (i)(ii) (179–182) | Sign-in count clearing | **Not applicable** |
| 27 | Hash queue, D-5 (184–190) | Every hash through one queue | **Not applicable**: no hashing |
| 28 | Sign-out idempotence, D-13 (192–197) | Sign-out with an ended or absent session always succeeds and clears the cookie | **Taken** (constraint): spec 1 does not put `signOut` in a class that needs a live session; it stays public with explicit flags (origin-checked, reads the cookie), as do the session read, sign-in, the second step (pending cookie, no session yet), the invitation read and accept, set-up and status. The existing sign-out tests (ended and absent session answer success and clear the cookie) stay green unchanged. Settled by D-3: `secondStep` is public (its comment at `shared/routes.ts` 312 is removed by spec 1) |
| 29 | Smaller points (a): only a well-formed reviewer link skips sign-in, also by hash change (199–205) | Story 1.8's reviewer-link class keeps it | **Taken**: spec 1 declares the reviewer-link class; spec 2's gate refuses every request on it (fail closed) until stories 4.10 and 4.11 build links, with a route test on the test route `testReviewerLink` (D-6). No Worker route serves reviewer links today (`server/index.ts` answers `/api/reviews` `not_available`). The browser's well-formed-link rule and its tests are unchanged |
| 30 | Smaller points (b): email comparison (199–205) | Stories 1.4, 1.10, 1.17 | **Not applicable** |
| 31 | Smaller points (c): visibility re-read (199–205) | Built in stories 1.6 and 1.7 | **Not applicable**: story 1.8 changes no session reading on the page |
| 32 | Applied corrections (1), (2), (4) (207–213) | Ticket binding, unexpired session rows, the cross-host probe | **Not applicable** |
| 33 | Applied corrections (3): declaration sweep (207–213) | Every non-GET route that reads the session cookie is `appOriginOnly`; story 1.8 replaces this with route classes and must keep the guarantee | **Taken** (constraint): spec 1 replaces `appOriginOnly` on gated routes by the class; `server-tests/signin-declarations.test.ts` still proves that every non-GET request authenticated by a session cookie is origin-checked, for every class that changes anything with a cookie and for public routes with explicit flags; its pinned list (story 1.7's `projectCreate` included) is kept, and the sweep is not loosened |
| 34 | Refusal timing test may flake (219–221) | Settle by repeated CI runs | **Deferred again**, no owner |
| 35 | Role change by the re-read untested; invite panel not closed (237–241) | Owner story 1.9 | **Deferred again** to story 1.9: story 1.8 changes project roles, not installation roles. A changed project role shows in the projects list at its next read (spec 7); no re-read of the session is involved |
| 36 | Public address recorded as `http://` (248–250) | Invitation links | **Not applicable**: spec 4 stores the invitation's sender name, not its address |
| 37 | Two deploys at once (252–254) | Epic 9 | **Not applicable** |
| 38 | Criterion 27 on a real phone (256–259) | Story 10.6 | **Not applicable** |
| 39 | `DEPLOYMENT_KEY` in the environment (261–263) | Story 2.23 | **Not applicable** |
| 40 | AD-12's sentence (265–267) | Fix at the next edit of `architecture.md` | **Deferred again**: story 1.8 edits no architecture text |
| 41 | Installation without `DEPLOYMENT_KEY` updated (269–271) | Stories 9.3/9.12 | **Not applicable** |
| 42 | README: self-hosted key supply (288–291) | Stories 2.21/2.23 | **Not applicable** |
| 43 | Operator docs for the deployment key (292–295) | Story 9.1 | **Not applicable** |
| 44 | Browser-test harness under load, `net::ERR_NO_BUFFER_SPACE` (325–334) | Owner story 10.1, or sooner any story that changes how the browser tests start their servers | **Taken** (constraint): no spec changes `playwright.config.mjs` or `serve.mjs`; spec 1's test-build flag is set for vitest only, and spec 7's check that the built Worker answers the test routes not found uses the servers the harness already starts. Spec 7 runs browser tests alone on the machine. Owner of the harness item unchanged, story 10.1 |
| 45 | Empty `role="status"`/`role="alert"` hidden with `display:none` (352–358) | Owner story 3.4 (VoiceOver half 10.6) | **Deferred again** to story 3.4: spec 7 adds no refusal message (no page receives `access_changed` before Epic 2, D-7); the role text is static |
| 46 | TLS handshake lines in browser runs (378–380) | Proposed for story 10.1 | **Deferred again** to story 10.1 |
| 47 | `two-step.mjs` tail off Windows (387–401) | Next story whose deployed run reuses its tail code | **Deferred again**, owner unchanged: story 1.8 has no deployed run planned |
| 48 | Deploy `--url` addresses (403–409) | Story 9.12 | **Not applicable** |
| 49 | My account pending labels and zero-codes line (411–417) | Taken by story 1.6 spec 6; no closing line written | **Not applicable** (done in story 1.6); proposed for a closing dated line again |
| 50 | Fresh-codes file's "Account:" line (419–426) | Taken by story 1.6 specs 4b and 6; no closing line written | **Not applicable** (done in story 1.6); proposed for a closing dated line again |
| 51 | Orphaned session after an aborted second step (429–431, 438–440) | Taken by story 1.6 specs 2a, 2b, 4b | **Not applicable** |
| 52 | Cross-tab residue (433, 441–444) | A visible tab can show one account while its requests run as another; story 1.6's routes and story 1.7's create refuse `account_changed` when the page's account differs | **Taken** (constraint): spec 2's gate decides `account_changed` from a page binding the route declares (the page's `accountId` against the session's), before any store runs; specs 4 and 5 moves every route that refuses `account_changed` today onto it, with the same refusal and route tests unchanged. A request naming another actor in its body is recorded under the signed-in account. The residue for routes that declare no binding stays as story 1.6's D-11 records |
| 53 | Unconfirmed sign-out residue, D-12 (430, 434, 445–447) | A session can stay live in the browser while the page shows the sign-in form | **Not applicable** |
| 54 | Reads by address (465–469) | Story 1.14 | **Not applicable**: the gate records no reads |
| 55 | Standing rule 1 reading for shared records (471–475) | Story 1.9 revisits for the administrator's rename | **Taken** (constraint): memberships are a shared record two administrators can change, so add, change role and remove carry a base version and are refused when it is stale (spec 3, versioned changes, with server tests). Owner of the rename reading unchanged, story 1.9. Note 2026-12-02, pull request 19 review round 1: addition is the exception, as D-10 rules. An add carries no base version; an add of an existing member is refused `member_exists`, and an add of a removed member writes its row again with the next version. Only role change and removal carry a base version. |
| 56 | `Date.now()` in workerd across awaits (479–484) | To be measured on the next deployed run | **Deferred again** to the next deployed run: membership changes decide nothing by time and record their time with one clock reading per operation; the gate's session check keeps story 1.6's idle rule as built |
| 57 | `changePassword` and `hash_identity` (497–501) | Story 1.11 | **Not applicable** |
| 58 | Date-dependence sweep not done for route and browser tests (521–525) | Owner story 10.1 | **Deferred again** to 10.1; story 1.8's new store and gate tests use a fixed time like the swept files |
| 59 | Close requests under the session-ended dialog on phones (553–558) | Story 10.6 | **Not applicable**: story 1.8 adds no modal |
| 60 | `removePendingIfEquals` not atomic across tabs (570–574) | Known limit | **Not applicable**, owner unchanged |
| 61 | `removePending` silent when storage throws (576–582) | Taken and built by story 1.7 for project data | **Not applicable** (done in story 1.7); the pending-input limit is unchanged |
| 62 | Save name sent under another account's cookie (584–590) | Declined for story 1.6; story 1.7's create carries the page's `accountId`; line 590 asks story 1.8 to keep the page binding | **Taken**: as row 52; the name route's and the create route's `account_changed` refusals are decided by the gate's declared page binding (spec 2), moved there by spec 4, with `project-routes.test.ts` "refuses a create from a page showing another account account_changed, writing nothing (D-14)" and story 1.6's name test kept green |
| 63 | Four untested branches in My account (592–596) | Story 1.6's next round, else 10.1 | **Deferred again** to story 10.1 |
| 64 | Rotated session stays live beside a new sign-in (606–610) | No owner | **Not applicable** |
| 65 | Account trigger covered by Leaflet when the stylesheet fails (612–616) | `ERR_NO_BUFFER_SPACE` under load; no owner | **Deferred again**, no owner. Noted for spec 7's tests that open a project address: the same signature under load is a machine limit, not a reason to change assertions |
| 66 | Password-change ticket stored raw (626–630) | No owner | **Not applicable** |
| 67 | 14 Codacy findings for Kevin to mark (632–636) | Owner Kevin | **Not applicable**, owner unchanged |
| 68 | `THIRD_PARTY_NOTICES.md` out of date (638–642) | No owner | **Not applicable**, owner unchanged: story 1.8 adds no dependency |
| 69 | `second-step.spec.mjs` bounds the sharded run (646–650) | Split proposed; no owner | **Deferred again**, no owner; spec 7 puts its browser tests in their own file(s) |
| 70 | No CI `concurrency` group (652–656) | No owner | **Not applicable** |
| 71 | Story 1.7 spec rulings: the create route's page binding, D-14 (660–663) | A page binding, not an actor field and not a stop-gap; story 1.8 keeps it or moves it into the gate | **Taken**: spec 2 builds the gate's page-binding check; spec 4 moves the create route's binding into the gate as a declared page binding and removes the store's own comparison, the D-14 route test staying green (same refusal, nothing written) |
| 72 | Story 1.7 spec rulings: the three D-3 stop-gap checks (660–663) | `listProjects`, `createProject` and `projectRecord` carry "stop-gap until story 1.8's gate" | **Taken**: spec 4 removes the three stop-gaps; the gate refuses `not_signed_in` and `administrator_only` instead (create stays administrator only), the list is filtered by membership, a non-member's record read is answered not found, and spec 6's source sweep test (D-13) shows no store keeps an access check |
| 73 | Prototype header fails axe contrast (683–687) | Pre-existing in `App.jsx`; no owner | **Deferred again**, no owner: story 1.8 does not change the prototype's header |
| 74 | `deploy/probe/` analysed by Codacy (691–695) | No owner | **Not applicable** |
| 75 | Account dialog closes when the prototype mounts (699–703) | Declined in pull request 18 round 1; no owner | **Deferred again**, no owner: story 1.8 does not change `ProjectPage.jsx`'s `open` branch; a non-member's project address takes the not-found branch |

## Closed entries checked

Closed or resolved, so not rows: 46–51, 62–65, 67–72, 98–101, 114–119, 215–217, 223–227, 229–231, 233–235, 243–246, 273–276, 277–279, 280–282, 283–287, 299–301, 303–306, 308–323, 336–338, 340–342, 344–346, 348–350, 360–365, 367–370, 372–376, 382–385, 454–461, 488–493, 505–510, 512–517, 529–533, 537–541, 545–549, 562–566, 600–604, 618–622, 665–670, 674–679, 705–710 (38 entries). 665–670 and 674–679 carry no "Status: closed" line; their updates say "covered" by story 1.7 spec 4. The text at 297 is a note, not an entry.

Closed entries whose rule still binds story 1.8:
- 223–227: accounts are told apart by `accountId`, never the display name; the gate's page binding compares `accountId`.
- 360–365: focus moved after an `await` is a layout effect with a focus-on-appear check; applies to any refusal alert spec 7 adds.
- 372–376: a browser test that leaves a counted failure uses `browser-tests/test-addresses.mjs` (story 1.8's tests likely leave none).
- 454–461: one deciding clock reading per store operation; applies to the membership operations.
- 505–510 and 529–533: `signedInFromPage` / `sessionApplied`, and `not_signed_in` sent to `onSessionLost`; an `access_changed` refusal is distinct from not signed in and must not open the session-ended dialog.
- 512–517: browser tests run in five shards per project; spec 7's new files are sharded with the rest.
