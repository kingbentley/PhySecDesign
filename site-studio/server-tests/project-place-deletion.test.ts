import { beforeAll, describe, expect, it } from "vitest";
import { projectNewsReply, type ProjectNewsReply } from "../shared/projectItems";
import { REFUSALS, type Standing } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { SAVED_KINDS, savedKind, type SavedItem, type SavedKindName } from "../shared/savedItems";
import {
  addBuilding,
  addFloor,
  addWall,
  agentChange,
  bodyOf,
  change,
  changeItem,
  deleteItem,
  logOf,
  opened,
  read,
  readFloor,
  refusal,
  rename,
  saved,
  SQUARE,
  store,
  uuid,
  worldOf,
  type World,
} from "./project-change-helpers";
import { gateAccountOn, get, insertMembership, post, type GateBrowser } from "./signin-helpers";
import { bearer, send, tokenOf } from "./token-helpers";

// Deleting a building or a floor (version 6 story 2.6, part 3; E06-REQ-31 to 41): the project's store judges it by what
// the whole operation leaves. Every request goes through the router and the access gate.

let world: World;
beforeAll(async () => {
  world = await worldOf("deletion");
}, 120_000);

const AT = { lat: 41.8898, lng: -87.6366 };
const remove = (item: "building" | "floor", { id, version }: { id: string; version: number }) => ({ action: "delete", item, id, version }) as const;
const camera = (floorId: string, name = "Dome", id = uuid()) =>
  ({ action: "add", item: "device", id, floorId, values: { type: "camera", name, ...AT, bearing: 180, height: 3, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 6.4, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 15, bitrateMbps: 4, recordingPercent: 100 } }) as const;
