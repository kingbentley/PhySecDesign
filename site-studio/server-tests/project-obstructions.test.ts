import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { OBSTRUCTIONS_PER_FLOOR, POINTS_MAX } from "../shared/itemLimits";
import { itemChange } from "../shared/projectItems";
import { REFUSALS } from "../shared/refusal";
import type { SavedItem } from "../shared/savedItems";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import {
  activityOf,
  addBuilding,
  addFloor,
  addWall,
  agentChange,
  bodyOf,
  callersOf,
  change,
  CHANGE,
  changeItem,
  deleteItem,
  line,
  logOf,
  opened,
  read,
  refusal,
  rename,
  roomClock,
  roomOf,
  saved,
  SECOND,
  SQUARE,
  store,
  uuid,
  worldOf,
  type World,
  withheld,
} from "./project-change-helpers";
import { post, type GateBrowser } from "./signin-helpers";
import { logged, query, tokenOf } from "./token-helpers";

// Walls and solid obstructions in a project's own store (story 2.2, story 1): the first kind of item in the table that
// every later kind uses, through the same route, gate, log and operation identifiers as buildings and floors
// (project-changes.test.ts, project-change-log.test.ts).

let world: World;
beforeAll(async () => {
  world = await worldOf("obstructions");
}, 120_000);

type Wall = Extract<SavedItem, { item: "obstruction" }>;
const itemsOf = async (who: GateBrowser, projectId: string) => (await read(who, projectId)).items as Wall[];
const byMember = ({ accountId }: GateBrowser) => ({ source: "member" as const, ref: accountId });
const runIn = (projectId: string, statement: string) => runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => state.storage.sql.exec(statement).toArray());

/** One wall saved by the Editor, as the reply has it. */
async function wallOn(projectId: string, floorId: string, values: Parameters<typeof addWall>[1] = {}): Promise<Wall> {
  return (await saved(change(world.editor, projectId, [addWall(floorId, values)]))).items[0] as Wall;
}

describe("adding, changing and deleting (E01-REQ-04 to 07, 09)", { timeout: 120_000 }, () => {
  it("each is an item with a version of its own; a second member reads the last values and not the deleted one, also after a restart, and reading adds nothing", async () => {
    const { editor, viewer } = world;
    const [p, q] = [await opened(world, "Walls"), await opened(world, "Walls elsewhere")];
    const other = await store(q.id);
    const wall = addWall(p.floor.id, { name: "Lobby" });
    const block = addWall(p.floor.id, { type: "obstacle", name: "Lift", points: SQUARE, height: 2 });
    const first: SavedItem = { item: "obstruction", id: wall.id, version: 1, floorId: p.floor.id, values: { ...wall.values, name: { value: "Lobby", ...byMember(editor) } } };
    expect(await saved(change(editor, p.id, [wall]))).toEqual({ buildings: [], floors: [], items: [first], deleted: [] });
    const second = (await saved(change(editor, p.id, [block]))).items[0]!;
    expect(second).toMatchObject({ version: 1, values: { type: "obstacle", points: SQUARE } });
    const off = { ...second, version: 2, values: { ...second.values, blocksViews: false } };
    expect((await saved(change(editor, p.id, [changeItem(second, { blocksViews: false })]))).items).toEqual([off]);
    expect(await itemsOf(world.admin, p.id)).toEqual([first, off]);
    expect(await saved(change(editor, p.id, [deleteItem(first)]))).toEqual({ buildings: [], floors: [], items: [], deleted: [{ item: "obstruction", id: wall.id }] });
    expect(await itemsOf(world.admin, p.id)).toEqual([off]);
    const held = await store(p.id);
    await evictDurableObject(roomOf(p.id));
    expect(await itemsOf(world.admin, p.id)).toEqual([off]);
    expect(await store(p.id), "opening writes nothing").toBe(held);
    expect(await store(q.id), "the other project").toBe(other);
  });

  it("a change carries the changed values alone, and the name keeps its source", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Height alone");
    const token = await tokenOf(editor);
    const wall = (await saved(agentChange(installed, token, p.id, [addWall(p.floor.id)]))).items[0] as Wall;
    const [higher] = (await saved(change(editor, p.id, [changeItem(wall, { height: 4.5 })]))).items as Wall[];
    // The token's own reply, `wall`, names no reference (story 2.27).
    expect(withheld(higher)).toEqual({ ...wall, version: 2, values: { ...wall.values, height: 4.5 } });
    expect(higher!.values.name).toEqual({ value: "Wall 1", source: "agent", ref: token.id });
  });

  it("the walls of a floor are read in the order they were added, whatever is changed or deleted between", async () => {
    const { editor } = world;
    const p = await opened(world, "In order");
    const walls = ["A", "B", "C", "D"].map((name) => addWall(p.floor.id, { name }));
    await saved(change(editor, p.id, walls));
    await saved(change(editor, p.id, [changeItem({ ...walls[0]!, version: 1 }, { height: 5 }), deleteItem({ ...walls[1]!, version: 1 })]));
    await saved(change(editor, p.id, [addWall(p.floor.id, { name: "E" })]));
    expect((await itemsOf(editor, p.id)).map(({ values }) => values.name.value)).toEqual(["A", "C", "D", "E"]);
  });

  it("a wall may go in with the floor it stands on, in one operation", async () => {
    const { editor } = world;
    const p = await opened(world, "With its floor");
    const [floor, annexe] = [addFloor(p.building.id, "Level 1"), addBuilding("Annexe")];
    await saved(change(editor, p.id, [floor, addWall(floor.id), annexe, addWall(annexe.floor.id)]));
    expect((await itemsOf(editor, p.id)).map(({ floorId }) => floorId).sort()).toEqual([floor.id, annexe.floor.id].sort());
    expect((await logOf(p.id)).length).toBe(1);
  });
});

