# Story 1.12: decisions (draft, awaiting rulings)

**Not ruled.** Every item below is open, with options, pros and cons and a recommendation marked **Recommended**. Each says whose ruling it should be: **Kevin's** (it touches one of Kevin's own rulings or an open product question of his) or **Claude** (the orchestrator rules it as "Claude, accepted on Kevin's instruction"). **Flag** marks a Claude item that changes another story's ruling, reply shape or scope, or reads a criterion narrowly, so the orchestrator reads it before ruling. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `8ea67c1` (`develop`, story 1.11 merged by pull request 23), as read on 2026-12-06 (`brownfield.md`). The spec review's accepted findings are applied, as `review-spec.md` records (three lenses, 54 findings); the options and recommendations below include them.

## All decisions at a glance

| D | Question | Recommended (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | Addresses and the left-hand list | `/administration/projects` and `/administration/projects/<id>`, beside Users' two; the list holds Users and Projects | Claude | story 1.10's D-1 |
| D-2 | What the Projects table reads and shows | A new administrator-only read `allProjects`: every project's name, creation time and member count, sorted as the projects list, capped at 2,000 | Claude | story 1.7's D-2 |
| D-3 | The projects list's paging (accepted limit 1.7 row 6) | Not paged here; handed to story 2.1, which rewrites that list's reply | Claude, **Flag** | Kevin's rule of 2026-12-04 |
| D-4 | Create project in Administration | Story 1.7's form, extracted into one component used by both pages; the new row takes focus | Claude | story 1.7's D-9 |
| D-5 | The members page | Its own address in place of the table: project name, Open project, the members table, Add a member | Claude | UX S-31 |
| D-6 | Choosing the person to add | A list of active accounts that are not members, from the Users read; role Viewer by default | Claude | story 1.8's D-10 |
| D-7 | Changing a role | One button per row, Make Editor or Make Viewer, acting at once with the version read | Claude | standing rule 1 |
| D-8 | Removing | Confirm first, saying earlier entries stay; anyone may be removed, oneself and the last Editor included | Claude | criterion 4 |
| D-9 | Administrators among a project's members | Listed with their stored role and an Administrator chip; can be added, changed and removed like anyone; one line says what that role means for them | **Kevin's** | story 1.8's D-10, D-11; CG-10; accepted limit 1.8 row 15 |
| D-10 | Administrators' memberships in Users and a user's detail | The detail and the demotion step name the projects an administrator is a member of; the Users column stays "All projects" | **Kevin's** | story 1.10's D-5; deferred entry 932 |
| D-11 | Reply shapes and reading again | Story 1.8's routes unchanged; the page reads the members again after every change | Claude | deferred entry 860; accepted limits 1.8 row 15, 1.9 row 9 |
| D-12 | Every other outcome of a members change | Story 1.10's D-17, D-18 mapping; stale refusals with Read again; no answer reads again and checks whether it landed | Claude | story 1.10's D-17, D-18 |
| D-13 | Deactivated and invited people | A deactivated member is listed, can change role and be removed, cannot be added; invited people are not offered | Claude | story 1.9's D-7 |
| D-14 | Criterion 5's reading | No members control anywhere for a standard Editor: Administration's new addresses show the standard user's text and send nothing | Claude, **Flag** | story 1.10's D-17 latch |
| D-15 | Restore statement | No new kind of record | Claude | standing rule 9 |
| D-16 | Hand-offs | Dated lines for story 1.14 (log entries), 1.19 (tokens) and 2.1 (columns, list paging) | Claude | |
| D-17 | A Users-read `projectCount` counting removed projects (deferred entry 907) | Taken now: count only memberships of existing projects | Claude | story 1.10's D-5 |
| D-18 | Links between Users and Projects | A member's name opens their detail; a detail's memberships open the project's members | Claude | story 1.10's D-5 |

## Kevin's items

- **D-9** answers the open question on Kevin's list: how administrators' own project memberships are shown and changed, when the gate admits an administrator to every project as Editor whatever is stored (story 1.8's D-11). It decides accepted limit 1.8 row 15's first half.
- **D-10** answers deferred entry 932 (story 1.10's whole-story review, finding 12), which names Kevin as its owner for a product ruling.

## Flags (for the orchestrator before ruling)

- **D-3** applies Kevin's rule of 2026-12-04 to accepted limit 1.7 row 6 by moving its owner to story 2.1 rather than doing it here.
- **D-14** reads criterion 5 as met by Administration's standard-user view, which story 1.10 already built; nothing new appears on the project page.

## Decisions

1. **D-1 Addresses and the left-hand list** (Claude).
   - (a) **Recommended.** `administrationAddress.js` gains `PROJECTS_PATH` = `/administration/projects` (the table) and `/administration/projects/<id>` (one project's members, the id decoded once, as `userPath` does), with `projectAdminPath(id)`; every other address under `/administration` is still replaced by `/administration/users` (story 1.10's D-1), `/administration/projects/` and a multi-segment id included. The left-hand list holds Users then Projects; the current one has `aria-current="page"` on its own table and `"true"` at a detail or members page (story 1.10's finding 7). The page's latch (story 1.10's D-17), its tab title and its standard user's text apply unchanged at the new addresses; a standard user there sends no Administration request. A members address whose segment is not a lower-case UUID (`PROJECT_ID_PATTERN`, copied into the address module, which has no imports, and pinned equal to `shared/projects.ts`'s by its unit test) is replaced by `/administration/projects`, so no request is sent that `invalid_input` would refuse for ever (review E1).
     The page's own reads by view (reviews E2–E5, A4, A12): the page's Users read runs only at the Users and detail views (the Projects view needs none; the members page reads people itself, D-6). Each new view takes a `refresh` prop, raised when the session-ended or set-up-only dialog closes over it as the same account (as `UserDetail` gets `detailRefresh`), and reads again then. Any read of a new view answered `administrator_only` (a demotion seen on Try again, Read again or a read after a change) shows the standard user's text in place of the section and brings the session read, as the Users view does; at a members page that outcome wins over the project read's `project_not_found`, which a demoted non-member also gets. The promotion effect reads the current view again, not only Users.
     - Pros: story 1.10's tested pattern; each view has an address that survives a reload and can be linked.
     - Cons: the address module and the page's view switch change.
   - (b) Projects as a tab inside Users' address. Cons: no address per project; Back cannot return to the table.

2. **D-2 What the Projects table reads and shows** (Claude).
   - (a) **Recommended.** A new route `allProjects` GET `/api/v1/projects/all`, class `administratorOnly`, no project field, no page binding, input `{}`, reply `{ projects: [{ id, name, createdAt, memberCount }], projectsTruncated }`. `ProjectStore` reads every project with, per project, the count of membership rows with a role (deactivated accounts and administrators included, so the count matches the members page, D-9, D-13), sorts with story 1.7's `sortProjects` (name by the collator, then creation time, then id) and keeps the first 2,000 (`PROJECTS_READ_LIMIT`), `projectsTruncated` saying when more exist. The cut is made after the sort in TypeScript, so it has none of the Users read's accent limit (accepted limit 1.10 row 2). The table: caption, columns Name (a link to the project's members, D-5), Members ("None", "1 member", "‹n› members"), Created (the date as story 1.7's `createdLine` gives it, without the word); "There are no projects yet." when empty; the truncation line when flagged. Loading shows "Loading projects…"; a failed read its own new line ("Projects could not be loaded. …") and Try again, as the projects list. Two projects with one name are two rows with one link text, told apart by the date (limit 8; review A15).
     - Pros: one read; standard users' `projects` reply untouched; the count needs no request per project.
     - Cons: one more route for story 1.19 to test with tokens (D-16).
   - (b) Add `memberCount` to the `projects` list read for administrators. Cons: changes a reply story 1.7 and 1.8's tests pin (every mocked reply), and gives standard users' reply a field they never see.
   - (c) The table reads the projects list, then the members of each project. Cons: a request per project.
   - (d) Show member names in the cell. Cons: unbounded width; the members page lists them.

3. **D-3 The projects list's paging** — **Flag** (Claude; accepted limit 1.7 row 6 names "Story 1.12 or 2.1 if needed"; Kevin's rule of 2026-12-04: deferred work due in the proof of concept is done by the story that owns it).
   - (a) **Recommended.** The S-28 projects list stays unpaged here; a dated line moves the row's owner to story 2.1, which changes that list's reply anyway (scope name, scope state and last activity per project) and is the last proof-of-concept story to touch it. The Administration table is capped (D-2).
     - Pros: the list is reshaped once, by the story that reshapes it.
     - Cons: the row stays open one story longer.
   - (b) Cap the projects list at 2,000 now, with a truncation line. Pros: closes the row. Cons: changes story 1.7's reply and page, and every mocked reply, for sizes the proof of concept never reaches; story 2.1 changes it again.

4. **D-4 Create project in Administration** (Claude; story 1.7's D-9 form, story 1.9's D-10 outcomes).
   - (a) **Recommended.** `ProjectsPage.jsx`'s `CreateForm` moves unchanged into `src/projects/CreateProjectForm.jsx` and both pages use it; `projectsClient.js`'s `createProject` and wording are reused as they are. In Administration, Create project sits above the table and opens the form in place; on success the table is read again (the row shown from the reply if that read fails, as the list does), focus goes to the new row's link, the form closes and "Project created." is announced on the table's status line. A refusal keeps the form and the name, as on the list. The projects list's behaviour and texts do not change. Details (reviews A3, A5, A9, E19, E20): the form's outcomes stay story 1.7's in both places (its alert shows the refusal's own message; `administrator_only` and `account_changed` bring the session read), a deliberate exception to the "Not saved:" lines of D-12, since the form is one component and story 1.9's D-10 already ruled its texts; `CreateProjectForm.jsx` imports `projects.css`, so the form is styled on a load straight into Administration; Cancel returns focus to Create project by script; a late success after no answer reads the table again with no status; the row shown from the reply when the read fails is `{ id, name, createdAt: now, memberCount: 0 }`; if the new project is beyond the cap, focus goes to the status line.
     - Pros: one form, tested once on each page; criterion 2 at little cost.
     - Cons: `ProjectsPage.jsx` changes, so `projects.spec.mjs` runs with spec 2.
   - (b) A second form in Administration. Cons: two copies of the same rules and outcomes.
   - (c) After creating, open the new project's members page. Pros: adding people is the usual next step. Cons: moves the person away from the table they were on; S-28's create stays on the list; an extra click is the price of (a).

5. **D-5 The members page** (Claude; UX S-31 "A project's row opens its members").
   - (a) **Recommended.** At `/administration/projects/<id>`, in place of the table, as a user's detail replaces Users: "Back to Projects"; the project's name as heading (read with story 1.7's `project` read, which an administrator passes as Editor); an "Open project" link to `/projects/<id>`; the line about administrators (D-9); the members table (caption; Name, a link to the person's detail, D-18; Email; Role, text; State, the Active or Deactivated chip; Added, the date; and an actions column with a visually hidden header: Make Editor or Make Viewer, Remove); "No one is a member of this project yet. Administrators can still open it." when empty; then Add a member (D-6). One status line for the page's outcomes, always rendered with `role="status"`, scoped by its own class for tests. An unknown id shows "Project not found" with `project_not_found`'s message and Back to Projects. The members read and the people read (D-6) run beside the project read; each shows its loading line while out, and each failure its own line and Try again. The heading is empty until the project read answers.
     - Pros: one page, the detail pattern people already use; a deep link per project.
     - Cons: three reads for one page (each a GET, cheap).
   - (b) Rows that expand in the Projects table. Cons: no address; a long table with an open form inside it.
   - (c) A dialog over the table. Cons: no address; nested confirmation in a modal.

6. **D-6 Choosing the person to add** (Claude; story 1.8's D-10 takes `memberId`, an account id).
   - (a) **Recommended.** Add a member: a `<select>` labelled "Person", first option "Choose a person", then every active account of the Users read (`accounts`, story 1.10's D-2) that is not a member of the project, as "‹name› (‹email›)" in the read's order, an administrator's with " — Administrator" (D-9); a Role radio group, Editor and Viewer, Viewer chosen at first (least access); Add. "Choose a person." when none is chosen, nothing sent. "Everyone who can be added is already a member." when no one is left. When the Users read is truncated: "Only the first 2,000 people, by name, can be chosen." A failed people read shows its line and Try again beside the form; the members table still works. After a successful add the choice is cleared and the role goes back to Viewer. Details (reviews E6, E8, E9, E10): the members page reads people itself (`readUsers`); whether a member is an administrator (the chip, D-8's lines) comes from that read by `accountId`, and a member it does not hold (read failed, still out, or beyond its cap) gets no chip and the plain Remove text; the add form is held until the members read has answered, so members can be left out; after any read, a chosen person no longer offered resets the choice to "Choose a person" (the role is kept); when no one is left but the Users read is truncated, the cap line shows instead of "Everyone who can be added is already a member."
     - Pros: no new route; the server's own refusals cover a list that went stale; names and emails tell people apart.
     - Cons: a long list on a large installation; the 2,000 cap.
   - (b) Type an email; a new route resolves it. Cons: a new route and refusal; a typed email must never be repeated back (AD-22).
   - (c) Editor by default. Pros: the usual role for a team member. Cons: grants editing by a missed click.

7. **D-7 Changing a role** (Claude).
   - (a) **Recommended.** Each row has one button for the other role: "Make Viewer" on an Editor, "Make Editor" on a Viewer, with accessible names that begin with the visible label and name the person by name and email ("Make Viewer: ‹name› (‹email›)"), so voice control finds the label (WCAG 2.5.3) and two people with one name are told apart (reviews A8, E18); Remove likewise. It sends `projectMemberRole` at once with the row's version, no confirmation (the change is undone the same way). While any change is out, every member control is held (`aria-disabled`), as Unused links' Cancel is: each row's Make and Remove buttons, an open Remove step's Remove, and the add form's Add (review E17).
     - Pros: one press for two roles; no change-on-select (a `<select>` that acts on change is an accessibility trap).
     - Cons: a third role later would need another control.
   - (b) A role `<select>` and a Change button per row. Cons: two controls per row for a two-way choice.
   - (c) Confirm role changes. Cons: a step for a reversible act; story 1.10's D-15 confirms only what cannot be undone at once.

8. **D-8 Removing** (Claude; criterion 4; FR-69).
   - (a) **Recommended.** Remove opens a confirmation step in place (story 1.10's D-15 pattern: focus to its heading; Cancel returns focus to the row's Remove): "Remove ‹name› from ‹project›?", "They can no longer open this project. Everything they entered in it stays, with their name on it.", buttons Remove and Cancel. On oneself (an administrator removing their own membership) it adds "This is your account: you still open every project as an administrator."; on another administrator, "They are an administrator, so they can still open this project as an Editor." Removing the last Editor, or the last member, is allowed with no warning: administrators can still open the project (FR-68 sets no minimum). The oneself line shows only while the session's role is administrator, and the other-administrator line only for an active administrator (review E7). The step closes on every reply to its Remove, focus going to the status line (review E14); it sends the version the row had when the step opened, and a read that changes that row's version or removes it closes the step, focus to the status line (review E15).
     - Pros: criterion 4 met before anything is sent; attribution of records is already kept by name (story 1.8's D-8).
     - Cons: until story 2.1 a project holds no entries on the server, so the sentence is a promise the code keeps by construction (`acceptance-trace.md`).
   - (b) Also warn when the last Editor is removed. Cons: one more text for a case administrators cover.
   - (c) Refuse removing oneself. Cons: blocks tidying an administrator's own memberships (D-9).

9. **D-9 Administrators among a project's members** — **Kevin's** (Kevin's open question; story 1.8's D-10 allows adding "any existing account (administrators included: their membership matters to tokens later)", its D-11 shows administrators as Editor on the projects list; CG-10 and story 1.19: "An administrator becomes a member of a project as anyone else does, through the project's members"; accepted limit 1.8 row 15).
   - (a) **Recommended.** A project's members list every membership row with a role, administrators included, each with its stored role and, beside the name, story 1.10's Administrator role chip. Administrators appear in the person list (D-6) and can be added (oneself included), have their role changed and be removed like anyone (D-7, D-8). Above the table, always: "Administrators open every project as an Editor, member or not. A role given to an administrator here applies if they become a standard user." The projects list keeps "Editor" on every row for administrators (story 1.8's D-11, unchanged). The Members count includes them (D-2).
     - Pros: what is stored is shown and can be changed; a demotion leaves no hidden access; story 1.19's tokens (CG-10) need exactly these memberships; closes accepted limit 1.8 row 15's first half.
     - Cons: an administrator listed as Viewer still edits; the line explains it. From story 1.19 the stored role also decides what an administrator's read-and-draft token may change (story 1.19: a token is decided "per project by the owner's role there"; CG-10), so the line's second sentence becomes incomplete then; D-16 hands its rewording to story 1.19, and Viewer as the default role (D-6) means an administrator added without a choice gets a token that can only read there (review A7). Kevin may prefer Editor as the default when the person chosen is an administrator.
     - Tests use fresh administrator accounts made for the test, never the second server's own administrator, so memberships left on the shared server do not change other files' views (review E23).
   - (b) List administrators' rows but do not offer administrators in the person list. Cons: story 1.19 says an administrator becomes a member "through the project's members"; rows made by invitations or kept from before a promotion could be removed but never added back.
   - (c) Hide administrators from the members table and the person list. Cons: memberships that decide access after a demotion, and token reach later, become invisible; contradicts story 1.19.
   - (d) Show an administrator's role as "Editor (administrator)" rather than the stored one. Cons: hides what a demotion would leave them.

10. **D-10 Administrators' memberships in Users and a user's detail** — **Kevin's** (deferred entry 932, owner "Kevin, for a product ruling"; story 1.10's D-5 shows "All projects" for an administrator).
    - (a) **Recommended.** The Users table's Projects cell stays "All projects" for an administrator (story 1.10's D-5). A user's detail for an administrator shows "Projects: All projects, as an administrator." and under it "Member of:" with each membership and role (as a standard user's are shown), or "Member of: no project." The demotion step adds, as its own paragraph after its existing text (so `confirmRole`'s detail and its unit test at `tests/users-client.test.mjs` 234 stay), "They will keep: ‹project› (Editor), ‹project› (Viewer)." (at most ten named, then "and ‹n› more") or "They are not a member of any project, so they will see none until added." The detail read already answers an administrator's memberships (`accountAdminStore.ts` `detail`); no server change. `browser-tests/user-detail.spec.mjs` 286, which pins "Projects: All projects", changes with it (review A1).
      - Pros: the person demoting sees what access remains; matches D-9.
      - Cons: the detail and the demotion step grow; the list is the detail read's, so a membership changed in another tab since is not shown, and a membership change does not raise the account's version, so the demotion is not refused (limit 10; review E22).
    - (b) Leave both as they are; the members pages (D-9) show administrators' memberships. Cons: entry 932 stays open; the demotion step still does not say what is kept.
    - (c) Also show the count in the Users cell ("All projects; member of 2"). Cons: a second number in a column that means access, not membership.

11. **D-11 Reply shapes and reading again** (Claude; deferred entry 860 and accepted limit 1.9 row 9, owner story 1.12: "decides whether the change replies should carry `active` or the page reads again"; accepted limit 1.8 row 15's second half, the removal reply has no version).
    - (a) **Recommended.** Story 1.8's four routes and replies stay as they are. After every change that answers (success, or a refusal that shows the page is stale, D-12), the page reads the members again and shows that read; the change's reply is used only for the status line (the member's stored name and role). A removed row has no version to show, and an add after a removal reuses the row with its next version (story 1.8's D-1), which the read answers. Both entries close as "the page reads again".
      - Pros: one source of truth on screen, also catching changes another administrator made; no reply shape change, so no earlier test changes.
      - Cons: one GET after each change.
    - (b) Add `active` to the add and role-change replies and `version` to the removal reply. Cons: three pinned replies change; the page would still need a read to see others' changes.

12. **D-12 Every other outcome of a members change** (Claude; story 1.10's D-17, D-18; accepted limit 1.8 row 10).
    - (a) **Recommended.** Each change is sent once through `postJson` (reads 10 seconds, changes 15 seconds, as `usersClient.js`) and never again; its outcome shows on the page's status line, which then takes focus by script (a layout effect), except that a field check ("Choose a person.") focuses the Person field; after Read again the stale line clears and focus goes to the Members heading (review E16). The mapping is story 1.10's `changeOutcome` (D-17, D-18), so `internal_error`, a 5xx with a known code and a success that is not the declared reply are "Not saved: ‹message›", and only no reply, a cut-off body or unloadable rules count as no answer (reviews A11, E21):
      - success: the status (`wording.md`), then the read again (D-11); after an add the form is cleared;
      - `member_exists`, `membership_changed`, `account_deactivated`, `account_not_found`: "Not saved: ‹message›" with a Read again button that reads the members and the people again (the view is stale: another administrator acted, or a retried change landed, accepted limit 1.8 row 10); the choice in the add form is kept;
      - `project_not_found`: the page shows "Project not found" (the project is gone; reachable only by a test's direct write, as no route removes a project);
      - `administrator_only`: "Not saved: access changed." and the session read; the page stays (story 1.10's D-17);
      - `account_changed`: "Not saved: ‹message›" and the session read;
      - `not_signed_in`, `access_changed`: the session read and story 1.6's dialog, the refusal's message shown if that read cannot be checked (story 1.9's D-10);
      - no answer: "Not saved: there was no answer from the server. The members were read again: check them before trying once more." and the members read again; if that read shows the change landed (the person a member with the role sent, or no longer a member after a removal), the success status replaces the line and, for an add, the form is cleared; if not, the choice is kept. If that read itself does not answer, the line is instead "Not saved: there was no answer from the server. Read the members again before trying once more." with Read again (review E11). `postJson` aborts at its deadline, but a request already sent may still land after the read; the page cannot know (limit 9; review E12), and a landed check cannot tell this add from another administrator's identical one (review E13);
      - `two_step_setup_required`: the request layer opens the set-up-only dialog (story 1.11's D-17); the line is "Not saved: ‹message›";
      - any other known refusal (`invalid_input`, `updating`, `internal_error` and the rest): "Not saved: ‹message›" (`updating` shown, not re-sent, as story 1.10 does).
      - Pros: the outcomes people already meet in Users; a retried change that landed shows its truth.
      - Cons: Read again is one more press after a stale refusal.
    - (b) Read again automatically on every stale refusal. Cons: `membership_changed`'s own text says "Read the members again", which would then be stale itself; story 1.10's `user_changed` uses a button.

13. **D-13 Deactivated and invited people** (Claude; story 1.9's D-7: a deactivated account keeps its memberships and cannot be added).
    - (a) **Recommended.** A deactivated member is listed with the Deactivated chip and can have their role changed or be removed (the server allows both); deactivated accounts are not in the person list (the server refuses them `account_deactivated`, D-12). Invited people have no account, so they are not offered; the add form says nothing of them (inviting with projects is story 1.10's).
      - Pros: matches the server's rules; reactivation restores what the page shows.
      - Cons: none known.
    - (b) Also list deactivated accounts in the person list, disabled. Cons: noise; a disabled option is often not announced.

14. **D-14 Criterion 5's reading: "The members controls are absent for a standard user who is the project's Editor"** — **Flag** (Claude; the story names no screen; UX S-31 and story 3.x's note put members only in Administration).
    - (a) **Recommended.** Read as: nowhere in the app does a standard user who is an Editor of a project see a control that changes its members. Administration's Projects and a project's members address show story 1.10's standard user's text and link, and send no Administration request (D-1, the latch); the projects list and the project page have no members control; the membership routes refuse them `administrator_only` (story 1.8, tested in `membership-routes.test.ts`). The browser test signs in a standard Editor of a project and checks each place, with the requests the page sent.
      - Pros: matches S-31 and the later stories' notes ("Members are managed in Administration (story 1.12)"); testable.
      - Cons: the criterion is then met largely by story 1.10's latch.
    - (b) Read as a members panel on the project page, shown to administrators and absent for Editors. Cons: no source puts members on the project page; story 3.x says they are managed in Administration.

15. **D-15 Restore statement** (standing rule 9) (Claude).
    - (a) **Recommended.** This story adds no kind of record, table or column. Projects (story 1.7) and memberships (story 1.8's D-12) are installation records a revision restore leaves unchanged; the Projects read and the members page only read and change them through story 1.8's routes.

16. **D-16 Hand-offs** (Claude).
    - (a) **Recommended.** With the rulings, dated lines in `deferred-work.md`: for story 1.14, that project creation from Administration and membership adds, role changes and removals made on the members page are logged (its criteria list "role and membership changes" and "project creation"), naming the administrator, the project's name at the time, the person, and the role before and after; for story 1.19, that `allProjects` refuses every token, an administrator's included (standing rule 2), that the members page's line on administrators (D-9) is reworded when tokens exist, since an administrator's stored role then decides what their token may change (CG-10), and that the default role for an administrator chosen in Add a member is reconsidered then (review A7); for story 2.1, the projects list's paging (D-3) beside its own Projects-table columns.

17. **D-17 A Users-read `projectCount` counting removed projects** (Claude; deferred entry 907, owner "the story that first lets a project be removed (or story 1.12 if it gets there first)").
    - (a) **Recommended.** Taken now, in spec 1: the `project_count` subquery in `USERS_READ_COLUMNS` (`accountAdminStore.ts` 130) adds `AND EXISTS (SELECT 1 FROM projects p WHERE p.id = m.project_id)`, as the detail's join and the invitation count do; a server test deletes a project row directly and finds the count lower. The new Members count (D-2) counts per existing project, so it has no such case.
      - Pros: closes the entry under Kevin's rule at one line's cost; the two counts this story shows agree.
      - Cons: none; latent today.
    - (b) Leave it to the story that removes projects. Cons: an open entry this story could close.

18. **D-18 Links between Users and Projects** (Claude).
    - (a) **Recommended.** On the members page, each member's name links to their detail (`userPath`). In a user's detail, each membership's project name links to that project's members page (spec 4). The link text is the stored name.
      - Pros: an administrator moves between a person's projects and a project's people in one press.
      - Cons: the detail's membership lines change from text to links (their text is unchanged, so story 1.10's tests that read it still pass).
    - (b) No links. Cons: each move goes back through the left-hand list.

## Limits recorded (to be accepted with the rulings)

Each limit says whether a later proof-of-concept story fixes it (its dated line is written to `deferred-work.md` with the rulings) or whether nothing later does (a post-proof-of-concept limit, for `accepted-limits.md` and Jira's Epic 12 once the story is finished).

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | The Projects table shows at most 2,000 projects; one beyond the cap opens only by its address | D-2 | Nothing later: post-proof-of-concept limit |
| 2 | The person list offers at most the first 2,000 accounts of the Users read | D-6 | Nothing later: post-proof-of-concept limit |
| 3 | The projects list (S-28) is still unpaged | D-3 | Story 2.1 (dated line) |
| 4 | Until story 2.1 no project holds entries on the server, so "Everything they entered stays" is true by construction only | D-8 | Story 2.1 onward (records keep names by story 1.8's D-8) |
| 5 | An administrator listed as Viewer still edits the project, and the line about administrators says nothing of tokens | D-9 (Kevin's) | Editing: by design (FR-68). The line: story 1.19 rewords it when tokens make the stored role matter (dated line; review A7) |
| 6 | Membership changes and creation from Administration leave no log entry before story 1.14 | D-16 | Story 1.14 (dated line) |
| 7 | `allProjects` is untested with tokens | D-16 | Story 1.19 (dated line) |
| 8 | Two projects with one name have one link text in the table and one heading on their members pages, told apart only by the date | D-2 | Nothing later: post-proof-of-concept limit (names may repeat, CA-21) |
| 9 | A change with no answer may still land after the page's read again, which then shows it not landed until the next read | D-12 | Nothing later: post-proof-of-concept limit |
| 10 | The demotion step's list of kept projects is the detail read's; a membership changed since in another tab is not shown and does not refuse the demotion | D-10 (Kevin's) | Nothing later: post-proof-of-concept limit |
