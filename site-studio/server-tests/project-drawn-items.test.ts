import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CABLE_TYPE_KEYS,
  MEASUREMENT_UNIT_KEYS,
  MEASUREMENTS_MAX,
  NOTE_TEXT_MAX,
  NOTE_TITLE_MAX,
  NOTES_PER_FLOOR,
  ROUTE_NAME_MAX,
  ROUTE_WAYPOINTS_MAX,
  ROUTES_PER_FLOOR,
  ZONE_LEVEL_KEYS,
  ZONE_NAME_MAX,
  ZONE_TYPE_KEYS,
  ZONES_PER_FLOOR,
} from "../shared/itemLimits";
import type { ItemChange } from "../shared/projectItems";
import type { SavedItem, SavedKindName } from "../shared/savedItems";
import { ITEMS_TABLE } from "../server/project-room/savedItems";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { CABLE_TYPES } from "../src/cables.js";
import { MEASUREMENT_UNITS, SURVEY_LIMITS } from "../src/survey.js";
import { ZONE_DORI_LEVELS, ZONE_TYPES } from "../src/securityZones.js";
import { MAX_FLOOR_ZONES } from "../src/projectModel.js";
import {
  activityOf,
  addFloor,
  agentChange,
  callersOf,
  change,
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
import type { GateBrowser } from "./signin-helpers";
import { tokenOf } from "./token-helpers";

// Cable routes, security zones, survey notes and a floor's analysis settings in a project's own store (story 2.2;
// E01-REQ-04, 09, 11 to 18 for these kinds): the table and the change route of walls and devices
// (project-obstructions.test.ts, project-devices.test.ts).

let world: World;
beforeAll(async () => {
  world = await worldOf("drawn-items");
}, 120_000);

type Of<Kind extends SavedKindName> = Extract<SavedItem, { item: Kind }>;
type Add<Kind extends SavedKindName> = Extract<ItemChange, { action: "add"; item: Kind }>;
const AT = { lat: 41.8898, lng: -87.6366 };
/** A square whose edges cross. */
const BOWTIE = [SQUARE[0]!, SQUARE[2]!, SQUARE[1]!, SQUARE[3]!];

const addReader = (floorId: string) =>
  ({
    action: "add",
    item: "device",
    id: uuid(),
    floorId,
    values: { type: "reader", name: "Credential reader", ...AT, bearing: 180, height: 3.2, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", networked: false, poeWatts: 0 },
  }) as const;
const addRoute = (floorId: string, from: string, to: string, values: Record<string, unknown> = {}) =>
  ({ action: "add", item: "route", id: uuid(), floorId, values: { name: "Route 1", fromDeviceId: from, toDeviceId: to, via: [], cableType: "cat6", slackPercent: 10, ...values } }) as Add<"route">;
const addZone = (floorId: string, values: Record<string, unknown> = {}) =>
  ({ action: "add", item: "zone", id: uuid(), floorId, values: { name: "Dock", type: "restricted", targetLevel: null, targetPercent: 90, points: SQUARE, ...values } }) as Add<"zone">;
const addNote = (floorId: string, values: Record<string, unknown> = {}) =>
  ({ action: "add", item: "note", id: uuid(), floorId, values: { title: "Site visit", notes: "", measurements: [], anchor: { kind: "point", ...AT }, ...values } }) as Add<"note">;
const addSettings = (floorId: string, values: Record<string, unknown> = {}) =>
  ({ action: "add", item: "analysis", id: floorId, floorId, values: { area: null, targetHeight: 1.5, ...values } }) as Add<"analysis">;
const onDevice = (deviceId: string) => ({ kind: "device", deviceId });

const itemsOf = async (who: GateBrowser, projectId: string) => (await read(who, projectId)).items;
const drawnOf = async <Kind extends SavedKindName>(who: GateBrowser, projectId: string, kind: Kind) =>
  (await itemsOf(who, projectId)).filter((item) => item.item === kind) as Of<Kind>[];
const byMember = ({ accountId }: GateBrowser) => ({ source: "member" as const, ref: accountId });
const add = async <Kind extends SavedKindName>(projectId: string, made: { item: Kind }) => (await saved(change(world.editor, projectId, [made]))).items[0] as Of<Kind>;
/** A project with two readers on its ground floor. */
async function withReaders(name: string) {
  const p = await opened(world, name);
  const [one, two] = [addReader(p.floor.id), addReader(p.floor.id)];
  await saved(change(world.editor, p.id, [one, two]));
  return { ...p, one: one.id, two: two.id };
}

describe("one of each (E01-REQ-04 to 07, 09)", { timeout: 120_000 }, () => {
  it("is added, changed and read by a second member with its last values, also after a restart; a route and a zone are deleted by one operation each", async () => {
    const { editor, viewer } = world;
    const p = await withReaders("One of each");
    const route = await add(p.id, addRoute(p.floor.id, p.one, p.two, { via: line(3) }));
    const zone = await add(p.id, addZone(p.floor.id, { targetLevel: "identify" }));
    const note = await add(p.id, addNote(p.floor.id, { notes: "First\nSecond\tline", measurements: [{ label: "Ceiling", value: 3.4, unit: "m" }], anchor: onDevice(p.one) }));
    const settings = await add(p.id, addSettings(p.floor.id, { area: { points: SQUARE } }));
    expect([route.version, zone.version, note.version, settings.version, settings.id]).toEqual([1, 1, 1, 1, p.floor.id]);
    expect([route.values.name, zone.values.name, note.values.title, note.values.measurements[0]!.label]).toEqual(["Route 1", "Dock", "Site visit", "Ceiling"].map((value) => ({ value, ...byMember(editor) })));
    const changed = (await saved(
      change(editor, p.id, [
        changeItem(route, { slackPercent: 25, fromDeviceId: p.two, toDeviceId: p.one }),
        changeItem(zone, { targetPercent: 55 }),
        changeItem(note, { anchor: { kind: "point", ...AT } }),
        changeItem(settings, { targetHeight: 0 }),
      ]),
    )).items;
    expect(changed.map(({ version }) => version)).toEqual([2, 2, 2, 2]);
    await evictDurableObject(roomOf(p.id));
    const held = (await itemsOf(world.admin, p.id)).filter(({ item }) => item !== "device");
    expect(held).toEqual(expect.arrayContaining(changed));
    expect(held).toHaveLength(4);
    expect((await drawnOf(world.admin, p.id, "analysis"))[0]!.values).toEqual({ area: { points: SQUARE }, targetHeight: 0 });

    const before = (await logOf(p.id)).length;
    const [atRoute, atZone] = [changed[0]!, changed[1]!];
    expect((await saved(change(editor, p.id, [deleteItem(atRoute)]))).deleted).toEqual([{ item: "route", id: route.id }]);
    expect((await saved(change(editor, p.id, [deleteItem(atZone)]))).deleted).toEqual([{ item: "zone", id: zone.id }]);
    expect((await logOf(p.id)).slice(before).map(({ changes }) => changes)).toEqual([[{ item: "route", before: atRoute, after: null }], [{ item: "zone", before: atZone, after: null }]]);
    // Its identifier is not used again (E01-REQ-10).
    for (const made of [{ ...addRoute(p.floor.id, p.one, p.two), id: route.id }, { ...addZone(p.floor.id), id: zone.id }]) {
      expect(await refusal(change(editor, p.id, [made]))).toMatchObject({ code: "item_exists", field: "changes.0.id" });
    }
    // Neither a note nor analysis settings are deleted here.
    for (const item of ["note", "analysis"]) {
      expect(await refusal(change(editor, p.id, [{ action: "delete", item, id: item === "note" ? note.id : p.floor.id, version: 2 }]))).toMatchObject({ code: "invalid_input", field: "changes.0.item" });
    }
  });

  it("a token's texts are the agent's, a measurement's label too; a member's change of one row leaves the other labels the agent's (E01-REQ-14, 16)", async () => {
    const { installed, editor, viewer } = world;
    const p = await opened(world, "Rows");
    const token = await tokenOf(editor, { name: "Survey agent" });
    const agent = { source: "agent" as const, ref: token.id };
    const rows = [{ label: "Width", value: 2, unit: "m" }, { label: "Width", value: 3, unit: "m" }, { label: "Height", value: 4, unit: "m" }];
    const [note] = (await saved(agentChange(installed, token, p.id, [addNote(p.floor.id, { measurements: rows })]))).items as Of<"note">[];
    expect([note!.values.title, note!.values.notes, ...note!.values.measurements.map(({ label }) => label)]).toEqual(
      ["Site visit", "", "Width", "Width", "Height"].map((value) => withheld({ value, ...agent })),
    );
    const next = [rows[0]!, { label: "Width", value: 3.5, unit: "m" }, { label: "Depth", value: 4, unit: "m" }, { label: "Width", value: 9, unit: "m" }];
    await saved(change(editor, p.id, [changeItem(note!, { measurements: next })]));
    const [now] = await drawnOf(world.admin, p.id, "note");
    expect(now!.values.measurements.map(({ label, value }) => [label.value, label.source, value])).toEqual([
      ["Width", "agent", 2],
      ["Width", "agent", 3.5],
      ["Depth", "member", 4],
      ["Width", "member", 9],
    ]);
    expect(now!.values.title).toEqual({ value: "Site visit", ...agent });
  });
});

describe("a floor's analysis settings (E01-REQ-04)", { timeout: 120_000 }, () => {
  it("a height, an area and the default area again are one item at versions 1, 2 and 3, and the height stays", async () => {
    const { viewer } = world;
    const p = await opened(world, "Settings");
    const first = await add(p.id, addSettings(p.floor.id));
    const drawn = (await saved(change(world.editor, p.id, [changeItem(first, { area: { points: SQUARE } })]))).items[0]!;
    const back = (await saved(change(world.editor, p.id, [changeItem(drawn, { area: null })]))).items[0]!;
    expect([first.version, drawn.version, back.version]).toEqual([1, 2, 3]);
    expect(await drawnOf(world.admin, p.id, "analysis")).toEqual([back]);
    expect(back.values).toEqual({ area: null, targetHeight: 1.5 });
  });

  it("of two pages that make a floor's first settings at once, the second is refused as changed and the first stays; each floor has its own", async () => {
    const { admin, editor, viewer } = world;
    const p = await opened(world, "First settings");
    const level = addFloor(p.building.id, "Level 1");
    const first = await add(p.id, addSettings(p.floor.id));
    const before = await store(p.id);
    expect(await refusal(change(admin, p.id, [addSettings(p.floor.id, { targetHeight: 4 })]))).toEqual(expect.objectContaining({ code: "item_changed", field: "changes.0.id", current: [first] }));
    expect(await store(p.id)).toBe(before);
    await saved(change(editor, p.id, [level, addSettings(level.id, { targetHeight: 2 })]));
    expect((await drawnOf(world.admin, p.id, "analysis")).map(({ id, values }) => [id, values.targetHeight])).toEqual(expect.arrayContaining([[p.floor.id, 1.5], [level.id, 2]]));
    // Two in one operation, and one under another identifier than its floor's, are no settings.
    const third = addFloor(p.building.id, "Level 2");
    await saved(change(editor, p.id, [third]));
    expect(await refusal(change(editor, p.id, [addSettings(third.id), addSettings(third.id)]))).toMatchObject({ code: "invalid_input", field: "changes.1.id" });
    expect(await refusal(change(editor, p.id, [{ ...addSettings(third.id), id: uuid() }]))).toMatchObject({ code: "invalid_input", field: "changes.0.id" });
    expect(await refusal(change(editor, p.id, [addSettings(uuid())]))).toMatchObject({ code: "item_not_found", field: "changes.0.floorId" });
  });
});

describe("wrong references (E01-REQ-12)", { timeout: 120_000 }, () => {
  it("a route to itself, to a device of another floor or to none, and a note on a device of another floor or on none, are refused naming the value", async () => {
    const { editor } = world;
    const p = await withReaders("References");
    const level = addFloor(p.building.id, "Level 1");
    const above = addReader(level.id);
    await saved(change(editor, p.id, [level, above]));
    const route = await add(p.id, addRoute(p.floor.id, p.one, p.two));
    const note = await add(p.id, addNote(p.floor.id, { anchor: onDevice(p.one) }));
    const zone = await add(p.id, addZone(p.floor.id));
    const before = await store(p.id);
    const cases: [string, unknown, string, string][] = [
      ["a route to itself", addRoute(p.floor.id, p.one, p.one), "invalid_input", "changes.0.values.toDeviceId"],
      ["a route from another floor", addRoute(p.floor.id, above.id, p.two), "invalid_input", "changes.0.values.fromDeviceId"],
      ["a route to another floor", addRoute(p.floor.id, p.one, above.id), "invalid_input", "changes.0.values.toDeviceId"],
      ["a route to no device", addRoute(p.floor.id, p.one, uuid()), "invalid_input", "changes.0.values.toDeviceId"],
      ["a route to a zone", addRoute(p.floor.id, p.one, zone.id), "invalid_input", "changes.0.values.toDeviceId"],
      ["a route changed to itself", changeItem(route, { toDeviceId: p.one }), "invalid_input", "changes.0.values.toDeviceId"],
      ["a route changed to another floor", changeItem(route, { fromDeviceId: above.id }), "invalid_input", "changes.0.values.fromDeviceId"],
      ["a note on another floor's device", addNote(p.floor.id, { anchor: onDevice(above.id) }), "invalid_input", "changes.0.values.anchor"],
      ["a note on no device", addNote(p.floor.id, { anchor: onDevice(uuid()) }), "invalid_input", "changes.0.values.anchor"],
      ["a note moved to another floor's device", changeItem(note, { anchor: onDevice(above.id) }), "invalid_input", "changes.0.values.anchor"],
      ["an unknown floor, of a route", addRoute(uuid(), p.one, p.two), "item_not_found", "changes.0.floorId"],
      ["an unknown floor, of a zone", addZone(uuid()), "item_not_found", "changes.0.floorId"],
      ["an unknown floor, of a note", addNote(uuid()), "item_not_found", "changes.0.floorId"],
    ];
    for (const [what, made, code, field] of cases) {
      expect(await refusal(change(editor, p.id, [made])), what).toMatchObject({ code, field });
    }
    // The field counts the changes as the request does, a building's or a floor's among them.
    const afterRename = change(editor, p.id, [rename("building", p.building, "Plant"), addRoute(p.floor.id, p.one, uuid())]);
    expect(await refusal(afterRename)).toMatchObject({ code: "invalid_input", field: "changes.1.values.toDeviceId" });
    expect(await store(p.id)).toBe(before);
    // Devices that come in the same operation as what names them are there.
    const [here, there] = [addReader(p.floor.id), addReader(p.floor.id)];
    await saved(change(editor, p.id, [addRoute(p.floor.id, here.id, there.id), here, there]));
  });
});

describe("wrong values (E01-REQ-11, 35)", { timeout: 120_000 }, () => {
  it("each is refused naming the field, and each text and list at its limit is kept whole", async () => {
    const { editor, viewer } = world;
    const p = await withReaders("Wrong drawn");
    const route = (values: Record<string, unknown>) => addRoute(p.floor.id, p.one, p.two, values);
    const zone = (values: Record<string, unknown>) => addZone(p.floor.id, values);
    const note = (values: Record<string, unknown>) => addNote(p.floor.id, values);
    const settings = (values: Record<string, unknown>) => addSettings(p.floor.id, values);
    const rows = (count: number, row: Record<string, unknown> = {}) => Array.from({ length: count }, () => ({ label: "Width", value: 1, unit: "m", ...row }));
    const wrong: [unknown, string][] = [
      [route({ name: "a".repeat(ROUTE_NAME_MAX + 1) }), "name"],
      [route({ name: "Two\nlines" }), "name"],
      [route({ via: line(ROUTE_WAYPOINTS_MAX + 1) }), "via"],
      [route({ via: [{ lat: 86, lng: 0 }] }), "via.0.lat"],
      [route({ cableType: "coax" }), "cableType"],
      [route({ slackPercent: 101 }), "slackPercent"],
      [route({ slackPercent: -1 }), "slackPercent"],
      [route({ length: 4 }), ""],
      [zone({ name: "" }), "name"],
      [zone({ name: "   " }), "name"],
      [zone({ name: "a".repeat(ZONE_NAME_MAX + 1) }), "name"],
      [zone({ type: "garden" }), "type"],
      [zone({ targetLevel: "monitor" }), "targetLevel"],
      [zone({ targetPercent: 0 }), "targetPercent"],
      [zone({ targetPercent: 100.5 }), "targetPercent"],
      [zone({ points: line(2) }), "points"],
      [zone({ points: BOWTIE }), "points"],
      [note({ title: "" }), "title"],
      [note({ title: "a".repeat(NOTE_TITLE_MAX + 1) }), "title"],
      [note({ notes: "a".repeat(NOTE_TEXT_MAX + 1) }), "notes"],
      [note({ notes: "Null\u0000byte" }), "notes"],
      [note({ measurements: rows(MEASUREMENTS_MAX + 1) }), "measurements"],
      [note({ measurements: rows(1, { label: "" }) }), "measurements.0.label"],
      [note({ measurements: rows(1, { value: -1 }) }), "measurements.0.value"],
      [note({ measurements: rows(1, { unit: "km" }) }), "measurements.0.unit"],
      [note({ photos: [] }), ""],
      [note({ anchor: { kind: "point", lat: 0, lng: 181 } }), "anchor.lng"],
      [settings({ targetHeight: 10.5 }), "targetHeight"],
      [settings({ targetHeight: -1 }), "targetHeight"],
      [settings({ area: { points: BOWTIE } }), "area"],
      [settings({ area: { points: line(2) } }), "area.points"],
    ];
    const before = await store(p.id);
    for (const [made, field] of wrong) {
      expect(await refusal(change(editor, p.id, [made])), `${JSON.stringify(made).slice(0, 80)} ${field}`).toMatchObject({ code: "invalid_input", field: `changes.0.values${field ? `.${field}` : ""}` });
    }
    expect(await store(p.id)).toBe(before);
    const longest = await add(p.id, note({ title: "é".repeat(NOTE_TITLE_MAX), notes: "é".repeat(NOTE_TEXT_MAX), measurements: rows(MEASUREMENTS_MAX, { value: 1_000_000 }) }));
    await add(p.id, route({ name: "", via: line(ROUTE_WAYPOINTS_MAX), slackPercent: 100 }));
    expect((await drawnOf(world.admin, p.id, "note"))[0]).toEqual(longest);
    // A change that breaks a rule with what the item keeps.
    const square = await add(p.id, zone({}));
    const settled = await add(p.id, settings({}));
    for (const [item, values, field] of [[square, { points: BOWTIE }, "points"], [settled, { area: { points: BOWTIE } }, "area"]] as const) {
      expect(await refusal(change(editor, p.id, [changeItem(item, values)]))).toMatchObject({ code: "invalid_input", field: `changes.0.values.${field}` });
    }
  });

  it("the lists and the limits are the page's own", () => {
    expect([...CABLE_TYPE_KEYS]).toEqual(Object.keys(CABLE_TYPES));
    expect([...ZONE_TYPE_KEYS]).toEqual(Object.keys(ZONE_TYPES));
    expect([...ZONE_LEVEL_KEYS]).toEqual(ZONE_DORI_LEVELS.map(({ id }: { id: string }) => id));
    expect([...MEASUREMENT_UNIT_KEYS]).toEqual(MEASUREMENT_UNITS);
    expect([MEASUREMENTS_MAX, NOTES_PER_FLOOR, ZONES_PER_FLOOR]).toEqual([SURVEY_LIMITS.measurementsPerNote, SURVEY_LIMITS.notesPerFloor, MAX_FLOOR_ZONES]);
  });
});

describe("how many (E01-REQ-13)", { timeout: 120_000 }, () => {
  it.each([
    ["route", ROUTES_PER_FLOOR, "cable routes"],
    ["zone", ZONES_PER_FLOOR, "security zones"],
    ["note", NOTES_PER_FLOOR, "survey notes"],
  ] as const)("one more %s than a floor holds is refused with the limit named", async (kind, most, called) => {
    const { editor } = world;
    const p = await withReaders(`Full of ${kind}s`);
    const made = () => (kind === "route" ? addRoute(p.floor.id, p.one, p.two) : kind === "zone" ? addZone(p.floor.id) : addNote(p.floor.id));
    await add(p.id, made());
    // Written straight into the store: thousands of requests would take too long.
    await runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) => {
      const [row] = state.storage.sql.exec<{ content: string }>(`SELECT content FROM ${ITEMS_TABLE} WHERE kind = ?`, kind).toArray();
      for (let n = 3; n <= most; n += 1) {
        state.storage.sql.exec(`INSERT INTO ${ITEMS_TABLE} (id, kind, floor_id, version, position, content) VALUES (?, ?, ?, 1, ?, ?)`, uuid(), kind, p.floor.id, n, row!.content);
      }
    });
    await add(p.id, made());
    const before = await store(p.id);
    expect(await refusal(change(editor, p.id, [made()]))).toEqual({ code: "item_limit", message: `A floor holds at most ${most} ${called}. Nothing was changed.` });
    expect(await store(p.id)).toBe(before);
  });
});

