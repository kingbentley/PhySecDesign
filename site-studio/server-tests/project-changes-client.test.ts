import { describe, expect, it } from "vitest";
import { operationIdField } from "../shared/accessTokens";
import { BUILDINGS_MAX, FLOORS_MAX, itemChange } from "../shared/projectItems";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { CHANGE_MESSAGES, CHANGE_URL, changeOutcome, createItemSaver, operationIdFor, serverClock, SHARED_NAME_RULES } from "../src/projects/projectChanges.js";
import { readProjectFor } from "../src/projects/projectsClient.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { notSaved, projectState, standingReasons } from "../src/sync/saveState.js";
import { listed, placeOf } from "../src/sync/unsavedList.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { settled, type Row } from "./save-queue-helpers";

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
    return { status: 200, body: { buildings: [item], floors: change.floor ? [{ id: change.floor.id, version: 1, name: nameOf(change.floor.name), buildingId: change.id }] : [], items: [], deleted: [] } };
  }
  return { status: 200, body: { buildings: [], floors: [{ ...item, buildingId: change.buildingId ?? BUILDING }], items: [], deleted: [] } };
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
type Failure = Error & { standing: string; openId: string | null };
const failureOf = (work: Promise<unknown>) => work.then(() => { throw new Error("saved"); }, (error: Failure) => error);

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
    const unanswered = { kind: "unanswered", reason: CHANGE_MESSAGES.noAnswer };
    for (const reply of [NO_ANSWER, refused("internal_error"), { status: 502, body: null }, { status: 200, body: null, bodyUnreadable: true }]) expect(changeOutcome(reply as never, "floor")).toEqual(reply === NO_ANSWER ? { ...unanswered, noAnswer: true } : unanswered);
    // An answer, but none that this build can read.
    for (const reply of [{ status: 200, body: {} }, { status: 200, body: null }, { status: 400, body: { error: { code: "made_up" } } }]) expect(changeOutcome(reply as never, "floor")).toEqual({ ...unanswered, isUnreadable: true });
    expect(changeOutcome(refused("updating") as never, "floor")).toEqual({ kind: "unanswered", reason: REFUSALS.updating.message, again: "updating" });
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
        const said = await reasonOf(saver.addFloor(BUILDING, name));
        if (name === "Level 2" && code !== "access_changed") expect(said, code).toBe(REASONS.mayBeInForm);
        else expect(said, code).toContain("not saved:");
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

  it("sent again under its own name and refused before the store looked: possibly saved, in the words of the list and never as not saved; the ended session is told (E01-REQ-52)", async () => {
    for (const code of ["not_signed_in", "two_step_setup_required", "account_changed", "project_not_found", "origin_refused", "https_required"] as const) {
      const { saver, signedOut } = saverWith(lost, () => refused(code));
      await reasonOf(saver.renameFloor(FLOOR, "Lobby"));
      const failure = await failureOf(saver.renameFloor(FLOOR, "Lobby"));
      expect([failure.message, failure.openId], code).toEqual([REASONS.mayBeInForm, FLOOR]);
      expect(failure.standing, code).toBe(`not saved: ${CHANGE_MESSAGES.noAnswerStanding}`);
      expect(signedOut, code).toEqual(code === "not_signed_in" ? [REFUSALS.not_signed_in.message] : []);
    }
  });

  it("under another name, and again not answered or refused before the store looked: what stays of that name, which was never sent, is that it is not saved, and is not tied to the first", async () => {
    for (const second of [lost, () => refused("not_signed_in"), () => refused("account_changed")]) {
      const { saver, sent } = saverWith(lost, second);
      await reasonOf(saver.addFloor(BUILDING, "Level 2"));
      const failure = await failureOf(saver.addFloor(BUILDING, "Level 3"));
      expect(failure.message).toContain("not saved: ");
      expect([failure.standing, failure.openId]).toEqual([`not saved: ${CHANGE_MESSAGES.access}`, null]);
      expect(sent[1]).toEqual(sent[0]);
    }
  });

  it("saved, its rename then refused, and the form closed: the next name is an item of its own", async () => {
    const { saver, sent } = saverWith(lost, savedReply, () => refused("item_name_taken"), savedReply);
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    await reasonOf(saver.addFloor(BUILDING, "Lobby"));
    saver.formClosed();
    await saver.addFloor(BUILDING, "Level 4");
    const { action, id, name } = sent.at(-1)!.changes[0];
    expect([action, name, id === sent[0]!.changes[0].id]).toEqual(["add", "Level 4", false]);
  });

  it("no answer again: still kept", async () => {
    const { saver, sent } = saverWith(lost, lost, savedReply);
    for (let time = 0; time < 2; time += 1) expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toContain("not saved:");
    await saver.addFloor(BUILDING, "Level 2");
    expect(new Set(sent.map(({ operationId }) => operationId)).size).toBe(1);
  });
});

