import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { itemChanges } from "../shared/projectItems";
import { OperationRefusal } from "../server/objects/ObjectBase";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel, withAdded } from "../src/projects/sharedProject.js";
import { withoutPlaces } from "../src/deletedPlaces.js";
import { withItem, withTakenIn } from "../src/sync/itemKinds.js";
import { notSaved } from "../src/sync/saveState.js";
import { refused, SERVER_TIME, uuid } from "./save-queue-helpers";

// Every order of six steps of two people on two floors (version 6 story 2.6, part 3; INV-3, INV-4; E06-REQ-36, 37, 42
// to 47): add a wall, delete it, delete the floor, add a floor, delete the building, ask for news. Each order is run with
// each way of giving the six steps to the two people, with the queue as the page has it on the project's room itself. A
// request is answered at once; a page hears of the other's changes only when it asks. The first person's page shows the
// ground floor, the second's the floor that is deleted. At the end the store, both pages and the log are compared.

type Obj = any;
const STEPS = ["wall", "unwall", "floor", "addFloor", "building", "news"] as const;
type Step = (typeof STEPS)[number];
const orders = (left: readonly Step[]): Step[][] => (left.length ? left.flatMap((step) => orders(left.filter((each) => each !== step)).map((rest) => [step, ...rest])) : [[]]);
const settled = () => new Promise((resolve) => setImmediate(resolve));
const POINTS = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6366 }];

const tally: Record<string, number> = {};
const count = (what: string) => { tally[what] = (tally[what] ?? 0) + 1; };

