# Story 1.10: wording (frozen 2026-12-03; Claude's text, ruled with the decisions it cites, D-7, D-12, D-13, D-14, D-16 and D-17 by Kevin, the rest Claude, accepted on Kevin's instruction, 2026-12-03)

Exact text for everything new the person sees, and every refusal this story adds or reuses. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts`: a plain sentence on what happened, "Nothing was changed." where a change was refused, and the next step where there is one. A refused Administration change shows "Not saved: " followed by its reason (standing rule 11, D-17, D-18), except the invite panel's email field errors, which keep story 1.4's field-error form.

## New refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `account_email_taken` | 409 | Another account already uses that email. Nothing was changed. | An email change to an address another account holds, active or deactivated (D-11; CA-50) |
| `account_email_invited` | 409 | An invitation is waiting for that email. Nothing was changed. | An email change to an address with a live invitation (D-11) |
| `invitation_account_deactivated` | 409 | That email belongs to a deactivated account. Reactivate it in Users instead. | Inviting the email of a deactivated account (D-9; CA-10) |

## Reused (text unchanged)

| Code | New use |
|---|---|
| `user_changed` | `accountRename`, `accountEmail` with another version (D-10, D-11) |
| `account_not_found` | An unknown `userId` on the new changes and on `accountDetail` |
| `administrator_only` | The new routes for a standard user; on the page, "Not saved: access changed." (D-17) |
| `account_changed` | The new changes and `invite` with another page's `accountId` (the page then reads the session, D-18) |
| `project_not_found` | `invite` naming an unknown project (field `projects`); the page shows its own line below (D-18) |
| `invalid_input` | A malformed field of the new inputs; a repeated project or more than 200 in `projects` |
| `origin_refused` | The new changes without the app's header or from another origin |
| `not_signed_in` | An old cookie of an active account after an email change or an administrator's sign out everywhere (D-11, D-16) |
| `invitation_email_taken` | Inviting an active account's email (unchanged) |
| `last_administrator` | Unchanged; its first two sentences are also the disabled controls' reason (D-19) |

## Page (specs 4 to 7)

| Where | Text | Decision |
|---|---|---|
| Account menu item (administrators) | Administration | D-1 |
| Page heading; left-hand list; section heading | Administration; Users; Users | D-1 |
| A page mounted for a standard user, or a read answered `administrator_only` | Only an administrator can open Administration. — link: Go to Projects | D-1, D-18 |
| Users read failed | Users could not be loaded. Check the connection and try again. — button: Try again | D-2 |
| Detail read failed | This person's details could not be loaded. Check the connection and try again. — button: Try again | D-2 |
| Detail of an unknown id | `account_not_found`'s message — link: Back to Users | D-2 |
| Table caption | People on this installation | D-2 |
| Column headers | Name, Email, Role, State, Two-step verification, Projects, Last sign-in | D-2 |
| Role values (text chip, UX 17.5) | Administrator; Standard user | D-2 |
| State chips (status language) | Invited, expires ‹date›; Active; Deactivated | D-2 |
| Two-step values | On; Off (an Invited row: Off) | D-2, D-20 |
| Projects values | All projects (an administrator, an Invited administrator too); None; 1 project; ‹n› projects | D-5 |
| Last sign-in | ‹date and time›; Never (an Invited row: Never) | D-3, D-20 |
| Beyond the cap (the 2,000 accounts kept are the first in SQLite's `NOCASE` order of name, then email, which folds ASCII letters only, so for names starting with an accented letter it can differ from the order the table shows them in, the collator's; the invitations are the first 2,000 by email) | Only the first 2,000 people, by name, are shown. / Only the first 2,000 invitations, by email, are shown. | D-4 (description clarified, text unchanged: Claude's ruling, accepted on Kevin's instruction, 2026-12-04; pull request 21, review round 1, finding 11; decisions.md "Notes added while building", note 1) |
| Invite button in Users | Invite a person (story 1.4's label; opens story 1.4's panel) | D-8 |
| Invite panel, new section | Projects (optional) — hint: They are added to these projects when they accept the invitation. — each project: ‹project name› with Not added, Editor, Viewer | D-6 |
| Invite panel, no projects | There are no projects yet. | D-6 |
| Invite panel, projects not loaded | Projects could not be loaded. You can invite without them, or close and try again. | D-6 |
| Invite panel, a chosen project is gone | Not saved: one of the chosen projects is no longer on this installation. The list was read again. | D-18 |
| Detail heading; back link | ‹name›; Back to Users | D-1 |
| Detail sections | Name — Save name; Email — Change email; Installation role — Change role; Sessions — Sign out everywhere; Account — Deactivate / Reactivate | D-20 |
| Detail, memberships | Projects: ‹project name› — Editor / Viewer; None; All projects (an administrator) | D-5 |
| Status after a change | Name saved. / Email changed. Their sessions have ended. (deactivated account: Email changed.) / Role changed. / Signed out everywhere. / Deactivated. / Reactivated. They can sign in with their password. | D-15 |
| Email unchanged | That is already their email. Nothing was sent. | D-18 |
| Confirm role, to administrator | Make ‹name› an administrator? They will be able to open every project and manage every person. — Make administrator / Cancel | D-15 |
| Confirm role, to standard user | Make ‹name› a standard user? They keep only the projects they are a member of, and invitations they sent stop working. — Make standard user / Cancel | D-15 |
| Confirm deactivate | Deactivate ‹name›? They can no longer sign in, every session they have ends now, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later. — Deactivate / Cancel | D-15; criterion 7 |
| Confirm email change | Change ‹name›'s email? Every session they have ends now, and from now on they sign in with the new email. (deactivated account: Change ‹name›'s email? When they are reactivated they sign in with the new email.) — Change email / Cancel | D-11, D-15 |
| Confirm sign out everywhere | Sign ‹name› out everywhere? Every session they have ends now. Their password and two-step verification are unchanged. — Sign out everywhere / Cancel | D-15, D-16 |
| Added on oneself: demotion | This is your account: you lose Administration as soon as you confirm. | D-15 (story 1.9's D-6) |
| Added on oneself: deactivate | This is your account: you are signed out at once and cannot sign in until another administrator reactivates you. | D-15 |
| Added on oneself: email change, sign out everywhere | This is your account: this browser is signed out too. | D-15 |
| Last administrator's disabled controls | This is the only active administrator. Make another person an administrator first. | D-19 |
| Refused, role removed | Not saved: access changed. | D-17; criterion 12 |
| Refused, other reasons | Not saved: ‹the refusal's message›; after `user_changed` also a button: Read again | D-18 |
| No answer | Not known whether this was saved: there was no answer from the server. Read this person again before trying once more. | D-18; "Not saved:" until 2026-12-24 (story 12.1, story 3) |
| A change pressed while the person is still unread after no answer: the person is read first, nothing is sent, and the step (if any) stays open; shown in the section of the change pressed, or under Account when a Sign out everywhere step closes because the person read is deactivated | Not sent: this person was read again first. Check what is shown, then try once more. | D-18 (Claude's ruling, accepted on Kevin's instruction, 2026-12-04; whole-story review, finding 1); "Not saved:" until 2026-12-24 (story 12.1, story 3) |
| Browser tab title (Administration, every address under it) | Administration · Site Survey Design | D-1 (Claude's ruling, accepted on Kevin's instruction, 2026-12-04; whole-story review, finding 4; the pattern of the other pages' titles) |
| Failed or updating | Not saved: ‹the refusal's message› (`internal_error`'s or `updating`'s) | D-18 |

Dates and times are written in British English for every viewer (`Intl.DateTimeFormat` with the `en-GB` locale: day, month name and year, and for the last sign-in a 24-hour time), in the viewer's time zone, as My account's session list does. (Corrected to what the code does: Claude's ruling, accepted on Kevin's instruction, 2026-12-04; whole-story review, finding 13. Using the viewer's own locale is recorded as open in `deferred-work.md`.)

## Route summaries (`shared/routes.ts`)

| Route | Summary |
|---|---|
| `accounts` (amended) | The installation's accounts and live invitations, for a signed-in administrator: each account's identifier, name, email, installation role, whether it is active, version, whether two-step verification is on, last sign-in and number of projects; each invitation's email, name, role, expiry, inviter and number of projects; how many active administrators there are; at most 2,000 of each list, saying when more exist. |
| `accountDetail` | One account, for a signed-in administrator: as in the accounts read, with each project it is a member of and its role there. |
| `accountRename` | Changes an account's name, given the version the page read, for a signed-in administrator and the account the page shows. |
| `accountEmail` | Changes an account's email, given the version the page read, for a signed-in administrator and the account the page shows: every session it had ends; refuses an email another account holds or an invitation is waiting for. |
| `accountSignOut` | Ends every session of an account, for a signed-in administrator and the account the page shows. |
| `invite` (amended) | Invites a person by email, name and role, with optional projects and a role in each that apply when the invitation is accepted, for a signed-in administrator and the account the page shows; answers the link once, with its expiry. Replaces any earlier invitation for the email. |