/**
 * A stand-in for the server that holds the project and remembers every change it received. `lose` says what becomes of
 * the next change: its reply is lost once it was made, or it never arrives. `refuse` answers every change with a code.
 */
function standIn() {
  const items = {
    buildings: [{ id: BUILDING, version: 3, name: nameOf("Building A") }],
    floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }],
  };
  const server = { heard: null as string | null, received: [] as Body[], reads: 0, lose: null as "the reply" | "the change" | null, refuse: null as RefusalCode | null, readAs: null as unknown, role: "editor", mayEdit: true };
  const roles: (string | null)[] = [];
  const results = new Map<string, unknown>();
  const taken: { buildings: { id: string }[]; floors: { id: string }[] }[] = [];
  const signedOut: string[] = [];
  let rows: Row[] = [];
  /** What became of each closed form's change. */
  const looked: [string, string | null][] = [];
  /** What the page has put off, until the test lets that time pass. */
  let putOff: { run: () => void; ms: number }[] = [];
  const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const apply = (change: Change) => {
    if (change.action === "add") {
      const added = { id: change.id, version: 1, name: nameOf(change.name) };
      if (change.item === "floor") {
        const floor = { ...added, buildingId: change.buildingId! };
        items.floors.push(floor);
        return { buildings: [], floors: [floor], items: [], deleted: [] };
      }
      const floor = { id: change.floor!.id, version: 1, name: nameOf(change.floor!.name), buildingId: change.id };
      items.buildings.push(added);
      items.floors.push(floor);
      return { buildings: [added], floors: [floor], items: [], deleted: [] };
    }
    const list = change.item === "building" ? items.buildings : items.floors;
    const item = list.find(({ id }) => id === change.id)!;
    if (item.version !== change.version) return null;
    item.version += 1;
    item.name = nameOf(change.name);
    return change.item === "building" ? { buildings: [item], floors: [], items: [], deleted: [] } : { buildings: [], floors: [item], items: [], deleted: [] };
  };
  const names = () => ({ buildings: items.buildings.map(({ name }) => name.value), floors: items.floors.map(({ name }) => name.value) });
  const saver = createItemSaver({
    contents: { id: PROJECT, serverTime: SERVER_TIME, ...copy(items) },
    accountId: "account-1",
    onSaved: (saved: (typeof taken)[number]) => void taken.push(saved),
    onSignedOut: async (reason: string) => (signedOut.push(reason), server.heard),
    onRole: (role: string | null) => void roles.push(role),
    mayEdit: () => server.mayEdit,
    onStates: (states: Row[]) => void (rows = states),
    later: (run: () => void, ms: number) => void putOff.push({ run, ms }),
    onLooked: (id: string, reason: string | null) => void looked.push([id, reason]),
    look: async () => {
      server.reads += 1;
      return server.readAs ?? { kind: "found", project: { id: PROJECT, role: server.role, serverTime: SERVER_TIME, ...copy(items) } };
    },
    ask: async (body: Body) => {
      const lose = server.lose;
      server.lose = null;
      if (lose === "the change") return NO_ANSWER;
      server.received.push(body);
      if (server.refuse) return refused(server.refuse);
      const result = results.get(body.operationId) ?? copy(apply(body.changes[0]));
      if (!result) return refused("item_changed");
      results.set(body.operationId, result);
      return lose === "the reply" ? NO_ANSWER : { status: 200, body: result };
    },
  } as never);
  /** Someone else's rename, straight in the server. */
  const colleague = (item: "building" | "floor", id: string, name: string) => {
    const now = (item === "building" ? items.buildings : items.floors).find((found) => found.id === id)!;
    apply({ action: "rename", item, id, version: now.version, name });
  };
  return {
    server, saver, taken, signedOut, roles, names, colleague, looked,
    /** What the header's list shows of each: its name, place, state and reason. */
    listed: () => listed(notSaved(rows), { buildings: [], floors: [] } as never).map(({ kind, name, place, state, reasons }) => [kind, name, place, state, ...reasons]),
    rows: () => rows,
    async pass() {
      const now = putOff;
      putOff = [];
      for (const { run } of now) run();
      await settled();
      return now.map(({ ms }) => ms);
    },
  };
}

