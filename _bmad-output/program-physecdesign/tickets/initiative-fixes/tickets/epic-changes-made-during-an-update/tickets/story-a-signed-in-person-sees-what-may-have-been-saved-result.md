---
title: "A signed-in person sees what may have been saved"
ticket: 3
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "e99cf87db6c678f04ac57f7a6dea9452619da363"
---

# A signed-in person sees what may have been saved: result

Paths are under `site-studio/`. No server or `shared/` code changed.

## What each page now does on `may_have_been_saved`

No page sends the change again until the person asks.

| Page | It says | It then shows |
| --- | --- | --- |
| Projects list, create (code unchanged) | "The project may have been created. Check the list before trying again." | The list, read again |
| My account, name | The general line | The account, read again. A name found saved is the field's and the menu's, also when a later read is the first to find it. One not saved stays typed, "Not saved yet."; while no read has answered, that label is not shown |
| My account, "Sign out everywhere else" | The general line | The session list, read again. When it was made, this session's new cookie is lost with the reply, so the session-ended dialog asks the person to sign in |
| My account, turning two-step verification off | The general line | The section as the server holds it, On or Off |
| Starting to turn it on | The general line | The same step, to start again |
| Turning it on, in My account | "Two-step verification may be on, but its recovery codes cannot be shown. Sign in with your authenticator app, then make new codes in My account." Found off, the general line | The section as the server holds it |
| Turning it on, in the set-up-only dialog and in the offer after a sign-in | The same line. Found off, the general line in the dialog | The session and the two-step state are read. The line stays when the dialog closes: in the session-ended dialog, then at the foot of the page until Dismiss |
| Fresh recovery codes | "New recovery codes may have been made, but they cannot be shown. The old ones may no longer work. Make new ones." | The form, to make new ones |
| Access tokens, create and revoke | Their words for no answer | The list, read again |
| A person's detail, every change | "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more." | The person, read again. A change found made clears the line |
| A person's detail, reset link | "The reset link may have been made, but it cannot be shown. Issue a new one." | The person, read again. The line stays when the link is found waiting |
| Unused links | "Not known whether this was saved: ... Check the list before trying once more." | The list, read again. A link found gone clears the line |
| Project members | "Not known whether this was saved: ... The members were read again: check them before trying once more." | The members, read again. A change found made is shown as made |
| Settings, each group | "Not known whether this was saved: there was no answer. Reload to check before saving again." | Reload |
| Test message, "Email it" | Their words for no answer | - |
| Invitation | "The invitation may have been made, but its link cannot be shown. Make a new one." | What was typed stays, and Users is read again |

"The general line" is `REFUSALS.may_have_been_saved`.

## Verification & AC Proof

"Sweep" is `server-tests/may-have-been-saved-text.test.ts`: each client function is given the server's own reply, and its exact line, its outcome and its one request are checked. Browser tests are in `browser-tests/may-have-been-saved.spec.mjs` unless another file is named. "Made" means that the server really made the change and only its reply was replaced, with its cookies withheld.

| ID | Implementation | Executed test | Observed result |
| --- | --- | --- | --- |
| E01-REQ-08, creating a project | `src/projects/projectsClient.js` (`createOutcome`, unchanged) | Browser `:109`; sweep `createProject` | Pass |
| E01-REQ-08, name | `src/account/accountClient.js:215`; `src/account/MyAccount.jsx` (`ProfileSection`) | Browser `:127` (made and not), `:162` (the read fails, then My account is opened again); sweep `changeName` | Pass |
| E01-REQ-08, "Sign out everywhere else" | `src/account/accountClient.js:215` | Browser `:188` (made and not); sweep `endOtherSessions` | Pass |
| E01-REQ-08, turning two-step verification off | `src/account/twoStepClient.js:190`; `MyAccount.jsx` (`TurnOffForm`) | Browser `:223` (made and not); sweep `turnOffTwoStep` | Pass |
| E01-REQ-08, starting to turn it on | `src/account/twoStepClient.js:190` | Browser `:223`; sweep `startTwoStep` | Pass |
| E01-REQ-08, a person's changes | `src/admin/usersClient.js:392` | Browser `:418` (role, made and not), `:442` (requirement, made and not); sweep, one test for each of the 9 changes the row names | Pass |
| E01-REQ-08, cancelling a link | `src/admin/usersClient.js:392` | Browser `:531` (Unused links, made and not); sweep `cancelInvitation`, `cancelResetLink` | Pass |
| E01-REQ-08, project members | `src/admin/membersClient.js:201` | Browser `:556` (role, made and not); sweep `addProjectMember`, `changeProjectMemberRole`, `removeProjectMember` | Pass |
| E01-REQ-08, Settings | `src/admin/settingsClient.js:405` | Browser `:580`; sweep, one for each of the 5 groups | Pass |
| E01-REQ-08, the test message and "Email it" | `src/admin/settingsClient.js:405`; `src/admin/invitationClient.js` (`emailOutcome`, unchanged) | Sweep `settingsEmailTest`, `emailInvitation` | Pass |
| E01-REQ-08, one's own account | `src/admin/UserDetail.jsx` (unchanged rule) | Browser `:466` (sign out everywhere, made) | Pass |
| E01-REQ-13, invitation | `src/admin/invitationClient.js:169`; `src/admin/InvitePanel.jsx:184` | Browser `:501`; sweep `createInvitation` | Pass |
| E01-REQ-13, reset link | `src/admin/usersClient.js:554`; `src/admin/UserDetail.jsx:751` | Browser `:480`; sweep `issueResetLink` | Pass |
| E01-REQ-13, access token | `src/account/accessTokensClient.js:111` | `browser-tests/access-tokens.spec.mjs:986` (really made); sweep `createAccessToken`, `revokeAccessToken` | Pass |
| E01-REQ-13, fresh recovery codes | `src/account/twoStepClient.js` (`freshRecoveryCodes`) | Browser `:255`; sweep `renewRecoveryCodes` | Pass |
| E01-REQ-13, two-step verification turned on | `src/account/twoStepClient.js:307`; `src/main.jsx` (`setupMayBeOn`); `MyAccount.jsx` | Browser `:255` (My account), `:320`, `:344`, `:355`, `:374` (the dialog that requires it), `:387` (the offer); sweep `confirmTwoStep`. Each reads the session again | Pass |
| E01-REQ-09 | No page sends by itself | Every browser test above but `:162` counts the requests, again half a second after the tab is shown again | Pass |
| INV-2 | As above | Sweep, first test: its table must name every `change` and `sending` operation of `server/objects/operations.ts`, so one added later fails. No line holds "not saved", "not sent" or "could not be reached" | Pass |

