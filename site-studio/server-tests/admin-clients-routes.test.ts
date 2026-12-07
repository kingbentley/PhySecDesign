import { describe, expect, it } from "vitest";
import { sortProjects } from "../server/installation/projectStore";
import { PROJECTS_READ_LIMIT } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import { MEMBERS_URL, MEMBER_CHANGE_URLS } from "../src/admin/membersClient.js";
import { ALL_PROJECTS_URL, PROJECTS_TABLE_CAP, withCreatedProject } from "../src/admin/projectsAdminClient.js";

// Administration's Projects table and a project's members page write their API addresses out in
// `src/admin/projectsAdminClient.js` and `src/admin/membersClient.js`, which `tests/` loads under
// `node --test`, where `shared/routes.ts` cannot be imported. This checks each against the route it
// calls, as `users-client-routes.test.ts` does for the Users page, so a route moved in
// `shared/routes.ts` cannot leave either page calling the old one (story 1.12, whole-story review,
// finding 3).

describe("the Projects table's API address (story 1.12; whole-story review, finding 3)", () => {
  it("is the path of allProjects, read with GET", () => {
    expect(ALL_PROJECTS_URL).toBe(ROUTES.allProjects.path);
    expect(ROUTES.allProjects.method).toBe("GET");
  });
});

describe("the members page's API addresses (story 1.12; whole-story review, finding 3)", () => {
  it("the members read is the path of projectMembers, read with GET", () => {
    expect(MEMBERS_URL).toBe(ROUTES.projectMembers.path);
    expect(ROUTES.projectMembers.method).toBe("GET");
  });

  it("each change is the path of the route it calls, with POST", () => {
    const routeOf = {
      add: ROUTES.projectMemberAdd,
      role: ROUTES.projectMemberRole,
      remove: ROUTES.projectMemberRemove,
    };
    expect(Object.keys(MEMBER_CHANGE_URLS).sort()).toEqual(Object.keys(routeOf).sort());
    for (const [change, route] of Object.entries(routeOf)) {
      expect(MEMBER_CHANGE_URLS[change as keyof typeof MEMBER_CHANGE_URLS], change).toBe(route.path);
      expect(route.method, change).toBe("POST");
    }
  });
});

// The Projects table places a project shown from a create's reply itself (finding 7): its cap and its
// order must be the server's, which it repeats rather than imports.
describe("the Projects table's fallback row follows the server's read (story 1.12; whole-story review, finding 7)", () => {
  it("caps at the read's limit", () => {
    expect(PROJECTS_TABLE_CAP).toBe(PROJECTS_READ_LIMIT);
  });

  it("goes where the server's sort puts the newest project", () => {
    const names = ["alpha", "Alpha", "Ålpha", "beta", "Béta", "BETA", "gamma", "Zeta", "0 first", "éclair", "Eclair"];
    const rows = names.map((name, n) => ({ id: `id-${String(n).padStart(2, "0")}`, name, created_at: n, createdAt: "", memberCount: 0 }));
    for (const name of ["Alpha", "Beta", "béta", "eclair", "zz", "0", "Gamma"]) {
      const existing = sortProjects(rows);
      const added = { id: "id-zz", name, created_at: 1000, createdAt: "", memberCount: 0 };
      const ours = withCreatedProject({ projects: existing, projectsTruncated: false }, added).projects.map((row: { id: string }) => row.id);
      expect(ours, name).toEqual(sortProjects([...rows, added]).map((row) => row.id));
    }
  });
});
