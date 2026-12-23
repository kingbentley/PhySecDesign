---
ticket: 3
title: 'Story 1.17, spec 3: Emailed reset links: issue, read and use'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 9, 11, 17, 18 and 19.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Every reset link has an administrator as its issuer and lasts 24 hours.

**Approach:** Let `ResetLinkStore` hold a link with no issuer, for 1 hour, that cancels earlier links only on acceptance. The read, the use, the lists and the reset page accept it. Nothing creates one in the product yet; tests call the store. Builds to D-7, D-9, D-19.

## Boundaries & Constraints

**Always:**
- `password_resets` gains `source` (`issued`, the default, or `email`); `issuer_id` and `issuer_name` may be null, by a `CHECK`, for `email` only. The value is not `administrator`, which `tests/access-checks.test.mjs` would take for a role check. Re-create every local and test installation afterwards.
- `issueByEmail(accountId, now, link)`: inserts, 1 hour, cancels nothing, answers nothing secret. `acceptedByEmail(linkId, now)`: does nothing if this link is no longer live; otherwise cancels the account's live links inserted before it, and no later one. The order is the table's `rowid`, never `issued_at`: two links can share a millisecond, and a clock can go back. `withdraw(linkId)`: deletes a link whose message was refused. Each synchronous, in the caller's step.
- `info` and `resetLinkRead` answer `issuerName: string | null`; the lists answer `issuedBy: string | null`.
- The use is the same function. For an emailed link it does not write `reset_notice_by` or `reset_notice_at`, so it makes no notice and an unread one stays; the entry's detail is `{ emailed: true }`.
- `resetLinkClient.js` accepts a null issuer and the reset page shows the new lead, so no build leaves the page unable to read a link.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change who may use a link, the order of refusals, or what a use ends.
- Add a way for a request to create an emailed link.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| One hour (19) | issued at t | works at t + 1 h − 1 ms; refused at t + 1 h | reset_link_unusable |
| Once (17) | two uses at once | one succeeds, one refused; one entry | reset_link_unusable |
| Origin and header (18) | another origin; no header | refused before the body is read | origin_refused |
| Use (9) | two-step on, two sessions, a wait on the email, an earlier marker | the new password works; both sessions ended; no wait; the old marker does not skip a new wait; the sign-in still asks for a code; no cookie set | N/A |
| Set-up owed | story 1.16's setting on, no two-step | the next sign-in leads only to set-up; no new notice, no offer | N/A |
| Earlier unread notice (9) | an administrator's link used, no sign-in, then an emailed link used | the next completed sign-in, after the code if two-step is on, shows the administrator's name and the first use's date, once | N/A |
| No earlier notice | an emailed link used | no notice at the next sign-in | N/A |
| Recovery after an emailed reset | an unread administrator's notice | cleared, as today | N/A |
| Cancels on acceptance (11) | an administrator's link and an earlier emailed link live | both refused after `acceptedByEmail`; both work before it | reset_link_cancelled |
| Two emailed links accepted in either order; the same with one `issued_at`, and with B's earlier than A's | A, then B inserted | B works and A is refused, whichever is accepted first | reset_link_cancelled |
| An administrator issues between the insert and the acceptance | the emailed link cancelled, then accepted | the administrator's link still works | N/A |
| Withdrawn | `withdraw` | the link is unknown; the earlier link works | reset_link_unusable |
| An administrator issues after | an emailed link live | the emailed one is cancelled | reset_link_cancelled |
| Email change, deactivation, promotion, own password change, recovery | an emailed link live | cancelled in that step | reset_link_cancelled |
| Another administrator demoted | an emailed link live | still works (it has no issuer) | N/A |
| Busy hash queue | an emailed link used | refused uncounted, the link still live | signin_busy |
| Lists | an emailed link live | listed with `issuedBy: null`; Cancel works | N/A |

## Code Map

