// Administration's addresses (story 1.10, spec 4; D-1): /administration/users shows the Users table;
// /administration/users/<id>, the id decoded once, names a person's detail (spec 6's; until then the
// table); every other address under /administration, an empty or multi-segment id included, is
// replaced by /administration/users. Addresses outside /administration are not Administration's.
//
// Story 1.12, spec 2 (D-1): /administration/projects shows the Projects table and
// /administration/projects/<id>, the id decoded once and a project identifier, a project's members;
// a segment there that is not a project identifier is replaced by /administration/projects.
//
// Story 1.14, spec 4 (D-9): /administration/activity shows the Activity section; an address under it
// is replaced by /administration/users, as every other address is.
//
// Story 1.15, spec 6 (D-14): /administration/settings shows the Settings section; an address under it
// is replaced by /administration/users, as every other address is.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  ACTIVITY_PATH,
  ADMINISTRATION_PATH,
  PROJECTS_PATH,
  PROJECT_ID_PATTERN,
  SETTINGS_PATH,
  USERS_PATH,
  administrationView,
  isAdministrationPath,
  projectAdminPath,
  userPath,
} from "../src/admin/administrationAddress.js";

const PROJECT_ID = "0b6f8f1e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

describe("which addresses are Administration's", () => {
  test("/administration and every address under it", () => {
    assert.equal(ADMINISTRATION_PATH, "/administration");
    for (const path of ["/administration", "/administration/", "/administration/users", "/administration/users/abc", "/administration/x/y"]) {
      assert.equal(isAdministrationPath(path), true, path);
    }
  });

  test("no other address: the projects list, a project, the landing, look-alikes", () => {
    for (const path of ["/", "/index.html", "/projects", "/projects/abc", "/administrationx", "/administrations/users", "/Administration/users", "/invite", "/setup"]) {
      assert.equal(isAdministrationPath(path), false, path);
    }
  });
});

describe("what an Administration address shows", () => {
  test("/administration/users is the Users table", () => {
    assert.equal(USERS_PATH, "/administration/users");
    assert.deepEqual(administrationView("/administration/users"), { view: "users" });
  });

  test("/administration/users/<id> is a detail, the id decoded once", () => {
    assert.deepEqual(administrationView("/administration/users/abc-123"), { view: "detail", userId: "abc-123" });
    assert.deepEqual(administrationView("/administration/users/a%20b"), { view: "detail", userId: "a b" });
    // Decoded once only: an encoded percent sign stays a percent sign followed by its digits.
    assert.deepEqual(administrationView("/administration/users/a%252Fb"), { view: "detail", userId: "a%2Fb" });
    // An encoded slash is part of the one segment, not a second one.
    assert.deepEqual(administrationView("/administration/users/a%2Fb"), { view: "detail", userId: "a/b" });
  });

  test("every other address under /administration is replaced by /administration/users", () => {
    const replaced = { view: "replace", path: "/administration/users" };
    for (const path of [
      "/administration",
      "/administration/",
      "/administration/x",
      "/administration/users/",
      "/administration/users/a/b",
      "/administration/users//",
      "/administration/users/a/",
      "/administration/x/users",
      // Story 1.12 (D-1): an empty or multi-segment project id, as story 1.10's D-1.
      "/administration/projects/",
      "/administration/projects/a/b",
      `/administration/projects/${PROJECT_ID}/`,
      "/administration/projects//",
      "/administration/projectsx",
      "/administration/Projects",
      // Not decodable: no id can be read from it.
      "/administration/users/%E0%A4%A",
      "/administration/projects/%E0%A4%A",
    ]) {
      assert.deepEqual(administrationView(path), replaced, path);
    }
  });
});

describe("a person's detail address", () => {
  test("the id encoded once, so decoding it once gives it back", () => {
    assert.equal(userPath("abc-123"), "/administration/users/abc-123");
    for (const id of ["abc-123", "a b", "a/b", "a%2Fb", "x?y#z"]) {
      assert.deepEqual(administrationView(userPath(id)), { view: "detail", userId: id }, id);
    }
  });
});

