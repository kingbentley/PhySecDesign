import { describe, expect, it } from "vitest";
import { viaText } from "../shared/actor";
import { ROUTES } from "../shared/routes";
import { gateFor } from "../server/api/gate";

// Pull request 19, review round 1 (story 1.8): the gate input reads only the checked input's own
// properties (finding 4), and the stores write a recorded `via` through one helper that keeps a
// non-null via when story 1.19 widens the actor's type (finding 3). Review round 2: it reads them
// through their descriptors, so an own getter answers null and is never invoked.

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

describe("viaText (PR 19 review round 1, finding 3)", () => {
  it("answers null for a signed-in person's via", () => {
    expect(viaText(null)).toBeNull();
  });

  it("answers a non-null via's JSON text, as story 1.19's token via will be written", () => {
    expect(viaText({ tokenId: "t1", tokenName: "Survey agent" })).toBe('{"tokenId":"t1","tokenName":"Survey agent"}');
  });
});