describe("identifiers (E01-REQ-10)", { timeout: 120_000 }, () => {
  it("a deleted wall's is refused as used, for any kind of item and after a restart; the same deletion sent twice answers the first result", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Used");
    const wall = await wallOn(p.id, p.floor.id);
    const body = bodyOf(p.id, [deleteItem(wall)], { accountId: editor.accountId });
    const asks = async () => (await post(installed.env, CHANGE.path, body, { cookies: editor.cookies })).text();
    const first = await asks();
    expect(JSON.parse(first)).toMatchObject({ deleted: [{ id: wall.id }] });
    const after = await store(p.id);
    expect(await asks()).toBe(first);
    expect(await store(p.id)).toBe(after);
    await evictDurableObject(roomOf(p.id));
    const used = { code: "item_exists", field: "changes.0.id" };
    expect(await refusal(change(editor, p.id, [{ ...addWall(p.floor.id), id: wall.id }]))).toMatchObject(used);
    expect(await refusal(change(editor, p.id, [{ ...addFloor(p.building.id, "Level 9"), id: wall.id }]))).toMatchObject(used);
    // Another operation that deletes it finds nothing, and a deletion does not free its identifier for an addition beside it.
    expect(await refusal(change(editor, p.id, [deleteItem(wall)]))).toMatchObject({ code: "item_not_found", field: "changes.0.id" });
    const next = await wallOn(p.id, p.floor.id);
    expect(await refusal(change(editor, p.id, [deleteItem(next), { ...addWall(p.floor.id), id: next.id }]))).toMatchObject({ code: "item_exists", field: "changes.1.id" });
    expect((await itemsOf(editor, p.id)).map(({ id }) => id)).toEqual([next.id]);
  });

  it("one in use, by a wall or a floor, or twice in one operation, and a floor or a wall the project does not have: refused, nothing written", async () => {
    const { editor } = world;
    const [p, q] = [await opened(world, "In use"), await opened(world, "In use elsewhere")];
    const [wall, theirs] = [await wallOn(p.id, p.floor.id), await wallOn(q.id, q.floor.id)];
    const before = await store(p.id);
    const twin = addWall(p.floor.id);
    const cases: [string, unknown[], string, string][] = [
      ["a wall's", [{ ...addWall(p.floor.id), id: wall.id }], "item_exists", "changes.0.id"],
      ["a floor's", [{ ...addWall(p.floor.id), id: p.floor.id }], "item_exists", "changes.0.id"],
      ["a floor under a wall's", [{ ...addFloor(p.building.id, "Level 9"), id: wall.id }], "item_exists", "changes.0.id"],
      ["one twice", [twin, twin], "item_exists", "changes.1.id"],
      ["no such floor", [addWall(uuid())], "item_not_found", "changes.0.floorId"],
      ["another project's floor", [addWall(q.floor.id)], "item_not_found", "changes.0.floorId"],
      ["a building for a floor", [addWall(p.building.id)], "item_not_found", "changes.0.floorId"],
      ["another project's wall changed", [changeItem(theirs, { height: 4 })], "item_not_found", "changes.0.id"],
      ["another project's wall deleted", [deleteItem(theirs)], "item_not_found", "changes.0.id"],
      ["one wall changed and deleted", [changeItem(wall, { height: 4 }), deleteItem({ ...wall, version: 2 })], "invalid_input", "changes.1.id"],
    ];
    for (const [what, changes, code, field] of cases) expect(await refusal(change(editor, p.id, changes)), what).toMatchObject({ code, field });
    expect(await store(p.id)).toBe(before);
  });
});

