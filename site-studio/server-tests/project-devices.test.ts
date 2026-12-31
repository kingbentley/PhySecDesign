import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { DEVICE_TEXT_MAX, DEVICES_PER_FLOOR } from "../shared/deviceRules";
import type { ItemChange } from "../shared/projectItems";
import type { SavedItem } from "../shared/savedItems";
import { ITEMS_TABLE } from "../server/project-room/savedItems";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import {
  activityOf,
  addFloor,
  addWall,
  agentChange,
  bodyOf,
  callersOf,
  change,
  CHANGE,
  changeItem,
  deleteItem,
  logOf,
  opened,
  read,
  refusal,
  roomClock,
  roomOf,
  saved,
  SECOND,
  store,
  uuid,
  worldOf,
  type World,
  withheld,
} from "./project-change-helpers";
import { post, type GateBrowser } from "./signin-helpers";
import { tokenOf } from "./token-helpers";

// Devices in a project's own store (story 2.2; E01-REQ-32, 33, 35, and 11 and 13 to 18 for devices): the second kind of
// item in the table of walls, through the same route, gate, log and operation identifiers (project-obstructions.test.ts),
// with a label that the store alone gives.

let world: World;
beforeAll(async () => {
  world = await worldOf("devices");
}, 120_000);

type Add = Extract<ItemChange, { action: "add"; item: "device" }>;
type Values = Add["values"];
type Device = Extract<SavedItem, { item: "device" }>;
const AT = { lat: 41.8898, lng: -87.6366 };
const BASE = { ...AT, bearing: 180, height: 3.2, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "Wall", requirement: "", notes: "", status: "proposed" as const };
const lensAngle = (sensorWidth: number, lens: number) => (2 * Math.atan(sensorWidth / (2 * lens)) * 180) / Math.PI;
const OPTICS = { sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 2688, lens: 4, fov: lensAngle(6.4, 4) };
/** Each type's values as the page places it. */
const OF: Record<"camera" | "reader" | "switch", Values> = {
  camera: { type: "camera", name: "Dome", ...BASE, ...OPTICS, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 },
  reader: { type: "reader", name: "Credential reader", ...BASE, networked: false, poeWatts: 0 },
  switch: { type: "switch", name: "Switch", ...BASE, copperPorts: 8, poePorts: 8, poeBudgetWatts: 60, poePerPortWatts: 30 },
};
const addDevice = (floorId: string, type: keyof typeof OF = "camera", values: Record<string, unknown> = {}): Add => ({ action: "add", item: "device", id: uuid(), floorId, values: { ...OF[type], ...values } });
const devicesOf = async (who: GateBrowser, projectId: string) => (await read(who, projectId)).items.filter((item): item is Device => item.item === "device");
const labelsOf = async (who: GateBrowser, projectId: string) => (await devicesOf(who, projectId)).map(({ values }) => values.label);
const byMember = ({ accountId }: GateBrowser) => ({ source: "member" as const, ref: accountId });
const deviceOn = async (projectId: string, floorId: string, type: keyof typeof OF = "camera", values: Record<string, unknown> = {}) =>
  (await saved(change(world.editor, projectId, [addDevice(floorId, type, values)]))).items[0] as Device;