### Faults put in and taken out again

| Fault | Tests that failed |
| --- | --- |
| A: the seven client files as before the story | 31 of 74 client tests; 15 of the 18 browser tests then written |
| B: the pages as before the story, the clients kept | The 9 browser tests of what the pages do: name (2), turning off, turning on, the required dialog (3), reset link, invitation |
| C: a request answered 500 is sent again by itself | 17 of 18 browser tests (all but the one that counts nothing) |
| D: the source before the review's fixes | The 3 tests written for them: `:162`, `:374`, `:387` |

### Commands

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 1,713 passed |
| `npm run build` | Pass |
| `vitest` on `may-have-been-saved-text`, `account-page-text`, `two-step-page-text` | 74 passed |
| `npm run test:browser:built -- may-have-been-saved access-tokens account.spec two-step.spec two-step-required two-step-everyone user-detail user-tokens users-links users-invite project-members pending-input session-in-place settings.spec projects.spec --project=chromium` | 471 passed, 0 failed, 54.3 min |

The built app was looked at in 26 states at 1280 px and 375 px: every line reads as written and no page scrolls sideways. The offer's state was added afterwards and shows the same notice.

Existing tests changed only where the three ruled lines changed.

## Rulings

- Ruling: after "Two-step verification may be on" a read that finds it off changes the line to the general one (Claude, builder) - telling a person to sign in with an authenticator app that is not set up would be untrue.
- Ruling: for the set-up-only dialog and the offer, the page keeps that line, in the session-ended dialog and then in the place of the password-reset notice (Claude, builder) - the read after the reply closes those dialogs, and a set-up that was owed gives the session a new cookie that is lost with the reply, so the line would be gone before it is read. This needed a small change in `src/main.jsx`.
- Ruling: "Not saved yet." beside the name is not shown while it is not known (Claude, builder) - `REVIEW.md`, first question.
- Ruling: the reset link keeps its line only for this reply. After no answer at all, a link found waiting still clears the line (Claude, builder) - the ticket keeps what pages do after no answer.
- Ruling: the wording of the epic and the ticket holds as written (Claude, builder). A new invitation deletes the earlier one for the same email (`server/installation/invitationStore.ts`), and a new reset link cancels the earlier one (`resetLinkStore.ts`), so "make a new one" is safe advice.
- Ruling: the rows for the three changed lines in the two Administration `wording.md` files were corrected with the date (Claude, builder) - the tests cite those files as the source of the words.

## Review

Medium, two independent reviewers (source with its callers; tests), both asked for on `opus` at medium effort. Both reported Opus 5.6; neither could tell its effort. Coverage matched the assignments.

| Finding | Outcome |
| --- | --- |
| Medium: a name saved but not found so by the read right after it was called "Not saved yet." when My account was opened again | Fixed; `:162` |
| Low to medium: the "may be on" line was dropped when the session could not be read right after the reply | Fixed; `:374` |
| Low to medium: the offer after a sign-in did not read the state again | Fixed; `:387` |
| Medium (test): the "Sign out everywhere else" test would pass with an old session list | Fixed: it checks that the other session's row is gone |
| Low (test): the invitation test's last count could pass before Users was read again | Fixed: it waits for that read |

No finding was rejected. The fixes were not reviewed again. `npm run typecheck` was reported to the reviewers as passing before the new test file existed; that file then had three type errors, which are fixed.

## Not verified

- WebKit, Firefox and the other browser files: left to CI.
- A real update stopping a request while a page waits. Story 1 proves when the server sends the reply.
- "Email it" and the test message in a browser: client tests only, as the ticket asks.

## Leftover notes

- When the read after a change also fails, the next press reads the person first and says "Not saved: this person was read again first. ..." (`DETAIL_MESSAGES.readFirst`). That is true of the press, but it can be taken to mean the change before it. It is not one of the three lines ruled on, so it is left.
- After no answer at all, a reset link that was made still clears the line though nobody saw the link (above).
- After "Sign out everywhere else" was made and its reply lost, the session whose cookie was lost stays in the list until it ends or the person signs it out. The epic accepts this for sign-in.
- The offer on the invitation page shows the "may be on" line but does not read the state again: that page is story 2's and must not change.
- A name typed with a space at its end, saved without its reply, and first found by a later read is still offered as unsaved: only the read right after the reply compares without the space.