const analysis = (floorId: string) => ({ action: "add", item: "analysis", id: floorId, floorId, values: { area: null, targetHeight: 1.5 } }) as const;
const placement = (floorId: string) =>
  ({ action: "add", item: "placement", id: floorId, floorId, values: { ...AT, width: 140, height: 105, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Plan", filename: "Plan.png", sourcePdf: null } }) as const;

/**
 * What puts an item of each kind that stands in the way on a floor, the last change being that item's. Checked against
 * the list of kinds, so that a new kind is tested by itself or this file fails.
 */
const BLOCKING: Record<string, (floorId: string) => { item: string; id: string }[]> = {
  device: (floorId) => [camera(floorId)],
  obstruction: (floorId) => [addWall(floorId)],
  route: (floorId) => {
    const [one, two] = [camera(floorId), camera(floorId)];
    return [one, two, { action: "add", item: "route", id: uuid(), floorId, values: { name: "Run", fromDeviceId: one.id, toDeviceId: two.id, via: [], cableType: "cat6", slackPercent: 10 } } as never];
  },
  zone: (floorId) => [{ action: "add", item: "zone", id: uuid(), floorId, values: { name: "Dock", type: "restricted", targetLevel: null, targetPercent: 90, points: SQUARE } } as never],
  note: (floorId) => [{ action: "add", item: "note", id: uuid(), floorId, values: { title: "Visit", notes: "", measurements: [], anchor: { kind: "point", ...AT } } } as never],
};

/** A project with a second floor to delete, the first staying. */
async function withFloor(name: string) {
  const p = await opened(world, name);
  const spare = addFloor(p.building.id, "Spare");
  const made = await saved(change(world.editor, p.id, [spare]));
  return { ...p, spare: made.floors[0]! };
}

type Refused = { code: string; message: string; field?: string; standing?: Standing; current?: unknown };
const refusedAs = async (reply: Response | Promise<Response>) => (await refusal(reply)) as Refused;
/** The refusal, and that nothing of the store changed with it (E06-REQ-37). */
async function unchanged(projectId: string, reply: () => Promise<Response>): Promise<Refused> {
  const before = await store(projectId);
  const refused = await refusedAs(reply());
  expect(await store(projectId), "a refused operation leaves every record").toBe(before);
  return refused;
}

describe("an empty floor or building (E06-REQ-31, 34, 36)", { timeout: 120_000 }, () => {
  it("goes with one entry of the log that holds it as it was, under the next number", async () => {
    const { editor, viewer } = world;
    const p = await withFloor("Empty floor");
    const sequence = (await read(editor, p.id)).sequence;
    expect(await saved(change(editor, p.id, [remove("floor", p.spare)]))).toEqual({ buildings: [], floors: [], items: [], deleted: [{ item: "floor", id: p.spare.id }] });
    expect((await read(viewer, p.id)).floors.map(({ id }) => id)).toEqual([p.floor.id]);
    expect((await read(editor, p.id)).sequence).toBe(sequence + 1);
    expect((await logOf(p.id)).at(-1)!.changes).toEqual([{ item: "floor", before: p.spare, after: null }]);
    expect((await readFloor(editor, p.id, p.spare.id)).floor).toBeNull();
  });

  it("takes the place of its drawing and its analysis settings with it, each held in the entry as it was", async () => {
    const { editor } = world;
    const p = await withFloor("Floor with settings");
    const made = await saved(change(editor, p.id, [placement(p.spare.id), analysis(p.spare.id)]));
    const reply = await saved(change(editor, p.id, [remove("floor", p.spare)]));
    expect(reply.deleted).toEqual([
      { item: "analysis", id: p.spare.id },
      { item: "placement", id: p.spare.id },
      { item: "floor", id: p.spare.id },
    ]);
    const entry = (await logOf(p.id)).at(-1)!.changes;
    expect(entry.map(({ item, after }) => [item, after])).toEqual([["analysis", null], ["placement", null], ["floor", null]]);
    for (const each of made.items) expect(entry.find(({ item }) => item === each.item)!.before).toEqual(each);
  });

  it("goes with its building, or with its last wall, in one operation; settings changed in it are answered as deleted alone", async () => {
    const { editor } = world;
    const p = await opened(world, "Together");
    const annexe = addBuilding("Annexe");
    const made = await saved(change(editor, p.id, [annexe]));
    await saved(change(editor, p.id, [remove("floor", made.floors[0]!), remove("building", made.buildings[0]!)]));
    expect((await read(editor, p.id)).buildings.map(({ id }) => id)).toEqual([p.building.id]);

    const q = await withFloor("Last wall");
    const wall = (await saved(change(editor, q.id, [addWall(q.spare.id)]))).items[0]!;
    await saved(change(editor, q.id, [remove("floor", q.spare), deleteItem(wall)]));
    expect((await read(editor, q.id)).floors).toHaveLength(1);

    const r = await withFloor("Changed and deleted");
    const held = (await saved(change(editor, r.id, [analysis(r.spare.id)]))).items[0]!;
    const reply = await saved(change(editor, r.id, [changeItem(held, { targetHeight: 2 }), remove("floor", r.spare)]));
    expect(reply.items).toEqual([]);
    expect(reply.deleted.map(({ item }) => item)).toEqual(["analysis", "floor"]);
  });

  it("the building that stays empty is deleted by itself", async () => {
    const { editor } = world;
    const p = await opened(world, "Empty building");
    const annexe = addBuilding("Annexe");
    const made = await saved(change(editor, p.id, [annexe]));
    await saved(change(editor, p.id, [remove("floor", made.floors[0]!)]));
    expect((await read(editor, p.id)).buildings).toHaveLength(2);
    await saved(change(editor, p.id, [remove("building", made.buildings[0]!)]));
    expect((await logOf(p.id)).at(-1)!.changes).toEqual([{ item: "building", before: made.buildings[0], after: null }]);
    expect((await read(editor, p.id)).buildings).toHaveLength(1);
  });

  it("is deleted by an agent with a token that may change the project", async () => {
    const { editor, installed } = world;
    const p = await withFloor("By an agent");
    await saved(agentChange(installed, await tokenOf(editor), p.id, [remove("floor", p.spare)]));
    expect((await read(editor, p.id)).floors).toHaveLength(1);
  });
});

describe("a floor or a building that holds something (E06-REQ-32, 33; INV-4)", { timeout: 180_000 }, () => {
  it("every kind of item on a floor stands in the way but those that say they go with it", () => {
    const kinds = (Object.keys(SAVED_KINDS) as SavedKindName[]).filter((kind) => !savedKind(kind).goesWithFloor && !savedKind(kind).namedByProject);
    expect(Object.keys(BLOCKING).sort()).toEqual([...kinds].sort());
  });

  it.each(Object.keys(BLOCKING))("one of %s alone, with the drawing and the settings beside it", async (kind) => {
    const { editor } = world;
    const p = await withFloor(`Holds ${kind}`);
    const added = BLOCKING[kind]!(p.spare.id);
    await saved(change(editor, p.id, [...added, placement(p.spare.id), analysis(p.spare.id)]));
    const items = (await readFloor(editor, p.id, p.spare.id)).floor!.items;
    const refused = await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.spare)]));
    expect(refused).toMatchObject({ code: "item_not_empty", message: REFUSALS.item_not_empty.message, field: "changes.0.id" });
    const { counts, first } = refused.standing!;
    expect(counts.find(({ item }) => item === kind)!.count).toBe(1);
    expect(counts.reduce((all, { count }) => all + count, 0)).toBe(added.length);
    const mine = added.at(-1)!;
    const stored = items.find(({ id, item }) => id === mine.id && item === kind)! as SavedItem & { values: Record<string, unknown> };
    expect(first.find(({ id }) => id === mine.id)).toMatchObject({ item: kind, name: stored.values[savedKind(kind as SavedKindName).texts[0]!] });
  });

  it("names the first 20 of 25 devices and 3 walls and counts them all, a wall added since the caller read among them", async () => {
    const { editor } = world;
    const p = await withFloor("Many");
    await saved(change(editor, p.id, [addWall(p.spare.id, { name: "One" })]));
    // What the caller saw: one wall. Two walls, a solid obstruction and 25 devices come after.
    const added = [addWall(p.spare.id, { name: "Two" }), addWall(p.spare.id, { name: "Three" }), addWall(p.spare.id, { type: "obstacle", name: "Lift", points: SQUARE }), ...Array.from({ length: 25 }, (_, n) => camera(p.spare.id, `Camera ${n + 1}`))];
    await saved(change(editor, p.id, added));
    const { standing } = await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.spare)]));
    expect(standing!.counts).toEqual([{ item: "device", count: 25 }, { item: "obstruction", type: "obstacle", count: 1 }, { item: "obstruction", type: "wall", count: 3 }]);
    expect(standing!.first).toHaveLength(20);
    expect(standing!.first.map(({ name }) => name.value)).toEqual(Array.from({ length: 20 }, (_, n) => `Camera ${n + 1}`));
    expect(standing!.first[0]!.label).toBe("C-01");
    const q = await withFloor("A wall since");
    await saved(change(editor, q.id, [addWall(q.spare.id, { name: "New" })]));
    const since = await unchanged(q.id, () => change(editor, q.id, [remove("floor", q.spare)]));
    expect(since.standing!.first.map(({ item, type, name }) => [item, type, name.value])).toEqual([["obstruction", "wall", "New"]]);
  });

  it("a building with floors, empty or not", async () => {
    const { editor } = world;
    const p = await opened(world, "Building with floors");
    const annexe = addBuilding("Annexe", "Level 1");
    const made = await saved(change(editor, p.id, [annexe]));
    const one = await unchanged(p.id, () => change(editor, p.id, [remove("building", made.buildings[0]!)]));
    expect(one).toMatchObject({ code: "item_not_empty", standing: { counts: [{ item: "floor", count: 1 }], first: [{ item: "floor", id: made.floors[0]!.id, name: { value: "Level 1" } }] } });
    await saved(change(editor, p.id, [addWall(made.floors[0]!.id), ...Array.from({ length: 24 }, (_, n) => addFloor(annexe.id, `Level ${n + 2}`))]));
    const many = await unchanged(p.id, () => change(editor, p.id, [remove("building", made.buildings[0]!)]));
    expect(many.standing!.counts).toEqual([{ item: "floor", count: 25 }]);
    expect(many.standing!.first.map(({ name }) => name.value)).toEqual(Array.from({ length: 20 }, (_, n) => `Level ${n + 1}`));
  });
});