describe("values (E01-REQ-11)", { timeout: 120_000 }, () => {
  const at = (north: number, east: number) => ({ lat: 41.8898 + north * 0.0001, lng: -87.6366 + east * 0.0001 });
  const CROSSED = [at(0, 0), at(1, 1), at(1, 0), at(0, 1)];

  it("each wrong value is refused with its field named, when added and when changed, and nothing is saved or cut", async () => {
    const { editor } = world;
    const p = await opened(world, "Wrong values");
    const wall = await wallOn(p.id, p.floor.id);
    const block = await wallOn(p.id, p.floor.id, { type: "obstacle", points: SQUARE });
    const before = await store(p.id);
    const long = "n".repeat(101);
    const cases: [string, "wall" | "obstacle", Record<string, unknown>, string][] = [
      ["one point", "wall", { points: line(1) }, "points"],
      ["101 points", "wall", { points: line(POINTS_MAX + 1) }, "points"],
      ["two points in one place", "wall", { points: [at(0, 0), at(0, 0)] }, "points"],
      ["an outline of two points", "obstacle", { points: line(2) }, "points"],
      ["an outline that crosses itself", "obstacle", { points: CROSSED }, "points"],
      ["an outline without an area", "obstacle", { points: line(3) }, "points"],
      ["an outline that repeats its first point", "obstacle", { points: [...SQUARE, SQUARE[0]] }, "points"],
      ["a point north of the map", "wall", { points: [at(0, 0), { lat: 85.1, lng: 0 }] }, "points.1.lat"],
      ["a point past the 180th degree", "wall", { points: [at(0, 0), { lat: 1, lng: 180.1 }] }, "points.1.lng"],
      ["a point with more in it", "wall", { points: [at(0, 0), { ...at(1, 0), height: 2 }] }, "points.1"],
      ["a point as text", "wall", { points: [at(0, 0), { lat: "41.88", lng: -87.6 }] }, "points.1.lat"],
      ["a height of 0", "wall", { height: 0 }, "height"],
      ["a height of 51", "wall", { height: 51 }, "height"],
      ["a height as text", "wall", { height: "3" }, "height"],
      ["no height", "wall", { height: null }, "height"],
      ["101 characters", "wall", { name: long }, "name"],
      ["a line break", "wall", { name: "Lobby\npartition" }, "name"],
      ["half a character", "wall", { name: "Lobby \ud800" }, "name"],
      ["a name with its source", "wall", { name: { value: "Lobby", source: "member", ref: "x" } }, "name"],
      ["blocks views as text", "wall", { blocksViews: "true" }, "blocksViews"],
    ];
    for (const [what, type, values, field] of cases) {
      const adding = await change(editor, p.id, [addWall(p.floor.id, { type, ...(type === "obstacle" ? { points: SQUARE } : {}), ...values })]);
      expect((await adding.clone().text()).includes(long), what).toBe(false);
      const wrong = { code: "invalid_input", field: `changes.0.values.${field}` };
      expect(await refusal(adding), `${what}, added`).toMatchObject(wrong);
      expect(await refusal(change(editor, p.id, [changeItem(type === "wall" ? wall : block, values)])), `${what}, changed`).toMatchObject(wrong);
    }
    const { height: _none, ...without } = addWall(p.floor.id).values;
    const others: [string, unknown, string][] = [
      ["a value missing", { ...addWall(p.floor.id), values: without }, "changes.0.values.height"],
      ["another type", addWall(p.floor.id, { type: "fence" as never }), "changes.0.values.type"],
      ["a value it does not have", addWall(p.floor.id, { colour: "red" } as never), "changes.0.values"],
      ["nothing changed", changeItem(wall, {}), "changes.0.values"],
      ["its type changed", changeItem(wall, { type: "obstacle" }), "changes.0.values"],
      ["another floor", { ...changeItem(wall, { height: 4 }), floorId: p.floor.id }, "changes.0"],
      ["another kind", { ...addWall(p.floor.id), item: "tree" }, "changes.0.item"],
      ["no version", { ...deleteItem(wall), version: undefined }, "changes.0.version"],
    ];
    for (const [what, asked, field] of others) expect(await refusal(change(editor, p.id, [asked])), what).toMatchObject({ code: "invalid_input", field });
    expect(await store(p.id)).toBe(before);
  });

  it("too many points end the check: an outline of 101 is not looked through for crossings, whose cost grows with their square", () => {
    const inOneLine = itemChange.safeParse(addWall(uuid(), { type: "obstacle", points: line(POINTS_MAX + 1) }));
    expect(inOneLine.error!.issues.map(({ code, path }) => [code, path.join(".")])).toEqual([["too_big", "values.points"]]);
  });

  it("what is allowed is kept exactly as sent: the limits, a wall that crosses itself, and a name with spaces around it, unseen characters or none", async () => {
    const { editor } = world;
    const p = await opened(world, "Kept values");
    const kept: Parameters<typeof addWall>[1][] = [
      { height: 0.1, points: line(POINTS_MAX) },
      { height: 50, points: CROSSED },
      { points: [{ lat: -85, lng: -180 }, { lat: 85, lng: 180 }] },
      ...["  Lobby  partition ", "Cafe\u0301", "\u200b", "", "\u{1F9F1}".repeat(100)].map((name) => ({ name })),
      { type: "obstacle", points: SQUARE.slice(0, 3) },
    ];
    const walls = kept.map((values) => addWall(p.floor.id, values));
    await saved(change(editor, p.id, walls));
    const plain = ({ id, values }: Wall) => ({ id, values: { ...values, name: values.name.value } });
    expect((await itemsOf(editor, p.id)).map(plain)).toEqual(walls.map(({ id, values }) => ({ id, values })));
  });
});