`server/installation/resetLinkStore.ts` (schema 100–120, 188–412), `shared/resetLink.ts`, `shared/accounts.ts` (99–110), `shared/activity.ts` (`password_reset`, 569), `server/api/handlers.ts` (295, 731), `src/admin/resetLinkClient.js`, `src/admin/ResetPasswordPage.jsx` (`reset-lead`).

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/emailed-reset-links.test.ts`; extend `tests/reset-link-client.test.mjs`, `activity-describe.test.mjs`; `browser-tests/reset-page.spec.mjs` still passes (both projects).
- [x] Re-create local installations.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 2 (2026-12-17)

- `resetMessage` in `server/email/messages.ts` says "It works once, for 1 hour" in fixed words (`wording.md`): the emailed link's life must be the same, and a test should hold the two together.

## Review Triage Log

Review of 2026-12-17: four layers, each a subagent on `opus` (Opus 5.5) at medium effort: Blind Hunter (B, 11 findings), Edge Case Hunter (E, 4), Verification Gap (V, 1) and an attacker of the reset link (A, 2, with notes for build 4). None is `high`. The two later patches to code and tests were not reviewed again by a subagent; the building session read them and reran the checks.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 | No test shows that an acceptance leaves earlier used, expired or cancelled links as they were | medium | Dropping the live condition from the UPDATE failed no test; a used link would then say it was cancelled | patch: a test, shown failing with the condition removed |
| B9, E2 | The person's detail picks an arbitrary one of two links with one expiry | low | `liveLinkOf` had no tie-break; two emailed links can share a millisecond | patch: the newer, by `rowid`; a test, shown failing first |
| B7 | Two sentences of the store's header speak of every link | low | "issuing a new one replaces it"; "the notice stored on `users`" | patch |
| B10 | `issue` leaves `source` to the table's default | low | The default is the spec's; the insert can still say it | patch |
| B2, E3 | `landedCheck` in `UserDetail.jsx` (90-94) takes an emailed link for proof that an unanswered Issue landed | low | True once requests make such links (build 5); needs a lost reply and an emailed link between two reads. The file is outside this build, and the detail's reply does not say which kind a link is | not patched; note for build 9 |
| E4 | The open link panel goes when an emailed link outlasts an administrator's one in its last hour | low | `UserDetail.jsx` 310; the link was already shown, and still works | not patched; the same note |
| B3, A2 | The detail shows one of several live links | low | The spec leaves the detail's shape. Unused links lists both; after a Cancel the next read shows the other, which a test covers in the store | rejected; the same note |
| B4, E1 | "Issued by" is empty for an emailed link | low | React shows a null as an empty cell; nothing breaks. Build 9's spec words it "Forgot password", and no request makes such a link before build 5 | rejected here; build 9 |
| B6 | The route summaries of the reset read ("who issued it") and the accounts read ("issuer") do not mention a null | low | True. `wording.md` lists every summary that changes and has neither; `routes.ts` was in scope for reply schemas only | raised to the orchestrator |
| B1 | The job cannot tell from `withdraw` whether the link was cancelled during the send | false | Not a fault of this build: the spec gives `withdraw` no answer, and D-26's rule is build 4's | note for build 4 |
| B5 | The use tells an emailed link by its null issuer, not by `source` | false | The CHECK ties the two both ways, and a test tries every other mix | rejected |
| B8 | VACUUM or a copy could renumber `rowid` | low | SQLite may change the numbers but copies rows in `rowid` order, and nothing here keeps a number. No code here calls it. The spec names `rowid` | rejected; note for Epic 8's backup |
| B11 | The browser test stops at the form for an emailed link | low | After the read, the page never looks at the issuer again; the same file covers the use for any link | rejected; build 8 runs the whole way |
| A1 | A clock set back lengthens a link's life, or revives an expired one that a cancel skipped | low | Existing for every link since story 1.11; needs the link's secret and a self-hosted clock moved back before the row is pruned | deferred: a line proposed |

## Build Record

Built 2026-12-17 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-17-build-3-9c0fa2`, from `story/1.17` at `c216853` (the review's diff starts there, not at the frontmatter's `baseline_commit`). Implementation and review fixes by one step-03 subagent on `opus` (Opus 5.5). `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule).

- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,282 passed; `npm run test:server` 93 files, 1,622 passed; `npm run build` passed; `reset-page.spec.mjs` 20 passed in `chromium` and 20 in `webkit-iphone`.
- **One unexplained failure before that:** in the first full server run, on the code before the review fixes and with four reviewers running beside it, `two-step-store.test.ts` "reports key_mismatch ..." failed once (1 of 1,620). Its message was cut from the kept output. The file then passed in the final run and five times alone. This build changes nothing it tests; story 1.16's build 1 also recorded failures in that file under load.
- **Tests first** (the implementer's count): all 40 of `emailed-reset-links`, 2 of 19 in `reset-links`, 3 of 112 in the two unit files and the new browser test in both projects failed before the code.
- **The kind's What stays** "Password reset with a reset link" (story 1.14's `wording.md`), since a kind has one What. This story's `wording.md` writes "Password reset" in that column; raised to the orchestrator. The Detail has "Used an emailed reset link." in place of the issuer's sentence.
- **`issueByEmail` prunes** expired rows as an issue does, so links nobody uses do not pile up.
- **`acceptedByEmail` and `withdraw` act on emailed links alone,** whatever link id they are given.
- **The link's life and the message** are held together by "One hour, as the message says ...", which reads the number in `resetMessage`'s words and the stored row.
- **Unchanged:** `handlers.ts`, `Installation.ts` and `routes.ts` needed nothing: the read copies its fields and the types follow.
- **Earlier tests changed,** none weakened: `server-tests/reset-links.test.ts`, the exact stored row and the exact column list gain `source`. `reset-link-client`, `activity-describe` and `reset-page.spec.mjs` only gain tests. `reset-link-use`, `link-cancel` and `account-users-read`, named in `brownfield.md`, pass unedited.
- **Local installations:** this worktree had none to re-create. One made before this build must be re-created: its table has no `source`, so issuing any reset link fails there (read from the code, not run).