describe("identity and label (E01-REQ-32, 33)", { timeout: 120_000 }, () => {
  it("two pages that add a camera at once get C-01 and C-02, then a reader R-01 and a token's camera C-03: four identifiers, and the same after a restart", async () => {
    const { installed, editor, admin, viewer } = world;
    const p = await opened(world, "At once");
    const [one, two] = [addDevice(p.floor.id), addDevice(p.floor.id)];
    const replies = await Promise.all([saved(change(editor, p.id, [one])), saved(change(admin, p.id, [two]))]);
    expect(replies.map((reply) => (reply.items[0] as Device).values.label).sort()).toEqual(["C-01", "C-02"]);
    await saved(change(editor, p.id, [addDevice(p.floor.id, "reader")]));
    await saved(agentChange(installed, await tokenOf(editor), p.id, [addDevice(p.floor.id)]));
    const held = await devicesOf(viewer, p.id);
    expect(held.map(({ values }) => values.label).sort()).toEqual(["C-01", "C-02", "C-03", "R-01"]);
    expect(new Set(held.map(({ id }) => id)).size).toBe(4);
    await evictDurableObject(roomOf(p.id));
    expect(await devicesOf(viewer, p.id)).toEqual(held);
  });

  it("the number is one above the highest of its type on any floor, also for two additions of one operation; each type has its own", async () => {
    const { editor, viewer } = world;
    const p = await opened(world, "Numbers");
    const level = addFloor(p.building.id, "Level 1");
    await saved(change(editor, p.id, [level, addDevice(level.id), addDevice(p.floor.id)]));
    await saved(change(editor, p.id, [addDevice(p.floor.id, "switch"), addDevice(level.id)]));
    expect((await labelsOf(viewer, p.id)).sort()).toEqual(["C-01", "C-02", "C-03", "SW-01"]);
    // A label stays when the device changes.
    const [first] = await devicesOf(viewer, p.id);
    const [changed] = (await saved(change(editor, p.id, [changeItem(first!, { name: "Renamed" })]))).items as Device[];
    expect([changed!.values.label, changed!.version]).toEqual([first!.values.label, 2]);
  });

  it("an operation with many additions reads the project's devices once, and numbers each after the one before", async () => {
    const p = await opened(world, "Many at once");
    await deviceOn(p.id, p.floor.id);
    let readings = 0;
    await runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) => {
      const sql = state.storage.sql;
      const exec = sql.exec.bind(sql);
      sql.exec = ((query: string, ...bound: unknown[]) => {
        if (query.includes("json_extract")) readings += 1;
        return exec(query, ...bound);
      }) as typeof sql.exec;
    });
    await saved(change(world.editor, p.id, Array.from({ length: 20 }, (_, n) => addDevice(p.floor.id, n % 2 ? "reader" : "camera"))));
    expect(readings).toBe(1);
    const labels = await labelsOf(world.editor, p.id);
    expect([labels.length, new Set(labels).size, labels.at(-1)]).toEqual([21, 21, "R-10"]);
    // Nothing is kept after the operation: the next one reads again.
    await deviceOn(p.id, p.floor.id);
    expect(readings).toBe(2);
  });

  it("a request sent again answers the label it got the first time, and adds no second device or number", async () => {
    const { installed, editor, viewer } = world;
    const p = await opened(world, "Sent again");
    const body = bodyOf(p.id, [addDevice(p.floor.id)], { accountId: editor.accountId });
    const asks = async () => (await post(installed.env, CHANGE.path, body, { cookies: editor.cookies })).text();
    const first = await asks();
    await deviceOn(p.id, p.floor.id);
    const before = await store(p.id);
    expect(await asks()).toBe(first);
    expect(await store(p.id)).toBe(before);
    expect(await labelsOf(viewer, p.id)).toEqual(["C-01", "C-02"]);
  });

  it("a label that is sent, in an addition or a change, is refused naming it, and nothing is saved", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Own label");
    const device = await deviceOn(p.id, p.floor.id);
    const before = await store(p.id);
    const token = await tokenOf(editor);
    const added = addDevice(p.floor.id, "camera", { label: "C-77" });
    for (const changes of [[added], [changeItem(device, { label: "C-77" })], [changeItem(device, { name: "Also", label: "C-77" })]]) {
      const at = "changes.0.values.label";
      expect(await refusal(change(editor, p.id, changes))).toMatchObject({ code: "invalid_input", field: at });
      expect(await refusal(agentChange(installed, token, p.id, changes))).toMatchObject({ code: "invalid_input", field: at });
    }
    expect(await store(p.id)).toBe(before);
  });

  it("a saved device is not deleted: version 6 story 2.10 guards that", async () => {
    const { editor, admin } = world;
    const p = await opened(world, "No removal");
    const device = await deviceOn(p.id, p.floor.id);
    const before = await store(p.id);
    for (const who of [editor, admin]) expect(await refusal(change(who, p.id, [deleteItem({ ...device, item: "obstruction" })]))).toMatchObject({ code: "item_not_found" });
    expect(await refusal(change(editor, p.id, [{ action: "delete", item: "device", id: device.id, version: 1 }]))).toMatchObject({ code: "invalid_input", field: "changes.0.item" });
    expect(await store(p.id)).toBe(before);
  });
});