describe("how many (E01-REQ-13)", { timeout: 120_000 }, () => {
  it("the 101st on a floor is refused with the limit named; a change is not, nor one on another floor, nor one in place of another", async () => {
    const { editor } = world;
    const p = await opened(world, "Full floor");
    const level = addFloor(p.building.id, "Level 1");
    // 100 changes are the most one operation carries.
    await saved(change(editor, p.id, [level, ...Array.from({ length: OBSTRUCTIONS_PER_FLOOR - 1 }, () => addWall(p.floor.id))]));
    const last = await wallOn(p.id, p.floor.id);
    const before = await store(p.id);
    const full = { code: "item_limit", message: "A floor holds at most 100 walls and obstructions. Nothing was changed." };
    expect(await refusal(change(editor, p.id, [addWall(p.floor.id, { type: "obstacle", points: SQUARE })]))).toEqual(full);
    expect(await refusal(change(editor, p.id, [addWall(level.id), addWall(p.floor.id)]))).toEqual(full);
    expect(await store(p.id)).toBe(before);
    await saved(change(editor, p.id, [changeItem(last, { height: 4 })]));
    await saved(change(editor, p.id, [addWall(level.id)]));
    await saved(change(editor, p.id, [addWall(p.floor.id), deleteItem({ ...last, version: 2 })]));
    expect((await itemsOf(editor, p.id)).filter(({ floorId }) => floorId === p.floor.id)).toHaveLength(OBSTRUCTIONS_PER_FLOOR);
  });
});

