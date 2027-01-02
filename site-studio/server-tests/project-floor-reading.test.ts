import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { projectNewsReply } from "../shared/projectItems";
import { FLOOR_BYTES_MAX } from "../shared/projectLimits";
import { projectFloor, projectItem, projectReply } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import { savedItem } from "../shared/savedItems";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import { ITEMS_TABLE } from "../server/project-room/savedItems";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { readFloors, readProject, recordOutcome } from "../src/projects/projectsClient.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { itemsIn, withTakenIn } from "../src/sync/itemKinds.js";
import { addFloor, addWall, change, changeItem, deleteItem, line, opened, read, readFloor, refusal, rename, roomOf, saved, uuid, withheld, worldOf, type World } from "./project-change-helpers";
import { pageWith, refused, settled, wallOf, FLOOR, OTHER, WALL, BUILDING, PROJECT, POINTS, SERVER_TIME, nameOf, type Body, type Row } from "./save-queue-helpers";
import { gateAccountOn, get, insertMembership, post, type GateBrowser } from "./signin-helpers";
import { bearer, query, send, tokenOf } from "./token-helpers";

// One floor in a reading of a project, and the most that a floor holds (version 6 story 2.6, E06-REQ-01 to 09; INV-1,
// INV-2, INV-5): on the server, in the page's join of several readings, in the queue's look for a save without an answer,
// and between a page of one build and a server of another.

let world: World;
beforeAll(async () => {
  world = await worldOf("floors");
}, 120_000);

const pathOf = (projectId: string, floor?: string) => `${ROUTES.project.path}?${new URLSearchParams(floor === undefined ? { id: projectId } : { id: projectId, floor })}`;
const device = (floorId: string, name = "Camera") => ({ action: "add", item: "device", id: uuid(), floorId, values: { type: "camera", name, lat: 41.89, lng: -87.63, bearing: 10, height: 3, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, range: 28, lens: 4, catalogId: "", model: "", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 6.4, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 } }) as const;

/** A project of three floors, each with `walls` walls and as many devices as its place, and capacity settings. */
async function threeFloors(name: string) {
  const { editor } = world;
  const p = await opened(world, name);
  const [second, third] = [addFloor(p.building.id, "First floor"), addFloor(p.building.id, "Second floor")];
  await saved(change(editor, p.id, [second, third]));
  const floors = [p.floor.id, second.id, third.id];
  const walls = floors.map((floorId, n) => addWall(floorId, { name: `Wall of floor ${n}` }));
  await saved(change(editor, p.id, [...walls, device(second.id), device(third.id), device(third.id), { action: "add", item: "capacity", id: p.id, values: { retentionDays: 30 } }]));
  return { ...p, floors, walls };
}