describe("a person who has become a Viewer (E01-REQ-27)", () => {
  it("a save refused because the person may no longer edit says so to the page, and another refusal does not", async () => {
    const { server, saver, roles } = standIn();
    server.refuse = "item_name_taken";
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toBe("not saved: A floor in this building already uses this name.");
    expect(roles).toEqual([]);
    server.refuse = "access_changed";
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toBe("not saved: access changed");
    expect(roles).toEqual([null]);
  });

  it("a read made by a save that finds a Viewer: what had arrived is shown, and nothing more is sent", async () => {
    const { server, saver, taken, roles, names } = standIn();
    server.lose = "the reply";
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    server.role = "viewer";
    saver.formClosed();
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 3"))).toBe("not saved: access changed");
    expect([roles, server.received.length, taken.length]).toEqual([["viewer"], 1, 1]);
    expect(names().floors).toEqual(["Ground floor", "Level 2"]);
  });

  it("Cancel, then the name that had been saved once more: it is saved, and the page is told of the role", async () => {
    const { server, saver, taken, roles } = standIn();
    server.lose = "the reply";
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    server.role = "viewer";
    saver.formClosed();
    expect(await saver.addFloor(BUILDING, "Level 2")).toBe(server.received[0]!.changes[0].id);
    expect([roles, server.received.length, taken.length]).toEqual([["viewer"], 1, 1]);
  });

  it("saved again after a lost reply and refused for the role: what had been saved is found and is saved", async () => {
    for (const save of [(from: ReturnType<typeof standIn>["saver"]) => from.addFloor(BUILDING, "Level 2"), (from: ReturnType<typeof standIn>["saver"]) => from.renameFloor(FLOOR, "Level 2")]) {
      const { server, saver, taken, roles } = standIn();
      server.lose = "the reply";
      await reasonOf(save(saver));
      server.refuse = "access_changed";
      server.role = "viewer";
      expect(await save(saver)).toBe(server.received[0]!.changes[0].id);
      expect([roles, server.received.length, server.reads, taken.length]).toEqual([[null, "viewer"], 2, 1, 1]);
    }
  });

  it("the same, with another name typed since, or a first sending that never arrived: that name is not saved", async () => {
    for (const [lose, name, shown] of [["the reply", "Level 3", 1], ["the change", "Level 2", 0]] as const) {
      const { server, saver, taken } = standIn();
      server.lose = lose;
      await reasonOf(saver.addFloor(BUILDING, "Level 2"));
      server.refuse = "access_changed";
      server.role = "viewer";
      expect(await reasonOf(saver.addFloor(BUILDING, name))).toBe("not saved: access changed");
      expect([taken.length, server.reads]).toEqual([shown, 1]);
    }
  });

  it("the same, and the project cannot be read: it does not say that the name was not saved as a fact", async () => {
    for (const readAs of [{ kind: "failed" }, { kind: "notFound", message: "" }, { kind: "signedOut", message: "Sign in to do this." }]) {
      const { server, saver } = standIn();
      server.lose = "the reply";
      await reasonOf(saver.addFloor(BUILDING, "Level 2"));
      server.refuse = "access_changed";
      server.readAs = readAs;
      expect(await reasonOf(saver.addFloor(BUILDING, "Level 2")), readAs.kind).toBe("not saved: the server did not answer, so this may have been saved. Reload the page to check.");
    }
  });

  it("a read that finds no such project tells the page that there is no role any more", async () => {
    const { server, saver, roles } = standIn();
    server.lose = "the change";
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "notFound", message: "" };
    saver.formClosed();
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 3"))).toBe("not saved: access changed");
    expect(roles).toEqual([null]);
  });

  it("a save without an answer has other words for where its form is gone", async () => {
    const { server, saver } = standIn();
    server.lose = "the reply";
    const failure = await saver.addFloor(BUILDING, "Level 2").then(() => null, (error: Error & { standing: string }) => error);
    expect([failure!.message, failure!.standing]).toEqual([`not saved: ${CHANGE_MESSAGES.noAnswer}`, "not saved: the server did not answer, so this may have been saved. Reload the page to check."]);
  });

  it("nothing is sent once the page is view-only, and an Editor again saves", async () => {
    const { server, saver, names } = standIn();
    server.mayEdit = false;
    expect(await reasonOf(saver.renameFloor(FLOOR, "Lobby"))).toBe("not saved: access changed");
    expect(server.received).toEqual([]);
    server.mayEdit = true;
    await saver.renameFloor(FLOOR, "Lobby");
    expect(names().floors).toEqual(["Lobby"]);
  });
});

