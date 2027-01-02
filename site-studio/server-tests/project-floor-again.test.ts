import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { itemChanges } from "../shared/projectItems";
import { OperationRefusal } from "../server/objects/ObjectBase";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { floorAgain } from "../src/floorAgain.js";
import { withoutPlaces } from "../src/deletedPlaces.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, everyItemIn, objectOf, takeLabels, withItem, withNumbers, withPlaced, withTakenIn } from "../src/sync/itemKinds.js";
import { notSaved } from "../src/sync/saveState.js";
import { refused, SERVER_TIME, settled, uuid } from "./save-queue-helpers";

// A deleted floor added again, and two people who delete at once (version 6 story 2.6, part 5; E06-REQ-61, 62, 67), with
// the queue as the page has it on the project's room itself.

type Obj = any;
const POINTS = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6366 }, { lat: 41.8899, lng: -87.6367 }];
const PLAN = { url: "", name: "Plan", filename: "Plan.png", lat: 41, lng: -87, width: 70, height: 50, rotation: 7, opacity: 0.6, visible: true, locked: false };
const camera = (name: string) => ({ id: uuid(), type: "camera", name, lat: 41.8898, lng: -87.6366, bearing: 180, height: 3, fov: 72, range: 28, lens: 4, sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", capacity: { networked: true, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100 }, provisional: true });

async function onRoom(run: (world: ReturnType<typeof worldIn>) => Promise<void>) {
  const projectId = uuid();
  await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(projectId)), (room) => run(worldIn(room as ProjectRoom, projectId)));
}

function worldIn(room: ProjectRoom, projectId: string) {
  room.clock = { now: () => Date.parse(SERVER_TIME) };
  const scope = { id: uuid(), name: "Initial design", state: "in_progress" as const, startedBy: "account-a", startedByName: "Ann", startedAt: 1_700_000_000_000 };
  const admission = (who: string) => ({
    project: { id: projectId, name: "Made up" }, membership: "editor", lastActivityAt: 1_700_000_000_000, scope,
    actor: { accountId: who, name: who, via: null }, sessionRef: "0123456789abcdef0123456789abcdef",
  });
  const op = (name: string, input: unknown) => room.ops.get(name)!.run(input) as Obj;
  const readRoom = (floor?: string) => op("readProject", { admission: admission("account-a"), floor });
  /** Each operation that was made, by identifier: sent again, it is answered with its first result. */
  const made = new Map<string, Obj>();
  const serve = (who: string, body: Obj): Obj => {
    if (made.has(body.operationId)) return made.get(body.operationId);
    try {
      const { at: _, ...result } = op("changeItems", { admission: admission(who), operationId: body.operationId, requestHash: "0".repeat(64), changes: itemChanges.parse(body.changes) });
      const reply = { status: 200, body: result };
      made.set(body.operationId, reply);
      return reply;
    } catch (error) {
      if (!(error instanceof OperationRefusal)) throw error;
      return refused(error.code as never, error.field ? { field: error.field } : {});
    }
  };
  const change = (changes: unknown[]) => {
    const reply = serve("account-b", { operationId: `${SERVER_TIME.slice(0, 19)}Z.${uuid()}`, changes });
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    return reply.body;
  };
  /** The project whole, as the store holds it. */
  const store = () => {
    const first = readRoom();
    const items = [...first.projectItems, ...first.floor.items, ...first.floors.slice(1).flatMap((floor: Obj) => readRoom(floor.id).floor.items)];
    return { ...first, items };
  };

  /** A page that has every floor. `lose` is how many of its next requests are made and get no answer. */
  function page(who: string) {
    const whole = store();
    const shared = { ...whole, floorsRead: new Set(whole.floors.map((floor: Obj) => floor.id)), id: projectId, name: "Made up", accountId: who, serverTime: SERVER_TIME };
    let project = sharedProjectModel(shared) as Obj;
    let since = shared.sequence as number;
    let rows: Obj[] = [];
    let waits: (() => void)[] = [];
    const taken = new Map();
    const sent: Obj[] = [];
    const state = { lose: 0, offline: false, shown: whole.floors[0].id as string };
    const queue = createItemQueue({
      contents: shared,
      accountId: who,
      mayEdit: () => true,
      isPlaceInUse: (item: string, id: string) => item === "floor" && id === state.shown,
      onStates: (states: Obj[]) => { rows = states; },
      onTakeIn: (items: unknown) => { project = withTakenIn(project, items as never); queue.take(project); },
      onNumbered: (devices: never) => { takeLabels(taken, devices); project = withNumbers(project, devices, [...taken.values()] as never); queue.take(project); },
      onPlaces: ({ removed }: { removed: Obj[] }) => { if (removed.length) { project = withoutPlaces(project, removed as never); queue.take(project); } },
      look: async () => ({}),
      later: (run: () => void) => void waits.push(run),
      ask: async (body: Obj) => {
        if (state.offline) return NO_ANSWER;
        sent.push(body);
        const reply = serve(who, body);
        if (state.lose > 0) { state.lose -= 1; return NO_ANSWER; }
        return reply;
      },
    } as never) as Obj;
    queue.open();
    queue.take(project);
    const settle = async () => { for (let n = 0; n < 40; n += 1) await settled(); };
    return {
      queue,
      sent,
      state,
      settle,
      project: () => project,
      rows: () => notSaved(rows as never),
      async edit(update: (now: Obj) => Obj) { project = update(project); queue.take(project); await settle(); },
      async news() {
        const answer = op("readNews", { admission: admission(who), since });
        since = answer.sequence;
        expect(queue.takeNews(answer.operations)).toBe(true);
        await settle();
      },
      /** What waited for its time is sent again. */
      async pass() { const due = waits; waits = []; for (const run of due) run(); await settle(); },
      /** "Add it again", as App.jsx does it. */
      async again(floorId: string) {
        const ids = new Map<string, string>();
        let floor = "";
        const answer = queue.addAgain(floorId, () => {
          const composed = floorAgain(project, floorId, { newId: (key: string) => ids.get(key) ?? ids.set(key, uuid()).get(key)!, isGone: (of: Obj) => queue.isOnDeleted(of), plan: {}, taken: [...taken.values()] } as never) as Obj;
          floor = composed.floorId;
          project = composed.project;
          queue.take(project);
        });
        await settle();
        expect(answer.refused).toBeUndefined();
        return floor;
      },
      async remove(item: "floor" | "building", id: string) {
        const results: string[] = [];
        queue.deletePlace({ item, id, version: queue.known({ item, id }).version }, {
          onEnd: async (result: Obj) => {
            results.push(result.kind === "refused" ? result.outcome.code : result.kind);
            if (result.kind === "deleted" || result.kind === "already") await queue.placeDeleted({ item, id }, {});
          },
        });
        await settle();
        return results;
      },
    };
  }
  return { change, store, page };
}

