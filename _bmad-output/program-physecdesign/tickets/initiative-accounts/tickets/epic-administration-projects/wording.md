# Story 1.12: wording (ruled 2026-12-06 with the decisions it cites; Claude's text, D-9 and D-10 ruled by Kevin, the rest Claude, accepted on Kevin's instruction; frozen 2026-12-06; the text itself not yet seen by Kevin)

Exact text for everything new the person sees, and every refusal this story shows. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22); names shown are stored names. Style follows `shared/refusal.ts` and stories 1.7, 1.10 and 1.11's wording files: a plain sentence on what happened, and the next step where there is one. A refused Administration change shows "Not saved: " followed by its reason (standing rule 11; story 1.10's D-17, D-18). Dates are written as story 1.10's wording file says (`en-GB`, the viewer's time zone): day, month name and year.

## Refusals

No new code. Reused, text unchanged:

| Code | Where it now shows |
|---|---|
| `administrator_only` | The Projects read, and any members change, for a standard user or a demoted administrator; on the page, "Not saved: access changed." (story 1.10's D-17) |
| `member_exists` | Add, when the person became a member meanwhile (D-12) |
| `membership_changed` | Make Editor / Make Viewer and Remove on a stale row (D-12) |
| `account_deactivated` | Add, when the person was deactivated meanwhile (D-12, D-13) |
| `account_not_found` | Add, for an account that no longer exists (unreachable: accounts are never deleted; mapped for completeness) |
| `project_not_found` | An unknown project's members address, and a change to a project gone meanwhile (D-5, D-12) |
| `account_changed`, `not_signed_in`, `access_changed`, `invalid_input`, `updating`, `internal_error` | As story 1.10's D-17, D-18 map them |

## Left-hand list (spec 2)

| Where | Text | Decision |
|---|---|---|
| Items, in order | Users; Projects | D-1 |

## Projects table (S-31, `/administration/projects`, spec 2)

| Where | Text | Decision |
|---|---|---|
| Section heading | Projects | D-1 |
| Browser tab title | Administration · Site Survey Design (story 1.10's, unchanged) | D-1 |
| While reading | Loading projects… (story 1.7's, reused) | D-2 |
| Read failed (text; button) | Projects could not be loaded. Check the connection and try again. (new; the projects list's line begins "The projects…"); Try again | D-2 |
| A members address before spec 3a (spec 2's branch) | Back to Projects (the same link as on the members page) | D-1 |
| Read answered `administrator_only` (Projects or a members page) | story 1.10's standard user's text and Go to Projects, reused | D-1 |
| Table caption | Projects on this installation | D-2 |
| Column headers | Name, Members, Created | D-2 |
| Members values | None; 1 member; ‹n› members (‹n› with `en-GB` grouping) | D-2 |
| Created value | ‹day› ‹month› ‹year› | D-2 |
| No projects | There are no projects yet. (story 1.7's, reused) | D-2 |
| Beyond the cap | Only the first 2,000 projects, by name, are shown. | D-2 |
| Button | Create project (story 1.7's, reused) | D-4 |
| Create form | story 1.7's, reused unchanged: label "Project name", hint "1 to 120 characters. Two projects can have the same name.", "Enter a project name.", "Use at most 120 characters.", buttons "Create" / "Creating…" and "Cancel", no answer "The project may have been created. Check the list before trying again." | D-4 |
| After creating (status) | Project created. (story 1.7's, reused) | D-4 |

## A project's members (S-31, `/administration/projects/‹id›`, specs 3a and 3b)

| Where | Text | Decision |
|---|---|---|
| Back link | Back to Projects | D-5 |
| Heading | ‹project name› (empty until the project read answers) | D-5 |
| While reading (each beside its own part) | Loading the project…; Loading members…; Loading people… | D-5, D-6 |
| Link | Open project | D-5 |
| Line about administrators (always shown) | Administrators open every project as an Editor, member or not. A role given to an administrator here applies if they become a standard user. | D-9 (Kevin's) |
| Project read failed | This project could not be loaded. Check the connection and try again. — button: Try again | D-5 |
| Unknown project (heading; text; link) | Project not found; `project_not_found`'s message; Back to Projects | D-5 |
| Members section heading | Members | D-5 |
| Table caption | People who can open this project | D-5 |
| Column headers | Name, Email, Role, State, Added, (no header text; visually hidden "Actions") | D-5 |
| Role values | Editor; Viewer | D-5 |
| Beside an administrator's name | the Administrator role chip (story 1.10's, reused) | D-9 (Kevin's) |
| State values (status chips) | Active; Deactivated (story 1.10's, reused) | D-13 |
| Added value | ‹day› ‹month› ‹year› | D-5 |
| No members | No one is a member of this project yet. Administrators can still open it. | D-5 |
| Members read failed | The members could not be loaded. Check the connection and try again. — button: Try again | D-5 |
| Row buttons | Make Viewer (accessible name "Make Viewer: ‹name› (‹email›)"); Make Editor ("Make Editor: ‹name› (‹email›)"); Remove ("Remove: ‹name› (‹email›)") | D-7, D-8 |
| Remove step (heading; text; buttons) | Remove ‹name› from ‹project›?; They can no longer open this project. Everything they entered in it stays, with their name on it.; Remove / Cancel | D-8; criterion 4 |
| Remove step, oneself (added line) | This is your account: you still open every project as an administrator. | D-8, D-9 |
| Remove step, another administrator (added line) | They are an administrator, so they can still open this project as an Editor. | D-8, D-9 |
| Add section heading | Add a member | D-6 |
| Person field (label; first option; option) | Person; Choose a person; ‹name› (‹email›), an administrator's ‹name› (‹email›) — Administrator | D-6, D-9 |
| Role group (legend; options) | Role; Editor, Viewer (Viewer chosen at first) | D-6 |
| Button; while sending | Add; Adding… | D-6 |
| No person chosen (field check) | Choose a person. | D-6 |
| No one left to add | Everyone who can be added is already a member. | D-6 |
| People cut at the cap | Only the first 2,000 people, by name, can be chosen. | D-6 |
| People read failed | People could not be loaded, so no one can be added now. — button: Try again | D-6 |
| Status after adding | ‹name› was added as an Editor. / ‹name› was added as a Viewer. | D-12 |
| Status after a role change | ‹name› is now an Editor. / ‹name› is now a Viewer. | D-12 |
| Status after removing | ‹name› was removed from this project. Their earlier entries stay. | D-12; criterion 4 |
| Stale refusal (`member_exists`, `membership_changed`, `account_deactivated`, `account_not_found`) | Not saved: ‹the refusal's message› — button: Read again | D-12 |
| Role removed | Not saved: access changed. (story 1.10's, reused) | D-12 |
| No answer | Not known whether this was saved: there was no answer from the server. The members were read again: check them before trying once more. | D-12; "Not saved:" until 2026-12-24 (story 12.1, story 3) |
| No answer, and the read after it did not answer | Not known whether this was saved: there was no answer from the server. Read the members again before trying once more. — button: Read again | D-12; "Not saved:" until 2026-12-24 (story 12.1, story 3) |
| Other refusals | Not saved: ‹the refusal's message› | D-12 |

## A user's detail (spec 4)

| Where | Text | Decision |
|---|---|---|
| Administrator's projects | Projects: All projects, as an administrator. | D-10 (Kevin's) |
| Administrator's memberships (label; each item; none) | Member of:; ‹project› — Editor / ‹project› — Viewer (story 1.10's item, reused); Member of: no project. | D-10 (Kevin's) |
| Demotion step, added paragraph | They will keep: ‹project› (Editor), ‹project› (Viewer). (more than ten: the first ten, then "and ‹n› more") / They are not a member of any project, so they will see none until added. | D-10 (Kevin's) |
| Each membership's project name | a link to the project's members page; text unchanged | D-18 |

## Route summary (`shared/routes.ts`)

| Route | Summary |
|---|---|
| `allProjects` | Every project of this installation, for a signed-in administrator: each project's identifier, name, creation time and number of members, sorted by name, then creation time; at most 2,000, saying when more exist. |
