// Administration's addresses (story 1.10, spec 4; D-1): /administration/users shows the Users table;
// /administration/users/<id>, the id decoded once, names a person's detail (spec 6's; until then the
// table); every other address under /administration, an empty or multi-segment id included, is
// replaced by /administration/users. Addresses outside /administration are not Administration's.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ADMINISTRATION_PATH,
  USERS_PATH,
  administrationView,
  isAdministrationPath,
  userPath,
} from "../src/admin/administrationAddress.js";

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
      "/administration/projects",
      "/administration/x/users",
      // Not decodable: no id can be read from it.
      "/administration/users/%E0%A4%A",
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