describe("the last one (E06-REQ-35)", { timeout: 120_000 }, () => {
  const last = { code: "item_last", message: REFUSALS.item_last.message };

  it("the last floor, empty or full, the last two at once, and the last building, are refused as the last", async () => {
    const { editor } = world;
    const p = await opened(world, "The last");
    expect(await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.floor)]))).toMatchObject(last);
    await saved(change(editor, p.id, [addWall(p.floor.id)]));
    // Before what it holds: emptying it would not help.
    expect(await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.floor)]))).toMatchObject(last);
    expect(await unchanged(p.id, () => change(editor, p.id, [remove("building", p.building)]))).toMatchObject(last);
    const spare = (await saved(change(editor, p.id, [addFloor(p.building.id, "Spare")]))).floors[0]!;
    expect(await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.floor), remove("floor", spare)]))).toMatchObject(last);
  });

  it("the last floor of one building of two is deleted", async () => {
    const { editor } = world;
    const p = await opened(world, "Last of a building");
    const annexe = addBuilding("Annexe");
    await saved(change(editor, p.id, [annexe]));
    await saved(change(editor, p.id, [remove("floor", p.floor)]));
    expect((await read(editor, p.id)).floors.map(({ buildingId }) => buildingId)).toEqual([annexe.id]);
  });
});