describe("the Projects addresses (story 1.12, D-1)", () => {
  test("/administration/projects is the Projects table", () => {
    assert.equal(PROJECTS_PATH, "/administration/projects");
    assert.deepEqual(administrationView("/administration/projects"), { view: "projects" });
  });

  test("/administration/projects/<id> is a project's members, the id decoded once", () => {
    assert.deepEqual(administrationView(`/administration/projects/${PROJECT_ID}`), { view: "members", projectId: PROJECT_ID });
    // Decoded once: an encoded hyphen is still the identifier.
    assert.deepEqual(administrationView(`/administration/projects/${PROJECT_ID.replaceAll("-", "%2D")}`), { view: "members", projectId: PROJECT_ID });
  });

  test("a segment that is not a lower-case UUID is replaced by /administration/projects, so nothing is read for it", () => {
    const replaced = { view: "replace", path: "/administration/projects" };
    for (const path of [
      "/administration/projects/abc",
      `/administration/projects/${PROJECT_ID.toUpperCase()}`,
      `/administration/projects/${PROJECT_ID}x`,
      `/administration/projects/${PROJECT_ID.slice(1)}`,
      // An encoded slash decodes into the one segment, which is then no identifier.
      "/administration/projects/a%2Fb",
      // Decoded once only: a doubly encoded identifier stays encoded.
      `/administration/projects/${PROJECT_ID.replaceAll("-", "%252D")}`,
    ]) {
      assert.deepEqual(administrationView(path), replaced, path);
    }
  });

  test("the identifier pattern is shared/projects.ts's PROJECT_ID_PATTERN, copied (this module has no imports)", () => {
    // shared/projects.ts cannot be loaded under `node --test` (its imports have no extensions), so its
    // declaration is read as text.
    const source = readFileSync(new URL("../shared/projects.ts", import.meta.url), "utf8");
    const declared = /^export const PROJECT_ID_PATTERN = \/(.+)\/([a-z]*);$/m.exec(source);
    assert.ok(declared, "shared/projects.ts declares PROJECT_ID_PATTERN as a regular expression literal");
    assert.equal(PROJECT_ID_PATTERN.source, declared[1]);
    assert.equal(PROJECT_ID_PATTERN.flags, declared[2]);
  });

  test("a project's members address: the id encoded once, so decoding it once gives it back", () => {
    assert.equal(projectAdminPath(PROJECT_ID), `/administration/projects/${PROJECT_ID}`);
    assert.deepEqual(administrationView(projectAdminPath(PROJECT_ID)), { view: "members", projectId: PROJECT_ID });
  });

  test("the Projects addresses are Administration's", () => {
    for (const path of [PROJECTS_PATH, projectAdminPath(PROJECT_ID), "/administration/projects/"]) {
      assert.equal(isAdministrationPath(path), true, path);
    }
  });
});

describe("the Activity address (story 1.14, D-9)", () => {
  test("/administration/activity is the Activity section", () => {
    assert.equal(ACTIVITY_PATH, "/administration/activity");
    assert.deepEqual(administrationView("/administration/activity"), { view: "activity" });
    assert.equal(isAdministrationPath(ACTIVITY_PATH), true);
  });

  test("an address under it, a trailing slash or a look-alike is replaced by /administration/users", () => {
    const replaced = { view: "replace", path: "/administration/users" };
    for (const path of ["/administration/activity/", "/administration/activity/x", "/administration/activityx", "/administration/Activity", "/administration/activity/a/b"]) {
      assert.deepEqual(administrationView(path), replaced, path);
    }
  });

  test("the other addresses keep their views", () => {
    assert.deepEqual(administrationView("/administration/users"), { view: "users" });
    assert.deepEqual(administrationView("/administration/projects"), { view: "projects" });
    assert.deepEqual(administrationView(`/administration/projects/${PROJECT_ID}`), { view: "members", projectId: PROJECT_ID });
  });
});

describe("the Settings address (story 1.15, D-14)", () => {
  test("/administration/settings is the Settings section", () => {
    assert.equal(SETTINGS_PATH, "/administration/settings");
    assert.deepEqual(administrationView("/administration/settings"), { view: "settings" });
    assert.equal(isAdministrationPath(SETTINGS_PATH), true);
  });

  test("an address under it, a trailing slash or a look-alike is replaced by /administration/users", () => {
    const replaced = { view: "replace", path: "/administration/users" };
    for (const path of ["/administration/settings/", "/administration/settings/x", "/administration/settingsx", "/administration/Settings", "/administration/settings/a/b"]) {
      assert.deepEqual(administrationView(path), replaced, path);
    }
  });

  test("the other addresses keep their views", () => {
    assert.deepEqual(administrationView("/administration/users"), { view: "users" });
    assert.deepEqual(administrationView("/administration/projects"), { view: "projects" });
    assert.deepEqual(administrationView("/administration/activity"), { view: "activity" });
  });
});