/** One of each kind that a floor holds, on the floor `floorId` of the page. */
const furnish = (floorId: string) => (project: Obj) => {
  const [a, b] = [camera("Gate"), camera("Yard")];
  let next = withPlaced(withPlaced(project, floorId, a as never, "C-", []), floorId, b as never, "C-", []) as Obj;
  const add = (item: string, id: string, values: Obj) => { next = withItem(next, { item, id, floorId } as never, objectOf(item as never, id, values as never, undefined as never) as never); };
  add("route", uuid(), { name: "Run", fromDeviceId: a.id, toDeviceId: b.id, via: [], cableType: "cat6", slackPercent: 10 });
  add("note", uuid(), { title: "Pole", notes: "Rusty", anchor: { kind: "device", deviceId: b.id }, measurements: [] });
  add("obstruction", uuid(), { type: "wall", name: "Fence", points: POINTS.slice(0, 2), height: 2, blocksViews: true });
  add("zone", uuid(), { name: "Vault", type: "restricted", targetLevel: null, targetPercent: 80, points: POINTS });
  return { ...next, floors: next.floors.map((floor: Obj) => (floor.id === floorId ? { ...floor, plan: { ...PLAN }, coverageArea: { points: POINTS }, coverageTargetHeight: 1.5 } : floor)) };
};
/** What items of one floor are without their identifiers, each device named by its name. */
function said(items: { item: string; id: string; values: Obj }[]) {
  const names = new Map(items.filter((one) => one.item === "device").map((one) => [one.id, one.values.name]));
  return items.map((one) => `${one.item} ${JSON.stringify(one.values, (_, value) => names.get(value) ?? value)}`).sort();
}
const stored = (items: Obj[], floorId: string) => said(items.filter((item) => item.floorId === floorId)
  .map((item) => ({ item: item.item, id: item.id, values: ITEM_KINDS[item.item as "device"].values(ITEM_KINDS[item.item as "device"].shown(item as never) as never) as Obj })));

