# Story 1.7: deferred-work intake

Every open entry of `_bmad-output/implementation-artifacts/deferred-work.md` (read in full on 2026-11-30, 630 lines), checked against story 1.7 "Projects list and creating a project". Line ranges are as read today, before this spec adds any dated lines; they move once dated lines are added. An entry with several items that need separate verdicts gets one row per item. Verdicts are proposals for the orchestrator's ruling. Each Taken row has a dated line "2026-11-30, story 1.7 spec, draft" under its entry in `deferred-work.md`; deferred-again and not-applicable rows were given none, owner unchanged. Where a Taken row goes:

| Row | Spec |
|---|---|
| 1, 6, 11, 25, 33 | 1 (`1-project-catalogue-store-and-routes`) |
| 63 | 1 (D-14) |
| 21, 52, 62 | 2 (`2-browser-project-data-owner`, module side) and 4 (`4-project-address-and-clearing`, page side); D-4 |
| 29, 31 | 3 (`3-projects-list-page`) and 4 |
| 24 | 4 |
| 18, 44 | 3 and 4 (constraints: no harness change, short path if needed, built alone) |

Rows 49 and 50 propose closing lines for work done in story 1.6, and the closed CI entries listed at the end may be closed; this spec writes no closing line (the orchestrator owns closing).

Counts: 71 rows. **Taken: 14**, **deferred again: 17**, **not applicable: 40**. 36 closed entries checked (final paragraph).

Searched for: story 1.7, CA-49, CA-22, projects, IndexedDB and browser-held project data, `physec-review-owner`, the account menu, `main.jsx` session handling, `/invite`, route declarations and sweeps, operation sweeps, refusal stop-gaps (`not_signed_in`, `administrator_only`), browser-test harness and ports, CI sharding, Codacy. The file names story 1.7 once (CA-49, lines 137). It holds no entry on the `/invite` path rule, the four operation sweeps or the refusal stop-gaps; those come from story 1.4's and 1.6's specs, not from this file.