describe("who, and the log (E01-REQ-15 to 18; INV-1, INV-3)", { timeout: 120_000 }, () => {
  it("an addition and a change of each kind by every kind of caller: who may not is refused with the store unchanged; who may is saved", async () => {
    const { viewer } = world;
    const p = await withReaders("Callers of drawn");
    const { refused, admitted } = await callersOf(world, p.id);
    const route = await add(p.id, addRoute(p.floor.id, p.one, p.two));
    const actions = () => [
      addRoute(p.floor.id, p.one, p.two),
      addZone(p.floor.id),
      addNote(p.floor.id),
      addSettings(p.floor.id),
      changeItem(route, { slackPercent: 30 }),
      deleteItem(route),
    ];
    const before = await store(p.id);
    for (const [who, asks, code] of refused) {
      for (const made of actions()) {
        expect((await refusal(asks([made]))).code, `${who}: ${made.action} ${made.item}`).toBe(code);
        expect((await store(p.id)) === before, `${who}: ${made.action} ${made.item}: the store is unchanged`).toBe(true);
      }
    }
    for (const [who, asks] of admitted) {
      const added = (await saved(asks([addZone(p.floor.id, { name: who.slice(0, ZONE_NAME_MAX) })]))).items[0]!;
      expect((await itemsOf(world.admin, p.id)).map(({ id }) => id), who).toContain(added.id);
    }
    expect((await logOf(p.id)).length).toBe(2 + admitted.length);
  });

  it("a change from an old version is refused with the item as it is now, and the first value stays; a save is the project's last activity", async () => {
    const { admin, editor, viewer } = world;
    const p = await withReaders("Two pages of zones");
    const at = Date.now() + 40 * SECOND;
    await roomClock(p.id, at);
    const zone = await add(p.id, addZone(p.floor.id));
    expect(await activityOf(admin, p.id)).toBe(at);
    await roomClock(p.id, at + SECOND);
    const [now] = (await saved(change(admin, p.id, [changeItem(zone, { name: "Theirs" })]))).items;
    expect(await activityOf(admin, p.id)).toBe(at + SECOND);
    await roomClock(p.id, null);
    const before = await store(p.id);
    for (const made of [changeItem(zone, { name: "Mine" }), deleteItem(zone)]) {
      expect(await refusal(change(editor, p.id, [made]))).toEqual(expect.objectContaining({ code: "item_changed", current: [now] }));
    }
    expect(await store(p.id)).toBe(before);
    expect((await drawnOf(world.admin, p.id, "zone"))[0]!.values.name.value).toBe("Theirs");
  });
});
