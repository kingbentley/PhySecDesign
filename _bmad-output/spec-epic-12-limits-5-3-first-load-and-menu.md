---
title: "SCRUM-290: first load and the account menu"
ticket: ""
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

## Requirements

- REQ-01: While the set-up read or the session read is pending (`setup === null`, `session === null` in `src/main.jsx`), the page shows nothing for 500 ms, then the quiet line "Opening Site Survey Design…". One component serves both waits, so the line neither restarts nor flickers between them. It is a status region that is there, empty, from the start, so the line is announced when it arrives. It takes no focus. Every address gets it, also `/setup`, `/invite` and the package without a server.
- REQ-02: The account menu closes when focus moves from inside it to an element outside it. That neither moves focus nor cancels a My account dialog already asked for. Focus lost to nothing (the window losing focus, a press on plain page, an item removed) does not close it. The trigger belongs to the menu.
- REQ-03: A sign-out that is not confirmed after the menu closed opens the menu again with its message, as a failed My account does, unless a dialog is open.
- REQ-04: One Escape closes one thing: the menu when focus is in it or nowhere and no dialog is drawn above it; otherwise the dialog. When the menu takes the key, no dialog behind it does. `src/modalLayer.js` and `src/ui/` are not changed.
- REQ-05: At 500 px and narrower, the account button on the projects list and in Administration shows more of the name. Measured at 375 px before: the button is 76 px wide and the name gets 39 px, with about 165 px of the header empty. The header must not overflow at 320 px, and the button stays 44 px high. The project page's header has no room (its button already ends at 385 px of 375), and is left.
- REQ-06: The set-up done page's "Sign in" link is a target of at least 44 px on a phone (`--target-field`) and at least the desktop target elsewhere, and looks the same.

## Verification

- Browser tests for each requirement, in both directions where one could pass by doing nothing: a fast load never shows the line; a slow one does, once; both waits in turn; axe on the loading state.

## Rulings (Claude, accepted on the product owner's instruction)

- 2026-12-26: a modal dialog taking focus does not close the menu (REQ-02), so the session-ended dialog can give focus back to the menu item. Focus moving to any other element outside the menu closes it.
- 2026-12-26: Escape closes the open menu wherever focus is, unless a dialog is open; focus goes to the menu's button only from the menu or from nowhere. This replaces "when focus is in it or nowhere" in REQ-04: a menu the app opened again by itself, or one opened in Safari, could not be closed by Escape.
- 2026-12-26: a press inside a dialog does not close the menu, for the same reason as focus going there (REQ-02). A press anywhere else outside the menu still cancels a My account dialog that is loading.
- 2026-12-26: the opening line also covers the wait for the page's own code (REQ-01 named only the two reads), because a line that gives way to a blank page looks like a failure.
- 2026-12-26: the account button on the projects list and in Administration is at most 180 px wide at 850 px and narrower, so that a long name stays clear of the logo.
- 2026-12-26 (Claude, accepted on the product owner's instruction), after the separate review: an unconfirmed sign-out's message is dropped once someone signs in again, as it is then untrue; it stays untold when My account opens over the menu that held it; and the half second counts from the first wait.
