# Story 1.7: wording (frozen 2026-11-30; Claude's text, ruled with D-7, D-9 and D-12, Claude, accepted on Kevin's instruction, 2026-11-30, except where marked as the story's)

Exact text for every screen part, message and refusal this story adds. ‹…› marks a value filled in. Text reused unchanged is marked (reused) with its source. A builder adds no other text; anything missing is raised, not invented. No message repeats what was typed (AD-22); only the project's stored name is shown back, as a name.

## Refusals (`shared/refusal.ts`)

| Code | Status | Message |
|---|---|---|
| `project_not_found` | 404 | This project is not on this installation, or you do not have access to it. |

Reused: `not_signed_in` ("Sign in to do this."), `administrator_only` ("Only an administrator can do this."), `account_changed` (story 1.6), `invalid_input` (field `name`, `id` or `accountId`), `origin_refused`, `updating`.

## Account menu

- New link, above "My account", for every signed-in person: "Projects". On the list page it carries `aria-current="page"`.

## Projects list (S-28)

- Document title: "Projects · Site Survey Design". Heading "Projects".
- Testing notice (D-12), label "Testing only" with an icon; text: "This build keeps project data only in this browser, and every project shows the same data under the name last saved in it. Do not use it for real project data."
- Button "Create project" (administrators only).
- Each project: a link whose text is the project's name, and beside it "Created ‹date›" (the date in the local format story 1.4's expiry wording uses, without the time).
- Empty, standard user (the story's text): "You have not been added to a project yet. Ask an administrator."
- Empty, administrator (D-7): "There are no projects yet."
- Loading: "Loading projects…"
- Load failure: "The projects could not be loaded. Check the connection and try again." Button "Try again".

### Create project form (D-9)

- Field "Project name", hint "1 to 120 characters. Two projects can have the same name."
- Field messages: empty "Enter a project name."; too long "Use at most 120 characters."
- Buttons "Create", "Cancel"; while sending "Creating…".
- Success (status region): "Project created."
- No answer: "The project may have been created. Check the list before trying again."
- Refusals: the reply's message, by the field when it names `name`, else by the form.

## Project page (D-8)

- While opening: "Opening the project…"
- Document title once read: "‹project name› · Site Survey Design".
- Not found: heading "Project not found", text the `project_not_found` message, link "Go to projects" (to `/projects`).
- Load failure: "The project could not be loaded. Check the connection and try again." Button "Try again".
- Claim failure, blocked by another tab (D-4): "Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again." Button "Try again".
- Claim failure, any other cause (D-4): "Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data." Button "Try again".
- Every state above shows the header with the brand and the account menu (D-8).