describe("wrong values (E01-REQ-11, 35)", { timeout: 120_000 }, () => {
  /** Each wrong value of a camera, a switch or a reader, with the field that is named. */
  const WRONG: [keyof typeof OF, Record<string, unknown>, string][] = [
    ["camera", { targetHeight: 3.2 }, "targetHeight"],
    ["camera", { targetHeight: 5, height: 4 }, "targetHeight"],
    ["camera", { height: 31 }, "height"],
    ["camera", { height: 0.4 }, "height"],
    ["camera", { fov: 90 }, "fov"],
    ["camera", { fov: 161, lens: 0.5 }, "fov"],
    ["camera", { lens: 101 }, "lens"],
    ["camera", { range: 151 }, "range"],
    ["camera", { bearing: 361 }, "bearing"],
    ["camera", { tilt: -1 }, "tilt"],
    ["camera", { sensorWidth: 37 }, "sensorWidth"],
    ["camera", { aspectRatio: 0.4 }, "aspectRatio"],
    ["camera", { imageWidth: 2688.5 }, "imageWidth"],
    ["camera", { imageWidth: 159 }, "imageWidth"],
    ["camera", { poeWatts: 101 }, "poeWatts"],
    ["camera", { bitrateMbps: 201 }, "bitrateMbps"],
    ["camera", { recordingPercent: -1 }, "recordingPercent"],
    ["camera", { lat: 85.5 }, "lat"],
    ["camera", { lng: 180.5 }, "lng"],
    ["camera", { status: "planned" }, "status"],
    // What a camera does not have, and what it must.
    ["camera", { copperPorts: 8 }, "copperPorts"],
    ["camera", { networked: true }, "networked"],
    ["camera", { tilt: undefined }, "tilt"],
    ["switch", { poePorts: 9 }, "poePorts"],
    ["switch", { copperPorts: 4 }, "poePorts"],
    ["switch", { copperPorts: 129, poePorts: 0 }, "copperPorts"],
    ["switch", { poeBudgetWatts: 5001 }, "poeBudgetWatts"],
    ["switch", { poePerPortWatts: 101 }, "poePerPortWatts"],
    ["switch", { tilt: 10 }, "tilt"],
    ["reader", { networked: undefined }, "networked"],
    ["reader", { sensorWidth: 6.4 }, "sensorWidth"],
    ["reader", { height: 1001 }, "height"],
    ["camera", { name: "a".repeat(DEVICE_TEXT_MAX.name + 1) }, "name"],
    ["camera", { model: "a".repeat(DEVICE_TEXT_MAX.model + 1) }, "model"],
    ["camera", { mounting: "a".repeat(DEVICE_TEXT_MAX.mounting + 1) }, "mounting"],
    ["camera", { catalogId: "a".repeat(DEVICE_TEXT_MAX.catalogId + 1) }, "catalogId"],
    ["camera", { requirement: "a".repeat(DEVICE_TEXT_MAX.requirement + 1) }, "requirement"],
    ["camera", { notes: "a".repeat(DEVICE_TEXT_MAX.notes + 1) }, "notes"],
    ["camera", { name: "Two\nlines" }, "name"],
    ["camera", { model: "Tab\there" }, "model"],
    ["camera", { notes: "Null\u0000byte" }, "notes"],
    ["camera", { requirement: "half \ud800" }, "requirement"],
  ];

  it("an addition with one is refused naming the field, and a longest text is kept whole", async () => {
    const { editor, viewer } = world;
    const p = await opened(world, "Wrong devices");
    const before = await store(p.id);
    for (const [type, values, field] of WRONG) {
      expect(await refusal(change(editor, p.id, [addDevice(p.floor.id, type, values)])), `${type} ${JSON.stringify(values).slice(0, 60)}`).toMatchObject({ code: "invalid_input", field: `changes.0.values.${field}` });
    }
    expect(await store(p.id)).toBe(before);
    // Each at its limit, the prototype's own.
    const longest = Object.fromEntries(Object.entries(DEVICE_TEXT_MAX).map(([key, max]) => [key, "é".repeat(max)]));
    const device = await deviceOn(p.id, p.floor.id, "camera", { ...longest, height: 30, targetHeight: 10, range: 150, imageWidth: 16384, lat: -85, lng: 180 });
    expect((await devicesOf(viewer, p.id))[0]!.values.notes.value).toBe(longest.notes);
    expect(device.values).toMatchObject({ height: 30, lat: -85, lng: 180, name: { value: longest.name } });
  });

  it("a change that breaks a rule with the values the device keeps is refused naming the value, and nothing changes", async () => {
    const { editor } = world;
    const p = await opened(world, "Wrong changes");
    const camera = await deviceOn(p.id, p.floor.id, "camera", { targetHeight: 2 });
    const hub = await deviceOn(p.id, p.floor.id, "switch");
    const before = await store(p.id);
    const cases: [Device, Record<string, unknown>, string][] = [
      [camera, { height: 1.5 }, "targetHeight"],
      [camera, { lens: 8 }, "fov"],
      [camera, { sensorWidth: 3 }, "fov"],
      [camera, { copperPorts: 8 }, "copperPorts"],
      [hub, { copperPorts: 4 }, "poePorts"],
      [hub, { tilt: 5 }, "tilt"],
      [hub, { notes: "a".repeat(DEVICE_TEXT_MAX.notes + 1) }, "notes"],
    ];
    for (const [device, values, field] of cases) {
      expect(await refusal(change(editor, p.id, [changeItem(device, values)])), field).toMatchObject({ code: "invalid_input", field: `changes.0.values.${field}` });
    }
    // The type is what it was added as.
    expect(await refusal(change(editor, p.id, [changeItem(camera, { type: "reader" })]))).toMatchObject({ code: "invalid_input" });
    expect(await store(p.id)).toBe(before);
    // The lens and its angle in one.
    const [now] = (await saved(change(editor, p.id, [changeItem(camera, { lens: 8, fov: lensAngle(6.4, 8) })]))).items as Device[];
    expect([now!.values.lens, now!.version]).toEqual([8, 2]);
  });

  it("an angle just past the 0.1 degree that it may differ from its lens is refused, and one just within it is kept", async () => {
    const p = await opened(world, "Tolerance");
    for (const by of [0.101, -0.101]) {
      expect(await refusal(change(world.editor, p.id, [addDevice(p.floor.id, "camera", { fov: OPTICS.fov + by })])), String(by)).toMatchObject({ code: "invalid_input", field: "changes.0.values.fov" });
    }
    for (const by of [0.099, -0.099]) await deviceOn(p.id, p.floor.id, "camera", { fov: OPTICS.fov + by });
    expect((await devicesOf(world.editor, p.id)).length).toBe(2);
  });

  it("design intent and notes of three lines are kept with their line breaks, in the store and on reading (E01-REQ-35)", async () => {
    const { viewer } = world;
    const p = await opened(world, "Three lines");
    const lines = "First line\nSecond\tline\r\nThird line\n";
    await deviceOn(p.id, p.floor.id, "camera", { requirement: lines, notes: lines });
    const [held] = await devicesOf(viewer, p.id);
    expect([held!.values.requirement.value, held!.values.notes.value]).toEqual([lines, lines]);
  });
});

