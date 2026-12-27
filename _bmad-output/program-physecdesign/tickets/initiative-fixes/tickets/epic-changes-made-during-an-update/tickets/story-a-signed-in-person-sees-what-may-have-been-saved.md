---
tracker_id: "SCRUM-420"
id: 3
type: story
title: "A signed-in person sees what may have been saved"
parent: epic-changes-made-during-an-update
covers: [E01-REQ-08, E01-REQ-09, E01-REQ-13]
invariants: [INV-2]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md]
after: [1, 2]
refined: true
hitl: false
risk: medium
---

# A signed-in person sees what may have been saved

## Description

A signed-in person whose change may have been saved is told so, and sees what the server holds.

**Every change on these pages.** The projects list, My account (name, "Sign out everywhere else", two-step verification, recovery codes, access tokens), the two-step dialogs shown at sign-in, and Administration (Users, a person's detail, Unused links, project members, Settings and its test message, inviting and "Email it") each act on the reply `may_have_been_saved` from story 1.

**What the page then does.** It says that the change may have been saved, reads the state again, and sends nothing until the person asks. When the read shows that the change was made, the page may show it as made.

**What can be shown only once.** An invitation link, a reset link, an access token or recovery codes that may have been made are never shown later, so the page says that and how to make another.

## Requirements

- **E01-REQ-08 — Current state shown (parent R2):** WHEN the reply is that a change may have been saved, the page shall say so and show the state as the server then holds it or, when the person's session has ended, ask them to sign in.
- **E01-REQ-09 — Nothing sent by itself (parent R2):** WHEN the reply is that a change may have been saved, the page shall not send the change again until the person asks.
- **E01-REQ-13 — Shown only once (parent R2):** WHEN an invitation link, a reset link, an access token or a set of recovery codes may have been made and could not be shown, the page shall say that it cannot be shown and how to make another. For recovery codes made as two-step verification was turned on, it shall say to sign in with the authenticator app first.

## Invariants & Boundaries

- Binding invariants: INV-2, as the epic states them.
- Must not change: how each page treats every other reply, except the three lines named in Notes; the server; the pages of story 2; how a change to buildings and floors is sent and answered (it carries its own identifier).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-08 | Creating a project, really made but answered `may_have_been_saved` | "The project may have been created. Check the list before trying again."; the list is read again and shows the project once | Browser test and client test |
| E01-REQ-08 | My account: a name change and "Sign out everywhere else", each answered so | The page says it may have been saved and reads the account again; the name and the session list are the server's | Browser test and client test for each |
| E01-REQ-08 | Turning two-step verification off, answered so, once made and once not | The page says it may have been saved and shows two-step verification as the server holds it | Browser test and client test |
| E01-REQ-08 | Starting to turn two-step verification on, answered so | The page says so and the person can start again; nothing is shown as turned on | Client test, and a browser test of the page |
| E01-REQ-08 | Users: a person's name, email, role, sign out everywhere, deactivate, reactivate, two-step reset and requirement, and revoking a token, answered so | A line that does not begin "Not saved:"; the person is read again and shown as the server holds them; a change found made is shown as made, by today's rules after no answer | Client test for every change; browser test for the role, once made and once not, and for one security change |
| E01-REQ-08 | Users: cancelling an invitation or a reset link, in the person's detail and in Unused links, answered so | The list is read again; a link that went is gone and the line clears; one still there keeps the line | Client test, and a browser test of Unused links |
| E01-REQ-08 | Project members: add, change role and remove, answered so | As for Users, with the members read again | Client test for each; browser test for one, once made and once not |
| E01-REQ-08 | Settings: each group's save answered so | "Not known whether this was saved: ..." with Reload | Client test for each group; browser test for one |
| E01-REQ-08 | The test message and "Email it" answered so | Not known whether it was sent; never "Not sent:"; nothing is sent again | Client test for each |
| E01-REQ-08 | One's own account, where the change that was made ended this browser's session (deactivating, email, sign out everywhere) | The person is asked to sign in, by today's session-ended dialog | Browser test for one |
| E01-REQ-13 | An invitation answered so | The panel says that the invitation may have been made, that its link cannot be shown, and to make a new one; what was typed stays; Users is read again | Browser test and client test |
| E01-REQ-13 | A reset link answered so, really made | The same for the reset link, also when the read shows that a link is waiting | Browser test and client test |
| E01-REQ-13 | An access token answered so | Its words for no answer; the list is read again | Browser test and client test |
| E01-REQ-13 | Fresh recovery codes answered so | The codes may have been made and cannot be shown; make new ones | Browser test and client test |
| E01-REQ-13 | Turning two-step verification on, really done but answered so, in My account and in the dialog that requires it | It may be on; its recovery codes cannot be shown; sign in with the authenticator app first, then make new codes in My account. The session is read again | Browser test for each place, and client test |
| E01-REQ-09 | Every case above | No second request until the person asks | Browser tests count the requests |
| INV-2 | Every change listed in `server/objects/operations.ts` as `change` or `sending` that a signed-in page sends | None of their client outcomes for this reply holds "Not saved", "Not sent" or "could not be reached" | One test that goes through every client function, so that a change added later without it fails |

Verify: In a browser, create a project whose reply says it may have been saved: the page says so, the list shows the project once, and nothing is sent again until asked.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-changes-made-during-an-update/epic-changes-made-during-an-update.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. No server code and no new path to the server; a mistake misleads a person but changes no data.
- Found in the code on 2026-12-24: the Administration pages already do the right thing after no answer (`noAnswer` in `UserDetail.jsx`, `ProjectMembers.jsx`, `AdministrationPage.jsx`, `SettingsPage.jsx`): they read again, show a change that landed, and send only when asked. The new reply takes that path; no second mechanism is built.
- Found in the code on 2026-12-24, clients that lose or mislead with the new code because they now know it: `accessTokensClient.js` (`saysNothing`), `twoStepClient.js` (`confirmTwoStep` no longer carries `noAnswer`), `settingsClient.js` (`saveOutcome`, `emailTestOutcome`), `membersClient.js` (`memberChangeOutcome`), `usersClient.js` (`changeOutcome`, `securityOutcome`), `invitationClient.js` (`inviteOutcome`), and the default branch in `accountClient.js` (`changeRefusal`) and `twoStepClient.js` (`refusalOutcome`). Already right: `projectsClient.js` (`createOutcome`) and `emailOutcome`; they need tests only.
- Ruling: 2026-12-24, three lines for no answer say "Not saved: there was no answer from the server. ...", which is not known. They become "Not known whether this was saved: there was no answer from the server. ...", the words Settings already uses, with the rest of each line unchanged, and serve both cases: `DETAIL_MESSAGES.noAnswer`, `UNUSED_LINKS_MESSAGES.noAnswer`, and `MEMBERS_MESSAGES.noAnswer` with `noAnswerUnread` (Claude, accepted on the product owner's instruction, 2026-12-24).
- Ruling: 2026-12-24, wording for what is shown only once. Invitation: "The invitation may have been made, but its link cannot be shown. Make a new one." Reset link: "The reset link may have been made, but it cannot be shown. Issue a new one." Fresh codes: "New recovery codes may have been made, but they cannot be shown. The old ones may no longer work. Make new ones." Two-step verification turned on: "Two-step verification may be on, but its recovery codes cannot be shown. Sign in with your authenticator app, then make new codes in My account." The builder checks each against what the server does (whether a new invitation or reset link replaces the earlier one) and corrects a line that would be untrue (Claude, accepted on the product owner's instruction, 2026-12-24).
- The other changes in My account use the general line of the refusal (`REFUSALS.may_have_been_saved`).
- What the pages say when no answer came at all, apart from the three lines above, stays as it is.
- Reuse `browser-tests/answer-in-turn.mjs` from story 2. Where a case says "really made", the test lets the server make the change and replaces only the reply.