describe("judged by the store, whole or not at all (E06-REQ-36, 37)", { timeout: 120_000 }, () => {
  it("an old version after a rename, a wall added in the same operation, and a wall changed beside a refused deletion", async () => {
    const { editor } = world;
    const p = await withFloor("Judged");
    const renamed = (await saved(change(editor, p.id, [rename("floor", p.spare, "Loft")]))).floors[0]!;
    const old = await unchanged(p.id, () => change(editor, p.id, [remove("floor", p.spare)]));
    expect(old).toMatchObject({ code: "item_changed", field: "changes.0.version", current: [{ item: "floor", id: p.spare.id, version: 2, name: renamed.name }] });
    expect(await unchanged(p.id, () => change(editor, p.id, [remove("floor", renamed), addWall(p.spare.id)]))).toMatchObject({ code: "item_not_empty" });
    const wall = (await saved(change(editor, p.id, [addWall(p.floor.id)]))).items[0]!;
    await saved(change(editor, p.id, [addWall(p.spare.id)]));
    const entries = (await logOf(p.id)).length;
    expect(await unchanged(p.id, () => change(editor, p.id, [changeItem(wall, { height: 5 }), remove("floor", renamed)]))).toMatchObject({ code: "item_not_empty", field: "changes.1.id" });
    expect(await logOf(p.id)).toHaveLength(entries);
  });

  it("a floor renamed to the name of one that the same operation deletes takes it", async () => {
    const { editor } = world;
    const p = await withFloor("Name in one step");
    await saved(change(editor, p.id, [rename("floor", p.floor, "Spare"), remove("floor", p.spare)]));
    expect((await read(editor, p.id)).floors.map(({ name }) => name.value)).toEqual(["Spare"]);
  });
});