describe("who (E01-REQ-14 to 16)", { timeout: 120_000 }, () => {
  it("each action by every kind of caller: who may not is refused, with the items, the log and the projects' rows the same before and after; who may is saved", async () => {
    const { installed, viewer } = world;
    const p = await opened(world, "Callers of walls");
    const { refused, admitted } = await callersOf(world, p.id);
    const rows = async () => JSON.stringify(await query(installed, `SELECT * FROM ${PROJECTS_TABLE} ORDER BY id`));
    let wall = await wallOn(p.id, p.floor.id);
    const actions = { add: () => addWall(p.floor.id), change: () => changeItem(wall, { height: 4 }), delete: () => deleteItem(wall) };
    const [before, rowsBefore] = [await store(p.id), await rows()];
    for (const [who, asks, code] of refused) {
      for (const [action, made] of Object.entries(actions)) {
        expect((await refusal(asks([made()]))).code, `${who}: ${action}`).toBe(code);
        expect((await store(p.id)) === before, `${who}: ${action}: the store is unchanged`).toBe(true);
        expect((await rows()) === rowsBefore, `${who}: ${action}: the projects' rows are unchanged`).toBe(true);
      }
    }
    for (const [who, asks] of admitted) {
      wall = (await saved(asks([actions.change()]))).items[0] as Wall;
      await saved(asks([actions.delete()]));
      wall = (await saved(asks([actions.add()]))).items[0] as Wall;
      expect(withheld(await itemsOf(world.admin, p.id)), who).toEqual(withheld([wall]));
    }
    expect((await logOf(p.id)).length).toBe(1 + 3 * admitted.length);
  });

  it("a token's name for a wall is the agent's, a member's new name the member's, and the log says who made each", async () => {
    const { installed, editor, viewer } = world;
    const p = await opened(world, "By an agent");
    const token = await tokenOf(editor, { name: "Survey agent" });
    const wall = (await saved(agentChange(installed, token, p.id, [addWall(p.floor.id, { name: "Found wall" })]))).items[0] as Wall;
    expect((await itemsOf(world.admin, p.id))[0]!.values.name).toEqual({ value: "Found wall", source: "agent", ref: token.id });
    await saved(change(editor, p.id, [changeItem(wall, { name: "Lobby" })]));
    expect((await itemsOf(world.admin, p.id))[0]!.values.name).toEqual({ value: "Lobby", ...byMember(editor) });
    expect(await logOf(p.id)).toMatchObject([
      { account_name: "Eve Editor", session_ref: null, via: { tokenId: token.id, tokenName: "Survey agent" } },
      { account_name: "Eve Editor", session_ref: expect.any(String), via: null },
    ]);
  });
});

