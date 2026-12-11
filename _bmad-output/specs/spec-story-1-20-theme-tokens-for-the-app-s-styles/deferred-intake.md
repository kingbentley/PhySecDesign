# Story 1.20: deferred-work intake (frozen 2026-12-11)

Every piece of deferred work found that bears on story 1.20, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it; only limits no later story fixes go to Jira's Epic 12. Numbers are each entry's first line in `_bmad-output/implementation-artifacts/deferred-work.md` (DW, 1,261 lines at `1b92e24`). The dated lines were written at the freeze, 2026-12-11 (D-17): an update line on DW 374 (I1) and a new section "Deferred from: story 1.20 spec, frozen (2026-12-11)" with the hand-offs to stories 1.21, 3.3 and 3.4.

## What was searched

- `deferred-work.md`, all lines: token, theme, colour, color, contrast, stylesheet, `.css`, z-index, layer, backdrop, font-size, focus ring, style, story 3.3, story 3.4, readable, 1.20, 1.21, shared class, canvas, visual, appearance, axe.
- The approved proposal's findings F1 to F4 (section 3.3), which are not in `deferred-work.md`.
- The shared notes folder of this session group: the theme-tokens proposal and PR 28 reports, the shared-component-classes proposal report, story 1.15's whole-story review. None names an open item for story 1.20 beyond those below.
- `accepted-limits.md` (645 lines), searched for stylesheet, contrast, colour and style after review A18: rows 60 (DW 375, 681) and 12 (DW 755) bear on I1 and I4.

## Verdicts

| # | Entry | What it says | Verdict | Where |
|---|---|---|---|---|
| I1 | DW 374 (and its updates 377–385), DW 680; AL row 60 | Under the whole suite's load on this workstation, a stylesheet or script request fails (`net::ERR_NO_BUFFER_SPACE`, `net::ERR_TOO_MANY_RETRIES`) and the page renders without its styles or shows its load failure; owner story 10.1 | **Taken in part**: the computed-style capture fails at once, naming the file, when a same-origin `/assets/*.css` request fails or is answered other than 200 or 304, so a load failure cannot pass or fail as a style difference (D-11). The machine limit itself stays story 10.1's | spec 2 |
| I2 | DW 1148 | The invitation and reset pages lack `loadPage`'s one-time retry, so one failed stylesheet request shows their load failure; owner story 10.1 | **Not this story's**: JavaScript behaviour, no value changes. Affects the capture only as I1 says: a failed load fails the capture visibly and is run again | — |
| I3 | DW 403 | Empty `role="status"`/`role="alert"` regions hidden with `display:none` (My account, invitation, sign-in) may not be announced; owner story 3.4 | **Not this story's**: changing how the regions are hidden changes behaviour, which this story must not. The `display:none` declarations are not values a token holds | — |
| I4 | DW 754; AL row 12 | The prototype header fails axe's colour contrast at three places (`styles.css`, `App.jsx`); owner none named (a prototype accessibility pass) | **Not this story's**: a contrast fix changes colours (story 3.4, through tokens once the prototype is converted). Recorded in D-17's hand-off to story 3.4 | D-17 |
| I5 | DW 1208, 1214, 1220 | Activity page: Export CSV disabled without focus; a refused date's error persists; half-typed dates tested in Chromium only; owner none named | **Not this story's**: behaviour and test coverage, no value | — |
| I6 | Proposal F4 | Teal on pale teal 4.48:1, `--muted` 4.13:1 on white, `#6f7c77` 4.35:1 (borders only) | **Not this story's** (story 3.4 by its Notes); hand-off with the values' new token names | D-17 |
| I7 | Proposal F3 | The prototype's 624 near-duplicate colours | **Not this story's** (story 3.4 and the rebuilding stories, CA-61); the ratchet keeps them from growing | D-9 |
| I8 | Proposal F2 | Shared component classes | **Not this story's**: story 1.21 | — |
| I9 | Proposal F1 | Every page downloads the map workspace; load it on demand | **Not this story's**: Kevin's ruling on the proposal's decision 9 sends it to its own change | — |

Counts: taken 0, taken in part 1 (I1), closed 0, not this story's 8.