describe("one floor in a reading (E06-REQ-01 to 04)", { timeout: 120_000 }, () => {
  it("answers the lists with the devices of each floor, the items on no floor and the content of the floor asked for, or of the first", async () => {
    const { editor, viewer } = world;
    const p = await threeFloors("Three floors");
    const token = await tokenOf(editor, { kind: "read" });
    const askers: [string, (floor?: string) => Promise<unknown>][] = [
      ["an Editor", async (floor) => (await get(editor.installed.env, pathOf(p.id, floor), { cookies: editor.cookies })).json()],
      ["a Viewer", async (floor) => (await get(viewer.installed.env, pathOf(p.id, floor), { cookies: viewer.cookies })).json()],
      ["a token", async (floor) => (await send(editor.installed, pathOf(p.id, floor), { authorization: bearer(token) })).json()],
    ];
    for (const [who, ask] of askers) {
      const answers = [await ask(), ...(await Promise.all(p.floors.map(ask)))].map((body) => projectReply.parse(body));
      for (const [at, answer] of answers.entries()) {
        const floor = p.floors[Math.max(at - 1, 0)]!;
        expect(answer.floors.map(({ id, devices }) => [id, devices]), who).toEqual([[p.floors[0], 0], [p.floors[1], 1], [p.floors[2], 2]]);
        expect(answer.projectItems.map(({ item, floorId }) => [item, floorId]), who).toEqual([["capacity", null]]);
        expect(answer.floor!.floorId, who).toBe(floor);
        expect(answer.floor!.items.map((item) => [item.floorId, item.item]), who).toEqual(Array.from({ length: Math.max(at, 1) }, (_, n) => [floor, n === Math.max(at, 1) - 1 ? "obstruction" : "device"]));
        expect(Object.hasOwn(answer, "items"), who).toBe(false);
        expect(answer.sequence, who).toBe(2);
      }
      // As every reading: who entered a text is told to a signed-in Editor alone.
      const references = [...JSON.stringify(answers).matchAll(/"ref":("[^"]*"|null)/g)].map((match) => match[1]);
      expect(references.length, who).toBeGreaterThan(0);
      if (who === "an Editor") expect(references.every((ref) => ref !== "null"), who).toBe(true);
      else expect(new Set(references), who).toEqual(new Set(["null"]));
      expect(answers, who).toEqual(who === "an Editor" ? answers : withheld(answers));
    }
  });

  it("the lists, the floor and the number are of one moment: the number is that of the last change that the floor shows", async () => {
    const { editor } = world;
    const p = await threeFloors("One moment");
    const before = await readFloor(editor, p.id, p.floors[1]);
    await saved(change(editor, p.id, [addWall(p.floors[1]!, { name: "Late" }), rename("floor", (await readFloor(editor, p.id)).floors[2]!, "Roof")]));
    const after = await readFloor(editor, p.id, p.floors[1]);
    const seen = (reply: typeof before) => [reply.sequence, reply.floor!.items.filter(({ item }) => item === "obstruction").length, reply.floors[2]!.name.value];
    expect(seen(before)).toEqual([2, 1, "Second floor"]);
    expect(seen(after)).toEqual([3, 2, "Roof"]);
  });

  it("reads them in one step: a change made straight after that step is in no part of the answer, the number too", async () => {
    const { editor } = world;
    const p = await threeFloors("One step");
    // A change lands as soon as the store has answered the reading: anything that the server read after that would show it.
    await runInDurableObject(roomOf(p.id), (room: ProjectRoom, state) => {
      const ops = (room as unknown as { ops: Map<string, { run(input: unknown): unknown }> }).ops;
      const real = ops.get("readProject")!;
      ops.set("readProject", {
        run: (input) => {
          const answer = real.run(input);
          state.storage.sql.exec(
            `INSERT INTO ${CHANGE_LOG_TABLE} (operation_id, at, account_id, account_name, session_ref, via, changes)
             SELECT operation_id || ' later', at, account_id, account_name, session_ref, via, changes FROM ${CHANGE_LOG_TABLE} ORDER BY id DESC LIMIT 1`,
          );
          return answer;
        },
      });
    });
    expect((await readFloor(editor, p.id)).sequence).toBe(2);
    expect((await readFloor(editor, p.id)).sequence).toBe(3);
  });

  it("a floor of another project and an identifier of nothing get no floor's content, and the same answer; what is no identifier is refused", async () => {
    const { editor } = world;
    const [p, other] = [await threeFloors("Asked"), await threeFloors("Not this one")];
    for (const floor of [other.floors[0]!, uuid()]) {
      const answer = await readFloor(editor, p.id, floor);
      expect(answer.floor).toBeNull();
      expect(answer.floors.map(({ id }) => id)).toEqual(p.floors);
      expect(answer.projectItems.map(({ item }) => item)).toEqual(["capacity"]);
      expect(JSON.stringify(answer)).not.toContain(other.walls[0]!.id);
    }
    const wrong = await get(editor.installed.env, `${ROUTES.project.path}?id=${p.id}&floor=first`, { cookies: editor.cookies });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: object }).error).toMatchObject({ code: "invalid_input", field: "floor" });
  });

  it("is answered by the rules of every reading: no member, a deactivated account and a token for another project are refused, and no use is recorded", async () => {
    const { installed, admin, editor, outsider } = world;
    const p = await threeFloors("Rules");
    const floor = p.floors[2]!;
    const elsewhere = await opened(world, "Elsewhere");
    const codeOf = async (reply: Promise<Response>) => (await refusal(reply)).code;
    expect(await codeOf(get(installed.env, pathOf(p.id, floor), { cookies: outsider.cookies }))).toBe("project_not_found");
    expect(await codeOf(send(installed, pathOf(p.id, floor), { authorization: bearer(await tokenOf(editor, { projects: [elsewhere.id] })) }))).toBe("project_not_found");

    const dee = await gateAccountOn(installed, { email: "dee.floors@acme.test", name: "Dee Gone" });
    await insertMembership(installed, { projectId: p.id, accountId: dee.accountId, role: "editor" });
    const lastUsed = async () => (await query<{ last_used_at: number }>(installed, `SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, dee.accountId))[0]!.last_used_at;
    await query(installed, `UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - 3600000 WHERE user_id = ?`, dee.accountId);
    const from = await lastUsed();
    await readFloor(dee, p.id, floor);
    expect(await lastUsed()).toBe(from);
    const [account] = await query<{ version: number }>(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, dee.accountId);
    expect((await post(installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dee.accountId, version: account!.version }, { cookies: admin.cookies })).status).toBe(200);
    expect(await refusal(get(installed.env, pathOf(p.id, floor), { cookies: dee.cookies }))).toMatchObject({ code: "access_changed", accountId: dee.accountId });
  });
});

describe("the most that a floor holds (E06-REQ-05)", { timeout: 120_000 }, () => {
  /** How many bytes the values of the items on the floor take. */
  const held = (projectId: string, floorId: string) =>
    runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => state.storage.sql.exec<{ held: number }>(`SELECT SUM(LENGTH(CAST(content AS BLOB))) AS held FROM ${ITEMS_TABLE} WHERE floor_id = ?`, floorId).one().held);

  /**
   * Fills the floor to `total` bytes with rows that only their size is read of: a store takes at most 2 MB in a row.
   * Half of each is of characters of two bytes, so that a count of characters would fall short.
   */
  async function fill(projectId: string, floorId: string, total: number) {
    await runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => void state.storage.sql.exec(`DELETE FROM ${ITEMS_TABLE} WHERE kind = 'filler' AND floor_id = ?`, floorId));
    let left = total - (await held(projectId, floorId));
    await runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => {
      for (let n = 0; left > 0; n += 1) {
        const size = Math.min(left, 1_000_000);
        const content = "é".repeat(Math.floor(size / 4)) + "x".repeat(size - 2 * Math.floor(size / 4));
        state.storage.sql.exec(`INSERT INTO ${ITEMS_TABLE} (id, kind, floor_id, version, position, content) VALUES (?, 'filler', ?, 1, ?, ?)`, uuid(), floorId, n + 1, content);
        left -= size;
      }
    });
    expect(await held(projectId, floorId)).toBe(total);
  }

  it("at the limit an item is not added and nothing is made longer, while what is no longer is saved; above it from before, only what makes it larger is refused", async () => {
    const { editor } = world;
    const p = await opened(world, "Full floor");
    const second = addFloor(p.building.id, "First floor");
    const wall = addWall(p.floor.id, { name: "aaaa" });
    const route = { action: "add", item: "route", id: uuid(), floorId: p.floor.id, values: { name: "Run", fromDeviceId: uuid(), toDeviceId: uuid(), via: line(3), cableType: "cat6", slackPercent: 10 } } as const;
    const [from, to] = [device(p.floor.id), device(p.floor.id)];
    await saved(change(editor, p.id, [second]));
    await saved(change(editor, p.id, [from, to, wall, { ...route, values: { ...route.values, fromDeviceId: from.id, toDeviceId: to.id } }]));
    const now = async (id: string) => (await read(editor, p.id)).items.find((item) => item.id === id)!;
    const [first, run] = [await now(wall.id), await now(route.id)];
    let [wallNow, runNow] = [first, run];
    const full = async (changes: unknown[]) => expect(await refusal(change(editor, p.id, changes))).toEqual({ code: "item_floor_full", message: "This floor\u2019s items take more room than one floor can hold (10 MB). Nothing was changed." });

    await fill(p.id, p.floor.id, FLOOR_BYTES_MAX);
    await full([device(p.floor.id)]);
    await full([changeItem(runNow, { via: line(4) })]);
    // One byte more, in one character: é takes two.
    await full([changeItem(wallNow, { name: "aaaé" })]);
    wallNow = (await saved(change(editor, p.id, [changeItem(wallNow, { name: "aaé" })]))).items[0]!;
    runNow = (await saved(change(editor, p.id, [changeItem(runNow, { via: line(2) })]))).items[0]!;
    // Back to the limit exactly, which a floor may hold.
    const room = FLOOR_BYTES_MAX - (await held(p.id, p.floor.id));
    wallNow = (await saved(change(editor, p.id, [changeItem(wallNow, { name: `aaé${"a".repeat(room)}`.slice(0, 80) })]))).items[0]!;
    // Another floor is not counted with it, and neither is what stands on no floor.
    await saved(change(editor, p.id, [addWall(second.id), { action: "add", item: "capacity", id: p.id, values: { retentionDays: 30 } }]));

    await fill(p.id, p.floor.id, FLOOR_BYTES_MAX + 5000);
    await full([addWall(p.floor.id)]);
    await full([changeItem(runNow, { via: line(3) })]);
    wallNow = (await saved(change(editor, p.id, [changeItem(wallNow, { height: 4 })]))).items[0]!;
    wallNow = (await saved(change(editor, p.id, [changeItem(wallNow, { name: "a" })]))).items[0]!;
    // An operation is judged by what it leaves: one that takes more off the floor than it adds is made.
    await saved(change(editor, p.id, [deleteItem(runNow), changeItem(wallNow, { name: "longer than it was" })]));
    await saved(change(editor, p.id, [deleteItem((await saved(change(editor, p.id, [changeItem({ item: "obstruction", id: wall.id, version: wallNow.version + 1 }, { height: 3 })]))).items[0]!)]));
    expect(await held(p.id, p.floor.id)).toBeGreaterThan(FLOOR_BYTES_MAX - 1);
  });

  it("the page lists the edit as not saved with the line, and sends it again once something on that floor is deleted", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1, "Wall 2"));
    const elsewhere = uuid();
    await page.addFloor(elsewhere);
    const id = uuid();
    await page.draw(id);
    await page.refuse(0, "item_floor_full");
    expect(page.reasons()).toEqual([[id, "not saved: this floor\u2019s items take more room than one floor can hold (10 MB)."]]);
    // A deletion on another floor makes no room here.
    const there = uuid();
    await page.draw(there, { floorId: elsewhere });
    await page.sent[1]!.answer(page.make(1));
    await page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, barriers: floor.barriers.filter((one) => one.id !== there) })) }));
    await page.sent[2]!.answer(page.make(2));
    expect(page.sent).toHaveLength(3);
    await page.edit(WALL, { height: 5 });
    await page.sent[3]!.answer(page.make(3));
    expect(page.sent, "a change that is saved sends nothing again by itself").toHaveLength(4);
    await page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, barriers: floor.barriers.filter((one) => one.id !== OTHER) })) }));
    await page.sent[4]!.answer(page.make(4));
    expect(page.sent).toHaveLength(6);
    expect(page.change(5)).toMatchObject({ action: "add", id });
    await page.sent[5]!.answer(page.make(5));
    expect(page.reasons()).toEqual([]);
  });
});

// What the store reads for a floor of 5,000 devices (E06-REQ-09; the figures are in cloudflare-limits.md). A save that
// makes nothing longer reads none of the floor for its size.
describe("what a full floor costs in rows", { timeout: 120_000 }, () => {
  type Cursor = { rowsRead: number };
  async function counted(projectId: string, work: () => Promise<unknown>): Promise<number> {
    const cursors: Cursor[] = [];
    let restore = () => {};
    await runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => {
      const { sql } = state.storage;
      const exec = sql.exec.bind(sql);
      sql.exec = ((...args: Parameters<typeof exec>) => {
        const cursor = exec(...args);
        cursors.push(cursor);
        return cursor;
      }) as typeof sql.exec;
      restore = () => void (sql.exec = exec);
    });
    await work();
    restore();
    return cursors.reduce((sum, { rowsRead }) => sum + rowsRead, 0);
  }

  it("a reading reads the floor and counts the devices; a save reads the floor for its size only where it made it larger", async () => {
    const { editor } = world;
    const p = await opened(world, "Five thousand");
    const [first] = (await saved(change(editor, p.id, [device(p.floor.id)]))).items;
    await runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) => {
      const { content } = state.storage.sql.exec<{ content: string }>(`SELECT content FROM ${ITEMS_TABLE} WHERE kind = 'device'`).one();
      for (let n = 1; n < 5000; n += 1) state.storage.sql.exec(`INSERT INTO ${ITEMS_TABLE} (id, kind, floor_id, version, position, content) VALUES (?, 'device', ?, 1, ?, ?)`, uuid(), p.floor.id, n + 1, content);
    });
    const reading = await counted(p.id, () => readFloor(editor, p.id, p.floor.id));
    const wall = addWall(p.floor.id);
    const added = await counted(p.id, () => saved(change(editor, p.id, [wall])));
    const shorter = await counted(p.id, () => saved(change(editor, p.id, [changeItem(first!, { bearing: 9 })])));
    const longer = await counted(p.id, () => saved(change(editor, p.id, [changeItem({ ...first!, version: 2 }, { name: "A longer name than before" })])));
    console.log(JSON.stringify({ reading, added, shorter, longer }));
    expect(reading).toBeGreaterThan(10_000);
    expect(added).toBeGreaterThan(5000);
    expect(longer).toBeGreaterThan(5000);
    expect(added).toBeLessThan(11_000);
    expect(shorter).toBeLessThan(50);
  });
});

describe("the floors read one after another against the store (E06-REQ-07)", { timeout: 120_000 }, () => {
  it("what a colleague changes, adds and deletes on the first and the third floor while the second is read is there after the first check", async () => {
    const { admin, editor } = world;
    const p = await threeFloors("While reading");
    const added = addWall(p.floors[0]!, { name: "Added meanwhile" });
    const asked: (string | undefined)[] = [];
    const fetcher = (url: string) => get(editor.installed.env, url, { cookies: editor.cookies });
    const outcome = await readFloors(async (floor?: string) => {
      asked.push(floor);
      if (floor === p.floors[1]) {
        const now = await read(admin, p.id);
        const of = (id: string) => now.items.find((item) => item.id === id)!;
        await saved(change(admin, p.id, [changeItem(of(p.walls[0]!.id), { height: 7 }), added, deleteItem(of(p.walls[2]!.id)), addWall(p.floors[2]!, { name: "On the third" })]));
      }
      return readProject(p.id, { floor, fetcher, loadRules: async () => ({ projectReply }) } as never);
    });
    expect(asked).toEqual([undefined, p.floors[1], p.floors[2]]);
    expect(outcome.kind).toBe("found");
    const contents = outcome.project;
    // The number asked from is the first answer's, before the change.
    expect(contents.sequence).toBe(2);

    let project = sharedProjectModel(contents) as never as object;
    const queue = createItemQueue({
      contents,
      accountId: editor.accountId,
      onStates: () => {},
      drawNow: () => {},
      onTakeIn: (items: never) => {
        project = withTakenIn(project as never, items) as never;
        void queue.take(project);
      },
    } as never) as never as { open(): void; take(p: object): unknown; takeNews(o: unknown[]): unknown; close(): void };
    queue.open();
    void queue.take(project);
    const news = projectNewsReply.parse(await (await get(editor.installed.env, `${ROUTES.projectNews.path}?id=${p.id}&since=${contents.sequence}`, { cookies: editor.cookies })).json());
    queue.takeNews(news.operations);
    await settled();
    queue.close();

    const shape = (items: { id: string; floorId: string | null; values: unknown }[]) => items.map(({ id, floorId, values }) => [id, floorId, values]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const onPage = (itemsIn(project as never) as unknown as { item: string; id: string; floorId: string | null; object: { height?: number } }[]).filter(({ item }) => item === "obstruction");
    const stored = (await read(editor, p.id)).items.filter(({ item }) => item === "obstruction");
    expect(onPage.map(({ id, floorId, object }) => [id, floorId, object.height]).sort()).toEqual(shape(stored).map(([id, floorId, values]) => [id, floorId, (values as { height: number }).height]).sort());
    expect(onPage.map(({ id }) => id)).toContain(added.id);
    expect(onPage.map(({ id }) => id)).not.toContain(p.walls[2]!.id);
    expect(onPage.find(({ id }) => id === p.walls[0]!.id)!.object.height).toBe(7);
  });
});

// The queue's look for a save without an answer (E06-REQ-08; INV-1), with the page's own reading of each floor (the
// default of `createItemQueue`), against a made-up server.
describe("looking for a lost save, a floor at a time", () => {
  afterEach(() => vi.unstubAllGlobals());

  const UPPER = uuid();
  type Stored = ReturnType<typeof wallOf>;
  const wallOn = (floorId: string, id: string, version: number, name: string): Stored => ({ ...wallOf(id, version, name), floorId });
  const floorsOf = (ids: string[]) => ids.map((id, n) => ({ id, version: 1, name: nameOf(`Floor ${n}`), buildingId: BUILDING }));
  const lists = { buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }] };

  /** A page with one wall on each of two floors. `store` is what the made-up server holds, `fails` the floors it does not answer for. */
  function twoFloors() {
    const ground = wallOn(FLOOR, WALL, 1, "Ground wall");
    const upper = wallOn(UPPER, OTHER, 1, "Upper wall");
    const store = { floors: [FLOOR, UPPER], items: new Map<string, Stored>([[WALL, ground], [OTHER, upper]]), fails: new Set<string>(), whileAnswering: (_floor: string) => {} };
    const asked: (string | null)[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const floor = new URL(url, "https://site.invalid").searchParams.get("floor");
      asked.push(floor);
      const named = floor ?? store.floors[0]!;
      store.whileAnswering(named);
      if (store.fails.has(named)) throw new TypeError("no answer");
      const body = {
        id: PROJECT, name: "Plant", role: "editor", scope: { id: uuid(), name: "Initial design", state: "in_progress" }, ...lists,
        floors: floorsOf(store.floors).map((one) => ({ ...one, devices: 0 })), projectItems: [],
        floor: store.floors.includes(named) ? { floorId: named, items: [...store.items.values()].filter((item) => item.floorId === named) } : null,
        serverTime: SERVER_TIME, accountId: "account-1", sequence: 1,
      };
      return new Response(JSON.stringify(body));
    });
    const contents = { id: PROJECT, name: "Plant", serverTime: SERVER_TIME, ...lists, floors: floorsOf(store.floors), items: structuredClone([ground, upper]) };
    const sent: { body: Body; answer: (reply: unknown) => Promise<void> }[] = [];
    let rows: Row[] = [];
    const editing = { may: true };
    /** What the queue has put off. */
    let putOff: (() => void)[] = [];
    /** Lets the time pass that the queue waits for. */
    const pass = async () => {
      const now = putOff;
      putOff = [];
      for (const run of now) run();
      await settled();
    };
    let project = sharedProjectModel(contents) as never as { floors: { id: string; barriers: { id: string; height: number }[] }[] };
    const queue = createItemQueue({
      contents,
      accountId: "account-1",
      mayEdit: () => editing.may,
      onStates: (states: Row[]) => void (rows = states),
      drawNow: () => {},
      onRole: () => {},
      onTakeIn: (items: never) => {
        project = withTakenIn(project as never, items) as never;
        void queue.take(project);
      },
      later: (run: () => void) => void putOff.push(run),
      clock: { now: () => Date.parse(SERVER_TIME), guess: () => 0, set: () => {} },
      ask: (body: Body) => new Promise((resolve) => void sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } })),
    } as never) as never as { open(): void; take(p: object): unknown; mayEditChanged(): unknown; lookAgain(): unknown; close(): void };
    queue.open();
    void queue.take(project);
    const edit = async (id: string, height: number) => {
      project = { ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: floor.barriers.map((one) => (one.id === id ? { ...one, height } : one)) })) };
      void queue.take(project);
      await settled();
    };
    /** The store makes the change of the `n`th request, whose answer is lost. */
    const make = (n: number) => {
      const { id, values } = sent[n]!.body.changes[0];
      const before = store.items.get(id)!;
      store.items.set(id, { ...before, version: before.version + 1, values: { ...before.values, ...values } } as Stored);
    };
    /** Waits for the readings, which are made of real `Response`s, to come to an end. */
    const readings = async () => { for (let turn = 0; turn < 20; turn += 1) await settled(); };
    return { queue, sent, store, asked, editing, edit, make, readings, pass, states: () => rows.map(({ id, state }) => [id, state]) };
  }
  const lost = { status: 502, body: null };

  it("a wall without an answer on the second floor: that floor is read, and what it holds decides", async () => {
    const page = twoFloors();
    await page.edit(OTHER, 5);
    page.make(0);
    await page.sent[0]!.answer(refused("operation_expired"));
    await page.readings();
    expect(page.asked).toEqual([UPPER]);
    expect(page.states()).toEqual([]);
    expect(page.sent).toHaveLength(1);
    page.queue.close();
  });

  it("two open requests on two floors have both floors read; when the second reading fails nothing is decided, and it is looked for again", async () => {
    const page = twoFloors();
    await page.edit(WALL, 4);
    await page.sent[0]!.answer(lost);
    await page.edit(OTHER, 5);
    page.make(0);
    page.make(1);
    await page.sent[1]!.answer(lost);
    page.store.fails.add(UPPER);
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await page.readings();
    expect(page.asked).toEqual([FLOOR, UPPER]);
    expect(page.states().map(([id]) => id)).toEqual([WALL, OTHER]);
    page.store.fails.clear();
    page.asked.length = 0;
    await page.pass();
    void page.queue.lookAgain();
    await page.readings();
    expect(page.asked).toEqual([FLOOR, UPPER]);
    expect(page.states()).toEqual([]);
    expect(page.sent).toHaveLength(2);
    page.queue.close();
  });

  it("a queue closed between two floors reads no further one; opened again, it looks at both", async () => {
    const page = twoFloors();
    await page.edit(WALL, 4);
    await page.sent[0]!.answer(lost);
    await page.edit(OTHER, 5);
    page.make(0);
    page.make(1);
    await page.sent[1]!.answer(lost);
    // As the page is left, or covered for another account, while the first floor is on its way.
    page.store.whileAnswering = () => page.queue.close();
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await page.readings();
    expect(page.asked).toEqual([FLOOR]);
    expect(page.states().map(([id]) => id)).toEqual([WALL, OTHER]);
    page.store.whileAnswering = () => {};
    page.asked.length = 0;
    page.queue.open();
    await page.pass();
    void page.queue.lookAgain();
    await page.readings();
    expect(page.asked).toEqual([FLOOR, UPPER]);
    expect(page.states()).toEqual([]);
    page.queue.close();
  });

  it("two open requests on two floors are both found made", async () => {
    const page = twoFloors();
    await page.edit(WALL, 4);
    await page.sent[0]!.answer(lost);
    await page.edit(OTHER, 5);
    page.make(0);
    page.make(1);
    await page.sent[1]!.answer(lost);
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await page.readings();
    expect(page.asked).toEqual([FLOOR, UPPER]);
    expect(page.states()).toEqual([]);
    expect(page.sent).toHaveLength(2);
    page.queue.close();
  });

  it("a floor that is not in the project: its item is taken as not there", async () => {
    const page = twoFloors();
    await page.edit(OTHER, 5);
    page.store.floors = [FLOOR];
    await page.sent[0]!.answer(refused("operation_expired"));
    await page.readings();
    expect(page.asked).toEqual([UPPER]);
    // The project has no such floor, so it does not hold the wall: nothing more of it is sent.
    expect(page.states()).toEqual([[OTHER, "conflict"]]);
    expect(page.sent).toHaveLength(1);
    page.queue.close();
  });

  it("an item of a floor that a reading does not say it read is not taken for missing, whatever the reading holds", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => ({ kind: "found", project: { ...(page.found() as { project: object }).project, items: [], floorsRead: new Set<string>() } });
    await page.edit(WALL, { height: 5 });
    await page.sent[0]!.answer(refused("operation_expired"));
    expect(page.reading.count).toBe(1);
    // Neither sent anew, as one not made would be, nor said to be deleted.
    expect(page.sent).toHaveLength(1);
    expect(page.reasons()).toEqual([[WALL, "The server has not confirmed this, so it may have been saved."]]);
    await page.pass();
    expect(page.reading.count).toBe(2);
    page.queue.close();
  });
});

// Between a page of one build and a server of another, as for a moment at every update and for longer on a page left
// open (E06-REQ-07; INV-1). The earlier reply and the earlier page's reading of it are written out here as that build had
// them (projects.ts and projectsClient.js before version 6 story 2.6).
describe("a page of one build and a server of another", { timeout: 120_000 }, () => {
  const earlierReply = z
    .object({
      id: z.string(), name: z.string(), role: z.enum(["viewer", "editor"]),
      scope: z.object({ id: z.string(), name: z.string(), state: z.enum(["in_progress"]) }).strict(),
      buildings: z.array(projectItem), floors: z.array(projectFloor), items: z.array(savedItem),
      serverTime: z.iso.datetime(), accountId: z.string(), sequence: z.number().int().min(0),
    })
    .strict();
  const earlierOutcome = (status: number, body: unknown, id: string) => {
    if (status >= 200 && status < 300) {
      const parsed = earlierReply.safeParse(body);
      return parsed.success && parsed.data.id === id ? { kind: "found", project: parsed.data } : { kind: "failed" };
    }
    return { kind: "failed" };
  };

  it("neither can use the other's answer: the reading has failed, and holds nothing of the project", async () => {
    const { editor } = world;
    const p = await threeFloors("Two builds");
    const now = await (await get(editor.installed.env, pathOf(p.id), { cookies: editor.cookies })).json();
    // The earlier page, this server.
    expect(earlierOutcome(200, now, p.id)).toEqual({ kind: "failed" });
    // This page, the earlier server: its answer, and its refusal of the floor that it does not know.
    const { projectItems, floor, floors, ...rest } = projectReply.parse(now);
    const before = { ...rest, floors: floors.map(({ devices: _, ...one }) => one), items: [...projectItems, ...floor!.items] };
    expect(earlierOutcome(200, before, p.id).kind).toBe("found");
    expect(recordOutcome(200, before, projectReply, p.id)).toEqual({ kind: "failed" });
    expect(recordOutcome(400, { error: { code: "invalid_input", message: "", field: "floor" } }, projectReply, p.id, p.floors[1])).toEqual({ kind: "failed" });
  });

  it("an open page with an edit without an answer takes nothing for missing from such a reading, and sends nothing under a new identifier", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 5 });
    await page.sent[0]!.answer(refused("operation_expired"));
    for (let times = 0; times < 3; times += 1) await page.pass();
    expect(page.reading.count).toBeGreaterThan(1);
    expect(page.sent).toHaveLength(1);
    expect(page.states().map(([id]) => id)).toEqual([WALL]);
    expect(page.list()).toHaveLength(1);
    page.queue.close();
  });
});