describe("how many (E01-REQ-13)", { timeout: 120_000 }, () => {
  it("the 5001st device on a floor is refused with the limit named; a change is not, nor one on another floor", async () => {
    const { editor } = world;
    const p = await opened(world, "Full of devices");
    const level = addFloor(p.building.id, "Level 1");
    await saved(change(editor, p.id, [level]));
    const last = await deviceOn(p.id, p.floor.id);
    // Written straight into the store: 5,000 requests would take too long.
    await runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) => {
      const [row] = state.storage.sql.exec<{ content: string }>(`SELECT content FROM ${ITEMS_TABLE} WHERE kind = 'device'`).toArray();
      for (let n = 2; n < DEVICES_PER_FLOOR; n += 1) {
        state.storage.sql.exec(`INSERT INTO ${ITEMS_TABLE} (id, kind, floor_id, version, position, content) VALUES (?, 'device', ?, 1, ?, ?)`, uuid(), p.floor.id, n, row!.content);
      }
    });
    // The 5,000th goes in, and the next does not.
    await deviceOn(p.id, p.floor.id, "reader");
    const before = await store(p.id);
    const full = { code: "item_limit", message: "A floor holds at most 5000 devices. Nothing was changed." };
    expect(await refusal(change(editor, p.id, [addDevice(p.floor.id)]))).toEqual(full);
    expect(await store(p.id)).toBe(before);
    await saved(change(editor, p.id, [changeItem(last, { bearing: 90 })]));
    await saved(change(editor, p.id, [addDevice(level.id), addWall(p.floor.id)]));
  });
});

