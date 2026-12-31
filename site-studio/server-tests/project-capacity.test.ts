import { evictDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { ItemChange } from "../shared/projectItems";
import type { SavedItem, SavedKindName } from "../shared/savedItems";
import { normalizeCapacity } from "../src/capacity.js";
import {
  activityOf,
  addFloor,
  agentChange,
  callersOf,
  change,
  changeItem,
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
} from "./project-change-helpers";
import { tokenOf } from "./token-helpers";

// A project's capacity settings in its own store (story 2.2; E01-REQ-42), and one item of every kind through a restart
// (E01-REQ-05, 06).

let world: World;
beforeAll(async () => {
  world = await worldOf("capacity");
}, 120_000);

type Capacity = Extract<SavedItem, { item: "capacity" }>;
const addCapacity = (projectId: string, retentionDays = 45) => ({ action: "add", item: "capacity", id: projectId, values: { retentionDays } }) as const satisfies ItemChange;
const capacityOf = async (projectId: string) => (await read(world.admin, projectId)).items.filter(({ item }) => item === "capacity") as Capacity[];

describe("the capacity settings (E01-REQ-42)", { timeout: 120_000 }, () => {
  it("are one item of the project at versions 1 and 2, on no floor, read by a second member also after a restart, with one log entry each and the project's last activity", async () => {
    const { admin, editor } = world;
    const p = await opened(world, "Retention");
    expect(await capacityOf(p.id)).toEqual([]);
    const at = Date.now() + 60 * SECOND;
    await roomClock(p.id, at);
    const first = (await saved(change(editor, p.id, [addCapacity(p.id)]))).items[0] as Capacity;
    expect(first).toEqual({ item: "capacity", id: p.id, version: 1, floorId: null, values: { retentionDays: 45 } });
    expect(await activityOf(admin, p.id)).toBe(at);
    await roomClock(p.id, null);
    const second = (await saved(change(editor, p.id, [changeItem(first, { retentionDays: 90 })]))).items[0] as Capacity;
    expect([second.version, second.values]).toEqual([2, { retentionDays: 90 }]);
    expect((await logOf(p.id)).map(({ changes }) => changes)).toEqual([[{ item: "capacity", before: null, after: first }], [{ item: "capacity", before: first, after: second }]]);
    await evictDurableObject(roomOf(p.id));
    const before = await store(p.id);
    expect(await capacityOf(p.id)).toEqual([second]);
    expect(await store(p.id), "a read writes nothing").toBe(before);
  });

  it("take the whole days the window takes and no other value, under the project's identifier alone, once", async () => {
    const { admin, editor } = world;
    const p = await opened(world, "Wrong retention");
    const other = await opened(world, "Another project");
    const before = await store(p.id);
    for (const retentionDays of [0, 3651, 1.5, -1, "30", null]) {
      expect(await refusal(change(editor, p.id, [{ ...addCapacity(p.id), values: { retentionDays } }])), String(retentionDays)).toMatchObject({ code: "invalid_input", field: "changes.0.values.retentionDays" });
    }
    // The page's own rule takes what the store takes.
    for (const retentionDays of [1, 3650]) expect(normalizeCapacity({ retentionDays })).toEqual({ retentionDays });
    for (const [what, made, field] of [
      ["another project's identifier", addCapacity(other.id), "changes.0.id"],
      ["an identifier of its own", addCapacity(uuid()), "changes.0.id"],
      ["a floor", { ...addCapacity(p.id), floorId: p.floor.id }, "changes.0.floorId"],
    ] as const) {
      expect(await refusal(change(editor, p.id, [made])), what).toMatchObject({ code: "invalid_input", field });
    }
    expect(await refusal(change(editor, p.id, [addCapacity(p.id), addCapacity(p.id)]))).toMatchObject({ code: "invalid_input", field: "changes.1.id" });
    expect(await refusal(change(editor, p.id, [changeItem({ item: "capacity", id: p.id, version: 1 }, { retentionDays: 9 })]))).toMatchObject({ code: "item_not_found" });
    expect(await store(p.id)).toBe(before);

    const first = (await saved(change(editor, p.id, [addCapacity(p.id)]))).items[0] as Capacity;
    const held = await store(p.id);
    expect(await refusal(change(admin, p.id, [addCapacity(p.id, 7)]))).toEqual(expect.objectContaining({ code: "item_changed", field: "changes.0.id", current: [first] }));
    expect(await refusal(change(editor, p.id, [{ action: "delete", item: "capacity", id: p.id, version: 1 }]))).toMatchObject({ code: "invalid_input", field: "changes.0.item" });
    expect(await refusal(change(editor, p.id, [changeItem({ ...first, version: 2 }, { retentionDays: 9 })]))).toMatchObject({ code: "item_changed" });
    expect(await store(p.id)).toBe(held);
  });

  it("are refused to a Viewer, a non-member and a read-only token, and saved for a drafting token with the token's mark (E01-REQ-15, 16)", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Callers");
    const { refused, admitted } = await callersOf(world, p.id);
    const before = await store(p.id);
    for (const [who, asks, code] of refused) expect((await refusal(asks([addCapacity(p.id)]))).code, who).toBe(code);
    expect(await store(p.id)).toBe(before);
    let version = 0;
    for (const [who, asks] of admitted) {
      const made = version === 0 ? addCapacity(p.id, 10) : changeItem({ item: "capacity", id: p.id, version }, { retentionDays: 10 + version });
      expect((await saved(asks([made]))).items[0]!.version, who).toBe(version + 1);
      version += 1;
    }
    const token = await tokenOf(editor, { name: "Capacity agent" });
    await saved(agentChange(installed, token, p.id, [changeItem({ item: "capacity", id: p.id, version }, { retentionDays: 99 })]));
    expect((await logOf(p.id)).at(-1)!.via).toMatchObject({ tokenId: token.id });
  });
});

