import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { actorSchema, viaText } from "../shared/actor";
import { ROUTES } from "../shared/routes";
import { gateFor } from "../server/api/gate";
import { randomHex } from "../server/auth/session";
import { gateInput } from "../server/installation/gate";
import type { Installation } from "../server/installation/Installation";
import { gateAccountOn, gateAdministrator, projectCreatedBy } from "./signin-helpers";

// Pull request 19, review round 1 (story 1.8): the gate input reads only the checked input's own
// properties (finding 4), and the stores write a recorded `via` through one helper that keeps a
// non-null via when story 1.19 widens the actor's type (finding 3). Review round 2: it reads them
// through their descriptors, so an own getter answers null and is never invoked.
// Story 1.19 (build 5): the token's hash in the gate input, and a token's `via` written through a store.

describe("gateFor's field values (PR 19 review round 1, finding 4; round 2)", () => {
  const route = ROUTES.projectMemberAdd;
  const cookies = { sitestudio_session: "x" };

  it("reads the declared project field and page binding when the input has them as its own properties", () => {
    expect(gateFor(route, cookies, { projectId: "p1", accountId: "a1", memberId: "m1" })).toEqual({
      route: "projectMemberAdd",
      cookies,
      project: "p1",
      account: "a1",
    });
  });

  it("answers null for a declared field the input lacks, or has only by inheritance", () => {
    expect(gateFor(route, cookies, { memberId: "m1" })).toMatchObject({ project: null, account: null });
    const inherited: unknown = Object.create({ projectId: "p1", accountId: "a1" });
    expect(gateFor(route, cookies, inherited)).toMatchObject({ project: null, account: null });
  });

  it("answers null for a declared field that is an own getter, and never runs it (PR 19 review round 2)", () => {
    let runs = 0;
    const getter = (value: string) => ({
      enumerable: true,
      get: () => {
        runs += 1;
        return value;
      },
    });
    const projectGetter = Object.defineProperty({ accountId: "a1" }, "projectId", getter("p1"));
    expect(gateFor(route, cookies, projectGetter)).toMatchObject({ project: null, account: "a1" });
    const accountGetter = Object.defineProperty({ projectId: "p1" }, "accountId", getter("a1"));
    expect(gateFor(route, cookies, accountGetter)).toMatchObject({ project: "p1", account: null });
    expect(runs).toBe(0);
  });

  it("answers null for a field that is not a string, and for an input that is not an object", () => {
    expect(gateFor(route, cookies, { projectId: 7, accountId: null })).toMatchObject({ project: null, account: null });
    expect(gateFor(route, cookies, null)).toMatchObject({ project: null, account: null });
    expect(gateFor(route, cookies, "projectId")).toMatchObject({ project: null, account: null });
  });
});

describe("the token's hash in the gate input (story 1.19, D-6)", () => {
  it("is there for a token request alone, whose cookies are none; a public route has no gate input", () => {
    const hash = randomHex(32);
    const gate = gateFor(ROUTES.project, {}, { id: "p1" }, hash);
    expect({ ...gate, token: gate?.token === hash }).toEqual({ route: "project", cookies: {}, project: "p1", account: null, token: true });
    expect(Object.hasOwn(gateFor(ROUTES.project, {}, { id: "p1" })!, "token")).toBe(false);
    expect(gateFor(ROUTES.session, {}, {}, hash)).toBeNull();
  });

  it("is taken by the object only in the form of a hash", () => {
    const gate = { route: "projects", cookies: {}, project: null, account: null };
    const taken = (token: unknown) => gateInput.safeParse({ ...gate, token }).success;
    expect([taken(randomHex(32)), taken(undefined), gateInput.safeParse(gate).success]).toEqual([true, true, true]);
    expect([taken(null), taken(""), taken(randomHex(31)), taken(`ssat_${"a".repeat(43)}`), taken(randomHex(32).toUpperCase().replace(/\d/g, "A"))]).toEqual([false, false, false, false, false]);
  });
});

describe("a token's via (story 1.19, D-15)", () => {
  const via = { tokenId: "t1", tokenName: "Survey agent" };

  it("is null or the token's id and name, and nothing else", () => {
    const taken = (value: unknown) => actorSchema.safeParse({ accountId: "a1", name: "Sam", via: value }).success;
    expect([null, via].map(taken)).toEqual([true, true]);
    expect([{ tokenId: "t1" }, { ...via, more: 1 }, "t1", undefined, {}].map(taken)).toEqual([false, false, false, false, false]);
  });

  it("is written by a store as the same text, in its own row and in the log, beside the owner's name, and read from the log as it was", async () => {
    const admin = await gateAdministrator("via-store");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const projectId = await projectCreatedBy(admin);
    const [stored, logged, entry] = await runInDurableObject(admin.installed.stub, (instance: Installation, state) => {
      const actor = { accountId: admin.accountId, name: "Dana Admin", via };
      state.storage.transactionSync(() => instance.memberships.addMember(actor, projectId, sam.accountId, "viewer", Date.now()));
      return [
        state.storage.sql.exec("SELECT added_by, added_by_name, added_via FROM project_members WHERE account_id = ?", sam.accountId).one(),
        state.storage.sql.exec<{ actor_via: string }>("SELECT actor_via FROM activity_log ORDER BY id DESC LIMIT 1").one().actor_via,
        instance.activityLog.read({}, null, 1).entries[0]!,
      ] as const;
    });
    const text = '{"tokenId":"t1","tokenName":"Survey agent"}';
    expect(stored).toEqual({ added_by: admin.accountId, added_by_name: "Dana Admin", added_via: text });
    expect(logged).toBe(text);
    expect(entry).toMatchObject({ kind: "member_added", actor: { kind: "account", id: admin.accountId, name: "Dana Admin", via } });
  });
});

describe("viaText (PR 19 review round 1, finding 3)", () => {
  it("answers null for a signed-in person's via", () => {
    expect(viaText(null)).toBeNull();
  });

  it("answers a non-null via's JSON text, as story 1.19's token via will be written", () => {
    expect(viaText({ tokenId: "t1", tokenName: "Survey agent" })).toBe('{"tokenId":"t1","tokenName":"Survey agent"}');
  });
});