describe("never used again, and sent twice (E06-REQ-38, 39)", { timeout: 120_000 }, () => {
  it("no new floor, building, wall, device or drawing takes the identifier of a deleted floor or building", async () => {
    const { editor } = world;
    const p = await opened(world, "Used");
    const annexe = addBuilding("Annexe");
    const made = await saved(change(editor, p.id, [annexe]));
    await saved(change(editor, p.id, [remove("floor", made.floors[0]!), remove("building", made.buildings[0]!)]));
    const gone = annexe.floor.id;
    for (const [what, changes] of [
      ["a floor", [{ ...addFloor(p.building.id, "New"), id: gone }]],
      ["a floor under the building's", [{ ...addFloor(p.building.id, "New"), id: annexe.id }]],
      ["a building", [{ ...addBuilding("New"), id: annexe.id }]],
      ["a first floor", [{ ...addBuilding("New"), floor: { id: gone, name: "One" } }]],
      ["a wall", [{ ...addWall(p.floor.id), id: gone }]],
      ["a device", [camera(p.floor.id, "Dome", gone)]],
    ] as const) {
      expect(await unchanged(p.id, () => change(editor, p.id, changes)), what).toMatchObject({ code: "item_exists" });
    }
    expect(await unchanged(p.id, () => change(editor, p.id, [placement(gone)]))).toMatchObject({ code: "item_not_found", field: "changes.0.floorId" });
    expect(await unchanged(p.id, () => change(editor, p.id, [{ ...placement(gone), floorId: p.floor.id }]))).toMatchObject({ code: "invalid_input" });
  });

  it("the same request answers its first result, also once the name is another's; another request does not find the floor", async () => {
    const { editor } = world;
    const p = await withFloor("Twice");
    const body = bodyOf(p.id, [remove("floor", p.spare)], { accountId: editor.accountId });
    const send = () => post(editor.installed.env, ROUTES.projectChange.path, body, { cookies: editor.cookies });
    const first = await saved(send());
    expect(await saved(send())).toEqual(first);
    await saved(change(editor, p.id, [addFloor(p.building.id, "Spare")]));
    const held = await store(p.id);
    expect(await saved(send())).toEqual(first);
    expect(await store(p.id)).toBe(held);
    expect(await refusedAs(change(editor, p.id, [remove("floor", p.spare)]))).toMatchObject({ code: "item_not_found", field: "changes.0.id" });
  });
});

describe("too late for the floor (E06-REQ-39, 40)", { timeout: 120_000 }, () => {
  it("a wall, a device and settings on a deleted floor, and a floor in a deleted building, are refused, naming it", async () => {
    const { editor } = world;
    const p = await opened(world, "Too late");
    const annexe = addBuilding("Annexe");
    const made = await saved(change(editor, p.id, [annexe]));
    await saved(change(editor, p.id, [remove("floor", made.floors[0]!), remove("building", made.buildings[0]!)]));
    for (const one of [addWall(annexe.floor.id), camera(annexe.floor.id), analysis(annexe.floor.id)]) {
      expect(await unchanged(p.id, () => change(editor, p.id, [one]))).toMatchObject({ code: "item_not_found", field: "changes.0.floorId" });
    }
    expect(await unchanged(p.id, () => change(editor, p.id, [addFloor(annexe.id, "Two")]))).toMatchObject({ code: "item_not_found", field: "changes.0.buildingId" });
  });

  it("an addition sent again after its item and floor were deleted answers the first success and is not made again", async () => {
    const { editor, admin } = world;
    const p = await withFloor("Again");
    const wall = addWall(p.spare.id);
    const body = bodyOf(p.id, [wall], { accountId: editor.accountId });
    const send = () => post(editor.installed.env, ROUTES.projectChange.path, body, { cookies: editor.cookies });
    const first = await saved(send());
    await saved(change(admin, p.id, [deleteItem(first.items[0]!), remove("floor", p.spare)]));
    const held = await store(p.id);
    expect(await saved(send())).toEqual(first);
    expect(await store(p.id), "nothing is added again").toBe(held);
  });
});