async function run(room: ProjectRoom, state: DurableObjectState, projectId: string, order: Step[], mask: number) {
  const said = `${order.join(" ")}, people ${mask.toString(2).padStart(6, "0")}`;
  room.clock = { now: () => Date.parse(SERVER_TIME) };
  const scope = { id: uuid(), name: "Initial design", state: "in_progress" as const, startedBy: "account-a", startedByName: "Ann", startedAt: 1_700_000_000_000 };
  const admission = (who: string) => ({
    project: { id: projectId, name: "Made up" }, membership: "editor", lastActivityAt: 1_700_000_000_000, scope,
    actor: { accountId: who, name: who, via: null }, sessionRef: "0123456789abcdef0123456789abcdef",
  });
  const op = (name: string, input: unknown) => room.ops.get(name)!.run(input) as Obj;
  const readRoom = (floor?: string) => op("readProject", { admission: admission("account-a"), floor });
  const change = (who: string, changes: unknown[]) => {
    const operationId = `${SERVER_TIME.slice(0, 19)}Z.${uuid()}`;
    try {
      const { at: _, ...made } = op("changeItems", { admission: admission(who), operationId, requestHash: "0".repeat(64), changes: itemChanges.parse(changes) });
      return { status: 200, body: made };
    } catch (error) {
      if (!(error instanceof OperationRefusal)) throw error;
      count(`refused ${error.code}`);
      return refused(error.code as never, error.field ? { field: error.field } : {});
    }
  };
  const first = readRoom();
  const ground = first.floors[0].id as string;
  const [annexe, loft] = [uuid(), uuid()];
  change("account-a", [{ action: "add", item: "building", id: annexe, name: "Annexe", floor: { id: loft, name: "Loft" } }]);
  const opened = () => {
    const one = readRoom(), other = readRoom(loft);
    return { ...one, items: [...one.projectItems, ...one.floor.items, ...other.floor.items], floorsRead: new Set([ground, loft]), id: projectId, name: "Made up", serverTime: SERVER_TIME };
  };

  /** Each wall a person added, by identifier, with whether they took it away again. */
  const walls = new Map<string, { who: number; isTakenAway: boolean }>();
  function page(index: number) {
    const who = ["account-a", "account-b"][index]!;
    const shared = { ...opened(), accountId: who };
    let project = sharedProjectModel(shared) as Obj;
    let shown = index === 0 ? ground : loft;
    let since = shared.sequence as number;
    let rows: Obj[] = [];
    const queue = createItemQueue({
      contents: shared,
      accountId: who,
      mayEdit: () => true,
      isPlaceInUse: (item: string, id: string) => item === "floor" && id === shown,
      onStates: (states: Obj[]) => { rows = states; },
      onTakeIn: (items: unknown) => { project = withTakenIn(project, items as never); queue.take(project); },
      onPlaces: ({ removed }: { removed: Obj[] }) => { if (removed.length) { project = withoutPlaces(project, removed as never); queue.take(project); } },
      look: async () => ({}),
      later: () => {},
      ask: async (body: Obj) => change(who, body.changes),
    } as never) as Obj;
    queue.open();
    queue.take(project);
    const has = (id: string) => (project.floors as Obj[]).some((floor) => floor.id === id);
    const edit = async (next: Obj) => { project = next; queue.take(project); for (let n = 0; n < 4; n += 1) await settled(); };
    return {
      who,
      has,
      queue,
      rows: () => notSaved(rows as never),
      project: () => project,
      shown: () => shown,
      async wall() {
        if (!has(loft)) return;
        const id = uuid();
        walls.set(id, { who: index, isTakenAway: false });
        await edit(withItem(project, { item: "obstruction", id, floorId: loft }, { id, name: "Wall", kind: "wall", points: POINTS, height: 3, enabled: true } as never));
      },
      async unwall() {
        const mine = (project.floors as Obj[]).find((floor) => floor.id === loft)?.barriers ?? [];
        if (!mine.length) return;
        const { id } = mine[0];
        const made = walls.get(id);
        if (made) made.isTakenAway = true;
        await edit(withItem(project, { item: "obstruction", id, floorId: loft }, null));
      },
      async addFloor() {
        if (!(project.buildings as Obj[]).some((building) => building.id === annexe)) return;
        const id = uuid();
        await edit(withAdded(project, { item: "floor", id, buildingId: annexe, floorId: id, name: `Cellar ${index}` }, { url: "", name: "", filename: "", lat: 41, lng: -87, width: 70, height: 50, rotation: 0, opacity: 0.6, visible: false, locked: false } as never));
      },
      async news() {
        const answer = op("readNews", { admission: admission(who), since });
        since = answer.sequence;
        expect(queue.takeNews(answer.operations)).toBe(true);
        for (let n = 0; n < 4; n += 1) await settled();
      },
      async show(id: string) { shown = id; queue.judgeNews(); for (let n = 0; n < 4; n += 1) await settled(); },
    };
  }
  const pages = [page(0), page(1)];
  for (const [at, step] of order.entries()) {
    const index = (mask >> at) & 1;
    const who = pages[index]!;
    if (step === "floor" || step === "building") {
      // As a program asks it: the version that the store holds.
      const held = (step === "floor" ? readRoom().floors : readRoom().buildings).find((one: Obj) => one.id === (step === "floor" ? loft : annexe));
      if (held) change(who.who, [{ action: "delete", item: step, id: held.id, version: held.version }]);
    } else await who[step]();
  }
  for (const one of pages) await one.news();
  for (const one of pages) await one.news();

  const store = readRoom();
  const items = new Map<string, Obj>();
  for (const floor of store.floors as Obj[]) for (const each of readRoom(floor.id).floor.items) items.set(each.id, each);
  const storeFloors = new Set((store.floors as Obj[]).map((floor) => floor.id));

  // The log: no floor went that held a wall, and no building that had a floor.
  const held = new Map<string, string>();
  const floors = new Map<string, string>([[ground, ""], [loft, annexe]]);
  for (const { changes } of state.storage.sql.exec<{ changes: string }>(`SELECT changes FROM ${CHANGE_LOG_TABLE} ORDER BY id`).toArray()) {
    for (const { item, before, after } of JSON.parse(changes) as Obj[]) {
      if (item === "obstruction") { if (after) held.set(after.id, after.floorId); else held.delete(before.id); }
      if (item === "floor") {
        if (after) floors.set(after.id, after.buildingId);
        else {
          expect([...held.values()].includes(before.id), `${said}: a floor was deleted with a wall on it`).toBe(false);
          floors.delete(before.id);
          count("floor deleted");
        }
      }
      if (item === "building" && !after) {
        expect([...floors.values()].includes(before.id), `${said}: a building was deleted with a floor`).toBe(false);
        count("building deleted");
      }
    }
  }
  expect([...items.keys()].sort(), `${said}: the store and its log`).toEqual([...held.keys()].sort());

  const compare = (one: ReturnType<typeof page>) => {
    const onPage = (one.project().floors as Obj[]).flatMap((floor) => floor.barriers.map((wall: Obj) => ({ id: wall.id, floor: floor.id })));
    const listed = new Set([...one.rows().values()].map((row: Obj) => row.id));
    // Every wall of the store's is on the page, and every wall on the page is the store's or listed.
    for (const id of items.keys()) expect(onPage.some((wall) => wall.id === id) || listed.has(id), `${said}: ${one.who} lacks a wall of the store's`).toBe(true);
    for (const wall of onPage) expect(items.has(wall.id) || listed.has(wall.id), `${said}: ${one.who} has a wall that is nowhere and not listed`).toBe(true);
    for (const id of storeFloors) expect(one.has(id as string), `${said}: ${one.who} lacks a floor`).toBe(true);
    // A wall that this person added, did not take away and the store lacks is not lost: it is listed and on the page.
    for (const [id, made] of walls) {
      if (pages[made.who] !== one || made.isTakenAway || items.has(id)) continue;
      // One that the store never had is the person's alone: listed and on the page. One that was saved, another deleted.
      if (!wasSaved(id)) expect([listed.has(id), onPage.some((wall) => wall.id === id)], `${said}: ${one.who} lost a wall`).toEqual([true, true]);
    }
    for (const floor of one.project().floors as Obj[]) {
      if (storeFloors.has(floor.id)) continue;
      const isNeeded = one.shown() === floor.id || [...one.rows().values()].some((row: Obj) => row.floorId === floor.id || (row.item === "floor" && (floor.buildingId === annexe)));
      expect(isNeeded, `${said}: ${one.who} keeps a floor that nothing needs`).toBe(true);
    }
  };
  const saved = new Set<string>();
  for (const { changes } of state.storage.sql.exec<{ changes: string }>(`SELECT changes FROM ${CHANGE_LOG_TABLE}`).toArray()) for (const { item, after } of JSON.parse(changes) as Obj[]) if (item === "obstruction" && after) saved.add(after.id);
  const wasSaved = (id: string) => saved.has(id);
  for (const one of pages) compare(one);
  // The second person looks at the ground floor: a deleted floor with nothing unsaved goes.
  await pages[1]!.show(ground);
  for (const one of pages) {
    compare(one);
    for (const floor of one.project().floors as Obj[]) {
      if (storeFloors.has(floor.id)) continue;
      expect([...one.rows().values()].length, `${said}: ${one.who} keeps a floor with nothing unsaved`).toBeGreaterThan(0);
      count("a deleted floor kept for unsaved work");
    }
    one.queue.close();
  }
}

describe("every order of six steps of two people on two floors", () => {
  it("keeps the store, both pages and the log in step, whoever takes which step", async () => {
    const all = orders(STEPS);
    expect(all).toHaveLength(720);
    let runs = 0;
    // 64 ways to give six steps to two people; each order takes eight of them, so that every way is run with 90 orders.
    for (const [number, order] of all.entries()) {
      for (let n = 0; n < 8; n += 1) {
        const id = uuid();
        const mask = (number * 8 + n) % 64;
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room, state) => run(room as ProjectRoom, state, id, order, mask));
        runs += 1;
      }
    }
    console.log(JSON.stringify({ runs, ...tally }));
    expect(runs).toBe(5760);
    for (const [what, least] of [["floor deleted", 1000], ["building deleted", 500], ["refused item_not_empty", 500], ["refused item_not_found", 100], ["a deleted floor kept for unsaved work", 50]] as const) {
      expect(tally[what] ?? 0, what).toBeGreaterThanOrEqual(least);
    }
  }, 900_000);
});
