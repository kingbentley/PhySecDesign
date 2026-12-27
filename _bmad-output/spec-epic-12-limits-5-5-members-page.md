---
title: "SCRUM-328: a project's members page under a dialog"
ticket: ""
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

## Requirements

- REQ-01: A read of the members page (the project, the members, the people) refused `two_step_setup_required` shows no failure while the set-up dialog is due or open: the part keeps its loading line. When the dialog closes and the page reads again (`refresh`), the parts show what that read answers. `readProject` in `src/projects/` is not changed and answers a plain failure, so the page learns of the refusal from `TWO_STEP_SETUP_REQUIRED_EVENT` raised while the read ran.
- REQ-02: Should the session read that follows such a refusal find no set-up due, or not be checked, the part shows its failure line with Try again as today, never a loading line that stays. No failure line is drawn, even for a moment, as the dialog closes.
- REQ-03: A change refused `two_step_setup_required` keeps its "Not saved" line.
- REQ-04: A status shown while a dialog covers the page is announced once when the last dialog has closed: the text is put into the status region again after the page can be reached. Focus is not moved, and goes where the dialog puts it. A status replaced meanwhile is announced as its last text only; one cleared is not announced.
- REQ-05: When the people read has failed, the page says beside the members table that administrators are not marked, and the Remove step says that an administrator could still open the project. Both go when the people have been read. Nothing is said while the read is still running for the first time, except in the Remove step, where the person is about to decide.

## Ruling

- 2026-12-26 (Claude, accepted on the product owner's instruction): the page says what is missing, rather than the members reply carrying each member's installation role. The reply's schema is in `shared/projects.ts`, which another story is changing now.

- 2026-12-26 (same), after the review: when the set-up dialog itself cannot be loaded, the page does not hold its reads: it reads once more and shows its failure lines with Try again.
- 2026-12-26 (same), after the review: a line set just before the set-up dialog opens over it ("Not saved: ..." for that refusal) is announced again too. Any other status that was already heard is not repeated when the person later opens a dialog.
- 2026-12-26 (same), after the review: after a saved role change or removal whose re-read is held, the table gives way to its loading line, so that no row is shown, or can be pressed, with what it was before.

## Verification

- Browser tests of each requirement, by keyboard where focus matters. For REQ-04 observe the region's changes after the dialog closed, not only its text.
