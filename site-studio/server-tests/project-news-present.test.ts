import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { itemChanges, projectNewsReply, type ItemChange, type ProjectNewsReply } from "../shared/projectItems";
import { ROUTES } from "../shared/routes";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { addBuilding, addWall, change, changeItem, deleteItem, line, logOf, opened, read, rename, roomOf, saved, store, uuid, worldOf, type World } from "./project-change-helpers";
import { get, type GateBrowser } from "./signin-helpers";
import { bearer, send, tokenOf } from "./token-helpers";

// A check answers only what is still so (version 6 story 2.27; E27-REQ-12 to 16, 20; INV-2, INV-3): each added or changed
// item only as the project holds it now, a deleted one only as deleted, and the log keeps everything.

let world: World;
beforeAll(async () => {
  world = await worldOf("present");
}, 120_000);

const newsPath = (projectId: string, since: number) => `${ROUTES.projectNews.path}?id=${projectId}&since=${since}`;
async function asked(who: GateBrowser, projectId: string, since: number) {
  const response = await get(who.installed.env, newsPath(projectId, since), { cookies: who.cookies });
  const text = await response.text();
  expect(response.status, text).toBe(200);
  return { text, reply: projectNewsReply.parse(JSON.parse(text)) };
}
const news = async (who: GateBrowser, projectId: string, since: number) => (await asked(who, projectId, since)).reply;
const keys = ({ operations }: ProjectNewsReply) =>
  operations.map(({ sequence, changed, deleted }) => [sequence, [...changed.buildings, ...changed.floors, ...changed.items].map(({ id, version }) => `${id}@${version}`), deleted.map(({ id, version }) => `${id}x${version}`)]);

// Values that are written once each: a text "mark<n>.", and a number with seven decimals that ends in 7.
let made = 0;
const text = () => `mark${(made += 1)}.`;
const num = (whole: number) => whole + ((made += 1) * 10 + 7) / 1e7;
const at = () => ({ lat: num(41), lng: num(-88) });
const ring = () => {
  const { lat, lng } = at();
  return [[0, 0], [0, 1], [1, 1], [1, 0]].map(([north, east]) => ({ lat: lat + north! * 0.01, lng: lng + east! * 0.01 }));
};

/** A new item of every kind on a floor, then three rounds of changes of each. */
const ADDED = (floorId: string, projectId: string) => {
  const [camera, other] = [uuid(), uuid()];
  const device = (id: string) => ({ action: "add", item: "device", id, floorId, values: { type: "camera", name: text(), ...at(), bearing: num(1), height: num(3), fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, range: 28, lens: 4, catalogId: "", model: text(), mounting: text(), requirement: text(), notes: text(), status: "proposed", sensorWidth: 6.4, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 } });
  return [
    device(camera),
    device(other),
    addWall(floorId, { name: text(), height: num(2), points: [at(), at()] }),
    addWall(floorId, { name: text(), height: num(2), points: [at(), at()] }),
    { action: "add", item: "route", id: uuid(), floorId, values: { name: text(), fromDeviceId: camera, toDeviceId: other, via: [at()], cableType: "cat6", slackPercent: num(10) } },
    { action: "add", item: "zone", id: uuid(), floorId, values: { name: text(), type: "restricted", targetLevel: null, targetPercent: num(80), points: ring() } },
    { action: "add", item: "note", id: uuid(), floorId, values: { title: text(), notes: text(), measurements: [{ label: text(), value: num(3), unit: "m" }], anchor: { kind: "point", ...at() } } },
    { action: "add", item: "placement", id: floorId, floorId, values: { ...at(), width: num(140), height: num(105), rotation: num(1), opacity: 0.5, visible: true, locked: false, name: text(), filename: text(), sourcePdf: null } },
    { action: "add", item: "analysis", id: floorId, floorId, values: { area: null, targetHeight: num(1) } },
    { action: "add", item: "capacity", id: projectId, values: { retentionDays: 30 } },
  ] as unknown as { item: string; id: string }[];
};
const CHANGED: Record<string, () => Record<string, unknown>> = {
  device: () => ({ name: text(), notes: text(), lat: num(41), height: num(3) }),
  obstruction: () => ({ name: text(), height: num(2), points: [at(), at()] }),
  route: () => ({ name: text(), slackPercent: num(10), via: [at()] }),
  zone: () => ({ name: text(), targetPercent: num(80) }),
  note: () => ({ title: text(), notes: text(), measurements: [{ label: text(), value: num(3), unit: "m" }] }),
  placement: () => ({ name: text(), rotation: num(1), lat: num(41) }),
  analysis: () => ({ targetHeight: num(1) }),
  capacity: () => ({ retentionDays: 30 + ((made += 1) % 100) }),
};
/** Every text and seven-decimal number that `reply` holds. */
const marks = (reply: string) => new Set(reply.match(/mark\d+\.|-?\d+\.\d{6,}/g) ?? []);

