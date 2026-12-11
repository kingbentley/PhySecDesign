# Story 1.20: token map (frozen 2026-12-11)

The token file's contents and, for every value in the 13 Epic 1 stylesheets, the token it takes or the reason it stays literal. Builds to D-1 to D-7. Read at `1b92e24` (`develop`, story 1.15 merged) by a script over each file's declarations, comments removed. Line numbers are where each declaration ends in the file as stored in git; the files hold one rule per line, so it is the rule's line. Builders re-read the line before editing: selector, property and value identify the declaration, the line only finds it. Rows marked (D-2) follow Kevin's ruling on D-2 (option (a), 2026-12-11).

## 1. The token file, `site-studio/src/theme/tokens.css`

Written exactly as below. 38 colours, 5 shadows, 6 radii, 7 type sizes, 3 focus values, 3 targets and 6 layers (68 tokens), then the prototype's five variables. No spacing token (CA-59).

```css
/* Theme tokens (story 1.20, architecture K25, standing rule 16). Every value is one the app used
   before this file existed; near-duplicates stay apart until story 3.4 merges them. Defined on
   ::backdrop too, so a dialog's backdrop sees them in browsers that do not pass :root's custom
   properties to ::backdrop. */
:root,
::backdrop {
  /* Surfaces and page */
  --color-surface: #ffffff;
  --color-page: #fafbf9;
  --color-surface-sunken: #f6f8f6;
  --color-backdrop-solid: #eef3f1;
  --color-backdrop: #17231f66;
  --color-backdrop-alt: #17312665; /* the Settings dialog's backdrop (D-2) */
  /* Text */
  --color-text: #17231f;
  --color-text-lead: #26322e;
  --color-text-secondary: #36413d;
  --color-text-muted: #4f5b57;
  /* Borders */
  --color-border: #d9e0db;
  --color-border-subtle: #e1e6e3;
  --color-control-border: #6f7c77;
  --color-control-border-alt: #6b7671;
  /* Accent (teal) */
  --color-accent: #007e73;
  --color-accent-hover: #006c63;
  --color-accent-text: #005a52;
  --color-accent-text-strong: #004d46;
  --color-accent-soft: #eaf6f1;
  --color-accent-softer: #f3faf8;
  --color-accent-tint: #e5f3ef; /* the account menu's hover; the prototype's --mint (D-2) */
  --color-accent-panel: #f2f8f5;
  --color-accent-border-soft: #89bdb1;
  --color-accent-border-softer: #9cc9c0;
  /* Status: success, danger, warning */
  --color-success-text: #14532d;
  --color-success-soft: #ecf7ef;
  --color-danger-text: #8a1c12;
  --color-danger: #b42318;
  --color-danger-hover: #912018;
  --color-danger-strong: #6b1d14;
  --color-danger-text-alt: #9a2b1f;
  --color-danger-soft: #fff5f4;
  --color-danger-soft-alt: #fdf1ef;
  --color-warning-text: #5c4000;
  --color-warning-text-alt: #7a4d00;
  --color-warning: #8a5a00;
  --color-warning-border: #6a4a00;
  --color-warning-soft: #fff8eb;
  /* Shadows */
  --shadow-dialog: 0 18px 48px #183c2240;
  --shadow-dialog-alt: 0 24px 80px #102f2438; /* the Settings dialog (D-2) */
  --shadow-card: 0 10px 30px #183c2224;
  --shadow-menu: 0 10px 30px #183c2230;
  --shadow-toast: 0 6px 20px rgba(23,35,31,.18);
  /* Radii */
  --radius-sm: 6px;
  --radius: 8px;
  --radius-md: 10px;
  --radius-lg: 12px;
  --radius-xl: 14px;
  --radius-pill: 999px;
  /* Type sizes (UX section 10, plus headings) */
  --text-xs: 12px;
  --text-sm: 13px;
  --text-base: 14px;
  --text-field: 16px;
  --text-h3: 18px;
  --text-h2: 22px;
  --text-h1: 28px;
  /* Focus ring */
  --focus-ring: 2px solid var(--color-accent);
  --focus-offset: 2px;
  --focus-offset-wide: 4px;
  /* Targets (UX section 10) */
  --target-field: 44px;
  --target-desktop: 32px;
  --target-dense: 24px;
  /* Layers */
  --layer-notice: 760;
  --layer-header: 800;
  --layer-menu: 1200;
  --layer-dialog: 4000;
  --layer-modal: 4900;
  --layer-session: 5000;
  /* The prototype's variables, moved from styles.css with their values (D-6). --muted keeps a
     value no Epic 1 token has, for story 3.4 to merge. */
  --teal: var(--color-accent);
  --deep: var(--color-accent-hover);
  --mint: var(--color-accent-tint); /* if D-2 is ruled (b) or (c): --mint: #e5f3ef */
  --line: var(--color-border-subtle);
  --muted: #71807d;
}
```

