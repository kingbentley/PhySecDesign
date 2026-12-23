# Story 1.15: deferred-work intake (frozen 2026-12-10)

Every piece of deferred work found for story 1.15, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it; only limits no later story fixes go to Jira's Epic 12. Numbers are each entry's first line in `_bmad-output/implementation-artifacts/deferred-work.md` (DW, 1,219 lines at `15bd21a`) or its row in `accepted-limits.md` (AL, 644 lines). When this intake was written, `accepted-limits.md` cited DW line numbers that had since moved (about 15 to 23 lines); they were moved to the current lines on 2026-12-10, after the freeze. The DW numbers here are as the file stood before the freeze's dated lines. Every decision cited was ruled on 2026-12-10 as its option (a), so each verdict holds as written.

## What was searched

- `deferred-work.md` and `accepted-limits.md`, all lines: `1.15`, `Settings`, settings, session period, idle, `IDLE_LIMIT`, 24-hour, invitation life, invitation period, 7 days, public address, installation name, project creation, standard users, map key, Google, provider key, deployment key.
- Every earlier spec folder under `_bmad-output/specs/` (stories 1.2 to 1.14): SPEC non-goals, decisions and limits, deferred intakes, review files, build records and triage logs.
- `epics.md` story 1.15 and its Notes; stories 1.16, 1.17, 1.19, 2.7, 8.14, 9.13 where they name story 1.15.
- The shared notes folder of this session group (61 files). No note names a Jira key or an owner for story 1.15 beyond the items below.

The search was run by a read-only subagent (Sonnet) and checked by this session against the files for the entries that set a verdict (DW 194–199, 294–297, 800–803, 1194–1198; story 1.8's D-3; story 1.14's limit 16 and `activity-secrets.test.ts`).

Counts: **25 items**. **Taken: 12** (I1, I5, I6, I8 to I12, I14, I16, I17, I22), **taken in part: 5** (I2, I3, I7, I18, I21), **closed: 1** (I15), **not this story's: 7** (I4, I13, I19, I20, I23, I24, I25).