describe("only what is still so (E27-REQ-12 to 14, 20; INV-2)", { timeout: 180_000 }, () => {
  it("items of every kind, added, changed three times and some deleted, asked from 0 and from every number: each at its present version alone, a deleted one by kind, identifier and version, and no value that is no longer an item's in the text of any reply", async () => {
    const { editor, viewer, installed } = world;
    const p = await opened(world, "Present");
    const one = (changes: unknown[]) => saved(change(editor, p.id, changes));
    const level = { ...addBuilding(text(), text()) };
    await one([level]);
    let floors = [level.id, level.floor.id];
    for (let n = 0; n < 3; n += 1) {
      await one([rename("building", { id: floors[0]!, version: n + 1 }, text())]);
      await one([rename("floor", { id: floors[1]!, version: n + 1 }, text())]);
    }
    const added = ADDED(p.floor.id, p.id);
    for (const item of added) await one([item]);
    for (let version = 1; version <= 3; version += 1) {
      for (const { item, id } of added) await one([changeItem({ item: item as never, id, version }, CHANGED[item]!())]);
    }
    const doomed = ["obstruction", "route", "zone"].map((item) => added.find((each) => each.item === item)!);
    for (const { item, id } of doomed) await one([deleteItem({ item: item as never, id, version: 4 })]);

    const log = await logOf(p.id);
    const held = await store(p.id);
    const now = await read(editor, p.id);
    const present = new Map([...now.buildings, ...now.floors, ...now.items].map(({ id, version, ...rest }) => [`${(rest as { item?: string }).item ?? ""} ${id}`, version]));
    const still = marks(JSON.stringify(now));
    const everWritten = marks(JSON.stringify(log.map(({ changes }) => changes)));
    expect(everWritten.size - still.size, "values were replaced").toBeGreaterThan(50);
    const token = await tokenOf(viewer, { kind: "read" });
    const callers: ((since: number) => Promise<{ text: string; reply: ProjectNewsReply }>)[] = [
      (since) => asked(editor, p.id, since),
      (since) => asked(viewer, p.id, since),
      async (since) => {
        const response = await send(installed, newsPath(p.id, since), { method: "GET", authorization: bearer(token) });
        const body = await response.text();
        return { text: body, reply: projectNewsReply.parse(JSON.parse(body)) };
      },
    ];
    for (let since = 0; since <= log.length; since += 1) {
      const { text: body, reply } = await callers[since === 0 ? 0 : since % 3]!(since);
      expect([reply.sequence, reply.isMore], `from ${since}`).toEqual([log.length, false]);
      for (const mark of marks(body)) expect(still.has(mark), `from ${since}: ${mark} is no item's now`).toBe(true);
      for (const { changed, deleted } of reply.operations) {
        const items = [...changed.buildings, ...changed.floors, ...changed.items];
        expect(items.length + deleted.length).toBeGreaterThan(0);
        for (const item of items) expect(item.version).toBe(present.get(`${(item as { item?: string }).item ?? ""} ${item.id}`));
        for (const each of deleted) expect(Object.keys(each).sort()).toEqual(["id", "item", "version"]);
      }
    }
    const all = await news(editor, p.id, 0);
    const sent = all.operations.flatMap(({ changed }) => [...changed.buildings, ...changed.floors, ...changed.items].map(({ id, ...rest }) => `${(rest as { item?: string }).item ?? ""} ${id}`));
    // Each item once: every one that is here but the project's first building and floor, which have no entry.
    expect(sent.sort()).toEqual([...present.keys()].filter((key) => key !== ` ${p.building.id}` && key !== ` ${p.floor.id}`).sort());
    expect(all.operations.flatMap(({ deleted }) => deleted)).toEqual(doomed.map(({ item, id }) => ({ item, id, version: 4 })));
    // The log keeps every entry with its values before and after, and a check writes nothing (E27-REQ-20).
    expect(await store(p.id)).toBe(held);
    expect(await logOf(p.id)).toEqual(log);
  });

  it("of one operation's three changes, the one that is still so, with who and when of that operation", async () => {
    const { editor, admin } = world;
    const p = await opened(world, "Three");
    const [kept, changed, gone] = [addWall(p.floor.id), addWall(p.floor.id), addWall(p.floor.id)];
    await saved(change(editor, p.id, [kept, changed, gone]));
    await saved(change(admin, p.id, [changeItem({ ...changed, version: 1 }, { height: 5 }), deleteItem({ ...gone, version: 1 })]));
    const [first, second] = (await news(editor, p.id, 0)).operations;
    expect(first!.changed.items.map(({ id, version }) => [id, version])).toEqual([[kept.id, 1]]);
    expect([first!.by!.accountId, Date.parse(first!.at)]).toEqual([editor.accountId, (await logOf(p.id))[0]!.at]);
    expect(second!.changed.items.map(({ id, version }) => [id, version])).toEqual([[changed.id, 2]]);
    expect(second!.deleted).toEqual([{ item: "obstruction", id: gone.id, version: 1 }]);
  });
});