`--text-field` and `--target-dense` have no use in the Epic 1 stylesheets (D-4, D-5); they are defined for the field shell and the dense table actions of later stories.

## 2. Colours, by value (D-3)

Every colour literal takes the token of its value, wherever it is used: `#ffffff` as button text takes `--color-surface`. 451 literals in 13 files: 444 below (declarations other than `box-shadow`, including the fallback `#007e73` in `account-menu.css` 40, which section 4 removes with its `var()`), and 7 inside the 7 `box-shadow` declarations of section 3. "As" groups properties: border includes `border-color` and the sides, background includes `background-color`. `#17312665` is the one value here not in CA-59's list (D-2). The 45 `#007e73` in focus outlines and the fallback go with their whole `outline` value (section 4 and 5), not by this table.

| Value | Token | Uses | As | Files |
|---|---|---:|---|---:|
| `#ffffff` (written `#fff` in every use) | `--color-surface` | 55 | background 45, color 10 | 13 |
| `#fafbf9` | `--color-page` | 3 | background 3 | 3 |
| `#f6f8f6` | `--color-surface-sunken` | 6 | background 6 | 3 |
| `#eef3f1` | `--color-backdrop-solid` | 4 | background 4 | 2 |
| `#17231f66` | `--color-backdrop` | 2 | background 2 | 2 |
| `#17231f` | `--color-text` | 45 | color 45 | 13 |
| `#26322e` | `--color-text-lead` | 18 | color 18 | 3 |
| `#36413d` | `--color-text-secondary` | 15 | color 15 | 8 |
| `#4f5b57` | `--color-text-muted` | 16 | color 13, border 3 | 8 |
| `#d9e0db` | `--color-border` | 25 | border 25 | 11 |
| `#e1e6e3` | `--color-border-subtle` | 2 | border 2 | 2 |
| `#6f7c77` | `--color-control-border` | 9 | border 9 | 6 |
| `#6b7671` | `--color-control-border-alt` | 5 | border 5 | 3 |
| `#007e73` | `--color-accent` | 80 | outline 46, border 13, background 9, color 9, accent-color 3 | 13 |
| `#006c63` | `--color-accent-hover` | 14 | background 13, color 1 | 7 |
| `#005a52` | `--color-accent-text` | 15 | color 14, border 1 | 8 |
| `#004d46` | `--color-accent-text-strong` | 8 | color 8 | 4 |
| `#eaf6f1` | `--color-accent-soft` | 19 | background 19 | 10 |
| `#f3faf8` | `--color-accent-softer` | 3 | background 3 | 3 |
| `#f2f8f5` | `--color-accent-panel` | 2 | background 2 | 1 |
| `#89bdb1` | `--color-accent-border-soft` | 1 | border 1 | 1 |
| `#9cc9c0` | `--color-accent-border-softer` | 1 | border 1 | 1 |
| `#14532d` | `--color-success-text` | 13 | color 10, border 3 | 3 |
| `#ecf7ef` | `--color-success-soft` | 3 | background 3 | 2 |
| `#8a1c12` | `--color-danger-text` | 28 | color 22, border 6 | 11 |
| `#b42318` | `--color-danger` | 19 | border 13, color 5, background 1 | 6 |
| `#912018` | `--color-danger-hover` | 1 | background 1 | 1 |
| `#6b1d14` | `--color-danger-strong` | 3 | color 2, border 1 | 1 |
| `#9a2b1f` | `--color-danger-text-alt` | 1 | color 1 | 1 |
| `#fff5f4` | `--color-danger-soft` | 7 | background 7 | 6 |
| `#fdf1ef` | `--color-danger-soft-alt` | 2 | background 2 | 2 |
| `#5c4000` | `--color-warning-text` | 4 | color 4 | 3 |
| `#7a4d00` | `--color-warning-text-alt` | 1 | color 1 | 1 |
| `#8a5a00` | `--color-warning` | 3 | border 2, color 1 | 2 |
| `#6a4a00` | `--color-warning-border` | 4 | border 4 | 3 |
| `#fff8eb` | `--color-warning-soft` | 6 | background 6 | 5 |
| `#17312665` | `--color-backdrop-alt` | 1 | background 1 | 1 |

## 3. Shadows (D-1, D-2)

Each `box-shadow` value is replaced whole by its token.

| Value | Token | Uses | Where |
|---|---|---:|---|
| `0 18px 48px #183c2240` | `--shadow-dialog` | 2 | `account.css` `.my-account-panel`, `invitation.css` `.invite-panel` |
| `0 10px 30px #183c2224` | `--shadow-card` | 2 | `signin.css` `.signin-dialog`, `twoStepRequired.css` `.two-step-modal` |
| `0 10px 30px #183c2230` | `--shadow-menu` | 1 | `account-menu.css` `.account-panel` |
| `0 6px 20px rgba(23,35,31,.18)` | `--shadow-toast` | 1 | `resetNotice.css` `.reset-notice` |
| `0 24px 80px #102f2438` | `--shadow-dialog-alt` (D-2) | 1 | `settings.css` `.settings-dialog` |

