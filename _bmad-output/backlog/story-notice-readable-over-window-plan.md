---
ticket: "story-notice-readable-over-window"
title: 'Short messages readable while a window is open'
type: 'bugfix'
created: '2026-12-21'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** In the Site Survey Design workspace, a short message ("Project backup exported with saved revisions.", "This is not a supported PhySec project file.", "Choose a PDF, PNG, JPG, or WebP drawing.", "Design report downloaded.", the materials export message) appears for about 4.5 seconds behind the open window that caused it, blurred, on desktop and phone. The page behind a modal window is also inert, so a screen reader is not told.

**Approach:** Show the message inside the open window, above it, in a status region that is there before the message, and on the page when no window is open. Keep its look and its time on screen. Prove it with a browser test at 1280 px and 390 px that fails without the change.

</frozen-after-approval>

## Implementation Notes

- Cause: `Modal` in `src/App.jsx` is a native dialog opened with `showModal()`, which the browser draws above the whole page and which makes the page inert. The message card was on the page.
- `Modal` now ends with an empty `role="status"` region and hands it to `App` through a context; `App` draws the card there with a portal, or in a permanent status region on the page when no window is open. A message showing as a window opens or closes moves with it.
- The card is keyed by message, so the same message twice is inserted, and announced, again.
- The card keeps its look, but its width changed everywhere (`.toast` in `src/styles.css`): it was limited to half the screen by its placement, which wrapped it into a narrow column on a phone. It is now as wide as its text, up to 460 px or the screen less 24 px.
- The workspace is a prototype screen not yet converted to the shared classes, so the card keeps its own class and no colour was added. `expectSharedClasses` is not called for the same reason.
- `browser-tests/window-messages.spec.mjs` failed in all 8 cases against the unfixed build (covered by the dialog, not in a status region of the window) and passes in all 8 with the change, in Chromium and WebKit at 1280 px and 390 px; `project-page.spec.mjs` passes too. The whole browser suite was not run. A real screen reader was not used.
- For the user manual: the sentences in chapters 07, 08 and 09 telling readers to close the window to read the message can go once this lands.

## Review Triage Log

One reviewer (Blind Hunter, `opus` at high effort), ten findings.

- low, rejected: on a phone, a message of two lines can lie over a tall window's Close button for up to 4.5 seconds. The message has its own dismiss button, and Escape still closes the window.
- low, patched: the width change on the page was not recorded. Recorded above.
- low, rejected: dismissing the message drops focus to the page body. It did so on the page before; Escape still works and Tab carries on in the window.
- medium, patched: the same message twice was not announced again.
- low, rejected: a message still showing as its window closes may be read twice. Better than being cut off.
- medium, patched: the test did not check that the region starts empty.
- medium, patched: moves other than closing were untested. Restoring a backup (closes the window and sets the message in one update) and opening a window under a showing message are now tested.
- low, rejected: the PDF, Google Maps, revisions and overview windows are not opened by the test. They use the same `Modal`.
- low, deferred: messages about a failure carry a tick icon. Old, not caused here.
- low, patched: these notes were empty.