describe("the number moves on (E27-REQ-15, 16)", { timeout: 180_000 }, () => {
  it("250 operations on one item come as three answers that reach 100, 200 and 250 and hold one operation between them; with another item changed in the 150th, two; a later number and an empty log", async () => {
    const { editor } = world;
    for (const other of [false, true]) {
      const p = await opened(world, other ? "Two of 250" : "One of 250");
      expect(await news(editor, p.id, 0)).toMatchObject({ sequence: 0, isMore: false, operations: [] });
      const [wall, second] = [addWall(p.floor.id), addWall(p.floor.id)];
      await saved(change(editor, p.id, [wall]));
      let version = 1;
      for (let n = 2; n <= 250; n += 1) {
        if (other && n === 150) await saved(change(editor, p.id, [second]));
        else await saved(change(editor, p.id, [changeItem({ ...wall, version: version++ }, { height: 2 + (n % 7) })]));
      }
      const parts = [await news(editor, p.id, 0), await news(editor, p.id, 100), await news(editor, p.id, 200)];
      expect(parts.map(({ sequence, isMore }) => [sequence, isMore])).toEqual([[100, true], [200, true], [250, false]]);
      expect(parts.map(keys)).toEqual([[], other ? [[150, [`${second.id}@1`], []]] : [], [[250, [`${wall.id}@${version}`], []]]]);
      expect(await news(editor, p.id, 1000)).toMatchObject({ sequence: 250, isMore: false, operations: [] });
    }
  });

  it("an operation of over 1 MB of which nothing is left answers its number, and the next part is asked for", async () => {
    const { editor } = world;
    const p = await opened(world, "All replaced");
    await runInDurableObject(roomOf(p.id), (_room, state) => {
      // Buildings that the store does not have, as if each had been changed since.
      const changes = Array.from({ length: 2200 }, () => ({ item: "building", before: null, after: { id: uuid(), version: 1, name: { value: "x".repeat(400), source: "member", ref: "r" } } }));
      for (const sent of [changes, changes.slice(0, 1)]) {
        state.storage.sql.exec(`INSERT INTO ${CHANGE_LOG_TABLE} (operation_id, at, account_id, account_name, session_ref, via, changes) VALUES ('o', 1, 'a', 'A', 's', NULL, ?)`, JSON.stringify(sent));
      }
    });
    expect(await news(editor, p.id, 0)).toMatchObject({ sequence: 1, isMore: true, operations: [] });
    expect(await news(editor, p.id, 1)).toMatchObject({ sequence: 2, isMore: false, operations: [] });
  });
});