describe("a save without an answer, then Cancel: the closed form writes nothing again", () => {
  it("an addition that had arrived: found by a read and shown, and the next name is an item of its own", async () => {
    const { server, saver, taken, names } = standIn();
    server.lose = "the reply";
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    saver.formClosed();
    await saver.addFloor(BUILDING, "Level 3");
    expect(names().floors).toEqual(["Ground floor", "Level 2", "Level 3"]);
    expect([server.received.map(({ changes: [change] }) => change.name), server.reads]).toEqual([["Level 2", "Level 3"], 1]);
    // Only the item that was asked for is taken from the read.
    expect(taken.map(({ buildings, floors }) => [...buildings, ...floors].map(({ id }) => id))).toEqual(server.received.map(({ changes: [change] }) => [change.id]));
  });

  it("an addition that never arrived: dropped, never made", async () => {
    const { server, saver, taken, names } = standIn();
    server.lose = "the change";
    await reasonOf(saver.addBuilding("Annexe"));
    saver.formClosed();
    await saver.addBuilding("Store");
    expect(names()).toEqual({ buildings: ["Building A", "Store"], floors: ["Ground floor", "Ground floor"] });
    expect([server.received.length, server.reads, taken.length]).toEqual([1, 1, 1]);
  });

  it("a building that had arrived, and the same name again: it is that one, with its floor, and nothing is sent", async () => {
    const { server, saver, taken, names } = standIn();
    server.lose = "the reply";
    await reasonOf(saver.addBuilding("Annexe"));
    saver.formClosed();
    const { floor } = server.received[0]!.changes[0];
    expect(await saver.addBuilding("Annexe")).toBe(floor!.id);
    expect(names().buildings).toEqual(["Building A", "Annexe"]);
    expect([server.received.length, taken.length, taken[0]!.floors[0]!.id]).toEqual([1, 1, floor!.id]);
  });

  it("a rename that had arrived: found by its version, and the next name is saved from that one", async () => {
    const { server, saver, names } = standIn();
    server.lose = "the reply";
    await reasonOf(saver.renameFloor(FLOOR, "Lobby"));
    saver.formClosed();
    await saver.renameFloor(FLOOR, "Reception");
    expect(names().floors).toEqual(["Reception"]);
    expect(server.received.map(({ changes: [change] }) => [change.version, change.name])).toEqual([[1, "Lobby"], [2, "Reception"]]);
  });

  it("a rename that never arrived: dropped, never made; the name it has sends nothing", async () => {
    for (const [name, versions] of [["Reception", [1]], ["Ground floor", []]] as const) {
      const { server, saver, names } = standIn();
      server.lose = "the change";
      await reasonOf(saver.renameFloor(FLOOR, "Lobby"));
      saver.formClosed();
      expect(await saver.renameFloor(FLOOR, name)).toBe(FLOOR);
      expect(names().floors).toEqual([name]);
      expect(server.received.map(({ changes: [change] }) => change.version)).toEqual(versions);
    }
  });

  it("a rename, and the item renamed by someone else: their name is shown first, not written over", async () => {
    const { server, saver, taken, names, colleague } = standIn();
    server.lose = "the change";
    await reasonOf(saver.renameFloor(FLOOR, "Lobby"));
    colleague("floor", FLOOR, "Atrium");
    saver.formClosed();
    expect(await reasonOf(saver.renameFloor(FLOOR, "Reception"))).toBe(`not saved: ${CHANGE_MESSAGES.changed}`);
    expect([names().floors, taken.length, server.received.length]).toEqual([["Atrium"], 1, 0]);
    await saver.renameFloor(FLOOR, "Reception");
    expect(names().floors).toEqual(["Reception"]);
  });

  it("the project cannot be read: the new save is not sent, says why, and what is not known is still looked for next time", async () => {
    const cases = [
      [{ kind: "failed" }, CHANGE_MESSAGES.noAnswer, 0],
      [{ kind: "notFound", message: "" }, CHANGE_MESSAGES.access, 0],
      [{ kind: "signedOut", message: "Sign in to do this." }, "Sign in to do this.", 1],
    ] as const;
    for (const [outcome, reason, told] of cases) {
      const { server, saver, signedOut, names } = standIn();
      server.lose = "the reply";
      await reasonOf(saver.addFloor(BUILDING, "Level 2"));
      server.readAs = outcome;
      saver.formClosed();
      expect(await reasonOf(saver.addFloor(BUILDING, "Level 3"))).toBe(`not saved: ${reason}`);
      expect([server.received.length, signedOut.length]).toEqual([1, told]);
      server.readAs = null;
      await saver.addFloor(BUILDING, "Level 3");
      expect([names().floors, server.reads]).toEqual([["Ground floor", "Level 2", "Level 3"], 2]);
    }
  });
});

