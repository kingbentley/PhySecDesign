## Order and validation

**Checks run on draft 0.7.**

| Check | Result |
| --- | --- |
| Every FR, NFR and SM appears in at least one story | Pass, by script. This shows each is named, not that each Check is fully met. |
| Every architecture decision and experiment is cited | Pass, by script. |
| Every story has a user-story sentence, a Covers line, grouped criteria and at most one Notes line | Pass, by script. |
| No criterion names a later story | Pass, by script. |
| No criterion silently needs a later story | Revised after the second review found 14 that did. A script cannot check this; only another independent read can. |
| Every choice ID on a criterion is listed, and every listed choice is on at least one criterion | Pass, by script. |
| Starter template | Not applicable. The architecture names none; story 1.1 sets up the project around the existing prototype. |
| Epics deliver user value | Pass for Epics 1 to 9 and 11. Epic 10 is a verification milestone and Epic 12 holds fixes; both are kept deliberately. |
| Repeated changes to the same files across epics | Considered. Epics 4 to 7 all extend the device record and the plan workspace. They are kept separate because each ends in a different demonstrable outcome. |

## Requirement coverage

Generated from each story's Covers line. Where a requirement is split, the first story listed delivers its base and the later ones complete it.

{{COVERAGE}}

**Experiments**

{{EXPERIMENTS}}

**Architecture decisions**

{{ADS}}

## Values and readings

**Values nobody specified ({{N_VALUE}}).**

{{T_VALUE}}

**Readings of a source ({{N_READING}}).**

{{T_READING}}

## Numbering changes from draft 0.6

Stories that were split, added or moved down by a split. A story not listed kept its number.

{{RENUMBER}}

## Revision history

- **Draft 0.1** covered FR-1–65 for a Cloudflare-only server opened by links. It is kept beside this file as `epics-draft-0.1-pre-amendment-1.2.md.txt`.
- **Draft 0.2** was rewritten for final PRD 1.2.
- **Draft 0.3** applied the first readiness check.
- **Draft 0.4** followed architecture 3.0 and the experiments run on 2026-11-18.
- **Draft 0.5** settled the epic order with Kevin and moved the self-hosted image into Epic 2.
- **Draft 0.6** applied the first independent review: user-story sentences and Notes lines throughout, criteria moved to the stories that can test them, missing parts of requirements added, edge-case handling added.
- **Draft 0.7** applies the second independent review and Kevin's twelve decisions: contradictions between stories removed, hidden dependencies fixed, the update path on Cloudflare corrected, criteria grouped under five labels, large stories split and renumbered, and the choices reduced to those that are really open, each with an ID.
- **Draft 0.7, revised 2026-11-19 for the review of Epic 1:** an adversarial review of Epic 1 ([review of Epic 1](review-epic-1.md), 21 findings) was applied in full on Kevin's instruction. Sign-in, set-up, two-step verification, sessions, reset and recovery, the activity log, email and tokens were tightened; standing rule 2 gained token and account management as person-only routes; standing rules 13 and 14 were added; and CA-13 was widened and CA-43 to CA-58 added, each Claude's recommendation accepted on Kevin's instruction.
- **Draft 0.7, revised 2026-11-20 for browser tests:** through `bmad-correct-course` Kevin approved automated browser tests with Playwright (architecture K24): standing rule 15, the definition of done, and evidence in story 1.2 that sets them up.
- **Draft 0.7, revised 2026-12-10 for theme tokens:** through `bmad-correct-course` Kevin approved shared theme tokens (architecture K25): story 1.10f, standing rule 16, and Notes in story 3.2 and story 3.3.
- **Draft 0.7, revised 2026-12-11 for shared classes and components:** through `bmad-correct-course` Kevin approved shared classes and stateless shared components (architecture K26): story 1.10g, standing rule 17, and Notes in story 1.10f and story 3.1a to story 3.6.
- **Draft 0.7, revised 2026-12-23 for fixes from review:** through `bmad-correct-course` Kevin approved Epic 12 (story 12.1 and story 12.2), a new rule for zone targets (CB-15), and criteria in thirteen planned stories.