// Random operations on a room, checked from random numbers in parts, with more operations between the parts (E27-REQ-12 to
// 19, INV-3): the last thing said of each item, folded from the parts, is what the whole log after that number folds to,
// and what is not deleted is the store's.
describe("parts fold to what the whole log folds to", { timeout: 300_000 }, () => {
  const randomFrom = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  type Said = { version: number; values: unknown; by: unknown; at: number };
  type Any = { id: string; version: number; item?: string };

  it("40 rooms", async () => {
    const count = { parts: 0, partsWithNone: 0, leftOut: 0, deletions: 0 };
    // Each action on each kind that was made, and each kind that was sent.
    const made: Record<string, number> = {};
    const sent = { building: 0, floor: 0, obstruction: 0 };
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = randomFrom(seed);
      const pick = <T>(of: T[]) => of[Math.floor(random() * of.length)]!;
      const projectId = uuid();
      await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(projectId)), (instance, state) => {
        const room = instance as ProjectRoom;
        const scope = { id: uuid(), name: "Initial design", state: "in_progress" as const, startedBy: "account-a", startedByName: "Ann", startedAt: 1 };
        const admission = (who: string) => ({
          project: { id: projectId, name: "Made up" }, membership: "editor", lastActivityAt: 1, scope,
          actor: { accountId: who, name: who, via: null }, sessionRef: "0123456789abcdef0123456789abcdef",
        });
        const op = (name: string, input: unknown) => room.ops.get(name)!.run(input) as any;
        const contents = () => op("readProject", { admission: admission("account-a") });
        const floorId = contents().floors[0].id as string;
        let operations = 0;
        const act = () => {
          const now = contents();
          const changes: unknown[] = [];
          const walls = (now.floor.items as (Any & { values: { height: number } })[]).filter(({ item }) => item === "obstruction");
          const roll = random();
          if (walls.length < 3 || roll < 0.2) changes.push(addWall(floorId));
          else if (roll < 0.35) changes.push(deleteItem(pick(walls) as never));
          else if (roll < 0.45) changes.push(rename("floor", now.floors[0], `F${operations}`));
          else if (roll < 0.52) changes.push(addBuilding(`B${operations}`));
          else {
            const one = pick(walls);
            changes.push(changeItem(one as never, { height: 2 + (operations % 9) }));
            // Now and then a second item in the same operation.
            const two = pick(walls);
            if (two.id !== one.id && random() < 0.4) changes.push(changeItem(two as never, { height: 3 }));
          }
          for (const { action, item } of changes as { action: string; item: string }[]) made[`${action} ${item}`] = (made[`${action} ${item}`] ?? 0) + 1;
          operations += 1;
          op("changeItems", { admission: admission(pick(["account-a", "account-b"])), operationId: `${new Date().toISOString().slice(0, 19)}Z.${uuid()}`, requestHash: "0".repeat(64), changes: itemChanges.parse(changes as ItemChange[]) });
        };
        for (let n = 0; n < 60; n += 1) act();
        const log = () => state.storage.sql.exec<{ id: number; at: number; account_id: string; account_name: string; changes: string }>(`SELECT id, at, account_id, account_name, changes FROM ${CHANGE_LOG_TABLE} ORDER BY id`).toArray();
        const since = Math.floor(random() * log().length);
        const folded = new Map<string, Said>();
        let number = since;
        for (let isMore = true; isMore; ) {
          // The real bound is 100 operations: a part is cut short here, so that there are many.
          const answer = op("readNews", { admission: admission("account-a"), since: number });
          const whole = log().filter(({ id }) => id > number);
          const length = 1 + Math.floor(random() * 25);
          const reached = whole.length > length ? whole[length - 1]!.id : answer.sequence;
          const part = (answer.operations as ProjectNewsReply["operations"]).filter(({ sequence }) => sequence <= reached);
          [number, isMore] = [reached, whole.length > length];
          count.parts += 1;
          if (part.length === 0) count.partsWithNone += 1;
          count.leftOut += whole.filter(({ id }) => id <= reached).length - part.length;
          for (const { changed, deleted, by, at } of part) {
            const said = { by, at: Date.parse(at) };
            for (const one of [...changed.buildings, ...changed.floors]) folded.set(one.id, { version: one.version, values: one, ...said });
            for (const one of changed.items) folded.set(`${one.item} ${one.id}`, { version: one.version, values: one, ...said });
            for (const one of deleted) folded.set(`${one.item} ${one.id}`, { version: one.version, values: null, ...said });
            sent.building += changed.buildings.length;
            sent.floor += changed.floors.length;
            sent.obstruction += changed.items.length;
            count.deletions += deleted.length;
          }
          if (isMore) for (let n = Math.floor(random() * 4); n > 0; n -= 1) act();
        }
        const all = new Map<string, Said>();
        for (const { id, at, account_id, account_name, changes } of log()) {
          if (id <= since) continue;
          for (const { item, before, after } of JSON.parse(changes) as { item: string; before: Any | null; after: Any | null }[]) {
            const key = item === "building" || item === "floor" ? (after ?? before)!.id : `${item} ${(after ?? before)!.id}`;
            all.set(key, { version: (after ?? before)!.version, values: after, by: { accountId: account_id, name: account_name, tokenName: null }, at });
          }
        }
        expect(folded, `seed ${seed} from ${since}`).toEqual(all);
        const now = contents();
        // Every wall is on the first floor, and a check tells no number of devices.
        const floors = now.floors.map(({ devices: _, ...floor }: Any & { devices: number }) => floor);
        const held = new Map<string, unknown>([...[...now.buildings, ...floors].map((one: Any) => [one.id, one] as const), ...(now.floor.items as Any[]).map((one) => [`${one.item} ${one.id}`, one] as const)]);
        for (const [key, { values }] of folded) expect(held.get(key) ?? null, `seed ${seed}: ${key}`).toEqual(values);
      });
    }
    console.log(JSON.stringify({ ...count, made, sent }));
    expect(count.parts).toBeGreaterThan(100);
    expect(count.partsWithNone).toBeGreaterThan(5);
    expect(count.leftOut).toBeGreaterThan(500);
    for (const each of ["add obstruction", "change obstruction", "delete obstruction", "rename floor", "add building"]) expect(made[each], each).toBeGreaterThan(50);
    for (const [kind, times] of Object.entries(sent)) expect(times, `sent: ${kind}`).toBeGreaterThan(20);
    expect(count.deletions).toBeGreaterThan(50);
  });
});
