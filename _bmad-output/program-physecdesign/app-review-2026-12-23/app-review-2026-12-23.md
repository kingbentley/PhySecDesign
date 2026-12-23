---
type: app-review
title: "App review, 23 December 2026"
created: 2026-12-23
---

# App review, 23 December 2026

Eight agents read the app and its plans to find useful work to do before the next epic. They read `main` by mistake, which was a month behind; the findings below were then checked again on `develop` at commit 9ce2b52. Anything already fixed there has been left out. Paths are under `site-studio/` unless they say otherwise. Nothing here has been fixed.

**How it was checked:** *Reproduced* means someone ran it on `develop`. *Read in code* means the code was read, not run. *Agent only* means one agent reported it and nobody has repeated it.

## Coverage

Studied separately in [experiments/coverage-accuracy](../../../experiments/coverage-accuracy/README.md): small-zone percentages, the Target met rule (CB-15) and three smaller faults.

## Server

| Finding | Effect | Checked |
| --- | --- | --- |
| A write can be repeated, or reported as failed after it succeeded, when two releases call the same object at the same moment (`server/objects/call.ts:53`, `server/objects/versionGuard.ts:51`). | See below. | Reproduced |
| One failing alarm handler stops all other scheduled work in its object after about two and a half minutes of retries, and nothing re-arms the alarm when the object starts (`server/objects/ObjectBase.ts:135-156`). | None on this commit: the email job is the only handler and catches its own errors. It matters as soon as a second kind of work is added; story 1.19, then in review on a branch not yet on GitHub, plans one for token expiry. | Reproduced with a test handler |
| Passwords need 12 characters and are not compared with a list of common ones; `passwordpassword` and `123456789012` are accepted. | Published summaries of NIST SP 800-63B revision 4 ask for 15 characters when a password is the only step, and for a check against common passwords. The NIST text itself could not be opened from this session. | Behaviour reproduced; guidance from summaries only |
| Self-hosted files can be reported as saved before they are on the disk. The runtime's disk service writes, renames and answers without asking the disk to finish. | An acknowledged photo or plan could be empty after a power cut. Experiment R12 and story 2.26 cover database records, not files. | The missing sync was reproduced on the pinned runtime. The empty file came from a copied disk image, agent only |

**The repeated write.** `callObject` repeats a call when the error carries the version-stop reason, on the understanding that the object stops before it writes anything. That holds for the call that causes the stop. It does not hold for another call that has just written its row and has not yet had its reply. Run against the real routes:

| Write | If the repeat is accepted | If the repeat is refused as updating |
| --- | --- | --- |
| Create a project | Two projects | "Updating, try again shortly", though the project exists |
| Invite a person | One working invitation, logged twice | The same message, though the invitation exists |
| Add a member | "Already a member", though this call added them | The same message, though they were added |
| Sign in | "Email and password do not match", though a session was made | The same message, though a session was made |
| Accept an invitation | "This link no longer works", though the account was made | The same message, though the account was made |

It needs both releases to call within a very short time, so it can only happen around an update or a rollback; how long that window lasts on Cloudflare has not been measured. Decision D-11 accepted a different case (whether the stop reason reaches the caller) as safe because writes are never repeated after an unexplained reset. This case is not covered by that reasoning. A fix needs either an identifier stored with each write, or no automatic repeat for writes.

## The design workspace

All twelve were reproduced on `develop` in Chromium. The app and the manual say this build is for testing only, so these matter most if anyone starts using it on real work.

| # | Finding | Planned? |
| --- | --- | --- |
| 1 | A half-typed survey note, with its photos, is discarded when a device is clicked, Escape is pressed or the floor is changed. | No plan found |
| 2 | Line breaks in device notes become spaces when saved, and text past 4,000 characters is cut, with no message. | No plan found |
| 3 | Two tabs overwrite each other's edits while both say Saved locally. | Epic 2 replaces this storage |
| 4 | An edit made less than about 350 ms before closing the tab is lost. | Epic 2 replaces this storage |
| 5 | Opening a project file replaces the design with no confirmation, and Undo cannot bring it back. The manual warns about the first part. | Not checked |
| 6 | Deleting the highest-numbered device frees its number, so the next one reuses it. Revision comparison then reports a change, not a removal and an addition. | The PRD gives every device a stable ID; story 2.20 imports these files |
| 7 | On a touch screen, a swipe that starts on a device moves it. | Story 5.6 keeps dragging on touch |
| 8 | A device placed after panning past 180 degrees makes both saving and exporting fail. | No plan found |
| 9 | With an unreadable saved draft, importing a good backup says it worked but is not kept. | Epic 2 replaces this storage |
| 10 | In the PDF, cable routes and readers share R- numbers, survey notes and sensors share S- numbers, and every page is headed PHYSEC SITE STUDIO. | Package stories 4.15 to 4.18 rebuild the report |
| 11 | The printed camera schedule leaves out bearing, tilt, lens and field of view, which an installer needs. | Not named in story 4.15 |
| 12 | A camera cabled to two switches uses no port on either; the switch still says its load is within limits. | The README describes the project-total part as intended |

## Estimate

Read in code; the files are the same on both branches.

- The estimate groups devices by catalog item, so an edited camera model disappears from it (`src/materials.js`).
- A cable run between two existing devices is priced as new. Story 6.8 plans retained cable.
- Unrouted cameras add no cable and raise no warning, so an unfinished design looks cheaper (agent only).

## Questions for the plans

- **Image-detail levels.** The app and the PRD use IEC 62676-4:2014. A second edition was published on 9 October 2025 with seven levels. The [installer research of 4 December](../domain-installer-checklists-2026-12-04/domain-installer-checklists-2026-12-04.md) records this and leaves open how the old levels relate to the new. Story 2.13 stores a level with every zone, so it is cheapest to decide before then.
- **Plan scale.** A drawing can be scaled by its width or by matching two points on the map, but not from a known dimension such as a 12 m wall. Coverage, detail levels and cable lengths all depend on it. No plan found (agent only).
- **Pilots.** Until the first published release, a change in the shape of a record re-creates an installation without converting its data (standing rule 8), and daily backups start with story 8.1. A trial on a real job before then could lose its data.
- **The technician's phone screens** exist as static drawings; the first story that tries them on a phone is 5.1 (agent only).

## Branches

`main` and `develop` have drifted apart. The README rewrite and AGENTS.md update in pull request 10 are only on `main`, everything since is only on `develop`, and neither AGENTS.md says that `develop` is where work continues.
