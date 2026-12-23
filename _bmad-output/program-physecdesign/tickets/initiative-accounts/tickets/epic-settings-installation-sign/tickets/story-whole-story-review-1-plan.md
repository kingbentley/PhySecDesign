---
ticket: 9
title: 'Story 1.15 whole-story review: fix the ruled findings'
type: 'bugfix'
created: '2026-12-11'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.15's whole-story review (2026-12-11; ten low findings; report `story-1-15-whole-review-report.md` in the orchestrator's notes folder) found: R1 a Settings save lost to an ended session leaves no line once the same account signs back in; R2 a save answered `internal_error` reads "Not saved: …" though it may have landed; P1 the key removal's field snapshot is taken after the reply, so a key typed meanwhile is wiped; P2 and P3 no test holds a save's reply (a second press sends nothing; an edit made meanwhile is kept); P4 the entries test accepts any refusal code; P5 the Stale browser test's 90-minute period, put back to 1 day, ends other files' idle sessions; P6 the browser key check can match a page's text by chance; P7 the gate converts the period itself; D1 the reading of D-19 (settings changed only on the second sign-in server) is unrecorded.

**Approach:** As ruled on 2026-12-11.

Kevin's own (2026-12-11, "Yes to both"):
- R1: when a Settings save is refused because the session ended (`not_signed_in` or `access_changed`) and the session-ended dialog takes the refusal, that group's status line shows "Not saved: " and the refusal's own message ("Not saved: Sign in to do this."), and it is still there after the same account signs back in. Settings only.
- R2: a save answered `internal_error` shows the existing no-answer line with Reload.

Claude's, accepted on Kevin's instruction, 2026-12-11:
- P1 to P7: fix all seven as the report recommends (P7: the gate calls `SignInStore.idleLimitMs()`, only if a clean one-line change with no behaviour difference).
- D1: D-19's "never changes the sign-in servers' settings" means the first sign-in server; browser tests may change settings on each project's second sign-in server provided every setting is put back. One dated line in the spec folder's `.memlog.md`, plus one line each for R1 and R2.

No new visible text; the frozen `SPEC.md`, `decisions.md`, `wording.md` and build specs are not edited; no sprint-status change. No deploy, Wrangler or Cloudflare call; nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not installed in BMAD 6.12.4; `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as stories 1.10 to 1.14's review fixes did. Branch `claude/story-1-15-review-fix-1-71f097`, cut from `story/1.15` at `fbad239`.
- R1: `SettingsPage.jsx` `settle`, `signedOut`: when the dialog took the refusal (`sessionLost` resolves null), the group's status is `notSaved(result.message)` marked `kept`; `read({ merge: true })` lays that line over a group it replaces with the read's values, once (the kept copy drops the mark, so a later read replaces it as any other line). A group holding entered values is kept whole, as before. When the session could not be checked, the dialog's own line shows as before. Test: browser "Session lost while Settings is open" now expects "Not saved: Sign in to do this." on Sign-in after the same account signs back in. `access_changed` takes the same branch (the client maps both codes to `signedOut`; unit-tested).
- R2: `settingsClient.js` `saveOutcome`: `internal_error` maps to `noAnswer`. Unit tests (`saveOutcome` and `sendSettingsSave`) and the browser "No answer" test (a mocked `internal_error`, then a mocked no answer, each the no-answer line with Reload).
- P1: `removeKey` captures `{ key: shown.fields.key }` before the request. Browser "Removal held": a key typed while the removal's reply is held stays in the field.
- P2, P3: browser "Held save": one request for a click, a forced click on Saving… and Enter; an edit made meanwhile stays; a second Save sends it on the version the first answered.
- P4: `settings-activity.test.ts` names each refusal's code; the helper throws if a refusal names none.
- P5: Stale uses 2 days then 3 days; review finding 1 also moved "Saves on its own" and "Activity" from 8 hours to 2 days, so no test leaves a period below 1 day for the reset to lengthen.
- P6: `generatedKey()` puts a `~` after every three random characters, so every 5-character part holds one.
- P7: `gate.ts` uses `this.signIn.idleLimitMs()`; `SignInStore` holds the same `SettingsStore` instance (`Installation.ts:402-414`), so no behaviour difference. The gate's constructor comment updated. `signInStore.ts:642-644`'s comment ("directly (the gate)") is now stale but outside this round's files: leftover note.
- D1, R1, R2: three dated lines in the spec folder's `.memlog.md`; its `updated:` date set to 2026-12-11.
- Pre-existing failure, not this round's: `signin.spec.mjs` "an 80-character name is cut short in the header…" fails in Chromium when run after `projects-standard-create` and `settings` (the brief's trio), identically on the base `fbad239` in a temporary worktree (since removed). Leftover note.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent on model `opus` at effort `medium` (Kevin's instruction; set at launch). Floor 6 (about 26.6 kB); 11 findings.

1. P5 fixed in one of three tests: "Saves on its own" and "Activity" still set 8 hours, restored by a lengthening — **low, patched**: both use 2 days.
2. `signInStore.ts:643-644` comment says the gate reads the period directly — **low, deferred as a leftover**: true, but the file is outside this round's scope.
3. `gate.ts` constructor comment still says the settings give the period — **low, patched**.
4. R2 has no page-level test — **low, patched**: the "No answer" browser test mocks `internal_error` first.
5. R1 tested only for `not_signed_in`, and not Reload or a later save clearing the line — **low, rejected**: `access_changed` takes the same mapped branch (unit-tested); Reload and save replace the status as for every other line, unchanged code.
6. The `kept` mark is never cleared, so every later merge read keeps the line — **low, patched**: the kept copy drops the mark.
7. P4 half closed: a later refusal call without a code would accept any — **low, patched**: the helper throws.
8. The held-save test does not save the kept edit — **low, patched**: a second Save sends 6 on the new version.
9. The R1 line inline in the test — **low, patched**: a named constant.
10. `.memlog.md`'s `updated:` not changed — **low, patched**.
11. The spec records no checks and is `in-progress` — **false at commit**: set `done` here; the check totals are in the report to the orchestrator, as for earlier review fixes.
