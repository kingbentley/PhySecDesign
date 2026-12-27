---
ticket: 7
title: 'Story 1.15: pull request 30, review round 1 (a re-read racing a save; an always-false conditional)'
type: 'bugfix'
created: '2026-12-11'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Two findings from the first review round of pull request 30 (story 1.15, SCRUM-139), as the orchestrator's task (2026-12-11) lists them.

1. CodeRabbit, `site-studio/src/admin/SettingsPage.jsx`: a merge re-read (`read({ merge: true })`, run when a dialog over the page closes as the same account) that starts before a group's save but answers after it replaces that group's just-saved values and version with the older ones, since the group is then neither busy nor holding entered values. The server keeps the new values, so the page shows old ones and the next save of the group is refused `settings_changed`. The task asks that a per-group `reload(group)` be covered the same way.
2. Codacy, `site-studio/server/installation/settingsStore.ts:104`: `DEFAULT_STANDARD_USERS_CREATE ? 1 : 0` is an always-false conditional.

**Approach:** Count each group's settled saves; a read records the counts as it starts and does not replace a group whose count has changed since, while every other group is replaced as before. A group holding entered values or busy is still kept whole, the `kept` line after a lost session still shows once, and focus handling is unchanged. `reload(group)` makes the same check. Write the stored default as `Number(DEFAULT_STANDARD_USERS_CREATE)` (a number, 0). Add a browser test in `browser-tests/settings.spec.mjs`: a merge re-read's reply, fetched before the save, held until an Installation save has settled; the saved name and "Saved. …" line stay, the next Installation save succeeds, and Sign-in (changed by another session) is still replaced by the re-read.

Not changed: the six other Codacy annotations, any visible text, the frozen story spec. Nothing pushed; no thread answered.

</frozen-after-approval>

## Implementation Notes

- `site-studio/src/admin/SettingsPage.jsx`: `savedCount`, each group's count of saves answered `saved` (raised in `settle`, so a key save or removal counts too). `read` copies the counts as it starts; a group whose count changed meanwhile keeps its values, version and line, merge or not, unless the read answers a newer version than the one shown (then the read's values replace it, as before). Every other rule of the merge is unchanged: busy or entered groups kept whole, the `kept` line shown once, focus untouched. `reload(group)` makes the same check; it is a defence only, as the group is busy while its reload is on its way, so neither `save` nor `removeKey` sends and the count cannot change. Header and `read` comments say so.
- The Intent's "settled saves" means saves answered `saved`: a refused, stale or unanswered save changes no stored value, so a re-read may replace that group as before.
- `site-studio/server/installation/settingsStore.ts`: `Number(DEFAULT_STANDARD_USERS_CREATE)` in `DEFAULT_ROW`; the constant is `false`, so the row still holds the number 0. Whether Codacy clears the annotation is seen only on the pull request.
- `site-studio/browser-tests/settings.spec.mjs`: "Re-read racing a save". The read after the session-ended dialog is fetched from the server at once (`route.fetch`) and its reply held while an Installation rename is saved; released, Sign-in (changed by another session) takes the read's value with its kept line, Installation keeps the saved name and "Saved. …" line, and the next rename is saved on version + 1.
- Without the fix (original `SettingsPage.jsx`, Chromium), the new test fails: the name field shows the older name. With it, `settings.spec.mjs` passes 21 of 21 in Chromium and in webkit-iphone; `npm run typecheck` passes; `npm test` 1078 of 1078; `npm run test:server` 1461 of 1461 in 88 files; `npm run build` passes.
- Surprise: the first Chromium run with the fix had one failure in the existing Key test (12 passed, 8 did not run); its trace was overwritten by the next run. The file then passed 21 of 21 twice in Chromium and the Key test 4 of 4 on repeat; not explained.
- `sprint-status.yaml` not synced: story 1.15 is past review, and that file is outside this round's scope.

## Review Triage Log

Blind Hunter only (Opus, medium effort). Seven findings:

- `reload`'s check can never run: low, real; kept as the task asks, with a comment saying it is a defence and why it cannot run today.
- A read sent before the save but answered with a newer version (another session's save) would be kept over: medium, real; patched, the save's group is kept only when its version is not older than the read's.
- Spec unfinished and "settled" not matching the code: real; finalized here; the frozen wording is explained in the notes above, not edited.
- Held route can park the test if an earlier step fails: low; rejected: a failing assertion throws at once and the 180 s test timeout ends a missing read; only the first settings GET after the dialog is held, and the mount read had already answered.
- Race tested for one group and one kind of read only: low; rejected: every group and read goes through the same two lines; a non-merge read with a group shown is reached only after a failed load, when no group is drawn to save.
- A `kept` line on a group saved during the read stays: false; a saved answer replaces the status with "Saved. …", which carries no `kept`.
- `settingsStore.ts` change unchecked: low; `npm run test:server` passes 1461 of 1461 and `Number(false)` is 0; the Codacy re-check is seen only on the pull request (noted above).

