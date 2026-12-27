import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, post, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// Two requests that would together leave no active administrator (story 1.9, D-5; supporting
// criterion 13): spec 1's demotion pair, "A demotes A" and "A demotes B" with administrators A and B,
// sequenced in both orders with the code D-5's table pins for the second, then once at the same time
// accepting either order's outcome. Spec 2 adds the table's other three rows (criterion 13). Every
// value is made up for the test.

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

// Story 1.9, spec 2 (D-5's table, rows 2 to 4; criterion 13): the pairs with deactivation, and the
// pair where each administrator demotes the other. Each is sequenced in both orders with the code the
// table pins for the second, then sent at the same time accepting either order's outcome.

type Request = (pair: { a: GateBrowser; b: GateBrowser }) => Promise<Response>;

/** `who` deactivates `userId` at version 1. */
function deactivate(who: GateBrowser, userId: string) {
  return post(who.installed.env, ROUTES.accountDeactivate.path, { accountId: who.accountId, userId, version: 1 }, { cookies: who.cookies });
}

/** `who` demotes `userId` to standard at version 1. */
function demoteBy(who: GateBrowser, userId: string) {
  return post(who.installed.env, ROUTES.accountRole.path, { accountId: who.accountId, userId, role: "standard", version: 1 }, { cookies: who.cookies });
}

interface Pair {
  name: string;
  /** The two requests: the first is A's own request in D-5's table, the second the other one. */
  first: { label: string; send: Request; left: string };
  second: { label: string; send: Request; left: string };
  /** The second's code when the first goes first, and the first's when the second goes first. */
  firstThenSecond: string;
  secondThenFirst: string;
}

const PAIRS: Pair[] = [
  {
    name: "A deactivates A; A deactivates B",
    first: { label: "A deactivates A", send: ({ a }) => deactivate(a, a.accountId), left: "ben@acme.test" },
    second: { label: "A deactivates B", send: ({ a, b }) => deactivate(a, b.accountId), left: "ann@acme.test" },
    firstThenSecond: "access_changed",
    secondThenFirst: "last_administrator",
  },
  {
    name: "A demotes B; B demotes A",
    first: { label: "A demotes B", send: ({ a, b }) => demoteBy(a, b.accountId), left: "ann@acme.test" },
    second: { label: "B demotes A", send: ({ a, b }) => demoteBy(b, a.accountId), left: "ben@acme.test" },
    firstThenSecond: "administrator_only",
    secondThenFirst: "administrator_only",
  },
  {
    name: "A deactivates B; B deactivates A",
    first: { label: "A deactivates B", send: ({ a, b }) => deactivate(a, b.accountId), left: "ann@acme.test" },
    second: { label: "B deactivates A", send: ({ a, b }) => deactivate(b, a.accountId), left: "ben@acme.test" },
    firstThenSecond: "access_changed",
    secondThenFirst: "access_changed",
  },
];

for (const pairCase of PAIRS) {
  describe(`the pair "${pairCase.name}" (story 1.9, D-5; criterion 13)`, { timeout: 300_000 }, () => {
    const slug = pairCase.name.toLowerCase().replace(/[^a-z]+/g, "-");

    it(`${pairCase.first.label} first: it succeeds, and ${pairCase.second.label} is then ${pairCase.firstThenSecond}; one administrator is left`, async () => {
      const pair2 = await pair(`${slug}-first`);
      expect(await outcome(await pairCase.first.send(pair2))).toBe("ok");
      expect(await outcome(await pairCase.second.send(pair2))).toBe(pairCase.firstThenSecond);
      expect(await administrators(pair2.a.installed)).toEqual([pairCase.first.left]);
    });

    it(`${pairCase.second.label} first: it succeeds, and ${pairCase.first.label} is then ${pairCase.secondThenFirst}; one administrator is left`, async () => {
      const pair2 = await pair(`${slug}-second`);
      expect(await outcome(await pairCase.second.send(pair2))).toBe("ok");
      expect(await outcome(await pairCase.first.send(pair2))).toBe(pairCase.secondThenFirst);
      expect(await administrators(pair2.a.installed)).toEqual([pairCase.second.left]);
    });

    // A smoke test of the real interleaving (D-5), passing in either order.
    it("sent at the same time (a smoke test), exactly one succeeds and the other is refused with that order's code; one administrator is left", async () => {
      const pair2 = await pair(`${slug}-together`);
      const [first, second] = await Promise.all([pairCase.first.send(pair2), pairCase.second.send(pair2)]);
      const outcomes = { first: await outcome(first), second: await outcome(second) };
      expect([
        { first: "ok", second: pairCase.firstThenSecond },
        { first: pairCase.secondThenFirst, second: "ok" },
      ]).toContainEqual(outcomes);
      expect(await administrators(pair2.a.installed)).toEqual([outcomes.first === "ok" ? pairCase.first.left : pairCase.second.left]);
    });
  });
}
