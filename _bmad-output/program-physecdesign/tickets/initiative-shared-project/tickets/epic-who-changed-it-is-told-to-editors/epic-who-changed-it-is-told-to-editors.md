---
tracker_id: ""
type: epic
title: "Story 2.27: Tell only Editors who made a change, and answer only recent changes"
parent: "initiative-shared-project"
covers: ["R2", "R26", "R27"]
sources: ["_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
refined: true
risk: high
---

# Story 2.27: Tell only Editors who made a change, and answer only recent changes

## Description

As the product owner, I want who changed something told only to a project's Editors, and nobody handed the project's whole past through the check for changes, so that a Viewer or an agent sees the project and not who did what in it.

Version 6 story 2.4 lets an open page ask every 3 seconds what has changed. The server answers every member, a Viewer and a read-only token included, with the name and account ID of whoever made each change, and from any number of the change log on, so from the very first. The reading of a project also holds account IDs: beside each entered text stands the reference of who entered it. This story closes both on the server. It is built before story 2.5, which goes on from the same code.

## Outcome

A Viewer and an agent see what the project is now and that it changed, and not who changed it; and nobody can fetch its old changes.

## Invariants

- **INV-1 — Withheld by the server:** The server shall send who made a change to nobody but an Editor of the project, signed in, and the person who made it, signed in.
- **INV-2 — Nothing of mine lost:** The app shall not replace, move, drop or send anything the person at the page has typed, drawn, dragged or edited and not saved because the project was read again.
- **INV-3 — No silent gap:** The server shall say so where it does not answer the changes that follow the number asked from.
- **INV-4 — True words:** The app shall say at the item in use or selected that someone else changed it only where the server has told it that the change is not the person's own.

INV-1 to INV-5 of version 6 story 2.4 and of 2.3 stay in force.

## Requirements

"Who made a change" means the maker's account ID and name, and the access token's identifier and name where an agent made it. An "Editor" is a signed-in person whose role in the project is Editor as the access gate finds it, an administrator included, whether a member or not (FR-68). An access token is never an "Editor" here, of whichever kind and whoever owns it. "Reading", "check", "news", "in use" and "item" are as in version 6 story 2.4. "Too old" is the answer of E27-REQ-13.

**Who made a change**

- **E27-REQ-01 — Editors are told (parent R27):** WHEN an Editor's check is answered, the server shall name who made each operation, as it does today.
- **E27-REQ-02 — Viewers are not (parent R26):** WHEN a Viewer's check is answered, the server shall say of each operation of another account only that its maker is withheld.
- **E27-REQ-03 — One's own (parent R27):** WHEN a Viewer's check is answered, the server shall name the maker of each operation that the Viewer's own account made.
- **E27-REQ-04 — Agents are not (parent R26):** WHEN an access token's check is answered, the server shall say of every operation only that its maker is withheld.
- **E27-REQ-05 — Nor by the texts (parent R26):** WHEN the server sends items of a project to anyone but an Editor, in a reading, a check, a save's reply or the refusal of a save, it shall withhold the reference of who entered each text.
- **E27-REQ-06 — Where a text came from stays (parent R27):** The server shall send with each entered text its kind of source, such as a member, an agent or an imported file, to everyone it sends the text.
- **E27-REQ-07 — Whose answer it is stays (parent R2):** The server shall name the caller's own account in each reading and check, and in the refusals of E04-REQ-08.
- **E27-REQ-08 — By the present role (parent R26):** The server shall decide what it withholds from the role that the access gate found for that very request.

**What the page says**

- **E27-REQ-09 — "Someone else" (parent R27):** WHERE the maker of a change is withheld, the app shall say "someone else" in the place of the name.
- **E27-REQ-10 — The rest is the same (parent R2):** The app shall treat news whose maker is withheld as it treats any other news in everything but the name.
- **E27-REQ-11 — A role that changes (parent R26):** WHEN the person's role changes, the app shall leave a line that it already shows as it is until that line ends by the rules of story 2.4.

**Only recent changes**

- **E27-REQ-12 — Three days (parent R26):** The server shall answer no check, whoever asks, with an operation that was applied more than 72 hours before the answer.
- **E27-REQ-13 — Too old (parent R2):** IF an operation that the answer to a check would hold was applied more than 72 hours before, THEN the server shall answer that the number is too old, with the number asked from, the caller's account and role, and no operation.
- **E27-REQ-14 — Nothing since is not too old (parent R2):** WHEN no operation follows the number asked from, the server shall answer the log's latest number and no operation, however long ago the last one was applied.
- **E27-REQ-15 — The log stays (parent R27):** The project's store shall keep every entry of the change log.

**The page reads again**

- **E27-REQ-16 — A new reading (parent R2):** WHEN a check of a page that is shown is answered that its number is too old, the app shall read the project with a request sent after that answer.
- **E27-REQ-17 — Taken in as news (parent R2):** WHEN that reading is answered for the page's account, the app shall take in every item of it in one step, by the rules by which it takes in the news of a check.
- **E27-REQ-18 — Deleted meanwhile (parent R2):** WHEN the reading lacks an item that the page knew, before the reading was sent, to be in the project's store, the app shall treat the item as one that a check says was deleted, whichever version of it the page knows.
- **E27-REQ-19 — Not taken for deleted (parent R27):** IF the reading lacks an item that the page did not know, before the reading was sent, to be in the store, THEN the app shall leave the item as it is.
- **E27-REQ-20 — Going on (parent R2):** WHEN the reading is taken in, the app shall ask the next check from the number that the reading names.
- **E27-REQ-21 — How new the page is (parent R27):** WHEN the reading is taken in, the app shall take the time at which it was sent as the time the page was read (E04-REQ-38).
- **E27-REQ-22 — A reading that fails (parent R2):** IF the reading gets no answer or one that the page cannot take in, THEN the app shall keep its number and do as after a check that ended so (E04-REQ-10 to 12, 14).
- **E27-REQ-23 — Nobody named (parent R27):** WHEN the reading changes or deletes an item that is in use or selected, the app shall say so without saying who did it.

**Written down**

- **E27-REQ-24 — The API (parent R26):** The API description and `README.md` shall say who is told who made a change, that changes older than 72 hours are not answered, and what a program does then.
- **E27-REQ-25 — The manual (parent R26):** The user manual shall say who sees names and who sees "someone else".

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Only Editors are told who made a change, and only recent changes are answered | E27-REQ-01 to 25 | INV-1 to INV-4 |

## Done when

- With an Editor, a Viewer, a read-only token and a read-and-draft token on one project in which three other people and an agent made changes, no reply to the Viewer or the tokens holds anyone else's account ID or name, or an agent's token identifier or name, in any part of its text.
- A Viewer's page says "someone else" where an Editor's says the name, and "you, in another window" for the Viewer's own changes.
- A page left for more than three days while others worked shows the project as it is now within 5 seconds of being shown again, and every edit that was not saved is still there and listed as it would be after a check.
- A page on a project that nobody has touched for months makes ordinary checks and reads nothing twice.
- The change log holds as many entries as before.

## Boundaries

- Non-goal: a screen or a route that shows the history. The log stays stored for one, and its story decides who sees it (`deferred-work.md`).
- Non-goal: deleting or shortening log entries, or a job that does.
- Non-goal: names in what is not built yet: history of a device, reviews, field records, packages. Each story that shows an actor settles whether a Viewer sees it.
- Non-goal: the installation's activity log, a project's member list and the lists of tokens. They are for administrators, or for a person's own tokens, and stay.
- Non-goal: showing both values of a conflict (story 2.5).
- Must not change: what is stored, and in which form; the parts of 100 operations or 1 MB; how an edit is sent, refused, kept and put back; when a check is sent.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R26, R27
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements and Notes (two of its rulings are overruled here)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-2, FR-68, FR-69, FR-73, FR-74
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 8.5 Connection loss and conflicts, 17.1 What changes in the screens already designed, 18.4 Showing agent actions
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-5, AD-6, AD-7, AD-12 ("Checking access"), AD-22

## Notes

**The product owner's decision (2026-12-31)**

- Decision (2026-12-31, the product owner): who changed something, by name and account ID, is given only to people who are Editors of the project. A Viewer reads, for example, "Changed by someone else, 10:42". Read-only access tokens get neither names nor account IDs of who changed something. This overrules story 2.4's ruling that names are shown to every member and token.
- Decision (2026-12-31, the product owner): nobody gets the project's whole change history through the check's route. The server answers only for recent changes, a set time such as a few days. A page left open for longer reads the project again, and that must not lose unsaved edits. The log itself stays stored, so that a history screen can come later with its own rule on who sees it. This overrules story 2.4's ruling that every member and token may read the whole history.

Every decision below is of 2026-12-31 and is Claude's, accepted on the product owner's instruction. The product owner can overrule any of them.

**Who**

- Decision: what was found to hand out who made a change. The check: `by` of each operation. The reading, the check, a save's reply and the refusal `item_changed` (`current`): the reference beside every entered text, which is the account ID of the member who entered or imported it, or the token's identifier for an agent. A new project's first building and floor carry the creator's. Nothing else that is built does so for a member: the projects list, the work scope in a reading and the other refusals name nobody but the caller, and the member list and the activity log are for administrators.
- Decision: a read-and-draft token gets no names either. The decision gives names to people, and names read-only tokens only as the present case. An agent needs the kind of source, to tell a person's text from an agent's or a file's (AD-22), and gets it. It is easier to give more later than to take it back.
- Decision: an administrator's session counts as an Editor in every project, as everywhere (FR-68). An administrator's token is a token.
- Decision: a signed-in Viewer is told of their own changes, made while they were an Editor or by their own token. The page then says "you, in another window", or names their own token, as it does now. Without it the page would call the person's own change someone else's, which INV-4 forbids. A token is not told even of its owner's.
- Decision: the page needs no account ID of anyone else. Today it compares the ID of a change with its own, to say "you, in another window", and shows the name. Whether a change is news is judged by versions. Where the maker is withheld the page knows that it was not this person, and needs no more.
- Decision: names already on a page stay when an Editor becomes a Viewer, until their line ends: they were told to an Editor. A Viewer who becomes an Editor gets names with the next news; what was told before stays "someone else". The page is not read again for either.
- Decision: wording. As in story 2.4 with "someone else" for the name: "Last changed by someone else, ‹time›.", "‹item› was deleted by someone else.", "Someone else changed this while you were working on it. …". The product owner's example says "Changed by"; "Last changed by" is kept, as story 2.4 changed it for a reason: several people's changes can come in one answer.

**Recent**

- Decision: the limit is an age, 72 hours, and not a number of operations. "A few days" is the product owner's; three days cover a weekend. A page that is behind for longer only makes one reading more. A limit by number would send a busy project's pages to read everything after an hour's absence, and protect nothing.
- Decision: the age that counts is that of the operations that would be answered, not of the number asked from. So a page opened on a project untouched for months has the newest number, nothing follows it, and it is never too old; when somebody then makes a change, that change is recent and is answered. It also needs no state, no new column and no clean-up: each entry has its time.
- Decision: every operation that a part would hold is looked at, not only the first. The server's clock can have been set back, so that an entry has an earlier time than the one before it.
- Decision: "too old" is an ordinary answer with a flag of its own, not a refusal, so that it names the account and the role as every check's answer does (E04-REQ-08, 09). It gives back the number asked from, never the latest: a program that overlooks the flag then stays where it is and does not skip changes.
- Decision: a number later than the log's end keeps its present answer: nothing, and the latest number (story 8.5 has the open entry on it).
- Decision: the page takes the reading in as if it were news, through the one way in that story 2.4 built. That is why edits that wait, are refused, kept back, in use or without an answer, and deletions that wait, need no rules of their own. No existing code takes a whole reading into an open page: a later reading gives the page its role alone, and the queue's own reading is judged only for the items it was made for. So this is new, and it is where the risk is.
- Decision: what a reading does not hold is the danger. It is a picture of one moment and the page may save meanwhile. An item counts as deleted only if the page knew it to be in the store before the reading was sent; identifiers are never used again, so its absence then can mean nothing else.
- Decision: a page from the build before that is still open cannot read an answer that withholds a maker, or one that says "too old". It then says that others' changes cannot be loaded and that a reload shows the latest (E04-REQ-14), which is true. Nothing is done for it. An Editor's open page goes on as before.

**Limits, said plainly**

- Within 72 hours a member or a token can still ask for each change, and so for a value that was corrected or an item that was deleted in that time. A project younger than that can be asked for whole. The product owner's "recent changes" means this; it is entered in `accepted-limits.md`.
- In the list of unsaved edits, an edit that the new reading finds changed says "someone else changed this", also where the person changed it in another window. A reading does not say who. It is so after every reading today, and story 2.5 rebuilds that list's conflicts.

**Slicing**

- Decision: one story. The two halves change the same answer and the same page code, and the page must know both before the server may give either. One separate `bmad-code-review` by a fresh agent, as it is about who sees what and touches how a page keeps unsaved edits. With one story, that review is also the review of the whole.
- Decision: no epic PRD, UX or architecture is written. The product owner has settled what is seen, the wording follows story 2.4's, and no data format changes.
- Decision: number 27 and a place before 2.5 in the build order, so that no story is renumbered. It is no version 6 story; `v6_key` is there for the Jira label only.
- Not checked by a separate agent. The refining agent went through the ticket, set and dependency checks itself.
