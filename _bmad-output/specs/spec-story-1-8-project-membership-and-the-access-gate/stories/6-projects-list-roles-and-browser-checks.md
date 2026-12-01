---
title: "Story 1.8, spec 6: Roles on the projects list, and the browser checks"
type: 'feature'
created: '2026-12-01'
status: 'draft'
route: 'dispatch'
baseline_commit: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/brownfield.md'
---

> Builds to D-6 (the browser proof) and D-11 once ruled. Needs spec 5. Takes the rows `deferred-intake.md` routes to spec 6.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The list does not show a person's role, and nothing shows a standard member's experience or that the deployed build has no test routes.

**Approach:** `role` added to the list reply and shown after each project's name; browser tests for a standard user's list, landing and a non-member's address; a request-only browser file against the built Worker for the test routes. Covers CAP-4, CAP-6.

## Boundaries & Constraints

**Always:**
- `shared/projects.ts`: `projectListItem` gains `role: memberRole` (required); `handlers.ts`'s list mapping passes it. `src/projects/ProjectsPage.jsx`: each row shows the role text after the link, with `wording.md`'s hidden prefix; styles in the list's existing stylesheet (UX section 10: text sizes, contrast).
- Every mocked list reply in existing browser tests gains `role` (`brownfield.md` names the files); no other assertion changes.
- `browser-tests/membership.spec.mjs` (new): on `signInServers(project)[1]` only, an administrator makes projects and memberships through the API (app header, same origin); a standard user (invited through the API) with an Editor and a Viewer membership sees exactly those two with "Editor" and "Viewer", axe clean; after removal to one membership, signing in lands in that project (CA-22); a non-member opening another project's address sees "Project not found"; an administrator's rows each show "Editor". At least one refusal on screen (the non-member's address).
- `browser-tests/test-routes.spec.mjs` (new, `request` fixture only, no page): each of the six test paths, with its method, answers 404 with code `not_found`.
- Real projects and memberships only on the second sign-in server (story 1.7's D-11); the first server's list stays empty (story 1.7's check stays green).

**Ask First:** any change to `playwright.config.mjs` or `serve.mjs`; a new browser-test helper module (reuse `project-test-helpers.mjs`).

**Never:** a server rule change; `main.jsx` routing changes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Standard user, two memberships | Editor of A, Viewer of B | list A "Editor", B "Viewer"; no Create project | N/A |
| Standard user, one membership | sign in at `/` | `/projects/<id>` of that project | N/A |
| Non-member's address | `/projects/<other id>` | "Project not found" | `project_not_found` |
| Administrator | | every project, each "Editor" | N/A |
| Built Worker | each test path | 404 | `not_found` |

</frozen-after-approval>

## Code Map

- `site-studio/shared/projects.ts`, `server/api/handlers.ts` (list mapping), `src/projects/ProjectsPage.jsx` and its stylesheet, `browser-tests/projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`, `project-test-helpers.mjs`, `signin.spec.mjs` (second-server set-up helper).

## Tasks & Acceptance

**Execution:**
- [ ] Browser tests first; `shared/projects.ts`, handler mapping, page.
- [ ] Mocked replies in existing files.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 4: a standard user's list shows only their projects with their role; an administrator's every project. → Test:
- Criterion 12: the built Worker answers every test route not found. → Test:
- Supporting 15: a non-member's project address shows "Project not found". → Test:

**Deliberate breakages:** role text removed (criterion 4 fails); a test route left outside the constant (criterion 12 fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, then in both projects (`--project chromium` and `--project webkit-iphone`): `membership.spec.mjs`, `test-routes.spec.mjs`, `projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`. Built alone on the machine. The whole suite runs in CI; the build record says it was not run locally.

## Done looks like

Criteria 4 and 12 proven in both projects; axe clean on the list; existing browser files changed only in their mocks.