describe("in the list of what is not saved (story 2.2, E01-REQ-29, 55)", () => {
  /** A saver whose first save was lost, with the row it left. */
  async function lostSave(lose: "the reply" | "the change", first: (saver: ReturnType<typeof standIn>["saver"]) => Promise<unknown>) {
    const world = standIn();
    world.server.lose = lose;
    const saving = reasonOf(first(world.saver));
    const during = world.listed();
    await saving;
    return { ...world, during };
  }

  it("each kind of save: Saving on its way, then as possibly saved with the line that points to its form, which nothing but the form says; nothing goes by itself; gone once the form settles it", async () => {
    const cases: [(saver: ReturnType<typeof standIn>["saver"]) => Promise<unknown>, string[], unknown][] = [
      [(saver) => saver.addFloor(BUILDING, "Level 2"), ["Floor", "Level 2", "Building A"], FLOOR],
      [(saver) => saver.addBuilding("Annexe"), ["Building", "Annexe", ""], undefined],
      [(saver) => saver.renameFloor(FLOOR, "Lobby"), ["Floor", "Lobby", "Building A · Ground floor"], FLOOR],
      [(saver) => saver.renameBuilding(BUILDING, "Main"), ["Building", "Main", "Building A"], FLOOR],
    ];
    for (const [save, shown, floorId] of cases) {
      const { server, saver, during, listed: list, rows, pass } = await lostSave("the reply", save);
      expect(during, shown[1]).toEqual([[...shown, "saving"]]);
      expect(list(), shown[1]).toEqual([[...shown, "unsaved", REASONS.mayBeInForm]]);
      expect(standingReasons([...notSaved(rows()).values()][0])).toEqual([]);
      expect(projectState(notSaved(rows()))).toEqual({ state: "unsaved", count: 1 });
      expect(placeOf(rows()[0]! as never, {} as never)).toEqual({ floorId, inList: true });
      expect([await pass(), server.received.length, server.reads]).toEqual([[], 1, 0]);
      const again = save(saver);
      expect(list()[0]!.slice(3), "sent again it does not look as if all were well").toEqual(["unsaved", REASONS.mayBeInForm]);
      await again;
      expect([list(), server.received.length]).toEqual([[], 2]);
    }
  });

  it("a save that is refused is not in it: its form says that", async () => {
    const { server, saver, listed: list } = standIn();
    server.refuse = "item_name_taken";
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    expect(list()).toEqual([]);
  });

  it("the form is closed: looked for at once, and shown when it is there; off the list whether it is or not, with nothing sent", async () => {
    for (const lose of ["the reply", "the change"] as const) {
      const { server, saver, taken, listed: list, pass } = await lostSave(lose, (item) => item.addFloor(BUILDING, "Level 2"));
      saver.formClosed();
      expect(list()).toEqual([["Floor", "Level 2", "Building A", "unsaved", REASONS.unanswered]]);
      await settled();
      expect([list(), taken.length, server.reads, await pass()], lose).toEqual([[], lose === "the reply" ? 1 : 0, 1, []]);
      expect(server.received).toHaveLength(lose === "the reply" ? 1 : 0);
    }
  });

  it("closed, and the project cannot be read: the row says to reload, and it is looked for again after 2, 5, 15 and every 30 seconds until it can", async () => {
    const { server, saver, taken, listed: list, pass } = await lostSave("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "failed" };
    saver.formClosed();
    await settled();
    const waits: number[] = [];
    for (let n = 0; n < 5; n += 1) {
      expect(list()).toEqual([["Floor", "Level 2", "Building A", "unsaved", REASONS.mayBeReload]]);
      waits.push(...(await pass()));
    }
    expect([waits, server.reads]).toEqual([[2000, 5000, 15000, 30000, 30000], 6]);
    server.readAs = null;
    await pass();
    expect([list(), taken.length, server.received.length, await pass()]).toEqual([[], 1, 1, []]);
  });

  it("closed, and the session is another one, or the person no member any more: its own line, no reading by itself, and looked for again once the page may go on", async () => {
    const cases = [
      [{ kind: "signedOut", message: "Sign in to do this." }, REASONS.mayBeSignedOut],
      [{ kind: "failed", otherAccount: true }, REASONS.mayBeOtherAccount],
      [{ kind: "notFound", message: "" }, REASONS.mayBeNoMember],
    ] as const;
    for (const [readAs, line] of cases) {
      const { server, saver, listed: list, pass } = await lostSave("the reply", (item) => item.renameFloor(FLOOR, "Lobby"));
      server.readAs = readAs;
      saver.formClosed();
      await settled();
      expect([list()[0]!.at(-1), await pass(), server.reads], line).toEqual([line, [], 1]);
      server.readAs = null;
      saver.resume();
      await settled();
      expect([list(), server.reads], line).toEqual([[], 2]);
    }
  });

  it("someone else renamed it since, found while the next form is open: their name is not written over unseen", async () => {
    const { server, saver, names, colleague } = await lostSave("the change", (item) => item.renameFloor(FLOOR, "Lobby"));
    colleague("floor", FLOOR, "Atrium");
    saver.formClosed();
    await settled();
    expect(await reasonOf(saver.renameFloor(FLOOR, "Reception"))).toBe(`not saved: ${CHANGE_MESSAGES.changed}`);
    expect([names().floors, server.received.length]).toEqual([["Atrium"], 0]);
    await saver.renameFloor(FLOOR, "Reception");
    expect(names().floors).toEqual(["Reception"]);
  });

  it("a save from the form reads the project just as the page would look again: one reading, and the save's own lost reply is not forgotten", async () => {
    const { server, saver, listed: list, pass, looked } = await lostSave("the change", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "failed" };
    saver.formClosed();
    await settled();
    server.readAs = null;
    server.lose = "the reply";
    const saving = reasonOf(saver.addFloor(BUILDING, "Level 3"));
    const passing = pass();
    saver.resume();
    expect(await saving).toBe(`not saved: ${CHANGE_MESSAGES.noAnswer}`);
    await passing;
    expect([server.reads, looked, list()]).toEqual([2, [], [["Floor", "Level 3", "Building A", "unsaved", REASONS.mayBeInForm]]]);
    await saver.addFloor(BUILDING, "Level 3");
    expect([server.received.length, new Set(server.received.map(({ operationId }) => operationId)).size]).toEqual([2, 1]);
  });

  it("the page is told what became of a closed form's change by its item: there, not made, changed first, changed since; whatever other item has the name", async () => {
    const cases: ["the reply" | "the change", string | null, string | null][] = [["the reply", null, null], ["the change", null, REASONS.access], ["the change", "Atrium", REASONS.changed], ["the reply", "Atrium", REASONS.changedSince]];
    for (const [lose, theirs, reason] of cases) {
      const { server, saver, colleague, looked } = await lostSave(lose, (item) => item.renameFloor(FLOOR, "Building A"));
      if (theirs) colleague("floor", FLOOR, theirs);
      server.role = "viewer";
      saver.formClosed();
      await settled();
      expect(looked, `${lose}, ${theirs}`).toEqual([[FLOOR, reason]]);
    }
  });

  it("closed, and the server asks this person to set up two-step verification: the row says it is checked then, and it is still looked for by itself", async () => {
    const { server, saver, listed: list, pass } = await lostSave("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "failed", setupRequired: true };
    saver.formClosed();
    await settled();
    expect(list()[0]!.at(-1)).toBe(REASONS.mayBeTwoStep);
    server.readAs = null;
    expect([await pass(), list()]).toEqual([[2000], []]);
  });

  it("closed, and signed out, and the same person turns out to be signed in still: it is looked for again by itself", async () => {
    const { server, saver, listed: list, pass } = await lostSave("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "signedOut", message: "Sign in to do this." };
    server.heard = "Your session was renewed meanwhile.";
    saver.formClosed();
    await settled();
    server.readAs = null;
    expect([await pass(), list()]).toEqual([[2000], []]);
  });

  it("a rename found as it was made: the next name is saved from it, not refused as someone else's", async () => {
    const { server, saver, names } = await lostSave("the reply", (item) => item.renameFloor(FLOOR, "Lobby"));
    saver.formClosed();
    await settled();
    await saver.renameFloor(FLOOR, "Reception");
    expect([names().floors, server.received.length]).toEqual([["Reception"], 2]);
  });

  it("someone else's rename found, and then another form opened: the page has shown their name by then, and the next one is saved", async () => {
    const { saver, names, colleague } = await lostSave("the change", (item) => item.renameFloor(FLOOR, "Lobby"));
    colleague("floor", FLOOR, "Atrium");
    saver.formClosed();
    await settled();
    saver.formClosed();
    await saver.renameFloor(FLOOR, "Reception");
    expect(names().floors).toEqual(["Reception"]);
  });

  it("a save that takes a closed form's reading for its own, in vain: the row says to reload, and it is looked for again by itself", async () => {
    const { server, saver, listed: list, pass } = await lostSave("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "failed" };
    saver.formClosed();
    await reasonOf(saver.addFloor(BUILDING, "Level 2"));
    expect([server.reads, list()[0]!.at(-1)]).toEqual([1, REASONS.mayBeReload]);
    server.readAs = null;
    expect([await pass(), list()]).toEqual([[2000], []]);
  });

  it("sent again, too old, and the session has ended by the reading, or had at an earlier one: the same name is possibly saved, in the words of the list; another name is not saved, and is not tied to the first (E01-REQ-52)", async () => {
    for (const isClosed of [false, true]) for (const name of ["Lobby", "Atrium"]) {
      const { server, saver } = await lostSave("the reply", (item) => item.renameFloor(FLOOR, "Lobby"));
      server.readAs = { kind: "signedOut", message: "Sign in to do this." };
      if (isClosed) saver.formClosed();
      else server.refuse = "operation_expired";
      await settled();
      const failure = await failureOf(saver.renameFloor(FLOOR, name));
      expect([failure.message, failure.standing, failure.openId], `${isClosed}, ${name}`).toEqual(name === "Lobby"
        ? [REASONS.mayBeInForm, `not saved: ${CHANGE_MESSAGES.noAnswerStanding}`, FLOOR]
        : ["not saved: Sign in to do this.", `not saved: ${CHANGE_MESSAGES.access}`, null]);
    }
  });

  it("saved, renamed by someone else since, and the same name saved again: not said to be not saved, whether the form is open or was opened again", async () => {
    for (const [how, save] of [
      ["a rename, the form open", (item: ReturnType<typeof standIn>["saver"]) => item.renameFloor(FLOOR, "Lobby")],
      ["a rename, the form opened again", (item: ReturnType<typeof standIn>["saver"]) => item.renameFloor(FLOOR, "Lobby")],
      ["an addition, the form open", (item: ReturnType<typeof standIn>["saver"]) => item.addFloor(BUILDING, "Lobby")],
    ] as const) {
      const { server, saver, colleague } = await lostSave("the reply", save);
      if (how.endsWith("again")) {
        server.readAs = { kind: "failed" };
        saver.formClosed();
        await settled();
        server.readAs = null;
      } else server.refuse = "operation_expired";
      colleague("floor", server.received[0]!.changes[0].id, "Atrium");
      const failure = await failureOf(save(saver));
      expect([failure.message, failure.standing, failure.openId], how).toEqual([REASONS.changedSince, REASONS.changedSince, null]);
    }
  });

  it("the page is left: nothing is read or told any more", async () => {
    const { server, saver, listed: list, pass } = await lostSave("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
    server.readAs = { kind: "failed" };
    saver.formClosed();
    await settled();
    saver.close();
    server.readAs = null;
    await pass();
    expect([server.reads, list().length]).toEqual([1, 1]);
  });
});

describe("whose reading it is (E01-REQ-61)", () => {
  const session = (accountId: string) => async () => ({ kind: "signedIn", name: "A", accountId, role: "standard", installationName: null }) as never;
  const found = { kind: "found", project: { id: PROJECT } } as never;

  it("the project is read first and the session after it: another account's, an ended one's or one that cannot be read is no reading", async () => {
    const order: string[] = [];
    const read = (outcome: unknown) => async () => (order.push("project"), outcome as never);
    const then = (answer: () => Promise<never>) => async () => (order.push("session"), answer());
    for (const outcome of [found, { kind: "notFound", message: "" }]) {
      expect(await readProjectFor(PROJECT, "account-1", { read: read(outcome), session: then(session("account-1")) })).toEqual(outcome);
      expect(await readProjectFor(PROJECT, "account-1", { read: read(outcome), session: then(session("account-2")) })).toEqual({ kind: "failed", otherAccount: true });
      expect(await readProjectFor(PROJECT, "account-1", { read: read(outcome), session: then(async () => ({ kind: "unknown" }) as never) })).toEqual({ kind: "failed" });
      expect(await readProjectFor(PROJECT, "account-1", { read: read(outcome), session: then(async () => ({ kind: "signedOut", installationName: null }) as never) })).toMatchObject({ kind: "signedOut" });
    }
    expect(order).toEqual(Array.from({ length: 8 }, () => ["project", "session"]).flat());
    expect(await readProjectFor(PROJECT, "account-1", { read: read({ kind: "failed" }), session: session("account-1") })).toEqual({ kind: "failed" });
  });
});

describe("a save without an answer whose identifier is too old when it is sent again", () => {
  /** Loses the first save, then refuses every change as too old until `then` runs. */
  async function expired(lose: "the reply" | "the change", first: (saver: ReturnType<typeof standIn>["saver"]) => Promise<unknown>) {
    const world = standIn();
    world.server.lose = lose;
    await reasonOf(first(world.saver));
    const { server } = world;
    // The first request alone is too old: the next has a new identifier.
    const old = server.received[0]?.operationId;
    const received = server.received;
    server.refuse = "operation_expired";
    server.received = Object.assign(received, {
      push: (body: Body) => {
        if (old !== undefined ? body.operationId !== old : received.length > 0) server.refuse = null;
        return Array.prototype.push.call(received, body);
      },
    });
    return world;
  }

  it("it had been saved: found, and the same name is that item, another name its rename; never a second item", async () => {
    for (const name of ["Level 2", "Level 3"]) {
      const { saver, server, names } = await expired("the reply", (item) => item.addFloor(BUILDING, "Level 2"));
      const { id } = server.received[0]!.changes[0];
      expect(await saver.addFloor(BUILDING, name)).toBe(id);
      expect(names().floors).toEqual(["Ground floor", name]);
      expect(server.reads).toBe(1);
    }
    const { saver, names } = await expired("the reply", (item) => item.renameBuilding(BUILDING, "Main block"));
    await saver.renameBuilding(BUILDING, "East block");
    expect(names().buildings).toEqual(["East block"]);
  });

  it("it had not been saved: saved now, once, under a new identifier", async () => {
    const { saver, server, names } = await expired("the change", (item) => item.addFloor(BUILDING, "Level 2"));
    await saver.addFloor(BUILDING, "Level 2");
    expect(names().floors).toEqual(["Ground floor", "Level 2"]);
    expect([server.received.length, server.reads]).toEqual([2, 1]);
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
      const saver = (readTime: (() => Promise<string>) | null) =>
        createItemSaver({
          contents: { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [] },
          accountId: "account-1",
          onSaved: () => {},
          clock,
          look: async () => (readTime ? { kind: "found", project: { serverTime: await readTime() } } : { kind: "failed" }),
          ask: async (body: Body) => (asked.push(body.operationId), savedReply(body)),
        } as never);
      await saver(null).addFloor(BUILDING, "Level 2");
      await saver(async () => "2026-12-30T08:00:00.000Z").addFloor(BUILDING, "Level 3");
      expect(asked.map((id) => id.slice(0, 19))).toEqual([new Date(Date.parse(SERVER_TIME) + Math.max(dateBy, elapsedBy)).toISOString().slice(0, 19), "2026-12-30T08:00:00"]);
    }
  });

  it("the server is asked, and the session has ended: the page is told, and nothing is sent", async () => {
    const { at, clock } = clockAt(Date.parse(SERVER_TIME));
    at.date += 60 * MINUTE;
    const [asked, signedOut]: [Body[], string[]] = [[], []];
    const saver = createItemSaver({
      contents: { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [] },
      accountId: "account-1",
      onSaved: () => {},
      onSignedOut: (reason: string) => void signedOut.push(reason),
      clock,
      look: async () => ({ kind: "signedOut", message: "Sign in to do this." }),
      ask: async (body: Body) => (asked.push(body), savedReply(body)),
    } as never);
    expect(await reasonOf(saver.addFloor(BUILDING, "Level 2"))).toBe("not saved: Sign in to do this.");
    expect([asked, signedOut]).toEqual([[], ["Sign in to do this."]]);
  });

  it("an identifier has the shared form", () => {
    expect(operationIdField.safeParse(operationIdFor(Date.parse(SERVER_TIME) + 999)).success).toBe(true);
  });
});

describe("the most a project holds", () => {
  it("is what the workspace opens: the greatest number of each opens, one more does not", () => {
    const contents = (buildings: number, floors: number) => {
      const listed = Array.from({ length: buildings }, () => ({ id: uuid(), version: 1, name: nameOf("B") }));
      return { id: PROJECT, name: "Full", items: [], buildings: listed, floors: Array.from({ length: floors }, () => ({ id: uuid(), version: 1, name: nameOf("F"), buildingId: listed[0]!.id })) };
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
    const { hidden } = CHANGE_MESSAGES;
    expect(hidden).toBe("Remove the hidden characters from this name.");
    expect([problem("Level\u00002"), problem("Level \ud800"), problem("\u0007"), problem("\u0007".repeat(81))]).toEqual([hidden, hidden, CHANGE_MESSAGES.empty, CHANGE_MESSAGES.tooLong]);
    expect([same("Level 2", "LEVEL\u200b 2"), same("Level 2", "Level 3")]).toEqual([true, false]);
    expect(said(CHANGE_MESSAGES.tooLong)).toBe("not saved: Use 80 characters or fewer.");
  });
});
