---
type: story
title: "Short messages readable while a window is open"
after: []
---

# Short messages readable while a window is open

## Description

**Problem:** In the Site Survey Design workspace, a short message ("Project backup exported with saved revisions.", "This is not a supported PhySec project file.", "Choose a PDF, PNG, JPG, or WebP drawing.", "Design report downloaded.", the materials export message) appears for about 4.5 seconds behind the open window that caused it, blurred, on desktop and phone. The page behind a modal window is also inert, so a screen reader is not told.

**Approach:** Show the message inside the open window, above it, in a status region that is there before the message, and on the page when no window is open. Keep its look and its time on screen. Prove it with a browser test at 1280 px and 390 px that fails without the change.

## Requirements

Verify: the change does what the approach above says. The version 6 record states no separate criteria; its Implementation Notes say what was checked.

## References

- plan — _bmad-output/backlog/story-notice-readable-over-window-plan.md
