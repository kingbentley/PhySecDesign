import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, post, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// Two requests that would together leave no active administrator (story 1.9, D-5; supporting
// criterion 13): spec 1's demotion pair, "A demotes A" and "A demotes B" with administrators A and B,
// sequenced in both orders with the code D-5's table pins for the second, then once at the same time
// accepting either order's outcome. Spec 2 adds the pairs with deactivation. Every value is made up
// for the test.

/** An installation of its own with two active administrators, A and B, both signed in. */
async function pair(name: string): Promise<{ a: GateBrowser; b: GateBrowser }> {
  const a = await gateAdministrator(`account-admin-concurrency-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const b = await gateAccountOn(a.installed, { email: "ben@acme.test", name: "Ben Admin", role: "administrator" });
  return { a, b };
}

/** A demotes `userId` to standard at version 1. */
function demote(a: GateBrowser, userId: string) {
  return post(a.installed.env, ROUTES.accountRole.path, { accountId: a.accountId, userId, role: "standard", version: 1 }, { cookies: a.cookies });
}

async function outcome(response: Response): Promise<string> {
  if (response.status === 200) return "ok";
  return (await refusalOf(response, [])).code;
}

function administrators(installed: Installed): Promise<string[]> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql
      .exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 ORDER BY email`)
      .toArray()
      .map((row) => row.email),
  );
}

describe("the demotion pair (story 1.9, D-5; supporting criterion 13)", { timeout: 300_000 }, () => {
  it("A demotes A first: it succeeds, and A's demotion of B is then administrator_only; B is the one administrator left", async () => {
    const { a, b } = await pair("a-first");
    expect(await outcome(await demote(a, a.accountId))).toBe("ok");
    expect(await outcome(await demote(a, b.accountId))).toBe("administrator_only");
    expect(await administrators(a.installed)).toEqual(["ben@acme.test"]);
  });

  it("A demotes B first: it succeeds, and A's demotion of A is then last_administrator; A is the one administrator left", async () => {
    const { a, b } = await pair("b-first");
    expect(await outcome(await demote(a, b.accountId))).toBe("ok");
    expect(await outcome(await demote(a, a.accountId))).toBe("last_administrator");
    expect(await administrators(a.installed)).toEqual(["ann@acme.test"]);
  });

  // A smoke test of the real interleaving (D-5): it passes in either order, so the race itself is
  // shown by account-admin-store.test.ts's test holding both operations at the gate's await.
  it("sent at the same time (a smoke test), exactly one succeeds and the other is refused with that order's code; one administrator is left", async () => {
    const { a, b } = await pair("together");
    const [self, other] = await Promise.all([demote(a, a.accountId), demote(a, b.accountId)]);
    const outcomes = { self: await outcome(self), other: await outcome(other) };
    // Either order's outcome (D-5: whether the two interleave at the gate's await is not controlled here).
    expect([
      { self: "ok", other: "administrator_only" },
      { self: "last_administrator", other: "ok" },
    ]).toContainEqual(outcomes);
    expect(await administrators(a.installed)).toEqual(outcomes.self === "ok" ? ["ben@acme.test"] : ["ann@acme.test"]);
  });
});