describe("who, and the log (E01-REQ-14 to 18; INV-1, INV-3)", { timeout: 120_000 }, () => {
  it("an addition and a change by every kind of caller: who may not is refused with the store unchanged; who may is saved", async () => {
    const { viewer } = world;
    const p = await opened(world, "Callers of devices");
    const { refused, admitted } = await callersOf(world, p.id);
    let device = await deviceOn(p.id, p.floor.id);
    const actions = { add: () => addDevice(p.floor.id), change: () => changeItem(device, { bearing: 10 }) };
    const before = await store(p.id);
    for (const [who, asks, code] of refused) {
      for (const [action, made] of Object.entries(actions)) {
        expect((await refusal(asks([made()]))).code, `${who}: ${action}`).toBe(code);
        expect((await store(p.id)) === before, `${who}: ${action}: the store is unchanged`).toBe(true);
      }
    }
    for (const [who, asks] of admitted) {
      device = (await saved(asks([changeItem(device, { bearing: device.values.bearing === 10 ? 20 : 10 })]))).items[0] as Device;
      const added = (await saved(asks([actions.add()]))).items[0] as Device;
      expect((await devicesOf(viewer, p.id)).map(({ id }) => id), who).toContain(added.id);
    }
    expect((await logOf(p.id)).length).toBe(1 + 2 * admitted.length);
  });

  it("a token's texts are the agent's, a member's the member's; the log has each value before and after, the label too", async () => {
    const { installed, editor, viewer } = world;
    const p = await opened(world, "Agent devices");
    const token = await tokenOf(editor, { name: "Survey agent" });
    const [added] = (await saved(agentChange(installed, token, p.id, [addDevice(p.floor.id, "camera", { notes: "Found\nit" })]))).items as Device[];
    expect((await devicesOf(world.admin, p.id))[0]!.values.notes).toEqual({ value: "Found\nit", source: "agent", ref: token.id });
    const [changed] = (await saved(change(editor, p.id, [changeItem(added!, { name: "Lobby" })]))).items as Device[];
    expect(changed!.values).toMatchObject({ label: "C-01", name: { value: "Lobby", ...byMember(editor) }, notes: { source: "agent" } });
    // The token's own reply, `added`, names no reference, which the log keeps (story 2.27).
    expect(withheld((await logOf(p.id)).map(({ changes }) => changes))).toEqual(withheld([[{ item: "device", before: null, after: added }], [{ item: "device", before: added, after: changed }]]));
    expect(added!.values.label).toBe("C-01");
  });

  it("a change from an old version is refused with the device as it is now, and the first value stays; a saved device is the project's last activity", async () => {
    const { admin, editor, viewer } = world;
    const p = await opened(world, "Two pages of devices");
    const at = Date.now() + 40 * SECOND;
    await roomClock(p.id, at);
    const device = await deviceOn(p.id, p.floor.id);
    expect(await activityOf(admin, p.id)).toBe(at);
    await roomClock(p.id, at + SECOND);
    const [now] = (await saved(change(admin, p.id, [changeItem(device, { lat: 41.89 })]))).items;
    expect(await activityOf(admin, p.id)).toBe(at + SECOND);
    await roomClock(p.id, null);
    const before = await store(p.id);
    expect(await refusal(change(editor, p.id, [changeItem(device, { lat: 41.8 })]))).toEqual(expect.objectContaining({ code: "item_changed", current: [now] }));
    expect(await store(p.id)).toBe(before);
    expect((await devicesOf(viewer, p.id))[0]!.values.lat).toBe(41.89);
  });
});
