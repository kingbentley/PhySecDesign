---
title: 'Story 1.17, spec 3: Emailed reset links: issue, read and use'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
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

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/emailed-reset-links.test.ts`; extend `tests/reset-link-client.test.mjs`, `activity-describe.test.mjs`; `browser-tests/reset-page.spec.mjs` still passes (both projects).
- [ ] Re-create local installations.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 2 (2026-12-17)

- `resetMessage` in `server/email/messages.ts` says "It works once, for 1 hour" in fixed words (`wording.md`): the emailed link's life must be the same, and a test should hold the two together.
