---
title: 'Story 1.9 proposal: a demotion cancels the invitations the account sent'
type: 'bugfix'
created: '2026-12-03'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.9's whole-story review, finding 1 (open, Kevin's; extends D-8): when an administrator is demoted to a standard user (`accountRole`, `AccountAdminStore.changeRole`), the invitations they sent stay live, administrator invitations included, and accepting an invitation checks only that it is not expired and not cancelled, never the sender's role. A demoted person can accept an administrator invitation they sent to an address they control and become an administrator again without anyone being told. D-8 cancels an account's unused sent invitations on deactivation only.

**Approach:** A proposal, merged only if Kevin approves it. A demotion (administrator to standard; not a promotion, not a request for the role the account already has, not a refused change) cancels the demoted account's unused sent invitations in the same synchronous deciding step as the role write, exactly as deactivation does (`InvitationStore.cancelSentBy(userId, decideAt)`: rows kept, `cancelled_at` set, never revived by a later promotion). A cancelled invitation's link answers what a deactivated sender's cancelled link answers today (`invitation_unusable`). Nothing else changes: no new wording, no new refusal code, no reply shape change, nothing under `src/`. Tests first, in `site-studio/server-tests/`: both kinds of invitation cancelled and refused; a promotion back revives nothing; a promotion, a same-role request, a stale-version demotion (`user_changed`) and a demotion refused `last_administrator` cancel nothing; another administrator's invitations are untouched; an invitation already accepted is untouched and its account stays. The frozen story spec files are not edited; the orchestrator records the ruling if Kevin approves.

</frozen-after-approval>

## Implementation Notes

- Branch `claude/story-1-9-demotion-invitations`, cut from `story/1.9` at `06fe30c`. Built on the one-shot route; `story_key` left unset and `sprint-status.yaml` untouched (orchestrator's instruction).
- `site-studio/server/installation/accountAdminStore.ts`: `changeRole` takes `now`. Its deciding query gains a second SQL column, `demotesAny` (the account is an administrator and the role asked for is another, active or not), next to D-5's `demotes` (active only). After the role write, `demotesAny === 1` calls `InvitationStore.cancelSentBy(userId, now)`. The role is compared only in SQL, so the source sweep (`tests/access-checks.test.mjs`) is unchanged and needs no new entry. Refusals throw before the write and the call, and the operation's `transactionSync` undoes any write on a throw. Header and method comments extended.
- `site-studio/server/installation/Installation.ts`: `changeAccountRole` passes the gate's `decideAt` (one reading of the deciding clock, as `deactivateAccount` does). Comment extended.
- `site-studio/server/installation/invitationStore.ts`: comments only (a demotion cancels as a deactivation does; `cancelSentBy` is called in either step).
- `site-studio/server-tests/account-demotion-invitations.test.ts` (new): seven tests through the router. Written and run first: in that run (five tests, before the code change), the two cancelling tests failed (`cancelled_at` null; the link's read answered 200) and the three "cancels nothing" guards passed, as they must when nothing is cancelled. Two more tests (self-demotion, a deactivated administrator demoted) and an upper bound on `cancelled_at` were added after review.
- Deliberate breakages, each restored: (1) the `cancelSentBy` call removed: the two cancelling tests fail; (2) the call made unconditional (cancel on every role change): the "already has / stale version" and "promotion" tests fail.
- Not changed: wording, refusal codes, reply shapes, anything under `src/`, the frozen story spec files. If Kevin approves, D-8 in `decisions.md` (and its acceptance trace) is the orchestrator's to update; until then the code's comments call this "the proposal on the whole-story review's finding 1".
- Invitations left live by a demotion made before this change are not swept. Before the first release a changed shape re-creates development and test installations (standing rule 8) and no production data exists, so no sweep is written.
- Alternative not built: a check at accept (and read) that the sender is still an active administrator. It would also cover rows from before this change and any future way of losing the role, but it adds a rule to the accept path, and a refused invitation's row would show no cancellation (and would work again if the sender were promoted); the orchestrator's brief asked for D-8's mechanism. Left for Kevin.

</content>
</invoke>

- Checks on the final code, in `site-studio/` after `npm ci --ignore-scripts`: `npm run typecheck` passes; `npm test` 495 passed; `npm run test:server` 994 passed in 60 files (baseline 987 in 59, plus the seven new tests in one new file); `npm run build` passes. No browser tests: nothing under `src/` changed.

## Review Triage Log

One review layer, Blind Hunter (a context-free subagent on `opus`, medium effort, the owner's explicit instruction). Ten findings.

1. The invite panel D-10 keeps open after a demotion to show a just-made link now shows a cancelled link — **medium, defer** (`deferred-work.md`): real (`src/AccountMenu.jsx`; `browser-tests/account-state.spec.mjs` "Demoted with link shown" still passes, as it never follows the link), but the fix is a page change and maybe wording, outside this proposal. Raised for Kevin's ruling.
2. Demoting an inactive administrator untested — **low, patch**: test added (the deactivation's `cancelled_at` is kept).
3. Self-demotion (D-6) untested — **low, patch**: test added.
4. No upper bound on `cancelled_at` — **low, patch**: `before <= cancelled_at <= after` now checked.
5. The build record incomplete — **low, patch**: notes, checks and this log written; `status: 'done'`.
6. Comments cite a ruling not yet recorded in `decisions.md` — **low, reject**: by design; the code calls it a proposal, and the orchestrator records the ruling only if Kevin approves (noted above).
7. Invitations of accounts demoted before this change are not swept — **low, reject**: no production data before the first release (standing rule 8); noted above.
8. A check at accept was not weighed — **low, reject in code**: recorded above as an alternative for Kevin.
9. `demotes` and `demotion` too alike — **low, patch**: renamed `demotesAny`, comment extended.
10. The deciding time not pinned by a source-shape test; `Installation.ts` comment wording — **low**: comment reworded (patch); the extra source pin rejected, as the new test bounds the time to the request and the code takes `decideAt` from the same helper as deactivation.