describe("the log, and whole or nothing (E01-REQ-17, 18; INV-1, INV-3)", { timeout: 120_000 }, () => {
  it("an addition, a change and a deletion: one entry each, with every value before and after", async () => {
    const { editor } = world;
    const p = await opened(world, "Logged walls");
    const wall = await wallOn(p.id, p.floor.id);
    const [changed] = (await saved(change(editor, p.id, [changeItem(wall, { height: 4, name: "Lobby" })]))).items;
    await saved(change(editor, p.id, [deleteItem(changed!)]));
    expect(changed).toMatchObject({ version: 2, values: { height: 4 } });
    expect((await logOf(p.id)).map(({ changes }) => changes)).toEqual([
      [{ item: "obstruction", before: null, after: wall }],
      [{ item: "obstruction", before: wall, after: changed }],
      [{ item: "obstruction", before: changed, after: null }],
    ]);
  });

  it("two pages change one wall from one version: the second is refused with the wall as it is now, and the first value stays; so for a deletion", async () => {
    const { editor, admin, viewer } = world;
    const p = await opened(world, "Two pages");
    const wall = await wallOn(p.id, p.floor.id);
    const [now] = (await saved(change(admin, p.id, [changeItem(wall, { height: 4 })]))).items;
    const before = await store(p.id);
    const stale = { code: "item_changed", message: REFUSALS.item_changed.message, field: "changes.0.version", current: [now] };
    expect(await refusal(change(editor, p.id, [changeItem(wall, { height: 5 })]))).toEqual(stale);
    expect(await refusal(change(editor, p.id, [deleteItem(wall)]))).toEqual(stale);
    // The version is looked at before what only the store can find wrong with the values.
    expect(await refusal(change(editor, p.id, [changeItem(wall, { points: [line(1)[0], line(1)[0]] })]))).toEqual(stale);
    expect(await store(p.id)).toBe(before);
    expect(await itemsOf(world.admin, p.id)).toEqual([now]);
  });

  it("a change whose reply was lost, then someone else's, then the first sent again: its first result is answered, their value stays, and each has one log entry; a next change on that result's version is refused (story 4: E01-REQ-24)", async () => {
    const { installed, editor, admin, viewer } = world;
    const p = await opened(world, "Lost reply");
    const wall = await wallOn(p.id, p.floor.id);
    const body = bodyOf(p.id, [changeItem(wall, { height: 4 })], { accountId: editor.accountId });
    const asks = async () => (await post(installed.env, CHANGE.path, body, { cookies: editor.cookies })).text();
    const first = await asks();
    const [mine] = (JSON.parse(first) as { items: SavedItem[] }).items;
    const [theirs] = (await saved(change(admin, p.id, [changeItem(mine!, { height: 9 })]))).items;
    const before = await store(p.id);
    expect(await asks()).toBe(first);
    expect(await store(p.id)).toBe(before);
    expect(await refusal(change(editor, p.id, [changeItem(mine!, { height: 5 })]))).toMatchObject({ code: "item_changed", current: [theirs] });
    expect([await itemsOf(world.admin, p.id), (await logOf(p.id)).length]).toEqual([[theirs], 3]);
  });

  it("an operation of three items with one stale, in each place, changes none (version 6 story 2.5, E05-REQ-43)", async () => {
    const { editor } = world;
    const p = await opened(world, "Threes");
    const walls = [await wallOn(p.id, p.floor.id), await wallOn(p.id, p.floor.id), await wallOn(p.id, p.floor.id)];
    for (const at of [0, 1, 2]) {
      const before = await store(p.id);
      const entries = (await logOf(p.id)).length;
      const changes = walls.map((one, n) => changeItem(n === at ? { ...one, version: 9 } : one, { height: 5 }));
      expect(await refusal(change(editor, p.id, changes))).toMatchObject({ code: "item_changed", field: `changes.${at}.version`, current: [{ id: walls[at]!.id, version: 1 }] });
      expect([await store(p.id), (await logOf(p.id)).length]).toEqual([before, entries]);
    }
  });

  it("an operation of two items with one stale or wrong changes neither, and leaves no entry and no kept result", async () => {
    const { editor } = world;
    const p = await opened(world, "Pairs");
    const [one, two] = [await wallOn(p.id, p.floor.id), await wallOn(p.id, p.floor.id)];
    await saved(change(editor, p.id, [changeItem(two, { height: 4 })]));
    const before = await store(p.id);
    const pairs: [unknown[], string, string][] = [
      [[changeItem(one, { height: 5 }), changeItem(two, { height: 5 })], "item_changed", "changes.1.version"],
      [[deleteItem(one), deleteItem(two)], "item_changed", "changes.1.version"],
      [[rename("floor", p.floor, "Lobby"), deleteItem(two)], "item_changed", "changes.1.version"],
      // Found only once the first is written: the wall's two points in one place.
      [[deleteItem(one), changeItem({ ...two, version: 2 }, { points: [line(1)[0], line(1)[0]] })], "invalid_input", "changes.1.values.points"],
    ];
    for (const [changes, code, field] of pairs) {
      expect(await refusal(change(editor, p.id, changes))).toMatchObject({ code, field });
      expect(await store(p.id)).toBe(before);
    }
  });

  it("a log entry that fails leaves nothing of an addition, a change and a deletion, and the same request is then saved", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Failing log");
    const [one, two] = [await wallOn(p.id, p.floor.id), await wallOn(p.id, p.floor.id)];
    const before = await store(p.id);
    const body = bodyOf(p.id, [addWall(p.floor.id), changeItem(one, { height: 4 }), deleteItem(two)], { accountId: editor.accountId });
    const asks = () => post(installed.env, CHANGE.path, body, { cookies: editor.cookies });
    await runIn(p.id, `CREATE TRIGGER made_to_fail BEFORE INSERT ON ${CHANGE_LOG_TABLE} BEGIN SELECT RAISE(ABORT, 'made to fail'); END`);
    expect(await logged([], async () => (await asks()).status)).toBe(500);
    await runIn(p.id, "DROP TRIGGER made_to_fail");
    expect(await store(p.id)).toBe(before);
    expect(await saved(asks())).toMatchObject({ items: [{ version: 1 }, { id: one.id, version: 2 }], deleted: [{ id: two.id }] });
    expect((await logOf(p.id)).length).toBe(3);
  });

  it("a saved wall, and a deleted one, is the project's last activity in both lists", async () => {
    const { admin, editor } = world;
    const p = await opened(world, "Active walls");
    const at = Date.now() + 40 * SECOND;
    await roomClock(p.id, at);
    const wall = await wallOn(p.id, p.floor.id);
    expect(await activityOf(admin, p.id)).toBe(at);
    await roomClock(p.id, at + SECOND);
    await saved(change(editor, p.id, [deleteItem(wall)]));
    expect(await activityOf(admin, p.id)).toBe(at + SECOND);
    await roomClock(p.id, null);
  });
});

