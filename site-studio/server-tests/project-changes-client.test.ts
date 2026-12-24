import { describe, expect, it } from "vitest";
import { operationIdField } from "../shared/accessTokens";
import { BUILDINGS_MAX, FLOORS_MAX, itemChange } from "../shared/projectItems";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { CHANGE_MESSAGES, CHANGE_URL, changeOutcome, createItemSaver, operationIdFor, serverClock, SHARED_NAME_RULES } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";

// The workspace's saves of buildings and floors (story 2.1; src/projects/projectChanges.js): what each reply means, the
// server's clock kept beside a wrong one, and a save whose reply was lost.

const SERVER_TIME = "2026-12-23T12:00:00.000Z";
const MINUTE = 60_000;
const uuid = () => crypto.randomUUID();
const nameOf = (value: string) => ({ value, source: "member", ref: "account-1" });
const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });

interface Change {
  action: "add" | "rename";
  item: "building" | "floor";
  id: string;
  name: string;
  version?: number;
  buildingId?: string;
  floor?: { id: string; name: string };
}
interface Body {
  projectId: string;
  accountId: string;
  operationId: string;
  changes: [Change];
}

/** The reply that saves a change, as the server would make it. */
function savedReply({ changes: [change] }: Body) {
  const item = { id: change.id, version: (change.version ?? 0) + 1, name: nameOf(change.name) };
  if (change.item === "building") {
    return { status: 200, body: { buildings: [item], floors: change.floor ? [{ id: change.floor.id, version: 1, name: nameOf(change.floor.name), buildingId: change.id }] : [] } };
  }
  return { status: 200, body: { buildings: [], floors: [{ ...item, buildingId: change.buildingId ?? BUILDING }] } };
}

const [PROJECT, BUILDING, FLOOR] = [uuid(), uuid(), uuid()];

/** A saver of a new project whose replies are made by `answers`, in turn; the last one goes on. */
function saverWith(...answers: ((body: Body) => unknown)[]) {
  const sent: Body[] = [];
  const taken: unknown[] = [];
  const signedOut: string[] = [];
  const saver = createItemSaver({
    contents: { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 3, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }] },
    accountId: "account-1",
    onSaved: (items: unknown) => void taken.push(items),
    onSignedOut: (reason: string) => void signedOut.push(reason),
    ask: async (body: Body) => {
      sent.push(body);
      return answers[Math.min(sent.length, answers.length) - 1]!(body);
    },
  } as never);
  return { saver, sent, taken, signedOut };
}
const reasonOf = async (work: Promise<unknown>) => work.then(() => "saved", (error: Error) => error.message);

describe("what is sent", () => {
  it("is the route's input: the page's account, an identifier dated by the server and one change under new identifiers or from the version held", async () => {
    expect(CHANGE_URL).toBe(ROUTES.projectChange.path);
    const { saver, sent } = saverWith(savedReply);
    const lower = await saver.addBuilding("Annexe");
    expect(await saver.addFloor(BUILDING, "Level 2")).toBe(sent[1]!.changes[0].id);
    await saver.renameBuilding(BUILDING, "Main block");
    await saver.renameBuilding(BUILDING, "East block");
    await saver.renameFloor(FLOOR, "Lobby");
    expect(lower).toBe(sent[0]!.changes[0].floor!.id);
    expect(sent.map(({ changes: [change] }) => [change.action, change.item, change.version, change.name])).toEqual([
      ["add", "building", undefined, "Annexe"],
      ["add", "floor", undefined, "Level 2"],
      ["rename", "building", 3, "Main block"],
      ["rename", "building", 4, "East block"],
      ["rename", "floor", 1, "Lobby"],
    ]);
    for (const body of sent) {
      expect(ROUTES.projectChange.input.safeParse(body).success).toBe(true);
      expect(itemChange.safeParse(body.changes[0]).success).toBe(true);
      expect(body).toMatchObject({ projectId: PROJECT, accountId: "account-1" });
      expect(body.operationId.startsWith("2026-12-23T12:00:0")).toBe(true);
    }
    expect(new Set(sent.map(({ operationId }) => operationId)).size).toBe(5);
  });

  it("a rename to the name it has sends nothing", async () => {
    const { saver, sent } = saverWith(savedReply);
    await saver.renameFloor(FLOOR, "Ground floor");
    expect(sent).toEqual([]);
  });
});

