# Story 1.16: deferred intake (frozen 2026-12-14)

`_bmad-output/implementation-artifacts/deferred-work.md` at `2efc27f` was searched for "1.16", "story 1.16", "two-step", "required" and for entries with no owner ("none named", or no `owner:` line). Line numbers are that file's. At the freeze (2026-12-14, on the orchestrator's instruction) the dated lines below were written to it under "Deferred from: story 1.16 spec (2026-12-14)".

## Items that name story 1.16

| Row | Item | Verdict |
|---|---|---|
| 1254 | Story 1.15's hand-off: "require two-step verification for everyone" joins Settings' Sign-in group as a column of `installation_settings` under the Sign-in version, logged as `setting_changed` (from and to), with its control on the Sign-in form | **Taken**: spec 1 (column, reader), spec 2 (save, entry), spec 3 (control). D-2, D-11. |

The planning notes that name story 1.16 (epics lines 378, 559, 674: "requirement for everyone (story 1.16)") are this story's scope, not deferred rows.

## Unowned or open items this story may take

| Row | Item | Verdict |
|---|---|---|
| 1050 | The offer's own set-up can lose valid recovery codes when a requirement arrives during it (`main.jsx` drops the offer on confinement) | **Taken** by spec 4 (D-15): the setting makes the race reachable by any administrator's save. |
| 1000 | Story 1.11's routes untested with tokens; story 1.19 decides whether a token of a set-up-only account is refused | **Handed on** to story 1.19, extended (D-7): proposed update "the requirement now also comes from the installation's setting; use the exported fragment". |
| 1229 | Story 1.15's settings routes untested with tokens | **Not taken**: no new route; `settingsSignIn`'s new field is covered by the same line. |
| 1200 | `activity-secrets.test.ts` classifies tables, not columns | **Not taken**: the new column holds a boolean; story 1.19 owns the column classification. |
| 1368 | Repeated looks outside story 1.21's list stay on their screens | **Not taken**: spec 3 adds a checkbox like the creation one, using `ui-choice ui-focus-ring`; nothing repeats newly. |
| 1385 | `expectSharedClasses` does not check button-styled links | **Not taken**: this story adds no button-styled link. |
| 1410 | `site-studio/AGENTS.md` "Shared parts" wording | **Not taken**: this story does not edit `AGENTS.md`. |
| 1420 | `expectSharedClasses` does not judge `PanelDialog`'s backdrop | **Not taken**: this story does not change `shared-classes.mjs`. |
| 1375 | Late copy result in the invite and reset link panels | **Not taken**: neither panel changes. |
| 675 | A sign-in for another account bound to a rotated cookie still completes | **Not taken**: sign-in is unchanged by this story. |
| 695 | Password-change ticket stored raw | **Not taken**: not on this story's path. |
| 1209, 1215, 1221 | Activity page accessibility items | **Not taken**: Activity's page is unchanged. |
| 1142 | Story 1.13's deployed run does not show two-step on Cloudflare | **Not taken**: owned by story 10.6. |
| other "none named" rows (635, 641, 649, 681, 707, 715, 721, 755, 763, 771) | Pending input, CI, notices, prototype header, Codacy, account dialogs on the project page | **Not taken**: none touches the requirement, Settings, Users or the invitation page. |

## Proposed dated lines (for the orchestrator at the freeze)

1. Row 1254: "update (‹date›, story 1.16 spec, frozen): taken by specs 1, 2 and 3 (D-2, D-11)."
2. Row 1050: "update (‹date›, story 1.16 spec, frozen): taken by spec 4 (D-15). Owner: story 1.16."
3. Row 1000: "update (‹date›, story 1.16 spec, frozen; D-7): the requirement also comes from the installation's setting `require_two_step`; story 1.19 refuses a token of an account owing set-up by either source, on every route and on the MCP endpoint (Epic 11), using the fragment spec 1 exports."
4. New, for `accepted-limits.md` after the story is done: limits 1, 2, 3, 5, 6 and 7 of `decisions.md` (post-proof-of-concept), if ruled. Limit 7 was accepted by the product owner on 2026-12-16, after the freeze.