## 4. The account menu's `var()` uses (D-6)

`account-menu.css` is the one Epic 1 stylesheet that uses the prototype's variables (14 uses). Each becomes the role token, so no converted stylesheet uses a prototype variable afterwards:

| Now | Becomes | Lines |
|---|---|---|
| `var(--line)` | `var(--color-border-subtle)` | 3, 13, 17 |
| `var(--mint)` | `var(--color-accent-tint)` (D-2) | 4, 14, 19, 23 |
| `var(--teal)` in `border-color` and `color` | `var(--color-accent)` | 5, 6, 18, 23 |
| `outline:2px solid var(--teal)` | `outline:var(--focus-ring)` | 8, 20 |
| `outline:2px solid var(--teal,#007e73)` | `outline:var(--focus-ring)`, the fallback removed | 40 |

## 5. Radii, type sizes, focus, targets and layers (D-4, D-5)

340 declarations, one row each. The rules that produced the table:

- Radii take the scale token of their value; the radius tokens name a scale, not roles (76 rows).
- `12px`, `13px` and `14px` text take `--text-xs`, `--text-sm` and `--text-base`, UX section 10's desktop sizes (43 rows). `18px`, `22px` and `28px` take `--text-h3`, `--text-h2` and `--text-h1` only on a selector that is always a heading of that level (10 rows). Every other type size stays literal (71 rows: 15, 16, 17, 19, 20, 21, 24 and 26 px, 22 px on the two brand lines, and 18 px on `.two-step-heading`, which the markup renders at levels 1 to 4: `TwoStepOffer.jsx` 34, `TwoStepRequiredDialog.jsx` 147 and 247, `MyAccount.jsx` 960 and 970).
- Every `outline` other than `none` is a focus ring and takes `--focus-ring` (48 rows); offsets of 2 px and 4 px take `--focus-offset` and `--focus-offset-wide` (47); the 3 px offset of the sign-out warning heading stays literal, story 1.21's listed exception (1).
- `min-height:32px` outside a narrow-screen query takes `--target-desktop` (8); `min-height:44px` inside a `max-width` query takes `--target-field` (13); other 24, 32 and 44 px sizes stay literal (16).
- The seven `z-index` declarations take their layer (7).

`outline:none` (20), spacing, font weights, line heights and widths are not listed: they stay as written.