describe("what a reply means", () => {
  it("a refusal names its reason after 'not saved:', and nothing is sent again", async () => {
    const cases: [RefusalCode, "building" | "floor", string][] = [
      ["item_changed", "floor", "someone else changed this. Reload the page to see the latest."],
      ["access_changed", "floor", "access changed"],
      ["project_not_found", "floor", "access changed"],
      ["account_changed", "floor", "another account is signed in in this browser"],
      ["item_name_taken", "building", "A building already uses this name."],
      ["item_name_taken", "floor", "A floor in this building already uses this name."],
      ["item_limit", "building", REFUSALS.item_limit.message],
      ["operation_expired", "floor", REFUSALS.operation_expired.message],
    ];
    for (const [code, item, reason] of cases) {
      const { saver, sent, taken, signedOut } = saverWith(() => refused(code, { field: "changes.0.name" }));
      expect(await reasonOf(item === "building" ? saver.renameBuilding(BUILDING, "Main") : saver.addFloor(BUILDING, "Level 2")), code).toBe(`not saved: ${reason}`);
      expect([sent.length, taken, signedOut], code).toEqual([1, [], []]);
    }
  });

  it("an ended session is told to the page, and the reason shown", async () => {
    const { saver, signedOut } = saverWith(() => refused("not_signed_in"));
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toBe(`not saved: ${REFUSALS.not_signed_in.message}`);
    expect(signedOut).toEqual([REFUSALS.not_signed_in.message]);
  });

  it("no answer, a 5xx, an unknown code or another reply than the declared one: it may have been saved", () => {
    const unknown = [NO_ANSWER, refused("internal_error"), { status: 502, body: null }, { status: 200, body: {} }, { status: 200, body: null }, { status: 400, body: { error: { code: "made_up" } } }];
    for (const reply of unknown) expect(changeOutcome(reply as never, "floor")).toEqual({ kind: "unanswered", reason: CHANGE_MESSAGES.noAnswer });
    expect(changeOutcome(refused("updating") as never, "floor")).toEqual({ kind: "unanswered", reason: REFUSALS.updating.message });
  });
});

describe("a save whose reply was lost", () => {
  const lost = () => NO_ANSWER;

  it("saved again under the same name: the very same request", async () => {
    const { saver, sent, taken } = saverWith(lost, savedReply);
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toBe(`not saved: ${CHANGE_MESSAGES.noAnswer}`);
    expect(await saver.addFloor(BUILDING, "Level 2")).toBe(sent[0]!.changes[0].id);
    expect(sent[1]).toEqual(sent[0]);
    expect([sent.length, taken.length]).toEqual([2, 1]);
    await saver.addFloor(BUILDING, "Level 3");
    expect(sent[2]!.operationId, "the next is a new one").not.toBe(sent[0]!.operationId);
  });

  it("under another name: the first request again, then a rename of what it saved, for an addition and for a rename", async () => {
    const added = saverWith(lost, savedReply);
    await reasonOf(added.saver.addBuilding("Annexe"));
    expect(await added.saver.addBuilding("Store")).toBe(added.sent[0]!.changes[0].floor!.id);
    expect(added.sent[1]).toEqual(added.sent[0]);
    expect(added.sent[2]!.changes).toEqual([{ action: "rename", item: "building", id: added.sent[0]!.changes[0].id, version: 1, name: "Store" }]);
    expect(added.sent).toHaveLength(3);

    const renamed = saverWith(lost, savedReply);
    await reasonOf(renamed.saver.renameBuilding(BUILDING, "Main block"));
    // Back to the name it had, which is not the one it has if the first was saved.
    await renamed.saver.renameBuilding(BUILDING, "Building A");
    expect(renamed.sent.map(({ changes: [change] }) => [change.version, change.name])).toEqual([[3, "Main block"], [3, "Main block"], [4, "Building A"]]);
  });

  it("the first refused when asked again: the new name is saved by itself", async () => {
    const { saver, sent } = saverWith(lost, () => refused("item_name_taken"), savedReply);
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    await saver.addFloor(BUILDING, "Level 3");
    expect(sent.map(({ changes: [change] }) => [change.action, change.name])).toEqual([["add", "Level 2"], ["add", "Level 2"], ["add", "Level 3"]]);
    expect(sent[2]!.changes[0].id).not.toBe(sent[0]!.changes[0].id);
  });

  it("asked again and refused before the store looked (signed out, another account, access): still not known, so still kept, and no second change is sent", async () => {
    for (const code of ["not_signed_in", "account_changed", "access_changed"] as const) {
      for (const name of ["Level 2", "Level 3"]) {
        const { saver, sent } = saverWith(lost, () => refused(code), savedReply);
        await reasonOf(saver.addFloor(BUILDING, "Level 2"));
        expect(await reasonOf(saver.addFloor(BUILDING, name)), code).toContain("not saved:");
        expect(sent).toHaveLength(2);
        await saver.addFloor(BUILDING, name);
        expect([sent[1], sent[2]], code).toEqual([sent[0], sent[0]]);
        expect(sent.slice(3).map(({ changes: [change] }) => [change.action, change.id, change.name])).toEqual(name === "Level 2" ? [] : [["rename", sent[0]!.changes[0].id, "Level 3"]]);
      }
    }
  });

  it("saved, and its rename then refused or not answered: the next name is a rename of it still, never a second addition", async () => {
    for (const second of [() => refused("item_name_taken"), lost]) {
      const { saver, sent } = saverWith(lost, savedReply, second, savedReply);
      await reasonOf(saver.addFloor(BUILDING, "Level 2"));
      await reasonOf(saver.addFloor(BUILDING, "Lobby"));
      await saver.addFloor(BUILDING, "Reception");
      const { action, id, name } = sent.at(-1)!.changes[0];
      expect([action, id, name]).toEqual(["rename", sent[0]!.changes[0].id, "Reception"]);
      expect(new Set(sent.filter(({ changes: [change] }) => change.action === "add").map(({ operationId }) => operationId)).size).toBe(1);
    }
  });

  it("the form closed after it: the first is settled, and another name is an item of its own", async () => {
    const { saver, sent, taken } = saverWith(lost, savedReply);
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    saver.formClosed();
    expect(await saver.addFloor(BUILDING, "Level 3")).not.toBe(sent[0]!.changes[0].id);
    expect(sent.map(({ changes: [change] }) => [change.action, change.name])).toEqual([["add", "Level 2"], ["add", "Level 2"], ["add", "Level 3"]]);
    expect(taken).toHaveLength(2);
  });

  it("no answer again: still kept", async () => {
    const { saver, sent } = saverWith(lost, lost, savedReply);
    for (let time = 0; time < 2; time += 1) expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toContain("not saved:");
    await saver.addFloor(BUILDING, "Level 2");
    expect(new Set(sent.map(({ operationId }) => operationId)).size).toBe(1);
  });
});

