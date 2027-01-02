# Deferred work

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-run-the-app-on-cloudflare/tickets/story-run-the-app-on-cloudflare-with-a-portable-server-core-plan.md`
  summary: `callObject` retries after any `durableObjectReset` error, which could run a write operation twice if the first attempt committed before the object reset for a reason other than a version stop.
  evidence: Unverified (maybe-false, medium if true). Every operation in story 1.1 is a read. Settle it with the first write operation (story 1.2): check on a deployed Cloudflare test installation whether the abort reason containing `site-studio:version-stop` reaches the caller, and if it does, retry only on that reason or only for idempotent operations.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): still open. `site-studio:version-stop` appeared in no `wrangler tail` log, but no build with a different temporary release was deployed, so no version stop was triggered and the check did not exercise it. Writes are never retried after a bare reset, so the failure mode is safe.
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): narrowed (partly shown). A build with release 0.0.1 and then one with 0.0.0 were deployed to `site-studio-test` under `wrangler tail` with `GET /api/v1/status` every 200 ms: the old object raised `site-studio:version-stop` with its reason (`release 0.0.1 called by 0.0.0`, one tail entry at 17:39:42), and every reply stayed 200 (no 503); the first 0.0.0 reply took 1,467 ms, consistent with a retry. This does not show that the caller's caught error carries the reason, because `/status` is a read and reads are retried after any reset (D-2 as amended). Still open, narrowed: to prove the write rule, a write path (or a temporary diagnostic in `callObject`) must show the caught error's message in the Worker during a version stop. Fails safe meanwhile (writes are not retried otherwise).
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): still open; inconclusive. Two runs on a temporary `site-studio-test-d` (releases 0.0.1 then 0.0.0) with a status loop and a wrong-code `POST /api/v1/setup` loop: in run 2 the one version stop (18:33:28) met a status read, and in run 1 the stop entry was not in the sampled tail (`version_refused` for 30 s from 18:24:42 places it at about 18:24:41). No stop met a write, so the write rule is still unproven. Fail-safe shown: no set-up write ended in 500; writes in the update window got 503 `updating` with `Retry-After: 5` (`version_refused` on `setupAttempt`) or a normal reply. A read's recovery does not show that the reason reaches the caller (reads are retried after any reset); Kevin's report concluded otherwise, corrected in spec 4. Possible next step: a write-only loop during the redeploy, so the first new-release call to the old object is a `setupAttempt`.
  update (2026-11-20, Kevin's decision D-11, story 1.2): accepted by Kevin as unproven but fail-safe for story 1.2's definition of done; no further deployed check is planned. Kept as future work: showing on a deployed installation that a write's caller receives the version-stop reason.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 36): not applicable, owner unchanged. Story 1.6's one write retried after a bare reset is recordUse, which only moves a time forward (MAX), so running it twice changes nothing; every account change stays never retried.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 1): taken as a constraint by story 1.7 spec 1: the create-project write is never retried after a bare reset (duplicate names are allowed, so a retry would make two projects); the two project reads are retried once. Owner of the deployed proof unchanged.
  update (2026-11-30, story 1.7 spec 1, built): `createProject` is called without `idempotent`; `project-routes.test.ts` "on createProject is not retried: one call, the error reaches the client, and one project exists" and the two read-retry tests. Deployed proof still outstanding, owner unchanged.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 1): taken by story 1.8 specs 2 and 3 (awaiting the orchestrator): the membership add, role change and remove are writes never retried after a bare reset; the gate's `admit` read and the members read are retried once. Owner of the deployed proof unchanged.
  update (2026-12-01, story 1.8 spec 3, built): `addProjectMember`, `changeProjectMemberRole` and `removeProjectMember` are called without `idempotent`, `projectMembers` with it; `membership-routes.test.ts` "a bare reset" tests (one call and one row state for each change, two calls for the read). Deployed proof still outstanding, owner unchanged.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B1): taken by story 1.9 specs 1 and 2 as a constraint: `accountRole`, `accountDeactivate` and `accountReactivate` are writes called without `idempotent`, never retried after a bare reset, each with a "bare reset is not retried" test; the accounts read is retried once. Owner of the deployed proof unchanged.
  update (2026-12-02, story 1.9 spec 1, built): `changeAccountRole` is called without `idempotent`, `listAccounts` with it; `account-admin-routes.test.ts` "on changeAccountRole is not retried: one call, the error reaches the client, and the role changed once" and "on listAccounts is retried once and the read answers". Deactivate and reactivate are spec 2's. Deployed proof still outstanding, owner unchanged.
  update (2026-12-02, story 1.9 spec 2, built): `deactivateAccount` and `reactivateAccount` are called without `idempotent`; `account-admin-routes.test.ts` "on deactivateAccount is not retried: one call, the error reaches the client, and the state changed once" and "on reactivateAccount is not retried: …". Deployed proof still outstanding, owner unchanged.
  update (2026-12-24, story 12.1, story 1, built): corrected and closed as a fault. The reasoning above, that a version stop comes before anything is written, holds only for the call that caused the stop. A call of the object's own release that is being served when another release's call stops the object receives the same reason and may have saved its change, so retrying on the reason alone could make a change twice. `callObject` now sends a change again only when the object refused it or the reason names the call's own release as the caller; otherwise it answers `may_have_been_saved`, also after a bare reset or any other failure. Three changes leave the same result when made twice (ending a session, recording a use, recording a project's last activity) and are sent once more after any stop. Each operation is declared in `server/objects/operations.ts`. Shown by `interrupted-changes.test.ts`, with two releases and the real object, for seven changes with 26 interruptions each, and once each for nine more. The deployed proof that the reason reaches the caller is still not made. It decides only whether a change whose own call stopped the object is sent again by itself, no longer whether a reply is true.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-run-the-app-on-cloudflare/tickets/story-run-the-app-on-cloudflare-with-a-portable-server-core-plan.md`
  summary: The data-format check in `ObjectBase.fetch` refuses every operation, including version-independent ones, so an update may have no way to reach an object whose data is not yet converted.
  evidence: Unverified (maybe-false, medium if true). Whether an exemption is needed depends on how story 9.4 (published numbering) has the update call the conversion runner; decide it there.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-run-the-app-on-cloudflare/tickets/story-run-the-app-on-cloudflare-with-a-portable-server-core-plan.md`
  summary: Nothing checks that the local review middleware still answers `/api/reviews/` before the Worker in `npm run dev`; swapping the plugin order in `vite.config.mjs` would break development review links unnoticed.
  evidence: Real but development-only. It needs a dev-server test harness the repository does not have; until then, check by hand after any change to the Vite plugins.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: Two set-up requests carrying the right code at the same moment could run two scrypt hashes (128 MiB each) in one Worker isolate, above Cloudflare's 128 MB memory limit.
  evidence: Unverified (maybe-false, medium if true). R9 ran one hash at a time. Settle it in story 1.2 spec 4 by sending two concurrent set-up requests with the right code to a deployed test installation and checking that neither fails for memory; if one does, serialise hashing (for example, one hash at a time per isolate) before the first release.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): narrowed. Two simultaneous correct set-ups on `site-studio-test-b` both hashed (529 ms and 742 ms) with no exceeded-memory or other error, every outcome `ok`. The logs do not show directly that the two hashes overlapped, so two hashes at once in one isolate is not proven.
  update (2026-11-20 local, story 1.3 spec 4): no longer reachable as described. Since story 1.3 spec 1, every hash in an isolate goes through the one-at-a-time queue (D-5). On Cloudflare, bursts of 25 sign-ins (five real checks each) ran with no platform error. They ran through the queue, so they say nothing about two hashes at once without it.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: The self-hosted `nodejs_compat` flag is not yet exercised, because the built Worker bundle imports nothing from `node:crypto` until the set-up routes use `server/auth/`.
  evidence: Real but low: `host-config-flags.test.ts` checks only that both configs name the same flags. It closes in story 1.2 spec 2, when the entry imports `server/auth/` and `npm run smoke:selfhost` must load a bundle that needs the flag; confirm the smoke test still passes then.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: `SetupStore`'s CREATE TABLE statements, like the META table's, run in the `Installation` constructor, before `ObjectBase.fetch` checks the release and the data format, so an older build reaching newer data would still create tables in it.
  evidence: Real but harmless before the first release (standing rule 8: a changed shape re-creates test installations). Must be fixed before Epic 9's updates: create the set-up tables only after the format check passes, or under the conversion runner.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 6): taken as a constraint by story 1.7 spec 1: the projects table is created beside the existing tables, in the same way, so Epic 9's fix moves them together. Owner unchanged.
  update (2026-11-30, story 1.7 spec 1, built): `server/installation/projectStore.ts` creates `projects` with `CREATE TABLE IF NOT EXISTS` in its constructor, composed in the `Installation` constructor beside the other stores; one more table for Epic 9's fix.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 6): taken by story 1.8 spec 2: the `project_members` table is created beside `projects`, the same way and place, so Epic 9's fix moves it too; spec 4 adds two columns to `invitations` under standing rule 8 (re-create, no conversion).
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B4): taken by story 1.9 specs 1 and 2 as a constraint: `users.version` (spec 1), `invitations.cancelled_at` and the new `sessions_deactivated` table (spec 2) are created the same way and beside the tables they belong to, so Epic 9's fix moves them together. Owner unchanged, Epic 9.
  update (2026-12-02, story 1.9 spec 1, built): `users.version INTEGER NOT NULL DEFAULT 1` is a column of the `users` table in `setupStore.ts`'s schema, created with it; `account-admin-store.test.ts` "users.version is created with the users table, NOT NULL with 1 for a new account (deferred row B4)". No conversion (standing rule 8). Owner unchanged, Epic 9.
  update (2026-12-02, story 1.9 spec 2, built): `invitations.cancelled_at` is a nullable column of the `invitations` table in `invitationStore.ts`'s schema, and `sessions_deactivated` (with its indexes on `until` and `user_id`) is created in `signInStore.ts`'s schema beside the session tables and listed in `SIGNIN_TABLES`; `account-deactivation.test.ts` "is created with the session tables, listed among them, with its indexes on until and user_id". No conversion (standing rule 8). Owner unchanged, Epic 9.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: The per-address wrong-code count keys on the address string the Worker passes, so an IPv6 client that rotates within its /64 gets a fresh count for every address.
  evidence: Real; the object cannot fix it because it only sees the string. Story 1.2 spec 2 must pass IPv6 addresses grouped by their /64 prefix (and IPv4 addresses whole) as the `address` of `setupAttempt`.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: The email is trimmed before the password-not-equal-to-email check but the password is not, so a password of " a@b.c " (with spaces) passes for the email "a@b.c".
  evidence: Follows D-4's wording (passwords are taken as typed; the comparison ignores only letter case). Flag for Kevin: whether the comparison should also ignore surrounding spaces on the password side is a product choice.
  ruling: 2026-12-04 (Claude, accepted on Kevin's instruction): the comparison is to ignore spaces around the password as well; the password is still stored and checked as typed. A small fix after story 1.10 is merged, Jira SCRUM-312, which also rewords "the account's unused invitations" in the deactivation and demotion confirmations (pull request 20 review, triage item 12). Options weighed in `accepted-limits.md`, "Rulings of 2026-12-04".
  update (2026-12-04, SCRUM-312, `_bmad-output/backlog/story-scrum-312-small-fixes-plan.md`): built. `passwordEqualsEmail` in `shared/setup.ts`, the one comparison used by set-up, accepting an invitation, changing a password and the three pages' checks, now also ignores spaces around the password; a spaced password that is not the email is still stored and checked as typed. Tests: `server-tests/setup-rules.test.ts` "ignores spaces around the password when comparing it with the email, …"; one each in `setup-routes.test.ts`, `invitation-routes.test.ts` and `account-change-routes.test.ts`; one case each in the page-rule tests. The rewording: the phrase was not in the deactivation and demotion confirmations, which already say "invitations they sent stop working" and are unchanged, but in the `accountRole` and `accountDeactivate` route summaries, now "the invitations the account sent that have not been accepted" (story 1.9's `wording.md`). Status: closed (2026-12-04).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-data-rules-and-storage-plan.md`
  summary: During a deploy, Worker copies running the old and the new set-up code may alternate their fingerprints at the installation object, each change resetting the wrong-code counts and the tickets, and the old code keeps working briefly through the old copies.
  evidence: Real but bounded to the minutes after a deploy (experiment R11: old code keeps running for minutes). Settle in story 1.2 spec 2 (for example, the object keeps the newest fingerprint by deploy time and refuses an older one) and check on a deployed installation in spec 4.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): still open: check 11 (fingerprints alternating during a deploy) was not run.
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): closed as not observed on 2026-11-20. A wrong-code loop (one request a second, 360 in all) across a redeploy of `site-studio-test-c` from code C1 to C2 got no 409 `setup_code_replaced`: no old copy answered (window 0 in this run). The counts reset once, 0.3 s after the deploy finished, on C2's fingerprint, and the waits ran 60, 120, 240 s. The refusal path itself is covered by server tests only; one run does not show that alternation never happens.
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): D-7's refusal observed on Cloudflare. Across two redeploys of `site-studio-test-d`, 409 `setup_code_replaced` answered 2 requests in each run, 2–10 s after the deploy command finished: copies still holding the earlier code answered, and were refused without touching counts. The 403 totals (12 and 11) match one count reset per run; the 403 times were not reported, so that is consistent, not shown. Stays closed: the window (about 2–10 s here) is within the "about a minute" the deploy command prints.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-routes-retry-and-deploy-command-plan.md`
  summary: Self-hosted, behind a web server that terminates TLS, the Worker may see `http://` and an internal host while the set-up page sends `Origin: https://<public address>`, so the origin rule (standing rule 13) would refuse every set-up and the recorded public address would be wrong.
  evidence: Unverified (maybe-false, medium if true). The set-up route compares `Origin` with the request URL's origin and records that origin (CA-57). Settle in stories 2.21/2.22: either the web server forwards the public host and scheme so the Worker's request URL is the public one, or the Worker takes them from a configured proxy only.
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): closed for the bundled web server: it sends the host name, the port and the scheme from its own settings, and set-up records the https address with its port (tested by `npm run smoke:selfhost-image -- https`). Stays open for an operator's own proxy (2.22).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-routes-retry-and-deploy-command-plan.md`
  summary: Self-hosted, a client can send its own `CF-Connecting-IP` header, and rotating it gives a fresh per-address wrong-code count for each value.
  evidence: Real if the bundled web server passes the header through. On Cloudflare the header is set by Cloudflare. The installation-wide cap of 100 per hour still holds, and self-hosted set-up is refused until story 2.21 issues a code. Stories 2.21/2.22 must make the web server set or strip the header (or add the configured-proxy rule).
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 34): deferred again to stories 2.21 and 2.22, owner unchanged. Story 1.6 adds a second place the address is shown: My account's session list (in canonical form). Until 2.21 and 2.22 make the web server set or strip the header, a self-hosted client can choose the address its session lists; the limit is recorded in story 1.6's D-4.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): overtaken by story 1.19 (D-11): self-hosted, the address is the connection's own, or a listed proxy's word, and the header is not read; only a configuration whose `TRUSTED_PROXIES` line was deleted still believes it, and logs `trusted_proxies_missing` (`clientAddress` in `site-studio/server/api/clientAddress.ts`; `server-tests/client-address.test.ts`; `npm run smoke:selfhost-address`). Status: closed (2026-12-25).
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): the bundled web server drops the header too.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-routes-retry-and-deploy-command-plan.md`
  summary: The deploy command's own wiring (Wrangler's output file, `wrangler secret put SETUP_CODE --name <worker>` with the code on standard input, the `--url` option) runs in no automated test.
  evidence: Real but low: only `runDeploy` and its helpers are unit-tested with Wrangler and the network stubbed, as spec 2 required. Story 1.2 spec 4 runs the command against the test account; check there that a first deploy prints a code, a redeploy with no users prints a new one, and a redeploy with an administrator prints none.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): resolved. `--name site-studio-test` and `--name site-studio-test-b` deployed to those Workers; the first deploy issued a code and put the secret (exit 0), each redeploy with no users issued a new code, and the redeploy after set-up printed "Set-up is already complete, so no set-up code was issued" (exit 0).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-routes-retry-and-deploy-command-plan.md`
  summary: Item (d) above (old and new code fingerprints alternating during a deploy) stays open after spec 2.
  evidence: Not cheap at the routes: "keep the newest fingerprint" needs a deploy time beside the secret, and a Cloudflare rollback restores the older secret (AD-21), which would then block set-up until the next deploy. Spec 4 should measure how long old copies keep answering after a deploy and whether the old code is refused at once; decide then whether the bounded window needs handling.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): still open: the window was not measured (check 11 not run).
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): closed as not observed on 2026-11-20: see item (d)'s update (window 0 in one run; `setup_code_replaced` covered by server tests only). Revisit only if a later deploy shows old copies answering.
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): old copies did answer (409 `setup_code_replaced`, 2 per run, 2–10 s after the redeploy), and D-7 refused them as designed; see item (d)'s update. No change needed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-routes-retry-and-deploy-command-plan.md`
  summary: Item 1 above (`callObject` retrying after any reset) is now handled as D-2 says: a write is retried only when the error carries the version-stop reason; a bare reset retries only calls marked idempotent. What remains is the deployed check that the reason reaches the caller on Cloudflare.
  evidence: In the local runtime the reason does reach the caller (`server-tests/call-retry.test.ts`). If spec 4 finds that Cloudflare drops it, writes are never retried and a version stop during a set-up request answers `internal_error`; the installer then tries again.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): still open: see item 1's update; the reason was not seen because no version stop was triggered.
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): narrowed: see item 1's update. The reason is raised and logged on Cloudflare and a read recovers; that the caller's caught error carries it, which the write rule needs, is still unshown.
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): still open: see item 1's update (inconclusive for writes; fail-safe outcome shown, no 500).
  update (2026-11-20, Kevin's decision D-11, story 1.2): accepted by Kevin as fail-safe; see item 1's update. Kept as future work.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 11): taken with row 1 by story 1.7 spec 1 (the same constraint).
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 11): taken with row 1 by story 1.8 specs 2 and 3.
  update (2026-12-01, story 1.8 spec 3, built): as row 1's update of the same day.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B2): taken with the entry at the top of this file by story 1.9 specs 1 and 2 (the three account changes never retried after a bare reset). Owner unchanged.
  update (2026-12-02, story 1.9 spec 1, built): as the top entry's update of the same day.
  update (2026-12-02, story 1.9 spec 2, built): as the top entry's update of the same day.

  update (2026-12-24, story 12.1, story 1, built): the rule above no longer holds; see the update of this date in the first entry of this file. The reason alone does not make a change safe to send again, the `idempotent` mark is replaced by the declarations in `server/objects/operations.ts`, and a change whose reply is lost answers `may_have_been_saved`, not `internal_error`. For a set-up request, a stop while the attempt is counted answers "updating", and a stop while the administrator is created answers that it may have been saved. The deployed check that the reason reaches the caller is still not made; it no longer decides whether a reply is true.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-playwright-and-the-set-up-page-plan.md`
  summary: The new `browser` CI job, and with it the `webkit-iphone` Playwright project, has not run yet; the Chromium project passed locally, but the job's browser install, the WebKit run and the trace upload are unverified until the branch is pushed.
  evidence: Unverified (medium if it fails). This session has no WebKit browser and may not push. Check the first CI run of `story/1.2`: the `browser` job should pass both projects, and a failing run should upload `playwright-traces`.
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): narrowed to CI. `npm run test:browser` passed on Kevin's workstation at `aaa0ab8`: 34 passed, `chromium` 17/17 and `webkit-iphone` 17/17. The CI `browser` job (browser install, run on push and pull request, `playwright-traces` upload) is still unrun (CI minutes exhausted).
  update (2026-11-20, Kevin's decision D-11, story 1.2): accepted by Kevin on the local pass (chromium 17/17, webkit-iphone 17/17 at `aaa0ab8`); the CI job stays not run. Kept as future work: check the first CI run when Actions minutes are available.
  Status: closed (2026-12-01, story 1.8 spec rulings, deferred-intake.md row 12): overtaken; the `browser` CI job, `webkit-iphone` included, runs in CI and is sharded five ways per project since pull request 15 (the CI speed-up entry below).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: Story 1.2's deployed acceptance (spec 4 checks 1–11: CAP-1, CAP-2, CAP-4, CAP-7, CAP-8, CAP-9, CAP-10, the D-2 reason check, two scrypt hashes at once, the plan and item (d)) has not run, so the deployed-check items above (item 1, the scrypt-memory item, item (d) and the deploy-command wiring item) all stay open.
  evidence: Real. From the cloud session of 2026-11-20 no deployment reached Cloudflare: the proxy's injected API token most likely overwrites Wrangler's asset-upload token (every `workers/assets/upload` call answered 401), and the `site-studio-test*.physec-site-studio.workers.dev` hosts are not allowed. Run the checks from Kevin's workstation (`npm run deploy:cloudflare -- --name site-studio-test`, then `-- --name site-studio-test-b`), or from a session whose network allows those hosts and does not inject into the asset upload; the spec lists what to run.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): narrowed. Checks 1–7, 9 and 10 ran from Kevin's workstation and passed (9 with the overlap caveat); check 8 (D-2) did not exercise a version stop and check 11 (item (d)) was not run. The deploy-command wiring item is resolved and the scrypt-memory item narrowed; item 1 and item (d) stay open.
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): narrowed further. HSTS (D-8) shown deployed; check 8 re-run with two releases: partly shown (item 1 narrowed to the write rule); check 11 run: no old copy observed, item (d) closed as not observed. What stays open here: item 1 (narrowed) and the scrypt-overlap caveat.
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): check 8 re-run twice: inconclusive for writes (the stop met a status read); D-7's refusal observed deployed. What stays open here: item 1 (narrowed) and the scrypt-overlap caveat.
  update (2026-11-20, Kevin's decision D-11, story 1.2): item 1 accepted as fail-safe; criterion 22's "across Worker copies" accepted as true by design. Story 1.2's definition of done is met with these and criterion 28 accepted; item 1's proof and the scrypt-overlap caveat stay as future work.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: Whether the "PhySec Site Studio" test account is on Workers Paid is still unconfirmed.
  evidence: Unverified. The session's token gets `Authentication error` from the subscriptions and billing endpoints; `usage_model: standard` and SQLite Durable Objects exist on the free plan too. Check the dashboard (Workers & Pages, Plans), or infer it from a deployed set-up: a free-plan Worker's CPU limit would likely stop a 128 MiB scrypt hash.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): resolved. The dashboard shows Workers Paid ($5/month + usage).

## Deferred from: code review of story 1.2 (2026-11-20)

- Not verified: two concurrent correct-code set-up requests each running a 128 MiB scrypt hash, or a hash that fails, against the 128 MB Worker memory limit. Until spec 4's deployed check 9 runs, such a failure surfaces as a 500 (`internal_error`) after the attempt was already counted.
  Update (2026-11-20, deployed checks from Kevin's workstation): narrowed. Check 9 ran: two correct-code requests on `site-studio-test-b` both hashed with no memory or other error; the logs do not show that the hashes overlapped.
  Update (2026-11-20 local, story 1.3 spec 4): hashes are now queued one at a time per isolate (story 1.3's D-5). Set-up's hash meeting a full queue answers `signin_busy`, not a 500. See the entry above.
- The WebKit (iPhone) browser project and the CI `browser` job have never run (CI minutes exhausted on 2026-11-20; WebKit not installed in the cloud session). Criterion 28 and the WebKit side of criteria 2–4, 9, 18 and 25–27 remain "not run".
  Update (2026-11-20, second workstation run): WebKit resolved locally: `webkit-iphone` 17/17 (and `chromium` 17/17) on Kevin's workstation at `aaa0ab8`. Only the CI `browser` job (criterion 28) remains unrun.
  update (2026-11-20, Kevin's decision D-11, story 1.2): criterion 28 accepted by Kevin on the local pass for story 1.2's definition of done. Kept as future work: the first CI run of the `browser` job.
- The set-up page and its refusal wording assume a Cloudflare deployment ("Shown once at the end of the Cloudflare deployment", "deploy again to get a fresh set-up code"), which is wrong for a self-hosted installation; reword in stories 2.21/2.22 with the self-hosted set-up code.
  update (2026-12-31, story 2.21 part 1; Claude, accepted on the product owner's instruction): done for both hosts: the page and its refusals say "deployed or started" and name no host. Story 2.21 part 4 has the manual, whose chapter 3 still quotes the earlier words. Status: closed for the app.
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): the manual's chapter 3 has the new words. Status: closed.
- The code review re-found four items already recorded above (self-hosted origin and public address behind a TLS proxy; a spoofable `CF-Connecting-IP` self-hosted; the deploy command's untested `main()` wiring; tables created before the data-format guard); they stay as recorded.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-code-review-fixes-plan.md`
  summary: D-7 and D-8 are checked only in the local runtime; when spec 4's deployed checks run, add three: a plain `http://` request to `/api/v1/setup/state` answers 403 `https_required` while `http://.../` answers 308; an `https://` response carries `Strict-Transport-Security: max-age=31536000`; and, right after a redeploy, a set-up request answered by an old copy gets 409 `setup_code_replaced` (note how long that lasts, to confirm the "about a minute" the deploy command prints).
  evidence: Real (verification gap): the server tests simulate `request.cf`, and R11 showed old copies keep running for minutes, so the length of the window and Cloudflare's real `tlsVersion` values are unobserved.
  update (2026-11-20, deployed checks from Kevin's workstation, story 1.2 spec 4 follow-up): narrowed. D-8 is now shown deployed: `http://…/` answered 308 to the `https://` address, and plain `http://` requests to `/api/v1/setup/state` and `POST /api/v1/setup` answered 403 `https_required`. Whether `https://` replies carry `Strict-Transport-Security` was not reported. D-7's `setup_code_replaced` refusal from an old copy and the length of its window were not observed (check 11 not run).
  update (2026-11-20, second workstation run, story 1.2 spec 4 second follow-up): D-8 fully shown: `https://` replies (200, and a 405 to HEAD) carry `Strict-Transport-Security: max-age=31536000`; `http://` replies (308 and 403) carry none. D-7: check 11 ran across a redeploy (C1 to C2); no request got 409 `setup_code_replaced` (window 0 in this run), so the refusal is still covered by server tests only, and the "about a minute" wait was not needed on this deploy. Closed as not observed on 2026-11-20.
  update (2026-11-20, third workstation run, story 1.2 spec 4 third follow-up): D-7's `setup_code_replaced` refusal observed deployed: 2 replies in each of two runs on `site-studio-test-d`, 2–10 s after the redeploy finished, so the "about a minute" wait covers the window seen. No longer covered by server tests only.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: On Windows, `npm run test:browser` fails from a checkout path longer than about 60 characters, because the local Durable Object state path under `browser-tests/.local/` exceeds the 260-character path limit.
  evidence: Real (2026-11-20, second workstation run). From a long worktree path the Playwright `webServer` timed out after 120 s: local `wrangler dev` answered an internal error on `/api/v1/setup/state`, as `browser-tests/.local/<project>/state/…` plus a Durable Object file name passed 260 characters; the same build with a short state folder answered `{"state":"open"}`, and the suite passed from `C:\Users\Kevin\AppData\Local\Temp\ss12`. Options for later: put the state folder somewhere shorter (for example under the OS temp directory), or add a README note on short checkout paths for Windows.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 18): taken as an operational note by story 1.7 specs 3 and 4: if the browser servers fail to start from the worktree path, run from a short path; serve.mjs is not changed.
  update (2026-11-30, story 1.7 spec 3, built): the browser servers started and served from this build's worktree path (`E:\dev\PhySecDesign\.claude\worktrees\story-1-7-spec-3-690382\site-studio`, about 73 characters); no short path was needed, and serve.mjs was not changed. The limit itself stays open.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 18): taken by story 1.8 spec 7 (operational): if the browser servers fail to start from the worktree path, run from a short path; `serve.mjs` is not changed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-set-up-a-new-installation/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: On Windows, builds (`npm run build` and the deploy command's build) intermittently fail with "[vite:esbuild-transpile] remove …\esbuild-<hash>: The process cannot access the file because it is being used by another process".
  evidence: Real (2026-11-20, third workstation run). Most likely an antivirus file lock on esbuild's temporary file. In a fresh worktree (`C:\ss12d`) every build failed; in an earlier worktree with `TEMP`/`TMP` pointed at a private folder some builds still failed and passed on retry (one deploy needed three attempts). Retrying works; pointing `TEMP`/`TMP` at a private folder helped partly. Options for later: a README note for Windows (retry, exclude the build's temporary folder from antivirus scanning), or a retry in the build script.

## Deferred from: code review of spec-story-1-3-sign-in-and-sign-out (2026-11-20)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/code-review.md` (group 1)
  summary: With no client address (no `CF-Connecting-IP`), the sign-in email failure rows have no bound. D-11 exempts the unknown address from the address limit. Each attempt for a new email still writes a row kept 24 hours below the threshold, and pruning removes only expired rows.
  evidence: Real. It is reachable in local runs and when self-hosted behind a proxy that does not pass the address. It is also reachable on Cloudflare when the zone removes `CF-Connecting-IP` before the Worker, with a request-header transform rule or the "Remove visitor IP headers" managed transform (CodeRabbit on pull request 11, 2026-11-21). With Cloudflare's default settings the header is present. Growth is about one row per scrypt check per isolate. Story 2.22's client-address rule (the dependency D-11 records) should bound it, for example with a cap on rows for the unknown address or an installation-wide limit.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 31): not applicable to story 1.6. Its password check writes rows only as a sign-in attempt does; owner unchanged, story 2.22.

## Story 1.3 spec review (2026-11-20): overlaps with later stories

Three independent reviews of the story 1.3 spec (`review-adversarial.md` findings A-1 to A-25, `review-edge-cases.md` E-1 to E-22, `review-verification-gaps.md` V-1 to V-22, all in `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/`). Kevin asked that any finding overlapping another story be noted here for future agents; on 2026-11-20 he accepted all nine rulings on them ("Accept all nine"), and the entries below say what each later story must do. Each entry names the later stories, checked against `epics.md` draft 0.7. Kevin's decisions D-1 to D-10 of story 1.3 are unchanged by all of these.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-7)
  summary: Fail-open on a failed session read (A-2, A-3, E-5, V-5, V-21). The reviews propose that the public session read answer 200 "signed out" for an absent, unknown, foreign, ended or expired cookie and clear a dead cookie, keeping `not_signed_in` for routes that need a session; that the page treat only network failures, timeouts and 5xx (or only a missing server, as in the Sites package) as "cannot be read"; that it retry on `updating`; and that otherwise it show a "sign-in cannot be checked" page instead of opening the prototype. Today D-7 opens the prototype whenever the read fails, including during every deploy's update window.
  evidence: Later stories: story 9.3 (entry code answers "updating" on a public notice that needs no sign-in, epics line 4152), so story 1.3's fail-open must not become the way the app behaves during an update; story 1.6 (a page whose session ends asks the user to sign in again in place, UX 17.1 field shell, CA-20 pending input bound to its account); story 1.7 (CA-49, epics line 415: browser-held project data is cleared when a different account signs in, which supersedes D-7's last sentence that the local project stays for whoever signs in next); story 1.8 (the gate, after which a failed read can no longer open anything server-side). Status: accepted by Kevin, 2026-11-20, as D-7 amended in the story 1.3 spec: the prototype opens only where there is no server (the Sites package), any other failure of the session read shows a "Sign-in cannot be checked" page with Try again, and an ended or unknown cookie is answered as plain "not signed in" and cleared. Story 9.3's "updating" notice, story 1.6's sign-in-again-in-place, story 1.7's clearing of browser-held data (CA-49) and story 1.8's gate build on this page and on the session read's "not signed in" reply. Kevin then ruled (2026-11-20, "Yes, same rule", D-7 amended again) that the set-up state read follows the same rule: where it cannot be read and a server exists, story 1.2's "Set-up cannot be checked" page shows instead of the prototype; story 9.3's "updating" notice must therefore also take precedence over that page while an update record exists.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 1): taken by draft specs 7 (sign in again in place) and 8 (pending input bound to its account), pending D-10 and D-14.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 1): the draft line above is superseded. Spec 7 was split; this item is taken by specs 7a1 (the session-ended state and dialog), 7a2 (refused requests checked with a session read first) and 8 (pending input), under D-10 and D-14 as ruled (Claude, accepted on Kevin's instruction).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 21): taken by story 1.7 specs 2 and 4 (CA-49, D-4 awaiting the orchestrator): browser-held project data is claimed for the signed-in account and another account's (or nobody's) is cleared first; a failed session read clears nothing and opens no project.
  update (2026-11-30, story 1.7 spec 3, built): the landing rules only (D-5): a session read that cannot be checked shows "Sign-in cannot be checked" at /projects as at any address and opens no list; its Try again lands (and may open the one project) only at / or /index.html. The clearing itself is specs 2 and 4's.
  update (2026-11-30, story 1.7 spec 2, built): `claimProjectData` is built and unit-tested; nothing calls it until spec 4, so on the spec 2 commit alone a signed-in app restores no draft and every autosave is refused. Spec 2 must not merge or deploy without spec 4.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 21): taken by story 1.8 specs 2, 4, 5 and 6: no gated route answers without a live session, so a page whose session read failed can open nothing server-side; shown by route tests per gated route.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-2 v, D-3)
  summary: The marker exempts its holder from the email's count entirely, so on a shared browser anyone after the owner can guess the owner's password at the address rate (A-17, E-1). The reviews propose exempting the marker holder from the email's wait only, not its count, and giving marker-held attempts their own count (5, then doubling), after which the marker is treated as absent.
  evidence: Later stories: story 1.5 (CA-15, epics line 349: wrong second-step and recovery codes share the sign-in count and wait; the pending token of CA-46 is discarded when the wait begins), so any marker count must say whether second-step failures feed it; stories 1.11, 1.13 and 1.17 (each "clears the account's sign-in wait", CA-44, epics lines 525, 579, 702), which would then also have to clear a marker count; story 1.6 (whether a password change invalidates markers). Status: accepted by Kevin, 2026-11-20, as D-2 (v) amended in the story 1.3 spec: a valid marker skips the email's wait but not its count, and attempts carrying a marker have their own 5-then-doubling count, keyed by a random marker identifier, after which the marker is ignored. Story 1.5 must say whether second-step failures raise the marker count as they raise the email count; stories 1.11, 1.13 and 1.17 must clear the marker count wherever they clear the account's sign-in wait; story 1.6 decides whether a password change invalidates markers (D-16).
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 2): taken by draft spec 3 (name and password change in the store): a password change stops other browsers' markers counting, pending D-6.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 2): D-6 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md rows R6 and R8): met for story 1.11 by its spec 2: a reset link's use clears the account's email count and sets its marker floor (`setMarkerFloor`), so every earlier marker stops counting; marker failure rows have no account column, so the floor stands in for clearing them (D-5). Owners 1.13 and 1.17 unchanged.
  update (2026-12-07, story 1.13 spec, frozen, deferred-intake.md rows I2 and I5): taken by story 1.13 spec 2 (D-6, Kevin's): an administrator recovery code's use clears the account's email count and sets its marker floor (`setMarkerFloor`), as story 1.11's reset use does, so every earlier marker stops counting. Owner 1.17 remains.
  update (2026-12-07, story 1.13 spec 2, built): built as taken: `AdminRecoveryStore.use` calls story 1.11's `SignInStore.clearEmailCount` and `setMarkerFloor` in its one deciding step (tested by the "Use" row of `server-tests/admin-recovery-store.test.ts`, which also checks an earlier marker no longer skips the wait). Owner 1.17 remains.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (assumption on `clientAddressKey`)
  summary: Shared address bucket when the address is unknown (A-7, E-2). Without `CF-Connecting-IP` (self-hosted, the local runtime) or behind a large NAT, every request shares one address count, so 20 failures in 15 minutes from anyone put every account in a wait, marker holders included. Proposals: a valid marker also exempts its holder from the address wait while the count stays raised, or no address limit when the address is unknown; a server test of 20 failures in the `unknown` bucket followed by a marker holder's sign-in.
  evidence: Later stories: stories 2.21 and 2.22 (the bundled web server and the trusted-proxy list decide the client address; forwarded headers believed only from a trusted proxy, epics line 1368); story 1.14 (failed sign-ins recorded by network address and grouped per address per minute, CA-32 and CA-56, epics lines 611 and 620); story 1.17 (CA-53, 10 Forgot-password requests per address per hour); story 1.6 (a session's network address shown, epics line 381); story 1.19 (CG-14, 20 refused token requests per address per minute, epics line 812). See also the entry above on a client-sent `CF-Connecting-IP` self-hosted (story 1.2 spec 2). Status: accepted by Kevin, 2026-11-20, as D-11 in the story 1.3 spec: no address limit applies when the address is unknown; the email and marker counts are relied on. Stories 2.21 and 2.22 must give self-hosted requests a trustworthy client address (set or strip CF-Connecting-IP, or the trusted-proxy rule), since until then self-hosted sign-in has no address limit; stories 1.14, 1.17, 1.6 and 1.19 must treat an unknown address the same way where they count or show addresses.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 3): taken by draft specs 2 and 6: a session's address is stored as received and an unknown one is shown as "Address not known", pending D-4.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 3): the draft line above is superseded. The address is stored and shown in canonical form, rebuilt from the parsed value; an unknown one is null and shown "Address not known" (D-4 as ruled, review finding 12).
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 3): spec 2 is now spec 2a (session limits, use and details): the canonical address is stored there.
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I13): taken in part by spec 2, D-4 and D-5 ruled (a) by Kevin, 2026-12-09: the unknown network address groups failed sign-ins like any other key and shows as "Network address not known", and D-4's installation cap bounds a client that changes its header; a trustworthy client address self-hosted stays with stories 2.21 and 2.22. Owners 1.17 and 1.19 keep theirs.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by spec 2 (`0651db5`): a failure without a readable client address is grouped under `unknown`, its Who reads "Network address not known", and D-4's installation cap bounds a client that changes its header; tested by `server-tests/activity-signin.test.ts` "Unknown network address (I13)". Story 1.14's part is closed; stories 2.21, 2.22, 1.17 and 1.19 keep theirs, so the entry stays open.
  update (2026-12-19, story 1.19 spec, frozen; D-11, the product owner's): story 1.19's part is taken by its build 1: self-hosted, the address comes from the connection, and from `X-Forwarded-For` only behind a proxy listed in `TRUSTED_PROXIES`; `CF-Connecting-IP` is no longer believed there. Stories 2.21 and 2.22 fill the list. The entry stays open for them.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): story 1.19's part is closed: self-hosted, the address comes from the connection, or from `X-Forwarded-For` behind a proxy listed in `TRUSTED_PROXIES` (D-11, build 1). The list is empty as delivered: stories 2.21 and 2.22 stay the owners.
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): taken for the bundled web server: a client from outside is counted and shown at its own address (tested by the image check, group `https`; IPv6 only where the machine has it). Stays open for story 2.22.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (CAP-3, CAP-10, D-1)
  summary: Installations on one host name with different ports are not cookie-isolated (E-3): browsers send every cookie for the host to every port, so one installation (or any service on another port) receives, and can set, another's `__Host-` session cookie, a login CSRF that the origin rule does not see. D-1's identifier separates cookie names only. Proposal: state in CAP-3 and CAP-10 that isolation needs separate host names, rename the two-port test to what it proves, and put the rule in the self-hosting notes.
  evidence: Later stories: story 2.21 (two installations from one image share no users, epics line 1348); story 9.1 (published installation instructions, whose installations share no users, epics line 4101), which should tell operators to give each installation its own host name. Status: accepted by Kevin, 2026-11-20, as D-12 in the story 1.3 spec: two installations on one host name are not isolated from each other's cookies, isolation needs separate host names, and the two-port test is named for what it proves. Story 2.21's self-hosting notes and story 9.1's published installation instructions must tell operators to give each installation its own host name (the story 1.3 spec edited no file outside its folder for this).
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 35): not applicable, owner unchanged. Story 1.6 adds no cookie and no cookie name; the rotated session cookie and the marker keep story 1.3's names and attributes.
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): taken for the self-hosting notes: the README and the manual say that each installation needs its own host name. Stays open for the published instructions (9.1).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 24): taken by story 1.7 spec 4: the two-installation browser test is named for what it proves (two installations of one build share no project), not cookie isolation.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-4 and its last-use assumption)
  summary: Last use written by the session-read GET (A-4 last-use part, E-7, V-12 last-use part). A GET that writes is not covered by the origin rule (standing rule 13), a cross-site top-level navigation carries the `SameSite=Lax` cookie and would refresh last use, and `callObject`'s `idempotent` is defined as "changes nothing". Proposals: record last use only at sign-in in story 1.3, or move the write to an `appOriginOnly` POST the app sends on opening.
  evidence: Later stories: story 1.6 (CA-18 24-hour idle limit; CA-19, epics lines 386-387: only deliberate actions count as use, and requests the page sends by itself do not; time of last use shown per session, line 381); story 1.15 (the session period in Settings, epics line 643); story 9.3 (idle time does not count while an update record exists, epics line 4161). Status: accepted by Kevin, 2026-11-20, as D-4 amended in the story 1.3 spec: last use is recorded only at sign-in, and the session read stays read-only. Story 1.6 must add the use rule (CA-19: only deliberate actions count, never requests the page sends by itself) and the idle limit (CA-18), story 1.15 the setting for the period, and story 9.3 must not count idle time while an update record exists.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 4): taken by draft specs 2, 4 and 7: the 24-hour idle limit, and use recorded only by origin-checked requests and a use ping, the session read staying read-only, pending D-1 and D-2. Story 1.15's setting and story 9.3's part are unchanged.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 4): the draft line above is superseded. Every counted use writes last_used_at, with no server throttle; countsAsUse is required on every non-GET session-reading declaration; the page part is spec 7b (the use ping); D-1 and D-2 as ruled.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 4): spec 2 is now spec 2a (the idle limit and use recording) and spec 4 is now spec 4a (use recording in the router, countsAsUse required).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 25): taken by story 1.7 spec 1: the create route declares countsAsUse: true; the two GETs record no use, with a route test.
  update (2026-11-30, story 1.7 spec 1, built): `project-routes.test.ts` "records a use for a create, and none for the list or the record read" and "records a use for a create the object refuses account_changed or administrator_only".
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 25): taken by story 1.8 specs 1, 4 and 5: `countsAsUse` stays required on every non-GET route that gets the session cookie, each existing route keeps its value, the membership changes count, the test routes do not.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B5): taken by story 1.9 specs 1 and 2 as a constraint: the three account changes declare `countsAsUse: true` and are pinned in the declaration sweep.
  update (2026-12-02, story 1.9 spec 1, built): `accountRole` declares `countsAsUse: true`, pinned in `signin-declarations.test.ts` "state countsAsUse on every non-GET route that gets the session cookie, and on no other"; the accounts read is a GET and declares none.
  update (2026-12-02, story 1.9 spec 2, built): `accountDeactivate` and `accountReactivate` declare `countsAsUse: true`, pinned in `signin-declarations.test.ts` "state countsAsUse on every non-GET route that gets the session cookie, and on no other".
  update (2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I2): taken in part by spec 3, D-5 ruled (a) by Kevin, 2026-12-10: the idle period is set in Settings (15 minutes to 30 days, CA-33) and read in every live-session check, so a change applies at each session's next request (CA-34); story 9.3's part (no idle time counted during an update) and story 2.9's (an upload counts as use) are unchanged (story 1.15's limit 5).

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-2 i and ii)
  summary: When counts clear (E-8, and the note on D-2 ii in the spec). "15 minutes after its wait ends" has no meaning for an email with 1 to 4 failures: read as never, rows grow without bound and old failures plus a typo cause a wait; read as 15 minutes after the last failure, 4 guesses per email per 15 minutes from rotating addresses never wait. The rolling 15-minute address window also lets an address that waited out 15 minutes start again with about 20 attempts. Proposal: an explicit clearing rule below the threshold (for example 24 hours after the last failure).
  evidence: Later stories: story 1.5 (CA-15: second-step failures share the same count, so its clearing rule applies to them); story 1.13 (CA-51, epics line 585: recovery-code counts follow set-up's, not sign-in's, so the two families of rules must stay distinct). Status: accepted by Kevin, 2026-11-20, as D-2 (i) and (ii) amended in the story 1.3 spec: an email's count below the threshold clears 24 hours after its last failure, and an address's failures stay counted until 15 minutes after its wait ends (below 20 they are counted over a rolling 15 minutes). Story 1.5's second-step failures share these clearing rules (CA-15); story 1.13's recovery-code counts keep set-up's rules (CA-51), not these.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 5): not applicable to story 1.6. Its password check reuses countAttempt and clearCounts, so these rules apply to it unchanged.
  update (2026-12-07, story 1.13 spec, frozen, deferred-intake.md row I3): taken by story 1.13 spec 2 (D-5, Kevin's): administrator recovery attempts use set-up's tables and clearing rules unchanged (per address 5 then waits, cleared 15 minutes after the wait ends; 100 an hour per installation), never sign-in's.
  update (2026-12-07, story 1.13 spec 2, built): built as taken: set-up's counting is extracted into `countAttempt`, `clearCounts`, `clearTickets` and `consumeTicket` in `setupStore.ts`, which set-up and the recovery attempt both call; recovery rows land in `setup_failures_by_address` and `setup_failures` ("Shared tables", "Wait" and "Cap" rows), set-up's tests unchanged apart from its operations list.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-5)
  summary: The hash queue has no bound, timeout or release on cancellation, and the sign-in ticket's lifetime and refusal code are open (A-11, A-12 bound and timeout part, E-9, and the rest of A-12: record on Cloudflare whether five hashes at once without the queue would fail, or drop the memory claim). Proposals: bound the queue (for example 20 waiting) with an identical busy refusal, release in `finally`, a ticket lifetime above the longest queue wait (or 5 minutes as at set-up), and one refusal code for every ticket fault.
  evidence: Later stories: every story that hashes or checks a password must use the same queue and inherit its bound and refusal: story 1.4 (accepting an invitation sets a password), story 1.5 (turning two-step off asks for the password), story 1.6 (password change), stories 1.11, 1.13 and 1.17 (resets). Story 9.4's health check passes through the sign-in route "in a check mode that writes no session" (epics line 4197), so the route and its queue must allow such a mode. Status: accepted by Kevin, 2026-11-20, as D-5 amended in the story 1.3 spec: at most 20 waiting in the hash queue, then a "busy" refusal the same for every email (signin_busy, 503), a sign-in ticket lasting 5 minutes, and every ticket fault answered with the one sign-in message. Stories 1.4, 1.5, 1.6, 1.11, 1.13 and 1.17 must hash and check passwords through the same queue and handle its busy refusal; story 9.4's no-session check mode of the sign-in route must go through it too. The memory claim stays unproven; no deployed run without the queue was planned.
  update (2026-11-20 local, story 1.3 spec 4): on Cloudflare the queue held under two bursts of 25 wrong sign-ins at once, each with five real checks, and every request had outcome `ok` with no platform error. The memory claim stays unproven, as planned.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 6): taken by draft spec 4: the password change checks the current password and hashes the new one through the queue and answers signin_busy, pending D-5.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 6): D-5 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 6): spec 4 is now spec 4b (name, password and sign-out-others routes): the password change's two queue runs are there.
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R7): met for story 1.11 by its spec 2: the reset use checks the queue's room first and hashes through it, answering `signin_busy` (D-4). Other owners unchanged.
  update (2026-12-07, story 1.13 spec, frozen, deferred-intake.md row I4): taken by story 1.13 spec 3 (D-11, D-5): the recovery use checks the queue's room first (`signin_busy`, uncounted) and hashes the new password through the one queue, `HashQueueBusy` or an aborted request answered as busy. Owner 1.17 remains.
  update (2026-12-07, story 1.13 spec 3, built): built as taken: `adminRecoveryUse` refuses a full queue `signin_busy` before anything else, uncounted and without asking the object, and hashes through `hashPassword` (`HashQueueBusy` or an aborted request answered as busy); tested by "Busy, uncounted (I4)" in `server-tests/admin-recovery-routes.test.ts`. Owner 1.17 remains.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (CAP-5)
  summary: Sign-out with an already-ended session is refused and may leave its cookie; a sign-out that fails on the server may look like success (A-15, E-6, the refused-cookie part of V-5 and V-8, and `endSession`'s retry in V-16). Proposals: sign-out is idempotent (after the origin check it always clears the cookie and answers success), `endSession` is retried after a bare reset because deleting by hash twice is harmless, and the page shows the sign-in page only after the server confirmed the sign-out, else "You are still signed in. Try again."
  evidence: Later stories: story 1.6 (sign out everywhere; CA-48, epics line 395 and the CA-48 row: a deliberate sign-out warns about and removes pending input, so the sign-out flow gains a step); story 1.14 (sign-out entries in the activity log); story 9.3 (ending a session is an accepted write during an update, and a session ended during an update is ended again after a restore, epics line 4162). Status: accepted by Kevin, 2026-11-20, as D-13 in the story 1.3 spec: sign-out with an already-ended session always succeeds and clears the cookie; ending a session is retried after a bare reset; if the server cannot confirm, the page says "You are still signed in. Try again." Story 1.6 adds CA-48's warning before sign-out and sign out everywhere on this flow, story 1.14 logs sign-outs, and story 9.3 accepts ending a session as a write during an update.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 7): taken. Sign out everywhere else by draft specs 2, 4 and 6 (pending D-7); CA-48's warning by draft spec 8 (pending D-14). Stories 1.14 and 9.3 keep their parts.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 7): D-7 and D-14 were ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 7): Sign out everywhere else is now taken by spec 2b (store) and spec 4b (route, criterion 7), not specs 2 and 4.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 28): taken by story 1.8 spec 1: sign-out stays a public route (no live session needed), as do the session read, sign-in, the second step and the invitation read and accept.
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I6): taken by spec 2: `signed_out` when a live session is ended (a repeat writes none) and `signed_out_elsewhere`. Owners 1.6 (done) and 9.3 keep theirs.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by spec 2 (`0651db5`): `signed_out` when a live session is ended (a repeat and an unknown cookie write none) and `signed_out_elsewhere`; tested by `server-tests/activity-signin.test.ts` "Sign-out (I6)" and "Elsewhere (I12)". Story 1.14's part is closed; story 9.3 keeps its part (a session ended during an update), so the entry stays open.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (D-7, CAP-2)
  summary: Smaller points. (a) Only a well-formed reviewer link should skip sign-in: `readReviewLink` returns `{}`, which is truthy, for a malformed `#review=` hash (`src/reviewClient.js:28`), and a review link opened by a hash change on the sign-in page is not noticed (A-23, E-21 hash-change part). (b) Emails are compared after trim and lower case only, without Unicode normalisation (E-18). (c) An open tab keeps showing the earlier account after a sign-in in another tab; proposal: re-read the session when the page becomes visible (E-16).
  evidence: Later stories: (a) story 1.8 (the reviewer-link route class, epics line 450), stories 4.10 and 4.11 (reviewer links open one revision; replace, revoke, expire); (b) story 1.4 (invitation by email), story 1.10 (CA-50: an administrator changes a user's email, refused if another account holds it), story 1.17 (Forgot password by email); (c) story 1.6 (CA-19: a request the page sends by itself must not count as use, so a visibility re-read must not refresh last use; CA-20, pending input bound to its account). Status: accepted by Kevin, 2026-11-20, as D-14, D-15 and D-16 in the story 1.3 spec: (a) only a well-formed reviewer link skips sign-in, also by a hash change; (b) emails are compared exactly after trimming and lower-casing, with no Unicode normalisation; (c) an open tab re-reads the session when it becomes visible again, and whether a password change invalidates markers is left to story 1.6. Story 1.8's reviewer-link class and stories 4.10 and 4.11 keep (a); stories 1.4, 1.10 and 1.17 compare emails as (b); story 1.6 must keep the visibility re-read from counting as use.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 8): (c) taken by draft spec 7: the visibility re-read sends no use, pending D-1. (a) and (b) are not story 1.6's.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 8): (c) is now taken by spec 7b (the use ping and the cross-tab message), not spec 7: the visibility re-read sends no use; the only ping tied to a visibility change is a hidden load's first show (D-1 as ruled).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 29 and 31): taken by story 1.7 specs 3 and 4: (a) a well-formed #review= link still skips sign-in at any address, including the project addresses; (c) a visibility re-read or cross-tab message finding another account reloads as today, and the claim runs before any project shows.
  update (2026-11-30, story 1.7 spec 3, built): (a) `Signed` still checks a `#review=` hash before choosing a page by its address, so a well-formed link skips sign-in, and signed in a malformed one shows the review page's error at /projects as at any other address (`projects.spec.mjs` "Review link: …"); the reviewer-link tests in signin.spec.mjs are unchanged. (c) is spec 4's (the claim); the list page sends no use of its own.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 29): (a) taken by story 1.8 specs 1 and 2: the reviewer-link class is declared and the gate refuses every request on it (`not_available`) until stories 4.10 and 4.11; the browser's well-formed-link rule is unchanged.
  update (2026-12-03, story 1.10 spec, rulings applied, deferred-intake.md row A4; D-11, Claude, accepted on Kevin's instruction): (b) taken by story 1.10 spec 2: the administrator's email change normalises with `normaliseEmail` and compares exactly, as the invite does; stories 1.4 and 1.17 keep their parts.
  update (2026-12-04, story 1.10 spec 2, built; recorded by the whole-story review, finding 5): (b) built for story 1.10: `accountEmail` stores the email through `normaliseEmail` and compares exactly; `server-tests/account-admin-changes.test.ts` "refuses an email an active account holds, then a deactivated one's in another case with spaces, …" and "answers the same address in another case with success, writing nothing and ending nothing". Stories 1.4 and 1.17 keep their parts.

- source_spec: `_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md` (applied corrections)
  summary: Corrections applied to the story 1.3 spec that later stories must respect. (1) The sign-in ticket is bound inside the installation object to the account (or a stand-in flag), the email key, the address key, the marker flag, the identity of the stored hash that was checked and the presented session's hash; completion takes only the ticket and the outcome, refuses success on a stand-in ticket and re-checks that the account is still active with the same hash (A-1, E-4, E-22). (2) Sessions, failure counts and tickets carry an indexed expiry or clearing time and are pruned in bounded steps (A-14, E-17). (3) A declaration sweep test requires every non-GET route that reads the session cookie to be `appOriginOnly` (V-12). (4) The cross-host probe lives in `deploy/probe/`, built by Wrangler with the app's compatibility date and flags (V-3, A-22).
  evidence: Later stories: (1) stories 1.6 and 1.9 change passwords and deactivate accounts, which can happen between the two calls of a sign-in and must make the completion fail; story 1.5 puts the second step between the password check and the session (a new token after the second step, epics line 337; CA-46 pending token), so the ticket's binding carries over to the pending token; story 1.14 records a failed sign-in's email only when it matches an account (CA-32), which the ticket's stand-in flag tells it. (2) story 1.6 lists a person's sessions, which must read only unexpired rows. (3) story 1.8 replaces `appOriginOnly` with route classes (epics line 450) and must keep the sweep's guarantee for every class that changes anything with a cookie. (4) story 2.24's self-hosted smoke suite should take over or keep the probe. Status: applied to the story 1.3 spec.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 9): (1) taken by draft spec 3 as tests, since completion, the second step and the account checks already re-check the stored hash; (2) taken by draft spec 2: the list reads only sessions live under both limits.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 9): (2), the list reading only live sessions, is now spec 2b (the session list, ending others, rotation and the tombstone).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 33): taken by story 1.7 spec 1: the create route is appOriginOnly with countsAsUse and is added to the declaration sweep's pinned list.
  update (2026-11-30, story 1.7 spec 1, built): `projectCreate` is declared `appOriginOnly`, `readsSessionCookie`, `countsAsUse: true` and pinned in `signin-declarations.test.ts`; the sweep was not loosened.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 33): taken by story 1.8 spec 1: route classes replace `appOriginOnly` on gated routes (D-4); every non-GET request authenticated by a session cookie is origin-checked whatever its class, and the declaration sweep keeps and widens the guarantee.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B3): item (1) taken for deactivation: story 1.9 spec 2 deletes the account's sign-in tickets and pending second-step rows in the deactivating step (D-1), and spec 3 tests that a completion after a deactivation answers `signin_failed` and a second step `second_step_expired` (D-9); no sign-in code change.
  update (2026-12-02, story 1.9 spec 2, built): the deletions are built: `SignInStore.endSessionsForDeactivation` deletes the account's sign-in tickets and pending second-step rows in the deactivating step; `account-deactivation.test.ts` "ends every session, pending second step, sign-in ticket, account check and set-up in the deactivating step, …". The completion and second-step tests remain spec 3's.
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I7): item (1)'s CA-32 part taken by spec 2, D-3 ruled (a) by Kevin, 2026-12-09: an unknown email's and a deactivated account's failed sign-in are recorded in the attempt's step, where the account is known; an active account's in the completion's.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): item (1)'s CA-32 part built as taken by spec 2 (`0651db5`): an unknown email's and a deactivated account's failed sign-in are recorded in the attempt's step, an active account's in the completion's; tested by `server-tests/activity-signin.test.ts` "Unknown email (I7)" and "Deactivated (I7)". Story 1.14's part is closed; the other items keep their owners.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/tickets/story-sign-in-data-rules-and-storage-plan.md`
  summary: Set-up's handler does not map the hash queue's `HashQueueBusy` to `signin_busy`; since spec 1, `hashPassword` runs through the queue, so a set-up request meeting a full queue would end as an unhandled error (500) after its attempt was counted.
  evidence: `server/api/handlers.ts:84` awaits `hashPassword` with no catch, and `handleApi` in `server/api/router.ts` catches only the JSON parse. SPEC.md's note on D-5 amended says `signin_busy` (503, `Retry-After: 5`) "is also used if set-up's hash meets a full queue". Spec 1's frozen Never excludes handler and router changes, so spec 2 must catch `HashQueueBusy` in the set-up handler as well as in the sign-in handler, answer `signin_busy` with `Retry-After: 5`, and add a set-up route test with a full queue. Unreachable before spec 2 in practice: until sign-in routes exist, only set-up hashes go through the queue, one per accepted set-up code. Status: resolved by story 1.3 spec 2 (2026-11-20): the set-up handler catches `HashQueueBusy` and answers `signin_busy` (503, `Retry-After: 5`, set in `server/http.ts` as for `updating`); `server-tests/signin-routes.test.ts` ("POST /api/v1/setup with a full hash queue") shows it, and that set-up still completes once the queue has room.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/tickets/story-sign-in-routes-cookies-and-services-plan.md`
  summary: The refusal timing test (`server-tests/signin-timing.test.ts`, medians within 100 ms, each at least 150 ms) may be flaky on a slower runner, since it runs in parallel with other server-test files that also hash.
  evidence: Unverified (maybe-false, medium if true). It passed in three full `npm run test:server` runs on the Windows workstation on 2026-11-20, and interleaving the two kinds of refusal spreads load across both. What would settle it: repeated CI runs of `test:server`; if it fails there, run the timing file alone (its own vitest project or `--no-file-parallelism`) rather than widen the margin, which CA-58 fixes at 100 ms.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/tickets/story-sign-in-page-account-menu-and-browser-tests-plan.md`
  summary: The page tells accounts apart only by display name: the visibility re-read (D-16) reloads only when the name changes, and `<App>` is keyed on the name, so a different account with the same name signed in from another tab carries over the open app without a reload.
  evidence: `src/main.jsx` compares `previous.name !== next.name` because `GET /api/v1/session` returns no account identifier (spec 2's declared `sessionReply`), and spec 3's Never excludes server and route changes. Unreachable in story 1.3, which has one account; it becomes reachable with invitations (story 1.4). Story 1.4 or 1.6 should add a stable account identifier (or an opaque per-account value) to the session reply and compare it, and add the "another account reloads the app" browser test, which needs a second account.
  update (2026-11-21, story 1.4 spec 3): taken by story 1.4 (its D-5, CAP-9). The session read's signed-in reply carries `accountId` and `role` (spec 2); `src/main.jsx` keys `<App>` on `accountId` and the visibility re-read compares it, and `browser-tests/invitation.spec.mjs` adds "a tab signed in as one account reloads as another account of the same name signed in from another tab (story 1.3's D-16)", which fails when the re-read compares the name (deliberate breakage, spec 3).
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 10): not applicable: closed by story 1.4. Story 1.6 builds on accountId.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: On Cloudflare the marker case (check 9) gave 5 checked and 20 waits, but those replies would be the same without the marker, because five marker failures also raise the email count to its limit. The deployed run does not show which count imposed the wait.
  evidence: Real (verification gap, low). Run of 2026-11-20 local (2026-11-21 02:42 UTC) on `site-studio-test-13b`: 5 × 401 `signin_failed`, 20 × 429 `signin_wait`. The marker's own count, and its treatment as absent once that count waits, are decided by spec 1's store tests and spec 2's route tests in Cloudflare's runtime. Telling the two apart on a deployed Worker needs something visible from outside, for example a correct sign-in carrying the marker after five email failures from another browser (CA-44), which spec 3's browser test shows locally. Status: accepted by Kevin, 2026-11-20 ("Accept the server-test coverage for check 9's marker count"). The server tests are the evidence for the marker's count, and no deployed check is planned.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/tickets/story-acceptance-on-cloudflare-plan.md`
  summary: Story 1.3's deployed checks (CAP-10 across Workers, CAP-12, CAP-13's Cloudflare part, the deployed parts of CAP-2 and CAP-3) were open until spec 4 ran. Two parts remain open: the marker's own count on Cloudflare, and the browser part of the success signal on a deployed installation.
  evidence: Status: narrowed by story 1.3 spec 4 (2026-11-20 local, 2026-11-21 02:35–02:45 UTC, Kevin's workstation). Checks 1, 2, 3, 5, 6, 6b, 7, 8, 9 and 4 met their pass column on `site-studio-test-13a` and `site-studio-test-13b` (administrators `admin-a@example.com` and `admin-b@example.com`), and the probe verified the fixture on Cloudflare. All three Workers were deleted afterwards. Still open: (1) check 9 does not show that the marker's own count limits the burst (the entry above); (2) SPEC.md's success signal (the sign-in page, the account menu and sign-out in a browser on a deployed installation) was not driven on Cloudflare, since spec 4's checks are API checks. Spec 3's browser tests cover the page and menu in local runs only. Part (1) was accepted by Kevin on 2026-11-20 on the server-test coverage (see the entry above). Part (2) was accepted by Kevin on 2026-11-20 on spec 3's local browser tests ("Accept local coverage"); no deployed browser run is planned. Status: resolved, with both parts accepted by Kevin.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/tickets/story-invite-panel-invitation-page-and-browser-tests-plan.md`
  summary: A change of role for the same account is applied by the visibility re-read but neither tested nor tidied: no test covers a same-`accountId` re-read with a different `role` (the menu should drop or gain "Invite a person" without a reload), and if the role drops to standard while the invite panel is open, the panel unmounts without returning focus and its loaded state is kept, so it reappears if the role returns.
  evidence: Real but unreachable in story 1.4, which changes no existing account's role (review: verification-gap finding 4, edge-case finding 3). `src/main.jsx`'s re-read calls `applySession` when `role` differs; `src/AccountMenu.jsx` renders the panel only while `isAdministrator`. Story 1.9 (installation roles) should add the re-read test and close the panel properly when the role drops.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 33): not applicable; owner unchanged, story 1.9. Story 1.6's draft spec 7 reworks the visibility check for an ended session and keeps its handling of a changed role as it is.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 33): the spec that reworks the visibility check is now spec 7a1, not spec 7; owner unchanged, story 1.9.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row A1): taken by story 1.9 spec 4 (D-10): a browser test of the account menu gaining and dropping "Invite a person" on a same-account re-read without a reload; when the role drops the invite panel closes, focus returns to the account menu button and its state is dropped (a panel showing a just-made link stays until closed). Story 1.7's addition (deferred-intake row 35 there, never written here) is taken too: "Create project" follows the role the same way. Open until spec 4 is built.
  update (2026-12-02, story 1.9 spec 4): built. `browser-tests/account-state.spec.mjs` covers the menu gaining and dropping "Invite a person" and "Create project" on a same-account re-read without a reload; the open panel closes with focus on the account menu button and its state dropped; a panel showing a just-made link stays until closed. Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/tickets/story-invite-panel-invitation-page-and-browser-tests-plan.md`
  summary: On the invitation page an `updating` reply never shows the update wording: an `updating` read shows "The invitation cannot be checked … Check the connection", and an `updating` accept shows the failed-accept message, although spec 3's "Wording outside D-11" lists "Site Survey Design is updating. Try again in a moment." under Page.
  evidence: Real, low (review: blind-hunter finding 4). The frozen block's Always bullets send a 5xx read to "cannot be checked" and an `updating` accept to the failed-accept message, and the code follows them; the wording list implies the page shows the updating text somewhere. The frozen block is Kevin's, so this waits for his ruling (raised in the spec 3 hand-back): either the page shows the updating text for an `updating` read (and accept), or the list's Page entry is dropped.
  update (2026-11-21, Kevin's ruling, story 1.4 spec 3): resolved. An `updating` invitation read now shows the update wording with Try again; an `updating` accept keeps the failed-accept message. Browser test "when the invitation read answers updating the page says so, and Try again reads it again".

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-invite-a-person/tickets/story-invite-panel-invitation-page-and-browser-tests-plan.md`
  summary: The public address set-up records comes from the request's own URL, so a Worker that sees `http://` while the browser used `https://` records an `http://` address, and every invitation link built on it starts with `http://`.
  evidence: Seen in the browser tests: under `wrangler dev --local-protocol https` the recorded address is the server's `http://` origin, so the invite link is `http://127.0.0.1:…/invite#…` (spec 3's Build notes). A self-hosted installation behind a proxy that ends TLS could record `http://` the same way. Kevin agreed on 2026-11-21 that this is a follow-up in the server (`setupStore.createFirstAdministrator` records the address; spec 2 builds the link from it), not part of spec 3. Settle it where self-hosting's public address is configured (the story that lets the administrator set or confirm the public address, or self-hosting's proxy guidance), with a test that set-up behind an HTTPS proxy records an `https://` address.
  update (2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I3): taken in part by spec 2, D-4 ruled (a) by Kevin, 2026-12-10: an administrator can correct the public address in Settings, and a new address must be `https:` except on a loopback host (a stored `http:` address can be kept unchanged and is marked); set-up behind an HTTPS proxy recording `https://` stays with stories 2.21 and 2.22 (story 1.15's limit 14).
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): closed for the bundled web server, with the test it asks for (the image check, group `https`). Stays open for an operator's own proxy (2.22).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-deploy-command-deployment-key-plan.md` (review finding 10)
  summary: Two deploys of one Worker at once can each find no deployment key, each generate one, and the second `wrangler secret put` silently replaces the first, so the operator of the first run keeps a key that never matches. Story 1.5 only tells the operator to run one deploy at a time.
  evidence: Real (check-then-act in `runDeploy`: list, key state, put). Nothing is encrypted before the first set-up, so the installation works and the mismatch surfaces only at recovery. Later stories: Epic 9's update workflow (stories 9.3, 9.12), which can run beside a manual deploy, must serialise deploys of a Worker (for example a GitHub concurrency group) or confirm after the put that the Worker's key is the one it printed. Status: open, addressed to Epic 9 (ruling of 2026-11-22, Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md` (review finding 20, D-20)
  summary: Criterion 27 of story 1.5 ("The code field asks for a numeric keypad and offers code autofill on a phone") is checked in story 1.5 only by its attributes in WebKit with an iPhone profile; the check on a real phone is deferred.
  evidence: Standing rule 15 sends a criterion that names a real device to story 10.6; the definition of done's "tested there" is read with it. Story 1.5 spec 9 offers Kevin an optional check on his iPhone during the deployed run; if he takes it, its outcome is recorded there. Status: open, addressed to story 10.6 (ruling of 2026-11-22, Claude, accepted on Kevin's instruction).
  update (2026-11-24, story 1.5 spec 9's deployed run, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): the optional phone check (spec 9's check 8) was declined in the run of 2026-11-24, because the run was started from a shell with no terminal for Kevin to type into. The hidden-input prompt is built in `site-studio/deploy/acceptance/two-step.mjs`, and the test Workers of that run are deleted. So criterion 27's real-phone part stays with story 10.6, unless Kevin runs the script from his own terminal in a later run he approves. Status unchanged: open, addressed to story 10.6.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-self-hosted-deployment-key-plan.md` (review finding 32, D-16)
  summary: Until story 2.23, a self-hosted installation takes its deployment key from the `DEPLOYMENT_KEY` environment variable, which anyone who can inspect the container (`docker inspect`) or the process environment can read.
  evidence: Real, accepted for story 1.5 (D-16). Story 2.23's key file replaces the variable; it should also say how an installation that used the variable moves to the file without changing the key. Status: open, addressed to story 2.23.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/decisions.md` (review finding 37, D-9)
  summary: AD-12's refinement "Invitation and reset secrets hold at least 32 random bytes, and recovery codes at least 20 characters" reads as if it applied to two-step recovery codes, which story 1.5 makes 16 characters (80 bits, D-9).
  evidence: The sentence derives from CA-55, which concerns the administrator recovery code of story 1.13 (`choicesA.md`, standing rule 14). Story 1.5 changes no architecture text. Status: open; at the next edit of `architecture.md`, AD-12's sentence should say "the administrator recovery code".
  update (2026-12-07, story 1.13 spec, frozen): the sentence should name "the administrator recovery code", which story 1.13 makes 24 symbols (D-2) and names apart from two-step recovery codes (D-10). Handed to a planning correction through `bmad-correct-course`, Kevin's to start; see the dated line under "Deferred from: story 1.13 spec, frozen (2026-12-07)". Story 1.13 does not edit the architecture.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-deploy-command-deployment-key-plan.md` (review finding 40)
  summary: An installation deployed before story 1.5 has no `DEPLOYMENT_KEY`. If the update workflow installs story 1.5 or later on it, the key would have to be put during the update, which AD-21 forbids ("no Worker secret may be changed while an update is under way").
  evidence: Real for Epic 9. Later stories: story 9.3 or 9.12 must either refuse to install a release that needs a key the Worker lacks, or put the key before the update begins, using the deploy command's rules (never replace, show once, refuse while encrypted values exist without a key). Status: open, addressed to stories 9.3 and 9.12.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-two-step-rules-cryptography-and-key-guard-plan.md`
  summary: Local `wrangler dev` runs have no `DEPLOYMENT_KEY`, so two-step verification is unavailable there; only the server tests (spec 1), the browser-test servers (spec 7) and the smoke suite (spec 5) get a per-run key.
  evidence: Story 1.5 spec 1 review, blind-hunter finding; no spec of story 1.5 names a key for a developer's own `npm run dev` or `wrangler dev`.
  update (2026-11-23, story 1.5 leftover notes, orchestrator's recommendation acted on at Kevin's instruction): taken. `site-studio/README.md`, **Run locally**, now says to add a `DEPLOYMENT_KEY` line to the git-ignored `deploy/cloudflare/.dev.vars` and gives a Node command that generates one. Nothing remains for a later story. Status: closed.
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-two-step-rules-cryptography-and-key-guard-plan.md`
  summary: `matchingStep` returns the latest of the candidate steps whose code matches, and no test covers two candidates sharing a code; pin it where the last-accepted-step rule is built (spec 2 or 3).
  evidence: Story 1.5 spec 1 review, verification-gap finding: the window test regenerates the secret until all five codes differ, so first-match and last-match cannot be told apart. Status: taken by story 1.5 spec 2 (2026-11-22): `server-tests/two-step-store.test.ts`, "answers the latest of the candidate steps whose codes match", searches RFC 6238's published secret at run time for two candidate steps sharing a code and pins that the later step is answered.
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-sign-in-step-in-the-store-plan.md`
  summary: The sign-in route's interim refusal for a two-step account (`signin_failed` with no cookie when `completeSignIn` answers `kind: "pending"`, `server/api/handlers.ts`) has no route test; spec 4 replaces it with the `{ secondStep: true }` reply and the pending cookie and must test that route answer for a two-step account (no session or marker line).
  evidence: Story 1.5 spec 3 review, verification-gap finding 1: `signin-routes.test.ts` signs in only accounts without two-step verification, so a rewritten guard that answered success or set the pending token as the session cookie would pass every test; dropping the guard is caught only by the compiler. Until spec 4, a two-step account cannot sign in through the route, and each correct password leaves its count raised and a pending row for 5 minutes (D-4 clears nothing on a correct password). Status: taken by story 1.5 spec 4 (2026-11-22): the interim refusal is replaced, and `server-tests/second-step-routes.test.ts`, "for an account with two-step verification on answers { secondStep: true } with only the pending cookie, no session or marker line, and the session read answers signed out; a current code then signs in (criterion 3)", pins the route answer.
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-routes-and-cookies-plan.md`
  summary: Until spec 8, the sign-in page (`src/admin/signInClient.js`, `signInOutcome`) does not accept the sign-in route's `{ secondStep: true }` reply, so an account with two-step verification on cannot sign in through the page.
  evidence: Story 1.5 spec 4 review, blind-hunter finding: `signInReply` became `{ name }` or `{ secondStep: true }` in `shared/routes.ts`, while `signInOutcome` accepts a success body only when its keys are exactly `name` (brownfield.md). Pages are out of spec 4's scope by its frozen Never; spec 8 (the second-step page) gives `signInOutcome` its `secondStep` kind. No browser test turns two-step verification on before spec 7, so nothing fails meanwhile.
  update (2026-11-23, story 1.5 leftover notes): confirmed. Status: open, addressed to story 1.5 spec 8 (`stories/8-second-step-page.md`).
  update (2026-11-23, story 1.5 spec 8): taken. `signInOutcome` answers `{ kind: 'secondStep' }` for a reply of exactly `{ secondStep: true }`, and the sign-in page shows the second step; `browser-tests/second-step.spec.mjs` signs in with a code and with a recovery code through the page. Status: closed.
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-self-hosted-deployment-key-plan.md`
  summary: The self-hosted run instructions in `site-studio/README.md` do not say that `DEPLOYMENT_KEY` must be set in workerd's environment, so an installation started from them reports two-step verification `no_key` and refuses turning it on `deployment_key_missing`.
  evidence: Story 1.5 spec 5 review, verification-gap layer (other finding): spec 5 added the `fromEnvironment` binding and a line in `config.capnp`'s own run instructions, but the README is outside spec 5's three files. Story 2.21 (the Docker set-up and its instructions) or story 2.23 (the key file that replaces the variable) is the place to document how the key is supplied.
  update (2026-11-23, story 1.5 leftover notes, orchestrator's recommendation acted on at Kevin's instruction): taken for the README. `site-studio/README.md`, under the self-hosted run command in **Server build and hosts**, now says `DEPLOYMENT_KEY` must be set before `workerd` starts, that without it two-step verification cannot be turned on, that changing it makes authenticator codes fail (recovery codes still sign in) until the original is restored, and that story 2.23 replaces it with a key file. Remains: stories 2.21 and 2.23 document how the Docker set-up supplies the key and how an installation moves from the variable to the key file without changing it. Status: open, addressed to stories 2.21 and 2.23.
  update (2026-12-31, story 2.21 part 1; Claude, accepted on the product owner's instruction): taken in part by part 1: the image takes `DEPLOYMENT_KEY` as a setting, says how to make one when it is missing, refuses one of a wrong form and says when it is not the records' own. Remains: the manual (story 2.21 part 4) and the move to the key file (story 2.23).
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): the manual and the README say how the key is made, given, kept and who can read it. Remains: the move to the key file (2.23).
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-deploy-command-deployment-key-plan.md`
  summary: No operator documentation (`site-studio/README.md` or a deploy guide) describes the deploy command's deployment key: SITE_SURVEY_DEPLOYMENT_KEY, the key printed once on a first deploy, the one-deploy-at-a-time rule, the minute-long check of a restored key, and recovery after a failed put or a mismatch (including the manual `wrangler secret delete DEPLOYMENT_KEY --name <worker>`).
  evidence: Story 1.5 spec 6 review round 1, blind-hunter finding 11 (Review Triage Log row 16): the command's own lines are the only guidance; the README is outside spec 6's two files. Spec 9 (the Cloudflare acceptance run) or the story that writes the operator's deploy guide is the place for it.
  update (2026-11-23, story 1.5 leftover notes, orchestrator's recommendation acted on at Kevin's instruction): taken for the README. `site-studio/README.md` gains the section **The deployment key on Cloudflare**, written from the command's header comment and `KEY_LINES`: one deploy at a time, the key printed once on a first deploy and kept outside the Cloudflare account, later deploys keeping it, `SITE_SURVEY_DEPLOYMENT_KEY` for a new Worker or a recovery, the check of a restored key that takes at least a minute, a supplied key that is not the original removed again, the manual `wrangler secret delete` when the Worker's own key is not the original, and that this is so far tested only with stand-ins for Wrangler (spec 9 confirms it). Remains: story 9.1's published installation instructions carry this guidance to operators. Status: open, addressed to story 9.1.

Story 1.5's leftover build notes, recorded 2026-11-23 at Kevin's request that every note from the build sessions be acted on or deferred with a record (orchestrator's recommendations, acted on at Kevin's instruction). Two of them were already recorded and are confirmed above: two deploys at once each generating a key (spec 6, review finding 10; Epic 9's update workflow, stories 9.3 and 9.12) and the sign-in page not handling `{ secondStep: true }` (spec 4; story 1.5 spec 8).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/` (spec files 1 to 8, their deliberate breakages)
  summary: The builders of specs 2 and 3 did not repeat their implementation subagents' deliberate breakages, and later specs have changed the same code, so a breakage recorded in an early spec may no longer be caught by its named test.
  evidence: Each spec file lists deliberate breakages with the test that caught each (review finding 34 of the story spec). Before story 1.5's pull request is opened, after spec 8 is built, one pass re-makes every deliberate breakage recorded in spec files 1 to 8, confirms that the named test (or a named successor) still fails, reverts each, and records the outcome. Status: closed 2026-11-23; the pass was made and its outcome is recorded in `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/breakage-audit.md` (status corrected 2026-11-25, when story 1.5 was marked done).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-acceptance-on-cloudflare-plan.md` (checks 9 to 14)
  summary: The deploy command's assumptions about real Wrangler (what `secret list` prints, that failed `secret put` and `secret delete` exit non-zero, that `secret delete` with empty piped input does not ask, that a put key is listed next time, how long key-state replies differ after a put, and the restore paths end to end) are shown in spec 6 only with stand-ins for Wrangler.
  evidence: Recorded as spec 9's checks 9 to 14 (orchestrator ruling of 2026-11-23, from spec 6); this entry only points to them so that the follow-up list shows them. A check that fails goes back to the orchestrator, as spec 9 says. Status: open, addressed to story 1.5 spec 9.
  update (2026-11-24, story 1.5 spec 9's deployed run, 17:26–17:48 UTC, its Run record): checks 9, 11, 12, 13 and 14 met their pass column on Cloudflare with the pinned Wrangler 4.164.0. `secret list --format json` printed only the JSON array, with nothing on standard error; `secret delete` with empty piped input exited 0 within the limit and the key was gone from the next list; each put key was listed next time; after four puts no key-state reply differed from the final value (last differing reply 0 s each time); restore paths (a), (b) and (c) ended as spec 6 says, settling in 66, 65 and 62 s. Check 10: a failed `secret delete` (absent secret) exited 1, but no safe way gave a failed `secret put` (entry below). Status: closed, apart from the put, which the entry below carries.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-acceptance-on-cloudflare-plan.md` (check 10, Run record)
  summary: Story 1.5 spec 9 could not show that a failed `wrangler secret put` exits non-zero. A put under the name "ACCEPTANCE INVALID NAME" (with spaces) exited 0 on Cloudflare. The fallback put to the Worker `site-studio-test-15c`, which did not exist, also exited 0, and 15c existed afterwards (Wrangler's `createDraftWorker` creates one when there is no terminal). Check 10 therefore records the put as "not shown".
  evidence:
    - Observed. The run of 2026-11-24 used Wrangler 4.164.0 on the "PhySec Site Studio" account. It recorded only the exit codes of the two puts, and that 15c existed afterwards. 15c was deleted at cleanup and confirmed gone.
    - Not observed. The run did not record Wrangler's success line for the invalid-name put, or 15a's secret list after it. So it cannot tell whether Cloudflare accepted a name with spaces (the reading of the pinned source, where the success line follows the API call) or whether the put failed and Wrangler still exited 0. The second case is the one check 10 exists to catch.
    - Why it matters. Spec 6's deploy command reads a non-zero exit of its put as a failure. That reading drives its "may or may not have been stored" lines (`KEY_LINES.putFailed` and `KEY_LINES.suppliedPutFailed`). An exit of 0 after a failed put would go unnoticed.
    - To settle it, either:
      - list 15a's secrets after the invalid-name put; or
      - make a put fail without creating anything, for example with an expired or read-only API token, or with the network cut while the put runs.
    - Either way needs a new deployed run, and so Kevin's go-ahead.
  update (2026-11-24, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): deferred; no second deployed run for it now. Why: on the restore path the deploy command settles the key state after its put, so a put that stored nothing ends "not confirmed", exit 1 (`scripts/deploy-cloudflare.mjs`, after `putSupplied` with a stored fingerprint). On a first deploy, a key that was not stored means no fingerprint is ever written: two-step start answers `deployment_key_missing`, nothing is encrypted, and the next deploy generates a key again. The cost is a printed key that is not the stored one; no data is lost. Owner: story 1.6's spec writer adds "list the Worker's secrets after the invalid-name put" to that story's deployed acceptance run if it has one, otherwise the first later story with a deployed run on the test account. Any such run needs Kevin's go-ahead.
  Status: open, deferred.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 11): taken by draft spec 9 (optional acceptance on Cloudflare) only if D-16 is ruled as recommended and Kevin gives that run his go-ahead; otherwise deferred again to story 1.18.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 11): D-16 is ruled; spec 9 runs only on Kevin's explicit go-ahead. If he does not give it, this item goes to story 1.18 with a dated line written then.
  update (2026-11-28, story 1.6 spec 9's deployed run, 16:22–16:23 UTC, its Run record, check 4; Kevin's go-ahead of 2026-11-28): the spaced-name put was repeated on `site-studio-test-16a` with the same Wrangler 4.164.0 on the "PhySec Site Studio" account, and the Worker's secrets were listed afterwards. The put exited 0, and the next `secret list --format json` held "ACCEPTANCE INVALID NAME". So Cloudflare accepts a secret name with spaces: the put did not fail. The 2026-11-24 put of the same name, which exited 0, most likely succeeded too. Row 11's question is settled: what the run of 2026-11-24 saw was not a failed put exiting 0. Still not shown: that a put which really fails exits non-zero. This way cannot make one fail, and the other ways above (an expired or read-only token, a cut network) were not tried. The orchestrator's ruling of 2026-11-24 still covers that remaining point: a put that stored nothing ends "not confirmed" on the restore path, and costs only a reprinted key on a first deploy.
  Status: closed by story 1.6 spec 9 (deferred-intake.md row 11 taken). Whether a put that really fails exits non-zero is not shown, and no new entry is opened for it here; the orchestrator decides.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-routes-and-cookies-plan.md` (and story 1.4 spec 3)
  summary: On this Windows workstation, with six local servers and two browsers open, Chromium has failed one script request with `net::ERR_NO_BUFFER_SPACE` in two full browser runs, so the page correctly showed "The sign-in page could not be loaded" and the test failed; a rerun passed each time.
  evidence: Seen in story 1.4 (`browser-tests/invitation.spec.mjs`, "when copying fails…") and in story 1.5 spec 4's check (`browser-tests/signin.spec.mjs`, "signed out, the sign-in page names the installation…"). A machine limit, not an app fault: the page's handling of a failed load is what the app should do. Options to weigh later: fewer servers at once, one browser project at a time, or a retry for that one start-up condition only. No story in `epics.md` or `sprint-status.yaml` is about the browser-test harness itself (every story with pages adds browser tests under standing rule 15; story 1.2 set the harness up), so none fits it exactly. Status: open, addressed to story 10.1 (Acceptance fixtures and the workload manifest), the first story that reworks the test harness; any earlier story that changes how the browser tests start their servers (`browser-tests/playwright.config.mjs`, `browser-tests/serve.mjs`) should take it sooner (orchestrator's recommendation, 2026-11-23; Kevin may reassign).
  update (2026-11-24, story 1.5's follow-up before its pull request, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): a second failure of the same kind, `net::ERR_TOO_MANY_RETRIES`. In the follow-up's first full browser run (2026-11-23), Chromium's request for the page's stylesheet chunk (`/assets/account-*.css`) failed with it, so the invitation page correctly showed "The invitation page could not be loaded" and `browser-tests/invitation.spec.mjs`'s "the link opened in a new browser…" (line 325) failed, with 23 tests not run after it; the rerun of the whole suite passed 172 of 172. Treated as the same machine limit as `net::ERR_NO_BUFFER_SPACE`. Status unchanged: open, addressed to story 10.1.
  update (2026-11-24, the orchestrator's check of `afd196b`, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): failures under load in back-to-back browser runs. After typecheck, `npm test` (231), `npm run test:server` (509 in 36 files), the build, `npm run test:sites` (4) and `npm run smoke:selfhost` all passed, five whole-file `browser-tests/setup.spec.mjs` runs and then the full suite were run back to back, from about 07:42 to 09:10 local. Run times climbed: 4.0, 3.9, 6.0, 9.1 and 16.1 minutes, then 44.6 for the full suite (normally about 4 and about 20). Set-up runs 1 to 4 passed 34 of 34. In set-up run 5, webkit-iphone's "a field that breaks a rule is not sent, is explained and is focused" (line 81) reached the 120 s file timeout, with 15 not run; its trace shows 84 s in the before hooks (15 s to create the context, 69 s for `BrowserContext.newPage`), the test's own steps then reaching the "The two passwords do not match" state, and a second `newPage` call that never finished, so the time went on WebKit creating pages, not on the app. The full suite: 134 passed, 3 failed, 35 not run. Chromium's `two-step.spec.mjs:818` ("Offer, no key") showed "The invitation page could not be loaded", the same signature as this entry's other failures; webkit-iphone's `invitation.spec.mjs:191` and `second-step.spec.mjs:247` each failed a 10 s wait for the "Sign in to Harbourside Facilities" heading, and in the second the snapshot taken at the failure shows the heading present, so it arrived late. No test failed at a changed assertion, and no test processes were left afterwards. A rerun at 09:16 passed 172 of 172 in 20.9 minutes, and `setup.spec.mjs` after it passed 34 of 34 in 5.6 minutes. Cause of the slowdown not established: it began by set-up run 3 (about 07:51), and may be outside load or something building up across back-to-back runs (for example the six servers or browser profiles); neither was shown. Worth settling in story 10.1: whether back-to-back runs degrade on this machine. Status unchanged: open, addressed to story 10.1.
  update (2026-11-24, story 1.5 spec 9's build session, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): a failure under load in `npm run test:server`, not identified. Spec 9's session ran the local checks one at a time on 2026-11-24 at about 11:19 local (17:19 UTC), after typecheck and `npm test` (290) and right after three review subagents had finished. The first `npm run test:server` run reported `Test Files  3 failed | 33 passed (36)` and `Tests  2 failed | 473 passed | 34 skipped (509)`, in 48.9 s. The run's full output was not kept, so which three files and which two tests failed, and their error text, are not known: it was **not identified**. No server code had changed in spec 9. A second run, filtered for failure lines, printed none and exited 0; a third, run alone, passed 509 in 36 files; the orchestrator's own run on `9acb5fd` also passed 509. Next time, keep the output of a failing run (it holds nothing secret) so the failing tests can be named. Status unchanged: open, addressed to story 10.1.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 12): deferred again to story 10.1, unchanged. No spec of story 1.6 changes playwright.config.mjs or serve.mjs.
  update (2026-11-26, story 1.6 spec 4b's build session, at the orchestrator's request): two more occurrences on 2026-11-26, each in a full two-project browser run on spec 4a's work: Chromium's request for a static stylesheet (`/assets/account-*.css`) failed with `net::ERR_TOO_MANY_RETRIES`, so the page showed "The invitation page could not be loaded" and one test failed (in spec 4a's own first run, and in the orchestrator's run on spec 4a's commit, in another test). Each failing file passed when rerun alone (94 of 94, twice each, Chromium). Status unchanged: open, addressed to story 10.1.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 44): taken as a constraint by story 1.7: no spec changes playwright.config.mjs or serve.mjs; specs 3 and 4 run browser tests alone on the machine. Owner unchanged, story 10.1.
  update (2026-11-30, story 1.7 spec 3, built): playwright.config.mjs and serve.mjs unchanged; the browser files were run alone on the machine, one run at a time. Owner unchanged, story 10.1.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 44): taken by story 1.8 (constraint): no spec changes `playwright.config.mjs` or `serve.mjs`; spec 7 runs its browser files alone on the machine.
  update (2026-12-09, story 1.13's pull request 25 review round 1): the same failure in CI. In `browser (chromium, shard 1 of 5)` on `549bb46`, `browser-tests/invitation.spec.mjs` "a malformed fragment says the link no longer works without asking the server" (line 392) failed: its trace shows Chromium's request for `/assets/account-*.css` failing with `net::ERR_TOO_MANY_RETRIES` while the local server logged its usual `CertificateUnknown` handshake lines, so the invitation page showed "The invitation page could not be loaded" and 18 tests after it did not run. The same test passed in WebKit in CI and alone locally. Not caused by story 1.13: its changes leave the `/invite` path's handling as it was (`carriesSecret` is the old `isLinkPath` for that path) and the test's wait is not at fault (the page had already shown its load failure). Unlike the recovery, projects, project and administration pages, the invitation and reset pages have no one-time retry of their code (`loadPage` in `main.jsx`); giving them one would let this pass; proposed to the orchestrator in this round's report, and until it rules, that fix belongs with this entry. Owner unchanged, story 10.1.
  update (2026-12-11, story 1.20 spec, frozen, deferred-intake.md row I1): taken in part by spec 2, D-11 ruled (a), Claude, accepted on Kevin's instruction, 2026-12-11: the computed-style capture fails at once, naming the file, when a same-origin `/assets/*.css` request fails or is answered other than 200 or 304, so a failed load cannot pass or fail as a style difference. The machine limit itself is unchanged. Owner unchanged, story 10.1.
  update (2026-12-18, story 1.17's pull request 34, round 2): the cause of `net::ERR_TOO_MANY_RETRIES` found, and removed for Chromium. Chromium refused the servers' self-signed certificate on each new connection and asked again (`ignoreHTTPSErrors`): about 20 refused handshakes for a page load, 39 to 58 in the four failing loads counted (three local, one in CI); in the local ones the trace shows one request for a stylesheet running out of tries, and the CI trace was not read. `playwright.config.mjs` now starts Chromium with `--ignore-certificate-errors`: no refused handshake in 70 page loads or in the runs after it. `net::ERR_NO_BUFFER_SPACE` (Windows) was seen once more before the change; fewer connections should make it rarer, not shown. WebKit is unchanged and still logs its handshake lines. The explanation in `style-capture.spec.mjs` (idle connections the server closed) was never measured, and these counts point to the certificate instead; its retry is left. Open for story 10.1: `net::ERR_NO_BUFFER_SPACE`, and the degrading back-to-back runs.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-two-step-storage-and-account-actions-plan.md` (Review Triage Log row 17)
  summary: Two Workers with different keys racing on an installation's first encryption.
  evidence: Reasoning in spec 2's Review Triage Log row 17: it needs two Workers with different keys at once on an installation with nothing yet encrypted; at most one count is raised before the start refuses, and spec 1's key guard refuses the second key once a fingerprint is stored. Status: closed (rejected as low); not to be raised again.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-two-step-storage-and-account-actions-plan.md` (Review Triage Log row 13)
  summary: Account checks (`accountCheck`) raise sign-in counts but do not prune expired sign-in failure rows.
  evidence: Reasoning in spec 2's Review Triage Log row 13: every sign-in attempt prunes, and live counts filter by their clearing time, so no rule changes; making the prune public would add surface. Status: closed (rejected as low); not to be raised again.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-routes-and-cookies-plan.md` (Review Triage Log preamble and row 11)
  summary: Spec 4 raised two test timeouts: `setup-store.test.ts`'s "password hash parameters at create" block to 60 seconds and the route sweep in `invitation-routes.test.ts` from 120 to 300 seconds.
  evidence: Reasoning in spec 4's Review Triage Log preamble and row 11: the tests hash real scrypt passwords and slowed once more hash-heavy suites ran beside them; no assertion was weakened. Status: closed; not to be raised again.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-self-hosted-deployment-key-plan.md` (final verification)
  summary: One self-hosted smoke run (`npm run smoke:selfhost`) took 82 seconds during spec 5's build, with no authenticator wait.
  evidence: Recorded in spec 5's final verification: the cause was not found, and the next two runs passed in 16 and 25 seconds. It has not recurred since. Status: closed; reopen only if it recurs.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-my-account-set-up-and-offer-plan.md` (Review Triage Log row 5)
  summary: Empty `role="status"` and `role="alert"` regions are hidden with `display:none` on the My account, invitation and sign-in pages, which some screen readers may not announce when text first appears.
  evidence: Unverified, medium if true. The pattern predates story 1.5 (`invitation.css`, `signin.css`). Settle it with a screen-reader check (VoiceOver on iOS, NVDA on Windows) of Copy and a refusal, for example in story 10.6.
  update (2026-11-23, story 1.5's follow-up before its pull request): proposed owner story 3.4 (Readable text, contrast, targets and focus), read against epics draft 0.7. Why: story 3.4 is the full accessibility pass over every screen that exists by then, its notes say it covers the prototype's existing screens too, and it already owns how error messages are conveyed ("every error message names its field") and focus, so whether a refusal or a "Copied" status is announced belongs with it; it comes in epic 3, long before acceptance, so a confirmed defect (for example hiding the empty regions visually instead of with `display:none`) is fixed while the screens are worked on rather than found at the end; and the NVDA half can be run on a Windows workstation in that story. Story 10.6 (Show the tasks on real devices and browsers) was the example named before; it remains the place for the VoiceOver half, as it already shows sign-in, two-step verification and accepting an invitation on a real iPhone, but as an acceptance story it would only find the defect, late. Neither story has a screen-reader criterion today: adding one to story 3.4 (and the VoiceOver check to 10.6's evidence) is an epics change for the orchestrator to propose to Kevin. Status: open, proposed for story 3.4 (orchestrator to confirm).
  update (2026-11-24, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction): owner confirmed as story 3.4, with story 10.6 for the VoiceOver check on a real iPhone. The epics are not edited: adding a screen-reader criterion to story 3.4 or 10.6 is Kevin's decision, and this entry waits for it. Status: open, addressed to story 3.4 (VoiceOver half to story 10.6), waiting for Kevin's decision on the criterion.
  update (2026-11-24, pull request 13, CodeRabbit review round 1, `review-round-1.md` in story 1.5's spec folder): CodeRabbit raised the same point for `account.css` line 51 (`.two-step-copy-status:empty{display:none}` on the Copy key and Copy codes status), citing the Core Accessibility API Mappings: a region removed from the accessibility tree and shown with its text in one update may not be announced. Not fixed in this round: it is this entry, which covers every page with the pattern, and fixing one stylesheet alone would leave the sign-in and invitation pages different. The suggested fix (hide the empty region visually, keep it in the accessibility tree) is the one this entry already names. Status unchanged.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 13): deferred again to story 3.4, unchanged. My account's new sections use the existing pattern, so one fix covers every page.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-my-account-set-up-and-offer-plan.md` (Review Triage Log row 30)
  summary: Focus moves made in passive `useEffect`s on the sign-in, set-up and invitation pages and in the invite panel (for example a refusal's alert taking focus after an `await`) can run after the person, or a test, has started typing elsewhere, as story 1.5's set-up steps did before spec 7's follow-up.
  evidence: Unverified, medium if true; no failure has been seen on those pages. Spec 7 found this race in My account's set-up (an intermittent webkit-iphone failure, explained from its trace) and fixed it there with layout effects and a MutationObserver check of focus at the moment an element appears. Settle it by applying that check to each page's focus moves that follow an `await`.
  update (2026-11-23, story 1.5 spec 8, orchestrator ruling of 2026-11-23, Claude, on Kevin's instruction): the sign-in page is taken. Its focus moves after a reply or a newly shown view (the first step's alert, `SignInUnknown`'s heading, the second step's heading, fields and alert) are layout effects, and `second-step.spec.mjs` checks focus as the element appears for the second step's heading, the field a mode switch or a key mismatch shows, the wrong-code alert and the expired alert. Not yet checked that way: the first step's alert and `SignInUnknown`'s heading (in `signin.spec.mjs`; entry below). Remains: the set-up page (`SetupPage.jsx`), the invitation page (`InvitationPage.jsx`: `useFocusOnMount`, the accept form's alert) and the invite panel (`InvitePanel.jsx`). Status: open, addressed to story 1.5, a follow-up before its pull request, with the deliberate-breakage audit.
  update (2026-11-23, story 1.5's follow-up before its pull request, `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-follow-up-focus-and-test-addresses-plan.md`): taken. On the set-up page (`useFocusOnMount` for "Set-up is complete", "Set-up is already complete" and "Set-up cannot be checked"; the form's alert), the invitation page (`useFocusOnMount` for the reopen, "no longer works" and cannot-be-checked views; the accept form's alert) and the invite panel (the Email field on opening, the result's heading, the alert, and also its Escape and Tab-trap listener, found by the review) these are now layout effects; focus calls made straight in a handler are unchanged. Each element that appears after a reply has a focus-on-appear check in `setup.spec.mjs`, `signin.spec.mjs` or `invitation.spec.mjs` (`watchFocusOnAppear`, and `watchFocusOnAppearFromLoad` for a view shown as a page opens, in `browser-tests/two-step-helpers.mjs`). With the effects turned back into passive ones on purpose, every check failed in both projects, except the invite panel's Email field, which only webkit-iphone catches. Not checked, as shown only by a click: the empty form after "Invite another person". Status: closed.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 14): not applicable (closed). Its layout-effect and focus-on-appear rule binds story 1.6's new screens.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md` (Review Triage Log rows 11 and 13)
  summary: The sign-in page's first-step refusal alert and the "Sign-in cannot be checked" heading (`SignInUnknown`) now take focus in layout effects (spec 8, orchestrator ruling of 2026-11-23), but no test checks that they have focus as they appear, and `SignInUnknown`'s heading focus is not asserted at all.
  evidence: Story 1.5 spec 8 review, verification-gap finding 4 and blind-hunter finding 8: `signin.spec.mjs`'s "a wrong password and an unknown email get the same one message…" and "when the session read cannot be checked the page says so…" assert neither; reverting either to a passive `useEffect` passes every test. Both elements appear after a reply, so `watchFocusOnAppear` (now in `browser-tests/two-step-helpers.mjs`) can tell the two apart. Spec 8 changed `signin.spec.mjs` only where a sign-in test had to change, and none did. Status: open, addressed to story 1.5, a follow-up before its pull request, with the deliberate-breakage audit.
  update (2026-11-23, story 1.5's follow-up before its pull request): taken. "a wrong password and an unknown email…" checks that the alert has focus as its first refusal appears, and "when the session read cannot be checked…" asserts the heading's focus and checks it has focus as it appears, in each of the eight failure cases. With the sign-in page's effects turned back into passive ones on purpose, both failed in chromium and webkit-iphone. Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md` (build session's full browser run, 2026-11-23)
  summary: In the browser tests every request without its own `CF-Connecting-IP` is counted under one known address, 127.0.0.1, with the 20-failure limit over 15 minutes, not under the unknown address that has no limit, as `browser-tests/signin.spec.mjs`'s header comment says; failures from all spec files on a server therefore add up, and a file that adds failures can push a later file's tests into "Too many attempts".
  evidence: Miniflare's entry worker sets `CF-Connecting-IP` from the client's address when a request has none (`node_modules/miniflare/dist/src/workers/core/entry.worker.js`, line 5263, in the pinned version). Seen in spec 8's first full run: `two-step.spec.mjs`'s "Turn off: …" failed in both projects with the turn-off answered 429 ("Too many attempts. Wait 1 minute before trying again."), after `second-step.spec.mjs`'s unfinished second steps had added about ten failures to that address; the test passed alone and with only those two files, and the traces were kept outside the repository by the build session. Spec 8 gives each of its tests its own address (`addressFor` in `second-step.spec.mjs`), which settles its share. Remains: correct `signin.spec.mjs`'s comment and give the other files' failure-producing tests (`signin.spec.mjs`, `two-step.spec.mjs`, `invitation.spec.mjs`, `setup.spec.mjs`) their own addresses, or have `serve.mjs` strip the header, so no file depends on how many failures the others leave. Status: open, addressed to story 1.5, a follow-up before its pull request, with the deliberate-breakage audit. Owner confirmed by the orchestrator's ruling of 2026-11-23 (Claude, accepted on Kevin's instruction): not story 10.1, because this story's tests exposed it and the next test file added would trip it again.
  update (2026-11-23, story 1.5's follow-up before its pull request): taken. `signin.spec.mjs`'s header comment now says what happens. A new helper, `browser-tests/test-addresses.mjs`, gives a test its own address, `fd00:<file>:<repeat>:<line>::1` (counted by its /64, so distinct per file, test and repeat, and apart from `second-step.spec.mjs`'s 10.0.0.0/8 scheme). It is used by every test that leaves a counted failure: `signin.spec.mjs`'s wrong-password test, `setup.spec.mjs`'s wrong-code test, and `two-step.spec.mjs`'s Turn on, Fresh codes and Turn off (including their sign-ins through the API, which `signInWithPassword` and `signInWithRecoveryCode` now accept an `address` for). `invitation.spec.mjs` leaves no counted failure. The three tests that exercise a limit on purpose keep their fixed 192.0.2.x addresses. `serve.mjs` was not changed. Status: closed.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 15): not applicable (closed). Story 1.6's tests that leave a counted failure use test-addresses.mjs.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md` (orchestrator's check, 2026-11-23)
  summary: During the browser tests the local servers print "[WebServer] X [ERROR] HTTP connection failed: TLS handshake failed: received fatal alert: CertificateUnknown" (Chromium) or "… UnknownCA" (WebKit) for each new browser connection; nothing fails, but the lines bury the run's own output (2,603 in one full run).
  evidence: Story 1.5 spec 8's follow-up found the client. A throwaway probe on a sign-in server logged no line for 20 requests through Playwright request contexts (the `request` fixture and `playwright.request.newContext({ ignoreHTTPSErrors: true })`), then 8 lines (all `CertificateUnknown`) for one page load in Chromium and 11 (all `UnknownCA`) in WebKit. In a full run every `CertificateUnknown` line falls in the chromium tests and every `UnknownCA` line in the webkit-iphone tests. So each browser rejects Wrangler's self-signed local certificate on a new connection, sending that alert, and Playwright's `ignoreHTTPSErrors` (set for every project and test context in `browser-tests/playwright.config.mjs`) then lets the page go ahead. It predates spec 8: `signin.spec.mjs` alone logged 614 lines (186 `CertificateUnknown`, 428 `UnknownCA`) at `640d17d` and 599 (185, 414) at `1c3f3d4`, with all 42 tests passing both times. Spec 8's tests add lines only by opening pages. Options: serve the tests with a certificate from a test-only authority the browsers trust (Wrangler's `--https-key-path` and `--https-cert-path`; Chromium can take the authority's fingerprint by launch argument, WebKit is harder), or have `serve.mjs` drop exactly these lines from the server's error output. Unverified: whether the extra connections play a part in the `net::ERR_NO_BUFFER_SPACE` entry above. Status: open, proposed for story 10.1 (Acceptance fixtures and the workload manifest), with the `net::ERR_NO_BUFFER_SPACE` entry, as both are about how the browser tests start their servers; the orchestrator may assign it to story 1.5's follow-up before its pull request instead.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-follow-up-focus-and-test-addresses-plan.md` (Review Triage Log, blind-hunter finding 3)
  summary: `site-studio/server/api/clientAddress.ts`'s header comment says that without the `CF-Connecting-IP` header, "as on the local runtime, every request shares one bucket"; on the local runtime Miniflare sets the header to the client's address (127.0.0.1), so such requests are counted under that known address, with its limits, not under the unknown bucket.
  evidence: `node_modules/miniflare/dist/src/workers/core/entry.worker.js`, line 5263 (miniflare 5.20261116.0-beta under wrangler 4.164.0), sets the header only when it is absent; story 1.5's follow-up corrected the same claim in `browser-tests/signin.spec.mjs` and `browser-tests/test-addresses.mjs`, but its task forbade changes to `server/`. A comment only: no rule changes. Proposed owner: stories 2.21 and 2.22, which the comment itself names for how the self-hosted web server sets or strips the header, and which will edit that file. Status: open.
  update (2026-11-24, orchestrator ruling of 2026-11-24, Claude, accepted on Kevin's instruction, which lifted the ban on `server/` for this comment alone): taken in story 1.5's follow-up. The comment now says that under Wrangler's local runtime (Miniflare) a request without the header is given the client's address, 127.0.0.1, and counted under that known address, and that the unknown bucket applies only where nothing sets the header. What it says about stories 2.21 and 2.22 is unchanged; no code changed. Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-acceptance-on-cloudflare-plan.md` ("Fix after pull request 13's CI (2026-11-24)", review of `1959d97`: Blind Hunter 2, Edge Case Hunter 1, 2 and 3)
  summary: Off Windows, `deploy/acceptance/two-step.mjs` stops its `wrangler tail` badly, in three ways.
    - `killTree` sends SIGKILL to Wrangler's launcher (`bin/wrangler.js`) only. Its child (`wrangler-dist/cli.js`) keeps the pipes open, so the tail's `stop()` waits the full 15 seconds (`TAIL_STOP_LIMIT_MS`) and leaves the tail running.
    - After a stop that hit the time limit, tail events can still reach `onText`, and the open pipes can keep Node running.
    - A tail child that closes after the limit is missing from check 7's exit record.
  evidence:
    - Read in the pinned source: `node_modules/wrangler/bin/wrangler.js` spawns `cli.js` with inherited standard input, output and error plus an IPC channel, and forwards only SIGINT and SIGTERM to it. SIGKILL cannot be forwarded. On Windows, `taskkill /T` ends the whole tree.
    - Not run off Windows. Whether `cli.js` exits by itself when its IPC channel disconnects is unconfirmed.
    - None of this changes the deployed run of 2026-11-24. That run was made on Windows, and its tail child closed when stopped (check 7 records its exit).
  why deferred: orchestrator ruling of 2026-11-24 (Claude, accepted on Kevin's instruction). The script is run only from this Windows workstation, and none of the three changes the run of 2026-11-24.
  owner: whoever first runs or adapts `deploy/acceptance/two-step.mjs` off Windows. In any case, the next story whose deployed acceptance run reuses its tail code; story 1.6's spec writer checks. Possible fixes: spawn the tail detached and end its process group, or send SIGTERM (which the launcher forwards); destroy the child's pipes after a stop that hit the limit; record a late close.
  Status: open, deferred.
  update (2026-11-24, pull request 13, CodeRabbit review round 2, `review-round-2.md`): the deploy child is now started as its own process group off Windows (`detached`), and `killTree` sends SIGKILL to the group (also after the shell has exited), falling back to the child, so a timed-out or interrupted deploy no longer leaves npm and Wrangler holding the pipes. Side effects of the detached group off Windows, found by the round's review layers: the terminal's own signals (Ctrl-C, a hang-up) no longer reach npm and Wrangler, which depend on the script's abort handler; and if the script dies without running `killTree` (SIGKILL, a crash, or the second interrupt's `process.exit`), the deploy group runs on as an orphan until Wrangler ends or next writes to the closed pipe. The tail is not detached, so for it `killTree` still falls back to the direct child: the three points above stand for the tail. Status unchanged.
  update (2026-11-25, pull request 13, CodeRabbit review round 3, `review-round-3.md`): `killTree` now signals a process group only for a child started as one (the deploy, off Windows). A child that is not (the tail, Wrangler calls) gets SIGKILL itself while it runs, and nothing once it has exited, since its former process id may by then belong to another process. Status unchanged.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 16): deferred again, owner unchanged. Story 1.6's optional deployed run (draft spec 9) uses no wrangler tail and runs on Windows.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-1.md` (pull request 13, CodeRabbit review round 1, finding 1)
  summary: The deploy command now accepts `--url` for its key steps only when the address's host is one Wrangler reported for the deploy (an https target, a custom domain, or a route covering the whole host, `host/*`) and the address has no port; an installation reached only through an address Wrangler does not report (a wildcard route such as `*.example.com/*`, a route limited to a path, a separate proxy host, a host written in Unicode or with a trailing dot, or one of the routes Wrangler elides after its first nine) is refused and cannot run the key steps with this command.
  evidence: Orchestrator ruling of 2026-11-24 (Claude, accepted on Kevin's instruction), option (a). Before it, key state was read from the `--url` origin while secrets were listed, put and deleted on the Worker Wrangler named, so a wrong `--url` could make the command delete a correct key or generate a new key over stored secrets. The refusal is the safe failure: nothing is listed, put or deleted and no set-up code is issued; such an installation can still run the command without `--url` while its workers.dev address is on.
  owner: story 9.12 (The Cloudflare update workflow). Why: it is the next code that deploys to a Cloudflare installation and then talks to it, and it must decide the same thing, which address answers for the Worker it deployed; it can carry a stronger tie (for example asking the Worker for the version identifier Wrangler reported) and lift the refusal for wildcard routes and proxies. Story 9.14's published instructions should then say which addresses work.
  Status: open, deferred.
  update (2026-11-25, pull request 13, CodeRabbit review round 3, `review-round-3.md`; orchestrator ruling of 2026-11-25, option (c), Claude, accepted on Kevin's instruction): a reported `host/*` route can match the key-state path without serving it: if another Worker on the same zone has a narrower route covering `/api/v1/` on that host, Cloudflare sends the key-state request there, and that Worker answers directly (refusing redirects does not help). Its `mismatch` could then make the command delete a correct key it had just put. Whether a route Worker can also run in front of a custom-domain Worker on the same host is not verified in this project, so a custom domain is not claimed safe either. Not changed in code: without `--url` the command still reads only the workers.dev address (a first ruling the same day that made a custom domain or a `host/*` route the default was withdrawn the same day, as it extended this trust without opt-in); `--url` still accepts a reported custom domain or `host/*` route, as the operator's explicit choice, and the README now says that with it the command trusts that no other Worker's route on that host covers `/api/v1/`, and that the workers.dev address avoids the question. The proper fix is option (b), the Worker identifying itself in the state reply (for example the version identifier Wrangler reported), which touches the server, the Wrangler configuration and the settle wait's handling of older copies; this entry's owner takes it.
  update (2026-11-25, pull request 13, CodeRabbit review round 4, `review-round-4.md`; orchestrator ruling R4, Claude, accepted on Kevin's instruction): without `--url` the command now reads only a whole-host `https://` target whose host ends in `.workers.dev`, by the code rather than by Wrangler's output format. Residue for this entry: any `.workers.dev` host qualifies, not only the deployed Worker's own; the Worker identifying itself (option (b)) closes it. Status unchanged.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-1.md` (pull request 13, CodeRabbit review round 1, findings on `MyAccount.jsx` lines 92, 149 and 168 and `TwoStepSetup.jsx` lines 333 and 350)
  summary: Two wording gaps in My account and the set-up. (1) "Make fresh codes", "Turn off", "Continue" and "Turn on" do not change while their request is in flight. (2) With a key mismatch and no recovery codes left, the count line still says "Make a fresh set so you can still sign in if you lose your phone." although the fresh-codes button is hidden under a mismatch.
  evidence: (1) The buttons get `aria-disabled` and, in `account.css`, `cursor: progress` and the hover colour `#006c63`, which shows nothing on touch; the candidate label is the second step's "Checking…" (`wording.md`, Sign in, second step). (2) `MyAccount.jsx` shows the zero-count line from `recoveryCodesLeftLine` whenever two-step verification is on; round 1 made "You can still sign in with a recovery code." conditional on at least one code (orchestrator ruling of 2026-11-24, option (a)), but changing the count line needs new text. The orchestrator ruled both deferred to story 1.6 rather than adding wording in this round (ruling of 2026-11-24, Claude, accepted on Kevin's instruction); the one line this round did add, for `--url`, was ruled separately as part of finding 1.
  owner: story 1.6, which extends this dialog and its wording (profile, password, sessions); its spec writer adds the pending labels and a zero-codes-under-mismatch line to `wording.md`, or records why not.
  Status: open, deferred.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 17): taken by draft spec 6: wording.md has the pending labels and the zero-codes line under key_mismatch, pending D-17.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 17): D-17 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  Status: closed (2026-12-01, story 1.8 spec rulings, deferred-intake.md row 49): done in story 1.6 (spec 6, merged with pull request 14).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-1.md` (pull request 13, CodeRabbit review round 1, finding on `MyAccount.jsx` lines 316–318, fresh-codes half)
  summary: The fresh-codes file's "Account:" line comes from the email My account read when it opened; the fresh-codes reply carries no email, so if another tab switched the browser's session to another account while the dialog stayed open, and the person then typed that other account's password and a code from its app, the file would name the earlier account.
  evidence: `codesOutcome` (`src/account/twoStepClient.js`) maps the reply `{ recoveryCodes }` only; the server checks the session account's own password and current code (D-5), so codes go only to the account whose credentials were typed. The set-up half was fixed in round 1 (the file takes the start reply's email, D-12). Fixing this half needs the fresh-codes reply to carry the email (a reply shape change) or a session check before showing the codes, and the two-tab case is spec 7's known limit (finding 33).
  owner: story 1.6, which adds sessions and account switching to this dialog.
  Status: open, deferred.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 18): taken by draft specs 4 (the fresh-codes reply carries the email) and 6 (the file takes it), pending D-9.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 18): D-9 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 18): the fresh-codes reply's email is now spec 4b, not spec 4.
  Status: closed (2026-12-01, story 1.8 spec rulings, deferred-intake.md row 50): done in story 1.6 (specs 4b and 6, merged with pull request 14).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-2.md` (findings 1 and 2; orchestrator ruling of 2026-11-24, option (b))
  summary: When "Back to sign in" aborts a second-step request that the server had already completed, the server keeps a session whose token no browser holds (the browser dropped the reply), until it expires after 30 days.
  evidence: The abort is client-only (ruling (b)): the server cannot tell an abandoned reply from a delivered one. The orphaned session cannot be used (no one holds its token) but stays in the installation's session table. Note, the second residue of the same fix: the page signs out whenever it abandons a second step in flight (orchestrator ruling of 2026-11-24, option (a); its accepted cost is that a sign-in made in another tab meanwhile is signed out too); if that sign-out is not confirmed and no later sign-in follows, that session stays live in the browser while the page shows the sign-in form; a reload would then open the app as that account (the session read finds it), and only the next sign-in (which first retries the sign-out) or a sign-out ends it.
  owner: story 1.6 (the session list and ending sessions): its list should show such a session as one the person can end, or the story should prune sessions never presented after their creation.
  Status: open, deferred.
  update (2026-11-25, pull request 13, CodeRabbit review round 3, `review-round-3.md`; orchestrator ruling of 2026-11-25, option (b), Claude, accepted on Kevin's instruction): a third residue, across tabs. Tab A starts a second step; tab B signs in as another account and opens the app; A's success headers arrive (its session cookie replaces B's, which is shared by the whole browser) before A's body; the person presses "Back to sign in" in tab A, and that sign-out is not confirmed. Tab B, if it stays visible, still shows B while its requests now run as A, until it is hidden and shown again (the D-16 visibility check then reloads it as A). It takes two failures in a row (headers before the body, then an unconfirmed sign-out). The option left for story 1.6: after abandoning a second step, the page posts on a `BroadcastChannel`, and every other tab of the installation runs its visibility check at once; its end state would still show A in tab B, openly rather than mixed, so it narrows the window and does not remove the residue.
  update (2026-11-25, pull request 13, CodeRabbit review round 4, `review-round-4.md`; orchestrator ruling of 2026-11-25, Claude, accepted on Kevin's instruction): one more way into the second residue. When a second step's 200 whose body did not arrive is settled by a session read and that read fails, the page now signs out as "Back to sign in" does (round 3 left that session in place). If that sign-out is also not confirmed, the session stays in the browser while the page shows the refusal on the code form; the next submit of either form tries the sign-out once more, and otherwise the next visibility check or a reload opens that account. Status unchanged.
  update (2026-11-25, pull request 13, CodeRabbit review round 4, orchestrator verdict, Claude, accepted on Kevin's instruction): two paths of `SignInPage.jsx` this round added have no test. (1) The page going away (unmounted) while a code submit waits for a running sign-out: the `!mounted.current` half of the early return in `submitSecondStepForm`, which must send no code. (2) The one retry of an unconfirmed sign-out (`endAbandonedSession({ retry: true })`) confirmed after the page has gone: the page must reload. Story 1.6, which next touches session ending on this page, should add browser tests for both.
  update (2026-11-25, pull request 13, CodeRabbit review round 5, `review-round-5.md`; orchestrator ruling R2, Claude, accepted on Kevin's instruction): one more test for story 1.6, from CodeRabbit's review `6067079001`. The round 4 browser tests take the sign-out's `response` event as "sign-out answered", but that event fires when the headers arrive, and every sign-out route in `browser-tests/second-step.spec.mjs` delivers headers and body together; the page confirms a sign-out only from its body (`requestSignOut`, `signInClient.js`). So nothing shows that a submit waits for the body rather than the headers. Story 1.6 should add a test in which the sign-out's headers reach the page, its body is held, no code (or sign-in) is sent, and the request goes only once the body is released. The split looks cheap: an init-script fetch stub like that file's `holdSecondStepBody` (which already does this for the second-step path) pointed at `/api/v1/session/sign-out`. The submits' wait for the sign-out is unchanged by round 5, which changes only what a confirmed sign-out does next (it retires the visibility reads already started).
  update (2026-11-25, pull request 13, CodeRabbit review round 5, orchestrator verdicts, Claude, accepted on Kevin's instruction): round 5 fixed one case on the sign-in page (`SignInPage.jsx`, `main.jsx`). When `endAbandonedSession` confirms a sign-out, it calls `onSessionEnded`. `Start`'s `sessionEnded` then bumps the visibility check's generation (`sessionCheck`), so a D-16 visibility read started before the confirmation is ignored; it also reloads if a stale read had already set the session to signed in. Five items are left for story 1.6, which owns session ending on this page. (1) Tests: a stale visibility read held across the sign-out after "Back to sign in", and across the one retry (`endAbandonedSession({ retry: true })`), must not open the app; and an unconfirmed sign-out must not call `onSessionEnded`. Today only the failed-session-read entry is tested this way (the round 5 test in `browser-tests/second-step.spec.mjs`). (2) The password submit (`submit`) should return when the page has gone (`!mounted.current`) after `await finishLeftSignOut()`, as `submitSecondStepForm` already does. Otherwise a sign-in can still be sent while a confirmed sign-out reloads the page. (3) Round 3's reload in `endAbandonedSession` (`if (!mounted.current) window.location.reload()`) also fires when the page went for reasons other than the app opening: a reviewer link arriving by hash change, or "Sign-in cannot be checked". Typing on those pages is then lost. Now that `sessionEnded` reloads when the app has been given a signed-in session, this reload could be narrowed to that case. (4) Two further stale-read gaps. `endLeftSession` (a late success after Back while the page is still shown) has the same gap as the one fixed: it should also call `onSessionEnded` when its sign-out is confirmed. The account menu's sign-out, and the other `onSignedOut`, `onSignedIn` and `onRetry` calls in `main.jsx`, leave a window of under a frame, between `applySession` and React's commit, in which a visibility read that resolves applies an out-of-date answer; bumping `sessionCheck` in those calls would close it. (5) Possible flake: the round 5 test holds a session read, and since its triage it fails if the hold outlasts `readSession`'s own 5-second deadline (`STATE_TIMEOUT_MS`, `setupState.js`). If it flakes under load, stub that deadline in the test rather than removing the assertion, which stops a timed-out read from passing the test without the fix.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 19): the orphaned session taken by draft specs 2, 4 and 6: the idle limit ends it 24 hours after its sign-in, it is listed, and Sign out everywhere else ends it; no per-session sign-out, pending D-2 and D-7.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 19): D-2 and D-7 were ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 19): the orphaned session's idle limit is now spec 2a; its listing and ending are spec 2b and spec 4b.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 20): round 3's cross-tab residue taken by draft spec 7: a BroadcastChannel message makes other tabs check at once, pending D-11; it narrows the window, as this entry says.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 20): now taken by spec 7b, not spec 7: one BroadcastChannel per tab, posted only for the tab's own changes, and the account-changing routes refuse account_changed when the page shows another account (D-8, D-11 as ruled).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 52): taken by story 1.7 specs 2 and 4 for project data (D-4): the draft's owner is checked in the same transaction as every write, so a tab still showing account A cannot write A's draft back after B claimed it. The residue for other requests stays as story 1.6's D-11 records.
  update (2026-11-30, story 1.7 spec 2, built): the module side is built: the draft database opens at version 2, and a write by an adapter whose account is not the recorded owner is refused inside its own transaction (`tests/project-data-owner.test.mjs`, "Stale write" and "Version 1 code"). Spec 4 keeps the page side.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 52): taken by story 1.8 specs 2, 4 and 5: the page binding (`account_changed`) is decided by the gate from the route's declared `accountId`, in the same step as the work; the residue for other requests stays as story 1.6's D-11 records.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 21): round 4's unconfirmed failed-read sign-out taken in part by draft specs 2, 6 and 7 (bounded by the idle limit, listed and ended in My account, other tabs told); the browser-side residue stays a known limit, pending D-12.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 21): the draft line above is corrected. The session is listed on the person's other devices and ended there by Sign out everywhere else, not in this browser's My account, which the sign-in form hides (D-12 reworded, review finding 30); specs 2, 6, 7a1 and 7b.
  update (2026-11-26, story 1.6 spec, split of specs 2 and 4, deferred-intake.md row 21): specs 2 and 4 are now 2a/2b and 4a/4b; the bound by the idle limit is spec 2a, the listing and ending spec 2b.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 22, 23): round 4's two untested paths taken by draft spec 5 (the sign-in page's leftovers), browser tests.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 24): round 5's sign-out body-versus-headers test taken by draft spec 5.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 25 to 29): round 5's items (1) to (5) taken by draft spec 5; item (3) pending D-13; item (5) changes the test only if it flakes in spec 5's runs.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 25 to 29): D-13 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-27, story 1.6 spec 5, `stories/5-sign-in-page-leftovers.md`, deferred-intake.md rows 22 to 29): closed by spec 5's commit on `story/1.6`: round 4's two untested paths, round 5's body-versus-headers test (R2) and round 5's items (1) to (5) (browser tests named in the spec file; the password submit's guard; the reloads narrowed to `sessionEnded`, D-13; `endLeftSession` calling `onSessionEnded`; `sessionCheck` advanced by `onSignedIn`, `onSignedOut`, `onRetry` and the sign-in page's sends and replies, ruling 1). Item (5): the round 5 test passed 10 of 10 in each project, so it is unchanged. The entry's other items (the orphaned session, the cross-tab residue, the unconfirmed sign-out) keep the status their own lines give.
  update (2026-12-26, SCRUM-293, `_bmad-output/spec-epic-12-limits-5-2-leaving-the-second-step.md`; Claude, accepted on the product owner's instruction): leaving the second step no longer signs out. It ends the pending sign-in and the session of its own run, whatever the browser holds, so the session no browser holds is ended and a sign-in made in another tab stays. An unconfirmed leave is tried again at each later submit or leave. The orphaned session and the cost to another tab's sign-in are closed; a session left in the browser when the leave is not confirmed, and a visible tab whose requests run as another account, stay as `accepted-limits.md` says (story 1.5 rows 29, 49 and 51, story 1.6 rows 26 and 27). Status: closed in part (2026-12-26).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-1.md` (findings 12 and 13, and the round's review layers)
  summary: Round 1 made the second step decide with a clock read inside its deciding transaction; the same entry-time pattern remains in `SignInStore.attempt()` (the password step), in `twoStepStore`'s account checks (`accountCheck` then `countAttempt(…, now)`), in `confirmTwoStep` (the 10-minute set-up limit, the session check and `turned_on_at` after its awaits) and in `renewRecoveryCodes`; and `raiseCount` writes `last_failure_at = now` with no `max()`.
  evidence: Reported by the server subagent and the Blind Hunter layer of round 1, read in the code; not a CodeRabbit finding. The window is the time of each operation's cryptography (a scrypt hash runs outside the object, so the store-side awaits are short). The effect is a wait that ends a little early, or a set-up or ticket honoured up to that long after its limit. The general fix is `MAX(last_failure_at, ?)` in `raiseCount` plus a deciding clock in each operation, as `secondStep` now has.
  owner: story 1.6 (it adds password changes and sessions to these stores); its spec writer takes it or records why not.
  Status: open, deferred.
  update (2026-11-26, story 1.6 spec, draft, deferred-intake.md row 30): taken by draft spec 1 (the deciding clock in the stores), pending D-15.
  update (2026-11-26, story 1.6 spec, rulings applied, deferred-intake.md row 30): D-15 was ruled on 2026-11-26 (Claude, accepted on Kevin's instruction), as recommended with the review's amendments; the verdict above stands; see story 1.6's decisions.md for the ruled text.
  update (2026-11-26, orchestrator): closed by story 1.6 spec 1, commit 4fe29b0.

## Deferred from: story 1.6 spec rulings (2026-11-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/review-spec.md` (finding 28)
  summary: My account's session list shows where a session last acted (a counted use), not where it was last seen. A copied session cookie used only to read leaves the row's address and place as they were, so the list cannot show a reader that never acts.
  evidence: Ruled as a stated limit in story 1.6's D-4 (Claude, accepted on Kevin's instruction, 2026-11-26). GETs never record use (story 1.3's D-4 amended), so nothing writes on a read. Story 1.14's activity log is where reads by address would be recorded, if it records them.
  owner: story 1.14 (the activity log); its spec writer decides whether reads by address are logged, or records why not.
  Status: open, deferred.
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I14): closed by the story 1.14 spec, D-13 ruled (a) by Kevin, 2026-12-09: reads are not logged, because a GET writes nothing by design (story 1.3's D-4 amended) and logging reads would grow the log with ordinary use; story 1.6's limit 8 stands as a post-proof-of-concept limit (story 1.14's limit 7).
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as ruled: no read writes an entry; `server-tests/activity-routes.test.ts` "answers an administrator the entries newest first, with the reply's shape, and writes nothing" reads the log and finds it unchanged, and "Route sweep" shows the read is the only route under `/api/v1/activity`.
  Status: closed (2026-12-10; D-13, Kevin's): reads are not logged; story 1.6's limit 8 stands as story 1.14's limit 7, a post-proof-of-concept limit (`accepted-limits.md`).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/review-spec.md` (finding 31)
  summary: Standing rule 1 (a base version for edits) is read in story 1.6 as covering shared project records; the account name is the person's own field, saved last write wins, with the page's accountId checked by the route.
  evidence: Ruled in story 1.6's SPEC.md "Constraints" as a reading for Kevin to confirm (Claude, accepted on Kevin's instruction, 2026-11-26). UX S-30 later lets an administrator rename a person, which makes the name a field two people can edit.
  owner: story 1.9 (installation roles, S-30); its spec writer revisits the reading for the administrator's rename (a base version, or a stated last-write-wins rule).
  Status: open, deferred.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 55): taken by story 1.8 spec 3 for memberships: each role change and removal carries a base version (`membership_changed`, D-10). The administrator's rename reading stays with story 1.9.
  update (2026-12-01, story 1.8 spec 3, built): the role change and removal take `version` and refuse `membership_changed` for another version, a removed row or none, writing nothing; the add takes none (D-10), its conflict is `member_exists`, and an add after a removal takes the next version so an older page is refused. `membership-routes.test.ts` "refuses membership_changed … (row 55)". Owner of the rename reading unchanged.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row A2; D-3 ruled by Kevin, "(a) for both"): taken in part by story 1.9 spec 1: `users.version` is raised by every change of an account's name, role or active state, the person's own rename included, and the three account changes carry it (`user_changed`). Kevin's ruling also confirms story 1.6's reading for a person's own rename: it carries no version. Remaining owner: story 1.10, whose administrator rename carries `users.version`.
  update (2026-12-02, story 1.9 spec 1, built): `users.version` added; `accountStore.ts` `changeName` raises it by one in its write and still takes no version; `accountRole` carries it and refuses `user_changed`. `account-store.test.ts` "raises the account's version by one with every rename, taking no version; …" and `account-admin-routes.test.ts` "is raised by the person's own rename, so an administrator's page from before it is refused; the rename itself takes no version". Deactivate and reactivate carry it in spec 2. Remaining owner unchanged: story 1.10 (the administrator's rename).
  update (2026-12-03, story 1.10 spec, rulings applied, deferred-intake.md row A1; D-10, Claude, accepted on Kevin's instruction): taken by story 1.10 spec 2: a new administrator route `accountRename` carries `users.version` and refuses `user_changed` for another; an unchanged name writes nothing and keeps the version; the person's own `accountName` is unchanged. Open until spec 2 is built, then closed.
  update (2026-12-04, story 1.10 spec 2, built; recorded by the whole-story review, finding 5): `accountRename` carries `users.version`, refuses `user_changed` for another and writes nothing for an unchanged name; the person's own `accountName` is unchanged. `server-tests/account-admin-changes.test.ts` "the administrator's rename (D-10; deferred row A1)" ("renames at the current version, …; the same name answers the entry and writes nothing", "refuses user_changed after the person renamed themselves, writing nothing"); on the page, `browser-tests/user-detail.spec.mjs` "Stale: …". Status: closed (2026-12-04).

## Deferred from: story 1.6 spec 1 review (2026-11-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-deciding-clock-in-the-stores-plan.md` (Review Triage Log, row 8)
  summary: In workerd, `Date.now()` is said to advance only across I/O, so the deciding clock `() => Date.now()` may read the entry time during the stores' `crypto.subtle` work and synchronous SQL, and D-15's guard (like `secondStep`'s) may rarely fire on Cloudflare or self-hosted.
  evidence: Unverified (maybe-false; medium if true). Raised by two review layers from the runtime's documented timer behaviour; every test stubs `Date.now`, so none shows the clock moving. `Math.max(now, …)` keeps the reading harmless either way. Settled by an unstubbed run that measures `Date.now()` before and after these awaits in workerd and on Cloudflare.
  owner: the story 1.6 orchestrator, for a ruling with Kevin (accept as a stated limit of D-15, or measure it, for example in the optional deployed run of spec 9).
  Status: open, deferred.
  update (2026-11-26, orchestrator ruling, Claude, accepted on Kevin's instruction): no code change. To be measured on the next deployed run on the test account (story 1.6 spec 9 if Kevin approves it, otherwise story 1.18): whether the clock read after scrypt in the installation object differs from the request's time. Until then the deciding clock is at worst equal to the request's time, which is the behaviour before spec 1.
  update (2026-12-19; Claude, accepted on the product owner's instruction): measured in story 1.18's real run: inside a Durable Object the clock read after a password hash was 0 ms later on Cloudflare (three calls) and 207 to 209 ms later self-hosted. The figures are known; the ruling on story 1.6's D-15 guard stays open (the product owner's).

## Deferred from: story 1.6 spec 2b review (2026-11-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-session-list-ending-others-rotation-and-tombstone-plan.md` (Review Triage Log, row 10)
  summary: If "Sign out everywhere else" commits but its reply never reaches the browser, the browser keeps only the rotated-away cookie, which grants nothing, so the current device is signed out with the others.
  evidence: Raised by the Blind Hunter and the Edge Case Hunter in round 1, read in the code: `endOtherSessions` rotates the current session in its step and is correctly not retried after a bare reset. The same holds for spec 3's password change. The person signs in again; the session-ended state (spec 7a1) shows the dialog. Options: accept it as a stated cost of the rotation (finding 4), or make a repeat within 60 s on the old cookie answer the same new token (a stored mapping, a new design).
  owner: story 1.6 spec 4b (the sign-out-others and password routes); its builder records how the route and the page meet a lost reply, after the orchestrator's ruling.
  Status: open, deferred.
  update (2026-11-26, orchestrator ruling, Claude, accepted on Kevin's instruction; recorded by story 1.6 spec 4b's build session): accepted as a stated cost of the rotation (finding 4). A lost reply to a password change or to "Sign out everywhere else" leaves the browser with the rotated-away cookie, so that device is signed out too; no repeat-answers-the-same-token mechanism is built. How the two meet: both routes are never retried after a bare reset (`server/api/handlers.ts`), and the old cookie is then a tombstone for 60 seconds and a dead session after that, so the page's next request finds the session ended (spec 7a1's dialog); for the password form the page shows `wording.md`'s no-answer line, "The change may have been made. If your current password no longer works, sign in with the new one." (spec 6), which fits this cost unchanged. Status: closed.

## Deferred from: story 1.6 spec 3 review (2026-11-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-name-and-password-change-in-the-store-plan.md` (Review Triage Log, row 4)
  summary: The password change's ticket records the stored hash's identity (`hash_identity`), but `changePassword` does not compare it, so a hash replaced between the check and the completion without ending the presenting session would be overwritten by a success the Worker checked against the old hash.
  evidence: Raised by the Blind Hunter and the Edge Case Hunter in round 1 and read in the code (`accountStore.ts`, `changePassword`). The frozen spec rules "No refusal for a hash changed since the check: a second change in flight meets a rotated-away session first". That holds today, because a password change is the only writer of a hash and it rotates the presenting session and ends every other one. A later writer that leaves sessions alive (an administrator's reset link, CA-54, which leaves the current password working until the link is used) would make the case reachable.
  owner: story 1.11 (administration: reset links); its spec writer decides whether `changePassword` compares the ticket's `hash_identity` (refused `account_password_wrong`, as `checkedAccount` does) once a second writer of hashes exists.
  Status: open, deferred.
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R3; D-23): taken by story 1.11 spec 2: `changePassword` compares the ticket's `hash_identity` and refuses `account_password_wrong` on a difference; a reset link's use also ends every session and ticket in its step. Owner: story 1.11.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): built by story 1.11 spec 2: `changePassword` in `server/installation/accountStore.ts` compares them (`server-tests/account-store.test.ts` "Ticket identity"). Status: closed (2026-12-25).

## Deferred from: story 1.6 spec 5 review (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-sign-in-page-leftovers-plan.md` (Review Triage Log, row 10)
  summary: The session reads that `onSignedIn` and `onRetry` make in `main.jsx` are applied without a generation check, so a visibility read started after them that answers first can be overwritten by their older answer, against the D-16 effect's rule that an out-of-date answer never replaces a newer one.
  evidence: Raised by the Blind Hunter and the Edge Case Hunter and read in the code (`main.jsx`, the `Signed` callbacks); pre-existing (story 1.4 added the read; spec 5 only added the bump before it). The overwrite needs a visibility read started and answered during that one read, with a different answer; no harmful case was shown. The obvious guard (drop the callback's read when the generation moved) is not trivial: a newer visibility read that fails is itself ignored, which would leave a person who has just signed in on the sign-in page.
  owner: story 1.6 spec 7a1 (`7a1-session-ended-state-and-dialog`), which reworks `main.jsx`'s session kinds and these callbacks; its builder decides whether those reads take a generation, or records why not.
  Status: open, deferred.
  update (2026-11-27, story 1.6 spec 7a1, `stories/7a1-session-ended-state-and-dialog.md`): closed by spec 7a1's commit on `story/1.6`. Not a generation (the trap this entry names): `onSignedIn` and `onRetry` now share `signedInFromPage`, which still advances `sessionCheck` first (retiring older reads) and then applies its read unless another session state was applied while it ran (`sessionApplied`, counted in `applySession`). So a visibility read started after it that answers first is not overwritten, and a newer read that fails or is still running does not leave the person on the sign-in page. The dialog's own sign-in read (`signedInAgain`) takes a generation, as the state table's E6 says. Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-sign-in-page-leftovers-plan.md` (Review Triage Log, row 11)
  summary: The CI browser job's 30-minute limit (`.github/workflows/test.yml`) may now be too short for the whole browser suite, which runs with one worker and gains 26 tests (13 per project) in spec 5.
  evidence: Unverified (maybe-false; medium if true). Raised by the Verification Gap layer. Locally on this slow machine the suite took 27.3 to 44.6 minutes before spec 5 (spec 4b and story 1.5 round 5 records), and spec 5's new tests took 12.2 minutes for 24 of them; on CI, story 1.5 round 5 recorded a pull request run of 19.5 minutes on round 4's commit (210 tests). Settled by the next CI run of the pushed branch: its browser job's duration against the limit.
  owner: story 10.1 (the browser harness, as the orchestrator named it for the harness's known flake); its spec writer, or the orchestrator when the branch is pushed, decides whether to raise the limit or split the job.
  Status: open, deferred.
  update (2026-11-30, story 1.7 spec rulings, on the orchestrator's instruction): closed on 2026-11-30 by pull request 15, which runs the browser tests in five shards per project; the slowest shard took about 13.5 minutes. Status: closed.

## Deferred from: story 1.6 spec 3's date-dependence fix (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-name-and-password-change-in-the-store-plan.md` (the date-dependent test in `server-tests/account-store.test.ts`, fixed in commit 5068945)
  summary: The sweep that followed the date-dependent test in `account-store.test.ts` (commit 5068945) covered the twelve server test files with a fixed `T0`, by running the suite with `T0` in 2020 and in 2040; test files without a fixed time (the route tests and others) were not checked for other dependence on the real clock (a run crossing midnight or a limit), and the browser suite was not swept.
  evidence: spec 3's build session's report of 2026-11-27; no failure seen.
  owner: story 10.1 (test harness).
  Status: open, deferred. Recorded by orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27).

## Deferred from: story 1.6 spec 6 review (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-my-account-profile-password-and-sessions-plan.md` (Review Triage Log, row 2)
  summary: My account lets a password change and "Sign out everywhere else" be in flight at the same time; both rotate the session's token, so the one that reaches the server second is answered `not_signed_in`, which spec 6 still sends to `onSignedOut`, and the page shows the sign-in page although the browser holds a live session.
  evidence: Raised by the Blind Hunter in spec 6's round 1 and read in the code: each form guards only its own double submit. Spec 6's frozen block keeps today's `onSignedOut` call for `not_signed_in` ("spec 7a2 changes it"), and D-5's ruling on a second change in flight relies on E1's session read ("That did not go through because your session was renewed meanwhile. Try again."), which spec 7a2 builds. No test covers it.
  owner: story 1.6 spec 7a2 (`7a2-refused-requests-reach-the-dialog`); its builder makes the password change's and the sign-out of others' `not_signed_in` take E1's read, and adds a test with both in flight.
  Status: closed by spec 7a2's commit ("Story 1.6 spec 7a2: refused requests reach the dialog", 2026-11-27): both forms send `not_signed_in` to `onSessionLost`; test "Both in flight: …" in `session-in-place.spec.mjs`, both projects.

## Deferred from: story 1.6 spec 7a1 review (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-session-ended-state-and-dialog-plan.md` (Review Triage Log, row 11)
  summary: `SPEC.md`'s Deferral rule names the full sign-in page as well as the dialog ("in the dialog or on the full page"), but spec 7a1 defers visibility reads only while the session-ended dialog's sign-in, second step or sign-outs are in flight, as its own Always says; on the full page the generation rule still only retires a read in flight across a sign-in.
  evidence: Raised by the Blind Hunter (the reading was in the build record but tracked nowhere). On the full page no state is lost either way (a retired read changes nothing; the sign-in's own read applies), and deferring there would add a read after every full-page sign-in. Spec 7b adds message-started reads, which the same rule covers.
  owner: story 1.6 spec 7b (`7b-use-ping-and-cross-tab-message`); its builder defers visibility and message-started reads on the full page too, coalesced into one, or records why not.
  Status: closed, not built, by orchestrator ruling of 2026-11-28 (Claude, accepted on Kevin's instruction), with story 1.6 spec 7b's commit. Reason: the deferral exists to protect what the session-ended dialog keeps on the page; on the full sign-in page nothing is kept, and the generation rule already stops a stale read being applied. Spec 5's round-5 path (`second-step.spec.mjs` 662: a visibility read during an in-flight second step finds the stored session and opens the app) and spec 7a1's settlement of spec 5's row 10 (`session-in-place.spec.mjs` 665) rely on those reads running there at once. Spec 7b built full-page deferral first and those two tests failed in both projects. In the dialog, visibility and message-started reads are held and coalesced into one. On the full page, a message-started read runs at once, as a visibility read does. Test: "Not deferred on the full sign-in page: …" in `browser-tests/session-use.spec.mjs`. `SPEC.md`'s Deferral rule carries a dated note.

## Deferred from: story 1.6 spec 7a1's resume of My account (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-session-ended-state-and-dialog-plan.md` (build record, "My account re-runs its load"; leftover note 3)
  summary: When the session-ended dialog closes after a same-account sign-in, My account's `onResume` runs `load`, which sets the two-step section's view to the overview, so recovery codes on screen that the person has not yet saved (the `codes` view), or a set-up step in progress, are lost.
  evidence: Spec 7a1's builder's leftover note 3, read in `MyAccount.jsx` (`load` ends with `setView(ok ? 'overview' : 'failed')`).
  owner: story 1.6 spec 7a2 (`7a2-refused-requests-reach-the-dialog`); its builder makes the resume read the data again without changing the two-step view while it shows codes or a set-up step, with a test in both projects.
  Status: closed by spec 7a2's commit ("Story 1.6 spec 7a2: refused requests reach the dialog", 2026-11-27): the resume reads again and keeps the `setup`, `fresh`, `codes` and `off` views; tests "Resume keeps the two-step view: …" (a set-up step, fresh codes, the turn-off form) in `session-in-place.spec.mjs`, both projects. Recorded by orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27).

## Deferred from: story 1.6 spec 7a1's follow-up review (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-session-ended-state-and-dialog-plan.md` (Review round 2, row 3)
  summary: With one of the app's own pop-ups open (a native modal) under the session-ended dialog, a close request that is not a key press (Android's back gesture, a VoiceOver escape gesture) may close the app's pop-up beneath, or both, because close watchers opened without user activation are grouped and a refused `cancel` is then not honoured; the pop-up's `onCancel` runs `closeModal`, losing what it held.
  evidence: Unverified (maybe-false; medium if true). Raised by the review layer of spec 7a1's follow-up from the HTML close-watcher rules; Escape on a keyboard is safe (the dialog's capture handler refuses it before any close request, and the dialog reopens if closed), but neither browser project can send a close request that is not a key press, so it could not be checked here. Settled by a manual check on an Android phone in Chrome and on an iPhone with VoiceOver, with the Review the design pop-up open when the session ends.
  owner: story 10.6 (show the tasks on real devices and browsers), with the check as written above: on an Android phone in Chrome and on an iPhone with VoiceOver, with the Review the design pop-up open when the session ends, a back gesture or an escape gesture must not close the pop-up beneath the session-ended dialog, nor the dialog. (Was: story 1.6 spec 7a2.)
  2026-11-27: owner changed from story 1.6 spec 7a2 to story 10.6 by orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27): the manual phone check is not spec 7a2's. As a precaution only, spec 7a2 added `closedby="none"` to the session-ended `<dialog>` (`src/main.jsx`); it is unverified on phones, and neither browser project can send a close request that is not a key press.
  Status: open, deferred.

## Deferred from: story 1.6 spec 6's untested review fixes (2026-11-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-my-account-profile-password-and-sessions-plan.md` (Review Triage Log, rows 1, 3 and 4)
  summary: No test reaches three of spec 6's review fixes in `MyAccount.jsx` and `main.jsx`: Close and Escape held while a name, password or sign-out-others request is in flight (row 1); `accountChanged` applying a signed-out or other-account answer (row 3); the account read again after a sign-out-others refusal or no answer, and a password change with no answer (row 4).
  evidence: Orchestrator ruling of 2026-11-27 on spec 6's build (Claude, accepted on Kevin's instruction), recorded in spec 6's file.
  owner: story 1.6 spec 7a2 (`7a2-refused-requests-reach-the-dialog`); its builder adds a test for each in both projects, or says why one cannot be written.
  Status: closed by spec 7a2's commit ("Story 1.6 spec 7a2: refused requests reach the dialog", 2026-11-27): tests "Close and Escape held: …" (row 1), "After a saved name: …" (row 3) and "Read again after an unsettled change: …" (row 4) in `session-in-place.spec.mjs`, both projects. Recorded by orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27).

## Deferred from: story 1.6, pull request 14, CodeRabbit review round 1 (2026-11-28)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-1-plan.md` (finding 26, `src/account/pendingInput.js` ~133)
  summary: `removePendingIfEquals` reads the entry and then removes it in two steps, so another tab's name written between the read and the removal can be removed with it; compare and delete is not atomic across tabs.
  evidence: Holds as described. Web Storage gives no lock across tabs, so closing the gap needs cross-tab locking (Web Locks, or a lock record kept in storage). The window is the few milliseconds between two synchronous storage calls, on one display-name field, after a save in another tab. The lost value is a name not yet saved; it is still on that other tab's screen and in its memory, and its next keystroke writes it again.
  owner: none named. Revisit if pending input grows beyond the display name (more fields, or content where losing a draft costs more).
  Status: declined by orchestrator ruling of 2026-11-28 (Kevin approved the orchestrator's recommended verdicts the same day: "Yes, start the fixes"); open as a known limit.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-1-plan.md` (finding 27, `src/account/pendingInput.js` ~144)
  summary: `removePending` returns nothing when `storage.removeItem` throws, so a deliberate sign-out that confirmed "Sign out and remove it" cannot tell the person the removal failed; the entry could stay in storage.
  evidence: Holds as described. It happens only when storage throws on a removal after the entry was written. The spec already rules that storage that throws gives no warning (spec 8's frozen block, "No storage … sign-out has no warning"). The entry is offered only to its own account, after that account signs in again in this browser, and is purged at 7 days.
  owner: none named.
  Status: declined by orchestrator ruling of 2026-11-28 (Kevin approved the orchestrator's recommended verdicts the same day); open as a known limit.
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 62): taken by story 1.7 specs 2 and 4 for project data (D-4): a claim that fails (IndexedDB or a throwing localStorage) rejects and opens no project, tested with a failing stub. The pending-input limit itself is unchanged.
  update (2026-11-30, story 1.7 spec 2, built): the module side is built: `claimProjectData` rejects with reason `blocked` or `failed` on a failing or blocked open, a failing transaction or a throwing localStorage, and a retry after a throw leaves no review key (`tests/project-data-owner.test.mjs`). Spec 4 keeps the page side.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-1-plan.md` (finding 6; spec 8's triage row 19)
  summary: In two tabs where tab 2 still shows account A and B has signed in elsewhere in the browser, Save name in tab 2 sends A's typed name with A's `accountId` under B's cookie; the server refuses it `account_changed` and stores nothing, but the name is sent.
  evidence: Holds as described. The page cannot know that the cookie changed before it sends. Finding 2 of the same round binds My account to the page's account, which closes the case where the dialog is first opened after the change (no Profile, and so no A's name, is drawn for B's read). Spec 8's triage row 19 said the claim was false; it is corrected by a dated note in that file (the name is sent and refused).
  owner: none named.
  Status: declined (no code change) by orchestrator ruling of 2026-11-28 (Kevin approved the orchestrator's recommended verdicts the same day).
  update (2026-11-30, story 1.7 spec, draft, deferred-intake.md row 63): taken by story 1.7 spec 1 (D-14, awaiting the orchestrator): the create-project request carries the page's accountId and is refused account_changed when the session's account differs, so the creator recorded is the account the page showed.
  update (2026-11-30, story 1.7 spec 1, built): the store compares `accountId` before the role check; `project-routes.test.ts` "refuses a create from a page showing another account account_changed, writing nothing (D-14)". Story 1.8's intake should keep this page binding when it removes the stop-gap role checks.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 62): taken by story 1.8 specs 2, 4 and 5: the binding is moved into the gate (D-9) and kept for every route that declares it.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row B6): taken by story 1.9 specs 1 and 2 as a constraint: the three account changes declare the page binding (`bindsAccount`); the person acted on is `userId`, never the binding field (D-4).
  update (2026-12-02, story 1.9 spec 1, built): `accountRole` declares `bindsAccount: true` and names the person `userId`; pinned in `route-classes.test.ts` "name the project field and the page binding exactly where D-3 does" and shown in `account-admin-routes.test.ts` "refuses a role change whose page shows another account account_changed, before the role, writing nothing".
  update (2026-12-02, story 1.9 spec 2, built): `accountDeactivate` and `accountReactivate` declare `bindsAccount: true` and name the person `userId`; pinned in `route-classes.test.ts` and shown in `account-admin-routes.test.ts` "refuses a standard user, an Editor of a project included, administrator_only; without a session or with an ended one not_signed_in; another page's account account_changed; writing nothing".
  update (2026-12-25, SCRUM-298): the four signed-in two-step changes now declare the binding too (`two-step-routes.test.ts` "the page's account (SCRUM-298)"). The residue recorded here is the same for them: what was typed is sent, and refused before it is checked or counted.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-1-plan.md` (Review Triage Log, rows R7 and R8)
  summary: Four branches added this round have no browser test: My account's load when the session read names another account than the account read (only the two-step email arm is tested), the page's session read that `wrongAccount` starts on that mismatch, `refreshAccount` meeting a read of another account, and two of Save name's settle paths (an edit typed back to the saved name during a save that fails; a stored name that differs from the one sent).
  evidence: Raised by this round's review layer (Blind Hunter) and confirmed against `src/account/MyAccount.jsx`. The code paths are small and reuse paths that are tested (`wrongAccount`, compare and delete). A mocked session read naming another account also drives the page's own reload logic, so a test needs its own fixtures.
  owner: story 1.6's next review round if one is run, else story 10.1 (the browser harness).
  Status: done (2026-12-28): SCRUM-300, `site-studio/browser-tests/account-branches.spec.mjs`.

## Deferred from: story 1.6, pull request 14, CodeRabbit review round 2 (2026-11-28)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-2-plan.md` (finding 7, `server/installation/signInStore.ts` ~1498)
  summary: A sign-in that started before a deliberate sign-out (its ticket bound to the browser's cookie) can complete after the sign-out and write a new live session; so can a second step whose pending row is bound to that cookie, and an invitation acceptance whose request carried it. The browser is then signed in after a completed sign-out, against D-5's amended C1.
  evidence: Three server tests (sign-in, second step, invitation, each "start, sign-out completes, complete") failed against `279ffe2`; kept as a patch outside the repository at `C:/Users/Kevin/AppData/Roaming/Claude/side-session-notes/local_f1ffae76-ec6d-4b17-84ee-06a1cf7cd849/story-1-6-round-2-finding-7-failing-tests.patch`. The fix needs a design choice (what the late completion is told, its count, and whether the second step and invitation get the same treatment); the options and a recommendation, (a) for sign-in and second step with the invitation recorded as a limit, are in the round's file.
  owner: Kevin's decision, through the orchestrator; then a builder in story 1.6's next round.
  Status: closed for the sign-in and the second step by the orchestrator's ruling of 2026-11-28, option (a) ("Claude, accepted on Kevin's instruction"), built in the commit after `234308d`. Invitation acceptance, the "do not match" line, the counted attempt, and a sign-in whose ticket is written after the sign-out decides are accepted as known limits, recorded in D-5's dated amendments in `decisions.md`; nothing here stays open.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-2-plan.md` (finding 7's review, E6; `server/installation/signInStore.ts` `writeSession`)
  summary: A sign-in for another account, bound to a cookie that "Sign out everywhere else" or a password change has since rotated, still completes. Its `replaceSession` finds the old hash gone, so the rotated session stays live beside the new one, and the browser holds only the new cookie.
  evidence: Raised by the Edge Case Hunter on 2026-11-28 and confirmed in the code: D-7 deletes only the account's own tickets, and `writeSession` replaces only the hash the ticket names. It is older than finding 7's change. It leaves a live session that no cookie of this browser holds; the idle limit ends it.
  owner: none named.
  Status: open, deferred.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-ci-unsteady-tests-2026-11-29-plan.md` (`browser-tests/invitation.spec.mjs:702`, `openAccountMenu`)
  summary: In the orchestrator's local whole-suite run on `e8b1b22`, Chromium's "an invite refused as not signed in while the session is still live…" timed out after 150 s: the `.account-trigger` click was intercepted by a `leaflet-tile-container` the whole time. The file passed 29/29 alone.
  evidence: The failure's trace has one console error, `Failed to load resource: net::ERR_NO_BUFFER_SPACE`, for the app's stylesheet (`/assets/index-*.css`). Without it the page renders unstyled: the failure screenshot shows only the map and plan overlay over the whole viewport, with no header, so Leaflet's tiles sit on top of the account trigger. `ERR_NO_BUFFER_SPACE` is the operating system refusing a socket buffer, seen here under the whole suite's load on the Windows workstation; it is not the test or the app, and the Linux CI runs did not show it. Not reproduced. No test change was made: a page without its stylesheet cannot be made to pass, and should not. A possible hardening, not made: a shared fixture that fails a test at once, with the resource named, when the page's stylesheet or script fails to load, turning a 150 s timeout into a clear error.
  owner: none named.
  Status: open, deferred.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-review-round-4-plan.md` (`browser-tests/session-in-place.spec.mjs`, "Round 1, a signed-out message during the dialog's same-account read")
  summary: The test holds the dialog's session read while it opens a second page. In review round 4's five-file run (Chromium, 37 minutes in), `context.newPage()` took 9.1 s, so the read was held for about 9.7 s, past its 5-second deadline (`STATE_TIMEOUT_MS`). It gave up as "cannot be checked", the sign-in-in-place ping the test waits for never came, and the test timed out at 150 s.
  evidence: The trace shows the steps and their times. Alone, the test passed 5 of 5 on Chromium. The round's change does not touch this path (the dialog's own read and `deferCheck`). A likely hardening, not made: create the second page before holding the read (only `goto` after), so the held time no longer includes the page's creation.
  owner: none named.
  Status: closed (2026-11-29). The hardening was made: the second page is created before the read is held (`stories/ci-unsteady-tests-2026-11-29.md`, the note after commit `6aace5d`).

## Deferred from: Codacy findings fix, SCRUM-245 (2026-11-29)

- source_spec: `_bmad-output/program-physecdesign/codacy-fix-2026-11-29.md` (`site-studio/server/installation/twoStepStore.ts` ~400-411, `consumeTicket`)
  summary: A password-change ticket is stored and matched as the raw ticket value (`WHERE ticket = ?`), not as a hash, so anyone who could read the Durable Object's storage could use a live ticket before it expires.
  evidence: Noted by the Codacy triage on SCRUM-245 and confirmed by reading the code: the table keeps the ticket itself. Judged low risk: tickets are short-lived and single-use, and reading the storage already gives far more. Out of scope for the Codacy fix, which was limited to the dependency, dev-server and asset-lookup changes.
  owner: none named.
  update (2026-12-25, SCRUM-279): every ticket table was read, and none was hashed: `setup_tickets` (set-up and administrator recovery), `signin_tickets`, `account_check_tickets`, `account_password_tickets` and `account_access_token_tickets`. Each now stores only the ticket's SHA-256 (`site-studio/server/auth/ticket.ts`, on the `sha256Hex` that sessions, links and access tokens use), made before the synchronous step that stores or consumes it. The caller's value, the binding, the single use and the 5 minutes are unchanged. The column keeps its name `ticket` and the data format stays 1, so a ticket issued by the build before is refused and expires; nothing else changes on an existing installation. Tests: `site-studio/server-tests/ticket-hashes.test.ts`.
  Status: closed (2026-12-25, SCRUM-279; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/codacy-fix-2026-11-29.md`
  summary: 14 Codacy findings in product code stay open for Kevin to mark in Codacy (false alarm or accepted). Each is listed with its file and line in the source spec's table. `server/assets.ts:84` may still be reported after its hardening, because the ESLint rule flags any `object[variable]`.
  evidence: Rulings of 2026-11-29: false alarms are not "fixed" in code, and ignoring findings in Codacy is Kevin's to do.
  owner: Kevin.
  Status: open.

- source_spec: `_bmad-output/program-physecdesign/codacy-fix-2026-11-29.md` (review, `THIRD_PARTY_NOTICES.md`)
  summary: The notices table lists `vite` and `@vitejs/plugin-react` among the packages whose notices ship with a compiled build. They are build-time only now. The table also leaves out the runtime dependencies `qrcode-generator` and `zod`.
  evidence: Raised by the Blind Hunter review and confirmed by reading `THIRD_PARTY_NOTICES.md` lines 13-14. The omission is older than this change. That file is outside the Codacy fix's scope.
  owner: none named.
  Status: open, deferred.
  update (2026-12-25, SCRUM-309, row 11; Claude, accepted on the product owner's instruction): fixed: `THIRD_PARTY_NOTICES.md` lists the packages in the built application and those used only to develop, build, test and deploy in two tables, checked by `site-studio/tests/third-party-notices.test.mjs`. Status: closed (2026-12-25).

## Deferred from: CI speed-up (2026-11-29)

- source_spec: `_bmad-output/program-physecdesign/ci-speedup-2026-11-29.md` (`browser-tests/second-step.spec.mjs`)
  summary: second-step.spec.mjs takes about 11 of a project's 23.5 minutes and, as one shard group, bounds the sharded browser run at about 14 minutes; split into two files of about 17 tests, with six shards per project, the slowest shard would be about 10 minutes.
  evidence: Per-file times from run 46348173069 and Playwright 1.63's count-based `filterForShard`, worked through in the record. Splitting test files was outside the CI task's scope.
  owner: none named.
  Status: open, deferred.
  update (2026-12-26, `story-ci-browser-shards`): the file is split into four, its waits for the next authenticator step are removed, and each project runs in seven shards. Status: closed (2026-12-26).

- source_spec: `_bmad-output/backlog/story-ci-browser-shards-plan.md` (`browser-tests/may-have-been-saved.spec.mjs`, `browser-tests/two-step.spec.mjs`)
  summary: Several tests in these two files also wait up to 30 s for the next authenticator step. Removing the waits that prove nothing would shorten their CI shards.
  evidence: Run 52043878383: seven tests of `may-have-been-saved` (about 3.5 minutes a project) and five or six of `two-step` (about 3 minutes) took over 14 s. That each of these waits is for the next step was not checked test by test.
  owner: none named.
  Status: open, deferred.
  update (2026-12-27, `story-ci-browser-shards`): each of those waits was for the next step and none was the thing tested; removed, with those of `two-step-required`, `session-in-place` and `reset-page`. One test of `may-have-been-saved` still waits once for its third code. Status: closed (2026-12-27).

- source_spec: `_bmad-output/backlog/story-ci-browser-shards-result.md` (`browser-tests/session-in-place.spec.mjs`)
  summary: Two tests can fail in webkit-iphone, "Another account, refused … (E1)" and "Wrong account: Save name answered account_changed … (E11)": the second account is signed in before "Save name" is clicked, so a session read by the app in between moves the page on first and the button is gone.
  evidence: On the workstation on 2026-12-27, three of 16 repeats failed with `story-ci-browser-shards` and three of 16 with the files as at `34f023c`. CI run 52043878383 passed both.
  owner: none named.
  update (2026-12-27, `story-ci-browser-shards`): the cause was the access-token list, which My account reads last: still on its way when the second account was signed in, it was refused `not_signed_in` and the page read the session and moved on by itself, as it should. The tests now wait until the page has no request unanswered. Status: closed (2026-12-27).

- source_spec: `_bmad-output/program-physecdesign/ci-speedup-2026-11-29.md` (`.github/workflows/test.yml`)
  summary: No `concurrency` group: a new commit on a pull request does not cancel the run of the commit before it, so up to 11 jobs per superseded run keep holding runners.
  evidence: The workflow has no `concurrency` key; with 10 browser shards a run uses up to 11 jobs at once against the free plan's 20. A change of behaviour beyond the approved direction, so not made.
  owner: none named.
  update (2026-12-25, SCRUM-309, first item): `.github/workflows/test.yml` has a `concurrency` group for each pull request, in which a newer run cancels the older one. A push to `main` or `develop` is in a group of its own run, so it is never cancelled, neither while it runs nor while it waits. The other items of SCRUM-309 are not changed.
  Status: closed (2026-12-25, SCRUM-309, first item; Claude, accepted on the product owner's instruction).

## Deferred from: story 1.7 spec rulings (2026-11-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md` (D-3, D-14; review finding A13)
  summary: Story 1.7's create-project route (`POST /api/v1/projects`) takes the page's `accountId` and is refused `account_changed` when the session's account differs (D-14). That check is a page binding, not an actor field and not a stop-gap: story 1.8 keeps it (or moves it into the gate) when it removes the stop-gap role and session checks of D-3. The three D-3 stop-gap checks (in `listProjects`, `createProject` and `projectRecord`) are marked in the code with the comment "stop-gap until story 1.8's gate" for it; the binding check carries its own comment saying story 1.8 keeps it.
  owner: story 1.8 (project membership and the access gate).
  Status: open, deferred.
  update (2026-12-01, story 1.8 spec, draft, deferred-intake.md row 71, 72): taken by story 1.8 (awaiting the orchestrator): spec 2 builds the gate's page binding and spec 4 moves the create route onto it (D-9); spec 4 removes the three stop-gap checks, and spec 6's source sweep (D-13) shows no store keeps an access check.
  update (2026-12-01, story 1.8 spec 4, built): the three stop-gaps and the store's `accountId` comparison are removed from `projectStore.ts`; the create's binding is the gate's declared page binding, `project-routes.test.ts` "refuses a create from a page showing another account account_changed, writing nothing (D-14)" unchanged and passing. Spec 6's source sweep remains to prove the absence.
  Status: closed (2026-12-01, story 1.8 spec 4), but for spec 6's sweep, which spec 6 owns.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-projects-list-page-plan.md`
  summary: Nothing checks that the account menu's Projects link is not marked as the current page (`aria-current`) outside the projects list, at a project's address.
  evidence: Story 1.7 spec 3's review (Verification Gap, V3), 2026-11-30: only `projects.spec.mjs` "Menu: …" asserts `aria-current="page"`, on the list; making `projectsCurrent` default to true would pass every test. For story 1.7 spec 4, which owns criterion 8's test from a project page: open the menu there and assert the link's `href` and no `aria-current`.
  owner: story 1.7 spec 4 (a project's address and clearing browser data), which adds the check at a project's address.
  Status: open, deferred.
  update (2026-11-30, story 1.7 spec 4, built): covered. `project-page.spec.mjs` "Reach the list: …" opens the menu in the prototype at a project's address and "Unknown and malformed: …" on the project page's own header; both assert the link's `href="/projects"` and no `aria-current`. Passing in chromium and webkit-iphone.

## Deferred from: story 1.7 spec 2 (2026-11-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-browser-project-data-owner-plan.md`
  summary: No test proves that `App.jsx` builds its project store with the session's account id (`useProjectStore(undefined, { accountId: account?.accountId ?? null })`); dropping or mistyping the argument would make every signed-in read empty and every save refused once spec 4 claims.
  evidence: Verification-gap review layer: no unit or browser test imports `useProjectStore`; spec 4 lists "the owner not passed to the store" as a deliberate breakage its browser tests must catch.
  owner: story 1.7 spec 4.
  Status: open, deferred.
  update (2026-11-30, story 1.7 spec 4, built): covered. The deliberate breakage "the owner not passed to the store" (`useProjectStore(undefined)` in `App.jsx`, made, built and reverted) failed `project-page.spec.mjs` "Data in browser: …" in chromium (no draft stored). `App.jsx` is unchanged.

## Deferred from: story 1.7 spec 4 (2026-11-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-project-address-and-clearing-plan.md`
  summary: The prototype's own header fails axe's colour-contrast rule at three places: `.breadcrumb > span:nth-child(1)`, `.stage-badge` and `.draft-status` (`App.jsx`, not changed by story 1.7).
  evidence: Story 1.7 spec 4's first browser run with axe over the whole `.app-header` at a project's address (chromium, 2026-11-30) reported those three serious violations; the spec's tests now run axe on the account menu inside it and on the project page's own states. Pre-existing: the elements and their styles are the prototype's.
  owner: none named (a prototype accessibility pass, UX section 10).
  Status: open, deferred.

## Deferred from: Codacy fix, round two (2026-11-30)

- source_spec: `_bmad-output/program-physecdesign/codacy-fix-2026-11-30.md`
  summary: `site-studio/deploy/probe/` (a committed password fixture and a workerd probe run by the self-hosting smoke test) is test tooling but is still analysed by Codacy.
  evidence: Raised by the Blind Hunter review and confirmed by reading the folder. Codacy reports no issue there on `develop` today, and the brief named the paths to exclude.
  owner: none named.
  Status: open, deferred.

## Deferred from: story 1.7, review round 1 of pull request 18 (2026-11-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-review-round-1-plan.md`
  summary: An account dialog (My account, Invite a person) opened from the project page's own header while the project is still loading closes when the prototype mounts, because the header's `AccountMenu` is unmounted and the prototype's own one mounted in its place (`src/projects/ProjectPage.jsx`, the `open` branch).
  evidence: CodeRabbit, pull request 18, comment 4747915219, checked against the code on 2026-11-30: the page renders a different `AccountMenu` before and after `open`, and the dialog's state lives in the menu. The window is the record read plus the claim (normally under a second); keeping one menu mounted across the change, or holding the change until the dialog closes, is a heavier change than the round allows. Declined in review round 1 on the orchestrator's verdict.
  owner: none named.
  Status: open, deferred.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/tickets/story-review-round-1-plan.md`
  summary: After a sign-in in the session-ended dialog claims the browser's project data back from another account, the project the prototype still holds in memory is not written until the next edit, so closing the tab straight after signing in loses it.
  evidence: Blind Hunter review of review round 1, checked 2026-11-30: the re-claim clears the other account's draft and records this account as owner, and `useProjectStore` saves only when the project changes. Before this round the same draft could not be saved at all (every write refused). A save on the claim's completion would need `App.jsx` (or the store) to hear of the claim, which is outside the round's scope. Severity medium; rare (it needs another account to claim in another tab while the dialog is up).
  owner: none named.
  Status: closed.
  update (2026-11-30, story 1.7, pull request 18 review round 2): fixed, superseding this entry. A claim that cleared the draft tells the mounted store for its account (`onClaimed` in `src/projectStorage.js`), which writes its project and revisions again without an edit and shows saved only after that write; `App.jsx` unchanged. `project-data.spec.mjs` "Back again from the dialog: …" reloads and finds the drawings.

## Deferred from: story 1.8 spec rulings (2026-12-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md` (D-6; review finding A8)
  summary: Story 1.8's criterion 12 ("a deployed installation answers [the test routes] as not found") is proved on the production build run locally by Cloudflare's runtime, with a bundle check, as D-6 ruled; no deployed installation was used. Repeat it on a real deployed installation: every test route under `/api/v1/test/` answers 404 there.
  owner: the next deployed run (story 1.18, or the first Epic 10 run).
  Status: open, deferred.
  update (2026-12-19; Claude, accepted on the product owner's instruction): on the deployed installation of story 1.18's run, the six test routes of story 1.8 and a made-up path each answered "not found" (run record smtp-2026-12-19-4.md). Status: closed (2026-12-19).
  update (2026-12-19): D-1's run was made. The clock entry under "Deferred from: story 1.6 spec 1 review" is measured and this entry answered in the run record (see story 1.18's evidence.md); neither goes to the first Epic 10 run.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md` (D-12; review finding A12)
  summary: Story 1.8's criterion 18 (a revision restore leaves a project's members and their roles unchanged) is proved by construction only: no revision restore exists yet. The story that builds revision restore gets the test "a restore leaves a project's members and their roles unchanged".
  owner: the story that builds revision restore (story 2.x).
  Status: open, deferred.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md` (D-7, D-13; review findings A2, A10)
  summary: Story 1.9 must mark the sessions it ends at deactivation so that the gate can answer `access_changed` rather than `not_signed_in` on that person's next request (the gate's session read already tells an inactive account apart), and must add its last-administrator rule to the source sweep's allow-list (`tests/access-checks.test.mjs`).
  owner: story 1.9.
  Status: open, deferred.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row A3): taken by story 1.9 spec 2: deactivation keeps each ended cookie's hash in `sessions_deactivated` (D-1) and the gate answers `access_changed` for it while the account stays deactivated (D-2); the last-administrator rule is written in SQL, so it needs no allow-list entry, and `earlyAdmitted`'s entry in `tests/access-checks.test.mjs` goes from count 1 to 2 (D-12). Open until spec 2 is built.
  update (2026-12-02, story 1.9 spec 2, built): closed. Deactivation keeps each live session's and live tombstone's hash in `sessions_deactivated` (D-1) and `Gate.decide` answers `access_changed` for it while the account is inactive, `not_signed_in` after reactivation or once the kept time is over (D-2); `earlyAdmitted`'s `ALLOWED` count is 2 with its reason extended, and no other allow-list entry was added (D-12). `account-deactivation.test.ts` "refuses each old cookie, the tombstoned one included, access_changed 403 …" and `gate-routes.test.ts` "a deactivated caller (story 1.9, criterion 9; D-2): …".

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md` (D-3)
  summary: Story 1.8 declares `projectCreate` administrator only, since only administrators create projects until story 1.15. Story 1.15 changes it to person only (FR-75) together with its setting that lets standard users create projects.
  owner: story 1.15.
  Status: open, deferred.
  update (2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I1): taken by spec 4, D-7 ruled (a) by Kevin, 2026-12-10: `projectCreate` becomes person only; the gate refuses a standard account `administrator_only` while Settings does not allow standard users to create projects, and the projects list's `canCreate` follows the same rule; D-8 ruled (a) by Kevin: a standard creator becomes the project's Editor through `addCreator`, and member routes stay administrator only.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): built by story 1.15 spec 4: `projectCreate` is person only and `mayCreateProject` in `server/installation/gate.ts` follows the setting (`server-tests/project-creation-setting.test.ts`). Status: closed (2026-12-25).

## Deferred from: story 1.8 spec 2 (2026-12-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-the-gate-and-test-routes-plan.md` (deferred-intake row 6)
  summary: The `project_members` table is created in the installation object's constructor, before the data-format check, beside the projects table (`membershipStore.ts`). It is one more table for Epic 9's fix of tables created before the format check.
  owner: Epic 9 (unchanged).
  Status: open, deferred.
  update (2026-12-03, story 1.10 spec, rulings applied, D-6): story 1.10 spec 3 adds `invitation_projects`, created beside `invitations` in the invitation store's constructor, before the data-format check: one more table for Epic 9's fix. Owner unchanged.
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R24; D-26): story 1.11 spec 1 adds `password_resets`, created in the reset-link store's constructor before the data-format check: one more table for Epic 9's fix. Owner unchanged.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-the-gate-and-test-routes-plan.md` (Build Record, leftover note 1)
  summary: The production build's `dist/worker/index.js` holds no `/api/v1/test/` string, but `dist/worker/index.js.map` does, because the source map carries the sources' text (`shared/testRoutes.ts` included) and `upload_source_maps` is on. Spec 7's bundle check over `dist/worker/` must either search the bundle only or the map must be built without the sources' text.
  owner: story 1.8, spec 7.
  Status: open, deferred.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-the-gate-and-test-routes-plan.md` (Build Record, leftover note 2; review finding B11)
  summary: The gate decides an administrator-only route's role before the project's existence, so a standard user learns nothing about an id; no route of that shape exists in spec 2, so no test shows it. Spec 3's membership routes (administrator only, project field `projectId`) should show a standard user on an unknown project refused `administrator_only`.
  owner: story 1.8, spec 3.
  Status: closed (2026-12-01, story 1.8 spec 3): `membership-routes.test.ts` "refuses a standard user, a Viewer and an Editor of the project included, administrator_only on each, for the project and for an unknown id alike, writing nothing (the role before the project)", and "refuses an administrator project_not_found for an unknown project on each".

## Deferred from: story 1.8 spec 3 (2026-12-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-membership-functions-plan.md` (review findings B4, E1, E2)
  summary: The membership add accepts any existing account, a deactivated one included, and the members read lists one, since `MembershipStore` reads `users` without the active filter. Whether a deactivated account may be added, and whether the read hides or marks it, are deactivation rules, which the spec leaves to story 1.9.
  evidence: `membershipStore.ts` `account()` and `members()` select from `users` by id with no `active` condition; nothing deactivates an account before story 1.9.
  owner: story 1.9.
  Status: open, deferred.
  update (2026-12-02, story 1.9 spec, rulings applied, deferred-intake.md row A4): taken by story 1.9 spec 3 (D-7): memberships are kept through deactivation, the add refuses a deactivated account `account_deactivated`, and the members read gains `active`. Open until spec 3 is built.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-the-gate-and-test-routes-plan.md` (review finding E1)
  summary: A wrong method on an update-secret route's path answers 405 with an `Allow` header, which shows the path exists, because D-7 orders `method_not_allowed` before the class check. No production route has the class; Epic 9 decides whether an update-secret path answers `not_found` for every method.
  owner: Epic 9 (the update secret, AD-20).
  Status: open, deferred.

## Deferred from: story 1.8 spec 4 (2026-12-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-projects-and-invitations-on-the-gate-plan.md` (review finding B5)
  summary: Three stores write how an actor acted with the same expression (`actor.via === null ? null : JSON.stringify(actor.via)`) into `projects.created_via`, `project_members.added_via` and `invitations.inviter_via`. When story 1.19 widens `via` to a token's id and name, one helper should write that JSON so its shape is decided in one place, with a test of a non-null `via`.
  evidence: `projectStore.ts` `createProject`, `membershipStore.ts` `addMember`, `invitationStore.ts` `createInvitation`; `shared/actor.ts` types `via` as `z.null()` today, so no test can make it non-null.
  owner: story 1.19.
  update (2026-12-02, pull request 19 review round 1, Codacy's "unnecessary conditional" on the three expressions): the helper now exists. `viaText` in `shared/actor.ts` answers null for a person and the JSON text otherwise, with a parameter typed wider than today's `via`, and all three stores write through it; `server-tests/gate-input-and-via.test.ts` passes it a non-null via directly. What remains for story 1.19: widen `via` in `actorSchema`, and test a non-null `via` written through a store.
  Status: open, narrowed; owner story 1.19.
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 5: `via` becomes null or the token's id and name, with a test through a store.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: `via` is null or the token's id and name (`viaText`); one written through a store is tested (story 1.19, build 5; `evidence.md` row 19).

## Deferred from: story 1.8 spec 5 (2026-12-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-account-and-sessions-on-the-gate-plan.md` (review finding B5)
  summary: The lists of route ids each gated operation accepts (`ACCOUNT_ROUTES`, `ADMIT_PRODUCTION_ROUTES`, `MEMBERSHIP_ROUTES`, `PROJECT_ROUTES`, `INVITATION_ROUTES` in `Installation.ts`, and `ACCOUNT_CHECK_ROUTE_OF_PURPOSE` in `twoStepStore.ts`) are typed as plain strings, so a misspelt or renamed route id compiles and only fails at run time as `internal_error`. Typing them against the declared route ids (the keys of `ROUTES`) would catch it at compile time.
  evidence: each list is pinned by a store or gate test, so a slip fails a test today; the type is the cheaper guard once spec 6 moves the remaining two-step operations, which adds more lists.
  owner: story 1.8, spec 6.
  Status: done (story 1.8 spec 6, 2026-12-02): `RouteId` (the keys of `ROUTES`, `shared/routes.ts`) and `TestRouteId` (`shared/testRoutes.ts`) type every list named here and spec 6's `TWO_STEP_ROUTES` with `satisfies`; a misspelt id fails `tsc` (checked by hand with `twoStepTurnof`, `TS2820`). The stores' `accepts` parameters stay `readonly string[]`, since the typed lists are the only values passed to them.

## Deferred from: story 1.8 spec 7 (2026-12-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/tickets/story-two-step-on-the-gate-and-the-sweep-plan.md` (its leftover note 2, carried to spec 7)
  summary: The router's handler context still carries `cookies` for gated routes, which spec 1 kept beside `gate`. Since spec 6 no gated handler decides access from it; its remaining readers on gated routes are the use recording, which stays ungated by D-7 (`recordUse`, called by the router's `recordRouteUse` for every counted route and by the `sessionUse` handler). Narrowing what gated handlers receive, so a later handler cannot decide from raw cookies by mistake while the use recording keeps its cookies, is a clean-up of spec 1's choice to keep both.
  evidence: `server/api/router.ts` `requestContext` gives cookies to every route that gets the session cookie, gated classes included; in `server/api/handlers.ts` `context.cookies` is read by `recordUse` (through `recordRouteUse` and `sessionUse`), the pending-cookie helpers and the public handlers (`session`, `signIn`, `secondStep`, `signOut`, `acceptInvite`). Spec 6's note said no gated handler reads it; `sessionUse` does, through `recordUse`, for the use it records. Spec 7 changes no server rule, so nothing is removed here.
  owner: story 1.19 (tokens add a caller kind to the gate's input and the handler context), or sooner any story that changes `requestContext`.
  Status: open, deferred.
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 5: a token request passes no cookies on.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed for tokens: a token request carries no cookies past the Worker, and a gate input with both is refused (story 1.19, build 5). Still open: a session's cookies reach every gated route's handler, GET routes that record no use among them, as the entry says.

## Deferred from: story 1.9 spec rulings (2026-12-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md` (D-13; review finding A10)
  summary: Story 1.10's criterion says that when an administrator's role is removed while they have an unsaved change open in Administration, the save is refused and shown as "not saved: access changed". The access gate answers a standard account's administrator-only request `administrator_only` (it holds no state to tell "was demoted" from "never was", story 1.8's D-1), so story 1.10's page shows an Administration save refused `administrator_only` as "not saved: access changed", keeping what was entered and not retrying it (standing rule 11).
  owner: story 1.10.
  Status: open, deferred.
  update (2026-12-03, story 1.10 spec, rulings applied, deferred-intake.md row A2; D-17 ruled by Kevin, "(a) for all six"): taken by story 1.10 specs 5 (the invite panel) and 6 (a user's detail): a save refused `administrator_only` says "Not saved: access changed.", keeps what was entered, sends nothing again and brings the session read; the Administration page stays open until the person leaves it. Open until those specs are built.
  update (2026-12-04, story 1.10 specs 5 and 6, built; recorded by the whole-story review, finding 5): the invite panel and a user's detail show a save refused `administrator_only` as "Not saved: access changed.", keep what was entered, send nothing again and bring the session read. `browser-tests/user-detail.spec.mjs` "Demoted mid-edit: …"; `browser-tests/account-state.spec.mjs` "Demoted, sends: …" and "Demoted, acts first, panel closed before the reply: …". Status: closed (2026-12-04).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md` (row 35)
  summary: Story 1.7's intake row 35 said a dated line would add that story 1.9's re-read test also covers the projects list's "Create project" control appearing and going with the role; that line never reached this file. Recorded here: story 1.9 took it (its deferred-intake row A5), with the invite-panel entry from story 1.4.
  owner: story 1.9, spec 4.
  Status: closed, built by story 1.9 spec 4 (2026-12-02; `browser-tests/account-state.spec.mjs`).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-sign-in-memberships-and-names-after-deactivation-plan.md` (leftover note 2; review finding B3)
  summary: The members read answers each member's `active` (story 1.9, D-7), but the add and role-change replies (`projectMember`) do not. A page that changes an inactive member's role learns the account's state from the read, not from the change's reply. Story 1.12, which builds the members page, decides whether the change replies should carry `active` or the page reads again.
  owner: story 1.12.
  Status: open, deferred (2026-12-02).
  update (2026-12-06, story 1.12 spec, frozen, deferred-intake.md row I1; D-11): taken by story 1.12 spec 3a: the replies stay as they are and the members page reads the members again after every change, so each member's `active` (and version) comes from the read. Closes when spec 3a is built; also closes `accepted-limits.md` story 1.9 row 9. Owner: story 1.12.
  update (2026-12-06, story 1.12 spec 3a, built, commit `da7a823`): done. The replies are unchanged; `src/admin/ProjectMembers.jsx` reads the members and the people again after every answered change and shows that read, the reply giving only the status line; `browser-tests/project-members.spec.mjs` "Role change: …" and "Open, Empty, Add Editor; add Viewer: …" check that a members read (and, after an add, a people read) follows each change, and "Deactivated: …" shows a deactivated member's state from the read after a role change. Also closes `accepted-limits.md` story 1.9 row 9. Status: closed (2026-12-06).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-the-page-after-deactivation-or-a-role-change-plan.md` (review finding V2)
  summary: When the session read after an `access_changed` refusal cannot be checked, each form shows that refusal's own message (D-10, review finding E14); only My account's Save name is shown doing so in a browser test. The other callers (My account's other forms and load, two-step set-up, the invite panel, Create project, the projects list read, the project read) each pass `result.message` and are untested in a browser.
  owner: a later story touching those forms.
  Status: open, deferred (2026-12-02).
  update (2026-12-03, story 1.10 spec, rulings applied, deferred-intake.md row A6; D-8, Claude, accepted on Kevin's instruction): narrowed. The invite panel, which story 1.10 spec 5 moves into Administration's Users, gets one browser test of the unchecked read showing `access_changed`'s message. The other callers (My account's other forms and load, two-step set-up, Create project, the projects list read, the project read) stay open with the same owner.
  update (2026-12-04, story 1.10 spec 5, built; recorded by the whole-story review, finding 5): the invite panel's part is built: `browser-tests/users-invite.spec.mjs` "Unchecked read: a deactivated administrator's invite whose session read fails shows access_changed's own message, …". The other callers stay open with the same owner.
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R19): narrowed. Story 1.11 spec 7 reuses two-step set-up in the set-up-only dialog and adds one browser test of it showing `access_changed`'s own message when its session read cannot be checked. My account's other forms and load, Create project, the projects list read and the project read stay open with the same owner.
  update (2026-12-06, story 1.12 spec, frozen, deferred-intake.md row I6): narrowed. Story 1.12 spec 2 moves Create project's form into a shared component (used by the projects list and Administration) and adds one browser test of it showing `access_changed`'s own message when its session read cannot be checked. My account's other forms and load, the projects list read and the project read stay open with the same owner.
  update (2026-12-06, story 1.12 spec 2, built, commit `891d767`): Create project's part is built: the form is the shared `src/projects/CreateProjectForm.jsx`, and `browser-tests/admin-projects.spec.mjs` "Create fallback: a create refused access_changed whose session read cannot be checked shows access_changed's own message in the form, …" tests it. My account's other forms and load, the projects list read and the project read stay open with the same owner.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md` (whole-story review, findings 4 and 8)
  summary: Hardening left from story 1.9's whole-story review, none giving a wrong result today. (a) `invitations.inviter_id` has no index, so cancelling an account's sent invitations scans the table. (b) The accounts read loads and sorts every account with no cap or paging. (c) Expired `sessions_deactivated` rows are pruned only on the sign-in and accept paths. (d) Deactivating an already inactive account answers success without sweeping sessions, tickets or invitations; it would matter only if a later restore, recovery or token path could leave an inactive account with live ones.
  owner: story 1.10 for (b), which builds the Users screen on that read; (a), (c) and (d) with the first story that makes them matter (Epic 8 recovery, story 1.19 tokens).
  Status: open, deferred (2026-12-03).
  update (2026-12-03, story 1.10 spec, rulings applied, deferred-intake.md rows A3 and A9; D-4, Claude, accepted on Kevin's instruction): (b) taken by story 1.10 spec 1: the accounts read and its live invitations are each capped at 2,000 rows in a stable SQL order, each list saying when more exist (`accountsTruncated`, `invitationsTruncated`), and a new `accountDetail` read opens any account by id. (a), (c) and (d) unchanged with their owners: the new invitations list reads by expiry and cancellation, not by inviter.
  update (2026-12-04, story 1.10 spec 1, built; recorded by the whole-story review, finding 5): (b) built and closed: each list is capped at 2,000 rows in SQL order and says when more exist; `server-tests/account-users-read.test.ts` "keeps the first 2,000 accounts by name and email …" and "keeps the first 2,000 live invitations by email …"; on the page, `browser-tests/administration.spec.mjs` "Columns, edge: … each list cut at the cap says so". (a), (c) and (d) stay open with their owners.
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): (d) has nothing to take: creating a token needs a session and deactivation revokes them all, so an inactive account holds no live token; story 1.19 build 4 tests it. (a) and (c) are not taken: tokens do not make them matter. Their owner is Epic 8.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): (d) closed: an inactive account gets no live token, tested (story 1.19, build 4). (a) and (c) stay with Epic 8.
  update (2026-12-25, SCRUM-306; Claude, accepted on the product owner's instruction): (a) closed without an index: only a demotion and a deactivation look invitations up by sender, and the invitations waiting are now capped at 2,000 (SCRUM-291). (c) stays with Epic 8; (d) was closed on 2026-12-23.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-demotion-cancels-invitations-plan.md` (review finding 1; Kevin approved the proposal on 2026-12-03, merged into `story/1.9`)
  summary: With a demotion cancelling the invitations the account sent, D-10's invite panel that stays open after a demotion to show a just-made link (review finding E12, "the invitation is live") now shows a link that answers `invitation_unusable`; the panel should close, or say the link was cancelled, and `browser-tests/account-state.spec.mjs` "Demoted with link shown" (which still passes, as it never follows the link) should pin the new behaviour. Needs a page change and possibly wording, both outside the proposal.
  owner: story 1.10 or story 1.11 (cancelled-link wording); what the panel should do is Kevin's to rule.
  update (2026-12-03, pull request 20, review round 1, finding 2; Claude, accepted on Kevin's instruction): done. The panel closes on a role drop even when it shows a just-made link, focus to the account menu button; no new wording. `browser-tests/account-state.spec.mjs` "Demoted with link shown" pins the close and that the link then shows "This invitation link no longer works." Record: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-pr-20-review-round-1-plan.md`.
  Status: closed (2026-12-03).

## Deferred from: story 1.10 spec rulings (2026-12-03)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md` (D-13; criterion 6)
  summary: Story 1.10's criterion 6 says an administrator's change of a user's email "is recorded in the activity log with the earlier and new address". The log is story 1.14's, built later, and its criteria already list "email changes". Story 1.14 records, for each email change, the time, the administrator, the account, and the earlier and new address. It also logs the other administrative events story 1.10 adds: an administrator's rename of a person, signing a person out everywhere (`accountSignOut`), and an invitation's chosen projects and the memberships its acceptance adds.
  owner: story 1.14.
  Status: open, deferred (2026-12-03; D-13 ruled by Kevin, "(a) for all six").
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I1): taken, D-2 ruled (a), Claude, accepted on Kevin's instruction, 2026-12-09: spec 3b logs the email change with the earlier and new address (`email_changed`), the administrator's rename (`name_changed`), sign out everywhere (`signed_out_everywhere`) and an invitation's projects (`invitation_issued`); spec 2b logs the memberships an acceptance adds (`invitation_accepted`).
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by specs 3b (`54ac1f1`) and 2b (`c21acd3`): `email_changed` with both emails, `name_changed`, `signed_out_everywhere`, `invitation_issued` with its projects, `invitation_accepted` with the memberships added; tested by `server-tests/activity-administration.test.ts` "Email (I1)", "Rename (I1)", "Signed out everywhere (I1; supports criterion 2)", "Invitation issued (I1)" and `server-tests/activity-setup-and-acceptance.test.ts` "Accepted with two projects".
  Status: closed (2026-12-10): built by story 1.14.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md` (D-14; CA-50)
  summary: CA-50 says an email change "cancels the user's unused links". Read as the account's own links: its invitation is always used (an account exists only after acceptance), and reset links do not exist before story 1.11. Story 1.11 makes an email change (`accountEmail`, story 1.10 spec 2) cancel the account's unused reset links, in the changing step. Invitations the person sent are not cancelled by an email change.
  owner: story 1.11.
  Status: open, deferred (2026-12-03; D-14 ruled by Kevin, "(a) for all six").
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R2; D-21, D-22): taken by story 1.11 spec 1: `accountEmail` marks the account's live reset links cancelled in its step, active or deactivated; story 1.11 spec 2 also cancels them on the person's own password change. Owner: story 1.11.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): built by story 1.11 spec 1: `AccountAdminStore.changeEmail` cancels the account's reset links in its step (`server-tests/reset-links.test.ts` "Email change"). Status: closed (2026-12-25).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md` (review finding A13; standing rule 2)
  summary: Story 1.10 adds or changes the administrator-only routes `accounts`, `accountDetail`, `accountRename`, `accountEmail`, `accountSignOut` and `invite`. No token exists yet, so none is tested with one. Story 1.19 tests each with tokens as standing rule 2 and its class require, including an administrator's token acting on the administrator's own account (a rename, an email change or signing out everywhere on oneself).
  owner: story 1.19.
  Status: open, deferred (2026-12-03).
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R23; D-26): story 1.11 adds five more administrator-only routes for story 1.19 to test with tokens: `accountResetLink`, `accountResetLinkCancel`, `invitationCancel`, `accountTwoStepReset`, `accountTwoStepRequire` (see the story 1.11 entry below). Owner: story 1.19.
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 6, which calls every gated route with both kinds of token, an administrator's on their own account included.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: every administrator-only route is walked with both kinds of token, an administrator's on their own account included (story 1.19, build 6; `evidence.md` row 13).

## Deferred from: story 1.10 whole-story review, 2026-12-04

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 8)
  summary: An account's `projectCount` in the Users read (`server/installation/accountAdminStore.ts`, the `project_count` subquery in `USERS_READ_COLUMNS`) counts memberships of projects that no longer exist, while the detail's list joins `projects` and the invitation count checks `EXISTS`. Add the same `EXISTS` to the count.
  evidence: Latent: no project can be removed yet, so no count is wrong today.
  owner: the story that first lets a project be removed (or story 1.12 if it gets there first).
  Status: open, deferred (2026-12-04).
  update (2026-12-06, story 1.12 spec, frozen, deferred-intake.md row I2; D-17): taken by story 1.12 spec 1: the `project_count` subquery counts only memberships of projects that exist, tested by deleting a project row directly. Owner: story 1.12.
  update (2026-12-06, story 1.12 spec 1, built, commit `31f14a7`): done. `USERS_READ_COLUMNS`' `project_count` checks `EXISTS` on `projects`; tested in `server-tests/account-users-read.test.ts` by deleting a project row directly. Status: closed (2026-12-06).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 10)
  summary: After a change with no answer that did land, a later read of the person shows the new value, but the "Not saved: there was no answer from the server. …" line stays in that section (`src/admin/UserDetail.jsx`, `read` with `keepLine`). Clear the no-answer line once a read answers after it.
  evidence: Seen by reading the code; the line is misleading only after the change landed, and the value shown is right.
  owner: a later story touching `UserDetail.jsx` (story 1.10's owner may take it in a later round).
  Status: open, deferred (2026-12-04).
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R12): taken by story 1.11 spec 5 (it changes `UserDetail.jsx`): the no-answer line clears once a read answers after it. Owner: story 1.11.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): built by story 1.11 spec 5: the line is cleared once a read answers with the new version (`browser-tests/user-detail.spec.mjs`, the "R12" tests). Status: closed (2026-12-25).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 16)
  summary: Choosing more than 200 projects in the invite panel is refused `invalid_input` and shown as "Not saved: The request is not valid." with no reason. The server's reply carries only that generic message, so naming the limit needs a wording ruling and a page change, not a one-line fix.
  evidence: The server's `invalid_input` message for `projects` is the shared generic text (`shared/refusal.ts`); no reason is in the reply.
  owner: story 1.10's owner, for a wording ruling (Kevin), then the invite panel.
  Status: open, deferred (2026-12-04).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 13)
  summary: Dates on the Users table and a user's detail are written in British English (`Intl.DateTimeFormat('en-GB', …)`) for every viewer, not in the viewer's locale, as My account's session list also does. `wording.md` now says so (Claude's ruling, 2026-12-04); using the viewer's locale would change both screens together.
  evidence: Matches My account today; a product choice, not a defect.
  owner: Kevin, for a product ruling; then the story that changes date display app-wide.
  Status: open, deferred (2026-12-04).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 12)
  summary: An administrator's explicit project memberships (from an invitation with projects, or kept across a demotion and a promotion) are hidden behind "All projects" on the Users table and a user's detail, including on the demotion step, which does not say which projects they keep as a standard user.
  evidence: A product question; no change was made (Claude's ruling: put to Kevin).
  owner: Kevin, for a product ruling.
  Status: open, deferred (2026-12-04).
  update (2026-12-06, story 1.12 spec, frozen, deferred-intake.md row I5; D-10 ruled by Kevin, "Accept both", 2026-12-06): taken by story 1.12 spec 4: a user's detail for an administrator shows "Projects: All projects, as an administrator." and their memberships ("Member of: …"), and the demotion step names the projects they will keep; the Users table's cell stays "All projects". Story 1.12's D-9 (Kevin's, same day) also lists administrators' memberships on each project's members page. Owner: story 1.12.
  update (2026-12-07, story 1.12 spec 4, built, commit `acf6796`): done (D-10, Kevin's). `src/admin/UserDetail.jsx` shows an administrator "Projects: All projects, as an administrator." then "Member of:" with each membership and role, or "Member of: no project."; each membership's project name links to its members page (D-18); the demotion step adds, as its own paragraph built from the detail's read, "They will keep: ‹project› (‹role›), …" (at most ten named, then "and ‹n› more") or "They are not a member of any project, so they will see none until added."; the Users table's cell stays "All projects". Tested by `browser-tests/user-detail.spec.mjs` "Administrator with memberships: …", "Administrator without memberships: …", "Standard user: …" and "Open: …", and `tests/users-client.test.mjs` "story 1.12: an administrator's memberships in the detail (D-10)". Status: closed (2026-12-07).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md` (story 1.10 whole-story review, 2026-12-04, review finding 6e)
  summary: A sign out everywhere refused by the server (for example `account_not_found`) has no browser test; only its line's place in the Sessions section differs from the other refusals, which are tested.
  evidence: Low: the refusal path is shared with the tested ones (`changeOutcome`, `showLine`).
  owner: a later story touching `UserDetail.jsx`, or a test-only round.
  Status: open, deferred (2026-12-04).
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R13): taken by story 1.11 spec 5: one browser test of a refused sign out everywhere. Owner: story 1.11.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): tested since story 1.11 spec 5 (`browser-tests/user-detail.spec.mjs` "R13"). Status: closed (2026-12-25).

- source_spec: `_bmad-output/program-physecdesign/accepted-limits.md`
  summary: The known, accepted limits of stories 1.1 to 1.10 (about 295 rows, most not otherwise in this file) were gathered on 2026-12-04 into `accepted-limits.md`, each with its source file and line, and filed in Jira under SCRUM-311 ("Epic 12: Known limits to revisit after the proof of concept", label `post-PoC`, tasks SCRUM-270 to SCRUM-310). Story 1.10's own limits (`decisions.md`, "Limits recorded") are SCRUM-270 to SCRUM-275, SCRUM-307 and SCRUM-308.
  evidence: Open until after the proof of concept. Each later story adds its accepted limits to that file and that epic when it is done. Compiled by read-only research passes; five of its citations were checked by the orchestrator, the rest were not.

## Deferred from: pull request 21 (story 1.10), review round 1, 2026-12-04

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-1-plan.md` (pull request 21, CodeRabbit, `site-studio/src/admin/UserDetail.jsx`, `lastAdministrator`)
  summary: A user's detail decides "last administrator" from the detail read's role and active state together with the Users read's `activeAdministrators`, which can be older. Just after a person is made an administrator (here or elsewhere), the detail can show them as an active administrator while the count still says 1, so Change role and Deactivate are disabled with the reason until the Users read runs again. Since this round, a role step closed by a read that finds the person made an administrator moves focus (when it was in the step) to Change role, which can then be that disabled button with the wrong reason. Fix by taking the count and the person from reads of the same moment, or by reading Users again whenever the detail installs a person whose role or state differs.
  evidence: Seen by reading the code; harmless to data, as the server's `last_administrator` guard decides and the page only refuses too much, for a moment. The Users read runs again after every change of role or state made on the page, so it lasts only after a change made elsewhere. Ruling: Claude, accepted on Kevin's instruction, 2026-12-04 (defer, no code change). Listed in `accepted-limits.md`, story 1.10 row 31.
  owner: a later story touching `UserDetail.jsx`.
  Status: open, deferred (2026-12-04).
  update (2026-12-04, story 1.11 spec, frozen, deferred-intake.md row R14): taken by story 1.11 spec 5: the detail reads Users again whenever it installs a person whose role or active state differs from the Users read's entry, before the last-administrator check is shown. Owner: story 1.11.
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): fixed by story 1.11 spec 5 (`usersAgree` and the second Users read in `src/admin/UserDetail.jsx`; `browser-tests/user-detail.spec.mjs`, both "R14" tests). Status: closed (2026-12-25).

## Deferred from: story 1.11 spec, frozen (2026-12-04)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md` (D-26; limit 7)
  summary: Story 1.11 adds credential and link events that story 1.14's log records (its criteria list them): a reset link issued, used and cancelled; an invitation cancelled; two-step verification reset, required and no longer required for a user. Each entry names the time, the administrator (or, for a use, the account), the account acted on and what changed, never the link, its secret or a password. Until story 1.14, none is logged (story 1.11's limit 7).
  owner: story 1.14.
  Status: open, deferred (2026-12-04; D-26 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I2): taken by specs 3 and 3b, D-2 ruled (a), Claude, accepted on Kevin's instruction, 2026-12-09: `reset_link_issued`, `password_reset` (a link used, by its holder, with the network address), `reset_link_cancelled`, `invitation_cancelled`, `two_step_reset`, `two_step_required`, `two_step_not_required`, each with the actor and the account, never the link or its secret.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by specs 3 (`5bc33fd`) and 3b (`54ac1f1`): every event listed, never the link or its secret; tested by `server-tests/activity-administration.test.ts` "Reset link issued, cancelled (I2)", "Invitation cancelled (I2)", "Two-step reset (I2)", "Required (I2)" and `server-tests/activity-own-account.test.ts` "Reset link used (I2)".
  Status: closed (2026-12-10): built by story 1.14.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md` (D-26; limit 6)
  summary: Story 1.11's new administrator-only routes `accountResetLink`, `accountResetLinkCancel`, `invitationCancel`, `accountTwoStepReset` and `accountTwoStepRequire` are untested with tokens (none exists yet). Story 1.19 tests each refusing an administrator's token as standing rule 2 and its class require, and decides whether a token of an account that is required to set up two-step and has not (story 1.11's set-up-only state, D-16, decided in the gate for sessions) is refused too.
  owner: story 1.19.
  Status: open, deferred (2026-12-04; D-26 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 builds 5 and 6; a token of an account owing two-step set-up is refused `two_step_setup_required` (D-4).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: the routes are walked with both kinds of token, and an account that owes two-step set-up is refused by either source (story 1.19, builds 5 and 6; `evidence.md` rows 13, 55).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md` (D-28; limit 13)
  summary: Story 1.11 refuses an administrator's reset link and two-step reset on their own account (`account_is_yours`). An administrator who has lost their authenticator and recovery codes while still signed in therefore needs another administrator; the only administrator needs story 1.13's recovery command, which resets the account's two-step verification (CA-29). Story 1.13 confirms its recovery covers this case.
  owner: story 1.13.
  Status: open, deferred (2026-12-04; D-28 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-07, story 1.13 spec, frozen, deferred-intake.md row I1): taken by story 1.13 spec 3 (D-18, Claude, accepted on Kevin's instruction; D-7, Kevin's): the recovery command recovers any active administrator, signed in or not, so the only administrator who has lost the authenticator and its two-step recovery codes while still signed in runs it; spec 3's "Signed-in administrator" row tests a use while the account holds a live session. Closes when spec 3 is built.
  update (2026-12-07, story 1.13 spec 3, built): built as taken: the public route `adminRecoveryUse` recovers an active administrator whatever the session; `server-tests/admin-recovery-routes.test.ts` "Use and Signed-in administrator (I1)" uses a code while the account holds a live session with two-step on: the old cookie is then not signed in and the new password signs in without a second step, offered two-step set-up.
  Status: done (2026-12-07): closed by story 1.13 spec 3.

## Deferred from: story 1.11 spec 1, build review (2026-12-04)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-reset-links-and-cancelling-in-the-store-plan.md`
  summary: The invitation page's accept path for a cancelled invitation (the accept answers 410 `invitation_cancelled`, `AcceptForm` passes the message to the unusable view) has no page-level test; only the client mapping (`tests/invitation-client.test.mjs`) and the read path (`account-state.spec.mjs` "Demoted with link shown") are tested, so reverting `onUnusable(result.message)` in `InvitationPage.jsx` would show story 1.4's generic text unseen by any test.
  evidence: review findings V2 and B2 of spec 1's build (verdict medium, regression gap); the fix is one test beside `browser-tests/invitation.spec.mjs`'s "an accept refused as unusable" mocking the accept as 410 `invitation_cancelled`, a file spec 1 may not change. Spec 6 owns criterion 16's browser part and is the natural place.
  owner: story 1.11 spec 6.
  Status: open, deferred (2026-12-04).
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): tested since story 12.1 (`browser-tests/invitation.spec.mjs` "after an accept that was not settled", which ends with the accept refused `invitation_cancelled`). Status: closed (2026-12-25).

## Deferred from: story 1.11 whole-story review fix (2026-12-06)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-whole-story-review-1-plan.md`
  summary: A promotion to administrator now cancels the promoted account's own live reset links in the same step (`AccountAdminStore.changeRole`), and the link then answers `reset_link_cancelled`. This extends D-22, which is Kevin's own ruling; the extension is the orchestrator's ruling of 2026-12-06 on the whole-story review's finding 12, not Kevin's. The frozen `decisions.md` is not changed. If Kevin rules against it, revert the `promotes` branch in `changeRole`, the matching branch in `UserDetail.jsx`'s `send` (role change), the server test "Promotion" in `server-tests/reset-links.test.ts` and the browser test "Promoted" in `browser-tests/user-detail-security.spec.mjs`.
  owner: Kevin, to confirm or overrule.
  Status: open, awaiting confirmation (2026-12-06).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-whole-story-review-1-plan.md`
  summary: After a lost reply to Issue that turns out to have landed, the read clears the no-answer line (finding 15 as ruled) and shows the waiting link, but the administrator never received that link's address and nothing says so; they must issue again to get one. Showing a cue would need a new text, which the ruling did not allow.
  evidence: the browser test "No answer on Issue, landed" ends with no link panel and no line; the Blind Hunter layer of the review fix raised it.
  owner: Kevin, for a later wording revision.
  Status: open (2026-12-06).

## Deferred from: story 1.11, pull request 23, CodeRabbit round 1 fix (2026-12-06)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-pr-23-round-1-plan.md`
  summary: Recovery codes shown by the set-up-only dialog or by the offer after a sign-in are lost when the session itself ends while they are on screen (the set-up-only dialog is drawn only while signed in, and the offer is dropped on leaving signed in); after a sign-in in place the person must issue fresh codes from My account.
  evidence: `main.jsx` `setupShown` needs `session.kind === "signedIn"`, and `applySession` clears `setupHeld` and the offer on leaving signed in. Keeping them would mean drawing a native modal dialog beneath the session-ended dialog (a div, not in the top layer), which the round's fix did not attempt.
  Status: open (2026-12-06).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-pr-23-round-1-plan.md`
  summary: `UserDetail.jsx`'s focus layout effect still moves focus when a change's reply arrives while My account, the session-ended dialog or a two-step dialog is open; round 1 added the open-modal guard to `AdministrationPage.jsx` only, where the thread was raised.
  evidence: the round's Blind Hunter review; `UserDetail`'s effect focuses the status line, link field or step heading with no modal check. Older than this round.
  Status: open (2026-12-06).
  update (2026-12-06, story 1.12 spec, frozen, deferred-intake.md row I7): taken by story 1.12 spec 4 (it changes `UserDetail.jsx`): the detail's focus layout effect does nothing while a dialog (`[aria-modal="true"]`) is open, as `AdministrationPage.jsx`'s does; the new pages of story 1.12 specs 2 and 3b are built with the same guard. Owner: story 1.12.
  update (2026-12-06, story 1.12 spec 2, built, commit `891d767`): spec 2's page has the guard: `src/admin/ProjectsAdmin.jsx`'s focus layout effect drops its request while an `[aria-modal="true"]` dialog is open, tested by `browser-tests/admin-projects.spec.mjs` "Guard: a reply arriving while My account is open moves no focus; …". `UserDetail.jsx` (spec 4) and spec 3b's page stay open. Owner: story 1.12.
  update (2026-12-07, story 1.12 spec 3b, built, commit `b46a8d4`): spec 3b's page has the guard, now tested: `src/admin/ProjectMembers.jsx`'s focus layout effect does nothing while an `[aria-modal="true"]` dialog is open, and `browser-tests/project-members.spec.mjs` "Guard: a change's reply arriving while My account is open moves no focus; …" checks it. Only `UserDetail.jsx` (spec 4) stays open. Owner: story 1.12 spec 4.
  update (2026-12-07, story 1.12 spec 4, built, commit `acf6796`): `UserDetail.jsx` has the guard: its focus layout effect drops its request while an `[aria-modal="true"]` dialog is open, as `AdministrationPage.jsx`'s does; `browser-tests/user-detail.spec.mjs` "Guard: a change's reply arriving while My account is open moves no focus; …" checks that focus stays in My account and that, after it closes, a later render of the detail does not move focus to the status line. Every page this entry names has the guard. Status: closed (2026-12-07).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/tickets/story-pr-23-round-1-plan.md`
  summary: The offer's own set-up can lose recovery codes that are still valid (2026-12-06, review round 3): an administrator requires two-step verification for the account while the person is setting it up from the offer after a sign-in; a visibility or message session read that the server answered before the confirmation turned two-step on comes back after the codes are shown, confines the account, and `main.jsx` clears the offer with its codes. The set-up-only dialog then opens, finds two-step verification already on, and closes. Separate from the session-ending loss above. The person's remedy: fresh recovery codes from My account.
  evidence: traced in `main.jsx`: the confirmation retires no session read (`checkSession`'s generation rule), `applyChecked` applies the differing `twoStepSetupRequired`, and the effect `if (confined && twoStepOffer !== null) setTwoStepOffer(null)` drops the offer. A fix would give the offer's set-up a hold like the set-up-only dialog's (`onHold`, from the sending of the code until its closing button): while held, confinement would not clear the offer and the set-up-only dialog would not be drawn over it, and the read after its closing button would decide. About ten to fifteen lines in `main.jsx` and `TwoStepOffer.jsx`, with a test needing a delayed session read.
  Status: open (2026-12-06).
  update (2026-12-25, checked in the code by the session of SCRUM-286, SCRUM-309, SCRUM-321 and SCRUM-322; Claude, accepted on the product owner's instruction): fixed by story 1.16 build 4: the offer's set-up has a hold of its own (`onHold` in `src/account/TwoStepOffer.jsx`, `offerHolding` in `src/main.jsx`; `browser-tests/two-step-everyone.spec.mjs` "Offer hold"). Status: closed (2026-12-25).

## Deferred from: story 1.12 spec, frozen (2026-12-06)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md` (D-3; `accepted-limits.md` story 1.7 row 6)
  summary: The projects list (S-28) is unpaged. Its row named "Story 1.12 or 2.1 if needed"; story 1.12 caps only its new Administration table (2,000, D-2) and hands the list's paging to story 2.1, which reshapes that list's reply (scope name, scope state, last activity) and is a proof-of-concept story, so the work stays in the proof of concept under Kevin's rule of 2026-12-04.
  owner: story 2.1.
  Status: open, deferred (2026-12-06; D-3 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-23, story 2.1, built): the projects list answers at most the first 2,000 projects the caller may open, by name, and says when more exist (`projectsTruncated`), as Administration's table does. No paging is built. Status: closed (2026-12-23).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md` (D-16; limit 6)
  summary: Story 1.12 lets an administrator create a project from Administration and add, change the role of and remove a project's members on its members page. Story 1.14's log records each (its criteria list "role and membership changes" and "project creation"): the time, the administrator, the project's name at the time, the person, and the role before and after. Until story 1.14, none is logged.
  owner: story 1.14.
  Status: open, deferred (2026-12-06; D-16 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I3): taken by spec 3b, D-2 ruled (a), Claude, accepted on Kevin's instruction, 2026-12-09: `project_created`, `member_added`, `member_role_changed`, `member_removed`, with the project's name and the roles at the time.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by spec 3b (`54ac1f1`); tested by `server-tests/activity-administration.test.ts` "Project (I3)" and "Members (I3)".
  Status: closed (2026-12-10): built by story 1.14.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md` (D-16, D-9; limits 5 and 7)
  summary: Story 1.12 adds the administrator-only read `allProjects` (GET `/api/v1/projects/all`), untested with tokens. Story 1.19 shows it refuses every token, an administrator's included (standing rule 2). Story 1.19 also rewords the members page's line about administrators ("Administrators open every project as an Editor, member or not. A role given to an administrator here applies if they become a standard user."), since an administrator's stored role then decides what their read-and-draft token may change in that project (CG-10), and reconsiders the default role (Viewer for everyone, D-6, as Kevin accepted with D-9 on 2026-12-06) for an administrator added in Add a member.
  owner: story 1.19.
  Status: open, deferred (2026-12-06; D-16 ruled Claude, accepted on Kevin's instruction; D-9 ruled by Kevin).
  update (2026-12-19, story 1.19 spec, frozen; D-21, the product owner's): `allProjects` is taken by story 1.19 build 6; the members page's line is reworded by build 12 and Viewer stays the starting role for everyone.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: `allProjects` refuses every token; the members page says what an administrator's role decides for their tokens; the starting role stays Viewer (story 1.19, D-21, builds 6 and 12).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md` (rows I4, I8, I9)
  summary: `accepted-limits.md` rows with no entry here that story 1.12 takes: story 1.8 row 15 (the members read shows an administrator's stored role; the removal reply has no version) by spec 3a (D-9: shown with an Administrator chip and an explaining line; D-11: the page reads again, so no version is needed); story 1.8 row 23 (a role change on the list is not browser-tested) by spec 3a (the member's list then shows the new role); story 1.8 row 10 (a retried change answers "already a member" or "changed") in part by specs 3a and 3b (shown as stale with Read again; no answer checked by reading again), the server's answer staying as accepted.
  owner: story 1.12.
  Status: open, taken by story 1.12 (2026-12-06); closes when specs 3a and 3b are built.
  update (2026-12-06, story 1.12 spec 3a, built, commit `da7a823`): row 15 done (D-9: administrators listed with their stored role, the Administrator chip and the line about administrators, `project-members.spec.mjs` "Administrator: …"; D-11: the page reads again, so the removal reply needs no version). Row 23 done ("Role change: …" then opens the member's projects list in another browser context and finds "Your role: Viewer"). Row 10's stale part done ("Stale role: …", "Stale add, Choice gone: …", "Deactivated meanwhile: …": "Not saved: ‹message›" with Read again, sent once); its no-answer part (the landed check) stays with story 1.12 spec 3b. Status: open for row 10's no-answer part only, owner story 1.12 spec 3b.
  update (2026-12-07, story 1.12 spec 3b, built, commit `b46a8d4`): row 10's no-answer part done (D-12): after no answer the members and people are read again; if that read shows the change landed, the success status replaces the line (an add also clears the form), otherwise the line stays with the choice kept, and if that read does not answer, the second line shows with Read again. Tested by `project-members.spec.mjs` "No answer, landed", "No answer, landed (Remove)", "No answer, not landed" and "No answer, read fails". Every row this entry names is done. Status: closed (2026-12-07).

## Deferred from: story 1.12 whole-story review (2026-12-07)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md` (limit 4; D-8; story 1.12 whole-story review, finding 13)
  summary: Story 1.12's Remove step and its status line say that a removed member's entries stay ("Everything they entered in it stays, with their name on it."; "Their earlier entries stay."). Until story 2.1 no project holds entries on the server, so this is true by construction only. The first story whose records a removed member keeps (story 2.1 onward, the records keeping names by story 1.8's D-8) adds a test that a removed member's entries stay with their name. Story 2.1's criteria in `epics.md` do not mention it, so story 2.1's deferred-work intake must pick this line up (as it must the paging line above, review doubt D5).
  owner: story 2.1.
  Status: open, deferred (2026-12-07; orchestrator ruling on the whole-story review's finding 13, Claude, accepted on Kevin's instruction).

## Deferred from: story 1.12 close (2026-12-07)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/tickets/story-pr-24-round-2-plan.md` (leftover note, the fix session's own doubt)
  summary: Possible stale "Project not found" on the members page. An administrator who is not a member of the project is demoted, presses the project's Try again, and that read answers `project_not_found` after the page has already seen the promotion back. The page would then show "Project not found" to an administrator until they navigate away. Read from the code only: not reproduced and not verified. It predates pull request 24's round 1.
  owner: the next story that changes `site-studio/src/admin/ProjectMembers.jsx` (none is named yet): reproduce it first; fix it there if real, otherwise close this entry as disproven.
  Status: open, unverified (2026-12-07; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/tickets/story-pr-24-round-4-plan.md` (review finding 7)
  summary: Browser tests that open the prototype's address can act before the prototype's own header is shown: the project page's interim header satisfies their first wait, and a header-less "Opening your workspace" view follows it. `pending-input.spec.mjs` "Header stacking" failed this way once on WebKit in CI and now waits for Export. `signin.spec.mjs` "signing in opens the app with an account menu holding the name and Sign out" (about line 234) still reads and opens the account trigger with no such wait; it has not been seen to fail. `signin.spec.mjs` about line 334 and `session-in-place.spec.mjs` about line 762 first press a button only the prototype has, so they have no gap. Also seen once each during story 1.12 and not investigated: `users-invite.spec.mjs` "Menu, Open, Escape" and `user-detail-security.spec.mjs` "The panel goes with its link".
  owner: the first later story whose CI run shows one of these failing; it adds the wait or finds the cause.
  Status: open, possible flakes (2026-12-07; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.13 spec, frozen (2026-12-07)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-17; limit 7)
  summary: Story 1.13 adds the administrator recovery command and its use. Story 1.14's log records both, as its criteria say: issuing, recorded as made from the host with the account it names (written when the installation object first sees a new code, the first request after the command, since the command cannot reach the object), and using the code. Until story 1.14, neither is logged.
  owner: story 1.14.
  Status: open, deferred (2026-12-07; D-17 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I4, I5): taken by spec 2b, D-12 ruled (a) by Kevin, 2026-12-09: `admin_recovery_issued` (actor the host, written when the installation first sees a new code), `admin_recovery_used` (with the network address) and wrong codes and waits as `admin_recovery_failed`, one entry per network address a minute; a code nobody tries is never logged (limit 6).
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): built as taken by spec 2b (`c21acd3`); tested by `server-tests/activity-recovery.test.ts` "Recovery issue", "Issue, no account", "Recovery use (I5)", "Wrong recovery codes" and, after the whole-story review's #2, "No active administrator" through the routes. The review's #5 adds that a use which cancels a live reset link says so ("Their unused reset link was cancelled.").
  Status: closed (2026-12-10): built by story 1.14.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-17; limit 6)
  summary: Story 1.13's use of an administrator recovery code leaves the account's access tokens and any refresh grants (none exist yet). Story 1.19 decides whether a recovery revokes them (AD-22: "Recovery also ends refresh grants") and shows that the two public routes `adminRecoveryRead` and `adminRecoveryUse` ignore a bearer token, as every public route does.
  owner: story 1.19.
  Status: open, deferred (2026-12-07; D-17 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; D-3, the product owner's): decided: using an administrator recovery code, or a reset link, revokes all of the account's tokens (build 4); build 6 shows that the two public routes ignore a token.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: using an administrator recovery code revokes the account's tokens; the two public recovery routes ignore one (story 1.19, builds 4 and 6).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-17; limit 8)
  summary: The recovery command of story 1.13 is for Cloudflare only: it puts the Worker secret `ADMIN_RECOVERY`. A self-hosted installation has no such secret until story 2.23, so every recovery request there answers `admin_recovery_not_issued`. Story 2.23 adds the self-hosted form of the command, keeping the same secret content, counting and use.
  owner: story 2.23.
  Status: open, deferred (2026-12-07; D-17 ruled Claude, accepted on Kevin's instruction).
  update (2026-12-09, story 1.13 whole-story review, #8 and #1; #8 deferred here by ruling, Claude, accepted on Kevin's instruction): (1) wording: until story 2.23 a self-hosted installation answers every recovery request `admin_recovery_not_issued`, whose message tells the person to "Run the recovery command for a new one", a command that does not exist for them; story 2.23 words the self-hosted form of that refusal (or of its README note) to name its own command. (2) Review #1's self-hosted note: the installation now refuses a never-seen code that expires no later than an unexpired current code, used or not (Kevin's ruling of 2026-12-09 on D-4), so an older code cannot be revived after a use. On Cloudflare the window was Worker copies still holding an older secret; self-hosted it would open only if two processes or versions with different `ADMIN_RECOVERY` values serve one installation at once, or an older value is restored. Story 2.23's command should supply the secret so that a running installation switches to the new value at once, and should not restore an earlier value; if it can, the installation refuses that older code (limit 3), and the operator runs the command again.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-15, D-17)
  summary: Story 1.13 documents the recovery command in `site-studio/README.md` ("When the only administrator is locked out"). Story 9.1 carries it into the published instructions, with the PowerShell form spec 1 records.
  owner: story 9.1.
  Status: open, deferred (2026-12-07; D-17 ruled Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-17; limit 11)
  summary: An installation restore taken before an administrator recovery code was used, restored within that code's hour while the Worker secret still holds it, would bring back a state in which the code is unused, so it would work again. Epic 8's installation restore (story 8.7's recovery procedure) must keep or invalidate the recovery records (`admin_recovery_used`, `admin_recovery_current`, `admin_recovery_replaced`).
  owner: Epic 8 (story 8.7).
  Status: open, deferred (2026-12-07; D-17 ruled Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/deferred-intake.md` (row I5; story 1.3's SPEC non-goal)
  summary: Story 1.3 left "the recovery code clearing the wait" to story 1.13 (CA-44), with no entry of its own here. Taken by story 1.13 spec 2 (D-6, Kevin's): the use clears the account's email count and sets its marker floor (with DW 170).
  owner: story 1.13.
  Status: done (2026-12-07): built by story 1.13 spec 2; the use clears the email count and sets the marker floor through story 1.11's functions.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md` (D-2, D-10; DW 299)
  summary: AD-12's refinement in `architecture.md` ("Invitation and reset secrets hold at least 32 random bytes, and recovery codes at least 20 characters") reads as if it applied to two-step recovery codes. Its source, CA-55, concerns the administrator recovery code, which story 1.13 makes 24 symbols (D-2) and names apart from two-step recovery codes (D-10). The sentence should say "the administrator recovery code". A planning-document edit, which no build spec makes.
  owner: a planning correction through `bmad-correct-course`, Kevin's to start.
  Status: open, deferred (2026-12-07; orchestrator's instruction at the story 1.13 freeze).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/tickets/story-whole-story-review-1-plan.md` (whole-story review #15)
  summary: Story 1.13's deployed run (`site-studio/deploy/acceptance/admin-recovery.mjs`, criterion 14) shows on Cloudflare only that a code works within 60 seconds and is refused when used again. Its administrator has no two-step verification and no session, and every earlier code was used before the next run, so it does not show on Cloudflare that the use resets two-step, ends sessions, or that a rerun replaces an unused code. Local server and browser tests cover these. Story 10.6's acceptance run could add a rerun-before-use case (run the command twice, then use the first code and the second within the rollout window), which would also have exposed review #1 (an older, never-presented code revived after a use, fixed on 2026-12-09).
  owner: story 10.6.
  Status: open, a suggestion for story 10.6's intake (2026-12-09; #15 rejected for story 1.13, Claude, accepted on Kevin's instruction).

## Deferred from: story 1.13 close (2026-12-09)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/tickets/story-pr-25-round-1-plan.md` (the fix session's proposal after pull request 25's first CI run)
  summary: The invitation and reset pages are the only lazily loaded pages without `loadPage`'s one-time retry. When a stylesheet request fails once in CI (`net::ERR_TOO_MANY_RETRIES`, the failure in story 10.1's entry, seen again on `browser-tests/invitation.spec.mjs:392`), they show their load failure where the other pages would retry and pass.
  owner: story 10.1, with its entry on that CI failure: give both pages the retry, or find the cause.
  Status: open, a suggestion (2026-12-09; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/tickets/story-pr-25-round-2-plan.md` (leftover notes)
  summary: Pull request 25's rounds changed D-5's effect: the password's rules run only for a matched administrator recovery code, and their refusal is answered by the installation object after its liveness refusals. A wrong code is counted whatever the password; a live correct code with a weak password still costs no attempt. The side effects no later story fixes (the rollout window, the transient error on an object reset, the answer while set-up is open) are items 10 to 12 of SCRUM-335.
  owner: none: recorded so a reader of the frozen `decisions.md` finds the change.
  Status: closed as recorded (2026-12-09; the round 1 fix pushed on Kevin's "Yes, fix and push", the round 2 fix on his "Yes, fix it"; the limits Claude's, accepted on Kevin's instruction).

## Deferred from: story 1.14 spec, frozen (2026-12-09)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md` (D-20; limit 13)
  summary: Story 1.14 adds the administrator-only read `activity` (GET `/api/v1/activity`), untested with tokens (none exists yet). Story 1.19 shows it refuses every token, an administrator's included (standing rule 2). The log's `actor_via` column is stored with `viaText` and null until then, so story 1.19's token entries, "via agent" and the Agent actions filter need no change of the log's shape.
  owner: story 1.19.
  Status: open, deferred (2026-12-09; D-20 ruled (a), Claude, accepted on Kevin's instruction).
  update (2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I19): the same holds for story 1.15's four administrator-only settings routes; see the story 1.19 line under "Deferred from: story 1.15 spec, frozen (2026-12-10)" below.
  update (2026-12-19, story 1.19 spec, frozen; D-18 and D-19, the product owner's): taken by story 1.19 build 6 (the refusal) and build 9 ("via agent" and the filter).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: `activity` refuses every token; entries show "via agent" and there is a filter for agent actions (story 1.19, builds 6 and 9; `evidence.md` row 23).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md` (rows I5 and I15; story 1.13's limit 10 and review A4)
  summary: Story 1.13's limit 10 (whoever controls the Cloudflare account can take over any administrator with no trace in the app) and its review's A4 (no notice to other administrators) have no entries of their own. Story 1.14's spec 2b logs every use of an administrator recovery code with its network address (I5, taken, D-12 ruled (a) by Kevin); a notice to other administrators is not in story 1.14's criteria and none is added (I15, closed).
  owner: story 1.14.
  Status: recorded (2026-12-09; D-12 ruled (a) by Kevin): I5 taken by story 1.14 spec 2b, I15 closed.
  update (2026-12-10, story 1.14 built; story 1.14 whole-story review #6, Claude, accepted on Kevin's instruction): I5 built by spec 2b (`c21acd3`), see the story 1.13 D-17 limit 7 entry above; I15 closed as ruled, no notice added.
  Status: closed (2026-12-10): I5 built by story 1.14, I15 closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md` (D-16, D-20; criterion 18, limit 22)
  summary: Story 1.14's criterion 18 says a revision restore leaves the activity log unchanged. No revision restore exists yet, so story 1.14 meets it by statement. Story 4.2 builds the revision restore: its restore must leave `activity_log` and `activity_failure_accounts` in the installation object unchanged, shown by a test that compares both tables before and after a restore (standing rule 9).
  owner: story 4.2.
  Status: open, deferred (2026-12-09; D-16 and D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-sign-in-events-plan.md` (review finding E1)
  summary: During a deploy on Cloudflare, a new Worker that sends `completeSignIn` the new `address` field to an installation object still running the old code (experiment R11: minutes) is refused by the old strict input schema, so password sign-ins can fail until the object runs the new code. Every operation input added since story 1.2 (for example story 1.6's `client` on the same input) has the same exposure.
  evidence: medium, unverified on a deployed installation. Real by reading: `completeSignInInput` is `.strict()` and the Worker and the object are updated separately during R11's window. Not this spec's to fix (a rule for operation inputs across versions belongs to the update stories of Epic 9, AD-20); settle by deploying an operation-input change to a throwaway installation and signing in during the window.
  owner: story 9.3 (one version at a time: the other version answers `updating`), with story 9.12 for the Cloudflare update workflow. Story 1.14 added an optional `address` field to five operation inputs, which widens the exposure; story 9.12 is the precedent for the same deploy window (the `--url` entry of story 1.5's review round 1). Added 2026-12-10 by story 1.14's whole-story review #7 (Claude, accepted on Kevin's instruction).
  Status: open, deferred (2026-12-09; story 1.14 spec 2's build review).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-seed-guard-plan.md`
  summary: The deploy command now refuses a seed build (SITE_STUDIO_ACTIVITY_SEED=1) for any Worker but site-studio-test-*, and checks the bundle after its own build, but paths outside it can still ship the activity seed route: a seed build followed by a manual `wrangler deploy` or `wrangler versions upload` (any name, or the configured `site-studio`), a seed build left in dist/ (by a guarded deploy to a test Worker, an export run whose rebuild failed, or a build or browser-test run with the variable set) later deployed by hand, a self-hosted installation served from such a dist/ (deploy/selfhost/config.capnp), and two runs in one checkout racing between the bundle check and Wrangler reading dist/.
  evidence: medium. Found by the seed guard's review (2026-12-10, a reviewer on opus at medium effort, by reading Wrangler 4.164.0, vite.config.mjs and the deploy script). The guard lives in the deploy command only; nothing else checks dist/. Options for later: warn after a seeded deploy that dist/ holds a seed build, a lock on the checkout, or a check in the self-hosted start-up.
  owner: story 9.2 (signed release bundles built in CI: check that a release bundle holds no seed route). A hand `wrangler deploy` of a seeded `dist/` stays a limit that matters only after the proof of concept. Added 2026-12-10 by story 1.14's whole-story review #7 (Claude, accepted on Kevin's instruction).
  update (2026-12-10, pull request 26 review round 1, the reviewer's major finding on `SPEC.md:68`; ruling Kevin's): the self-hosted path was confirmed. No fix was made: the repository has no self-hosted start or packaging step to add the bundle check to (`deploy/selfhost/config.capnp` documents a hand `npx workerd serve`; `npm run smoke:selfhost` is a test; no container image exists). Story 2.21 (Run Site Survey Design on your own server over HTTPS) builds that start: its entrypoint must refuse to start when `dist/worker/index.js` holds `/api/v1/acceptance/`, as `scripts/deploy-cloudflare.mjs` does, with a test. Story 9.2 keeps the release-bundle check.
  update (2026-12-31, story 2.21 part 1; Claude, accepted on the product owner's instruction): the self-hosted path is taken: the image's build and its start refuse such a bundle and one that cannot be read, with tests (`tests/selfhost-start.test.mjs`, `npm run smoke:selfhost-image`). A hand `npx workerd serve` checks nothing. Remains: the release bundles (story 9.2).
  Status: open, deferred (2026-12-10; story 1.14 seed guard).

## Deferred from: story 1.14 whole-story review (2026-12-10)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-whole-story-review-1-plan.md` (whole-story review #8)
  summary: The Activity page shows "Activity could not be loaded. Check the connection and try again." for a read the server refused (for example `updating` or `internal_error`), and "Older entries could not be loaded. Check the connection and try again." for a refused Show older read, while the export's failure line shows the refusal's own message, so during an update the table tells the reader to check the connection while Export says the installation is updating.
  evidence: `src/admin/ActivityPage.jsx:164-180`: a `refused` outcome falls through to `TEXT.loadFailed`, and `:421` shows `TEXT.olderFailed` (`activityClient.js:49`) for any failed older read (found by this round's review); `exportFailedText` (`src/admin/activityClient.js`) uses `outcome.message`. `wording.md` gives one read-failed line, so the page follows its letter.
  owner: story 9.8 (What people see while an update runs), which owns the `updating` experience across pages: it decides the Activity page's lines for a refused read and a refused older read.
  Status: open, deferred (2026-12-10; ruling on the whole-story review's #8, Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-whole-story-review-1-plan.md` (whole-story review #10)
  summary: `server-tests/activity-secrets.test.ts` classifies tables, not columns: a new table must be classified, but a new column added to a table already listed as holding no secret, or a new secret column in a listed table, is never searched, so a future stored secret (story 1.19's token hashes) could reach the log while the test stays green.
  evidence: `server-tests/activity-secrets.test.ts:118-163` and `:272-292` list tables only. Story 1.19 adds token columns and must extend this search anyway.
  owner: story 1.19: classify columns, comparing each table's `PRAGMA table_info` against an expected column list, so a new column fails the test until it is classified.
  Status: open, deferred (2026-12-10; ruling on the whole-story review's #10, Kevin's).
  update (2026-12-10, story 1.15 spec, frozen, deferred-intake.md row I18): taken in part by spec 5, D-1 and D-15 ruled (a), Claude, accepted on Kevin's instruction, 2026-12-10: the map key is kept out of `settings` in its own table `settings_secrets`, classified secret-bearing (`ciphertext`, `last4`), and `installation_settings` secret-free, so the search covers them; classifying columns stays story 1.19's.
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 6: columns are classified against each table's `PRAGMA table_info`.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: `activity-secrets.test.ts` classifies every column of every table (story 1.19, build 6).

## Deferred from: story 1.14 pull request 26 review (2026-12-10)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-pr-26-round-2-plan.md` (leftover note; review round 2)
  summary: While a refused date is not part of the applied filters, Export CSV on the Activity page is disabled with the `disabled` attribute and described by the refusal's line. A disabled button cannot take keyboard focus, so a keyboard or screen-reader user cannot move to it to hear why it is unavailable; they hear the reason only through the refusal line's `role="alert"` and the date field's description.
  evidence: `site-studio/src/admin/ActivityPage.jsx`, `ExportControl` (`disabled={running || Boolean(blockedBy)}`, `aria-describedby={blockedBy}`). By reading; not tried with a screen reader.
  owner: none named (a prototype accessibility pass, UX section 10): decide between `disabled` and an `aria-disabled` button that stays focusable.
  Status: open, deferred (2026-12-10; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-pr-26-round-1-plan.md` (review finding 11)
  summary: A date field the Activity page refused (To before From, an unusable date, part of a date) keeps `aria-invalid` and its error line until the next Apply or Clear filters; editing the field does not clear them.
  evidence: `site-studio/src/admin/ActivityPage.jsx`, `apply` and `setField`: `formError` is cleared only by `apply` and `clear`. To before From has behaved this way since spec 4.
  owner: none named (a prototype accessibility pass, UX section 10): needs a UX ruling on when a field's refusal clears.
  Status: open, deferred (2026-12-10; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-pr-26-round-2-plan.md` (not verified)
  summary: The Activity page's handling of a half-typed date (refused on Apply; emptied by Clear filters) is tested in Chromium only. On WebKit iPhone a date is set through the picker, the two tests are skipped there, and whether a date field can hold part of a date on that browser, and what the page then does, is not verified.
  evidence: `site-studio/browser-tests/activity.spec.mjs`, "Part of a date" and "Clear after part of a date" (Chromium only).
  owner: none named (a prototype accessibility pass, UX section 10, which tries the pages on a phone).
  Status: open, deferred (2026-12-10; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.15 spec, frozen (2026-12-10)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-2, D-17; limit 10)
  summary: Story 1.15 adds four administrator-only routes, the read `settings` (GET `/api/v1/settings`) and the saves `settingsInstallation`, `settingsSignIn` and `settingsMaps` (POST `/api/v1/settings/...`), untested with tokens (none exists yet). Story 1.19 shows each refuses every token, an administrator's included (standing rule 2). `projectCreate` becomes person only (D-7), so story 1.19 shows it refuses tokens as a person-only route.
  owner: story 1.19.
  Status: open, deferred (2026-12-10; D-2 and D-17 ruled (a), D-2 by Kevin, D-17 Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 6, `projectCreate` as a person-only route.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: the settings routes and `projectCreate` refuse every token (story 1.19, build 6; `evidence.md` rows 35, 36).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-9, D-10, D-17, D-18; limit 7)
  summary: Story 1.15 stores the Google Maps key encrypted in `settings_secrets` (`KeyGuard`, associated data `settings:google_maps_key`) and uses it nowhere. Story 2.7 delivers it to members' browsers by decrypting it through `SettingsStore` with the deployment key, removes the prototype's per-session key dialog, and makes the Maps notice's present tense true (CA-37). No route answers the key before then.
  owner: story 2.7.
  Status: open, deferred (2026-12-10; D-9, D-10 and D-18 ruled (a), Kevin; D-17 Claude, accepted on Kevin's instruction).
  update (2027-01-02, story 2.7 refined; Claude, accepted on the product owner's instruction): taken by story 2.7, its first part (E07-REQ-01 to 26), which closes it.
  Status: closed (2027-01-02; Claude, accepted on the product owner's instruction): built by story 2.7, its first part. One route, `GET /api/v1/maps/google-key`, answers it to signed-in people alone (`server-tests/maps-key.test.ts`), the dialog is gone, and the Maps notice's words are true. Not tried against Google itself.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-16, D-17; criterion 18, limit 12)
  summary: Story 1.15's criterion 18 says a revision restore leaves settings unchanged. No revision restore exists yet, so the criterion is met by statement and its evidence is deferred. Story 4.2, which builds the restore, shows that settings (`settings`, `installation_settings`, `settings_secrets`) are unchanged by one.
  owner: story 4.2.
  Status: open, deferred (2026-12-10; D-16 and D-17 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-16, D-17; limit 11)
  summary: Story 1.15's settings are in no backup. Epic 8 includes `settings`, `installation_settings` and `settings_secrets` in the installation's backups, the secret still encrypted under the deployment key, and restores them.
  owner: Epic 8.
  Status: open, deferred (2026-12-10; D-16 and D-17 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-1, D-9, D-10, D-17)
  summary: Story 9.13's GitHub token for Cloudflare updates is a settings secret: a `settings_secrets` row encrypted through `KeyGuard` with its own associated data, shown only by its last 4 characters, changed through a versioned administrator-only save that logs `setting_secret_changed` without any part of the token.
  owner: story 9.13.
  Status: open, deferred (2026-12-10; D-1, D-9, D-10 and D-17 ruled (a), D-9 and D-10 by Kevin; D-1 and D-17 Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-1, D-2, D-11, D-17)
  summary: Story 1.16's "require two-step verification for everyone" joins Settings' Sign-in group: a column of `installation_settings` raised under the Sign-in group's version, its change logged as `setting_changed` (from and to), and its control on the Settings page's Sign-in form.
  owner: story 1.16.
  Status: open, deferred (2026-12-10; D-1, D-2, D-11 and D-17 ruled (a), D-2 by Kevin; the rest Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md` (D-4, D-9, D-17)
  summary: Story 1.17's Email group joins Settings as a fourth group with its own version and save; an HTTP email service key or SMTP password is a `settings_secrets` row, encrypted and shown by its last 4 characters; emailed links use the public address stored by story 1.15 (normalised origin, `https:` for a changed address), never a request header (CA-57).
  owner: story 1.17.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): met by story 1.17's builds 1, 4 and 6 (`evidence.md`, rows 1, 2, 7 and 22). The SMTP password is story 1.18's, under story 1.17's line on the sender interface.
  update (2026-12-19; Claude, accepted on the product owner's instruction): the SMTP password is stored encrypted, tied to its host, port and user name, shown without any character of it, and kept only for the same server (story 1.18, build 2; evidence.md rows 1, 16, 17).
  Status: closed (2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.20 spec, frozen (2026-12-11)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md` (D-4, D-5, D-8, D-15, D-17, D-18)
  summary: Story 1.21 builds on story 1.20's tokens and tools. Its focus-outline case goes into `tests/style-tokens.test.mjs`, which refuses custom properties outside `src/theme/tokens.css` (D-18): if `components.css` or per-screen `--ui-` properties are needed, story 1.21 widens that allow-list. Its DOM, accessibility-tree and computed-style comparisons extend `browser-tests/style-capture.spec.mjs` and `qa/style-equivalence/` (D-15). Its size ruling starts from D-4 and D-5: `--target-field` is used only by 44 px heights inside narrow-screen queries, `--text-field` and `--target-dense` are unused, and 16 px control text and other sizes are literal.
  owner: story 1.21.
  Status: open, deferred (2026-12-11; D-17 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md` (D-2, D-3, D-12, D-17; brownfield.md sections 4, 5, 9)
  summary: Story 3.4 merges near-duplicate colours and fixes contrast through token values. Near-duplicates kept apart by story 1.20 include D-2's three (`--color-backdrop-alt`, `--shadow-dialog-alt`, `--color-accent-tint`, the last also the prototype's `--mint`) and `--muted` (`#71807d`); one token per value means a change to `--color-surface` or `--color-accent` moves every role sharing it (white button text, focus ring, borders; D-3); known readings: teal on `--color-accent-soft` 4.48:1, `--muted` 4.13:1 on white. The exact-colour backdrop assertions of D-12 (`session-in-place`, `account`, `two-step-required`, `settings` browser files) change with `--color-backdrop-solid` and `--color-backdrop-alt`.
  owner: story 3.4.
  Status: open, deferred (2026-12-11; D-17 ruled (a), Claude, accepted on Kevin's instruction).
  update (2026-12-12, story 1.20 pull request 31 review, Codacy on `site-studio/src/admin/signin.css` line 28): still open, widened. Labels on accent-coloured buttons take `--color-surface` because the value is the same white (D-3); give them a role-specific on-accent text token (for example `--color-on-accent`) when story 3.4 adjusts token values, so a change to the surface does not move button text. Not fixed in story 1.20: it adds a token the map does not hold. Claude, accepted on Kevin's instruction.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md` (D-1, D-17)
  summary: Story 3.3's status language takes its colours from the success, danger and warning tokens of `src/theme/tokens.css` and adds any it needs (for example the overlap purple) as tokens named for their role.
  owner: story 3.3.
  Status: open, deferred (2026-12-11; D-17 ruled (a), Claude, accepted on Kevin's instruction).

## Deferred from: story 1.20 whole-story review (2026-12-12)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-1)
  summary: The style guard `tests/style-tokens.test.mjs` misses colours inside a quoted or base64 `data:` URI, `.pcss` files, stylesheets outside `src/` pulled in by `@import` or from a `.jsx`, a `--x:{}` block value (any `var(--x)` still fails), escaped identifiers such as `\72 ed`, and vendor colour keywords that do not end in `color` (`-webkit-activelink`, `-moz-hyperlinktext`, `-moz-activehyperlinktext`, `-moz-visitedhyperlinktext`, `-moz-field`, `-moz-fieldtext`, `-moz-dialog`, `-moz-dialogtext`, `-moz-cellhighlight`, `-moz-buttonhoverface` and others, and `-apple-system-*`; F-4 refuses only `-webkit-`/`-moz-` identifiers ending in `color`, `-webkit-link` and `-webkit-text`). None occurs in the tree today; story 1.21 adds shared stylesheets and closes the gaps it needs.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-2)
  summary: The style test's import-order case checks only entries that import `styles.css`; today `main.jsx` and the PDF harness are the only entries and both are covered, but a future entry that imports a page stylesheet without `styles.css` would pass without the token import.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-3)
  summary: The comparer's `NEVER_LEFT_OUT` set in `qa/style-equivalence/compare-computed.mjs` misses `fill`, `stroke`, `caret-color`, `text-decoration-color`, `text-shadow`, `background-image` and others; `leave-out.txt` has no entries, so nothing is excused today. Widen it when story 1.21 extends the tools (D-15).
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-4)
  summary: The comparer ignores the viewport stored in each capture file, and nothing records the browser version or commit; the static check normalises only `rgb`/`hsl` and keys custom properties by name alone, so scoped or `@media` token overrides (a theme) would be refused. Matters when story 3.4 or a theme changes token values.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-5)
  summary: `browser-tests/style-capture.spec.mjs` writes into an output folder it does not empty, so a failed run can leave stale files from an earlier one; the README asks for an emptied folder per run, and F-6's refusals catch a missing or empty state but not a stale one. Empty or refuse a non-empty folder when story 1.21 extends the capture.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-6)
  summary: The D-12 backdrop assertions do not check `:modal`; the three dialogs fall back to `setAttribute('open','')` if `showModal()` throws (`main.jsx`, `TwoStepRequiredDialog.jsx`, `SettingsPage.jsx`). Add `expect(element.matches(":modal")).toBe(true)` in the shared backdrop helper, and consider making the Settings WebKit fallback a hard assertion, since WebKit reads the exact value.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-7)
  summary: No browser test asserts the exact colour of `--color-backdrop` (`#17231f66`: My account, the invitation panel); criterion 8 names only the two opaque backdrops and the computed capture covers these states. Add the assertion when story 3.4 changes backdrop values.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (whole-story review N-8)
  summary: In the computed-style capture, Tab is pressed at 1280 px only and the focus carries over to the 390 px capture of the same state; recorded in `evidence.md` as the build's reading. Decide whether the narrow capture should focus on its own when story 1.21 extends the capture.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; noted by the whole-story review, not this story's to fix).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-whole-story-review-fixes-plan.md` (builds 2 and 7)
  summary: Local runs of the computed-style capture stop on a server load failure (`net::ERR_TOO_MANY_RETRIES` on a stylesheet or script chunk) in about half the runs, so a capture takes several attempts from an emptied folder; seen in builds 2 and 7. Story 1.21, which reuses the capture, finds the cause (for example the local server under load) or retries a failed asset load before stopping.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; recorded with the whole-story review fixes).

## Deferred from: story 1.20 pull request 31 review (2026-12-12)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-pr-31-round-1-plan.md` (CodeRabbit's additional finding on `site-studio/qa/style-equivalence/static-check.mjs` 456 to 458)
  summary: The static check compares at-statements (`@import`, `@charset`, `@layer a, b;`) as entries of their own and checks only that `@import` and `@charset` come before every rule; it does not compare where an `@layer` statement stands relative to the layer blocks, and that position decides the layer order. Neither build has an `@layer` today. Add the check (or compare statements and rules in one sequence) when story 1.21 or a later story introduces layers.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/tickets/story-pr-31-round-1-plan.md` (review finding 7)
  summary: That CI never uploads a QR trace or screenshot from the computed-style capture rests on `.github/workflows/test.yml` never setting `STYLE_CAPTURE_OUT`; nothing enforces it. Add a guard (the capture skips when `CI` is set, or a unit test fails if a workflow names `STYLE_CAPTURE_OUT`) when story 1.21 extends the capture.
  owner: story 1.21.
  Status: open, deferred (2026-12-12; low; noted by the round's review, not a reviewer's finding on the pull request).

## Deferred from: story 1.21 spec (2026-12-12)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-3, D-20; class-map.md section 5)
  summary: Story 1.21 keeps on their screens the look declarations that differ between copies of a shared kind (residuals X1 to X7 and X10 of its `class-map.md` section 5): the Administration fields' invalid border and field errors in `--color-danger-text` where the shared classes use `--color-danger` (`administration.css`, `activity.css`, `settings.css`, `projects.css`); Administration hints in `--color-text-secondary` where `ui-field-hint` uses `--color-text-muted`; the reset link field's monospace font; the user detail's busy buttons (`.55` opacity, `not-allowed` cursor, no hover); the sign-out warning's Cancel at weight 700 where the quiet button is 600; the account menu's Sign out busy cursor; Activity export's `:disabled` dim. Story 3.4, which merges near-duplicate colours, decides whether each joins its shared class (a visible change), then moves it into `src/theme/components.css` and deletes it from the screen.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; D-3 ruled (a) by Kevin, "Yes, all (a)"; D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-8, D-20; class-map.md section 6)
  summary: Three focusable elements keep a focus ring that is not the app's after story 1.21: the user detail's membership links (`UserDetail.jsx` `MembershipList`) and the members page's role radio buttons (`ProjectMembers.jsx`) show the prototype's 3 px `#53b5a8` ring at 3 px offset (`styles.css` line 10), about 2.6:1 on white, below the 3:1 graphic contrast UX section 10 asks for focus rings; the reset page's "Done" paragraph (`ResetPasswordPage.jsx`, focused by the page) shows the browser's own ring. Story 3.4's focus pass gives them the shared ring (`ui-focus-ring` for the links and radio buttons, `ui-focus-target` for the paragraph), a visible change.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; D-8 ruled (a) by Kevin, "Yes, all (a)"; D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-4, D-20)
  summary: Story 1.21 shares two busy looks for buttons while a request runs (`aria-disabled="true"`): `ui-button-busy-fill` (the hover fill and a progress cursor: sign-in, set-up, two-step, invite and invitation buttons) and `ui-button-busy-dim` (opacity `.6`, default cursor: the members page, Activity's Show older, Settings, the unused links' Cancel), beside the user detail's own `.55` look and Activity export's `:disabled` dim. Story 3.4 decides whether every button gets one busy look.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; D-4 and D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-2, D-20); the proposal's decision 10
  summary: Sizes stay on each screen's class after story 1.21 (CA-65): primary buttons 32, 40, 44, 46 and 48 px high, fields 40, 44 and 46 px, chips 24 and 28 px, radio buttons and the checkbox 18, 20 and 24 px, side padding 12 to 22 px, type 13, 15 and 16 px, the fields' 6 px gap and the link button's 3 px underline offset; the 44 px and 16 px literals story 1.20 kept (its D-4, D-5) are among them. Story 3.4's spec decides whether each kind of control gets one size (the proposal's decision 10, ruled (c)); if so, the size moves into the shared class from the target tokens and the screens' size rules are deleted, and the account menu's 3 px sign-out heading offset (the one listed focus exception, `.account-panel .signout-warning-heading:focus-visible`) is settled with it.
  owner: story 3.4.
  Status: open, deferred (2026-12-12; D-2 and D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-20); class-map.md sections 2, 4
  summary: Story 1.21's four chips (`users-chip`, `account-chip`, `two-step-chip`, `activity-mark`) take their shape from `ui-chip` and keep their status colours on their screens' classes; no status chip component is built. Story 3.3 builds the status chip on `ui-chip` and decides in its spec whether these chips move onto it.
  owner: story 3.3.
  Status: open, deferred (2026-12-12; D-20 ruled (a), Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md` (D-7, D-20; class-map.md section 7; brownfield.md section 3.7)
  summary: Looks and mechanics that repeat on two or more screens but are outside story 1.21's approved list stay on their screens: the white section boxes (`user-detail-section`, `settings-group`, `projects-form`, the Activity filters' `fieldset`, `users-scroll`, `projects-list`), the grey information box (`invitation-notice`; `two-step-notice` took the shared `ui-notice` in story 12.1, 2026-12-24), the warning notes (`settings-note`, `projects-notice`), the failure blocks with Try again (`users-failure`, `projects-failure`, `project-page-failure`), the status lines with and without `tabIndex`, the account menu popover's item look, field labels, the `requestFocus` layout effect of seven Administration screens, and the field wiring that `Field` does not fit (Settings, the create-project form, Activity's dates, the members' select, the user detail's inputs, the two password fields with the rules list). Under standing rule 17, the next story that adds or changes a screen using one of them makes it shared, with the second use as its reason.
  owner: a later story under standing rule 17 (the next to touch one of these screens).
  Status: open, deferred (2026-12-12; D-7 and D-20 ruled (a), Claude, accepted on Kevin's instruction).

## Deferred from: story 1.21 whole-story review (2026-12-13)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review D5)
  summary: A late copy result can overwrite a newer one: neither `InvitePanel.jsx`'s copy handler nor `ResetLinkPanel.jsx`'s `copyLink` guards against a stale attempt, so pressing Copy link twice can let the first `writeText`, settling after the second, show its result (Copied, or a failure that refocuses the field) over the newer one. `TwoStepSetup`'s `useCopy` keeps an attempt counter; the two panels should do the same. There since before story 1.21 (the story moved the clipboard call into `copyText` and kept the race).
  owner: the next story that changes the reset link panel.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): met for `InvitePanel.jsx` by story 1.17's build 9; open for `ResetLinkPanel.jsx` alone.
  Status: open, deferred (2026-12-13; low, pre-existing; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review G6)
  summary: No routinely run test checks what `src/theme/components.css` draws: outside the manual style capture, nothing asserts the focus outline and offset, the invalid field border, the busy cursor and fill, or hover, so deleting `.ui-focus-target:focus:not(:focus-visible){outline:none}` or changing `.ui-field-control[aria-invalid="true"]` passes `npm test` and the browser suite; the pairs test also accepts `ui-focus-ring` where `ui-focus-target` is meant. Add a few `toHaveCSS` or focus-ring assertions in one or two existing browser files.
  owner: story 3.4 (its focus and look pass), or the next story that changes `components.css`.
  Status: open, deferred (2026-12-13; medium; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review G4 (d))
  summary: `expectSharedClasses` (`browser-tests/shared-classes.mjs`) does not check `<a>` links styled as buttons or `[role=button]` elements for `ui-button`; only the static pairs test covers the links that carry a screen class.
  owner: the next story under standing rule 17 that adds a button-styled link.
  Status: open, deferred (2026-12-13; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review G8)
  summary: Smaller holes in `tests/shared-class-pairs.test.mjs`: spread props, a `class=` attribute and a lowercase `tabindex` are never read (none exists today, but nothing enforces it); contradicting variants (`ui-button-primary ui-button-secondary ui-button-danger` together) are not refused; a screen class with a run-time part glued to it is judged only through `OPEN_PLACES`; the import pattern `/(^|\/)ui\/\w+\.jsx$/` also matches a look-alike `ui/Field.jsx` in another folder.
  owner: the next story that changes the pairs test.
  Status: open, deferred (2026-12-13; low; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review G10)
  summary: The entry-order case of `tests/style-tokens.test.mjs` reads only `main.jsx`'s own import lines: a JS module imported before `theme/tokens.css` (today `./admin/invitationAddress.js`) that pulled in a stylesheet would emit that CSS before `components.css` unnoticed. Require `tokens.css` to be the first import, or check that nothing imported before it brings in CSS.
  owner: the next story that changes `main.jsx`'s imports or the style test.
  Status: open, deferred (2026-12-13; low; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review G11)
  summary: `tests/style-equivalence-comparers.test.mjs` pins none of these code paths, which exist and read correctly: in compare-dom, an element missing or extra (by count only), a changed tag, changed own text, a changed title or body class, a removed attribute, a leave-out actually honoured; in compare-computed, a path difference, a pseudo-element on one side only, a property missing on one side, a duplicate forced record. Add one fixture case for each.
  owner: the next story that changes the equivalence comparers.
  Status: open, deferred (2026-12-13; low; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review observation 7)
  summary: Ten screen rules beat a `ui-` rule of the same specificity only because they load after `components.css`: `.activity-error`, `.settings-error`, `.project-members-error` and `.projects-field-error` against `.ui-field-error`; `.activity-note,.activity-hint` and `.settings-hint` against `.ui-field-hint`; `.reset-link-field` against `.ui-field-control`; `.signout-warning-cancel` against `.ui-button-quiet`; the small-screen dialog padding in `twoStepRequired.css` and `signin.css` against `.ui-dialog`. Correct today and guarded by the import-order case; raising each selector one step would remove the dependency.
  owner: story 3.4 (which settles these residual looks).
  Status: open, deferred (2026-12-13; no change needed now; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (review observation 8)
  summary: `site-studio/AGENTS.md` "Shared parts": the focus bullet calls `ui-focus-target` "the 4 px ring", but it is the 2 px ring at a 4 px offset; the first bullet's list of shared parts does not name `src/ui/focusable.js`. Correct the wording.
  owner: the next story that edits `site-studio/AGENTS.md`'s "Shared parts".
  Status: open, deferred (2026-12-13; low, agent-context wording; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (its review, Blind Hunter 3 and the rulings audit's 10)
  summary: A failed style capture still keeps a screenshot: `browser-tests/playwright.config.mjs` sets `screenshot: "only-on-failure"`, and the capture turns off only traces (review S3). A failing state's screenshot can show the values the capture masks in its files (the two-step key, the invite and reset links); they are throwaway local test values, written to the `--output` folder or the ignored `test-results/`. Add `screenshot: "off"` (and `video: "off"`) to the capture's `test.use`.
  owner: the next story that changes the style capture.
  Status: open, deferred (2026-12-13; low, beyond this round's rulings; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-whole-story-review-fixes-plan.md` (its review, Blind Hunter 9)
  summary: `expectSharedClasses` judges `PanelDialog`'s panel (`[role=dialog]`, `ui-panel-raised`) but not its backdrop, a role-less `<div className="ui-dialog-backdrop ui-dialog-backdrop-dim">` (`src/ui/PanelDialog.jsx`), so dropping either backdrop class passes every helper call; only the pairs test's forwarding check (static) covers it. Judge a panel's backdrop by kind too.
  owner: the next story that changes `browser-tests/shared-classes.mjs` (with G4 (d)).
  Status: open, deferred (2026-12-13; low, beyond review G4 (c)'s ruling; Claude, accepted on Kevin's instruction).

- source_spec: story 1.21 pull request 32 round 2 (`_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-pull-request-32-round-2-plan.md`)
  summary: Once the session reads as signed in, the app preloads the sign-in page's code (`site-studio/src/main.jsx`, `preloadSignIn` and `loadSignIn`; through Vite's preload helper, a `<link rel="modulepreload">` for `SignInPage-*.js` and its dependencies, then `import()`). On WebKit under Playwright (the iPhone profile), when that request began before the window's load event and was held by a test, load never fired and `requestAnimationFrame` did not run until the request was released. Chromium was unaffected. For a later look: start the preload after load (or when idle). It is unshown whether a real slow network on Safari does the same, or how long a real user would wait. The preload is older than story 1.21: it came in with `293c007` (story 1.6 spec 7a1, 2026-11-27) and is at story 1.21's base `8edcf38`.
  evidence: scratch runs in round 2, never committed. With load held open for 4 s by an image, `page.goto` timed out 3 of 3 on webkit-iphone, a click after `waitUntil: "commit"` hung 150 s 3 of 3, and a probe found no animation frame in 3 s while the code was held (`readyState` `interactive`). Chromium passed 3 of 3 with load firing at about 4.2 s. The test now holds the session read until load (round 2).
  owner: a later story that changes how pages load their code; application change, Ask First.
  Status: open, deferred (2026-12-14; unshown outside Playwright; orchestrator's ruling, Claude, accepted on Kevin's instruction).

## Deferred from: story 1.16 spec (2026-12-14)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md` (D-2, D-11; deferred-intake.md, row 1254)
  summary: update to the entry at row 1254 of this file (story 1.15's hand-off of "require two-step verification for everyone" to Settings' Sign-in group): taken by story 1.16 specs 1, 2 and 3 (D-2, D-11): the column `require_two_step` of `installation_settings` under the Sign-in version, its change logged as `setting_changed` (`require_two_step`, from and to), and its checkbox in the Sign-in group.
  owner: story 1.16.
  Status: closed (2026-12-16; built by story 1.16 builds 1 to 3, see the update at the end of this file; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md` (D-15; deferred-intake.md, row 1050)
  summary: update to the entry at row 1050 of this file (the offer's own set-up can lose valid recovery codes when a requirement arrives during it): taken by story 1.16 spec 4 (D-15): the offer's set-up takes its own hold, separate from `setupHeld`, from "Set up two-step verification" to the recovery codes' closing button, which reads the session before releasing it.
  owner: story 1.16.
  Status: closed (2026-12-16; built by story 1.16 build 4, see the update at the end of this file; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md` (D-7; limit 4; deferred-intake.md, row 1000)
  summary: update to the entry at row 1000 of this file (story 1.11's routes untested with tokens): the two-step requirement now also comes from the installation's setting `require_two_step` (story 1.16). Story 1.19 refuses a token of an account owing set-up by either source, on every route and on the MCP endpoint (Epic 11), using the SQL fragment story 1.16 spec 1 exports.
  owner: story 1.19.
  Status: open, deferred (2026-12-14; D-7 Kevin's, "A").
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 5 for every route, with the exported rule. The MCP endpoint is Epic 11's.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed for every gated route: refused by either source, before the route's class is looked at (story 1.19, build 5; `evidence.md` row 55). The MCP endpoint stays with Epic 11.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md` (limits 1, 2, 3, 5 and 6)
  summary: Story 1.16's post-proof-of-concept limits, for `accepted-limits.md` once the story is done: (1) a deployment key lost or replaced after the setting is turned on confines every account without two-step until the operator restores it; (2) an open page that only pings keeps showing until its next gated request or session read; (3) a password holder can set up two-step first on an account owing set-up, an administrator takeover for an administrator without two-step; (5) an open set-up-only dialog stays up after the setting is turned off until its next session read, dropping a set-up not yet confirmed; (6) an account that signed in while required has lost its pending set-up offer when the setting is turned off.
  owner: story 1.16 (to `accepted-limits.md` when it is done).
  Status: closed (2026-12-16; moved to accepted-limits.md, section "Story 1.16", rows 1 to 5; row 6 (limit 7) was never in this entry; Claude, accepted on Kevin's instruction, 2026-12-16).

## Deferred from: story 1.16 build 5 evidence (2026-12-16)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1254)
  summary: update to the entry at row 1254 of this file (story 1.15's hand-off of "require two-step verification for everyone" to Settings' Sign-in group): built by story 1.16. The column `require_two_step` of `installation_settings` and its reader (commit eab96f5; server-tests/two-step-everyone.test.ts "creates installation_settings.require_two_step as INTEGER NOT NULL DEFAULT 0, checked to 0 or 1, on a fresh installation (review R1-9)" and "Default: with no saved row requireTwoStep() is false and the read's Sign-in group answers requireTwoStep false; a saved row answers its…"); the save under the Sign-in version and its `setting_changed` entry (commit 060d1e3; server-tests/settings-require-two-step.test.ts "Turn on, then off: each is stored, raises the version, is named in changes and writes one setting_changed entry in wording.md's words"); the checkbox in the Sign-in group (commit fee0aeb; browser-tests/two-step-everyone.spec.mjs "Turn on (criterion 1)…" and settings.spec.mjs "The checkbox, saved off (story 1.16, criterion 1)…", in chromium and webkit-iphone). Evidence: the story 1.16 spec folder's evidence.md.
  owner: story 1.16.
  Status: closed (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1050)
  summary: update to the entry at row 1050 of this file (the offer's own set-up can lose valid recovery codes when a requirement arrives during it): built by story 1.16 build 4 (commit 5e60a98, D-15). The offer's set-up takes its own hold from "Set up two-step verification" to the recovery codes' closing button, which reads the session before releasing it. browser-tests/two-step-everyone.spec.mjs "Offer hold (D-15, row 1050): the setting turned on while the offer's set-up shows its QR step leaves the offer in place, no new set-up starts, the confirm succeeds with the scanned code, and the recovery codes stay unt…", "Offer, closing button (D-15)…", "Offer, closing reads fail (D-15)…", "Offer, cancel (D-15)…" and "Offer state read (D-15)…", and two-step-required.spec.mjs "Read across the confirm (story 1.16, ruling 2), offer: …", in chromium and webkit-iphone.
  owner: story 1.16.
  Status: closed (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1000)
  summary: update to the entry at row 1000 of this file (story 1.11's routes untested with tokens): nothing about tokens was built by story 1.16. The fragment is exported by site-studio/server/installation/twoStepRule.ts (`twoStepRequiredSql`, `twoStepOwedSql`) and the gate decides every session request with it; story 1.19 uses it to refuse a token of an account owing set-up by either source, on every route and on the MCP endpoint (Epic 11).
  owner: story 1.19.
  Status: open, deferred (2026-12-16).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): as the entry above on the same rule: taken by story 1.19 build 5.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed with the entry above on the same rule (story 1.19, build 5).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("Commands run"; story 1.16 build 4's triage)
  summary: Timing-sensitive server tests fail now and then, also at d1c6f21: the default 5-second timeouts of the table sweeps in `server-tests/two-step-store.test.ts`, `signin-store.test.ts` and `invitation-store.test.ts`, and the 100 ms limit of `signin-timing.test.ts` (see also the entry at row 265). None failed in this build's one run (`npm run test:server`: 90 files, 1,501 passed, 145.85 s). Give the three table sweeps an explicit timeout and review the timing limit.
  owner: none named (proposed: story 10.1, or the next story that changes those files).
  Status: open, deferred (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/tickets/story-the-invitation-path-and-open-pages-plan.md` (Review Triage Log, B4 and T4)
  summary: A set-up already scanned in My account is replaced when the requirement arrives before its code is sent. No codes are lost; a dead entry stays in the person's authenticator app. D-15's hold covers the offer's set-up from its start, not My account's.
  owner: none named (proposed: the next story that changes two-step set-up).
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/tickets/story-the-invitation-path-and-open-pages-plan.md` (Review Triage Log, T3)
  summary: Sign out in the set-up-only dialog works while the confirm is in flight, so the recovery codes can arrive with nowhere to show. The person can sign in and make new ones in My account.
  owner: none named (proposed: the next story that changes two-step set-up).
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("The one failure")
  summary: update to the entry at row 375 of this file (Chromium fails a request with `net::ERR_NO_BUFFER_SPACE` under machine load; story 1.5 row 45 of accepted-limits.md): in the full chromium run of ten browser files on 9560fa4, browser-tests/session-use.spec.mjs "Set-up elsewhere (story 1.16, ruling 1)…" failed at opening the app: Chromium's request for the script chunk `setup-*.js` failed with `net::ERR_NO_BUFFER_SPACE` and the page showed "The projects page could not be loaded". The file alone passed in a rerun (27 of 27) and the case passed in webkit-iphone. The trace's network record shows the page's one retry (`retryPage`, site-studio/src/main.jsx 160 to 177) asking again for the projects page's own chunk and stylesheet with `?retry=1`, both answered 200; it reloads every other stylesheet that had failed, but it did not ask again for `setup-*.js`, another script chunk, so it did not recover. The code is not changed by story 1.16.
  owner: story 10.1 (as the entry at row 375).
  Status: open, deferred (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("The one failure")
  summary: The page's one retry (`retryPage`, site-studio/src/main.jsx 160 to 177) asks again for the page's own script chunk and reloads failed stylesheets, but not another script chunk that failed (a chunk the page shares with others). So a person whose browser drops one such request sees "The projects page could not be loaded" until they press Reload. True before story 1.16; seen in story 1.16 build 5 on `setup-*.js`.
  owner: none named.
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/tickets/story-pull-request-33-round-1-plan.md`
  summary: The shared test helper `refusalOf` (site-studio/server-tests/signin-helpers.ts) searches a refusal for entered values with `toContain`, so when that check fails the message prints the raw reply and the value it found. The values are throwaway ones made by the tests. The settings save test no longer relies on it; other server tests do. Use `includes` and name the value by its place, with the next change to that file.
  owner: none named.
  Status: open, deferred (2026-12-17; low; Claude, accepted on Kevin's instruction, 2026-12-17).

## Deferred from: story 1.17 spec (2026-12-17)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-1, D-9, D-13; deferred-intake.md, row 1260)
  summary: update to the entry at row 1260 of this file (story 1.15's hand-off of the Email group): taken by story 1.17 builds 1, 4 and 6: a fourth group with its own version and save, its key a `settings_secrets` row (`email_service_key`), and links built on the stored public address. The SMTP password goes to story 1.18.
  update (2026-12-19; Claude, accepted on the product owner's instruction): the SMTP password is stored encrypted, tied to its host, port and user name, shown without any character of it, and kept only for the same server (story 1.18, build 2; evidence.md rows 1, 16, 17).
  owner: story 1.17.
  Status: closed, met by builds 1, 4 and 6 (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-2, D-3, D-20; limit 1)
  summary: Story 1.17 leaves one sender interface in `server/email/sender.ts` (a message in; accepted, refused with a status, or unconfirmed out) and a service list in `shared/email.ts`. SMTP is a second sender with its own fields, its own 10-second and 30-second limits (CA-42) and a private-network deployment setting, which story 1.17 does not add: its requests reach public addresses only. What an SMTP error may show follows story 1.17's D-3.
  update (2026-12-19; Claude, accepted on the product owner's instruction): SMTP is the second sender, with its 10, 10, 30 and 50 seconds, a documented private-network setting and errors by D-9 (story 1.18; evidence.md rows 4, 5, 7 to 11, 14, 15, 18).
  owner: story 1.18.
  Status: closed, met by story 1.18 (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-20; limit 10)
  summary: Story 1.17 adds the administrator-only routes `settingsEmail`, `settingsEmailTest` and `invitationEmail`, untested with tokens (none exists yet): story 1.19 shows each refuses every token. `passwordForgot` is public and ignores one (CG-22). Extends the entries at rows 1000 and 1229 of this file.
  owner: story 1.19.
  Status: open, deferred (2026-12-17; Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 6.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: the three email routes refuse every token and `passwordForgot` ignores one (story 1.19, build 6).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-4)
  summary: The installation object's email job reads the deployment key from its own `env` (D-4 amends story 1.5's D-22 for that job alone). Story 2.23's self-hosted key file must reach the object as well as the Worker.
  owner: story 2.23.
  Status: open, deferred (2026-12-17; D-4 Kevin's).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-6; limit 6)
  summary: The limit of 10 "Forgot password" requests an hour from one network address relies on a trustworthy client address, as the sign-in limit does (the entry at row 181 of this file): an unknown address has no address limit, and self-hosted a visitor can choose the address they are counted under.
  owner: stories 2.21 and 2.22.
  Status: open, deferred (2026-12-17; Claude, accepted on Kevin's instruction).
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): taken for the bundled web server (the client's own address reaches the server). Stays open for story 2.22.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-20; SPEC.md, Access and restore)
  summary: A revision restore leaves the email settings, waiting messages, counts and reset links unchanged (standing rule 9). No revision restore exists yet; story 4.2 tests it.
  owner: story 4.2.
  Status: open, deferred (2026-12-17; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-20; SPEC.md, Access and restore)
  summary: The email settings and the service key's ciphertext are part of the installation's backup. Recovering the whole installation does not restore waiting messages or the hour's counts, and cancels restored reset links.
  owner: stories 8.1 (backup) and 8.7 (recovery).
  Status: open, deferred (2026-12-17; owner named 2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (D-4, D-20)
  summary: The `email` alarm kind is ordinary background work under AD-20: while an update's record exists it does nothing but set its alarm again. Rows older than 15 minutes are then dropped, so an update loses any "Forgot password" request made just before it. A call from another release that stops the object during an administrator's send must not repeat the send (the `call.ts` option of story 1.17 build 2).
  owner: Epic 9 (story 9.3).
  Status: open, deferred (2026-12-17; D-4 Kevin's, D-20 Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md` (deferred-intake.md, row 1375)
  summary: update to the entry at row 1375 of this file (a late copy result can overwrite a newer one): taken by story 1.17 build 9 for `InvitePanel.jsx` only. `ResetLinkPanel.jsx` is unchanged by story 1.17 and stays with that entry's owner.
  owner: story 1.17 (the invite panel).
  Status: closed, met by build 9 for the invite panel; the entry at row 1375 stays open for `ResetLinkPanel.jsx` (2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.17 build 1 (2026-12-17)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-email-settings-in-the-store-plan.md` (review findings B1, E1)
  summary: An installation rolled back from a build with a third email service would hold a service name the older build does not know. The whole settings read would then fail, and so would turning email off. Read an unknown service as a defined state, or state the limit. Not reachable until a third service exists.
  update (2026-12-19; Claude, accepted on the product owner's instruction): a stored service this version does not know reads as the state "unknown": email is off until changed (story 1.18, D-14; evidence.md). A return to story 1.17's code is not helped (limit 10).
  owner: story 1.18.
  Status: closed, met by story 1.18 for its version and later ones; a return to story 1.17's code stays a limit (2026-12-19; Claude, accepted on the product owner's instruction).

## Deferred from: story 1.17 build 2 (2026-12-17)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-sending-and-the-test-message-plan.md` (review findings E8, A-W3)
  summary: The count of messages and the limit notes trust the machine's clock. Rows written while it ran ahead keep counting after it is corrected, so 100 of them hold email back until that time passes. Ignore rows dated in the future, or state the limit. Not tested.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): see also the whole-story review's finding 23 below, the same clock and the waiting rows. The cap of 200 new requests (D-29) already ignores requests dated ahead.
  owner: story 2.26.
  Status: open, deferred (2026-12-17; moved from Epic 2 2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.17 build 3 (2026-12-17)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-emailed-reset-links-plan.md` (review finding A1)
  summary: Reset links, an administrator's included, trust the machine's clock. Set back, it lengthens a live link's life, and an expired link that a cancel skipped works again until it is pruned. Marking expired, unused rows cancelled as well would close the second. Not tested.
  owner: story 2.26, beside build 2's line on the clock.
  Status: open, deferred (2026-12-17; moved from Epic 2 2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-emailed-reset-links-plan.md` (review finding B8)
  summary: The order of `password_resets` rows (`rowid`) decides which reset link is newer, so a copy or restore of the table must insert its rows in that order.
  owner: story 8.7.
  Status: open, deferred (2026-12-17; owner named 2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.17 build 6 (2026-12-17)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-emailing-an-invitation-and-the-owners-notice-plan.md` (review finding 7)
  summary: The owner's notice and its Activity entries (`reset_notice_not_sent`, a notice's `email_limit_reached`) record the issuer with `via: null`. When a token can issue a reset link, store the issuer's `via` on the waiting row so these entries keep the agent's mark (FR-74).
  owner: story 1.19.
  Status: open, deferred (2026-12-17; Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): nothing to build: `accountResetLink` is administrator only and refuses every token (D-23).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed, nothing to do: no token can issue a reset link (story 1.19, D-23).
  Status: closed (2026-12-19; Claude, accepted on the product owner's instruction).

## Deferred from: story 1.17 build 7 (2026-12-18)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-the-email-group-on-the-settings-page-plan.md` (review finding 9)
  summary: Settings' key fields (the map key and the email service key) are password fields in a submitted form, so a browser may offer to save the key in its password manager; the Email group's sender field gives it a username to pair. A fix (no real form submission, or a text field masked by CSS) changes both groups. Not observed in a real browser.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): placed with story 1.18, which adds an SMTP user name and password to the same group, so that one fix covers all three fields; look at it in real browsers first. The harm is a key kept in the administrator's own password manager.
  update (2026-12-19; Claude, accepted on the product owner's instruction): looked at in Chrome, Edge, Firefox and Waterfox: all offered to keep a secret, so the three secret fields are masked text fields (story 1.18, build 7); Safari, extension password managers, a page over HTTPS and Android were not looked at.
  owner: story 1.18.
  Status: closed, met by story 1.18's build 7; Safari is deferred under "Deferred from: story 1.18 (2026-12-19)" (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-the-email-group-on-the-settings-page-plan.md` (review finding 10)
  summary: A failed browser test's Playwright trace and report (kept on failure, uploaded by CI for 14 days) hold the generated test keys typed into Settings' key fields. The keys are made for the run and reach only the stand-in on the same machine; `settings.spec.mjs` does the same with the map key.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): merged with build 8's line below: the trace and call log also hold the generated new password typed on the reset page and the emailed reset link.
  owner: story 10.1, which holds the test harness rows.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.17 build 8 (2026-12-18)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-forgot-password-on-the-sign-in-and-reset-pages-plan.md` (review finding 21)
  summary: A failed browser test's Playwright trace and call log (kept on failure, uploaded by CI) hold the generated new password typed on the reset page and the emailed reset link, secret included, passed to `page.goto`. The values are made for the run and reach only the local test servers; `reset-page.spec.mjs` already does the same, and build 7's line covers the test keys.
  owner: story 10.1, under build 7's line above.
  Status: closed, merged into build 7's line (2026-12-18; Claude, accepted on Kevin's instruction).

## Deferred from: story 1.17 build 10 (2026-12-18)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-evidence-plan.md` (first server run, 2026-12-18)
  summary: `server-tests/email-job.test.ts` can fail under the full run when a connection to the local stand-in is lost; its set-up does not check that the test message was accepted, so a lost one shows up later as an unrelated failure. 2 of 1,744 failed once ("Network connection lost"; a missing link with last failure `unconfirmed`), then the file passed three times alone and the full run twice. The second failure's cause is inferred. Asserting `accepted` in `worldOf` would settle it if it recurs.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): every set-up the review named now expects its test message to be accepted (`testMessageAccepted` in `server-tests/email-helpers.ts`; `email-send.test.ts` tests the message itself), and the test's own control call to the stand-in is tried once more when its `fetch` throws. Nothing the product sends is repeated. Why the connection was lost is still not known.
  owner: story 1.17.
  Status: closed, fixed (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-evidence-plan.md` (decision 1)
  summary: Self-hosted sending has no standing check. `smoke.mjs` cannot name the stand-in (`tests/outgoing-requests.test.mjs`, D-18), so the email job under the self-hosted runtime was shown once by a script outside the repository (`evidence.md`, C7). A standing check would have to live outside `deploy/`.
  update (2026-12-18, story 1.17 whole-story review's fix round; Claude, accepted on Kevin's instruction): placed with story 1.18, which sends under the self-hosted configuration against a test mail server and needs the same harness (a script under `server-tests/` that adds the stand-in binding to a temporary copy of `config.capnp`), then one of story 2.24's named cases. Until then limit 27 of story 1.17's `decisions.md`.
  update (2026-12-19; Claude, accepted on the product owner's instruction): a standing check exists: npm run smoke:selfhost-email, passed on Windows, and a CI step that has now run and passed on Linux, in pull request 35; then story 2.24.
  owner: story 1.18, then story 2.24.
  Status: closed for story 1.18; its place among story 2.24's named cases stays open under "Deferred from: story 1.18 spec (2026-12-18)" (2026-12-19; Claude, accepted on the product owner's instruction).

## Deferred from: story 1.17 whole-story review (2026-12-18)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (fix round, F1)
  summary: The 100 messages an hour can tell whether an email has an account. Only a request for an active account uses a place, so a person with an account of their own who knows about 33 other accounts' emails can fill the hour but for one place, ask for an email X, then ask for their own: their message comes only if X has no account. Older than the fix round; limit 5 records only the dropped request. Either accept it in words (limit 5) or charge "Forgot password" for every admitted request from a budget of its own, which strangers could then use up.
  owner: story 1.17 (limit 5).
  Status: closed, accepted as a limit by the product owner, 2026-12-18 (limit 5 widened).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (fix round, F2)
  summary: Limit 14 understates what one's own messages tell. While a known email's message is being sent the job waits, so two requests of one's own, timed around it, are answered by one message instead of two. Read from the code, not measured. Either reword limit 14 or also remove the fixed second between runs, which narrows the window without closing it.
  owner: story 1.17 (limit 14).
  Status: closed, accepted as a limit by the product owner, 2026-12-18 (limit 14 widened).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (finding 23)
  summary: If the machine's clock is set back, waiting "Forgot password" rows and owners' notices dated ahead go out late, once the clock reaches their due time, and the rule that drops a row at 15 minutes counts from their later date. Beside build 2's line (counted messages keep counting) and build 3's (links). Not tested.
  owner: story 2.26.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (finding 25)
  summary: "Email it"'s status line in the invite panel is hidden with `display:none` while empty, so a screen reader may miss its first message, which is the only sign of the result since focus stays on the button. Extends the entry at row 404 of this file. No screen reader was used.
  owner: story 3.4.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (finding 26)
  summary: The service key's rule (20 to 200 characters, the pattern, the trim) and its sentence repeat the map key's. Story 1.18 adds a third secret to Settings: write the shared part once then.
  update (2026-12-19; Claude, accepted on the product owner's instruction): the three secret fields' rule is written once as secretField in shared/email.ts (story 1.18, build 7).
  owner: story 1.18.
  Status: closed, met by story 1.18's build 7 (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/review-whole-story.md` (finding 27)
  summary: The invite panel keeps its own list of send outcomes and its own 25-second limit (`src/admin/invitationClient.js`) beside the shared list and Settings' value, so a new outcome would read "there was no answer" there. Story 1.18 adds the second sender.
  update (2026-12-19; Claude, accepted on the product owner's instruction): the invite panel reads the shared list of send outcomes and waits 65 seconds, as Settings does (story 1.18, build 7).
  owner: story 1.18.
  Status: closed, met by story 1.18's build 7 (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-pull-request-34-round-1-plan.md` (B1, V6)
  summary: On the Settings page a read that started before a Reload, or before a later read of the same group, can still overwrite what that showed.
  evidence: `read` in `src/admin/SettingsPage.jsx` compares versions only after a save or a test, and `reload` raises no count. The next save is then refused as changed, and Reload answers it. Found by reading; not reproduced. Older than the round.
  Status: open, deferred (2026-12-18; Claude).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-pull-request-34-round-1-plan.md` (V5)
  summary: On the Settings page a read still on its way removes the line of a test message refused for the limit, not answered, or sent with an old version.
  evidence: these answers raise no count, so `read` replaces the Email group and its line. It needs a test sent while the read after signing in again is on its way. Found by reading; not reproduced. Older than the round.
  Status: closed (2026-12-18; pull request 34, round 2, CodeRabbit's finding): reproduced and fixed. Every test answer is counted, so such a read keeps the line and gives the group only its newer state; a newer version still replaces the group. Browser test in `browser-tests/email.spec.mjs`.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-pull-request-34-round-2-plan.md` (review 1, 2)
  summary: On the Settings page a read that arrives while a test message is still on its way, or after something was typed in the Email group, leaves the group's state as it was, though the read's may be newer.
  evidence: `read` in `src/admin/SettingsPage.jsx` keeps such a group whole on a merge; taking the state alone when the versions are equal would do. The next read or Reload corrects it. Found by reading; not reproduced. Older than the round.
  Status: open, deferred (2026-12-18; Claude).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/tickets/story-pull-request-34-round-2-plan.md` (review 3)
  summary: On the Settings page a read still on its way can remove the line of a save that was refused, stale or not answered, with its Reload: the fault round 2 fixed for tests.
  evidence: `savedCount` is raised only by a save answered `saved`. It needs a save of a key alone (its field is emptied on sending, so nothing counts as entered) while the read after signing in again is on its way. Found by reading; not reproduced. Older than the round.
  Status: open, deferred (2026-12-18; Claude).

## Deferred from: story 1.18 spec (2026-12-18)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-1, D-24)
  summary: The architecture after story 1.18's real run (build 4). After a pass: AD-16's list gains outgoing TCP sockets, AD-18 the SMTP implementation, and R13's row its result. After a failure: AD-18 and R13's row record it. No build of the story edits it.
  update (2026-12-19; Claude, accepted on the product owner's instruction): the gate is ruled a pass (decisions.md, rulings made during the builds; run record deploy/acceptance/runs/smtp-2026-12-19-4.md). Add to AD-16 outgoing TCP sockets, for server/email/smtp.ts alone (D-24); to AD-18 the SMTP implementation (the message writer mime.ts, the conversation smtp.ts, encryption begun as a second step in both forms, limits of 10, 10, 30 and 50 seconds); to R13's row the result: delivered to a real mailbox from both hosts in both forms, and the server called by its number refused at the secure step (self-hosted: a failed secure connection; Cloudflare: a connection dropped while securing, the log giving no reason). Limits 15 to 17 of decisions.md go with it. The architecture was updated the same day (`architecture.md`, AD-16, AD-18 and R13's entry).
  owner: the orchestrator, after build 4's result is ruled.
  Status: closed, done 2026-12-19 (Claude, accepted on the product owner's instruction; D-1, D-24 the product owner's).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-15, D-16; limit 7)
  summary: The image must let an operator fill in story 1.18's commented network block of `config.capnp` (one address, one certificate file) without rebuilding it, and set `HOST_KIND`. A bundled web server must wait at least 60 seconds for a reply. Only if SMTP is offered.
  owner: story 2.21.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction; D-15, D-16 the product owner's).
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): the waiting is done: the bundled web server waits 120 seconds. The network block and its certificate file are story 2.21 part 4's.
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): closed: the images take `PRIVATE_MAIL_SERVER` and `authorities/mail-authority.pem`, and each start turns the block on in a copy in memory; `HOST_KIND` needs no setting. Tested by `tests/selfhost-mail.test.mjs` and `npm run smoke:selfhost-image -- settings`. Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-20)
  summary: `server-tests/selfhost-email.mjs` (story 1.18, build 5) becomes one of the self-hosted suite's named cases.
  owner: story 2.24.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-13)
  summary: Story 1.18 adds no route; `settingsEmail` now also carries an SMTP password and stays refused to every token. Extends story 1.17's line on the same routes. Only if SMTP is offered.
  owner: story 1.19.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).
  update (2026-12-19, story 1.19 spec, frozen; Claude, accepted on the product owner's instruction): taken by story 1.19 build 6; its test sends no password.
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): closed: `settingsEmail` refuses every token; the test sends no password (story 1.19, build 6).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-13; SPEC.md, Access and restore)
  summary: `email_smtp` and the SMTP password's ciphertext are part of the installation's backup. Only if SMTP is offered.
  owner: story 8.1.
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (D-10; limit 6)
  summary: A send by SMTP may take 50 seconds, so an update that waits for the `email` job waits longer than story 1.17 assumed. Only if SMTP is offered.
  owner: Epic 9 (story 9.3).
  Status: open, deferred (2026-12-18; Claude, accepted on Kevin's instruction; D-10 the product owner's).

## Deferred from: story 1.18 (2026-12-19)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/evidence.md` (Accepted limits, build 5, B9)
  summary: A new release's `config.capnp` replaces the operator's copy, and with it the filled-in private mail server block. The release must keep that setting. Extends the entry on story 1.18's commented network block under "Deferred from: story 1.18 spec (2026-12-18)".
  owner: story 2.21.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): closed: the setting is `PRIVATE_MAIL_SERVER` in the operator's `.env`, outside the image; it holds after a newer image and after `docker compose build --no-cache` (image check, group `settings`). Status: closed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (whole-story review, finding 16)
  summary: With the `email_smtp` row damaged or missing, Settings can still say that email is working while every send is refused as off.
  owner: Epic 9, the update stories.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (whole-story review, findings 18 and 19); `evidence.md` (Accepted limits, build 5, B12)
  summary: The self-hosted email check (`server-tests/selfhost-email.mjs`) uses one port for all its starts and says little when the runtime does not start: a start-up failure shows only the runtime's exit code. No test holds a send open for longer than 10 seconds through the whole request path. Beside the entry that makes the check one of the self-hosted suite's named cases, under "Deferred from: story 1.18 spec (2026-12-18)".
  owner: story 2.24.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md` (whole-story review, finding 17)
  summary: The real run's script, `deploy/acceptance/smtp.mjs`, can leave things behind on rare interrupted paths. Check its clean-up before it is used again.
  owner: the next story that uses `deploy/acceptance/smtp.mjs`.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/evidence.md` (Accepted limits, build 7, O3)
  summary: The prototype's "Connect Google Maps" dialog takes its key in a password field, so a browser may offer to keep it, as it did for Settings' secret fields (story 1.18, build 7). Story 1.18 left the dialog as it is.
  owner: the story that replaces the dialog (story 2.7 removes the prototype's per-session key dialog, by the entry under "Deferred from: story 1.15 spec, frozen (2026-12-10)").
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).
  update (2027-01-02, story 2.7 refined; Claude, accepted on the product owner's instruction): taken by story 2.7, its first part (E07-REQ-26): the dialog goes, and no other field takes its place.
  Status: closed (2027-01-02; Claude, accepted on the product owner's instruction): built by story 2.7, its first part. A key that a browser's password manager already keeps cannot be reached from the page; the manual's part (version 6 story 2.7, its third part) says to delete it there.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/evidence.md` (Deferred items taken, DW 543)
  summary: The clock after a password hash inside a Durable Object is measured (0 ms later on Cloudflare, about 207 ms later self-hosted), but the ruling on story 1.6's D-15 guard stays open. See the entry under "Deferred from: story 1.6 spec 1 review (2026-11-26)".
  owner: story 1.6's ruling, the product owner's.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/evidence.md` (Deferred items taken, DW 1585; What is not shown)
  summary: Safari was not looked at for what it offers to save in Settings' masked secret fields (story 1.18, build 7, D-18). Look when a Mac or iPhone is at hand.
  owner: none named; when a Mac or iPhone is at hand.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/backlog/story-notice-readable-over-window-plan.md`
  summary: The workspace's short messages always show a tick icon, also when they report a refusal or failure ("This is not a supported PhySec project file.").
  evidence: `noticeCard` in `site-studio/src/App.jsx` always draws `CheckCircle`; `toast()` takes no kind. Old behaviour, seen in review.
  owner: the story that converts the workspace to the shared classes.
  Status: open, deferred (2026-12-21; Claude).

## Deferred from: story 1.19 spec (2026-12-19)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-13, D-14)
  summary: Story 2.1's changes use story 1.19's `TokenOperations` in the project's store, in the same step as each change, so a repeated identifier is applied once within that project. Story 2.1 rules whether a session may or must send `operationId` (refused until then). Its first draft-change routes are the first an agent can use.
  owner: story 2.1.
  Status: open, deferred (2026-12-19; D-14 the product owner's; D-13 Claude, accepted on the product owner's instruction).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): as built, `TokenOperations` is in `server/objects/tokenOperations.ts`, and a session that sends `operationId` is refused `invalid_input`. Also for story 2.1 (build 8): a project's store has no tokens' job, so its last results stay until the next change made with a token; a release that changes the input or the reply of a draft route may break a repeat across the update; inputs and results must be values that JSON carries; a result has no size limit. And from pull request 39's review (CodeRabbit, round 1): after the machine's clock steps backward, a kept result can look older than it is and its operation can run again; story 2.1 rules on it with its first real routes.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-2, D-7, D-20, D-27)
  summary: `/mcp` calls `admitToken` once for each API call inside a tool call, so the limits and the two-step rule hold. Once a route is declared at `/mcp`, My account and Settings show its address by themselves. CORS for token requests (AD-22) is not built. A connector's token (story 11.7) is made without story 1.19's password question, on which the ruling not to tell the owner rests: story 11.7's spec puts that to the product owner again.
  owner: Epic 11 (stories 11.2, 11.3 and 11.7).
  Status: open, deferred (2026-12-19; D-2, D-7, D-20 and D-27 the product owner's).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): as built, the addresses come from the served routes (`agentAddresses`). The story that declares `/mcp` also checks its address through `GET /api/v1/settings` in `agent-access-settings.test.ts`, whose tests that expect none will then fail. In the Create token panel both address buttons are named "Copy address" (whole-story review, finding 14): the same story gives them the names Settings uses.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (CG-22)
  summary: The router refuses every reviewer-link and update-secret request today, so a token is refused with the rest. The story that opens the class must refuse a token first and test it.
  owner: stories 4.10, 4.11 and 9.3.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-22; criterion 40, CG-25)
  summary: Recovering the whole installation calls story 1.19's function that ends tokens, for all of them; they stay listed as revoked.
  owner: story 8.7.
  Status: open, deferred (2026-12-19; D-22 the product owner's).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): replaces the summary. Recovering the whole installation ends every token with story 1.19's `TokenStore.end`, to which story 8.7 adds a form for all tokens and a reason of its own; they stay listed as revoked. That story also decides what an older release shows after a rollback for a reason, or a `via`, that it does not know: today the whole list of tokens would fail for the reason, and the `via` reads as none.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-15)
  summary: `access_tokens`, `access_token_projects` and `agent_access` are part of the installation's backup. They hold hashes only, never a token.
  owner: Epic 8.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): replaces the summary. `access_tokens`, `access_token_projects` and `agent_access` are part of the installation's backup; they hold hashes only, never a token. Build 8 added a fourth table, `access_token_operations`, which holds the operation identifiers and stored replies of about the last day; Epic 8 rules whether it is backed up. A token written into an identifier without its prefix would stand there in clear (limit 18 of story 1.19).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-11, D-12)
  summary: `TRUSTED_PROXIES` exists, empty as delivered. Fill it with the bundled web server, single addresses or ranges that hold proxies only; its name must stay in the configuration, since its being there is what says "self-hosted". Keep query strings out of that server's log.
  owner: stories 2.21 and 2.22.
  Status: open, deferred (2026-12-19; D-11 and D-12 the product owner's).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): as built, `TRUSTED_PROXIES` is in `deploy/selfhost/config.capnp`, empty. Without the line the server believes `CF-Connecting-IP`, and logs `trusted_proxies_missing` once.
  update (2026-12-31, story 2.21 part 2; Claude, accepted on the product owner's instruction): done for the bundled web server: the delivered list is `unix`, the Unix socket that only it and the application mount, and the web server's log holds no query string. Stays open for story 2.22.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-15)
  summary: Permanently deleting a project also deletes its rows in `access_token_projects`. A chosen list that becomes empty means no project, never all.
  owner: the story that deletes projects for good.
  Status: open, deferred (2026-12-19; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (D-3, D-10, D-14)
  summary: Architecture, AD-22: add what ends a person's tokens (D-3) and that an operation's result is kept with the change, within one project (D-14); make its two lines on a check in the Worker's memory, one "may" and one "runs", one (D-10). No build edits it.
  owner: the orchestrator.
  Status: open, deferred (2026-12-19; D-3, D-10 and D-14 the product owner's).
  update (2026-12-23, story 1.19 done, pull request 39 merged; Claude, accepted on the product owner's instruction): still open after the story: no build edited AD-22. With it, through `bmad-correct-course`: where the epics' criteria 3, 18, 36 and 40 of story 1.19, standing rule 2 and UX screen S-39 differ from what was built, as `decisions.md` and `acceptance-trace.md` of the story's spec record.

## Deferred from: story 1.19 (2026-12-23)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines; builds 1, 4b and 11)
  summary: Three repeats to gather: the helpers repeated between `selfhost-address.mjs` and `selfhost-email.mjs`, the two private copies of the account identifier's field, and the copy button's logic written three times.
  owner: story 2.24.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines; build 3)
  summary: A project's name that holds a comma or a direction control reads wrongly in an Activity entry that lists a token's projects.
  owner: story 1.7's rule on names, with story 1.14's entries: the next story that changes either.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines; build 4)
  summary: The rule "never set again the time that fired" stands in two jobs, the email job and the access tokens' job.
  owner: the story that adds a third job.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines; build 11)
  summary: No test shows that "Turn off email?" closes when the settings give way.
  owner: the next story that changes the Email group in Settings.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines, (b); `pr-39-round-1.md`)
  summary: `browser-tests/style-capture.spec.mjs`, run on request only, stops at states 21 (`.settings-key-state` is found twice since story 1.17's Email group) and shows two address fields where one is expected in states 21, 22 and 41 (build 11's API address). State 42 matched in pull request 39's round 1. The fix proposed there, not run with the checks on: set the six `app-address` and `aria:app-address` values of states 21, 22 and 41 to 2 in `EXPECTED_MASKS`, and find the key state with `page.getByRole("form", { name: "Maps", exact: true }).locator(".settings-key-state")`. The line numbers the file names are those of `8edcf38` (story 1.21), so most no longer point at the code; the selectors beside them do the work.
  owner: the next story that uses that file.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines, (c))
  summary: `tests/outgoing-requests.test.mjs` lists `deploy/` and then reads each file, while the self-hosted scripts make and remove `deploy/selfhost/.smoke-*.capnp` as they run, so `npm test` beside one of them can stop with ENOENT. Not seen. Build 14 of story 1.19 cured the same for `browser-tests/.local/`.
  owner: story 2.24, which gathers the self-hosted checks.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md` (the dated lines, (d))
  summary: In one of twelve runs of `email.spec.mjs`'s test "Session and role, the panel closed before the reply…" in `webkit-iphone`, the invite panel's Email field was empty when the test pressed Create invitation. By the trace it never held the text in any snapshot and was empty 6 ms after the test's fill ended; Name kept its text. Not explained; nothing shows the page at fault. `inviteInPanel` now expects the text after filling Email, and again after filling Name: a failure at the first says that it never arrived or went at once, at the second that the page lost it as Name was filled.
  owner: whoever sees it again in CI.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md` (whole-story review, finding 15)
  summary: In a user's detail, a Revoke answered with a server fault says "Not saved", though the token may have ended.
  owner: the next story that changes the user detail's replies.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/review-fixes.md` (the orchestrator's verdicts, two older low faults)
  summary: In a user's detail a stale "could not be loaded" line can stay after a later read succeeds. In the invite and reset link panels the link field loses its selection in WebKit.
  owner: the first: the next story that changes the user's detail; the second: the next story that changes the reset link panel.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-1.md` (question 1)
  summary: Fields that may not be empty are not all marked `required` for assistive technology: story 1.19's four are, while the session period and the days an invitation lasts in Settings, and older forms, are not. One accessibility item over all forms.
  owner: no story yet; the next story that changes the shared `Field` or those forms.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-1.md` (question 2)
  summary: If setting the email job's alarm fails after a change is stored (`Installation.ts`, `wakingAfter`, and the password reset request), the caller gets an error though the change was made; for a reset link an administrator issues, its value is lost. Found by reading, not tested; older than story 1.19. Answering the result and logging the miss, as `settingTokenJob` now does, would spare the caller the error and keep the link's value, but would not send anything: `wake()` stores the due time before it sets the alarm, so after a failed set the waiting messages stay unsent until the next email request or token change sets the alarm again. The story that takes this also chooses how such a message is sent without that wait, and within what time.
  update (2026-12-24, story 12.1, story 4, built): a store that starts with jobs recorded and no alarm set now sets it, so after a failed set the waiting messages are also sent once the object starts again, but only if no alarm was set at all. Where a later alarm of another job is set, for example `access_tokens`, the start leaves it as it is, and the messages wait for that alarm or for the next email request or token change. The email job drops rows 15 minutes old (`ROW_AGE_MAX_MS`), so such a message may never be sent. The rest stands: the caller still gets the error, and a store that keeps running still waits in the same way.
  owner: the next story that changes the email job.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-1.md` (other follow-ups)
  summary: `endSessionUnderPage` in `browser-tests/access-tokens.spec.mjs`, and the signed-in calls beside it, send a session cookie through Playwright's request; one that fails could leave the cookie in the HTML report, as the token was before `token-request.mjs`. Throwaway accounts on a local test server.
  owner: the next story that changes that file; with story 10.1's entry on traces.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-a-project-starts-with-a-named-work-scope-result.md` (the orchestrator's verdicts)
  summary: The computed-style capture (`browser-tests/style-capture.spec.mjs`) stops at state 21, Settings: `.settings-key-state` matches two elements. Found in story 2.1, which changes neither that screen nor that locator. The capture is run by hand, never in CI, so nothing shows the fault until someone needs it.
  owner: the next story that runs or changes the style capture.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-a-project-starts-with-a-named-work-scope-result.md` (the orchestrator's verdicts)
  summary: In Administration's Projects table, when the list read after a create is replaced by a newer read, focus can go to the status line although the newer read then shows the new project's row. The projects list waits for the newer read since story 2.1. Focus is not lost.
  owner: the next story that changes `src/admin/ProjectsAdmin.jsx`.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-members-open-one-shared-copy-result.md` (the orchestrator's verdicts)
  summary: `useProjectStore`'s `accountId` option and its write after a claim (`src/projectStorage.js`) have no signed-in user since a shared project keeps nothing in the browser. They remain with their unit tests; the clearing of another account's draft is separate and still used.
  owner: version 6 story 2.2, which changes how a project is saved.
  Status: closed.
  update (2026-12-26, version 6 story 2.2, ticket 9, built): the option, the write after a claim and the store's notice of a claim are removed with their unit tests. The clearing of another account's draft and of its review owner keys stays.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-members-open-one-shared-copy-result.md` (the orchestrator's verdicts)
  summary: In full local runs of the server suite, email tests waiting on the email stand-in failed in two of three runs, different ones each time, and passed by themselves. The cause is not known. Story 2.1 changes no email code.
  owner: the next story that changes the email job.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-members-open-one-shared-copy-result.md` (the orchestrator's verdicts)
  summary: On a phone the map's scale bar lies over the bottom of the open project panel and over the tools at the lower left, and the sidebar says "1 floors". Both are older than story 2.1.
  owner: version 6 story 3.1, the project frame.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-editors-save-buildings-and-floors-for-everyone-result.md` (the orchestrator's verdicts)
  summary: Axe finds faults in the workspace that are older than story 2.1: contrast in the floor list, sidebar, map cards, address search, properties and header; names of `.floor-select` and `.map-source` that differ from their text; `aria-label` on the map's drawn lines; and the list of estimate subtotals. `OLDER_FAULTS` in `browser-tests/view-only.spec.mjs` lists exactly the elements passed over; take each out as it is fixed. The test of a refused save checks the reason's line alone.
  owner: version 6 story 3.1, the project frame.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-editors-save-buildings-and-floors-for-everyone-result.md` (the orchestrator's verdicts)
  summary: `project-members.spec.mjs` "Stale role" failed once in a local chromium run: the page showed "The administration page could not be loaded" as it opened, which the error boundary in `src/main.jsx` shows for any error while drawing. It passed six times afterwards. The cause is not known, and the trace was not kept.
  owner: the next story that changes the administration pages, or sooner if CI shows it.
  Status: open, deferred (2026-12-23; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/tickets/story-a-viewer-sees-the-project-with-nothing-to-edit-result.md` (the orchestrator's verdicts)
  summary: When a script shared by several pages fails to load, the page's own second try (`src/main.jsx`, near line 175) asks again for the page's script only, so the page says it could not be loaded although the connection is back. Seen once in a trace of `account-state.spec.mjs` (`net::ERR_NO_BUFFER_SPACE`). Older than story 2.1. It may be the cause of the "Stale role" failure above, which showed the same kind of message; that is not shown.
  owner: the next story that changes how pages are loaded, or sooner if CI shows it.
  Status: open, deferred (2026-12-24; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-changes-made-during-an-update/tickets/story-a-failed-background-job-stops-no-other-and-is-tried-again-result.md` (the orchestrator's verdicts)
  summary: `server-tests/email-smtp-send.test.ts`, "tls: Nothing sent", case "silent at the sign-in", failed once in a run of the whole server suite: the message was to be tried again where it should have been dropped. It then passed four times alone and in a second whole run. The probable cause, not proven, is a slow machine: the case shortens the 30-second limit to 1.5 seconds for every reply, so a slow step before the sign-in ends first. Older than story 12.1.
  owner: the next story that changes the email job.
  Status: open, deferred (2026-12-24; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-a-finished-wall-is-saved-for-everyone-result.md` (the second separate review)
  summary: A project filled to its limits (250 floors, each with 100 outlines of 100 points) is about 110 MB by estimate, not measured, and may be too large to open whole, as the project's read answers every item at once.
  owner: version 6 story 2.6 (loading one floor at a time).
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): taken by story 2.6, stories 1 and 2 (E06-REQ-01 to 11): each floor is read by itself, and a floor holds at most 10 MB.
  update (2027-01-01, story 2.6, its second part, built): the page reads one floor at a time, so a project is no longer too large to open.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-devices-are-saved-and-the-server-numbers-them-result.md`
  summary: The user manual (`docs/user-manual/`, edition of 2026-12-21) describes a design kept in the browser. Story 6 added one note on devices to chapter 7; the chapter's other statements about where a design is kept, and the PDF, are not brought up to date for a shared project.
  owner: ticket 9 of version 6 story 2.2, or the next edition of the manual.
  Status: closed.
  update (2026-12-26, version 6 story 2.2, ticket 9, built): the statements on where a design is kept, what is saved and costs are corrected and the PDF is rebuilt (edition of 2026-12-26). The pictures are still those of 2026-12-21, as `docs/user-manual/COVERAGE.md` says.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-nothing-is-left-in-the-browser-alone-result.md` (the second review)
  summary: A field that still holds a number it sent keeps that number to compare with. When someone else's change is smaller than what the field shows (45.72 sent, theirs 45.721, shown 45.7 or 45.72), the field does not drop it, so typing 45.72 again sends nothing while the server holds the other person's value (`sent` in `site-studio/src/sync/typedValues.js`).
  owner: version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 3 (E04-REQ-36). Still so for the drawing's number fields: they give the field a rounded value (`SavedNumberField` in `App.jsx`), so a smaller change is none to it.
  update (2026-12-30, story 2.4, story 3, built): done (SCRUM-443, E04-REQ-36). The drawing's number fields and its opacity give the field the unrounded value too.

## Deferred from: SCRUM-301, a limit on creating projects (2026-12-25)

- source_spec: `_bmad-output/program-physecdesign/accepted-limits.md` (story 1.7 row 7)
  summary: The limit of 200 projects created by one account in an hour counts the stored project rows (`checkCreateLimit` in `site-studio/server/installation/projectStore.ts`). Nothing deletes such a row today. Once projects can be deleted for good, a deleted project would leave the count, and creating and deleting in turn would pass the limit.
  owner: the story that deletes projects for good.
  Status: open, deferred (2026-12-25; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.2, pull request review and whole-story review (2026-12-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md`
  summary: Two exceptions to what the save status says (whole-story review of 2026-12-26, F3). An addition without an answer, or refused as more than the floor or the project holds, whose item is then deleted on the page, may still arrive: the store holds it while the page says Saved, an exception to INV-2. And an addition refused as "full" may arrive later, once there is room, while the page says "not saved".
  owner: version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 2 (E04-REQ-23). Such an item comes back to the page as saved with the next check.
  update (2026-12-30, story 2.4, story 2, built): done (SCRUM-442, E04-REQ-23). A check that shows an own addition counts it as saved, and shows it again where its deletion was not kept to be sent.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-a-save-without-an-answer-settles-by-itself-result.md`
  summary: Three leftovers of story 2.2. When "another account is signed in in this browser" stopped the look for a building or a floor whose form was closed, nothing looks again by itself once the first account is back in another tab (since the pull request's first fix round the queue of the other items does). Unsaved edits are still lost when the page reads that another account is signed in and loads again. The page does not hear at once that the network is back; the next try comes within 30 seconds.
  owner: version 6 story 2.3.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).
  update (2026-12-27, story 2.3 refined): taken. The closed form and the edits lost to another account by story 2.3, story 5 (E03-REQ-22, 24); the network that is back by its story 2 (E03-REQ-08).
  update (2026-12-27, story 2.3, story 2, built): the network that is back is done (E03-REQ-08): what waits is tried at once when the network is back or the page is shown again. The closed form and another account stay with story 5.
  update (2026-12-28, story 2.3, story 8): the closed form is gone with the form's own saver (SCRUM-440): a name is an item of the queue, which looks for it and sends it as any other. Another account alone stays with story 5.
  update (2026-12-28, story 2.3, story 5, built): another account is done (SCRUM-437). A page that hears of it reads its session, and goes for that account with its edits kept, or stays covered; one whose account is back goes on by itself. All three leftovers are settled.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-routes-zones-notes-and-analysis-settings-are-saved-result.md`
  summary: Others' changes, left from story 2.2 (also from the results of tickets 4 and 8). The session is read after the project, so a reading counts though it was another account's if that one signs in and the first is back between the two; the project's reply could name its account. A route or a note that someone else changed or deleted is not looked at until the page sends an edit of it. An item that only the store has is not shown. No placement of another member is ever taken in, so the held report of the map, the open ids and the undo of an alignment have no test for a placement.
  owner: version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken: the account in the reply by story 2.4, story 1 (E04-REQ-08); routes and notes that nobody looked at, items only the store has, and placements by its story 2 (E04-REQ-15, 16, 24, 27); the undo of an alignment by its story 3 (E04-REQ-37).
  update (2026-12-30, story 2.4, story 1, built): the account is done (SCRUM-441). The rest stays with stories 2 and 3.
  update (2026-12-30, story 2.4, story 2, built): routes and notes that nobody looked at, items only the store has, and placements are done (SCRUM-442). The undo of an alignment stays with story 3.
  update (2026-12-30, story 2.4, story 3, built): the undo of an alignment is done (SCRUM-443, E04-REQ-37), with a browser test of a colleague's placement. All of the entry is settled.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-devices-are-saved-and-the-server-numbers-them-result.md`
  summary: A project with very many devices reads every label to number a new one; not measured.
  owner: version 6 story 2.11.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-the-page-says-whether-an-edit-is-saved-result.md`
  summary: Older than story 2.2, seen by it (also in the results of tickets 3 and 6). In a window under about 350 px the account button passes the edge of the screen. A Viewer's header without a status is tight between 620 and about 700 px. The short message at the top lies over part of the save status for 4.5 seconds. Choosing an item in the list of unsaved items while a wall, a zone or a route is being drawn ends that drawing. Two switches of floor within a quarter of a second can leave the map at the first floor's zoom.
  owner: version 6 story 3.1, the project frame.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md`
  summary: The workspace's fields, notices and their tests use no shared `ui-` classes yet. The fields that story 2.2 added follow the prototype's look on purpose, so that one screen has one look.
  owner: the Epic 3 stories that rebuild the workspace (3.1 onward).
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-a-device-s-label-is-no-longer-its-identity-result.md`
  summary: The design report's references for routes ("R-01") look like the labels of readers. Older than story 2.2. Story 4.15 asks for different label prefixes, so that no two things on a sheet share a label.
  owner: version 6 story 4.15 (design package: contents drawn from a saved revision).
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.2, closure check (2026-12-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-nothing-is-left-in-the-browser-alone-result.md`
  summary: Two browser tests failed once each in `webkit-iphone` on this computer and passed when run again; no fault was found. `session-in-place.spec.mjs` "Read after a change refused: a sign-out-others with no answer": a read of the access tokens, still under way when the test ended the session, opened the dialog before the press. The test should wait for that read. `every-control.spec.mjs`: a press of "Project & layers" did not come through; the cause is not known.
  owner: the next story that changes My account, for the first; the next story that adds a control to the workspace, for the second.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).
  update (2026-12-26): the first is fixed: the test waits for the read of the access tokens. The second stays open.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-nothing-is-left-in-the-browser-alone-result.md`
  summary: What story 2.2 built was not tried on a real phone or by touch, with a screen reader, or with real Google Maps. On a phone, two-point alignment needs it most: the scrolling of its guide, the size of the drawing, and a phone held sideways, where the map is lower than 359 px.
  owner: version 6 story 10.6 for real devices; the first story that has a Google key to test with, for Google Maps.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).
  update (2027-01-02, story 2.7 refined; Claude, accepted on the product owner's instruction): stays open for Google Maps. Story 2.7 has no Google key either and tests with a stand-in; its epic lists what was never tried against Google itself.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-nothing-is-left-in-the-browser-alone-result.md`
  summary: The user manual's pictures are those of 2026-12-21, and some show Undo, Redo or "Saved locally", which a project no longer has. The scripts in `docs/user-manual/tools/` that take them still walk the earlier pages (`docs/user-manual/COVERAGE.md`).
  owner: the next edition of the manual.
  Status: open, deferred (2026-12-26; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.2, third review of the pull request round (2026-12-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/tickets/story-nothing-is-left-in-the-browser-alone-result.md`
  summary: The save queue learns things of the session that the page is not told. When the page's own read after `two_step_setup_required` fails, no set-up dialog opens, though the queue reads every 30 seconds that set-up is owed. When the other account signs out, the line "another account is signed in in this browser" stays, though it is no longer true. Not a regression; the next edit, or showing the tab, settles the first. Suggested: an answer "owed" or "nobody signed in" has the page read the session itself.
  owner: version 6 story 2.3.
  Status: done (2026-12-27): built by story 2.3, story 2 (E03-REQ-10). The queue tells the page of "nobody" and "owed", and the page makes a reading of the session that failed again until the dialog that is due is open or the session is in order. Another account is still not told of (story 5).
  update (2026-12-27, story 2.3 refined): taken by story 2.3, story 2 (E03-REQ-10).

## Deferred from: the README brought up to date (2026-12-26)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md`
  summary: The prototype's local reviews (reviewer links, pinned comments, decisions) cannot be reached. Since story 2.1 the development server opens shared projects, which have no revisions or reviews, and the build with no server has no review service.
  evidence: `site-studio/vite.config.mjs` adds the review service to the Vite development and preview servers, and both also run the Worker. `src/App.jsx` shows the revision and review windows only without `shared`. Tried on 2026-12-26: under `npm run dev`, **Revisions** in a project says "Not available yet in a shared project."; `npm run preview` answers `/api/reviews/` but opens the same installation, at its set-up page; with `dist/client` on a static file server, **Start review** fails with "Failed to fetch".
  owner: version 6 stories 4.10 and 4.11 (reviewer links).
  Status: open, accepted until then (2026-12-26; Claude, accepted on the product owner's instruction).

## Deferred from: story 12.2, first part (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-common-passwords-are-refused/tickets/story-a-common-password-is-refused-at-set-up-and-when-accepting-an-invitation-result.md`
  summary: Only set-up and accepting an invitation refuse a password that is too easy to guess. For the other three places: ask `isTooEasyToGuess` and answer with `passwordTooCommon(field)` (`server/api/handlers.ts`); draw the line with `AnnouncedLine` (`src/ui/Field.jsx`) in the new-password forms; keep the fields read-only while sending; and run the fixed passwords of the tests that change, reset or recover a password against the check, as `signin-routes.test.ts` once set one repeated character. The user manual still describes a new password by its length and the email alone (`docs/user-manual/01-quick-start.md`, `03-first-set-up.md`, `06-signing-in-and-your-account.md`), and its picture of set-up shows the earlier hint.
  owner: version 6 story 12.2, second part (SCRUM-432); the pictures, the next edition of the manual.
  Status: done (2026-12-27): built by story 12.2, second part. The three routes ask `isTooEasyToGuess`, the three forms announce the line and are read-only while sending, the fixed passwords of the tests were run against the check (none that a change, reset or recovery is to accept is refused), chapters 1, 2, 3 and 6 of the manual tell of the refusal at all five places, its picture of set-up was taken again and its PDF rebuilt.

## Deferred from: story 12.2, the build on Windows (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-common-passwords-are-refused/tickets/story-a-common-password-is-refused-at-set-up-and-when-accepting-an-invitation-result.md`
  summary: On the Windows workstation `npm run build` fails, at times more often than not, in Vite's `vite:esbuild-transpile` step of the client, because a temporary file of esbuild is held by another process.
  evidence: See that result file, "The build on Windows". A change for the server bundle alone does not help. A candidate that did not fail in any trial: in `site-studio/vite.config.mjs`, on `win32` and for a build only, make `node_modules/.tmp/` and set `process.env.TEMP` and `TMP` to it before the build. It changes no output. It works around the holder, which is not known.
  owner: the orchestrator of story 12.2.
  Status: done (2026-12-27; Claude, accepted on the product owner's instruction): `site-studio/TESTING.md` says to set `TEMP` and `TMP` for the shell. The configuration is unchanged, because the fault is this computer's and CI, on Linux, does not have it.

## Deferred from: story 2.3, its refinement (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: The check for other people's changes will learn first that a role was taken or given back, that the session ended or that another account is signed in. It must go the ways that story 2.3 builds: edits are kept before the page is replaced; an edit marked "access changed" waits for "Save again"; an answer, or none, counts for the banner. What it takes in changes which kept edits can be put back, so an open offer has to be worked out again.
  owner: version 6 story 2.4.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken: the role, the session, another account and the banner by story 2.4, story 1 (E04-REQ-08 to 13); the open offer by its story 4 (E04-REQ-38, 39).
  update (2026-12-30, story 2.4, story 1, built): the role, the session, another account and the banner are done (SCRUM-441). The open offer stays with story 4.
  update (2026-12-31, story 2.4, story 4, built): done (SCRUM-444, E04-REQ-39): the open offer follows what comes in. All of the entry is settled.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: An edit that someone else's change holds back is only copied until the Conflict state exists, in the list of unsaved edits (E01-REQ-57) and in the offer of kept edits (E03-REQ-33). Both are to become conflicts. A kept edit has the version it was made on and the values not saved, not the values from before; if the comparison needs more, the kept form gets a new number, and what an earlier build kept is still read or its loss is told.
  owner: version 6 story 2.5.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken: edits on the page by story 2.5, stories 2 and 3 (E05-REQ-08 to 35), kept edits by its story 4 (E05-REQ-36 to 40). The kept form keeps its number: the names in `values` say what the person changed, and where what it was is not known, nothing is chosen beforehand. A kept edit of an item deleted since stays in the offer.
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): an edit on the page reads Conflict and its two sides are compared. Choosing is story 3's, kept edits story 4's.
  update (2027-01-01, story 2.5, story 4, built; SCRUM-450): done (SCRUM-450, E05-REQ-36 to 40): a kept edit whose item was changed since is put back as a conflict. The kept form keeps its number.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: Kept edits name floors. Once floors are loaded one at a time and can be deleted, the offer has to be worked out for a floor that is not loaded, and an edit on a deleted floor stays in it to be copied.
  owner: version 6 story 2.6.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): taken by story 2.6: a floor that is not loaded by its story 2 (E06-REQ-27), a deleted one by its story 5 (E06-REQ-66).
  update (2027-01-01, story 2.6, its second part, built): a floor that is not loaded is read before "Put back" judges its edits. A deleted one stays open.
  update (2027-01-02, story 2.6, its fifth part, built): done (E06-REQ-66): nothing of a kept edit on a deleted floor is put back or called saved; it stays in the offer with that reason (`deletedUnder` of `site-studio/src/account/putBack.js`). The kept form keeps its number.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: Each later reason why an edit is not saved (no active scope, scope closed, project archived, project was restored) has its line in the list and is "not retried". Copy, the leave-page warning and keeping for another account work for any reason; each story has to say whether "Save again" may ever send such an edit.
  owner: version 6 stories 5.25, 6.16 and 8.5.
  Status: open, deferred (2026-12-27; Claude, on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: Kept edits are readable in the browser's storage for up to 7 days by someone who opens its developer tools on a shared computer. Encrypting them with a key that the server gives only to their account was weighed and left out for the proof of concept.
  owner: none before the first release; to be weighed again then.
  Status: open, deferred (2026-12-27; Claude, on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md`
  summary: Safari on an iPhone or iPad shows no leave-page warning, so an unsaved edit can be lost there by closing the page. Whether real phones behave as the epic says has to be looked at.
  owner: version 6 story 10.6 for real devices.
  Status: open, deferred (2026-12-27; Claude, on the product owner's instruction).

## Deferred from: story 2.3, its first story (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-leaving-never-loses-an-edit-unasked.md`
  summary: A reviewer link opened by its hash in a project's tab relies on the browser's leave-page warning. Safari on an iPhone or iPad has none, so there the link replaces a page with unsaved edits without a question.
  owner: version 6 story 10.6, with the other check of the warning on real devices.
  Status: open, deferred (2026-12-27; Claude, on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-leaving-never-loses-an-edit-unasked.md`
  summary: A building's or floor's name whose save was refused as the person lost the right to edit is kept as a line of text in the list of floors. The header does not count it, so leaving or signing out does not ask about it.
  owner: version 6 story 2.3, its story 4 (an edit that lost its access).
  Status: done (2026-12-28): built by story 2.3, story 4. A name whose save was refused for access is counted, listed and copied, so leaving and signing out ask about it. "Save again" does not send it: once the person may edit again, choosing its row opens the form with the name typed in it, and the form saves it. A name typed into a form and not sent when the role goes is unfinished work and goes with the form, as before.
  update (2026-12-28, story 2.3, story 8): since names are items of the queue, "Save again" sends them as well as their form (SCRUM-440).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-leaving-never-loses-an-edit-unasked.md`
  summary: An error while the workspace draws itself (not a failed load, which the PDF window now keeps to itself) is caught by the page's boundary. It replaces the whole project page, and unsaved edits go without a question. No such error is known; the zone analysis in `App.jsx` alone is worked out without a `try`.
  owner: the whole-story review of version 6 story 2.3.
  Status: closed as a limit (2026-12-29).
  update (2026-12-28, story 2.3, story 5, built): not taken. Edits are written to the browser only as the page goes for another account (INV-4), so a page that fails while it draws itself still loses them (Claude, accepted on the product owner's instruction).
  update (2026-12-29, review of the whole story): still so; an accepted limit now (`accepted-limits.md`, story 2.3, row 30).

## Deferred from: story 2.3, its second story (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-the-page-says-when-it-is-not-connected-and-goes-on-at-once.md`
  summary: A reading of the session that the page makes again and that finds another account leaves a page with unsaved edits as it is (`SESSION_ANOTHER` in `main.jsx`), so that the new tries lose nothing. Once edits are kept first, such a reading replaces the page as any other does (E03-REQ-22, 24), and the branch goes.
  owner: version 6 story 2.3, its story 5.
  Status: done (2026-12-28): built by story 2.3, story 5 (SCRUM-437). The branch and `SESSION_ANOTHER` are gone.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-the-page-says-when-it-is-not-connected-and-goes-on-at-once.md`
  summary: For a person who may no longer edit, the project is read once for each edit without an answer. When that reading fails, neither the network's return nor showing the page makes it again, and no banner counts it: the edit keeps its "may have been saved" line.
  owner: version 6 story 2.3, its story 4, which reads the project again for marked edits (E03-REQ-39).
  Status: done (2026-12-28): built by story 2.3, story 4. Each reading of the person's role looks once more for what could not be looked for. No banner counts it, as the page does not repeat that look by itself.


## Deferred from: story 2.3, its third story (2026-12-27)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-every-unsaved-edit-can-be-copied.md`
  summary: A number field that holds something the browser gives no text for, kept without its field, is shown in the list of unsaved edits as "left empty". The copied text says "not a number". Story 3 was not to change what the list shows.
  owner: version 6 story 2.3, its story 4, which changes what the list shows of kept texts.
  Status: done (2026-12-28): built by story 2.3, story 4: the list says "not a number".

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-every-unsaved-edit-can-be-copied.md`
  summary: Copy was not tried on a real iPhone or iPad: that a tap on it leaves the focus and the keyboard in a field being typed in, that the clipboard takes the text, and that the field shown where copying is refused can be selected and copied by hand.
  owner: version 6 story 10.6, with the other checks on real devices.
  Status: open, deferred (2026-12-27; Claude, on the product owner's instruction).

## Deferred from: Epic 12 limits, round 6 (2026-12-28)

- source_spec: `_bmad-output/backlog/story-epic-12-limits-6-plan.md`
  summary: The PDF of the user manual is due. Chapters 4 and 5 now tell of an invitation that is ready after its panel was closed, of what the page says of a waiting reset link, and of a sign-in whose second step was not completed.
  evidence: `docs/user-manual/04-people.md` and `05-projects-settings-and-activity.md` are newer than `Site-Survey-Design-User-Manual.pdf`. The round was told not to rebuild it, because story 2.3 changes chapters 6, 7 and 9 at the same time.
  owner: version 6 story 2.3, or the next edition of the manual if that comes first.
  Status: done (2026-12-29): rebuilt with story 2.3, story 7 (SCRUM-439), edition of 2026-12-29.
- source_spec: `_bmad-output/backlog/story-epic-12-limits-6-plan.md`
  summary: Two checks of this round need a deployed installation: that HEAD on a GET route comes back through Cloudflare with the same status and headers and no body, and that the alarm records an expired second step there.
  evidence: Both are shown by server tests, and HEAD also by the self-hosted smoke test. No deployment was made in the round.
  owner: the next deployed acceptance run (version 6 Epic 9).
  Status: open, deferred (2026-12-28; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.3, its fourth story (2026-12-28)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-an-edit-that-lost-its-access-stays-and-is-never-sent-by-itse.md`
  summary: The user manual does not yet say that an edit refused for access waits for "Save again", that a deactivated person copies the edits in the session-ended dialog, or that the text shown without a clipboard is a picture of the moment Copy was pressed.
  owner: version 6 story 2.3, its story 7 (E03-REQ-38).
  Status: done (2026-12-29): chapter 7 says it (story 2.3, story 7, SCRUM-439); PDF rebuilt.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-an-edit-that-lost-its-access-stays-and-is-never-sent-by-itse.md`
  summary: Edits and names held for lost access, one of them refused by the store for another reason on "Save again" included, are unsaved edits of the page. Keeping them for another account (E03-REQ-22) has to take the marks along or treat each as not to be sent by itself. Names of buildings and floors are items of the queue since story 8 (SCRUM-440): "Save again" sends them, and a kept name is put back like any other edit (E03-REQ-31). A kept new building holds its first floor's identifier and name too.
  owner: version 6 story 2.3, its stories 5 to 7.
  Status: done (2026-12-29): built. Story 7 (SCRUM-439) puts back an edit kept for lost access as the person's press sends it; a deletion that was taken back is not sent, and the line that says so stays in the offer.

## Deferred from: story 2.3, its eighth story (2026-12-28)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit.md`
  summary: Other people's buildings, floors and names have to be taken in. A name item's object on the page must be the one `namesIn` of `itemKinds.js` answers, and one taken in goes through `withTakenIn`. A floor that another person added has no entry in the queue until then, so a page that shows one without telling the queue would send it as its own addition. A form that is open refuses once a name the page has shown only since it was opened.
  owner: version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 2 (E04-REQ-16). The rule of the open form stays as it is.
  update (2026-12-30, story 2.4, story 2, built): done (SCRUM-442, E04-REQ-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit.md`
  summary: A name can be a conflict. A rename that someone else's change holds back shows the person's name on their page and nothing more of it is sent until a reload, where until story 8 a new form could rename it.
  owner: version 6 story 2.5.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, stories 2 and 3 (E05-REQ-11, 24): Rename of a name in Conflict opens the comparison.
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): a name in Conflict has Compare in the list of floors, and Rename opens the comparison in place of the form. Until story 3 offers a side, only a reload ends it.
  update (2027-01-01, story 2.5, story 3, built; SCRUM-449): a side is chosen in the comparison, and the name is sent on the version shown (E05-REQ-24).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit.md`
  summary: Deletion of buildings and floors. The queue never sends one for a name (`isKept` of `itemKinds.js`), and only an item the store has nothing of goes from the page. A new building found without its first floor has that floor taken off the page and nothing sent for it. Deleting will need a rule for what the page holds on a floor that goes, and for an open form on one. `mayHold` still answers the values of an addition without an answer after the item was deleted: only the forms of names ask it, so it has to be settled with their deletion.
  owner: version 6 story 2.6.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): taken by story 2.6, story 3 (E06-REQ-40, 42 to 49). The queue goes on sending no deletion of a building or a floor: it is a request that the person waits for (story 4). `mayHold` answers nothing for one that is deleted.
  update (2027-01-01, story 2.6, its third part, built): done for what another deleted (E06-REQ-40, 42 to 49; `site-studio/src/deletedPlaces.js`, `learnGone` of `saveQueue.js`).
  update (2027-01-02, story 2.6, its fifth part, built): done. The person's own deletion was built by the fourth part, and the queue goes on sending none.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-an-edit-that-lost-its-access-stays-and-is-never-sent-by-itse.md`
  summary: With a reviewer link that does not exist, the review page shows "Review unavailable" with the text "[object Object]". Noticed in story 4; not looked into.
  owner: the whole-story review of version 6 story 2.3.
  Status: done (2026-12-29): the deployed Worker answers a refusal as an object with a message, which the page now shows (`reviewRequest` in `site-studio/src/reviewClient.js`); tested by `site-studio/tests/review-api.test.mjs` (SCRUM-439).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-names-of-buildings-and-floors-are-saved-like-every-other-edit.md`
  summary: The user manual does not yet say that a building's or a floor's form closes at Save, that a name not saved is listed with its reason and corrected from its row, that a new floor opens only once saved, or that a refused new one can be removed.
  owner: version 6 story 2.3, its story 7 (E03-REQ-38).
  Status: done (2026-12-29): chapter 7 says it (story 2.3, story 7, SCRUM-439); PDF rebuilt.

## Deferred from: story 2.3, its fifth story (2026-12-28)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits.md`
  summary: Edits are now kept in the browser and offered nowhere. The offer has to read them with `parseKept` of `account/keptEdits.js`, whose head says what each part means, and to show each reason from `why` (and `line` for a refused value) in its own words, as the list's line "Reload the page to see the latest" is not true there. A route's and a note's devices are identifiers in `values`: their labels come from the project, where it can be read. Story 5 is not merged without it.
  owner: version 6 story 2.3, its story 6.
  Status: done (2026-12-29): built by story 2.3, story 6 (SCRUM-438). The offer is on the project's page, the projects list and "Project not found", with its own words for each reason.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits.md`
  summary: Putting kept edits back has to go by what an entry says (`account/keptEdits.js`). `version` is the one the edit was made on, and `sent` holds the values of each sending that had no answer, so that `whatBecame` of `sync/arrived.js` can tell what became of it. An edit with `why` 'access' is never sent by itself; with `deletionNotSaved` and `action` 'delete' it is not put back; `typed` is only copied; `floor` is a new building's first floor, to be added under that identifier. The queue has no way yet to take in an edit made on an earlier version.
  owner: version 6 story 2.3, its story 7.
  Status: done (2026-12-29): built as story 7 (SCRUM-439): `account/putBack.js` decides each edit by the table at its head, and `queue.enter` of `sync/saveQueue.js` takes its sendings without an answer.
  update (2026-12-28, story 5's separate review): an entry also holds `base`, the item's values at `version`, wherever a sending with values has no answer, so that story 7 can judge by the whole item.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits.md`
  summary: The queue keeps what may still arrive of an item in four places: `sentBefore`, `openAdditions`, `isDeletionOpen` and `lost` (`site-studio/src/sync/saveQueue.js`). One list of unanswered sendings, each with its action, its values and the version it was made on, takes the place of the four as the first step of story 7, which puts kept edits back by exactly this (ruled 2026-12-28). One fault is left to it: the person's own change that was made is missing from `sent` when a deletion is what is looked for, and the list says that someone else changed the item (`decide`, `unansweredOf`). It must meet these cases as tests: a deletion that can no longer arrive is not kept, found so by a reading and by a refusal; every earlier addition that may have been saved is kept; an own deletion that arrived late stays kept once the item is found gone; a made-up request's values are not kept; and the fault left. Its proof: the requests, rows and entries as before on the same seeds, but for that fault.
  evidence: The separate review of story 5, findings 4 and 5, and the separate check of its fixes, L1, L4 and L5: one cause. The first four cases are in `site-studio/server-tests/project-save-kept.test.ts`.
  owner: version 6 story 2.3, its story 7, as its first step.
  Status: done (2026-12-29): built as story 7's first step (SCRUM-439): one list, `unanswered`, with the fault fixed and two more of its kind found by the comparison (the story's result file).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-another-account-neither-sees-nor-sends-my-unsaved-edits.md`
  summary: The user manual does not yet say that another account's sign-in keeps the unsaved edits in the browser for their account for 7 days, that the page is covered when they cannot be kept, or that signing out removes them.
  owner: version 6 story 2.3, its story 7 (E03-REQ-38).
  Status: done (2026-12-29): chapters 6 and 9 say it (story 2.3, story 7, SCRUM-439); PDF rebuilt.

## Deferred from: Epic 12 limits, round 7 (2026-12-28)

- source_spec: `_bmad-output/backlog/story-epic-12-limits-7-plan.md`
  summary: The user manual does not tell of the two-step offer's new line ("The set-up could not be loaded…") and its **Try again**. They belong in chapters 6 and 9. Its PDF, already due from round 6, also lacks what chapters 4 and 5 now say of losing the administrator role.
  evidence: `site-studio/src/account/TwoStepOffer.jsx`. The round was told to leave chapters 6, 7 and 9 and the PDF alone, because story 2.3 changes them at the same time.
  owner: version 6 story 2.3, or the next edition of the manual if that comes first.
  Status: done (2026-12-29): chapters 6 and 9 tell of it and the PDF is rebuilt (story 2.3, story 7, SCRUM-439).
- source_spec: `_bmad-output/backlog/story-epic-12-limits-7-plan.md`
  summary: The comment above `continueFromOffer` in `site-studio/src/main.jsx` says that a failed load of the set-up's code ends the offer. It no longer does.
  evidence: `TwoStepOffer.jsx` stays on the offer since SCRUM-294. `main.jsx` belongs to story 2.3 while it is built.
  owner: version 6 story 2.3.
  Status: done (2026-12-28): the comment says which failed load ends the offer (SCRUM-437).
- source_spec: `_bmad-output/backlog/story-epic-12-limits-7-plan.md`
  summary: Administration holds its Create project form from outside while the administrator role is lost: `HeldCreateForm` and `typedIn` in `site-studio/src/admin/ProjectsAdmin.jsx` set the fields read-only in the page and find them by their order. The form should take the held state as props.
  evidence: `site-studio/src/projects/CreateProjectForm.jsx` was not to be touched in the round, because story 2.3 changes that folder.
  owner: version 6 story 2.3, or the next change to that form.
  Status: done (2026-12-28): the form takes the held state and says whether anything is typed, by its props, and the handling from outside is gone (SCRUM-437). The two files' tests are unchanged and pass.
- source_spec: `_bmad-output/backlog/story-epic-12-limits-7-plan.md`
  summary: `browser-tests/signin.spec.mjs` is a serial file that stops at its first failure, and two fixed addresses and the marker test's email make it unsafe under `--repeat-each`.
  evidence: Story 1.3 row 24 and story 1.5 row 48 in `accepted-limits.md`. The file was not to be touched in the round.
  owner: the next change to that file after version 6 story 2.3.
  Status: open, deferred (2026-12-28; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.3, its sixth story (2026-12-29)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-my-kept-edits-are-offered-to-me-again.md`
  summary: "Put back" goes into `site-studio/src/account/KeptPanel.jsx`, beside "Discard". One edit of an entry is taken out by `takeKept` of `account/keptEdits.js`, named by its entry's key, its kind of item and its identifier; a row of a notice holds those three. What is put back is taken out this way, and what stays in the offer keeps its entry's key and time. The offer's reasons are `keptReasons` of `account/keptText.js`; a row that cannot be put back needs its line there. A project's edits come from more than one entry, the oldest first (`groupKept` of `account/keptOffer.js`), which says which of two edits of one item is the later. A lock for tabs is not there yet, and `takeKept` reads an entry and writes it in two steps.
  owner: version 6 story 2.3, its story 7.
  Status: done (2026-12-29): built as story 7 (SCRUM-439), under the browser's lock for tabs where there is one.
  update (2026-12-29, the separate review of story 6): "Put back" asks `run` of `account/sessionFor.js` before it acts, and puts back only the rows that `takeKept` answers that it took out. The ticket's Notes say this, and where "‹name› was saved after all." stands.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-my-kept-edits-are-offered-to-me-again.md`
  summary: The user manual does not yet say that edits kept for an account are offered to it on the project's page and the projects list, that they can be copied or discarded there, or that they are offered for a project it can no longer open.
  owner: version 6 story 2.3, its story 7 (E03-REQ-38).
  Status: done (2026-12-29): chapters 6 and 9 say it (story 2.3, story 7, SCRUM-439); PDF rebuilt.

## Deferred from: story 2.3, its seventh story, first step (2026-12-29)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: The queue writes a kept edit that `parseKept` refuses, so the whole entry is not written, and a page that another account takes over stays covered with its edits not kept. It is a deletion with no version and no sending: settings that someone else added first, found by a reading while this page's own addition had not been sent, and then removed from the page (`keptOf` in `site-studio/src/sync/saveQueue.js`; `hasItsVersion` in `account/keptEdits.js`). Older than the step: the queue at `aff5d89` writes the same.
  evidence: The step's comparison, which checks every kept edit against the form, met it in both queues, the same number of times on the same orders. Reproduced on both: a wall's change on its way, analysis settings typed, someone else's found by the reading for the wall, then the settings removed from the page.
  owner: version 6 story 2.3, its story 7.
  Status: done (2026-12-29): fixed with story 7 (SCRUM-439): a deletion of an item that the page never had in the store, with nothing that may have been saved, goes with it.

## Deferred from: story 2.3, its seventh story, second step (2026-12-29)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: The user manual does not yet tell of "Put back": what it sends and on which version, which edits stay in the offer and why, "‹name› was saved after all.", and that a tab whose offer another tab took says that nothing is left.
  owner: version 6 story 2.3, its story 7, in its last step (E03-REQ-38).
  Status: done (2026-12-29): chapter 6 tells of it (story 2.3, story 7, SCRUM-439); PDF rebuilt.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: "Put back" judges by what the page knows of the store: its opening and its own saves. Story 2.4 brings others' changes to an open page; from then on `known` of the queue has to answer what was taken in, or "Put back" will call an item changed or unchanged by an old view. The store's check of the version holds either way.
  owner: version 6 story 2.4.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken: what the queue knows by story 2.4, story 2 (E04-REQ-19 to 25); "Put back" by its story 4 (E04-REQ-38).
  update (2026-12-30, story 2.4, story 2, built): `known` of the queue answers what a check brought, also what is kept for later or beside an edit (SCRUM-442). "Put back" itself stays with story 4.
  update (2026-12-31, story 2.4, story 4, built): done (SCRUM-444, E04-REQ-38): "Put back" judges by `known`, waiting news included, and puts nothing on a version that the page does not show yet.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: The ticket asks for the whole of the epic's "Done when" to be walked through by hand with two accounts at 1280 and 375 wide and written into the result file. It was not done with the second step.
  owner: version 6 story 2.3, its story 7, in its last step or the review of the whole story.
  Status: done (2026-12-29): walked through by the orchestrator, with two people at 1280 and 375 wide, and written into the story's result file (SCRUM-439).

## Deferred from: story 2.3, the review of the whole story (2026-12-29)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: The workspace resumes the save queue at every new reading of the project (`App.jsx`). A check made regularly would restart a stopped queue and send refused requests again: "read again" and "go on" have to be told apart first.
  owner: version 6 story 2.4.
  Status: done (2026-12-29; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 1 (E04-REQ-13): one signal says that the person is back, and a reading is none.
  update (2026-12-30, story 2.4, story 1, built): done (SCRUM-441). The workspace resumes the queue as the person is back after a dialog, and at no reading or check.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: The queue takes in a reading only for items with an open request, or ones it had nothing of; `known`, `saved` and `mayHold` rest on that. It needs one way in for others' changes.
  owner: version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 2 (E04-REQ-15 to 25): one intake, with its table in the ticket.
  update (2026-12-30, story 2.4, story 2, built): done (SCRUM-442): `takeNews` of the queue and `src/sync/intake.js`.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: `putBack.js` judges by `openedAt`. Once others' changes arrive, that has to be the time of the last intake, or "this page is older than this edit" becomes untrue, and the reasons in an open panel have to be worked out again.
  owner: version 6 story 2.4.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 4 (E04-REQ-38, 39).
  update (2026-12-31, story 2.4, story 4, built): done (SCRUM-444, E04-REQ-38, 39): the page is as new as the last check that it took in whole, and an open offer's reasons are worked out again as news is taken in.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: `readProjectFor` reads the session after every reading of the project, past `sessionFor`, so a check costs two requests. The project's reply should name its account, which also settles row 1 of story 2.3 in `accepted-limits.md`.
  owner: version 6 story 2.4.
  Status: done (2026-12-29; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 1 (E04-REQ-08). The reply alone does not settle row 1: a deactivated account is answered with a refusal, which is to name the account too.
  update (2026-12-30, story 2.4, story 1, built): done (SCRUM-441). The reading and a deactivation's refusal name their account; a reading is one request.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: In `ProjectPage.read` a newer reading retires an older one, so that a frequent check can starve `readRole`, which the dialog of a deactivated person waits for. The readings should share one.
  owner: version 6 story 2.4.
  Status: done (2026-12-29; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 1 (E04-REQ-03).
  update (2026-12-30, story 2.4, story 1, built): done (SCRUM-441). One reading is out at a time, and a later one waits for it or joins it.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: A page that is covered for another account must not check for changes.
  owner: version 6 story 2.4.
  Status: done (2026-12-29; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): taken by story 2.4, story 1 (E04-REQ-05).
  update (2026-12-30, story 2.4, story 1, built): done (SCRUM-441): no check while hidden, under a dialog, covered, or with a sign-out on its way.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: A kept edit has `base` only beside a sending without an answer. Comparing two values needs it always.
  owner: version 6 story 2.5.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): settled by ruling (the epic's Notes, "Slicing"), and taken by story 2.5, story 4 (E05-REQ-37, 38): the comparison does without `base`, and values that belong together are kept whole.
  update (2027-01-01, story 2.5, story 4, built; SCRUM-450): done (SCRUM-450, E05-REQ-37): where a value that the person changed is not known, nothing is chosen beforehand; every other value counts as made from the saved one.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: A kept entry has version 1 of its format, and what cannot be parsed is purged, also by an older tab still open. Decide this before changing the format.
  owner: version 6 story 2.5.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): settled by ruling: the form is not changed, so that a tab of an earlier build removes nothing. Shown by story 2.5, story 4 (E05-REQ-39).
  update (2027-01-01, story 2.5, story 4, built; SCRUM-450): done (SCRUM-450, E05-REQ-39): the form is unchanged. A test reads what this build writes with the check of the build before.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: Reasons are recognised by comparing sentences (`whyKept`), and `keptText.js` filters them with an expression over English. Use codes.
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, story 1: codes in the queue. The filter over sentences stays, as it reads what earlier builds kept and what the server said; story 2 has a test over every reason.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): the queue keeps why a deletion was taken back as a code, with the line only where the server's refusal gave one, and compares no sentence. The filter over sentences in `keptText.js` stays, as ruled; the test over every reason is story 2's.
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): the test over every reason is `site-studio/tests/conflict.test.mjs`; the two sentences that asked for a reload are gone.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: An item held as `stuck: 'changed'` keeps the version that the edit was made on, and not the other person's present value.
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-29, story 2.4 refined): from story 2.4, story 2 on the queue keeps the other person's present values beside such an item, with their version, who made them and when (E04-REQ-21). Showing them stays here.
  update (2026-12-31, story 2.5 refined): taken by story 2.5: story 1 (E05-REQ-01, 02) also where a reading found the change, story 2 (E05-REQ-12) shows it.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): the saved version is kept beside the edit also where a reading found the change (`theirs`). Showing it is story 2's (E05-REQ-12).
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): shown, beside the person's own.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/tickets/story-kept-edits-are-put-back-and-saved.md`
  summary: A name has a rule of its own in the form for a change made since it was opened. Bring it under the same choice.
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): closed by ruling (the epic's Notes, "Each kind of conflict"): the form keeps its rule. It shows the saved name, and only a second Save replaces it, which is the same choice. A name already in Conflict is settled in the comparison (E05-REQ-11).

## Deferred from: story 2.4, its refinement (2026-12-29)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: An edit whose item someone else changed or deleted is listed with that person's name, and the news stands beside it in the queue (E04-REQ-21, 34). It becomes a conflict. So does an edit finished on an item whose news waited (E04-REQ-25), which until then can only be copied or given up by a reload. A kept entry says "someone else" and holds no name.
  owner: version 6 story 2.5.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, stories 2 and 3 (E05-REQ-08, 13, 21 to 34). A kept entry still holds no name: put back, it says "changed since your edit".
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): such an edit reads Conflict and can be compared. Choosing is story 3's.
  update (2027-01-01, story 2.5, story 3, built; SCRUM-449): ended by the person's choice (E05-REQ-21 to 34). Kept edits are story 4's, under their own entries.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: Nobody can delete a building or a floor yet, so the intake has the row and no case. Deleting needs a rule for the floor that is shown, has a form open, or holds unsaved edits when its deletion arrives. Once floors are loaded one at a time, a check still answers the changes of every floor: news for one that is not loaded must not be lost, nor be taken for all of what it holds.
  owner: version 6 story 2.6.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2026-12-30, story 2.4, story 2, the fixes of its separate reviews): the queue sends no deletion for anything that went from the page with its floor (`saveQueue.js`, `take`). What the person has not saved on a floor that another deletes, an addition not yet sent among it, is still dropped from the page and is for this story to rule.
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): taken by story 2.6: news for a floor that is not loaded by its story 2 (E06-REQ-19 to 23), a deletion that meets a floor in use or with unsaved work by its story 3 (E06-REQ-42 to 48). Nothing is dropped.
  update (2027-01-01, story 2.6, its second part, built): news for a floor that is not loaded is done. The deletion stays with story 3.
  update (2027-01-01, story 2.6, its third part, built): done.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: Nobody can delete a saved device yet. When its deletion arrives, a route or a note on the other page that names it, an unsaved one included, needs a rule. Notes: the same with story 2.16.
  owner: version 6 story 2.10.
  Status: open, deferred (2026-12-29; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: An undone deletion brings an item back under its identifier. The intake ignores news of a version it has gone past, so the item has to come back at a higher version than it ever had. Undo is refused where someone else changed the item since: the page knows that from the news.
  owner: version 6 story 2.18.
  Status: open, deferred (2026-12-29; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: A revision restore must go through the one writer of the change log and add an entry with the values before and after; nothing may remove one (E04-REQ-40). A restore of a whole project is one operation of thousands of items: the answer to a check sends it alone, whatever its size, and its row must stay under the platform's limit for a row.
  owner: version 6 story 4.2.
  Status: open, deferred (2026-12-29; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: A restored project may have a lower number in its change log than an open page asks from, or the same number for other content. A check then answers nothing new, and the page stays as it was. The restore has to be told apart, and the page has to load the project again.
  owner: version 6 story 8.5.
  Status: open, deferred (2026-12-29; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.4, story 1, built (2026-12-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-the-page-hears-of-a-changed-access-or-session-within-seconds-result.md`
  summary: The check moves its number on to what each answer reached, and the page passes over the operations. The intake has to take them in `take` of the checks (`ProjectPage.jsx`), in the same step, or they are never asked for again; a check that is abandoned or answered for another account does not move the number.
  owner: version 6 story 2.4, its story 2.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-30, story 2.4, story 2, built): done (SCRUM-442). The number moves only once the workspace has taken the answer in; one it cannot take, or that throws, is asked for again.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-the-page-hears-of-a-changed-access-or-session-within-seconds-result.md`
  summary: Two browser tests fail in Chromium in a cloud session, also on the code before this story (c2111cc): `pending-input.spec.mjs` "Criterion 14, another tab signed in as another account" reads a reply's body after the page has gone, and `two-step-required.spec.mjs` "Dialogs not loaded (D-6)" counts 4 loads of the dialogs' chunk where it expects 2. CI's verdict on them is not known.
  owner: the orchestrator of version 6 story 2.4.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-30, the separate review's fixes): `pending-input` "Criterion 14" is fixed (the test's). "Dialogs not loaded (D-6)" passes with the image's unmodified headless shell and fails with its modified one: the cloud image's, not ours. Nothing to do while CI passes it.

## Deferred from: story 2.4, story 2, built (2026-12-30)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit-result.md`
  summary: News of an item in use is kept, and nothing on the page says so yet; a selected item that a colleague deletes goes, and its properties close without a word (E04-REQ-30 to 32). The queue has who and when beside what it keeps (`theirs`), and the person's name of a kept item is not yet asked for.
  owner: version 6 story 2.4, its story 3.
  Status: done (2026-12-30; Claude, accepted on the product owner's instruction).
  update (2026-12-30, story 2.4, story 3, built): done (SCRUM-443, E04-REQ-30 to 34).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit-result.md`
  summary: What the save queue knows of the store's side of an item is in four places (`held`, `theirs`, `madeOn` and the news that waits), written by three ways in (a reply, a reading, a check), and faults have come from one being left behind (F5, M1). One record for each item, the newest known of the store, written by one function that ignores what is not newer, with the version the page's value was made on beside it, would take their place (`saveQueue.js`). The two that covered the time before drawing are gone, so this is less pressing than the review of 2026-12-30 found it; story 2.5 builds on `theirs` and its refinement should weigh it first. It needs its own part and review.
  owner: version 6 story 2.5 (its refinement).
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): weighed and taken by story 2.5, story 1, a part of its own with its own review (E05-REQ-01, 02): two records, what the edit was made on and the newest saved, each with one writer; the waiting news stays apart.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): two records, `held` (what the page's value was made on, the only version sent) and `theirs` (the newest saved one, written by `heard` alone); `madeOn` is gone (E05-REQ-01, 02).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit-result.md`
  summary: A kind with one item on a floor or in the project, added by two people: another's that is later changed to the values of the person's own addition reads as that addition, as the store says nothing that tells them apart but the version, which a reading of an addition without an answer does not weigh. A later edit can then be kept over a version the person did not see (accepted limits, story 2.4, row 5; E04-REQ-20).
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, story 1 (E05-REQ-04).
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): one found at a later version than 1 is someone else's (E05-REQ-04); the exemption in `server-tests/news-runs.ts` is gone.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit-result.md`
  summary: A reading of the project can list an edit as changed though the store has just what the page has: an addition without an answer, edited since, that the reading finds changed to the values of the later edit (accepted limits, story 2.4, row 7; E04-REQ-22).
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, story 1 (E05-REQ-03).
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): the edit counts as saved (E05-REQ-03).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit-result.md`
  summary: An addition refused because its floor is full is sent again when a check, or a refused change of the page's own, tells of a deletion, but not in two rare cases, each of which leaves it listed with that reason until the person changes it or reloads: the check tells of the deletion before the refusal has come; or the item was added and deleted again before the page heard of it. (A third, that only a reading of the project finds it, was closed on 2026-12-31 by story 2.4, story 3.) News of a deletion that waits for an item in use makes room on the page only when it is taken in.
  owner: version 6 story 2.5 (its refinement).
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): the item added and deleted before the page heard of it: taken by story 2.5, story 1 (E05-REQ-05). The deletion told of before the refusal has come, and one that waits for an item in use: accepted limit 2 of story 2.5, as nothing is lost.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): the item added and deleted before the page heard of it is done (E05-REQ-05). What is left is limit 2 of story 2.5 in `accepted-limits.md`.

## Deferred from: story 2.4, the review of the whole story (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: Deleting a device does not remove it from the change log: every member, Viewers and read-only tokens included, can still ask the check's route (`since=0`) for its earlier values and who made them (the epic's Notes, the ruling on the history). The story's wording of a deletion must not promise more, and whoever needs values gone for good needs a rule of its own.
  owner: version 6 story 2.10.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, the product owner's decision, story 2.27): no longer as written. Story 2.27 is built: the check's route sends no value of a deleted item and no earlier value, to anybody. Of a device that was deleted it gives the kind, the identifier, the deleted version and the time, and to Editors who deleted it. The values stay in the stored change log, which no route reads out; the wording of a deletion must still not promise that they are gone, and a later history screen may show them.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md`
  summary: Deleting a survey note does not remove its text from the change log: every member, Viewers and read-only tokens included, can still ask the check's route (`since=0`) for it (the epic's Notes, the ruling on the history). The story's wording of a deletion must not promise more, and a note may hold what someone later wants gone, so its refinement should weigh that.
  owner: version 6 story 2.16.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, the product owner's decision, story 2.27): no longer as written. Story 2.27 is built: the check's route sends no value of a deleted item and no earlier value, to anybody. Of a note that was deleted it gives the kind, the identifier, the deleted version and the time, and to Editors who deleted it. The values stay in the stored change log, which no route reads out; the wording of a deletion must still not promise that they are gone, and a later history screen may show them.

## Deferred from: story 2.4, its closing (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-kept-edits-and-the-change-log-agree-with-what-the-page-shows-result.md`
  summary: The browser test "The session ends under the set-up dialog, and the reading of it fails ..." (`site-studio/browser-tests/connection.spec.mjs`, line 328) would fail on a machine that takes more than about 1.1 s to reach the dialog's fields after the cookies are cleared: the page then reads the session and the project by itself and shows the session-ended dialog in place of the set-up dialog. No check for others' changes is sent then. What starts that reading is not known; find that first, as it may be the page's and not the test's.
  owner: version 6 story 2.5 (its orchestrator).
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5, its orchestrator): done. The page is right: after a refusal for two-step set-up the save queue reads the session itself 2 seconds later (`waitForSession` in `projectChanges.js`; story 2.2, E01-REQ-30), here 1.7 s after the cookies were cleared. The test holds that one wait until the form is sent. With 4 seconds put in before the form, it failed as it was and passes now.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/tickets/story-a-colleague-s-changes-appear-and-never-replace-an-edit.md`
  summary: The ticket's extra check for a high-risk story has no record of having been made: two people at one floor for ten minutes with the running app, one at 375 wide, the network of one cut now and then, and afterwards both pages, a new opening and the change log compared. The random runs (without a browser) and the walkthrough of 2026-12-31 (single steps) cover its parts, not the whole.
  owner: version 6 story 2.5 (its walkthrough).
  Status: done (2026-12-31): made before the merge, no fault found; recorded in the result file of story 2.4's second ticket.

## Deferred from: story 2.27, its refinement (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/epic-who-made-a-change-and-what-it-was-before.md`
  summary: The History tab of a device lists its changes with the actor and the values before and after from the change log. The product owner has decided that only Editors are told who changed something and that nobody gets the whole history through the check's route; the log stays stored for a screen with a rule of its own (2026-12-31). The story has to settle, with the product owner, whether a Viewer sees the history, and whether with names. The same question comes with every later record that shows an actor to a Viewer or an agent, such as reviews, field records and packages.
  owner: version 6 story 3.7.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/epic-who-made-a-change-and-what-it-was-before.md`
  summary: A check sends an entry of the change log only where the store holds the item in just the version that the entry made (E27-REQ-12). A restore of a revision has to raise the version of each item it changes and log it so; one that writes items without that is never told to an open page. Restoring a project from a backup (story 8.5) has to bring log and items back in step.
  owner: version 6 story 4.2; story 8.5 for the backup.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.27, its review (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/tickets/story-only-editors-are-told-who-made-a-change-and-a-check-tells-only-the-present-result.md`
  summary: If the page fails while it draws what a check brought, the item is missing until a reload, and nothing says so. `takeNews` (`site-studio/src/sync/saveQueue.js`) answers that the news was taken once it is queued, and the page takes it in afterwards; a throw of `onTakeIn` there comes after the number has moved. It was so before story 2.27. No valid data is known that makes it throw. Story 2.5 goes on from this code.
  evidence: The review made `onTakeIn` throw once: the page had no wall, the queue held it as known, and the same news sent again was ignored. To weigh: clear what was taken in only after `onTakeIn` returned; that changes how the page keeps data, so it is reviewed again.
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, story 1 (E05-REQ-06): nothing more is sent, and the page says that it must be reloaded. By reading, the fault is worse than told here: the page's old value would be taken for the person's edit and sent on the colleague's version. Clearing only after `onTakeIn` returned was weighed: it would try the same thing again without end.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): a failure as the page is given what to show stops the queue for good, the edits stay listed and the page says to reload (E05-REQ-06). A component that fails while it draws is limit 7 of story 2.5 in `accepted-limits.md`.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/tickets/story-only-editors-are-told-who-made-a-change-and-a-check-tells-only-the-present-result.md`
  summary: An edit refused because the floor is full does not always go by itself once room is made. Where a colleague's item was added and deleted again before the page heard of it, the page is told only of the deletion of an item it does not know, and `judge` (`site-studio/src/sync/intake.js`) ignores it. The edit stays listed as not saved, and changing it sends it again; nothing is lost. Before story 2.27 this happened within one answer only.
  evidence: The review ran both: told of the addition and then the deletion, the wall was sent twice; told of the deletion alone, once. The deletion does not carry its floor, so the repair is more than a line.
  owner: version 6 story 2.5.
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5 refined): taken by story 2.5, story 1 (E05-REQ-05): additions of that kind are sent again on every floor, as the deletion does not say its floor.
  update (2026-12-31, story 2.5, story 1, built; SCRUM-447): sent again on every floor (E05-REQ-05).

## Deferred from: story 2.5, its refinement (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md`
  summary: An item that someone else deleted while the person edited it can be let go or added again as a new item (E05-REQ-30), for the kinds that can be deleted today: walls, obstructions, cable routes and security zones. Each story that makes another kind deletable settles what an edit of a deleted one offers: a building or a floor with what stands on it, a device with its label and the routes and notes that name it, a survey note. Until then the comparison of such an item would offer only to let it go.
  owner: version 6 story 2.10 for devices; story 2.16 for survey notes.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): for buildings and floors taken by story 2.6: letting go by its story 3 (E06-REQ-46), adding again as a new floor with all that the page has on it by its story 5 (E06-REQ-61 to 65). Devices and survey notes stay with 2.10 and 2.16.
  update (2027-01-01, story 2.6, its third part, built): letting go is done for a deleted floor or building. Adding again stays with story 5.
  update (2027-01-02, story 2.6, its fifth part, built): done for buildings and floors: a deleted floor with unsaved work is added again as a new one (E06-REQ-61 to 65; `site-studio/src/floorAgain.js`, `addAgain` of `saveQueue.js`). A deleted building has nothing to add again but its name. Devices and survey notes stay with 2.10 and 2.16.

## Deferred from: story 2.5, story 1 (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/tickets/story-what-the-page-knows-of-the-saved-version-has-one-place-result.md`
  summary: What the comparison reads of the saved version has three shapes besides the full one. `theirs` of a check has `version`, `values`, `by`, `at`; of a reading `version` and `values` alone, and of an item that the reading found gone `values: null` alone; a reply that did not find the item gives `values: null` too. After a refusal as changed there is none until the next check (E05-REQ-17). A check that is older than what a reading found adds no name, so a row can say "someone else" where it named the colleague of an earlier version.
  owner: version 6 story 2.5 (story 3).
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2026-12-31, story 2.5, story 2, built; SCRUM-448): the comparison reads all three: with no `theirs` it says that the saved version is being loaded, without `by` that the item was changed or deleted since, and of a deletion it uses no version. What is left is story 3's: what it applies names a version, which a deletion may not have; and a choice can be offered on a reading's values, which name nobody.
  update (2027-01-01, story 2.5, story 3, built; SCRUM-449): a press names the version and values shown; a deletion is shown once and there is one, as an identifier is never used again, so it is named by being a deletion; a choice is offered on a reading's values too, and says nobody.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/tickets/story-what-the-page-knows-of-the-saved-version-has-one-place-result.md`
  summary: Five seeds of the queue's random runs failed when run with ten times the seeds, in the same words with the queue before story 2.5 and after it. All five were faults of the runs, none of the queue. `project-save-settles` seeds 339 and 1318: the run did not count the person's own later edit of a held wall as leave to send it (nothing was against E03-REQ-12). Seed 2628 of the same file: a refusal by design, in runs where most replies cannot be read. `news-runs` seeds 2910 and 8440: the run did not call `judgeNews` as a use ended with the role, which `App.jsx` does.
  owner: version 6 story 2.5 (its orchestrator).
  Status: done (2026-12-31; Claude, accepted on the product owner's instruction): the runs are corrected, each of the five seeds runs every time, and each cause has a fixed test.

## Deferred from: story 2.5, story 2 (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/tickets/story-a-clash-is-shown-side-by-side-result.md`
  summary: A text typed and kept since the right to edit was lost is no value of the page's, so the comparison of an item in Conflict does not show it under "Yours"; the list and Copy have it. Story 3 settles what choosing means for such an item: "Save again" or a new value takes the text up.
  owner: version 6 story 2.5 (story 3).
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.5, story 3, built; SCRUM-449): such an item is in use (E05-REQ-32): no press does anything, and the panel says to choose "Save again" or type the value again, which makes it the person's value.

## Deferred from: story 2.5, story 3 (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/tickets/story-i-choose-what-to-keep-and-nothing-is-written-over-unseen-result.md`
  summary: A switch's copper ports and PoE ports are now one value of `together` (`itemKinds.js`), as the page cannot read a switch with more PoE ports than copper ports. E05-REQ-38 keeps all of such a value where a part of it was changed: a kept edit of one port count holds the other too, and putting it back must not make such a switch either. The epic's list under E05-REQ-15 does not name the ports.
  owner: version 6 story 2.5 (story 4).
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.5, story 4, built; SCRUM-450): done (SCRUM-450, E05-REQ-38): both ports are kept where one was changed. Of an earlier entry with one of them, the other is the saved one; where the two do not fit, the edit stays in the offer ("its values do not fit what is saved now").

## Deferred from: story 2.5, the review of the whole story (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md`
  summary: `site-studio/src/sync/saveQueue.js` is about 1650 lines. To weigh: `theirs()` is called by tests alone; `entry.told`, and perhaps the whole rollback of a failed page (`unshow`, `unshown`, `isListed`), against a failed page that simply lists what it had (a rollback that is kept has to bring `kept` back too: on a page that fails as it shows "Delete it", `unshow` does not, so that the entry written for another account no longer says that it was a deletion; the item stays listed and nothing is sent); and one table in place of the eight ways in which "what is saved" is asked of the queue. With it: the random runs (`server-tests/news-runs.ts`) could judge each accepted write value by value, as the reviewers' own probes did: a saved value that it replaces was shown to that person, or was their own.
  owner: the next story that changes how `saveQueue.js` keeps data.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): the random runs judge value by value from story 2.6, story 2. The rest was weighed and stays: story 2.6 adds a way in and changes neither `decide` nor the rollback.
  update (2027-01-01, story 2.6, its second part, built): the floor runs (`server-tests/project-floors-random.test.ts`) judge each accepted change value by value.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md`
  summary: Older than story 2.5: a deletion that is taken back can give the item as it was before the person's own earlier change. A height of 3 is changed to 4, with no answer; the wall is deleted; the first change arrives late, and a reading finds it while the deletion waits; the role goes and the deletion is taken back. The page shows 3 over a saved 4, and "Save again" sends 3. Only the person's own saved value is concerned, never a colleague's. A first fix in `decide` of `saveQueue.js` (d398dd1: `last` set to what was found) was taken out: it threw where `held` is null (an addition that arrived late), and the queue then sent nothing more; it lost a value that the person had set back before deleting; and it could mix a group of values that belong together into one that cannot be read. A right one has to get all three right.
  owner: version 6 story 2.10 (the next that changes how a deletion goes through the queue).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6 refined; Claude, accepted on the product owner's instruction): weighed by story 2.6 and not taken. Its deletions do not go through the queue, and a first repair failed in three ways. Owner before: the next story that changes how `saveQueue.js` keeps data.

## Deferred from: story 2.21, part 1 (2026-12-31)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: Self-hosted, a start without a deployment key, or with another than the records', says so in one line and goes on; 2.23 decides about refusing. The words about the deployment key that say "deploy it again" (`shared/refusal.ts`, `deployment_key_mismatch`) are right on Cloudflare only.
  owner: story 2.23.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: The records volume holds `installation.json`, `lock` and the folder `do/`. A volume with less than 1 MiB free refuses a start. Folders added beside `do/` must be among the names the start knows as its own (`deploy/selfhost/start/records.mjs`), or a volume without `installation.json` counts as holding records. Not shown: a disk that fills while the server runs, and the lock on a network disk (NFS), where `flock` may not hold between machines. The start also locks the folder `do/` itself; an NFS client may refuse an exclusive lock on a folder, which cannot be opened for writing, and the start would then refuse that disk (not tried).
  owner: stories 2.25 and 2.26.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: The release packs the bundle it tested by `--build-context bundle=<folder>` (`bin/workerd`, `dist/client`, `dist/worker/index.js`; the start does not check that `workerd` is of the lock file's version, the image check does). The images do not yet hold the licence texts (story 2.21 part 4), and the pinned base images need newer digests over time.
  update (2027-01-01, story 2.21 part 4; Claude, accepted on the product owner's instruction): the images hold them now, from `deploy/selfhost/licenses/`, made by `scripts/make-image-licenses.mjs`. Remains for 9.2: the licences of the code compiled into `workerd` (V8 and others), which its package does not carry; whether Debian's GPL and LGPL packages need their source offered by whoever publishes an image; and running the script again with each new version.
  owner: story 9.2.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: The start takes only `open` or `closed` from the set-up state route, so an installation whose update is recorded (answering `updating`) would not start; the start has to tell that from a failure. The restart policy of story 2.21 (D-7) has to go when the updater takes over, and the updater needs its own way to an application with no network port.
  owner: stories 9.3 and 9.7.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: Chapter 3 of the manual (`docs/user-manual/03-first-set-up.md`) quotes the set-up page's words from before story 2.21 part 1.
  owner: story 2.21 part 4 (E21-REQ-56).
  Status: closed, done 2027-01-01; deferred 2026-12-31 (Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: An operator's own proxy needs a listener on a network, its address beside `unix` in `TRUSTED_PROXIES`, `X-Forwarded-Proto` checked in the server (the runtime believes it on whatever socket has the option, so it cannot be turned on for a network socket), and a Compose file without `web`.
  owner: story 2.22.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: The bundled web server sends `Expect: 100-continue` to the application for every body and passes the `100 Continue` on to a client that did not ask, HTTP/1.0 too (`decisions.md`, Limits 11). Without it some refusals are lost, small bodies' too; a proxy of the operator's own meets the same.
  owner: story 2.22.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: My account's name change and "Sign out everywhere else" (`src/account/accountClient.js`) say "The server could not be reached" for a change that may have been saved only when the reply is a 5xx with no known code (such as an error page of Cloudflare or of an operator's own proxy, which story 2.22 makes possible) or a 2xx whose body cannot be read. `may_have_been_saved`, which the bundled web server answers a change with while the application gives none, is handled rightly (`changeRefusal` maps it to `noAnswer`). Story 2.21 did not change them: `src/account` was being changed by story 2.5.
  owner: Epic 12 (fixes).
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: The self-hosted smoke suite can start both images with the helpers of `server-tests/selfhost-image.mjs` and `selfhost-https.mjs` (an installation from the delivered Compose files, a test authority, a client from outside).
  owner: story 2.24.
  Status: open, deferred (2026-12-31; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.21, part 3 (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: Certificates by themselves are shown with a private authority (`smallstep/step-ca`) and lifetimes of minutes: obtaining over TLS-ALPN, renewal over HTTP while requests run, trust by its root, keeping over new containers and a new image, and the refusals. Not shown: Let's Encrypt itself, its limits and its renewal information; validation from outside; DNS; a router or firewall in between; the renewal of a 90-day certificate at its real time; a browser's trust in the public root. Version 6 story 9.1's walk on a real server with a public name is the place for these, and for IPv6 with an outside client and the versions of Docker supported.
  update (2027-01-01, story 2.21 retrospective): pull request 63 waits for a first test with a public authority. It needs a Linux server with Docker that the internet reaches on ports 80 and 443, a public host name whose A record points to it, no AAAA record, and `CERTIFICATES=automatic` without `ACME_DIRECTORY`. To see: the certificate comes, a browser trusts it, new containers keep it. Keep the volume `certificates-kept` between tries, as Let's Encrypt limits certificates for one name. The renewal at its real time stays with 9.1.
  update (2027-01-01, the public test): done on 2027-01-01, on commit 8189119, a rented Linux server (x64, Ubuntu 24.04) with a public host name, set up by the product owner. With `SITE_HOST` alone set, Let's Encrypt checked the server over TLS-ALPN-01 from seven addresses and gave a certificate about five seconds after the start; the product owner's browser opened the site without a warning; after `docker compose down` and new containers the serial was the same and sign-in worked. Left: the renewal at its real time (Let's Encrypt named about 2027-03-01 for this one), its limits, a router in between, IPv6 with an outside client, and the versions of Docker supported.
  owner: story 9.1.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.21, part 4 (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: An IPv6 `PRIVATE_MAIL_SERVER` needs `docker-compose.ipv6.yml`, which now gives the application's network IPv6 too. Never run: no machine of the build had IPv6. An IPv6 mail server is set up by its name, as Settings refuses an IPv6 number (story 1.18).
  owner: story 9.1.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: Certificates by themselves offer no external account binding, which some certificate authorities require. The published instructions have to say that it is not offered.
  owner: story 9.1.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md`
  summary: A volume that fills while the server runs does not surely keep the web server from ordering a certificate that it cannot keep (D-2, 24; the epic's limit 12), and each such order counts against the authority's limit. The start and the lines try the volume with 1 MiB; Caddy's own test before an order is 10 KiB. To be looked at with what a full disk loses.
  owner: story 2.26.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.21, review of the whole story (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/tickets/story-an-operator-s-settings-outlive-a-new-image-and-the-manual-le-result.md`
  summary: Some places still answer a change whose outcome is not known as a refusal. The Users page and a project's members say "Not saved" for a success whose reply is not the declared one. My account's name change shows `internal_error`'s own text, which says to try again; so do set-up, password change, "Sign out everywhere else", and two-step start, confirm and turn off, which answer `internal_error` as a refusal.
  owner: Epic 12 (fixes), beside the entry on My account's name change; the rule is D-6, 8 of story 2.21 (Claude, accepted on the product owner's instruction).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md`
  summary: `every-control.spec.mjs`, "survey notes: Add measurement", failed once in `webkit-iphone` in CI (2027-01-01, on f439dbe; job 164444815546): a second measurement was filled in and "Save survey note" pressed, the header read Saved, and for 10 seconds no change was in the log. The cause is not known. It passed in Chromium in the same run, and 50 times at the iPhone size in Chromium, also with a check every 150 ms, with the reply held back and with the news before the reply; by reading, no order of events was found in which the form, `saveSurvey` or the queue drops the edit. The one silent way that is known is a field that the browser finds invalid, which keeps the form from being sent. The test now prints the fields, whether each is valid, the buttons, the error lines and the number of requests when this happens.
  owner: whoever sees it a second time; until then Epic 12 (fixes). With the printed state the cause can be told from a fault of the test.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.6, its refinement (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: The drawing's image comes with its floor or after it. A floor counts as loaded when its items are there (story 2.6, E06-REQ-07); an image that is still on its way or could not be read must be told apart from a drawing that is missing, in a report of all floors and a project file too, which wait for every floor. A stored plan blocks the deletion of its floor: it is added to the one module that says what stands in the way.
  owner: version 6 story 2.9.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: A deletion of a device is told without its floor. A page on which floors are not loaded cannot know whose number of devices went down, and has to stop showing the number for each of them (E06-REQ-17). A deleted device that a later record still names may have to block its floor's deletion, as FR-60 asks for archived devices (story 6.11).
  owner: version 6 story 2.10.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: The project schedule and its search read every floor before they show anything (E06-REQ-18). With the PRD's larger property that is a reading for each of 20 to 30 plans at the first opening. Measure it; if it is too slow, a list of all devices that the server makes takes its place. The same for the time from the press on a floor to the floor shown, which has no figure in story 2.6.
  owner: version 6 story 2.11 (the measurement); story 3.6 (the page).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: Undo of the deletion of a floor or a building brings it back under its identifier, which `deleted_items` holds as used, with the place of its drawing and its analysis settings from the entry of the change log, and at a higher version than it had. A page that let the floor go gets it as a new one: what it then holds of it has to be whole (E06-REQ-23). Until then a person reverses an agent's deletion (AD-22) only by adding the floor anew.
  owner: version 6 story 2.18.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: A restore of a revision, or of a project from a backup, may change floors that a page has not loaded, and bring back floors. What is not loaded is read later and needs nothing; that a floor which comes by news holds everything by the same answer (E06-REQ-23) has to stay true, or the page has to be told to read it. A saved revision that holds a floor blocks its deletion.
  owner: version 6 stories 4.1 and 4.2; story 8.5 for the backup.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md`
  summary: Not run on Cloudflare: a floor at the limit of 10 MB, read by a person and by a Viewer, whose answer is made over once more. Story 2.6 measures it on the locally run server alone. An object and a Worker have 128 MB each. Measured by its story 1 (`cloudflare-limits.md`, "One floor in a reading"); to see on Cloudflare too: four such readings at once on one project, and the rows of an opening, as every reading counts the devices of every floor.
  owner: version 6 story 2.11 (with its run on Cloudflare, which needs the product owner's go-ahead).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.6, its first part (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-every-floor-is-read-by-itself-result.md`
  summary: What the page that loads a floor when it is needed takes over. `ProjectPage.jsx` reads every floor before it opens (`readFloors` without `floors`), and the queue's look reads the floors of the items in its list and says which it read (`floorsRead`): it takes no item of another floor for missing, and floors that are loaded later must not change that. A reading for the person's role, for the server's time and for the project's name on the members page still carries the content of the first floor, which nobody uses; each may be up to 10 MB. Every reading counts the devices of all floors (about as many rows as the project has devices), so an opening floor by floor reads that many for each floor.
  owner: version 6 story 2.11.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).
  update (2027-01-01, story 2.6, its second part, built): the page opens with one floor, the queue's look is unchanged, and a reading for the role or the time asks for a floor that no project has, so it carries none. Left: the members page's reading of the project's name, and the count of devices at every reading, with story 2.11.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-every-floor-is-read-by-itself-result.md`
  summary: The workspace draws every item of the floor shown. Two floors of 10 MB each opened in Chromium in 4 s with about 25,000 shapes on the map; how such a floor feels to work on, and on a phone, was not looked at. A fault that it brought out (the bounds of many points) is fixed; other places that pass a whole list as arguments were searched for in `src/` and none found that takes a floor's items.
  owner: version 6 story 2.11 (the measurement).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.6, its second part (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-the-page-loads-a-floor-when-it-is-first-needed-result.md`
  summary: What the deletion of a floor or a building (story 3) takes over from the page that loads floors. A floor not loaded is `{ id, buildingId, name, notLoaded: true, devicesTold }` with no list at all: news of a deletion takes it from the list. A reading that does not find the floor counts as one of the four answers that cannot be used (`endFloor` of `newsChecks.js`), after a check at once; story 3 has to end the wish for a floor that the check says was deleted (`endWish`), say so (E06-REQ-48), and take its identifier from the queue's set of floors not loaded. A look for a lost save that reads a floor that is gone counts it as read.
  owner: version 6 story 2.6, its third part.
  Status: done (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-the-page-loads-a-floor-when-it-is-first-needed-result.md`
  summary: A survey note of a shared project holds no photo yet, so `saveSurvey` of `App.jsx` counts the photos of the floor shown alone against the project's limit. Once a shared project's notes hold photos, the limit is the server's to judge, or the floors not loaded have to be counted.
  owner: version 6 story 2.16.
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-the-page-loads-a-floor-when-it-is-first-needed-result.md`
  summary: In a shared project nothing copies, duplicates, restores or compares a floor, and there is no undo. Each such action that a later story adds reads the floors that it touches first (`floorLine.need`, `readEveryFloor`) and takes the project from `wholeProject` where it says anything of the whole.
  owner: version 6 stories 2.18 (undo) and 4.1, 4.2 (revisions).
  Status: open, deferred (2027-01-01; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.6, its third part (2027-01-01)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-a-deleted-floor-takes-nothing-with-it-that-someone-has-not-saved-result.md`
  summary: What the buttons (story 4) take over. The page does the same with its own deletion as with another's: `learnGone` of `saveQueue.js` is that function, and is to be given the answer to the person's deletion, as the news of it comes only with the next check. The floor shown stays until another is opened, so E06-REQ-57 opens the next one itself. A deletion is not sent while `rowsOn` (`src/deletedPlaces.js`) finds anything there (E06-REQ-52). `item_not_empty` answers `standing` (`shared/refusal.ts`): `counts` by `item`, and `type` for an obstruction, and the first 20 with `name` (an entered text) and, for a device, `label`.
  owner: version 6 story 2.6, its fourth part.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-02, story 2.6, its fourth part, built): the answer to the person's deletion goes to `placeDeleted` of `saveQueue.js`, which learns it by `learnGone` as it does the news; `App.jsx` opens the next floor; `isUnfinished` (`src/placeDeletion.js`) asks `rowsOn` and what is begun; `refusalLines` shows `standing`.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-a-deleted-floor-takes-nothing-with-it-that-someone-has-not-saved-result.md`
  summary: What story 5 takes over. The window of a deleted floor (`src/DeletedPanel.jsx`) has Copy and "Let it all go"; "Add it again" goes beside them. "Put back" still judges kept edits of a deleted floor that is on the page as of any floor, so they are sent and refused, and listed "its floor was deleted"; E06-REQ-66 leaves them in the offer instead. The manual says nothing of a deleted floor yet.
  owner: version 6 story 2.6, its fifth part.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-02, story 2.6, its fifth part, built): done. The window has "Add it again as a new floor", "Put back" leaves such edits in the offer, and the manual tells of it (chapters 5 to 9).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-a-deleted-floor-takes-nothing-with-it-that-someone-has-not-saved-result.md`
  summary: What the random deletion runs (`site-studio/server-tests/news-runs.ts`) still do not reach. No run frees a name for an addition that was refused for it (`isNameFreed` of `saveQueue.js`): it needs the one floor that holds the name to be deleted while the refused addition is listed, with no other listed addition of that name in the building, and two tries at steering the runs there did not reach it. With either fault of the second review put back (a request sent after "Let it all go"; a typed name taken for saved at a reading) the runs pass. Unit tests in `tests/deleted-places.test.mjs` cover all three.
  owner: version 6 story 2.6, its fourth part, which adds the person's own deletion to these runs.
  Status: done but for two faults (2027-01-02; Claude, accepted on the product owner's instruction).
  update (2027-01-02, story 2.6, its fourth part, built): `ownDeletionRuns` (`server-tests/project-place-deletion-own-random.test.ts`) add the person's own deletion, and reach `isNameFreed` (27 times in 250 runs, least number 10, since the second review of pull request 65). The two faults of the second review were not put back again; `tests/deleted-places.test.mjs` still covers them, and no owner is needed.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-a-deleted-floor-takes-nothing-with-it-that-someone-has-not-saved-result.md`
  summary: No deleted building or floor may be renamed on the page. `madeAs` of `saveQueue.js` takes the page's name of a new building's first floor for the one it was made with, which is true only as `FloorManager.jsx` hides Rename on a deleted place and `startEditor` refuses it. A change that allows it, "Add it again" included, has to say the sent name there.
  owner: version 6 story 2.6, its fifth part.
  Status: done (2027-01-02; Claude, accepted on the product owner's instruction). It holds as a rule for later changes, written at the head of `madeAs`.

  update (2027-01-02, story 2.6, its fifth part, built): kept. "Add it again" renames nothing that is deleted: it makes a new floor, and the deleted one stays as it was. `FloorManager.jsx` is unchanged in what it offers to rename.

## Deferred from: story 2.6, its fifth part (2027-01-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-unsaved-work-on-a-deleted-floor-can-be-added-again-and-the-whole-is-described-result.md`
  summary: A floor added again keeps its drawing's image and its notes' photos because both are on this page alone (`floorAgain` of `site-studio/src/floorAgain.js`). Once a drawing's image or a photo is stored on the server and named by an identifier, what is added again has to be stored anew or named anew: a story that stores one extends `floorAgain`, and its test that no identifier of the old floor is on the new one (`tests/floor-again.test.mjs`).
  owner: version 6 story 2.9 (the drawing); story 2.16 (photos).
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/tickets/story-unsaved-work-on-a-deleted-floor-can-be-added-again-and-the-whole-is-described-result.md`
  summary: "Add it again" gives each item of a floor a new identifier, and renames what names a device by `names` and `withDevicesOf` of `itemKinds.js`. It refuses, with a line, where something names an item that is not on the floor. A story that adds a kind that names an item, or one that can be deleted while another names it (a device, story 2.10), settles what is added again then.
  owner: version 6 story 2.10 for devices; each story that adds a kind that names another item.
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.7, its refinement (2027-01-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/epic-property-lookup-and-map-views.md`
  summary: Which address service an installation asks is fixed when the app is built (`VITE_GEOCODING_URL` in `site-studio/src/geocoding.js`, else the public Photon service), and the self-hosted image's build does not take the value. Photon's public service slows extensive use down and promises no availability. Beyond the proof of concept an installation needs a service of its own choice: a setting, with its name, its credit and what the page says of it.
  owner: none named (proposed: the product owner, before the app is offered beyond the proof of concept).
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/epic-property-lookup-and-map-views.md`
  summary: Every page loads its typeface from Google (`@import` of `fonts.googleapis.com` at the top of `site-studio/src/styles.css`), also in an installation that never uses Google Maps, and before anyone has signed in. So Google learns of each visitor's address, and a closed network shows another typeface. Seen while the hosts that the page asks were listed for story 2.7; the files could be served by the installation.
  owner: none named (proposed: the product owner decides, with the full content security policy of `accepted-limits.md`, story 1.1, row 10).
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).

## Deferred from: story 2.7, its first part (2027-01-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/tickets/story-google-maps-is-there-for-every-member-with-the-key-an-administ-result.md`
  summary: The user manual and its tools still describe the typed Google Maps key: `docs/user-manual/07-designing.md` (the list of things not saved, and "Google Maps: asks for a Maps JavaScript API key of your own"), `05-projects-settings-and-activity.md` ("It has no effect yet"), `COVERAGE.md` (two lines) and `tools/12-align-and-search.mjs`, which chooses Google Maps to read the window that is gone. A key that a browser's password manager kept from that window cannot be reached from the page: the manual says to delete it there.
  owner: version 6 story 2.7, its third part (E07-REQ-56, 57).
  Status: closed (2027-01-02; Claude, accepted on the product owner's instruction): built by story 2.7, its third part. Chapters 5, 7, 9 and 10, `COVERAGE.md` and `tools/12-align-and-search.mjs` describe the saved key, and chapter 5 says to delete at the browser a key that its password manager kept. The tool was not run: the walk needs the public map services.

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/tickets/story-google-maps-is-there-for-every-member-with-the-key-an-administ-result.md`
  summary: The box of the address search (`.search-wrap`) stretches to the height of the map's top bar and takes presses where it draws nothing, so a device under its lower edge cannot be pressed. Older than this part: seen when the street and satellite switch below the list of maps grew by 2 px and an older test's finger no longer reached its camera. And on a phone the coverage card of a camera (layer 700) lies over the search's results, as it did over the open list of maps until this part raised the list.
  owner: version 6 story 2.7, its second part (search).
  Status: closed (2027-01-02; Claude, accepted on the product owner's instruction): built by story 2.7, its second part. The search box and the list of maps' box are no taller than what they draw and the search's takes no press where it draws nothing; what opens under the field lies over the coverage card (`browser-tests/property-search.spec.mjs`).

## Deferred from: story 2.7, its second part (2027-01-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/tickets/story-an-address-or-coordinates-take-the-map-to-the-property-and-not-result.md`
  summary: The user manual describes the search as it was: `docs/user-manual/07-designing.md` quotes two lines that the app no longer says ("Address search is unavailable right now…", "Could not reach address search…"), and neither names Photon, what is never sent, how coordinates may be written, that Escape stays in the search, or that the tool stays. The README's paragraph on address lookup says nothing of coordinates. The new lines are `SEARCH_TEXT` in `site-studio/src/propertySearch.js`.
  owner: version 6 story 2.7, its third part (E07-REQ-56, 57).
  Status: closed (2027-01-02; Claude, accepted on the product owner's instruction): built by story 2.7, its third part: chapter 7, "Find the property on the map", and the README.

## Deferred from: story 2.7, its third part (2027-01-02)

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/tickets/story-every-map-shows-the-design-in-the-same-place-and-says-so-when-result.md`
  summary: On a phone the camera coverage card lies over the left of the address search and of the top of the map, so that the search field cannot be pressed until the card is put away with its eye. Seen at 375 by 667 with one camera on the floor. Older than story 2.7 (the card's place is the prototype's); the manual says to put the card away.
  owner: the story that converts the workspace to the shared classes.
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/tickets/story-every-map-shows-the-design-in-the-same-place-and-says-so-when-result.md`
  summary: Two tests of `site-studio/browser-tests/google-maps.spec.mjs` fail in Chromium at an iPhone 15's screen ("A finger's tap on a device, during which the map is to be drawn anew", and "Google's map shows a ring inside its edge"), also without this part's changes. In CI both are skipped in WebKit, so nothing there sees it. The coverage card and the empty floor's card lie over the places that the tests press.
  owner: the next change of that file.
  Status: open, deferred (2027-01-02; Claude, accepted on the product owner's instruction).