describe("a project of the build before", { timeout: 120_000 }, () => {
  // Its tables, as that build wrote them, not imported: a change of one of them fails this test.
  const OLD = [
    "CREATE TABLE project ( id INTEGER PRIMARY KEY CHECK (id = 1), project_id TEXT NOT NULL, filled_at INTEGER NOT NULL )",
    "CREATE TABLE scopes ( id TEXT PRIMARY KEY, name TEXT NOT NULL, state TEXT NOT NULL, started_by TEXT NOT NULL, started_by_name TEXT NOT NULL, started_at INTEGER NOT NULL )",
    "CREATE TABLE buildings ( id TEXT PRIMARY KEY, version INTEGER NOT NULL, position INTEGER NOT NULL, name TEXT NOT NULL, name_source TEXT NOT NULL, name_ref TEXT NOT NULL )",
    "CREATE TABLE floors ( id TEXT PRIMARY KEY, building_id TEXT NOT NULL REFERENCES buildings (id), version INTEGER NOT NULL, position INTEGER NOT NULL, name TEXT NOT NULL, name_source TEXT NOT NULL, name_ref TEXT NOT NULL )",
    "CREATE TABLE change_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, operation_id TEXT NOT NULL, at INTEGER NOT NULL, account_id TEXT NOT NULL, account_name TEXT NOT NULL, session_ref TEXT, via TEXT, changes TEXT NOT NULL, CHECK ((session_ref IS NULL) <> (via IS NULL)) )",
    "CREATE TABLE access_token_operations ( caller TEXT NOT NULL, operation_id TEXT NOT NULL, request_hash TEXT NOT NULL, result TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (caller, operation_id) )",
  ].sort();

  it("opens with data format 1 and what it held, takes a wall, and still answers a change that build saved with its result", async () => {
    const { installed, editor, viewer } = world;
    const { id, building, floor } = await opened(world, "Made before");
    const body = bodyOf(id, [addFloor(building.id, "Level 1")], { accountId: editor.accountId });
    const asks = () => post(installed.env, CHANGE.path, body, { cookies: editor.cookies });
    const first = await saved(asks());
    // The store as that build leaves it: without the tables of this one, and with a result that names no other items.
    await runIn(id, "DROP TABLE items");
    await runIn(id, "DROP TABLE deleted_items");
    await runIn(id, "UPDATE access_token_operations SET result = json_remove(result, '$.items', '$.deleted')");
    const tables = async () =>
      (await runIn(id, "SELECT sql FROM sqlite_master WHERE type = 'table'"))
        .map(({ sql }) => String(sql).replace(/\s+/g, " "))
        .filter((sql) => !/TABLE "?(?:_|sqlite_|items |deleted_items )/.test(sql))
        .sort();
    const format = () => runIn(id, "SELECT format_version FROM _meta");
    expect([await tables(), await format()]).toEqual([OLD, [{ format_version: 1 }]]);
    await evictDurableObject(roomOf(id));

    expect(await read(world.admin, id)).toMatchObject({ buildings: [building], floors: [floor, ...first.floors], items: [] });
    expect(await saved(asks())).toEqual(first);
    const wall = await wallOn(id, floor.id);
    expect(await itemsOf(world.admin, id)).toEqual([wall]);
    expect([await tables(), await format()]).toEqual([OLD, [{ format_version: 1 }]]);
  });
});