describe("the server's clock (E01-REQ-35)", () => {
  /** A clock with the computer's two clocks in the test's hands. */
  const clockAt = (date: number) => {
    const at = { date, elapsed: 5_000 };
    return { at, clock: serverClock(SERVER_TIME, { date: () => at.date, elapsed: () => at.elapsed }) };
  };

  it("runs on from the server's time whatever the computer's date is", () => {
    for (const wrong of [-2 * 24 * 60 * MINUTE, 60 * MINUTE, 0]) {
      const { at, clock } = clockAt(Date.parse(SERVER_TIME) + wrong);
      at.date += 10 * MINUTE;
      at.elapsed += 10 * MINUTE;
      expect(clock.now()).toBe(Date.parse(SERVER_TIME) + 10 * MINUTE);
    }
  });

  it("the date set right while the page is open, or the computer asleep: the server is asked, and without an answer the later is taken", async () => {
    for (const [dateBy, elapsedBy] of [[-60 * MINUTE, MINUTE], [3 * 24 * 60 * MINUTE, MINUTE]] as const) {
      const { at, clock } = clockAt(Date.parse(SERVER_TIME) + 60 * MINUTE);
      at.date += dateBy;
      at.elapsed += elapsedBy;
      expect(clock.now()).toBeNull();
      expect(clock.guess()).toBe(Date.parse(SERVER_TIME) + Math.max(dateBy, elapsedBy));
      const asked: string[] = [];
      const saver = (readTime: () => Promise<string | undefined>) =>
        createItemSaver({
          contents: { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [] },
          accountId: "account-1",
          onSaved: () => {},
          clock,
          readTime,
          ask: async (body: Body) => (asked.push(body.operationId), savedReply(body)),
        } as never);
      await saver(async () => undefined).addFloor(BUILDING, "Level 2");
      await saver(async () => "2026-12-30T08:00:00.000Z").addFloor(BUILDING, "Level 3");
      expect(asked.map((id) => id.slice(0, 19))).toEqual([new Date(clock.now()! && Date.parse(SERVER_TIME) + Math.max(dateBy, elapsedBy)).toISOString().slice(0, 19), "2026-12-30T08:00:00"]);
    }
  });

  it("an identifier has the shared form", () => {
    expect(operationIdField.safeParse(operationIdFor(Date.parse(SERVER_TIME) + 999)).success).toBe(true);
  });
});

describe("the most a project holds", () => {
  it("is what the workspace opens: the greatest number of each opens, one more does not", () => {
    const contents = (buildings: number, floors: number) => {
      const listed = Array.from({ length: buildings }, () => ({ id: uuid(), version: 1, name: nameOf("B") }));
      return { id: PROJECT, name: "Full", buildings: listed, floors: Array.from({ length: floors }, () => ({ id: uuid(), version: 1, name: nameOf("F"), buildingId: listed[0]!.id })) };
    };
    expect(sharedProjectModel(contents(BUILDINGS_MAX, FLOORS_MAX)).floors).toHaveLength(FLOORS_MAX);
    expect(() => sharedProjectModel(contents(BUILDINGS_MAX + 1, 1))).toThrow();
    expect(() => sharedProjectModel(contents(1, FLOORS_MAX + 1))).toThrow();
  });
});

describe("a name in the form", () => {
  it("is cleaned, measured and compared by the server's rules, each reason after 'not saved:'", () => {
    const { clean, problem, same, refused: said } = SHARED_NAME_RULES;
    expect(clean(" Level \t 2 ")).toBe("Level 2");
    expect([problem("Level 2"), problem(""), problem("\u200b"), problem("x".repeat(80)), problem("x".repeat(81)), problem("\u{1F3E2}".repeat(80))]).toEqual(["", CHANGE_MESSAGES.empty, CHANGE_MESSAGES.empty, "", CHANGE_MESSAGES.tooLong, ""]);
    expect([same("Level 2", "LEVEL\u200b 2"), same("Level 2", "Level 3")]).toEqual([true, false]);
    expect(said(CHANGE_MESSAGES.tooLong)).toBe("not saved: Use 80 characters or fewer.");
  });
});