describe("who is told (E06-REQ-41; INV-5)", { timeout: 120_000 }, () => {
  const check = async (who: GateBrowser, projectId: string, since: number): Promise<[ProjectNewsReply, string]> => {
    const response = await get(who.installed.env, `${ROUTES.projectNews.path}?id=${projectId}&since=${since}`, { cookies: who.cookies });
    const text = await response.text();
    expect(response.status, text).toBe(200);
    return [projectNewsReply.parse(JSON.parse(text)), text];
  };

  it("an Editor is told who deleted, a person their own also as a Viewer, and no one else; a check has no name of a deleted one", async () => {
    const { installed, editor, viewer } = world;
    const p = await opened(world, "Who");
    const was = await gateAccountOn(installed, { email: "was@acme.test", name: "Wanda Was" });
    await insertMembership(installed, { projectId: p.id, accountId: was.accountId, role: "editor" });
    const secret = addBuilding("Vault annexe", "Vault floor");
    const made = await saved(change(editor, p.id, [secret]));
    const renamed = (await saved(change(editor, p.id, [rename("floor", made.floors[0]!, "Vault level")]))).floors[0]!;
    await saved(change(editor, p.id, [analysis(renamed.id)]));
    await saved(change(was, p.id, [remove("floor", renamed), remove("building", made.buildings[0]!)]));
    await insertMembership(installed, { projectId: p.id, accountId: was.accountId, role: "viewer", version: 2 });

    for (const [who, by] of [
      [editor, { accountId: was.accountId, name: "Wanda Was", tokenName: null }],
      [was, { accountId: was.accountId, name: "Wanda Was", tokenName: null }],
      [viewer, null],
    ] as const) {
      const [news, text] = await check(who, p.id, 0);
      const deletion = news.operations.at(-1)!;
      expect(deletion.by).toEqual(by);
      expect(deletion.deleted.map(({ item, id, version }) => [item, id, version])).toEqual([
        ["analysis", renamed.id, 1],
        ["floor", renamed.id, 2],
        ["building", secret.id, 1],
      ]);
      expect(Object.keys(deletion.deleted[0]!).sort()).toEqual(["id", "item", "version"]);
      for (const name of ["Vault annexe", "Vault floor", "Vault level"]) expect(text.includes(name), name).toBe(false);
    }
    // A token is told who for nobody, its owner's own included.
    const asToken = await send(installed, `${ROUTES.projectNews.path}?id=${p.id}&since=0`, { method: "GET", authorization: bearer(await tokenOf(editor)) });
    const text = await asToken.text();
    expect(asToken.status, text).toBe(200);
    expect(projectNewsReply.parse(JSON.parse(text)).operations.map(({ by }) => by), "of what is left, the deletion alone").toEqual([null]);
    for (const name of ["Vault annexe", "Vault floor", "Vault level", "Wanda Was"]) expect(text.includes(name), name).toBe(false);
  });

  it("the names in a refusal say who entered them to a signed-in Editor alone", async () => {
    const { editor, installed } = world;
    const p = await withFloor("Refusal texts");
    await saved(change(editor, p.id, [addWall(p.spare.id, { name: "North" })]));
    const own = await refusedAs(change(editor, p.id, [remove("floor", p.spare)]));
    expect(own.standing!.first[0]!.name).toEqual({ value: "North", source: "member", ref: editor.accountId });
    const agent = await refusedAs(agentChange(installed, await tokenOf(editor), p.id, [remove("floor", p.spare)]));
    expect(agent.standing!.first[0]!.name).toEqual({ value: "North", source: "member", ref: null });
    const floors = await refusedAs(agentChange(installed, await tokenOf(editor), p.id, [remove("building", p.building)]));
    // One building is the last; a second makes this a refusal with its floors.
    expect(floors.code).toBe("item_last");
    await saved(change(editor, p.id, [addBuilding("Other")]));
    const listed = await refusedAs(agentChange(installed, await tokenOf(editor), p.id, [remove("building", p.building)]));
    expect(listed.standing!.first.map(({ name }) => name.ref)).toEqual([null, null]);
  });
});