describe("one item of every kind (E01-REQ-05, 06)", { timeout: 120_000 }, () => {
  it("is changed, and after a restart another member reads every value; opening adds nothing to the change log", async () => {
    const { editor, viewer } = world;
    const p = await opened(world, "Every kind");
    const AT = { lat: 41.8898, lng: -87.6366 };
    const reader = (id = uuid()) =>
      ({
        action: "add",
        item: "device",
        id,
        floorId: p.floor.id,
        values: { type: "reader", name: "Reader", ...AT, bearing: 180, height: 3.2, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", networked: false, poeWatts: 0 },
      }) as const;
    const [one, two] = [reader(), reader()];
    const level = addFloor(p.building.id, "Level 1");
    const [route, zone, note, wall] = [uuid(), uuid(), uuid(), uuid()];
    const at = { floorId: p.floor.id };
    const added = (
      await saved(
        change(editor, p.id, [
          level,
          one,
          two,
          { action: "add", item: "route", id: route, ...at, values: { name: "Route", fromDeviceId: one.id, toDeviceId: two.id, via: [], cableType: "cat6", slackPercent: 10 } },
          { action: "add", item: "zone", id: zone, ...at, values: { name: "Zone", type: "other", targetLevel: null, targetPercent: 90, points: SQUARE } },
          { action: "add", item: "note", id: note, ...at, values: { title: "Note", notes: "", measurements: [], anchor: { kind: "point", ...AT } } },
          { action: "add", item: "obstruction", id: wall, ...at, values: { type: "wall", name: "Wall", points: line(2), height: 3, blocksViews: true } },
          { action: "add", item: "analysis", id: p.floor.id, ...at, values: { area: null, targetHeight: 1 } },
          { action: "add", item: "placement", id: p.floor.id, ...at, values: { ...AT, width: 140, height: 105, rotation: 0, opacity: 0.75, visible: true, locked: false, name: "Plan", filename: "plan.png", sourcePdf: null } },
          addCapacity(p.id),
        ]),
      )
    ).items;
    const newValues: Partial<Record<SavedKindName, Record<string, unknown>>> = {
      device: { name: "Back door" },
      route: { slackPercent: 25 },
      zone: { targetPercent: 55 },
      note: { notes: "Two\nlines" },
      obstruction: { height: 4 },
      analysis: { area: { points: SQUARE } },
      placement: { rotation: 30 },
      capacity: { retentionDays: 120 },
    };
    const changes = added.filter((item, index) => added.findIndex((other) => other.item === item.item) === index).map((item) => changeItem(item, newValues[item.item]!));
    expect(changes).toHaveLength(8);
    const [building] = (await read(editor, p.id)).buildings;
    const changed = (await saved(change(editor, p.id, [rename("building", building!, "North wing"), rename("floor", p.floor, "Lobby"), ...changes]))).items;
    // Each item as it was last answered: changed, or else as it was added. A value that a change lost would differ.
    const expected = added.map((item) => changed.find((now) => now.item === item.item && now.id === item.id) ?? item);

    await evictDurableObject(roomOf(p.id));
    const log = await logOf(p.id);
    const held = await read(world.admin, p.id);
    expect([held.buildings.map(({ name }) => name.value), held.floors.map(({ name }) => name.value)]).toEqual([["North wing"], ["Lobby", "Level 1"]]);
    const texts = JSON.stringify(held.items);
    expect(held.items).toHaveLength(expected.length);
    expect(held.items).toEqual(expect.arrayContaining(expected));
    // A change keeps every value that it does not name.
    for (const now of changed) {
      const before = added.find(({ item, id }) => item === now.item && id === now.id)!.values as Record<string, unknown>;
      const named = Object.keys(newValues[now.item]!);
      expect(Object.entries(now.values).filter(([key]) => !named.includes(key)), now.item).toEqual(Object.entries(before).filter(([key]) => !named.includes(key)));
    }
    for (const [item, values] of Object.entries(newValues)) {
      const now = held.items.find((one_) => one_.item === item && one_.version === 2)!;
      for (const [key, value] of Object.entries(values)) {
        const stored = (now.values as Record<string, unknown>)[key];
        expect(typeof value === "string" ? (stored as { value: string }).value : stored, `${item} ${key}`).toEqual(value);
      }
    }
    expect(texts).not.toContain("data:");
    expect(await logOf(p.id)).toEqual(log);
  });
});
