import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { normaliseEmail } from "../shared/setup";
import { ACCOUNT_CHANGE_URLS, DETAIL_URL, USERS_URL, emailUnchanged } from "../src/admin/usersClient.js";

// The Users page's API addresses are written out in `src/admin/usersClient.js`, which `tests/` loads
// under `node --test`, where `shared/routes.ts` cannot be imported. This checks each against the
// route it calls, so a route moved in `shared/routes.ts` cannot leave the page calling the old one
// (story 1.10, whole-story review, ruling 11).

describe("the Users page's API addresses (story 1.10; whole-story review, ruling 11)", () => {
  it("are the paths of the routes they call, each with its method", () => {
    expect(USERS_URL).toBe(ROUTES.accounts.path);
    expect(ROUTES.accounts.method).toBe("GET");
    expect(DETAIL_URL).toBe(ROUTES.accountDetail.path);
    expect(ROUTES.accountDetail.method).toBe("GET");
    const routeOf = {
      rename: ROUTES.accountRename,
      role: ROUTES.accountRole,
      deactivate: ROUTES.accountDeactivate,
      reactivate: ROUTES.accountReactivate,
      email: ROUTES.accountEmail,
      signOut: ROUTES.accountSignOut,
    };
    expect(Object.keys(ACCOUNT_CHANGE_URLS).sort()).toEqual(Object.keys(routeOf).sort());
    for (const [change, route] of Object.entries(routeOf)) {
      expect(ACCOUNT_CHANGE_URLS[change as keyof typeof ACCOUNT_CHANGE_URLS], change).toBe(route.path);
      expect(route.method, change).toBe("POST");
    }
  });
});

// `emailUnchanged` repeats `normaliseEmail` (shared/setup.ts) rather than import it, so the page's
// first load carries no zod (whole-story review, ruling 10: no normaliser under src/ to reuse). This
// keeps the two comparing alike.
describe("emailUnchanged compares as normaliseEmail does (story 1.10, D-18; whole-story review, ruling 10)", () => {
  it("agrees with normaliseEmail on case, spaces and Unicode forms", () => {
    const pairs: Array<[string, string]> = [
      ["Ana@Example.org", "ana@example.org"],
      ["  ana@example.org ", "ana@example.org"],
      ["ana@example.org", "anna@example.org"],
      ["\u00e9@example.org", "e\u0301@example.org"],
      ["\u00c9@EXAMPLE.org", "\u00e9@example.org"],
    ];
    for (const [typed, stored] of pairs) {
      expect(emailUnchanged(typed, stored), `${typed} / ${stored}`).toBe(normaliseEmail(typed) === normaliseEmail(stored));
    }
  });
});