| # | Entry (lines) | Summary | Verdict |
|---|---|---|---|
| 1 | `callObject` retries after a bare reset, story 1.1 (3–10) | Writes are not retried after a bare reset; that the version-stop reason reaches a write's caller is unproven; operations that change nothing when run twice may be retried | **Taken** (constraint): the new create-project operation is a write that is never marked idempotent and never retried after a bare reset. Duplicate names are allowed, so a retried create would silently make two projects. A server test shows a bare reset during create is not retried. The project-list read may be marked idempotent. Owner of the deployed proof unchanged |
| 2 | Data-format check refuses version-independent operations, story 1.1 (12–14) | An update may not reach an object whose data is not converted | **Deferred again** to story 9.4: story 1.7's new operations go through `ObjectBase.fetch`'s check like every other |
| 3 | Dev review middleware order unchecked, story 1.1 (16–18) | Swapping Vite plugin order would break dev review links unnoticed | **Deferred again**, no owner. If story 1.7 changes `vite.config.mjs` (for example a dev fallback for `/projects` paths), its builder checks by hand that `/api/reviews/` still answers in `npm run dev` |
| 4 | Two scrypt hashes at once, story 1.2 (20–24) | Now queued one at a time (D-5) | **Not applicable**: story 1.7 hashes nothing |
| 5 | `nodejs_compat` not exercised, story 1.2 (26–28) | Was to close in story 1.2 spec 2; no closing line | **Not applicable**: story 1.7 adds no host flag |
| 6 | Tables created before the format check, story 1.2 (30–32) | `CREATE TABLE` runs in the `Installation` constructor before the release and data-format check; must be fixed before Epic 9 | **Taken** (constraint): the new projects table is created the same way and in the same place as the existing installation tables, so Epic 9's fix moves them together; the spec names the table as one more for that fix and the dated line says so. Standing rule 8 applies (a changed shape re-creates test installations). Owner of the fix unchanged (Epic 9) |
| 7 | IPv6 /64 grouping for set-up, story 1.2 (34–36) | Set-up's per-address count | **Not applicable**: story 1.7 counts no addresses |
| 8 | Password trimmed vs email, story 1.2 (38–40) | Product choice for Kevin | **Not applicable** |
| 9 | Self-hosted origin behind a TLS proxy, stories 2.21/2.22 (49–51) | The origin rule could refuse every request when the Worker sees `http://` and an internal host | **Deferred again** to stories 2.21/2.22: the create-project route uses the same origin rule, so it shares this limit and adds no new one |
| 10 | Self-hosted client-sent `CF-Connecting-IP` (53–56) | A client can choose its own address | **Not applicable**: story 1.7 neither counts nor shows addresses |
| 11 | Item 1 restated after story 1.2 spec 2 (70–76) | D-2: a write retried only on the version-stop reason; deployed proof outstanding | **Taken** with row 1 (same constraint) |
| 12 | CI `browser` job never run, story 1.2 spec 3 (79–83) | Kept as future work: the first CI run of the browser job | **Not applicable** (overtaken): the browser job has since run in CI (lines 493, 588; sharded five ways in pull request 15). Propose a closing dated line |
| 13 | Story 1.2 deployed acceptance residue (85–91) | Item 1's proof and the scrypt-overlap caveat remain as future work | **Deferred again**: story 1.7 has no deployed run planned |
| 14 | Code review 1.2: scrypt concurrency (100–102) | Now queued | **Not applicable** |
| 15 | Code review 1.2: WebKit and CI `browser` job (103–105) | Criterion 28 accepted locally | **Not applicable**, as row 12 |
| 16 | Code review 1.2: set-up wording assumes Cloudflare (106) | Reword with the self-hosted set-up code | **Not applicable**, owner stories 2.21/2.22 |
| 17 | Code review 1.2: four re-found items (107) | Pointer to entries above | **Not applicable** (covered by rows 6, 9, 10) |
| 18 | Windows path longer than about 60 characters breaks `npm run test:browser` (116–118) | Local Durable Object state path passes 260 characters | **Taken** (operational): this worktree's `site-studio` path is about 66 characters. If the browser suite's servers fail to start here, run it from a short path (as story 1.2 did) rather than change `serve.mjs`; the build record notes which path was used |
| 19 | Windows esbuild file lock (120–122) | Builds fail intermittently; retry works | **Deferred again**, no owner: retry if seen |
| 20 | Unbounded email failure rows with no address (126–129) | Owner story 2.22 | **Not applicable** |
| 21 | Fail-open on a failed session read, story 1.3 D-7 amended (135–139) | Names story 1.7: CA-49 supersedes D-7's sentence that the local project stays for whoever signs in next; CA-49 builds on the "Sign-in cannot be checked" page and the session read's "not signed in" reply; the prototype opens only where there is no server | **Taken**: (a) CA-49's clearing is decided from a signed-in session read naming a different `accountId` than the one that last held this browser's project data; a failed read ("cannot be checked") neither clears nor opens `/projects` or `/projects/<id>`; (b) `/projects/<id>` opens the prototype only for a signed-in session (or where no server exists, the Sites package, where CA-49 does not apply); (c) tests: a different account signing in clears the IndexedDB draft and `physec-review-owner:*` keys before the app shows; the same account signing in again keeps them; a failed read clears nothing |
| 22 | Marker count, D-2 (v) (141–145) | Owners 1.5, 1.11, 1.13, 1.17, 1.6 | **Not applicable** |
| 23 | Unknown address, D-11 (147–152) | Stories that count or show addresses | **Not applicable**: story 1.7 does neither |
| 24 | Cookie isolation by host name, D-12 (154–157) | Installations on one host with different ports share cookies; the two-port test must be named for what it proves | **Taken** (constraint): "two installations share no project" is shown by the server-side catalogue (each installation object has its own table). If the test runs two installations on two ports of one host, it is named for what it proves (no project of one appears in the other's list or opens by its address there), not as cookie isolation; the spec states that isolation of browser-held data between installations on one host name is by origin (port), as D-12 says |
| 25 | Last use, D-4 amended; CA-19 (159–164) | Only deliberate actions count as use; `countsAsUse` is required on every non-GET session-reading declaration (story 1.6 spec 4a) | **Taken**: the create-project POST declares `countsAsUse` (true: a deliberate action); the project-list GET records no use; the projects page's own load and the project page's opening send no use ping beyond what story 1.6 spec 7b's rules already send. A route test shows the create records use and the list does not |
| 26 | Clearing rules, D-2 (i)(ii) (166–169) | Sign-in count clearing | **Not applicable** |
| 27 | Hash queue, D-5 (171–177) | Every hash through one queue | **Not applicable**: no hashing |
| 28 | Sign-out idempotence, CA-48 (179–184) | Built in 1.3 and 1.6 | **Not applicable**: CA-49 clears at a different account's sign-in, not at sign-out; CA-48's pending-input warning is unchanged |
| 29 | Smaller points (a): only a well-formed reviewer link skips sign-in, also by hash change (186–190) | Story 1.8's reviewer-link class keeps it | **Taken** (constraint): the new path handling in `main.jsx` (`/projects`, `/projects/<id>`, the single-project redirect of CA-22) keeps the reviewer-link rule unchanged: a well-formed `#review=` hash still skips sign-in and is not redirected to `/projects`; the existing reviewer-link browser tests stay green. The route class itself stays story 1.8's |
| 30 | Smaller points (b): email comparison (186–190) | Stories 1.4, 1.10, 1.17 | **Not applicable** |
| 31 | Smaller points (c): visibility re-read (186–190) | An open tab re-reads the session when shown; must not count as use | **Taken**: when the visibility re-read (or story 1.6 spec 7b's cross-tab message) finds another `accountId`, CA-49's clearing runs before the reloaded app shows anything; the re-read still sends no use. Browser test with two accounts in two tabs |
| 32 | Applied corrections (1), (2), (4) (192–196) | Ticket binding, unexpired session rows, the cross-host probe | **Not applicable** |
| 33 | Applied corrections (3): declaration sweep (192–196) | Every non-GET route that reads the session cookie is `appOriginOnly`; story 1.8 replaces this with route classes and must keep the guarantee | **Taken** (constraint): the new create-project route is declared in `shared/routes.ts` as `appOriginOnly` with `countsAsUse`, and passes the existing declaration sweep unchanged; the sweep is not loosened for it |
| 34 | Refusal timing test may flake (202–204) | Settle by repeated CI runs | **Deferred again**, no owner |
| 35 | Role change by the re-read untested; invite panel not closed (220–224) | Owner story 1.9 | **Deferred again** to story 1.9, unreachable in 1.7 (no role changes). The dated line adds that story 1.9's re-read test should also cover the projects list's "Create project" control appearing and going with the role |
| 36 | Public address recorded as `http://` (231–233) | Invitation links | **Not applicable**: project addresses are relative paths |
| 37 | Two deploys at once (235–237) | Epic 9 | **Not applicable** |
| 38 | Criterion 27 on a real phone (239–242) | Story 10.6 | **Not applicable** |
| 39 | `DEPLOYMENT_KEY` in the environment (244–246) | Story 2.23 | **Not applicable** |
| 40 | AD-12's sentence (248–250) | Fix at the next edit of `architecture.md` | **Deferred again**: story 1.7 edits no architecture text |
| 41 | Installation without `DEPLOYMENT_KEY` updated (252–254) | Stories 9.3/9.12 | **Not applicable** |
| 42 | README: self-hosted key supply (271–274) | Stories 2.21/2.23 | **Not applicable** |
| 43 | Operator docs for the deployment key (275–278) | Story 9.1 | **Not applicable** |
| 44 | Browser-test harness under load, `net::ERR_NO_BUFFER_SPACE` (308–315) | Owner story 10.1, or sooner any story that changes how the browser tests start their servers | **Taken** (constraint): story 1.7 does not change `browser-tests/playwright.config.mjs` or `browser-tests/serve.mjs` (the two-installation test uses servers the harness already starts); if the spec finds it must, it takes this entry. Its browser specs are built one at a time because of the fixed ports. Otherwise **deferred again** to 10.1 |
| 45 | Empty `role="status"`/`role="alert"` hidden with `display:none` (333–339) | Owner story 3.4 (VoiceOver half 10.6) | **Deferred again** to story 3.4: the projects list's messages (empty list, create refusal) use the existing pattern so one fix covers every page |
| 46 | TLS handshake lines in browser runs (359–361) | Proposed for story 10.1 | **Deferred again** to story 10.1 |
| 47 | `two-step.mjs` tail off Windows (368–382) | Next story whose deployed run reuses its tail code | **Deferred again**, owner unchanged: story 1.7 has no deployed run planned |
| 48 | Deploy `--url` addresses (384–390) | Story 9.12 | **Not applicable** |
| 49 | My account pending labels and zero-codes line (392–398) | Taken by story 1.6 spec 6; no closing line written | **Not applicable** (done in story 1.6); propose a closing dated line |
| 50 | Fresh-codes file's "Account:" line (400–407) | Taken by story 1.6 specs 4b and 6; no closing line written | **Not applicable** (done in story 1.6); propose a closing dated line |
| 51 | Orphaned session after an aborted second step (409–413, 419–421) | Taken by story 1.6 specs 2a, 2b, 4b | **Not applicable** |
| 52 | Cross-tab residue (414, 422–423) | A visible tab can show one account while its requests run as another; story 1.6 spec 7b's `BroadcastChannel` narrows the window, does not remove it (D-11) | **Taken**: a stale tab still showing account A's project page (prototype with its IndexedDB autosave) after B signed in elsewhere in the browser could write A's draft back into IndexedDB after CA-49 cleared it. The spec decides and tests how this is prevented (for example: the clearing runs in the tab that signs in, the other tabs reload on 7b's message or the visibility re-read, and the prototype's save checks the account the data belongs to before writing), or records the residue as a stated limit of CA-49 |
| 53 | Unconfirmed sign-out residue, D-12 (411, 415, 424–426) | A session can stay live in the browser while the page shows the sign-in form | **Not applicable**: CA-49 keys on the account of the completed sign-in; a reload as the same account keeps that account's data, as it should |
| 54 | Reads by address (444–448) | Story 1.14 | **Not applicable** |
| 55 | Standing rule 1 reading for shared records (450–454) | Story 1.9 revisits for the administrator's rename | **Not applicable**, owner unchanged: story 1.7 creates projects but edits no shared field (no project rename), so no base version is needed; the spec says so |
| 56 | `Date.now()` in workerd across awaits (458–463) | To be measured on the next deployed run (story 1.18 unless earlier) | **Deferred again** to the next deployed run: create-project decides nothing by time; it records its creation time with one clock reading per operation (story 1.6 D-15's pattern) |
| 57 | `changePassword` and `hash_identity` (476–480) | Story 1.11 | **Not applicable** |
| 58 | CI browser job 30-minute limit (491–495) | Owner story 10.1 | **Deferred again** to 10.1; probably overtaken by the five-way sharding (commit 8943156). The orchestrator records story 1.7's pull request's shard durations and may close it |
| 59 | Date-dependence sweep not done for route and browser tests (499–503) | Owner story 10.1 | **Deferred again** to 10.1; story 1.7's new store tests use a fixed time like the twelve swept files |
| 60 | Close requests under the session-ended dialog on phones (531–536) | Story 10.6 | **Not applicable**: story 1.7 adds no modal over the prototype |
| 61 | `removePendingIfEquals` not atomic across tabs (548–552) | Known limit; revisit if pending input grows beyond the display name | **Not applicable**, unless the spec keeps the create form's project name as pending input (CA-20); then it revisits this limit |
| 62 | `removePending` silent when storage throws (554–558) | Known limit: storage that throws gives no warning | **Taken** (decision): CA-49's clearing (IndexedDB delete, `localStorage.removeItem` of `physec-review-owner:*`) can fail the same way. Unlike a pending name, leaving one account's project data for another is a privacy failure, so the spec decides what happens when clearing fails (for example the project page does not open the old data and says it could not be cleared) and tests it with a throwing stub, rather than inheriting "no warning" |
| 63 | Save name sent under another account's cookie (560–564) | Declined; the route refuses `account_changed` and stores nothing | **Taken** (decision): the same two-tab case for "Create project" would record the other account as creator of a project typed in a tab still showing the first account. The spec decides whether the create route takes the page's `accountId` and refuses `account_changed`, as story 1.6's account-changing routes do (D-8), and tests it, or records why not |
| 64 | Four untested branches in My account (566–570) | Story 1.6's next round, else 10.1 | **Deferred again** to story 10.1 |
| 65 | Rotated session stays live beside a new sign-in (580–584) | No owner | **Not applicable** |
| 66 | Account trigger covered by Leaflet when the stylesheet fails (586–590) | `ERR_NO_BUFFER_SPACE` under load; no owner; a fail-fast fixture is suggested | **Deferred again**, no owner. Noted for story 1.7's tests that open the account menu (the new "Projects" item) over the project page's map: the same signature under load is a machine limit, not a reason to change assertions |
| 67 | Password-change ticket stored raw (600–604) | No owner | **Not applicable** |
| 68 | 14 Codacy findings for Kevin to mark (606–610) | Owner Kevin | **Not applicable**, owner unchanged; story 1.7 adds no new pattern of these kinds where an equivalent exists |
| 69 | `THIRD_PARTY_NOTICES.md` out of date (612–616) | No owner | **Not applicable**, unless story 1.7 adds a runtime dependency; then its notice row is added |
| 70 | `second-step.spec.mjs` bounds the sharded run (620–624) | Split proposed; no owner | **Deferred again**, no owner; story 1.7 puts its browser tests in their own new file(s) rather than growing the largest file |
| 71 | No CI `concurrency` group (626–630) | No owner | **Not applicable** |

## Closed entries checked

Closed or resolved, so not rows: 42–47, 58–61, 63–68, 93–96, 109–114, 198–200, 206–210, 212–214, 216–218, 226–229, 256–259, 260–262, 263–265, 266–270, 282–284, 286–289, 291–306, 317–319, 321–323, 325–327, 329–331, 341–346, 348–351, 353–357, 363–366, 433–440, 467–472, 484–489, 507–511, 515–519, 523–527, 540–544, 574–578, 592–596 (36 entries). The text at 280 is a note, not an entry.

Closed entries whose rule still binds story 1.7:
- 206–210: `<App>` is keyed on `accountId` and the re-read compares it; CA-49 compares `accountId`, never the display name.
- 341–346: focus moved after an `await` is a layout effect with a focus-on-appear check (`watchFocusOnAppear`); applies to the projects list's create form, its refusal alert and the new project's appearance.
- 353–357: a browser test that leaves a counted failure uses `browser-tests/test-addresses.mjs` (story 1.7's tests likely leave none).
- 433–440: one deciding clock reading per store operation.
- 484–489 and 515–519: `main.jsx`'s `signedInFromPage` / `sessionApplied` rule and the not-deferred full-page reads; CA-49's clearing and the CA-22 redirect hook into these paths without adding a second unguarded session read.