## Items

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| I1 | DW 800–803 (story 1.8's D-3; AL 1.8 row 7; story 1.12's I13; story 1.9's intake line 42) | `projectCreate` is administrator only until story 1.15 makes it person only with its setting | story 1.15 | **Taken** (D-7): class `personOnly`, the gate refusing a standard account `administrator_only` while the setting is off | 4 |
| I2 | DW 194–199 (story 1.3's D-4; AL 1.6 row 5; story 1.6 SPEC non-goal and intake row 4) | The idle period cannot be set; it is not paused during an update; an upload does not count as use | 1.15 (the setting), 9.3, 2.9 | **Taken in part** (D-5): the setting; the update pause stays story 9.3's and the upload story 2.9's (limit 5) | 3 |
| I3 | DW 294–297 (story 1.4 spec 3; AL 1.4 row 2, AL 1.2 row 7) | Links start with `http://` when the Worker saw `http://` at set-up; "the story that lets the administrator set or confirm the public address" | unnamed (a public-address or self-hosting story) | **Taken in part** (D-4): an administrator can correct the address in Settings, and an `http://` address other than a loopback one is refused there; set-up behind an HTTPS proxy recording `https://` stays stories 2.21 and 2.22's (I4, limit 14) | 2 |
| I4 | DW 64–66 (story 1.2 spec 2; AL 1.2 row 6) | Behind a TLS-terminating proxy the origin rule refuses set-up and the public address is recorded wrongly | 2.21, 2.22 | **Not this story's**; Settings lets the address be corrected afterwards (I3) | — |
| I5 | story 1.2 SPEC non-goal (99) | Changing the public address in Settings | story 1.15 | **Taken** (D-3, D-4) | 2 |
| I6 | story 1.3 D-1, V-11, OQ-1; its spec 1 test row "Public address changed, identifier unchanged" | The session cookie's identifier survives a change of public address | story 1.15 (the change) | **Taken**: the identifier lives in `signin_identity`, not the address; spec 2 adds a store test that changes the address through Settings and finds the identifier and a live session unchanged | 2 |
| I7 | story 1.3 code review (194) | A signed-out re-read ignores a changed installation name; "the name cannot change in story 1.3" | none | **Taken in part**: every session read answers the stored name, so the next read shows the new one (spec 6's browser test); a page left open shows the old name until its next read (limit 3) | 6 |
| I8 | story 1.4 SPEC non-goal (107) | The administrator changing the invitation period | story 1.15 | **Taken** (D-6) | 3 |
| I9 | story 1.5 SPEC intent (33) and non-goal (145); its spec 1 triage row 6 | Settings secrets under the same deployment key | story 1.15 | **Taken** (D-9): the map key encrypted through `KeyGuard` with its own associated data | 5 |
| I10 | story 1.6 SPEC non-goal (151) | The administrator setting the idle period | story 1.15 | **Taken** with I2 | 3 |
| I11 | story 1.6 criterion 18 (`session-store.test.ts` 191 pins `IDLE_LIMIT_MS`) | A configurable period must not break the pinned constant | none | **Taken**: `IDLE_LIMIT_MS` stays as the default an installation with no saved period uses; the test still holds, and spec 3 adds the configured cases | 3 |
| I12 | story 1.7 SPEC intent (33) and non-goal (89) | Creation by standard users and its setting | story 1.15 | **Taken** (D-7, D-8) | 3, 4 |
| I13 | AL 1.7 row 7 (story 1.7's D-13) | Project creation has no rate limit beyond the administrator role | none | **Not this story's**: no criterion asks for a rate limit; the widening to standard users is recorded as limit 13 | — |
| I14 | story 1.8 D-11 (`canCreate` true for administrators only; "story 1.15 changes it") | The list read's `canCreate` | story 1.15 | **Taken** (D-7): `canCreate` answers the gate's own rule | 4 |
| I15 | story 1.9 intake (42); AL 1.9 row 10 | A demoted administrator loses creation on the next request | none | **Closed**: still true while the setting is off; with it on a demoted administrator keeps creation as any standard user does, by D-7's one rule; no change needed | 4 |
| I16 | story 1.14 limit 16, non-goal, intake I19, D-20 | Settings events are not yet logged; each later story adds its kinds through `append` | story 1.15 | **Taken** (D-11): `setting_changed` and `setting_secret_changed` in a new Settings group, written in each save's step | 1, 2, 3, 5 |
| I17 | story 1.14 spec 3b triage (143); its spec report (139) | `project_created`'s Administrative change mark follows the admitted route's class, which changes when creation opens to standard users | story 1.15 | **Taken** (D-11): the mark follows the creator's role | 4 |
| I18 | DW 1194–1198 (story 1.14 whole-story review #10) | `activity-secrets.test.ts` classifies tables, not columns; `settings` is listed as holding no secret | story 1.19 (columns) | **Taken in part**: D-1 keeps the map key out of `settings` in its own table, which spec 5 classifies as secret-bearing, so the test searches it; the column rework stays 1.19's | 5 |
| I19 | DW 1156–1159 (story 1.14 spec frozen) | The `activity` read is untested with tokens | story 1.19 | **Not this story's**; D-17 adds the settings routes to the same hand-off (limit 10) | — |
| I20 | DW 298–301, 307–309, 318, 337–342, 360–369, 385–387 | Deployment key: simultaneous deploys, self-hosted environment variable, the update workflow, the spaced-name put, two first encryptions | 9.3, 9.12, 2.23, 1.18 | **Not this story's**: this story inherits `KeyGuard`'s behaviour unchanged (limit 9) | — |
| I21 | AL 1.6 row 1 | Reading an open view for 24 hours without acting signs you out | none (accepted) | **Taken in part**: still true at the configured period, which can be as short as 15 minutes; restated as limit 4 | 3 |
| I22 | AL 1.4 row 1 | "The secret is single-use and expires after 7 days" | none (accepted) | **Taken**: the invitation now expires after the configured life (spec 3); the accepted limit's reasoning is unchanged; D-17's dated line updates its wording | 3 |
| I23 | AL 509 (`design-qa.md` 48, 95, 248, 281) | Google Maps never verified with live credentials | none | **Not this story's**: the key is only stored here; delivery and use are story 2.7's | — |
| I24 | epics story 1.15 Notes | Two-step required for everyone (1.16), Email group (1.17), key delivery and removing the per-session dialog (2.7), Limits group (8.14), GitHub token (9.13) | each story | **Not this story's**; D-1's tables leave room for each (1.16 adds a Sign-in value, 9.13 a secret) | — |
| I25 | story 1.14 limit 14, epics Epic 8 | Settings in the installation's backups | Epic 8 | **Not this story's** (limit 11) | — |

## Dated lines (written at the freeze, 2026-12-10)

The draft wrote nothing to `deferred-work.md` (its brief kept changes inside the spec folder). At the freeze, on the orchestrator's instruction, the lines below were written to `deferred-work.md` and `accepted-limits.md` (the DW numbers above are as `deferred-work.md` stood before them, at 1,219 lines; the update lines sit inside their entries, so entries after DW 199 now start up to five lines later, and the file has 1,261 lines):

- Update lines on DW 800 (I1), 194 (I2), 294 (I3), 1194 (I18), 1156 (I19): "update (‹date›, story 1.15 spec, frozen, deferred-intake.md row I‹n›): ‹verdict›"; and in `accepted-limits.md`, AL 1.4 row 1's "7 days" becomes "the invitation life set in Settings (7 days by default)" (I22).
- A new section "Deferred from: story 1.15 spec, frozen (‹date›)" with D-17's lines: story 1.19 (settings routes refuse tokens), story 2.7 (reads the map key through `SettingsStore`), story 4.2 (its restore leaves settings unchanged), Epic 8 (settings and the secret's ciphertext in backups, still encrypted), story 9.13 (the GitHub token in `settings_secrets`), story 1.16 (its value joins the Sign-in group's version), story 1.17 (the Email group and emailed links use the stored public address).