| File | Line | Context | Selector | Property | Now | Becomes | Why |
|---|---:|---|---|---|---|---|---|
| `admin/administration.css` | 7 | — | `.administration-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 9 | — | `.administration-header .brand` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 11 | — | `.administration-main h1` | font-size | `28px` | `var(--text-h1)` | page h1 |
| `admin/administration.css` | 16 | — | `.administration-nav a` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 19 | — | `.administration-nav a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 19 | — | `.administration-nav a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 22 | — | `.administration-section h2` | font-size | `21px` | `21px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 24 | — | `.administration-section h2:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 24 | — | `.administration-section h2:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 28 | — | `.administration-standard p` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 30 | — | `.users-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 30 | — | `.users-button` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 34 | — | `.users-button:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 34 | — | `.users-button:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 45 | — | `.users-scroll` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/administration.css` | 46 | — | `.users-scroll:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 46 | — | `.users-scroll:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 47 | — | `.users-table` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 50 | — | `.users-table thead th` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `admin/administration.css` | 57 | — | `.users-table a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 57 | — | `.users-table a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 60 | — | `.users-chip` | min-height | `24px` | `24px` | literal: not a target role (D-4) |
| `admin/administration.css` | 60 | — | `.users-chip` | border-radius | `999px` | `var(--radius-pill)` | radius scale by value (D-4) |
| `admin/administration.css` | 60 | — | `.users-chip` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `admin/administration.css` | 73 | — | `.users-capped` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 79 | — | `.users-links h3` | font-size | `18px` | `var(--text-h3)` | h3-level heading |
| `admin/administration.css` | 83 | — | `.users-links-status:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 83 | — | `.users-links-status:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 86 | — | `.users-links-table tbody th` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 90 |  (max-width:720px) | `.users-links-cancel` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/administration.css` | 97 | — | `.user-detail h2` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 99 | — | `.user-detail h2:focus-visible,.user-detail h4:focus-visible,.user-detail [role=status]:focus-visible,.user-detail [role=alert]:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 99 | — | `.user-detail h2:focus-visible,.user-detail h4:focus-visible,.user-detail [role=status]:focus-visible,.user-detail [role=alert]:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 102 | — | `.user-detail-back a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 102 | — | `.user-detail-back a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 103 | — | `.user-detail-missing` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 109 | — | `.user-detail-section` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/administration.css` | 110 | — | `.user-detail-section h3` | font-size | `17px` | `17px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 112 | — | `.user-detail-row input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 113 | — | `.user-detail-row input:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 113 | — | `.user-detail-row input:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 118 | — | `.user-detail-step` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 119 | — | `.user-detail-step h4` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 131 | — | `.user-detail-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 134 | — | `.reset-link-panel` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 135 | — | `.reset-link-panel h4` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 137 | — | `.reset-link-field` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 137 | — | `.reset-link-field` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 138 | — | `.reset-link-field:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 138 | — | `.reset-link-field:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 152 | — | `.projects-admin-status p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 155 | — | `.projects-admin-status:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 155 | — | `.projects-admin-status:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 159 | — | `.projects-admin-back a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 159 | — | `.projects-admin-back a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 166 | — | `.project-members h3` | font-size | `18px` | `var(--text-h3)` | h3-level heading |
| `admin/administration.css` | 168 | — | `.project-members h3:focus-visible,.project-members-status:focus-visible,.project-members-standard:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 168 | — | `.project-members h3:focus-visible,.project-members-status:focus-visible,.project-members-standard:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 171 | — | `.project-members-open a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 171 | — | `.project-members-open a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 173 | — | `.project-members-missing` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 175 | — | `.project-members-status p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 179 | — | `.project-members-table tbody th` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/administration.css` | 185 | — | `.project-members-step h4:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 185 | — | `.project-members-step h4:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/administration.css` | 191 | — | `.project-members-field select` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/administration.css` | 192 | — | `.project-members-field select:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/administration.css` | 192 | — | `.project-members-field select:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/administration.css` | 201 | (max-width:850px) | `.project-members-action,.project-members-field select,.project-members-open a,.project-members-roles label` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/administration.css` | 204 | (max-width:850px) | `.administration-main h1` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `admin/administration.css` | 207 | (max-width:850px) | `.administration-nav a,.users-button,.users-table a,.user-detail-row input,.reset-link-field,.projects-admin-back a` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/administration.css` | 211 | (max-width:500px) | `.administration-header .brand` | font-size | `21px` | `21px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 6 | — | `.my-account-backdrop` | z-index | `4000` | `var(--layer-dialog)` | layer |
| `account/account.css` | 7 | — | `.my-account-panel` | border-radius | `14px` | `var(--radius-xl)` | radius scale by value (D-4) |
| `account/account.css` | 7 | — | `.my-account-panel` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 9 | — | `.my-account-header h2` | font-size | `22px` | `var(--text-h2)` | h2 heading |
| `account/account.css` | 10 | — | `.my-account-close` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `account/account.css` | 10 | — | `.my-account-close` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 10 | — | `.my-account-close` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 21 | — | `.account-status:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account/account.css` | 21 | — | `.account-status:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `account/account.css` | 27 | — | `.account-rule-state` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account/account.css` | 30 | — | `.account-session` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 33 | — | `.account-chip` | min-height | `24px` | `24px` | literal: not a target role (D-4) |
| `account/account.css` | 33 | — | `.account-chip` | border-radius | `999px` | `var(--radius-pill)` | radius scale by value (D-4) |
| `account/account.css` | 33 | — | `.account-chip` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account/account.css` | 37 | — | `.account-unsaved` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account/account.css` | 43 | — | `.two-step-section-heading` | font-size | `18px` | `var(--text-h3)` | h3-level heading |
| `account/account.css` | 47 | — | `.two-step-chip` | border-radius | `999px` | `var(--radius-pill)` | radius scale by value (D-4) |
| `account/account.css` | 47 | — | `.two-step-chip` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account/account.css` | 51 | — | `.two-step-notice` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 55 | — | `.two-step-heading` | font-size | `18px` | `18px` | literal: rendered at heading levels 1 to 4 (review A9) |
| `account/account.css` | 60 | — | `.two-step-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 60 | — | `.two-step-field input` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 62 | — | `.two-step-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account/account.css` | 63 | — | `.two-step-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account/account.css` | 64 | — | `.two-step-alert` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 67 | — | `.two-step-button` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `account/account.css` | 67 | — | `.two-step-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 67 | — | `.two-step-button` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 70 | — | `.two-step-secondary` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `account/account.css` | 70 | — | `.two-step-secondary` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 70 | — | `.two-step-secondary` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 72 | — | `.two-step-qr` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 73 | — | `.two-step-key` | font-size | `17px` | `17px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 74 | — | `.two-step-codes` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account/account.css` | 74 | — | `.two-step-codes` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `account/account.css` | 80 | — | `.two-step-heading:focus-visible,.two-step-section-heading:focus-visible,.my-account-header h2:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account/account.css` | 80 | — | `.two-step-heading:focus-visible,.two-step-section-heading:focus-visible,.my-account-header h2:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `account/account.css` | 81 | — | `.my-account-panel input:focus-visible,.my-account-panel button:focus-visible,.two-step-step input:focus-visible,.two-step-step button:focus-visible,.two-step-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account/account.css` | 81 | — | `.my-account-panel input:focus-visible,.my-account-panel button:focus-visible,.two-step-step input:focus-visible,.two-step-step button:focus-visible,.two-step-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/invitation.css` | 5 | — | `.invite-backdrop` | z-index | `4000` | `var(--layer-dialog)` | layer |
| `admin/invitation.css` | 6 | — | `.invite-panel` | border-radius | `14px` | `var(--radius-xl)` | radius scale by value (D-4) |
| `admin/invitation.css` | 6 | — | `.invite-panel` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 8 | — | `.invite-header h2` | font-size | `22px` | `var(--text-h2)` | h2 heading |
| `admin/invitation.css` | 9 | — | `.invite-close` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 9 | — | `.invite-close` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/invitation.css` | 14 | — | `.invite-field input,.invite-link` | height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/invitation.css` | 14 | — | `.invite-field input,.invite-link` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 14 | — | `.invite-field input,.invite-link` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 18 | — | `.invite-radio` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 20 | — | `.invite-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/invitation.css` | 21 | — | `.invite-alert` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 23 | — | `.invite-button` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/invitation.css` | 23 | — | `.invite-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 23 | — | `.invite-button` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 26 | — | `.invite-secondary` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/invitation.css` | 26 | — | `.invite-secondary` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 26 | — | `.invite-secondary` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 27 | — | `.invite-result-heading` | font-size | `17px` | `17px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 29 | — | `.invite-result-heading:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/invitation.css` | 29 | — | `.invite-result-heading:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/invitation.css` | 30 | — | `.invite-link` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 36 | — | `.invite-panel input:focus-visible,.invite-panel button:focus-visible,.invite-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/invitation.css` | 36 | — | `.invite-panel input:focus-visible,.invite-panel button:focus-visible,.invite-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/invitation.css` | 42 | — | `.invite-projects:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/invitation.css` | 42 | — | `.invite-projects:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/invitation.css` | 43 | — | `.invite-hint,.invite-projects-note` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/invitation.css` | 45 | — | `.invite-project` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 49 |  (max-width:850px) | `.invite-close,.invite-radio` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/invitation.css` | 59 | — | `.invitation-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 60 | — | `.invitation-brand` | font-size | `22px` | `22px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 61 | — | `.invitation-card` | border-radius | `14px` | `var(--radius-xl)` | radius scale by value (D-4) |
| `admin/invitation.css` | 62 | — | `.invitation-card h1` | font-size | `26px` | `26px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 64 | — | `.invitation-card h1:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/invitation.css` | 64 | — | `.invitation-card h1:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/invitation.css` | 70 | — | `.invitation-notice` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 74 | — | `.invitation-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 74 | — | `.invitation-field input` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 76 | — | `.invitation-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/invitation.css` | 81 | — | `.invitation-rule-state` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/invitation.css` | 83 | — | `.invitation-alert` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 85 | — | `.invitation-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 85 | — | `.invitation-button` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 88 | — | `.invitation-retry` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/invitation.css` | 88 | — | `.invitation-retry` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/invitation.css` | 88 | — | `.invitation-retry` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/invitation.css` | 89 | — | `.invitation-page input:focus-visible,.invitation-page button:focus-visible,.invitation-page a:focus-visible,.invitation-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/invitation.css` | 89 | — | `.invitation-page input:focus-visible,.invitation-page button:focus-visible,.invitation-page a:focus-visible,.invitation-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `account-menu.css` | 3 | — | `.account-trigger` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `account-menu.css` | 3 | — | `.account-trigger` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `account-menu.css` | 3 | — | `.account-trigger` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 8 | — | `.account-trigger:focus-visible,.account-signout:focus-visible` | outline | `2px solid var(--teal)` | `var(--focus-ring)` | focus ring |
| `account-menu.css` | 8 | — | `.account-trigger:focus-visible,.account-signout:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `account-menu.css` | 9 | — | `.account-panel` | z-index | `1200` | `var(--layer-menu)` | layer |
| `account-menu.css` | 9 | — | `.account-panel` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `account-menu.css` | 10 | — | `.account-caption` | font-size | `12px` | `var(--text-xs)` | small caption |
| `account-menu.css` | 11 | — | `.account-full-name` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account-menu.css` | 12 | — | `.account-error` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account-menu.css` | 12 | — | `.account-error` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 13 | — | `.account-signout` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `account-menu.css` | 13 | — | `.account-signout` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `account-menu.css` | 13 | — | `.account-signout` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 17 | — | `.account-item` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `account-menu.css` | 17 | — | `.account-item` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `account-menu.css` | 17 | — | `.account-item` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 20 | — | `.account-item:focus-visible` | outline | `2px solid var(--teal)` | `var(--focus-ring)` | focus ring |
| `account-menu.css` | 20 | — | `.account-item:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `account-menu.css` | 25 | (max-width:850px) | `.account-trigger,.account-signout,.account-item` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `account-menu.css` | 37 | — | `.signout-warning` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `account-menu.css` | 38 | — | `.signout-warning-heading` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account-menu.css` | 40 | — | `.signout-warning-heading:focus-visible` | outline | `2px solid var(--teal,#007e73)` | `var(--focus-ring)` | focus ring |
| `account-menu.css` | 40 | — | `.signout-warning-heading:focus-visible` | outline-offset | `3px` | `3px` | literal: 1.21's listed exception |
| `account-menu.css` | 41 | — | `.signout-warning-text` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 43 | — | `.signout-warning-confirm,.signout-warning-cancel` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `account-menu.css` | 43 | — | `.signout-warning-confirm,.signout-warning-cancel` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `account-menu.css` | 43 | — | `.signout-warning-confirm,.signout-warning-cancel` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 49 | — | `.signout-warning button:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account-menu.css` | 49 | — | `.signout-warning button:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `account-menu.css` | 51 | — | `.signin-dialog .signout-warning-heading` | font-size | `17px` | `17px` | literal: no token names this role (D-4, D-5) |
| `account-menu.css` | 52 | — | `.signin-dialog .signout-warning-text` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account-menu.css` | 53 | — | `.signin-dialog .signout-warning-confirm,.signin-dialog .signout-warning-cancel` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `account-menu.css` | 53 | — | `.signin-dialog .signout-warning-confirm,.signin-dialog .signout-warning-cancel` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account-menu.css` | 56 | — | `.pending-notice` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `account-menu.css` | 59 | — | `.pending-notice-review,.pending-notice-discard` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `account-menu.css` | 59 | — | `.pending-notice-review,.pending-notice-discard` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `account-menu.css` | 59 | — | `.pending-notice-review,.pending-notice-discard` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `account-menu.css` | 64 | — | `.pending-notice button:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account-menu.css` | 64 | — | `.pending-notice button:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `account-menu.css` | 66 | (max-width:850px) | `.signout-warning-confirm,.signout-warning-cancel,.pending-notice-review,.pending-notice-discard` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `account-menu.css` | 71 | — | `.app-header:has(.account-panel)` | z-index | `800` | `var(--layer-header)` | layer |
| `admin/signin.css` | 3 | — | `.signin-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 5 | — | `.signin-brand` | font-size | `26px` | `26px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 6 | — | `.signin-brand svg` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/signin.css` | 7 | — | `.signin-installation` | font-size | `20px` | `20px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 10 | — | `.signin-main h1` | font-size | `28px` | `var(--text-h1)` | page h1 |
| `admin/signin.css` | 12 | — | `.signin-main h1:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/signin.css` | 12 | — | `.signin-main h1:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/signin.css` | 17 | — | `.signin-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/signin.css` | 17 | — | `.signin-field input` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 19 | — | `.signin-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/signin.css` | 20 | — | `.signin-field-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/signin.css` | 23 | — | `.signin-link-button` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/signin.css` | 23 | — | `.signin-link-button` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 25 | — | `.signin-page input:focus-visible,.signin-page button:focus-visible,.signin-page a:focus-visible,.signin-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/signin.css` | 25 | — | `.signin-page input:focus-visible,.signin-page button:focus-visible,.signin-page a:focus-visible,.signin-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/signin.css` | 26 | — | `.signin-alert` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/signin.css` | 28 | — | `.signin-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/signin.css` | 28 | — | `.signin-button` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 38 | — | `.signin-dialog-backdrop` | z-index | `5000` | `var(--layer-session)` | layer |
| `admin/signin.css` | 38 | — | `.signin-dialog-backdrop` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 41 | — | `.signin-dialog` | border-radius | `12px` | `var(--radius-lg)` | radius scale by value (D-4) |
| `admin/signin.css` | 42 | — | `.signin-dialog h2` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 43 | — | `.signin-dialog h3` | font-size | `20px` | `20px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 45 | — | `.signin-dialog h2:focus-visible,.signin-dialog h3:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/signin.css` | 45 | — | `.signin-dialog h2:focus-visible,.signin-dialog h3:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/signin.css` | 48 | — | `.signin-dialog input:focus-visible,.signin-dialog button:focus-visible,.signin-dialog .signin-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/signin.css` | 48 | — | `.signin-dialog input:focus-visible,.signin-dialog button:focus-visible,.signin-dialog .signin-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/signin.css` | 54 |  (max-width:900px) | `.signin-brand` | font-size | `20px` | `20px` | literal: no token names this role (D-4, D-5) |
| `admin/signin.css` | 55 |  (max-width:900px) | `.signin-installation` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/activity.css` | 10 | — | `.activity-filters fieldset` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/activity.css` | 15 | — | `.activity-field select,.activity-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/activity.css` | 17 | — | `.activity-field select:focus-visible,.activity-field input:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/activity.css` | 17 | — | `.activity-field select:focus-visible,.activity-field input:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/activity.css` | 19 | — | `.activity-note,.activity-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/activity.css` | 30 | — | `.activity-status p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/activity.css` | 33 | — | `.activity-status:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/activity.css` | 33 | — | `.activity-status:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/activity.css` | 41 | — | `.activity-mark` | min-height | `24px` | `24px` | literal: not a target role (D-4) |
| `admin/activity.css` | 41 | — | `.activity-mark` | border-radius | `999px` | `var(--radius-pill)` | radius scale by value (D-4) |
| `admin/activity.css` | 41 | — | `.activity-mark` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `admin/activity.css` | 52 | (max-width:850px) | `.activity-field select,.activity-field input` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/setup.css` | 3 | — | `.setup-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `admin/setup.css` | 4 | — | `.setup-brand` | font-size | `22px` | `22px` | literal: no token names this role (D-4, D-5) |
| `admin/setup.css` | 5 | — | `.setup-card` | border-radius | `14px` | `var(--radius-xl)` | radius scale by value (D-4) |
| `admin/setup.css` | 6 | — | `.setup-card h1` | font-size | `26px` | `26px` | literal: no token names this role (D-4, D-5) |
| `admin/setup.css` | 8 | — | `.setup-card h1:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/setup.css` | 8 | — | `.setup-card h1:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/setup.css` | 13 | — | `.setup-field input` | height | `44px` | `44px` | literal: not a target role (D-4) |
| `admin/setup.css` | 13 | — | `.setup-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/setup.css` | 13 | — | `.setup-field input` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `admin/setup.css` | 15 | — | `.setup-page input:focus-visible,.setup-page button:focus-visible,.setup-page a:focus-visible,.setup-alert:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/setup.css` | 15 | — | `.setup-page input:focus-visible,.setup-page button:focus-visible,.setup-page a:focus-visible,.setup-alert:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/setup.css` | 16 | — | `.setup-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/setup.css` | 17 | — | `.setup-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/setup.css` | 18 | — | `.setup-alert` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/setup.css` | 20 | — | `.setup-admin` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/setup.css` | 24 | — | `.setup-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projects.css` | 8 | — | `.projects-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projects.css` | 8 | — | `.projects-button` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `projects/projects.css` | 12 | — | `.projects-button:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/projects.css` | 12 | — | `.projects-button:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `projects/projects.css` | 15 | — | `.projects-form` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `projects/projects.css` | 18 | — | `.projects-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `projects/projects.css` | 19 | — | `.projects-field input` | min-height | `44px` | `44px` | literal: not a target role (D-4) |
| `projects/projects.css` | 19 | — | `.projects-field input` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projects.css` | 19 | — | `.projects-field input` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `projects/projects.css` | 21 | — | `.projects-field input:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/projects.css` | 21 | — | `.projects-field input:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `projects/projects.css` | 22 | — | `.projects-field-error` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `projects/projects.css` | 25 | — | `.projects-form-alert p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projects.css` | 25 | — | `.projects-form-alert p` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `projects/projects.css` | 27 | (max-width:850px) | `.projects-button` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `projects/projectsList.css` | 7 | — | `.projects-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `projects/projectsList.css` | 9 | — | `.projects-header .brand` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `projects/projectsList.css` | 11 | — | `.projects-main h1` | font-size | `28px` | `var(--text-h1)` | page h1 |
| `projects/projectsList.css` | 13 | — | `.projects-main h1:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/projectsList.css` | 13 | — | `.projects-main h1:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `projects/projectsList.css` | 16 | — | `.projects-notice` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projectsList.css` | 20 | — | `.projects-status p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/projectsList.css` | 26 | — | `.projects-list` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `projects/projectsList.css` | 29 | — | `.projects-list a` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `projects/projectsList.css` | 29 | — | `.projects-list a` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `projects/projectsList.css` | 31 | — | `.projects-list a:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/projectsList.css` | 31 | — | `.projects-list a:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `projects/projectsList.css` | 34 | — | `.projects-role` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `projects/projectsList.css` | 35 | — | `.projects-created` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `projects/projectsList.css` | 38 | (max-width:850px) | `.projects-list a` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `projects/projectsList.css` | 40 | (max-width:850px) | `.projects-main h1` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `projects/projectsList.css` | 43 | (max-width:500px) | `.projects-header .brand` | font-size | `21px` | `21px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 6 | — | `.project-page` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 8 | — | `.project-page-header .brand` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 10 | — | `.project-page-main h1` | font-size | `28px` | `var(--text-h1)` | page h1 |
| `projects/project-page.css` | 12 | — | `.project-page-main h1:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/project-page.css` | 12 | — | `.project-page-main h1:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `projects/project-page.css` | 16 | — | `.project-page-link` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `projects/project-page.css` | 16 | — | `.project-page-link` | font-size | `16px` | `16px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 18 | — | `.project-page-link:focus-visible,.project-page-button:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `projects/project-page.css` | 18 | — | `.project-page-link:focus-visible,.project-page-button:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `projects/project-page.css` | 19 | — | `.project-page-button` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `projects/project-page.css` | 19 | — | `.project-page-button` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 23 | (max-width:850px) | `.project-page-button,.project-page-link` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `projects/project-page.css` | 25 | (max-width:850px) | `.project-page-main h1` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `projects/project-page.css` | 28 | (max-width:500px) | `.project-page-header .brand` | font-size | `21px` | `21px` | literal: no token names this role (D-4, D-5) |
| `account/twoStepRequired.css` | 5 | — | `.two-step-modal-backdrop` | z-index | `4900` | `var(--layer-modal)` | layer |
| `account/twoStepRequired.css` | 5 | — | `.two-step-modal-backdrop` | font-size | `15px` | `15px` | literal: no token names this role (D-4, D-5) |
| `account/twoStepRequired.css` | 8 | — | `.two-step-modal` | border-radius | `12px` | `var(--radius-lg)` | radius scale by value (D-4) |
| `account/twoStepRequired.css` | 9 | — | `.two-step-modal h2` | font-size | `24px` | `24px` | literal: no token names this role (D-4, D-5) |
| `account/twoStepRequired.css` | 10 | — | `.two-step-modal h3` | font-size | `20px` | `20px` | literal: no token names this role (D-4, D-5) |
| `account/twoStepRequired.css` | 12 | — | `.two-step-modal h2:focus-visible,.two-step-modal h3:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account/twoStepRequired.css` | 12 | — | `.two-step-modal h2:focus-visible,.two-step-modal h3:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `account/twoStepRequired.css` | 17 | — | `.two-step-modal button:focus-visible,.two-step-modal input:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `account/twoStepRequired.css` | 17 | — | `.two-step-modal button:focus-visible,.two-step-modal input:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/resetNotice.css` | 6 | — | `.reset-notice` | z-index | `760` | `var(--layer-notice)` | layer |
| `admin/resetNotice.css` | 6 | — | `.reset-notice` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/resetNotice.css` | 6 | — | `.reset-notice` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/resetNotice.css` | 8 | — | `.reset-notice-dismiss` | min-height | `32px` | `var(--target-desktop)` | desktop target minimum |
| `admin/resetNotice.css` | 8 | — | `.reset-notice-dismiss` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `admin/resetNotice.css` | 8 | — | `.reset-notice-dismiss` | font-size | `13px` | `var(--text-sm)` | secondary text (UX 10) |
| `admin/resetNotice.css` | 10 | — | `.reset-notice-dismiss:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/resetNotice.css` | 10 | — | `.reset-notice-dismiss:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/resetNotice.css` | 12 | (max-width:850px) | `.reset-notice-dismiss` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/settings.css` | 8 | — | `.settings-group` | border-radius | `10px` | `var(--radius-md)` | radius scale by value (D-4) |
| `admin/settings.css` | 9 | — | `.settings-group h3` | font-size | `18px` | `var(--text-h3)` | h3-level heading |
| `admin/settings.css` | 11 | — | `.settings-group h3:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/settings.css` | 11 | — | `.settings-group h3:focus-visible` | outline-offset | `4px` | `var(--focus-offset-wide)` | focus offset |
| `admin/settings.css` | 17 | — | `.settings-hint` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/settings.css` | 18 | — | `.settings-field input[type=text],.settings-field input[type=url],.settings-field input[type=password],.settings-field select` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/settings.css` | 22 | — | `.settings-field input:focus-visible,.settings-field select:focus-visible` | outline | `2px solid #007e73` | `var(--focus-ring)` | focus ring |
| `admin/settings.css` | 22 | — | `.settings-field input:focus-visible,.settings-field select:focus-visible` | outline-offset | `2px` | `var(--focus-offset)` | focus offset |
| `admin/settings.css` | 28 | — | `.settings-note` | border-radius | `6px` | `var(--radius-sm)` | radius scale by value (D-4) |
| `admin/settings.css` | 31 | — | `.settings-notice` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/settings.css` | 31 | — | `.settings-notice` | font-size | `14px` | `var(--text-base)` | desktop body (UX 10) |
| `admin/settings.css` | 37 | — | `.settings-status p` | border-radius | `8px` | `var(--radius)` | radius scale by value (D-4) |
| `admin/settings.css` | 40 | — | `.settings-dialog` | border-radius | `12px` | `var(--radius-lg)` | radius scale by value (D-4) |
| `admin/settings.css` | 42 | — | `.settings-dialog h3` | font-size | `19px` | `19px` | literal: no token names this role (D-4, D-5) |
| `admin/settings.css` | 48 | (max-width:850px) | `.settings-field input[type=text],.settings-field input[type=url],.settings-field input[type=password],.settings-field select` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
| `admin/settings.css` | 49 | (max-width:850px) | `.settings-check input[type=checkbox]` | width | `24px` | `24px` | literal: not a target role (D-4) |
| `admin/settings.css` | 49 | (max-width:850px) | `.settings-check input[type=checkbox]` | height | `24px` | `24px` | literal: not a target role (D-4) |
| `admin/settings.css` | 50 | (max-width:850px) | `.settings-check label` | min-height | `44px` | `var(--target-field)` | touch target at narrow widths (D-4) |
