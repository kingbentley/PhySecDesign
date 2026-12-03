# Story 1.10: wording (draft, awaiting rulings)

Exact text for everything new the person sees, and every refusal this story adds or reuses. ‹…› marks a value filled in. All of it is Claude's draft and is ruled with the decision it cites. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22). Style follows `shared/refusal.ts`: a plain sentence on what happened, "Nothing was changed." where a change was refused, and the next step where there is one. A refused Administration save shows "Not saved: " followed by its reason (standing rule 11, D-15).

## New refusals (`shared/refusal.ts`)

| Code | Status | Message | When |
|---|---|---|---|
| `account_email_taken` | 409 | Another account already uses that email. Nothing was changed. | An email change to an address another account holds, active or deactivated (D-10; CA-50) |
| `account_email_invited` | 409 | An invitation is waiting for that email. Nothing was changed. | An email change to an address with a live invitation (D-10) |
| `invitation_account_deactivated` | 409 | That email belongs to a deactivated account. Reactivate it in Users instead. | Inviting the email of a deactivated account (D-8; CA-10) |

## Reused (text unchanged)

| Code | New use |
|---|---|
| `user_changed` | `accountRename`, `accountEmail` with another version (D-9, D-10) |
| `account_not_found` | An unknown `userId` on the three new changes |
| `administrator_only` | The new routes for a standard user; on the page, shown as "Not saved: access changed." (D-15) |
| `account_changed` | The new changes and `invite` with another page's `accountId` |
| `project_not_found` | `invite` naming an unknown project (field `projects`) (D-6) |
| `invalid_input` | A malformed field of the new inputs; a repeated project in `projects` |
| `origin_refused` | The new changes without the app's header or from another origin |
| `not_signed_in` | An old cookie after an email change or an administrator's sign out everywhere (D-10, D-14) |
| `invitation_email_taken` | Inviting an active account's email (unchanged) |
| `last_administrator` | Unchanged; its first sentence is also the disabled controls' reason (D-16) |

## Page (specs 4 to 6)

| Where | Text | Decision |
|---|---|---|
| Account menu item (administrators) | Administration | D-1 |
| Page heading; left-hand list; section heading | Administration; Users; Users | D-1 |
| Standard user at an Administration address | Only an administrator can open Administration. — link: Go to Projects | D-1 |
| Users read failed | Users could not be loaded. Check the connection and try again. — button: Try again | D-2 |
| Table caption | People on this installation | D-2 |
| Column headers | Name, Email, Role, State, Two-step verification, Projects, Last sign-in | D-2 |
| Role values | Administrator; Standard user | |
| State chips (status language, UX 17.5) | Invited, expires ‹date›; Active; Deactivated | D-2 |
| Two-step values | On; Off (an Invited row: Off) | D-2 |
| Projects values | All projects; None; 1 project; ‹n› projects | D-5 |
| Last sign-in | ‹date and time›; Never | D-3 |
| Beyond the cap | Only the first 2,000 people are shown. | D-4 |
| Invite button in Users | Invite a person (story 1.4's label; it opens story 1.4's panel) | D-7 |
| Invite panel, new section | Projects (optional) — hint: They are added to these projects when they accept the invitation. — each project: ‹project name› with a choice of Not added, Editor, Viewer | D-6 |
| Invite panel, no projects exist | There are no projects yet. | D-6 |
| Detail heading; back link | ‹name›; Back to Users | D-1 |
| Detail sections | Name — Save name; Email — Change email; Installation role — Change role; Sessions — Sign out everywhere; Account — Deactivate / Reactivate | D-17 |
| Detail, memberships | Projects: ‹project name› — Editor / Viewer; None; All projects, as an administrator | D-5 |
| Status after a change | Name saved. / Email changed. Their sessions have ended. / Role changed. / Signed out everywhere. / Deactivated. / Reactivated. They can sign in with their password. | D-13 |
| Confirm role, to administrator | Make ‹name› an administrator? They will be able to open every project and manage every person. — Make administrator / Cancel | D-13 |
| Confirm role, to standard user | Make ‹name› a standard user? They keep only the projects they are a member of, and invitations they sent stop working. — Make standard user / Cancel | D-13 |
| Confirm deactivate | Deactivate ‹name›? They can no longer sign in, every session they have ends now, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later. — Deactivate / Cancel | D-13; criterion 7 |
| Confirm email change | Change ‹name›'s email? Every session they have ends now, and from now on they sign in with the new email. — Change email / Cancel | D-10, D-13 |
| Confirm sign out everywhere | Sign ‹name› out everywhere? Every session they have ends now. Their password and two-step verification are unchanged. — Sign out everywhere / Cancel | D-14, D-13 |
| Added when acting on oneself: demotion | This is your account: you lose Administration as soon as you confirm. | D-13 (story 1.9's D-6) |
| Added when acting on oneself: deactivate | This is your account: you are signed out at once and cannot sign in until another administrator reactivates you. | D-13 |
| Added when acting on oneself: email change, sign out everywhere | This is your account: this browser is signed out too. | D-13 |
| Last administrator's disabled controls | This is the only active administrator. Make another person an administrator first. | D-16 |
| Refused save, role removed | Not saved: access changed. | D-15; criterion 12 |
| Refused save, other reasons | Not saved: ‹the refusal's message›; for `user_changed` also a button: Read again | D-15 |

Dates and times use the viewer's locale through `Intl.DateTimeFormat` with the date and a short time, as My account's session list does.

## Route summaries (`shared/routes.ts`, read by people in the route list)

| Route | Summary |
|---|---|
| `accounts` (amended) | The installation's accounts and live invitations, for a signed-in administrator: each account's identifier, name, email, installation role, whether it is active, version, whether two-step verification is on, last sign-in and project memberships; each invitation's email, name, role, expiry, inviter and projects; at most 2,000 of each, saying when more exist. |
| `accountRename` | Changes an account's name, given the version the page read, for a signed-in administrator and the account the page shows. |
| `accountEmail` | Changes an account's email, given the version the page read, for a signed-in administrator and the account the page shows: every session it had ends; refuses an email another account holds or an invitation is waiting for. |
| `accountSignOut` | Ends every session of an account, for a signed-in administrator and the account the page shows. |
| `invite` (amended) | Invites a person by email, name and role, with optional projects and a role in each that apply when the invitation is accepted, for a signed-in administrator and the account the page shows; answers the link once, with its expiry. Replaces any earlier invitation for the email. |
