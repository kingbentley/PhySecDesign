---
tracker_id: "SCRUM-445"
type: epic
title: "Story 2.27: Tell only Editors who made a change, and nobody what it was before"
parent: "initiative-shared-project"
covers: ["R2", "R26", "R27"]
sources: ["_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
refined: true
status: done
risk: high
---

# Story 2.27: Tell only Editors who made a change, and nobody what it was before

## Description

As the product owner, I want who changed something told only to a project's Editors, and nobody given earlier or deleted values through the check for changes, so that a Viewer or an agent sees the project as it is and not who did what in it.

Version 6 story 2.4 lets an open page ask every 3 seconds what has changed. The server answers every member, a Viewer and a read-only token included, with the name and account ID of whoever made each change, and from any number of the change log on, so from the very first: every earlier value and every deleted item can be fetched. The reading of a project also holds account IDs: beside each entered text stands the reference of who entered it. This story closes both on the server. It is built before story 2.5, which goes on from the same code.

## Outcome

A Viewer and an agent see what the project is now and that it changed, and not who changed it; and nobody can fetch what an item was before.

## Invariants

- **INV-1 — Withheld by the server:** The server shall send who made a change to nobody but an Editor of the project, signed in, and the person who made it, signed in.
- **INV-2 — No earlier value:** The server shall send in the answer to a check no value that an item of the project no longer has, whoever asks and from whichever number.
- **INV-3 — The same picture:** WHEN the last part of an answer is taken in, the app shall show every item that is neither edited, in use nor being saved as the project's store had it at that moment, whatever the server left out.
- **INV-4 — True words:** The app shall say at the item in use or selected that someone else changed it only where the server has told it that the change is not the person's own.

INV-1 to INV-5 of version 6 story 2.4 and of 2.3 stay in force.

## Requirements

"Who made a change" means the maker's account ID and name, and the access token's identifier and name where an agent made it. An "Editor" is a signed-in person whose role in the project is Editor as the access gate finds it, an administrator included, whether a member or not (FR-68). An access token is never an "Editor" here, of whichever kind and whoever owns it. "Reading", "check", "news", "in use" and "item" are as in version 6 story 2.4.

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

**Only the present**

- **E27-REQ-12 — As it is now (parent R26):** WHEN the server answers a check, it shall send an added or changed item only in the version that the project's store holds at that moment.
- **E27-REQ-13 — Deleted (parent R26):** WHEN the server answers a check, it shall send of an item since deleted only its kind, its identifier and the version that was deleted, in the operation that deleted it.
- **E27-REQ-14 — Nothing left (parent R26):** The server shall leave out of the answer to a check an operation of which E27-REQ-12 and 13 leave nothing.
- **E27-REQ-15 — The number moves on (parent R2):** The server shall answer as the number reached that of the last operation it looked at, sent or left out, and the log's latest where none follows.
- **E27-REQ-16 — One bound (parent R2):** The server shall look for one answer at no more than 100 operations or about 1 MB of the log, whichever comes first, and at one at least (E04-REQ-06).
- **E27-REQ-17 — Parts together (parent R2):** WHEN an answer says that there are more, the app shall take its operations in only together with those of the parts that follow, in one step, once the last part has come.
- **E27-REQ-18 — The role at once (parent R2):** WHEN any part comes, the app shall take the role from it at once (E04-REQ-09).
- **E27-REQ-19 — What others name comes first (parent R2):** WHEN the app takes in the operations of a check, it shall take in buildings, then floors, then devices, then every other item.
- **E27-REQ-20 — The log stays (parent R27):** The project's store shall keep every entry of the change log, with the values before and after.

**A program that sends back what it read**

- **E27-REQ-21 — An unchanged text (parent R27):** WHEN an access token's change sends a text that is just as stored, the project's store shall keep where that text came from and the reference of who entered it.

**Written down**

- **E27-REQ-22 — The API (parent R26):** The API description and `README.md` shall say who is told who made a change, what a check leaves out, and that the parts of an answer belong together.
- **E27-REQ-23 — The manual (parent R26):** The user manual shall say who sees names and who sees "someone else".

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Only Editors are told who made a change, and a check tells only the present | E27-REQ-01 to 23 | INV-1 to INV-4 |

## Done when

- With an Editor, a Viewer, a read-only token and a read-and-draft token on one project in which three other people and an agent made changes, no reply to the Viewer or the tokens holds anyone else's account ID or name, or an agent's token identifier or name, in any part of its text.
- A Viewer's page says "someone else" where an Editor's says the name, and "you, in another window" for the Viewer's own changes.
- From number 0 and from any other, no answer to anybody holds an earlier value of an item or any value of a deleted one, not even one of a minute ago.
- A page that missed several hundred changes shows the project's present state when it is shown again, without a reload, and every unsaved edit is there and listed as it would be today.
- The change log holds as many entries as before.

## Boundaries

- Non-goal: a screen or a route that shows the history. The log stays stored for one, and its story decides who sees it (`deferred-work.md`).
- Non-goal: deleting or shortening log entries, or a job that does.
- Non-goal: names in what is not built yet: history of a device, reviews, field records, packages. Each story that shows an actor settles whether a Viewer sees it.
- Non-goal: the installation's activity log, a project's member list and the lists of tokens. They are for administrators, or for a person's own tokens, and stay.
- Non-goal: showing both values of a conflict (story 2.5).
- Non-goal: a time limit on what a check answers, and a new reading of the project into an open page.
- Must not change: what is stored, and in which form, but for E27-REQ-21; what becomes of each item by the table of `intake.js`; how an edit is sent, refused, kept and put back; when a check is sent.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R26, R27
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements and Notes (two of its rulings are overruled here)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-2, FR-68, FR-69, FR-73, FR-74
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 8.5 Connection loss and conflicts, 17.1 What changes in the screens already designed, 18.4 Showing agent actions
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-5, AD-6, AD-7, AD-12 ("Checking access"), AD-22

## Notes

**The product owner's decision (2026-12-31)**

- Decision (2026-12-31, the product owner): who changed something, by name and account ID, is given only to people who are Editors of the project. A Viewer reads, for example, "Changed by someone else, 10:42". Read-only access tokens get neither names nor account IDs of who changed something. This overrules story 2.4's ruling that names are shown to every member and token.
- Decision (2026-12-31, the product owner): nobody gets the project's whole change history through the check's route. The server answers only for recent changes, a set time such as a few days. A page left open for longer reads the project again, and that must not lose unsaved edits. The log itself stays stored, so that a history screen can come later with its own rule on who sees it. This overrules story 2.4's ruling that every member and token may read the whole history. The means, the set time and the new reading, are replaced by the next ruling; the purpose stands.
- Decision (2026-12-31; the orchestrator's ruling: Claude, accepted on the product owner's instruction): the check sends only what is still so, in place of the "set time". The page folds an answer to the last thing said of each item and never needs a value that was replaced. So no earlier or deleted value can be had, not even a recent one, which is stronger than a limit of some days; no page is ever too far behind; and nothing is read again into an open page, where unsaved edits would be at risk. The product owner was told of a set time and is told of this change.

Every decision below is of 2026-12-31 and is Claude's, accepted on the product owner's instruction. The product owner can overrule any of them.

**Who**

- Decision: what was found to hand out who made a change. The check: `by` of each operation. The reading, the check, a save's reply and the refusal `item_changed` (`current`): the reference beside every entered text, which is the account ID of the member who entered or imported it, or the token's identifier for an agent. A new project's first building and floor carry the creator's. Nothing else that is built does so for a member: the projects list, the work scope in a reading and the other refusals name nobody but the caller, and the member list and the activity log are for administrators.
- Decision: a read-and-draft token gets no names either. The decision gives names to people, and names read-only tokens only as the present case. An agent needs the kind of source, to tell a person's text from an agent's or a file's (AD-22), and gets it. It is easier to give more later than to take it back.
- Decision: an administrator's session counts as an Editor in every project, as everywhere (FR-68). An administrator's token is a token.
- Decision: a signed-in Viewer is told of their own changes, made while they were an Editor or by their own token. The page then says "you, in another window", or names their own token, as it does now. Without it the page would call the person's own change someone else's, which INV-4 forbids. A token is not told even of its owner's.
- Decision: the page needs no account ID of anyone else. Today it compares the ID of a change with its own, to say "you, in another window", and shows the name. Whether a change is news is judged by versions. Where the maker is withheld the page knows that it was not this person, and needs no more.
- Decision: names already on a page stay when an Editor becomes a Viewer, until their line ends: they were told to an Editor. A Viewer who becomes an Editor gets names with the next news; what was told before stays "someone else". The page is not read again for either.
- Decision: wording. As in story 2.4 with "someone else" for the name: "Last changed by someone else, ‹time›.", "‹item› was deleted by someone else.", "Someone else changed this while you were working on it. …". The product owner's example says "Changed by"; "Last changed by" is kept, as story 2.4 changed it for a reason: several people's changes can come in one answer.

**The present only**

- Decision: whether a change is still so is asked of the store, by the item's version. Read in the code: every item, buildings and floors included, has a version, 1 when added and one higher with every change; each change is one entry's, made in the same transaction, and one operation cannot name an item twice. Nothing changes an item without an entry. The first filling writes the first building and floor at version 1 without one, so a check has never told of them; the reading does. An identifier is never used again, so an item that is not in the store was deleted.
- Decision: the store is asked in the same synchronous step in which the log is read, so no change can come between.
- Decision: an entry is sent as it was logged, as today, also where its form is older than the item's. Only the version is compared.
- Decision: one bound, on what is read of the log, and none on what is sent. What is sent is a part of it, so both are bounded, and a request costs no more of the log than today. An answer can be empty and say that there are more: the checks go on at once then, as the number has moved (`newsChecks.js`).
- Decision: the page takes the parts of a long answer in together. In a part by itself an item can now stand on a floor, or name a device, that comes only in a later part, as that one was changed since. Today's page would not show an item on a floor it does not have, would not hear of it again, and would miss it until a reload. Sending the floor early was weighed: its last change is another person's, so it would name the wrong one or need a search of the log, and devices would need the same. Together, the parts are what one long answer is today.
- Decision: devices are taken in before what names them. The order in which items were first told of gave that until now; with replaced changes left out, a device that was moved later comes after the route that names it.
- Decision: the judging of the page's own changes gets what it gets today within one answer, where the earlier versions of an item were already dropped. The one difference is for a page more than one part behind: it no longer sees its own unanswered save by itself in an early part and a colleague's change of it in a later one, but the latter alone. The edit is then listed as one that may have been saved and was changed since, as it is today when both come in one answer. Nothing is sent or lost by it.
- Decision: a number later than the log's end keeps its present answer: nothing, and the latest number.
- Decision: a page from the build before that is still open cannot read an answer that withholds a maker. It then says that others' changes cannot be loaded and that a reload shows the latest (E04-REQ-14), which is true. An Editor's goes on; one more than a part behind at that moment can miss an item until it is reloaded. Nothing is done for either.
- Decision: a program that sends back an item it read. No change takes a source or a reference: it takes each text alone, so a withheld reference is in nobody's way, and a request that sends the text with its source is refused, today as then. But a text that a token sends unchanged is written today as the agent's, which would put the agent in the place of the person. From now on it keeps its source (E27-REQ-21), as the texts within a note's measurements and a drawing's page do already. For tokens alone: a page sends only what was changed, and an import that brings the same file name is a new one.

**What can still be learned, said plainly**

- Everybody who may read the project: when each item was last changed, how often, which were changed in one operation, how many operations there were, and the kind, identifier and time of each deletion, but no value of what was deleted. An Editor also who last changed or deleted each item.
- Whoever keeps asking, as every open page does, has seen each value while it was the present one. Whoever repeats their own save within 24 hours gets its first result again, with the values of then.

**Slicing**

- Decision: one story. The two halves change the same answer of the server and the same way into the page. One separate `bmad-code-review` by a fresh agent, as it is about who sees what. With one story, that review is also the review of the whole.
- Decision: no epic PRD, UX or architecture is written. The product owner has settled what is seen, the wording follows story 2.4's, and no data format changes.
- Decision: number 27 and a place before 2.5 in the build order, so that no story is renumbered. It is no version 6 story; `v6_key` is there for the Jira label only.
- Not checked by a separate agent. The refining agent went through the ticket, set and dependency checks itself.