describe("a deleted floor is added again (E06-REQ-61, 62; INV-2)", { timeout: 120_000 }, () => {
  it("the store has the new floor with all of it, each under a new identifier, its devices numbered by the server, and nothing under an old one", async () => {
    await onRoom(async ({ change, store, page }) => {
      const ground = store().floors[0];
      const loft = uuid();
      change([{ action: "add", item: "floor", id: loft, buildingId: ground.buildingId, name: "Loft" }]);
      const mine = page("account-a");
      mine.state.shown = loft;
      // Without a connection: everything is done on the floor, and another deletes it, empty in the store.
      mine.state.offline = true;
      await mine.edit(furnish(loft));
      const had = everyItemIn(mine.project() as never).filter((one: Obj) => one.floorId === loft && one.item !== "floor") as Obj[];
      change([{ action: "delete", item: "floor", id: loft, version: 1 }]);
      mine.state.offline = false;
      await mine.news();
      await mine.pass();
      expect(mine.rows().size).toBeGreaterThan(0);
      const again = await mine.again(loft);
      const now = store();
      expect(now.floors.map((floor: Obj) => [floor.id, floor.name.value])).toEqual([[ground.id, "Ground floor"], [again, "Loft"]]);
      expect(mine.rows().size).toBe(0);
      const items = now.items.filter((item: Obj) => item.floorId === again);
      expect(items.map((item: Obj) => item.item).sort()).toEqual(["analysis", "device", "device", "note", "obstruction", "placement", "route", "zone"]);
      for (const one of had) if (one.item !== "placement" && one.item !== "analysis") expect(JSON.stringify(now.items)).not.toContain(one.id);
      expect(JSON.stringify(now.items)).not.toContain(loft);
      const devices = items.filter((item: Obj) => item.item === "device");
      expect(devices.map((item: Obj) => item.values.label).sort()).toEqual(["C-01", "C-02"]);
      const route = items.find((item: Obj) => item.item === "route");
      expect([route.values.fromDeviceId, route.values.toDeviceId]).toEqual(devices.map((item: Obj) => item.id));
      expect(items.find((item: Obj) => item.item === "placement").values.rotation).toBe(7);
      expect(items.find((item: Obj) => item.item === "analysis").values.targetHeight).toBe(1.5);
      // Each value as the page had it.
      expect(stored(now.items, again)).toEqual(said(had.map((one) => ({ item: one.item, id: one.id, values: ITEM_KINDS[one.item as "device"].values(one.object) as Obj }))));
    });
  });

  it("with its building deleted too, into a new building of that name; a second floor of it into the same one", async () => {
    await onRoom(async ({ change, store, page }) => {
      const [annexe, loft, cellar] = [uuid(), uuid(), uuid()];
      change([{ action: "add", item: "building", id: annexe, name: "Annexe", floor: { id: loft, name: "Loft" } }]);
      change([{ action: "add", item: "floor", id: cellar, buildingId: annexe, name: "Cellar" }]);
      const mine = page("account-a");
      mine.state.shown = loft;
      mine.state.offline = true;
      await mine.edit(furnish(loft));
      await mine.edit(furnish(cellar));
      change([{ action: "delete", item: "floor", id: loft, version: 1 }, { action: "delete", item: "floor", id: cellar, version: 1 }, { action: "delete", item: "building", id: annexe, version: 1 }]);
      mine.state.offline = false;
      await mine.news();
      await mine.pass();
      const first = await mine.again(loft);
      const second = await mine.again(cellar);
      const now = store();
      expect(now.buildings.map((building: Obj) => building.name.value)).toEqual([now.buildings[0].name.value, "Annexe"]);
      const building = now.buildings[1].id;
      expect(building).not.toBe(annexe);
      expect(now.floors.slice(1).map((floor: Obj) => [floor.id, floor.name.value, floor.buildingId])).toEqual([[first, "Loft", building], [second, "Cellar", building]]);
      expect([stored(now.items, first).length, stored(now.items, second).length, mine.rows().size]).toEqual([8, 8, 0]);
    });
  });
});

describe("two people delete at the same time (E06-REQ-67)", { timeout: 120_000 }, () => {
  for (const lost of ["neither", "the first", "the second", "both"] as const) {
    for (const order of [[0, 1], [1, 0]]) {
      for (const what of ["one floor", "each one of the last two floors"] as const) {
        it(`${what}, ${order[0] === 0 ? "the first" : "the second"} person first, the answer of ${lost} lost: a floor is left, and each page is told of its own`, async () => {
          await onRoom(async ({ change, store, page }) => {
            const ground = store().floors[0];
            const loft = uuid();
            change([{ action: "add", item: "floor", id: loft, buildingId: ground.buildingId, name: "Loft" }]);
            const pages = [page("account-a"), page("account-b")];
            const targets = what === "one floor" ? [loft, loft] : [ground.id, loft];
            const ends: string[][] = [[], []];
            for (const at of order) {
              if (lost === "both" || lost === (at === 0 ? "the first" : "the second")) pages[at]!.state.lose = 1;
              ends[at] = await pages[at]!.remove("floor", targets[at]!);
            }
            // Those without an answer send the same again.
            for (const at of order) await pages[at]!.pass();
            const [one, two] = order as [number, number];
            expect(ends[one]).toEqual(["deleted"]);
            expect(ends[two]).toEqual([what === "one floor" ? "already" : "item_last"]);
            expect(store().floors.map((floor: Obj) => floor.id)).toEqual([what === "one floor" ? ground.id : targets[two]]);
          });
        });
      }
    }
  }
});
