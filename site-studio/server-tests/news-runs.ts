import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import { itemChanges } from "../shared/projectItems";
import { OperationRefusal } from "../server/objects/ObjectBase";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createNewsChecks } from "../src/projects/newsChecks.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { readFloors } from "../src/projects/projectsClient.js";
import { nameRemoved, sharedProjectModel, withAdded, withLoaded, withName, withoutCounts } from "../src/projects/sharedProject.js";
import { rowsOn, withoutPlaces } from "../src/deletedPlaces.js";
import { floorAfter, isUnfinished } from "../src/placeDeletion.js";
import { floorAgain } from "../src/floorAgain.js";
import { floorsNotLoaded, isLoaded } from "../src/floorLoaded.js";
import { comparison, heldChoices } from "../src/sync/conflict.js";
import { ITEM_KINDS, everyItemIn, objectOf, takeLabels, withItem, withNumbers, withPlaced, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { CONFLICT, itemKey, notSaved, SAVING } from "../src/sync/saveState.js";
import { refused, settled, SERVER_TIME, uuid } from "./save-queue-helpers";

// Others' changes at random (version 6 story 2.4, story 2; INV-1 to INV-3; E04-REQ-15 to 28), run by the two files
// project-news-random*.test.ts, each with half of the seeds so that they can run beside each other: two people with the queue
// as the page has it, and an agent, on the project's room itself (`readProject`, `readNews`, `changeItems`), for every
// kind of item. They add, change, delete and rename; begin an edit and drop or finish it; replies are lost, late or never
// arrive and arrive later; checks are lost, late, cut into parts, taken twice; a page is hidden for a while; a role is
// taken and given. The page takes in what a colleague saved at once, as App.jsx does; an edit, a device's number and a
// deletion put back may wait for its next drawing. Readings may be older than the checks, and requests refused for their
// age. The same seed makes the same run: identifiers come from it too.
//
// A person also begins settings that are not there yet, and the agent acts more often on what a person is at: an item not
// saved, and the floor added last, on which it draws too.
//
// What is checked: an item neither listed nor at work is as the page was last told of it; what the queue answers of the
// store is never older than that, and what a check said stands beside a listed item alone; no identifier known to be
// deleted is added again; the page is never asked to draw inside a call of its own; no version is written over that the
// person's page did not show; nothing is sent of an item the person
// did not edit, and no deletion of one that they did not delete; no edit is gone: its value reached the store, or is on the
// page, or its deletion is listed; what the queue answers of the store (`known`, `theirs`) was so at some version; and at
// the end, with everything answered and nothing begun, each page shows each item as the store holds it or lists it, what it
// lists was edited there and keeps something of the person's that the store does not have, `known` answers the store's
// present, and none is being saved for ever.
//
// With `chooses` (version 6 story 2.5, story 3; project-conflict-random.test.ts) the person also opens the comparison of an
// item in conflict, looks at it again, and presses one of its buttons, at random moments, also on what was drawn some steps
// before. Checked besides: no value is sent that the person did not choose or edit since they chose; no change goes on
// another version than the one compared; a press that is taken was for the values shown, and the page then has the saved
// ones with the chosen own ones over them, so that nothing that only the other changed is taken back; and at the end every
// conflict has its saved version, can be ended, and is.
//
// With `floors` (version 6 story 2.6, part 2; project-floors-random.test.ts) the project has four floors with items of
// most kinds, each page opens with the first floor alone, and its checks and readings of floors are the line that the page
// has (projects/newsChecks.js): floors are chosen and given up, windows that need every floor are opened and closed, the
// page is hidden, covered and back, and the agent adds, changes and deletes on the floors that a page has not loaded.
// Checked besides: no item on a floor that the store does not have it on; a floor that is not loaded has no list; a floor
// that is taken in has just what its reading held; no request of an item on a floor not loaded; each accepted change is
// judged value by value: what it replaces was shown to that person or was their own; and at the end, with every floor
// opened, both pages are as the store.

// With `deletes` besides (version 6 story 2.6, part 3; project-place-deletion-random.test.ts) floors and buildings are
// deleted, by either person's account through the route and by the agent, empty ones and ones that hold something, also
// with their last items in the same operation, and twice over. Each page has a floor that it shows and now and then a
// name's form open, and the person lets all unsaved work of a deleted place go. Checked besides: no floor is deleted that
// held anything, nor a building that had a floor; a page takes off no floor that it shows, has something begun on or lists
// something of; nothing is sent for a place that the queue knows to be deleted; and at the end no deleted floor is left on
// a page that does not show it and lists nothing on it. These runs choose in comparisons too (`chooses`), on deleted
// places among others, and after each step no floor and no building has left a page but by `onPlaces`, or by the
// person's own Remove of one that is not saved. Some new floors and buildings share a name, a new floor may be renamed
// before it is saved, and nothing that was let go is sent again unless it is edited again. So that a deletion is also
// learned from a reading, a new name's reply is lost more often, its repeat is too old, and a page may read before it
// hears of the deletion.
//
// With `own` besides (part 4) a person also deletes a floor or a building of their page, as App.jsx and placeDeletion.js
// do it: its request is sent, answered, lost or late as any other, and the page keeps the place until the answer. These
// are runs of their own, so that the draws of the others stay as they were. More new floors there are refused for their
// name, and the floor that has it is then deleted, so that the name is freed.

const tally: Record<string, number> = {};
const count = (what: string, by = 1) => { tally[what] = (tally[what] ?? 0) + by; };

// Each cell of the table that the queue asks of (sync/intake.js) is counted as it is met.
vi.mock("../src/sync/intake.js", async (original) => {
  const intake = await original<{ judge: (state: Record<string, boolean>) => string }>();
  return {
    ...intake,
    judge(state: Record<string, boolean>) {
      const what = intake.judge(state);
      const row = !state.isKnown ? (state.isInUse ? "not known, in use" : "not known") : state.isGone ? "gone" : !state.isNewer ? "not newer" : state.isBusy ? "busy" : state.isAddition ? "own addition" : state.isOpen ? "no answer" : state.isEdited ? "edited" : state.isInUse ? "in use" : "clean";
      count(`cell ${row}: ${state.isDeletion ? "deleted" : "changed"} -> ${what}`);
      return what;
    },
  };
});

const STEPS = 130;
/** The longer runs of the floors: readings and presses take steps of their own. */
const FLOOR_STEPS = 220;

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

type Obj = Record<string, any>;
type Ref = { item: string; id: string; floorId: string | null };
const kindOf = (item: string) => (ITEM_KINDS as any)[item];
const valuesOf = (item: string, object: Obj): Obj => JSON.parse(JSON.stringify(kindOf(item).values(object)));
const text = (value: unknown) => JSON.stringify(value, (_, inner) => (inner && typeof inner === "object" && !Array.isArray(inner) ? Object.fromEntries(Object.entries(inner).sort()) : inner));
const has = (values: Obj | null, fields: Obj) => values !== null && Object.entries(fields).every(([name, value]) => text(values[name]) === text(value));
const POINT = (n: number) => ({ lat: 41.88 + n / 10000, lng: -87.63 });
const LINE = (n: number) => [POINT(n), POINT(n + 1)];
const RING = (n: number) => [POINT(n), { lat: 41.88 + n / 10000, lng: -87.64 }, { lat: 41.89, lng: -87.64 }];

/** The values of a new item of each kind, and a change of one, over few values, so that two often set the same. */
const make = (pick: <T>(of: T[]) => T, devices: string[]) => ({
  obstruction: () => ({ type: "wall", name: pick(["A", "B"]), points: LINE(pick([1, 2])), height: pick([2, 3, 4]), blocksViews: true }),
  device: () => ({ type: "camera", name: pick(["A", "B"]), ...POINT(pick([1, 2, 3])), bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 16 / 9, tilt: 0, targetHeight: 0, imageWidth: 1920 }),
  route: () => (devices.length < 2 ? null : { name: pick(["A", "B"]), fromDeviceId: devices[0], toDeviceId: devices[1], via: [], cableType: "cat6", slackPercent: pick([10, 20]) }),
  zone: () => ({ name: pick(["A", "B"]), type: "other", targetLevel: null, targetPercent: pick([80, 90]), points: RING(pick([1, 2])) }),
  note: () => ({ title: pick(["A", "B"]), notes: "", measurements: [], anchor: { kind: "point", ...POINT(1) } }),
  analysis: () => ({ area: null, targetHeight: pick([0, 1]) }),
  placement: () => ({ ...POINT(1), width: 140, height: 105, rotation: pick([0, 10]), opacity: 0.6, visible: true, locked: false, name: "Plan", filename: "plan.png", sourcePdf: null }),
  capacity: () => ({ retentionDays: pick([20, 30]) }),
});
// Mostly a value that nothing else has, so that an edit that is gone is seen; else one of few, so that two set the same.
let serial = 0;
const unique = () => (serial += 1);
const CHANGES: Record<string, ((pick: <T>(of: T[]) => T) => Obj)[]> = {
  obstruction: [(pick) => ({ height: pick([2, 3, 4, 2 + (unique() % 997) / 1000]) }), (pick) => ({ name: pick(["A", "B", `w${unique()}`]) })],
  device: [(pick) => ({ height: pick([2, 3, 4, 2 + (unique() % 997) / 1000]) }), (pick) => ({ name: pick(["A", "B", `d${unique()}`]) })],
  route: [(pick) => ({ slackPercent: pick([10, 20, (unique() % 997) / 100]) }), (pick) => ({ name: pick(["A", "B", `r${unique()}`]) })],
  zone: [(pick) => ({ targetPercent: pick([70, 80, 40 + (unique() % 997) / 100]) }), (pick) => ({ name: pick(["A", "B", `z${unique()}`]) })],
  note: [(pick) => ({ title: pick(["A", "B", `n${unique()}`]) }), (pick) => ({ notes: pick(["", "x", `y${unique()}`]) })],
  analysis: [(pick) => ({ targetHeight: pick([0, 1, (unique() % 997) / 1000]) })],
  placement: [(pick) => ({ rotation: pick([0, 10, (unique() % 997) / 10]) }), (pick) => ({ opacity: pick([0.4, 0.6, (unique() % 997) / 1000]) })],
  capacity: [(pick) => ({ retentionDays: pick([20, 30, 1 + (unique() % 360)]) })],
};
const DELETABLE = ["obstruction", "route", "zone"];
const SAVED = ["obstruction", "device", "route", "zone", "note", "analysis", "placement", "capacity"];

/** Identifiers from the seed, of the form the server takes, apart from the run's own draws. */
function seedIdentifiers(seed: number) {
  const next = randomFrom(seed ^ 0x5eed5eed);
  const hex = (of: number) => Array.from({ length: of }, () => Math.floor(next() * 16).toString(16)).join("");
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`);
}

async function run(seed: number, room: ProjectRoom, projectId: string, chooses = false, floors = false, deletes = false, own_ = false, again_ = false) {
  serial = 0;
  const random = randomFrom(seed);
  const pick = <T>(of: T[]) => of[Math.floor(random() * of.length)]!;
  const chance = (of: number) => random() < of;
  const log: string[] = [];
  const said = (what: string) => `seed ${seed}: ${what}\n${log.slice(-60).join("\n")}`;
  room.clock = { now: () => Date.parse(SERVER_TIME) };
  const scope = { id: uuid(), name: "Initial design", state: "in_progress" as const, startedBy: "account-a", startedByName: "Ann", startedAt: 1_700_000_000_000 };
  const admission = (who: string, membership = "editor") => ({
    project: { id: projectId, name: "Made up" }, membership, lastActivityAt: 1_700_000_000_000, scope,
    actor: who === "agent" ? { accountId: "account-a", name: "Ann", via: { tokenId: "token-1", tokenName: "Bot" } } : { accountId: who, name: who, via: null },
    sessionRef: who === "agent" ? null : "0123456789abcdef0123456789abcdef",
  });
  const op = (name: string, input: unknown) => room.ops.get(name)!.run(input) as any;
  /** One reading, of the floor `floor` or of the first. */
  const readRoom = (floor?: string) => op("readProject", { admission: admission("account-a"), floor });
  /** Everything the store holds: the first reading, and one of each other floor. */
  const contents = () => {
    const first = readRoom();
    const items = [...first.projectItems, ...first.floor.items, ...first.floors.slice(1).flatMap((floor: Obj) => readRoom(floor.id).floor.items)];
    return { ...first, items };
  };

  /** Every version each item has had in the store, `values` null for its deletion, and who made it. */
  const history = new Map<string, { version: number; values: Obj | null; by: string }[]>();
  /** The floor of each item that stands on one, and how often something on each floor was added, changed or deleted. */
  const floorOf = new Map<string, string>();
  const changesOn = new Map<string, number>();
  const changed = (floor: string | undefined) => { if (floor) changesOn.set(floor, (changesOn.get(floor) ?? 0) + 1); };
  const nameValues = (item: string, one: Obj) => (item === "building" ? { name: one.name.value } : { name: one.name.value, buildingId: one.buildingId });
  const record = (made: { buildings: Obj[]; floors: Obj[]; items: Obj[]; deleted: Obj[] }, by: string) => {
    const add = (key: string, entry: { version: number; values: Obj | null; by: string }) => history.set(key, [...(history.get(key) ?? []), entry]);
    for (const item of ["building", "floor"]) for (const one of made[`${item}s` as "floors"]) add(`${item} ${one.id}`, { version: one.version!, values: nameValues(item, one), by });
    for (const one of made.items) {
      add(itemKey(one as never), { version: one.version, values: valuesOf(one.item, kindOf(one.item).shown(one)), by });
      if (one.floorId) floorOf.set(itemKey(one as never), one.floorId);
      changed(one.floorId);
    }
    // Judged in a list: a throw here would be taken for a lost reply.
    const isThere = (key: string) => history.get(key)!.at(-1)!.values !== null;
    for (const one of made.deleted) {
      if (one.item === "floor") {
        const held = [...floorOf].filter(([key, floor]) => floor === one.id && !/^(placement|analysis) /.test(key) && isThere(key) && !made.deleted.some((each) => itemKey(each as never) === key));
        if (held.length) storeWrong.push(`floor ${one.id} was deleted holding ${held.map(([key]) => key).join(", ")}`);
        count("floor deleted");
      }
      if (one.item === "building") {
        const held = [...history].filter(([key, all]) => key.startsWith("floor ") && all.at(-1)!.values?.buildingId === one.id && !made.deleted.some((each) => itemKey(each as never) === key));
        if (held.length) storeWrong.push(`building ${one.id} was deleted with floors`);
        count("building deleted");
      }
    }
    for (const one of made.deleted) {
      add(itemKey(one as never), { version: history.get(itemKey(one as never))!.at(-1)!.version, values: null, by });
      changed(floorOf.get(itemKey(one as never)));
    }
  };
  const storeWrong: string[] = [];
  /** Whether the store has deleted the floor or building of the key. */
  const isDeletedPlace = (key: string) => /^(floor|building) /.test(key) && history.get(key)?.at(-1)?.values === null;
  /** Whether the key is of a deleted floor or building, or of a setting that went with its floor: a page may still have it. */
  const isLeftOfDeleted = (key: string) => isDeletedPlace(key) || (/^(placement|analysis) /.test(key) && isDeletedPlace(`floor ${key.split(" ")[1]}`));
  /** What each page has shown of each value, so that a change is judged by what it replaces. */
  const seen = new Map<string, Set<string>>();
  /** The mix of the runs that count a refused name going again (`expectOwnDeletions`). */
  const freesNames = own_ && !again_;
  /** Whether what `who` replaced in the store, value by value, was shown to them or was their own. */
  const judge = (who: string, made: Obj) => {
    for (const one of [...made.items, ...made.buildings.map((each: Obj) => ({ ...each, item: "building" })), ...made.floors.map((each: Obj) => ({ ...each, item: "floor" }))]) {
      const key = itemKey(one as never);
      const all = history.get(key)!;
      const [before, now] = [all.at(-2), all.at(-1)!];
      if (!before?.values || !now.values) continue;
      for (const [name, value] of Object.entries(before.values)) {
        if (text(now.values[name]) === text(value)) continue;
        const own = all.slice(0, -1).some((each) => each.by === who && each.values !== null && text(each.values[name]) === text(value));
        if (own || seen.get(who)!.has(`${key}|${name}|${text(value)}`)) count("value replaced that was seen or own");
        else seen.get(who)!.add(`unseen ${key}|${name}|${text(value)} by ${before.by}`);
      }
    }
  };
  const operations = new Map<string, string>();
  /** What the room answers a request of `who`'s, as the route has it. */
  async function serve(who: string, body: Obj, membership: string) {
    if (membership !== "editor") return refused("access_changed");
    const changes = itemChanges.safeParse(body.changes);
    if (!changes.success) return refused("invalid_input", { field: changes.error.issues[0]!.path.join(".") });
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(body)));
    const requestHash = [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    try {
      const { at: _, ...made } = op("changeItems", { admission: admission(who), operationId: body.operationId, requestHash, changes: changes.data });
      if (!operations.has(body.operationId)) {
        operations.set(body.operationId, who);
        record(made, who);
        if (floors && seen.has(who)) judge(who, made);
      }
      return { status: 200, body: made };
    } catch (error) {
      if (error instanceof OperationRefusal) return refused(error.code as never, error.field ? { field: error.field } : {});
      throw error;
    }
  }
  const agent = async (changes: unknown[]) => serve("agent", { operationId: `${SERVER_TIME.slice(0, 19)}Z.${uuid()}`, changes }, "editor");

  // The set-up: items of most kinds, so that others of the only-one kinds are left to add.
  const first = contents();
  const floorId = first.floors[0].id as string;
  const [cameraA, cameraB, wallA, wallB, route, zone, note] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
  const newOf = make(pick, [cameraA, cameraB]) as Record<string, () => Obj>;
  for (const [item, id] of [["device", cameraA], ["device", cameraB], ["obstruction", wallA], ["obstruction", wallB], ["route", route], ["zone", zone], ["note", note]] as const) {
    const reply = await agent([{ action: "add", item, id, floorId, values: valuesOf(item, objectOf(item, id, newOf[item]!() as never, undefined as never) as Obj) }]);
    expect(reply.status, said(`set-up ${item} ${JSON.stringify(reply.body)}`)).toBe(200);
  }
  record({ buildings: first.buildings, floors: first.floors, items: [], deleted: [] }, "init");
  const ids = [cameraA, cameraB, wallA, wallB, route, zone, note];
  /** Three more floors, each with two cameras, a wall, a route, a zone and a note. */
  for (let n = 2; floors && n <= 4; n += 1) {
    const id = uuid(), [one, two, wall_, route_, zone_, note_] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
    const added = await agent([{ action: "add", item: "floor", id, buildingId: first.buildings[0].id, name: `Level ${n}` }]);
    expect(added.status, said(`set-up floor ${JSON.stringify(added.body)}`)).toBe(200);
    const of = make(pick, [one, two]) as Record<string, () => Obj>;
    for (const [item, itemId] of [["device", one], ["device", two], ["obstruction", wall_], ["route", route_], ["zone", zone_], ["note", note_]] as const) {
      const reply = await agent([{ action: "add", item, id: itemId, floorId: id, values: valuesOf(item, objectOf(item, itemId, of[item]!() as never, undefined as never) as Obj) }]);
      expect(reply.status, said(`set-up ${item} ${JSON.stringify(reply.body)}`)).toBe(200);
      ids.push(itemId);
    }
  }
  expect((contents().items as Obj[]).map((one) => one.id).sort(), said("the store holds what the set-up adds")).toEqual(ids.sort());
  /** The floors that a page may have yet to read: any other comes to it by news, whole, and is loaded from the start. */
  const setUp = new Set((contents().floors as Obj[]).map((floor) => floor.id));

  function page(who: string) {
    // With floors, as the page opens: the first floor's content alone, with the number of devices on each.
    const whole_ = contents();
    const one_ = readRoom();
    const opened = floors ? { ...one_, items: [...one_.projectItems, ...one_.floor.items], floorsRead: new Set([one_.floor.floorId]) } : whole_;
    const shared = { ...opened, id: projectId, name: "Made up", serverTime: SERVER_TIME, accountId: who };
    let project = sharedProjectModel(shared) as unknown as Obj;
    let role = "editor", mayEdit = true, since = opened.sequence as number, isHidden = false;
    /** What the page has set and not drawn yet, in order; its requests, readings, check, and waits. */
    let renders: ((now: Obj) => Obj)[] = [];
    const sent: { body: Obj; reply?: unknown; answer: (reply: unknown) => Promise<void> }[] = [];
    const late: { body: Obj }[] = [];
    /** The readings of one floor each that are out: a reading of the queue's is one of each floor it wants. */
    let readings: { floor?: string; resolve: (value: unknown) => void }[] = [];
    let check: { operations: Obj[]; sequence: number; role: string; isMore: boolean; of?: AbortSignal } | null = null;
    /** The operations of the parts read of an answer whose last part has not been taken (newsChecks.js, story 2.27). */
    let parts: Obj[] = [];
    let putOff: (() => void)[] = [];
    let rows: Obj[] = [];
    /** What has been begun, each with the values that the page showed then. */
    const inUse = new Map<string, string | null>();
    /** The readings of the server's time that a request waits for, and the answers taken in before. */
    let clocks: ((value: unknown) => void)[] = [];
    const past: Obj[][] = [];
    let checks = 0;
    const taken = new Map();
    /** The floor that the page shows, the building or floor whose name's form is open, and the deleted ones it was told of. */
    let shownFloor = opened.floors[0].id as string;
    let form: { item: string; id: string } | null = null;
    const requested = new Set<string>();
    let places: Obj[] = [];
    /** The buildings and floors that the page had at the last step, and those that it was told to take off or removed itself. */
    let had: string[] = [];
    const mayLeave = new Set<string>();
    const floorOnPage = (key: string) => {
      const [item, id] = key.split(" ") as [string, string];
      return item === "floor" || item === "analysis" || item === "placement" ? id : floorOf.get(key) ?? (everyItemIn(project as never) as unknown as Ref[]).find((one) => itemKey(one as never) === key)?.floorId;
    };
    /** The person's own deletion that is not over: the page keeps the place until the answer. */
    let pending: { item: string; id: string; isAnswered: boolean } | null = null;
    const isBeingDeleted = (item: string, id: string) => Boolean(pending && !pending.isAnswered && pending.item === item && pending.id === id);
    /** The new names that the store refused as taken, until the person types another: sent again only as one is freed. */
    const takenNames = new Map<string, string>();
    /** The new floors here whose name the agent gave to another first: the refusal of one reaches the page. */
    const answeredPlainly = new Set<string>();
    const isPlaceInUse = (item: string, id: string) => isBeingDeleted(item, id) || (form?.item === item && form.id === id) || (item === "floor" && (shownFloor === id || [...inUse.keys()].some((key) => floorOnPage(key) === id)));
    /** Every state of an item that the page has drawn; the items the person edited; and the edits not yet in the store. */
    const shown = new Set<string>();
    const shownValues = new Set<string>();
    seen.set(who, shownValues);
    const touched = new Set<string>();
    const removed = new Set<string>();
    const unanswered = new Set<string>();
    const added = new Set<string>();
    /** Additions that a reply has said are saved, and that the person has not edited or begun with since. */
    const settled_ = new Set<string>();
    const edits = new Map<string, { fields: Obj | null; from: number }>();
    /** What the person let go and has not edited since, and the first floor of each building added here. */
    const givenUp = new Set<string>();
    const brought = new Map<string, string>();
    /** The identifiers of what was added again, which nothing sent from then on may name (version 6 story 2.6, part 5). */
    const retired = new Set<string>();
    /** A reading of the queue's is being answered. */
    let isLookAnswered = false;
    const wrong: string[] = [];
    /** Of each item, the values that the person edited since the page was opened, or since they last chose, and chose then. */
    const own = new Map<string, Set<string>>();
    /** The version that a choice was made on, until its change is sent or the item is no longer on its way. */
    const mustBe = new Map<string, number>();
    /** The comparison that is open, with what it was last drawn with; and what has been chosen in it. */
    let panel: { ref: Ref; data: Obj; memo: Obj } | null = null;
    /** The items chosen in a comparison and not saved or in conflict again. */
    const saving = new Set<string>();
    /** How each item in conflict, or chosen and not saved yet, stood at the last step. */
    const stood = new Map<string, string>();
    /** The latest version of each item that the queue was told of by a reply or a check, with its values. A reading is taken
     * for the items it was made for alone, so it counts for nothing here. */
    const told = new Map<string, { version: number; values: Obj | null }>();
    const hear = (key: string, version: number, values: Obj | null) => { const was = told.get(key); if (!was || version > was.version || (version === was.version && values === null)) told.set(key, { version, values }); };
    const hearAll = (from: Obj) => {
      for (const kind of ["building", "floor"]) for (const one of from[`${kind}s`] ?? []) hear(`${kind} ${one.id}`, one.version, nameValues(kind, one));
      for (const one of from.items ?? []) hear(itemKey(one), one.version, valuesOf(one.item, kindOf(one.item).shown(one)));
      for (const one of from.deleted ?? []) hear(itemKey(one), history.get(itemKey(one))!.at(-1)!.version, null);
    };
    hearAll(opened);
    /** How many of the page's own calls of the queue are under way: it cannot draw at once inside one. */
    let inPage = 0;
    const checkRule = () => { if (inPage > 0) wrong.push("asked to draw inside a call of the page's own"); };
    /** The readings that hold what the store had when they were asked for, so that news may be later than they are. */
    const asked = new Map<unknown, Obj>();
    const queue = createItemQueue({
      contents: shared,
      accountId: who,
      mayEdit: () => mayEdit,
      onStates: (states: Obj[]) => {
        rows = states;
        for (const kept of [mustBe, saving]) for (const key of [...kept.keys()]) if (!states.some((row) => itemKey(row as never) === key && row.state !== CONFLICT)) kept.delete(key);
      },
      drawNow: () => { checkRule(); if (renders.length) render(); },
      // As the page does (flushSync): with what was set before it, in order.
      onTakeIn: (items: unknown) => { checkRule(); renders.push((now) => withTakenIn(now as never, items as never) as never); render(); },
      onPutBack: (items: unknown) => void renders.push((now) => withPutBack(now as never, items as never) as never),
      onFloor: ({ floorId, items }: { floorId: string; items: Obj[] }) => { checkRule(); renders.push((now) => withLoaded(now as never, floorId as never, items as never) as never); render(); },
      isPlaceInUse,
      // As App.jsx does: the page takes off what it is told to, and wishes for no deleted floor.
      onPlaces: ({ places: now, removed: off }: { places: Obj[]; removed: Obj[] }) => {
        checkRule();
        const listedNow = notSaved(rows as never);
        for (const one of off) {
          mayLeave.add(`${one.item} ${one.id}`);
          if (isPlaceInUse(one.item, one.id)) wrong.push(`${one.item} ${one.id} is taken off while it is shown or begun on`);
          if (rowsOn(listedNow as never, project as never, one as never).length) wrong.push(`${one.item} ${one.id} is taken off with something of it not saved`);
          count(`${one.item} taken off a page`);
        }
        for (const one of [...now, ...off]) {
          if (places.some((known) => known.item === one.item && known.id === one.id)) continue;
          if (one.item === "floor" && shownFloor === one.id) count("deleted while a page showed it");
          if (rowsOn(listedNow as never, project as never, one as never).length) count("deleted with unsaved work on it");
          // No record of a check or of a refusal says who: this one was learned as a reading was taken in.
          // A new building's first floor is counted apart: what brings it says that it is gone, not its own name.
          if (isLookAnswered && one.by === undefined && ![...brought.values()].includes(one.id)) count("deletion learned from a reading");
        }
        for (const one of off) {
          if (one.item === "floor" && one.by === undefined && [...brought.values()].includes(one.id)) count("first floor of a new building that the store no longer has");
        }
        places = now;
        if (off.length) { renders.push((before) => withoutPlaces(before as never, off as never) as never); render(); }
        line?.gone([...now, ...off].filter(({ item }) => item === "floor").map(({ id }) => id) as never);
      },
      onDeviceNews: (ids_: string[]) => void renders.push((now) => withoutCounts(now as never, ids_ as never) as never),
      onNumbered: (devices: any) => {
        takeLabels(taken, devices);
        const all = [...taken.values()];
        renders.push((now) => withNumbers(now as never, devices, all as never) as never);
      },
      isInUse: (ref: Ref) => ref.item !== "building" && ref.item !== "floor" && inUse.has(itemKey(ref as never)),
      later: (waited: () => void) => void putOff.push(waited),
      // As the page does (projectChanges.js), a floor in each reading, so that the store may change between two of them.
      look: async (floors: string[]) => {
        const read = await readFloors((floor?: string) => new Promise((resolve) => {
          readings.push({ floor, resolve });
          if (chance(0.5)) asked.set(resolve, structuredClone(readRoom(floor)));
        }), { floors });
        // Counted once every floor of it has answered: one that was given up halfway joined nothing.
        if (floors.length > 1 && read.kind === "found") count("look at two floors");
        return read;
      },
      // Now and then the page has lost the server's time, and reads it before it makes a request.
      clock: { now: () => (chance(0.08) ? null : Date.parse(SERVER_TIME)), guess: () => Date.parse(SERVER_TIME), set: () => {} },
      lookAtClock: () => new Promise((resolve) => void clocks.push(resolve)),
      // Kept as it is sent: what is wrong with it is noted, as a throw here would be taken for a lost reply.
      ask: (body: Obj) => new Promise((resolve) => {
        const [change] = body.changes;
        const key = itemKey(change);
        // A deletion of a floor or a building is the person's own request, not the queue's: one operation, one deletion.
        if (change.action === "delete" && /^(floor|building)$/.test(change.item)) {
          if (body.changes.length !== 1) wrong.push("a deletion that names more than one thing");
          if (!requested.has(body.operationId) && rowsOn(notSaved(rows as never) as never, project as never, change as never).length) wrong.push(`${key} is deleted with something of it not saved`);
          requested.add(body.operationId);
          sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } });
          return;
        }
        if (change.action === "add" && change.name !== undefined && !requested.has(body.operationId) && takenNames.get(key) === change.name) {
          count("a refused name goes again");
          takenNames.delete(key);
        }
        if (!touched.has(key)) wrong.push(`${key} was sent and nobody edited it here`);
        if (givenUp.has(key)) wrong.push(`${key} is sent, though it was let go`);
        // A request that had no answer is sent again as it was; no new one is made.
        if (!requested.has(body.operationId) && queue.isOnDeleted({ item: change.item, id: change.id })) wrong.push(`${key} is sent, though its floor or building is known to be deleted`);
        if (change.item !== "building" && change.item !== "floor" && floorOf.has(key) && unloaded(floorOf.get(key)!)) wrong.push(`${key} is sent, of a floor that is not loaded`);
        if (change.action === "add" && told.get(key)?.values === null) wrong.push(`${key} is added again, though known to be deleted`);
        if (change.action === "delete" && !removed.has(key)) wrong.push(`${key} is deleted, which nobody did here`);
        // A rename's name is its one value.
        if (chooses && (change.action === "change" || change.action === "rename")) for (const name of Object.keys(change.values ?? { name: change.name })) if (!own.get(key)?.has(name)) wrong.push(`${key}: ${name} is sent, which was neither edited nor chosen`);
        if (change.action !== "add" && mustBe.has(key)) {
          if (change.version !== mustBe.get(key)) wrong.push(`${key}: chosen on version ${mustBe.get(key)}, and sent on ${change.version}`);
          mustBe.delete(key);
        }
        if (change.action !== "add") {
          const at = history.get(key)?.find((one) => one.version === change.version);
          const values = at?.values ?? null;
          if (at && at.by !== who && !shown.has(`${key} ${text(values)}`)) wrong.push(`${key} is sent over version ${change.version} of ${at.by}, unseen: ${text(values)}`);
        }
        if (!requested.has(body.operationId) && [...retired].some((id) => text(body.changes).includes(id))) wrong.push(`${key} is sent with an identifier of the deleted floor`);
        requested.add(body.operationId);
        sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } });
      }),
    } as never) as any;
    for (const name of ["take", "judgeNews", "mayEditChanged", "resume", "open"]) {
      const real = queue[name].bind(queue);
      queue[name] = (...args: unknown[]) => { inPage += 1; try { return real(...args); } finally { inPage -= 1; } };
    }
    queue.open();

    const find = (key: string, now = project) => (everyItemIn(now as never) as unknown as (Ref & { object: Obj })[]).find((one) => itemKey(one) === key);
    const unloaded = (floor: string) => (project.floors as Obj[]).some((each) => each.id === floor && !isLoaded(each as never));
    /** The floors that the page has every list of. */
    const loadedFloors = () => (project.floors as Obj[]).filter((each) => isLoaded(each as never));
    const see = () => {
      for (const one of everyItemIn(project as never) as unknown as (Ref & { object: Obj })[]) {
        const key = itemKey(one), values = valuesOf(one.item, one.object);
        shown.add(`${key} ${text(values)}`);
        if (floors) for (const [name, value] of Object.entries(values)) shownValues.add(`${key}|${name}|${text(value)}`);
      }
    };

    // The line of checks and readings of floors, as ProjectPage.jsx has it.
    /** The check that the line has sent and that has no answer, and what the room has answered to it. */
    let lineCheck: { since: number; signal: AbortSignal; resolve: (value: unknown) => void } | null = null;
    /** The reading of a floor that the line has sent, with what the room held when it was sent, now and then. */
    let floorReading: { floor: string; signal: AbortSignal; resolve: (value: unknown) => void; early: Obj | null; changes: number; done?: boolean } | null = null;
    /** The reading whose answer is being given to the line. */
    let answering: { changes: number } | null = null;
    let lineWaits: (() => void)[] = [];
    let isBarred = false, hasParts = false;
    /** The changes of each floor that the page had when it opened, and the floors that it has read since. */
    const openedWith = new Map(changesOn);
    const readSince = new Set<string>();
    /** The windows that wait for every floor. */
    const windows: (() => void)[] = [];
    const lineNow = () => {
      if (lineCheck?.signal.aborted) lineCheck = null;
      // What the server answered to a check that the line gave up is lost with it, though the next may ask from the same number.
      if (check?.of?.aborted) {
        check = null;
        count("check given up");
      }
      if (floorReading && (floorReading.signal.aborted || floorReading.done)) floorReading = null;
    };
    const takeRole = (now: string) => {
      const may = now === "editor";
      if (may === mayEdit) return;
      mayEdit = may;
      log.push(`${who} may ${may}`);
      if (may) queue.resume();
      else {
        inUse.clear();
        queue.mayEditChanged();
        queue.judgeNews();
      }
    };
    const line = floors ? createNewsChecks({
      accountId: who,
      since,
      ask: (from: number, signal: AbortSignal) => new Promise((resolve) => { lineCheck = { since: from, signal, resolve }; }),
      take(outcome: Obj) {
        if (outcome.kind !== "news") return true;
        takeRole(outcome.role);
        const operations_ = outcome.operations as Obj[] | undefined;
        if (!operations_) return true;
        let isWhole = true;
        for (const { changed: made, deleted } of operations_) for (const one of [...made.items, ...deleted]) {
          const floor = one.floorId ?? floorOf.get(itemKey(one as never));
          if (floor && unloaded(floor)) { isWhole = false; count(`news dropped ${one.item}`); }
          else if (floor && readSince.has(floor)) count("changed after its floor was read");
        }
        if (!queue.takeNews(operations_)) return false;
        for (const { changed: made, deleted } of operations_) hearAll({ ...made, deleted });
        for (const { changed: made, deleted } of operations_) for (const one of [...made.items, ...deleted]) count(`news of ${one.item}`);
        if (chance(0.1)) { count("taken twice"); queue.takeNews(operations_); }
        if (past.length && chance(0.15)) { count("taken again late"); queue.takeNews(pick(past)); }
        // Nothing is kept of news that was dropped, so such an answer given again after a floor was read would bring back
        // what has been deleted since. The line never does that: one request is out, an abandoned answer counts for
        // nothing, and the number to ask from only goes on. So only news of which all was taken is given again.
        if (isWhole) past.push(operations_);
        return true;
      },
      readSession: () => Promise.resolve(),
      askFloor: (floor: string, signal: AbortSignal) => new Promise((resolve) => {
        const reading_ = { floor, signal, resolve, early: chance(0.5) ? structuredClone(readRoom(floor)) : null, changes: changesOn.get(floor) ?? 0 };
        floorReading = reading_;
        signal.addEventListener("abort", () => { if (!(reading_ as { done?: boolean }).done) count("reading given up"); }, { once: true });
      }),
      takeFloor(floor: string, found: Obj[], now: string) {
        takeRole(now);
        const mine = answering!;
        if (!queue.load(floor, found)) return false;
        readSince.add(floor);
        if (chance(0.5)) shownFloor = floor;
        const here = (everyItemIn(project as never) as unknown as (Ref & { object: Obj })[]).filter((one) => one.floorId === floor && one.item !== "floor" && one.item !== "building");
        // What the floor has is what its reading held, and no more: one floor's content is never on another.
        const held = found.map((one) => `${itemKey(one as never)} ${text(valuesOf(one.item, kindOf(one.item).shown(one)))}`).sort();
        const onPage = here.map((one) => `${itemKey(one)} ${text(valuesOf(one.item, one.object))}`).sort();
        if (text(held) !== text(onPage)) wrong.push(`floor ${floor.slice(0, 4)} is taken in as ${text(onPage)}, where its reading held ${text(held)}`);
        for (const one of found) hear(itemKey(one as never), one.version, valuesOf(one.item, kindOf(one.item).shown(one)));
        count("floor read");
        count((mine.changes > (openedWith.get(floor) ?? 0)) ? "floor read after changes of it" : "floor read before any change of it");
        if ((changesOn.get(floor) ?? 0) > mine.changes) count("floor changed while it was read");
        if (hasParts) count("floor read between two parts");
        log.push(`${who} takes in floor ${floor.slice(0, 4)}: ${found.map((one) => `${one.id.slice(0, 4)}@${one.version}`).join(" ")}`);
        return true;
      },
      later: (run: () => void) => void lineWaits.push(run),
    } as never) : null;
    const runLineWaits = () => { const now = lineWaits; lineWaits = []; for (const waited of now) waited(); };
    line?.start();
    const render = () => {
      const now = renders;
      renders = [];
      for (const update of now) project = update(project);
      queue.take(project);
      see();
    };
    const edit = (key: string, fields: Obj | null, update: (now: Obj) => Obj) => {
      // What sets the value that the page shows already is no edit.
      const current = find(key);
      // Nor is it one of what was let go and stayed on the page as it was, as a drawing's place does with its floor.
      if (current && fields !== null && (!added.has(key) || givenUp.has(key)) && has(valuesOf(current.item, current.object), fields)) return;
      touched.add(key);
      settled_.delete(key);
      givenUp.delete(key);
      if (fields !== null) own.set(key, new Set([...(own.get(key) ?? []), ...Object.keys(fields)]));
      if (chooses && rows.some((row) => itemKey(row as never) === key && row.state === CONFLICT)) count(`own edit on ${standing(key)}`);
      if (fields === null) removed.add(key);
      const before = edits.get(key);
      const from = before?.from ?? Math.max(0, (history.get(key)?.length ?? 0) - 1);
      // The person's own edit of an item in use is no change under their hands.
      inUse.delete(key);
      edits.set(key, { fields: fields === null ? null : { ...before?.fields, ...fields }, from });
      renders.push(update);
      // Now and then news comes before it is drawn.
      if (chance(0.7)) render();
      else count("edit not drawn at once");
    };
    const isListed = (key: string) => rows.some((row) => itemKey(row as never) === key);
    const refOf = (key: string): Ref => { const [item, id] = key.split(" ") as [string, string]; return { item, id, floorId: rows.find((row) => itemKey(row as never) === key)?.floorId ?? null }; };
    const standing = (key: string) => {
      const data = queue.comparing(refOf(key));
      if (!data) return isListed(key) ? "not a conflict" : "over";
      return data.saved === null ? "waiting" : data.saved.values === null ? "gone" : data.isDeletedHere ? "deleted here" : "both known";
    };
    /** The comparison is drawn, as the panel does it: what is chosen beforehand, and what no longer holds (conflict.js). */
    const draw = (ref: Ref, memo: Obj) => {
      const data = queue.comparing(ref);
      if (!data) return null;
      const view = comparison(ref.item, data);
      const chosen = heldChoices(memo as never, data, view, mayEdit) as Obj;
      // A choice that stays is between the two values that are shown now (E05-REQ-27).
      for (const row of view.own as unknown as Obj[]) {
        if (!chosen[row.key]?.side) continue;
        const was = (memo[row.key]?.side ? memo[row.key] : chosen[row.key]) as Obj;
        for (const name of row.names as string[]) expect(text([was.saved[name], was.mine[name]]), said(`${who}: a choice of ${row.key} is kept over a changed value`)).toBe(text([(data.saved!.values as Obj)[name] ?? null, (data.mine as Obj)[name] ?? null]));
      }
      // What the person has seen: a change may go on this version from now on.
      if (data.saved?.values) shown.add(`${itemKey(ref as never)} ${text(data.saved.values)}`);
      if (data.saved?.values && floors) for (const [name, value] of Object.entries(data.saved.values as Obj)) shownValues.add(`${itemKey(ref as never)}|${name}|${text(value)}`);
      return { ref, data: data as Obj, memo: chosen, view: view as Obj };
    };
    /** A press in the comparison as it was last drawn, every value that has no side being given one. */
    function press() {
      const { ref, data, memo } = panel!;
      const key = itemKey(ref as never);
      const view = comparison(ref.item, data as never) as unknown as Obj;
      if (view.state === "waiting") return;
      const how = standing(key);
      const isDeletedThere = queue.isOnDeleted(ref);
      if (isDeletedThere) count("chosen on a deleted place");
      let use: Obj;
      // The panel offers no "Add it again" for what is on a deleted floor (ComparePanel.jsx, `mayAddAgain`).
      if (view.state === "gone") use = chance(0.5) && DELETABLE.includes(ref.item) && !isDeletedThere ? { addAs: uuid() } : { isLetGo: true };
      else if (data.isDeletedHere && chance(0.5)) use = { isDelete: true };
      else {
        const saved = chance(0.25);
        use = { keep: (view.own as Obj[]).flatMap((row) => {
          const side = saved ? "saved" : memo[row.key]?.side && chance(0.5) ? memo[row.key].side : chance(0.6) ? "mine" : "saved";
          return side === "mine" ? row.names : [];
        }) };
      }
      const what = use.addAs ? "add again" : use.isLetGo ? "let go" : use.isDelete ? "delete" : use.keep.length ? "own values" : "all saved";
      const before = find(key);
      const page_ = before ? text(valuesOf(before.item, before.object)) : null;
      const sentBefore = sent.length;
      const drawn = !renders.length;
      const made = queue.choose(ref, data, use);
      log.push(`${who} presses ${what} on ${ref.item} ${ref.id.slice(0, 4)}: ${made.refused ?? "taken"}`);
      if (made.refused) {
        count(`press refused ${made.refused}`);
        const after = find(key);
        if (drawn) expect([sent.length, after ? text(valuesOf(after.item, after.object)) : null], said(`${who}: a press that was refused`)).toEqual([sentBefore, page_]);
        return;
      }
      panel = null;
      count(`press ${how}: ${what}`);
      count(`chosen ${ref.item}`);
      const now = find(key);
      const values = now ? valuesOf(now.item, now.object) : null;
      // The values shown are the ones the store had at that version.
      if (data.saved.values) {
        const at = history.get(key)!.find((one) => one.version === data.saved.version);
        expect(text(at?.values), said(`${who}: ${key} was shown with other values than version ${data.saved.version} has`)).toBe(text(data.saved.values));
      }
      if (drawn) expect(page_ === null ? null : page_, said(`${who}: ${key} was not as shown`)).toBe(text(data.mine));
      const from = history.get(key)?.findIndex((one) => one.version === data.saved.version) ?? 0;
      own.set(key, new Set(use.keep ?? []));
      edits.delete(key);
      if (use.keep) {
        const chosen = Object.fromEntries((use.keep as string[]).map((name) => [name, data.mine[name]]));
        // All that only the other changed is as the store has it.
        expect(text(values), said(`${who}: ${key} is not the saved values with the chosen ones over them`)).toBe(text(JSON.parse(JSON.stringify({ ...data.saved.values, ...chosen }))));
        removed.delete(key);
        if (use.keep.length) edits.set(key, { fields: JSON.parse(JSON.stringify(chosen)), from });
        if (made.isSent) { mustBe.set(key, data.saved.version); saving.add(key); }
      } else {
        expect(values, said(`${who}: ${key} stays on the page`)).toBeNull();
        if (use.isDelete) { edits.set(key, { fields: null, from }); mustBe.set(key, data.saved.version); saving.add(key); }
        else removed.add(key);
      }
      if (use.addAs) {
        const added_ = `${ref.item} ${use.addAs}`;
        added.add(added_);
        touched.add(added_);
        const again = find(added_);
        expect(again ? text(valuesOf(again.item, again.object)) : null, said(`${who}: ${added_} is not added with the person's values`)).toBe(text(data.mine));
        own.set(added_, new Set(Object.keys(data.mine)));
        edits.set(added_, { fields: data.mine, from: 0 });
      }
      see();
    }
    const items = () => everyItemIn(project as never) as unknown as (Ref & { object: Obj })[];
    const showFloor = (id: string) => { shownFloor = id; log.push(`${who} shows floor ${id.slice(0, 4)}`); queue.judgeNews(); };

    /** What the queue answers that the store holds, or held: it was so at the version said. */
    const wasSo = () => {
      for (const key of history.keys()) {
        const [item, id] = key.split(" ") as [string, string];
        for (const [called, answer] of [["known", queue.known({ item, id })], ["theirs", queue.theirs({ item, id })]] as const) {
          if (!answer) continue;
          count(`${called} asked`);
          // A check says who and when. A reading says neither, and of an item that is gone no version (E05-REQ-02).
          if (called === "theirs" && (answer.by === undefined) !== (answer.at === undefined)) wrong.push(`theirs of ${key} says one of who and when alone`);
          const at = history.get(key)!.filter((one) => (answer.version === undefined ? one.values === null : one.version === answer.version));
          if (!at.some((one) => text(one.values) === text(answer.values))) wrong.push(`${called} of ${key} says ${text(answer)}, and the store had ${text(at)}`);
        }
      }
    };
    const self = {
      wrong,
      who,
      render,
      /** No building or floor has left the page since the last step, but those that it was told of or that the person removed. */
      placesKept() {
        const now = [...(project.buildings as Obj[]).map((one) => `building ${one.id}`), ...(project.floors as Obj[]).map((one) => `floor ${one.id}`)];
        const here = new Set(now);
        expect(had.filter((key) => !here.has(key) && !mayLeave.has(key)), said(`${who}: left the page, and not by onPlaces`)).toEqual([]);
        had = now;
      },
      /** Draws what waits, and answers whether anything did. */
      take: () => { if (!renders.length) return false; render(); return true; },
      isQuiet: () => { lineNow(); return !pending && !renders.length && !sent.some((one) => one.reply !== "gone") && !late.length && !readings.length && !clocks.length && !putOff.length && !check && !parts.length && !floorReading; },
      /** A floor that is not loaded is chosen in the list, or the floor shown, which ends that choice. */
      async chooseFloor() {
        const unread = floorsNotLoaded(project as never) as string[];
        if (!unread.length) return;
        const floor = pick(unread);
        log.push(`${who} chooses floor ${floor.slice(0, 4)}`);
        count("floor chosen");
        line!.choose(floor as never, (() => count("floor cannot be loaded")) as never);
        await settled();
      },
      async giveUpFloor() { line!.choose(null); await settled(); },
      async openWindow() {
        const unread = floorsNotLoaded(project as never) as string[];
        if (!unread.length) return;
        count("window opened");
        windows.push(line!.need(unread as never, ((_: string, isRead: boolean) => { if (!isRead) count("window not shown"); }) as never) as () => void);
        await settled();
      },
      async closeWindow() { windows.shift()?.(); await settled(); },
      show_() {
        if (renders.length) render();
        const floor = pick(loadedFloors());
        // A floor that the store does not have yet cannot be opened (E03-REQ-47).
        if (floor && queue.isHeld({ item: "floor", id: floor.id })) showFloor(floor.id);
      },
      openForm() {
        const one = pick(items().filter((each) => each.item === "floor" || each.item === "building"));
        if (one && !isBeingDeleted(one.item, one.id)) form = { item: one.item, id: one.id };
      },
      closeForm() { form = null; queue.judgeNews(); },
      letGo() {
        if (renders.length) render();
        const listedNow = notSaved(rows as never);
        const going = places.filter((place) => !isBeingDeleted(place.item, place.id) && rowsOn(listedNow as never, project as never, place as never).length);
        if (!going.length) return;
        const place = pick(going);
        const keys = (rowsOn(listedNow as never, project as never, place as never) as unknown as Ref[]).map((row) => itemKey(row as never));
        const answer = queue.letGo(place);
        if (answer.refused) { count(`let go refused ${answer.refused}`); return; }
        count("let go");
        log.push(`${who} lets ${place.item} ${place.id.slice(0, 4)} go: ${keys.map((key) => key.slice(0, key.indexOf(" ") + 5)).join(", ")}`);
        for (const key of keys) { edits.delete(key); inUse.delete(key); own.delete(key); removed.add(key); givenUp.add(key); }
        render();
      },
      /** "Add it again as a new floor", in the window of a deleted floor with something unsaved, as App.jsx does. */
      addAgain() {
        if (!mayEdit) return;
        if (renders.length) render();
        const listedNow = notSaved(rows as never);
        const going = (project.floors as Obj[]).filter((floor) => queue.isOnDeleted({ item: "floor", id: floor.id }) && !isBeingDeleted("floor", floor.id)
          && rowsOn(listedNow as never, project as never, { item: "floor", id: floor.id } as never).length);
        if (!going.length) return;
        const old = pick(going);
        // What the page has begun there is no item yet.
        if ((form?.item === "floor" && form.id === old.id) || [...inUse.keys()].some((key) => floorOnPage(key) === old.id)) return;
        const onIt = (floor: string) => items().filter((one) => one.floorId === floor && one.item !== "floor" && one.item !== "building");
        const had_ = onIt(old.id).map((one) => ({ ...one, values: valuesOf(one.item, one.object) }));
        const listedThere = new Set((rowsOn(listedNow as never, project as never, { item: "floor", id: old.id } as never) as unknown as Ref[]).map((row) => itemKey(row as never)));
        const name = (project.floors as Obj[]).find((floor) => floor.id === old.id)!.name;
        const buildings = (project.buildings as Obj[]).map((one) => one.id);
        const ids = new Map<string, string>();
        const newId = (key: string) => ids.get(key) ?? ids.set(key, uuid()).get(key)!;
        let made: Obj | null = null;
        const answer = queue.addAgain(old.id, () => {
          made = floorAgain(project as never, old.id, { newId, isGone: (of: Obj) => queue.isOnDeleted(of), plan: {}, taken: [...taken.values()] } as never) as Obj | null;
          if (!made) return false;
          const next = made.project;
          renders.push(() => next);
          render();
          return true;
        });
        if (answer.refused) { count(`add again refused ${answer.refused}`); return; }
        count("added again");
        log.push(`${who} adds floor ${old.id.slice(0, 4)} again as ${made!.floorId.slice(0, 4)}`);
        const floor = (project.floors as Obj[]).find((one) => one.id === made!.floorId)!;
        // The new floor has all that the old one had, each on its floor under its new identifier.
        const renamed = (values: Obj) => JSON.parse([...ids].reduce((all, [from, to]) => all.replaceAll(from, to), text(values)));
        const now = onIt(made!.floorId);
        expect(now.map((one) => `${itemKey(one)} ${text(valuesOf(one.item, one.object))}`).sort(), said(`${who}: the floor added again has not what the old one had`))
          .toEqual(had_.map((one) => `${one.item} ${ids.get(one.id) ?? made!.floorId} ${text(renamed(one.values))}`).sort());
        expect(floor.name, said(`${who}: the floor added again has another name`)).toBe(name);
        for (const one of had_) {
          const key = itemKey(one);
          if (listedThere.has(key)) { edits.delete(key); inUse.delete(key); own.delete(key); removed.add(key); givenUp.add(key); }
          retired.add(one.id);
        }
        retired.add(old.id);
        edits.delete(`floor ${old.id}`); own.delete(`floor ${old.id}`); givenUp.add(`floor ${old.id}`);
        for (const one of now) {
          const key = itemKey(one), values = valuesOf(one.item, one.object);
          added.add(key);
          touched.add(key);
          own.set(key, new Set(Object.keys(values)));
          edits.set(key, { fields: values, from: 0 });
        }
        if (had_.some((one) => one.item === "route")) count("added again with a route");
        added.add(`floor ${made!.floorId}`);
        if (buildings.includes(floor.buildingId)) {
          if (floor.buildingId !== old.buildingId) count("added again into the building of that name");
          touched.add(`floor ${made!.floorId}`);
          own.set(`floor ${made!.floorId}`, new Set(["name", "buildingId"]));
          edits.set(`floor ${made!.floorId}`, { fields: { name }, from: 0 });
        } else {
          count("added again in a new building");
          brought.set(floor.buildingId, made!.floorId);
          const key = `building ${floor.buildingId}`;
          added.add(key);
          touched.add(key);
          const building = (project.buildings as Obj[]).find((one) => one.id === floor.buildingId)!;
          own.set(key, new Set(["name"]));
          edits.set(key, { fields: { name: building.name }, from: 0 });
        }
      },
      /** The person deletes a floor or a building of the list, as App.jsx does. */
      deletePlace() {
        if (!mayEdit || pending) return;
        if (renders.length) render();
        const held = (item: string) => (project[`${item}s`] as Obj[]).filter((each) => queue.isHeld({ item, id: each.id }) && !places.some((place) => place.item === item && place.id === each.id));
        // Often the one that has a name for which a new floor here was refused.
        const holders = [...takenNames].flatMap(([key, name]) => {
          const refused_ = (project.floors as Obj[]).find((each) => `floor ${each.id}` === key);
          return refused_ && isListed(key) ? held("floor").filter((each) => each.name === name && each.buildingId === refused_.buildingId).map((each) => ({ item: "floor", id: each.id as string })) : [];
        });
        const item = chance(0.3) ? "building" : "floor";
        const all = held(item);
        // Often one that the store has nothing on or in, so that a deletion is made and not only refused.
        const store = contents();
        const bare = all.filter((one) => (item === "floor"
          ? !(store.items as Obj[]).some((each) => each.floorId === one.id && each.item !== "placement" && each.item !== "analysis")
          : !(store.floors as Obj[]).some((floor) => floor.buildingId === one.id)));
        if (!all.length) return;
        const shown = all.find((one) => item === "floor" && one.id === shownFloor);
        const place = holders.length && chance(0.8) ? pick(holders) : { item, id: (shown && chance(0.3) ? shown : bare.length && chance(0.6) ? pick(bare) : pick(all)).id as string };
        const isUnfinishedNow = () => isUnfinished(place as never, { project: project as never, rows: notSaved(rows as never), formOpen: form as never, shownFloorId: shownFloor, isBegunOnShown: [...inUse.keys()].some((key) => floorOnPage(key) === shownFloor) } as never);
        if (isUnfinishedNow()) { count("own deletion not asked, unsaved"); return; }
        const version = queue.known(place)?.version;
        if (version === undefined) return;
        pending = { ...place, isAnswered: false };
        log.push(`${who} asks to delete ${place.item} ${place.id.slice(0, 4)}`);
        count(`own deletion of a ${place.item}`);
        queue.deletePlace({ ...place, version }, {
          mayStill: () => mayEdit && !isUnfinishedNow(),
          onState: () => count("own deletion without an answer"),
          onEnd: (result: Obj) => void self.deletionEnded(place, result),
        });
      },
      async deletionEnded(place: { item: string; id: string }, result: Obj) {
        const kind = result.kind !== "deleted" && result.kind !== "already" && queue.isOnDeleted(place) ? "already" : (result.kind as string);
        log.push(`${who} deletion of ${place.item} ${place.id.slice(0, 4)}: ${kind} ${result.outcome?.code ?? ""}`);
        count(`own deletion ${kind}`);
        if (kind !== "deleted" && kind !== "already") { pending = null; queue.judgeNews(); return; }
        pending!.isAnswered = true;
        await queue.placeDeleted(place, kind === "deleted" ? { by: { accountId: who, name: who, tokenName: null }, at: SERVER_TIME } : {});
        pending = null;
        if (place.item === "floor" && shownFloor === place.id && ![...inUse.keys()].some((key) => floorOnPage(key) === place.id)) {
          const next = floorAfter(project as never, places as never, (id: string) => queue.isHeld({ item: "floor", id }), place.id);
          if (next) showFloor(next);
        }
      },
      shown_: () => shownFloor,
      /** The floors of the names whose request has had no answer: a new building's is its first floor. */
      openNames: () => [...unanswered].filter((key) => /^(floor|building) /.test(key) && isListed(key))
        .map((key) => { const [item, id] = key.split(" ") as [string, string]; return item === "floor" ? id : brought.get(id); }),
      /** The floors of what is not saved, and of the name's form. */
      at: () => [...rows.map((row) => row.floorId as string), ...(form ? [form.id] : [])],
      async bar() { isBarred = !isBarred; if (isBarred) count("covered"); line!.silence({ hidden: isHidden, barred: isBarred }); await settled(); },
      async back() { line!.back({ isOnline: chance(0.5) }); await settled(); },
      /** Every floor is opened, as by a window, and the page is neither hidden nor covered. */
      async openAll() {
        isHidden = false;
        isBarred = false;
        line!.silence({ hidden: false, barred: false });
        const unread = floorsNotLoaded(project as never) as string[];
        if (unread.length) line!.need(unread as never, (() => {}) as never);
        await settled();
      },
      unreadFloors: () => floorsNotLoaded(project as never) as string[],
      /** A value of an item is changed, as a field or a handle does it: over what the page has as it draws it. */
      open() {
        const conflicts = rows.filter((row) => row.state === CONFLICT);
        if (!conflicts.length) return;
        const row = pick(conflicts) as unknown as Ref;
        panel = draw({ item: row.item, id: row.id, floorId: row.floorId }, {});
        count("opened");
      },
      /** The panel is drawn again, if it is open: what came meanwhile is on it. */
      lookAt() {
        if (panel) panel = draw(panel.ref, panel.memo);
      },
      choose() {
        // Often it is read for a while first, and what comes meanwhile is not drawn: the press is on what was drawn.
        if (!panel) { self.open(); if (chance(0.75)) return; }
        if (panel) press();
        if (panel && chance(0.5)) self.lookAt();
      },
      /** Every conflict is ended, as a person would who looks at each and presses. */
      endConflicts() {
        for (const row of rows.filter((each) => each.state === CONFLICT) as unknown as Ref[]) {
          // The list may have lost it to an earlier press.
          panel = draw({ item: row.item, id: row.id, floorId: row.floorId }, {});
          if (!panel) continue;
          expect(panel.data.saved, said(`${who}: ${row.item} ${row.id} is in conflict and its saved version is not known, with everything answered`)).not.toBeNull();
          count("ended at the end");
          press();
        }
      },
      /** The keys of the items chosen and not sent yet, for the agent to change or delete under the choice. */
      onItsWay: () => [...mustBe.keys()],
      /** The key of the item whose comparison is open, for the agent to change behind what was drawn. */
      comparing: () => (panel ? [itemKey(panel.ref as never)] : []),
      // Not a name or a drawing's place of a deleted floor or building: its window alone gives those up.
      conflicts: () => rows.filter((row) => row.state === CONFLICT && !(/^(building|floor|placement)$/.test(row.item) && queue.isOnDeleted(row))).length,
      /** What became of each conflict, and of each choice, since the last step: a cell of the table of conflict.js each. */
      tallyStates() {
        const keys = new Set([...stood.keys(), ...saving, ...rows.filter((row) => row.state === CONFLICT).map((row) => itemKey(row as never))]);
        for (const key of keys) {
          const was = stood.get(key);
          const now = saving.has(key) ? "being saved" : standing(key);
          if (was && was !== now) count(`went ${was} -> ${now}`);
          if (now === "over" || now === "not a conflict") stood.delete(key);
          else stood.set(key, now);
        }
      },
      change() {
        if (!mayEdit) return;
        const one = pick(items().filter(({ item }) => SAVED.includes(item)));
        if (!one) return;
        const partial = pick(CHANGES[one.item]!)(pick);
        const key = itemKey(one);
        log.push(`${who} changes ${one.item} ${one.id.slice(0, 4)} ${text(partial)}`);
        count(`edit ${one.item}`);
        edit(key, partial, (now) => {
          const current = find(key, now)?.object;
          return current ? (withItem(now as never, one as never, objectOf(one.item as never, one.id, { ...valuesOf(one.item, current), ...partial } as never, current as never) as never) as never) : now;
        });
      },
      async add() {
        if (!mayEdit) return;
        const item = pick(["obstruction", "device", "route", "zone", "note", "analysis", "placement", "capacity", "floor", "building"]);
        // A person is on a floor that is loaded.
        const floor = pick(loadedFloors());
        if (item === "floor" || item === "building") {
          if ((project.floors as Obj[]).length > (deletes ? 14 : floors ? 6 : 4)) return;
          // No floor is added to a building that is being deleted (FloorManager.jsx).
          if (item === "floor" && isBeingDeleted("building", floor.buildingId)) return;
          const id = uuid(), first = item === "building" ? uuid() : id;
          // With deletions some names are shared, so that additions are also refused for their name.
          // More often of a floor where a name that a deletion frees is looked for.
          const name = deletes && chance(freesNames && item === "floor" ? 0.65 : 0.35) ? pick(["S1", "S2"]) : `${item} ${seed} ${log.length} ${who}`;
          if (item === "building") brought.set(id, first);
          const made = { item, id, buildingId: item === "floor" ? floor.buildingId : undefined, floorId: first, name };
          for (const [kind, one] of item === "building" ? [["building", id], ["floor", first]] : [["floor", id]]) {
            added.add(`${kind} ${one}`);
            // Of a new building the person edits its name alone: the floor comes with it.
            if (kind === item) touched.add(`${kind} ${one}`);
          }
          log.push(`${who} adds ${item}`);
          count(`add ${item}`);
          edit(`${item} ${id}`, { name }, (now) => withAdded(now as never, made as never, { url: "", name: "No plan imported", filename: "", ...POINT(0), width: 140, height: 105, rotation: 0, opacity: 0.65, visible: false, locked: false } as never) as never);
          // Now and then the agent has just given that name to a floor of the building: the addition is refused for it.
          if (own_ && item === "floor" && /^S\d$/.test(name) && chance(freesNames ? 0.9 : 0.6)) {
            answeredPlainly.add(id);
            await agent([{ action: "add", item: "floor", id: uuid(), buildingId: floor.buildingId, name }]);
            if (!freesNames) return;
            // The person waits for the answer to their floor: left to the other acts, few refusals reach the page.
            self.take();
            for (let turn = 0; turn < 4 && answeredPlainly.has(id); turn += 1) {
              await settled();
              await self.process(true);
              await self.deliver();
            }
            await self.deliver();
          }
          return;
        }
        const onFloor = floor.devices.map((device: Obj) => device.id);
        const values = (make(pick, onFloor) as Record<string, () => Obj | null>)[item]!();
        if (!values) return;
        const id = item === "analysis" || item === "placement" ? floor.id : item === "capacity" ? projectId : uuid();
        const ref = { item, id, floorId: item === "capacity" ? null : floor.id };
        const key = itemKey(ref as never);
        if (find(key) || edits.has(key)) return;
        log.push(`${who} adds ${item} ${id.slice(0, 4)}`);
        count(`add ${item}`);
        added.add(key);
        const object = objectOf(item as never, id, values as never, undefined as never) as Obj;
        edit(key, valuesOf(item, object), (now) => (item === "device"
          ? (withPlaced(now as never, floor.id, { ...object, provisional: true } as never, "C-", [...taken.values()] as never) as never)
          : (withItem(now as never, ref as never, object as never) as never)));
      },
      /** Settings that the page does not show are set, over what it has drawn. */
      settings() {
        if (!mayEdit) return;
        const floor = pick(loadedFloors());
        const item = pick(["analysis", "capacity", "placement"]);
        const ref = { item, id: item === "capacity" ? projectId : floor.id, floorId: item === "capacity" ? null : floor.id };
        const key = itemKey(ref as never);
        if (find(key) || edits.has(key)) return;
        const object = objectOf(item as never, ref.id, (make(pick, []) as Record<string, () => Obj>)[item]!() as never, undefined as never) as Obj;
        log.push(`${who} sets the first ${item} ${ref.id.slice(0, 4)}`);
        count(`add ${item}`);
        added.add(key);
        edit(key, valuesOf(item, object), (now) => withItem(now as never, ref as never, object as never) as never);
      },
      remove() {
        if (!mayEdit) return;
        const offered = items().filter((one) => DELETABLE.includes(one.item) || ((one.item === "device" || one.item === "note") && queue.isUnsent(one)));
        const names = rows.filter((row) => (row.item === "building" || row.item === "floor") && row.unsent);
        if (names.length && chance(0.3)) {
          const { item, id } = pick(names) as unknown as Ref;
          if (!queue.isUnsent({ item, id })) return;
          const gone = (project.floors as Obj[]).filter((floor) => floor.id === id || floor.buildingId === id);
          for (const key of [`${item} ${id}`, ...gone.map((floor) => `floor ${floor.id}`)]) mayLeave.add(key);
          // What is on a removed floor goes with it, as the person chose.
          for (const floor of gone) { edits.delete(`floor ${floor.id}`); removed.add(`floor ${floor.id}`); }
          for (const each of items()) if (gone.some((floor) => floor.id === each.floorId)) { edits.delete(itemKey(each)); inUse.delete(itemKey(each)); removed.add(itemKey(each)); }
          log.push(`${who} removes ${item} ${id.slice(0, 4)}`);
          count(`remove unsent ${item}`);
          edits.delete(`${item} ${id}`);
          removed.add(`${item} ${id}`);
          nameRemoved(queue, (update: (now: Obj) => Obj) => { renders.push(update); }, item, id);
          render();
          return;
        }
        if (!offered.length) return;
        // More often one that is not saved.
        const unsaved = offered.filter((each) => isListed(itemKey(each)));
        // Most often one that the store refused for how many there are: an earlier sending of it may still arrive.
        const full = unsaved.filter((each) => rows.some((row) => itemKey(row as never) === itemKey(each) && String(row.reason).includes("at most")));
        const unheard = offered.filter((each) => self.unheard().includes(itemKey(each)));
        const one = unheard.length && chance(0.5) ? pick(unheard) : full.length && chance(0.95) ? pick(full) : unsaved.length && chance(0.5) ? pick(unsaved) : pick(offered);
        const key = itemKey(one);
        // What names a removed device goes with it on the page (App.jsx); not modelled, so such a device stays.
        if (one.item === "device" && items().some((other) => (other.item === "route" || other.item === "note") && text(other.object).includes(one.id))) return;
        log.push(`${who} deletes ${one.item} ${one.id.slice(0, 4)}`);
        count(`delete ${one.item}`);
        edit(key, null, (now) => (withItem(now as never, one as never, null) as never));
      },
      rename() {
        if (!mayEdit) return;
        const one = pick(items().filter((each) => each.item === "floor" || each.item === "building"));
        // Nor is what is being deleted renamed.
        if (isBeingDeleted(one.item, one.id)) return;
        // With deletions, also a new floor that is listed, which the page lets a person rename (`canRename` of App.jsx).
        if (!queue.isHeld({ item: "floor", id: one.floorId }) && !(deletes && one.item === "floor" && isListed(itemKey(one)))) return;
        const name = `${pick(["N", "M", "P"])}${Math.floor(random() * 4)}`;
        takenNames.delete(itemKey(one));
        log.push(`${who} renames ${one.item} ${name}`);
        count(`rename ${one.item}`);
        edit(itemKey(one), { name }, (now) => withName(now as never, one.item as never, one.id as never, name as never) as never);
      },
      begin() {
        if (!mayEdit) return;
        if (renders.length) render();
        const floor = pick(loadedFloors());
        const settings: Ref[] = [{ item: "analysis", id: floor.id, floorId: floor.id }, { item: "capacity", id: projectId, floorId: null }];
        const missing = settings.filter((ref) => !find(itemKey(ref as never)) && !edits.has(itemKey(ref as never)));
        // A deletion that was taken back, begun with again, more often than any other.
        const back = items().filter((each) => removed.has(itemKey(each)) && isListed(itemKey(each)));
        const unsaved = items().filter((each) => SAVED.includes(each.item) && isListed(itemKey(each)));
        // And an addition that has had no answer.
        const fresh = items().filter((each) => SAVED.includes(each.item) && self.unheard().includes(itemKey(each)));
        const one = fresh.length && chance(0.6) ? pick(fresh) : missing.length && chance(0.35) ? pick(missing) : back.length && chance(0.6) ? pick(back) : unsaved.length && chance(0.4) ? pick(unsaved) : pick(items().filter(({ item }) => SAVED.includes(item)));
        if (!one) return;
        const key = itemKey(one as never), now = find(key);
        inUse.set(key, now ? text(valuesOf(now.item, now.object)) : null);
        if (!now) count("begun before it is there");
        log.push(`${who} begins with ${one.item} ${one.id.slice(0, 4)}`);
      },
      /** What was begun is dropped, or becomes an edit. */
      end() {
        if (!inUse.size) return;
        const key = pick([...inUse.keys()]);
        const one = find(key);
        inUse.delete(key);
        const [item, id] = key.split(" ") as [string, string];
        if (!one && !edits.has(key) && mayEdit && chance(0.7) && (item === "capacity" || (item === "analysis" && loadedFloors().some((floor) => floor.id === id)))) {
          const ref = { item, id, floorId: item === "capacity" ? null : id };
          const object = objectOf(item as never, id, (make(pick, []) as Record<string, () => Obj>)[item]!() as never, undefined as never) as Obj;
          log.push(`${who} finishes the first ${item} ${id.slice(0, 4)}`);
          count("finished");
          added.add(key);
          edit(key, valuesOf(item, object), (now) => withItem(now as never, ref as never, object as never) as never);
          queue.judgeNews();
          return;
        }
        if (one && mayEdit && chance(0.5)) {
          const partial = pick(CHANGES[one.item]!)(pick);
          log.push(`${who} finishes with ${one.item} ${one.id.slice(0, 4)} ${text(partial)}`);
          count("finished");
          edit(key, partial, (now) => {
            const current = find(key, now)?.object;
            return current ? (withItem(now as never, one as never, objectOf(one.item as never, one.id, { ...valuesOf(one.item, current), ...partial } as never, current as never) as never) as never) : now;
          });
        } else count("dropped");
        // As the page says when something begun may have ended, with an edit or without (App.jsx).
        queue.judgeNews();
      },
      async process(calm = false) {
        const request = sent.find((one) => one.reply === undefined);
        if (!request) return;
        if (answeredPlainly.delete(request.body.changes[0].id)) { request.reply = await serve(who, request.body, role); return; }
        const how = random();
        // An addition sent again, the first sending still on its way, is refused as the floor being full.
        if (!calm && request.body.changes[0].action === "add" && late.some((one) => one.body.operationId === request.body.operationId) && how < 0.9) {
          request.reply = refused("item_limit");
          count("refused as full");
          return;
        }
        if (!calm && how < (request.body.changes[0].action === "add" ? 0.45 : 0.1)) { request.reply = NO_ANSWER; late.push({ body: request.body }); count("request late"); return; }
        // With deletions a name's request is more often too old, so that the project is read in place of sending it.
        const isName = /^(floor|building)$/.test(request.body.changes[0].item);
        if (!calm && how > (deletes && isName ? 0.7 : 0.93)) { request.reply = refused("operation_expired"); count("expired"); return; }
        const reply = await serve(who, request.body, role);
        // With deletions also a new name's reply is lost after the store made it, which an addition else never has.
        if (!calm && (how < 0.3 || (deletes && isName && how < 0.65))) { request.reply = NO_ANSWER; count("reply lost"); }
        else request.reply = reply;
      },
      async deliver() {
        const request = sent.find((one) => one.reply !== undefined && one.reply !== "gone");
        if (!request) return;
        const reply = request.reply as Obj;
        request.reply = "gone";
        const key = itemKey(request.body.changes[0]);
        if (reply === (NO_ANSWER as unknown) || (deletes && reply.body.error?.code === "operation_expired")) unanswered.add(key);
        else if (reply.status === 200) {
          count(`saved ${request.body.changes[0].item}`);
          // Of what a choice left to send (saving: the items chosen and not saved or in conflict again).
          if (saving.has(key)) count(`saved by choice ${request.body.changes[0].item}`);
          hearAll(reply.body);
        }
        const [{ action, name }] = request.body.changes;
        if (action === "add" && name !== undefined && (reply as Obj).body?.error?.code === "item_name_taken") takenNames.set(key, name);
        const now = request.body.changes[0].action === "add" && request.body.changes[0].values && reply !== (NO_ANSWER as unknown) && reply.status === 200 ? find(key) : undefined;
        if (now && !renders.length && has(valuesOf(now.item, now.object), request.body.changes[0].values)) settled_.add(key);
        log.push(`${who} reply ${key.slice(0, key.indexOf(" ") + 5)} ${reply === (NO_ANSWER as unknown) ? "none" : reply.body.error?.code ?? "saved"}`);
        await request.answer(reply);
        // The person who reads that the name is taken often deletes the floor that has it, there and then.
        if (own_ && action === "add" && takenNames.has(key) && chance(0.8)) {
          // The floor that has the name was added elsewhere, and can be deleted only once a check has brought it.
          if (freesNames) {
            self.send(true);
            await self.answer(true);
            self.take();
          }
          self.deletePlace();
          await settled();
        }
      },
      /** What waits is tried again, found too old and looked for in the project, before any check is made; what the queue
       * sends after that reading reaches the store, and may be answered as used. */
      async readsFirst() {
        const expired = new Set<string>();
        for (let turn = 0; turn < 10; turn += 1) {
          self.pass();
          await settled();
          // The one request on its way: that of a deleted place's name is found too old the first time, any other answered.
          const request = sent.find((one) => one.reply === undefined);
          const change = request?.body.changes[0];
          const key = change && (change.item === "building" ? `floor ${change.floor?.id}` : itemKey(change));
          if (request && /^(floor|building)$/.test(change.item) && isDeletedPlace(key!) && !expired.has(key!)) {
            request.reply = refused("operation_expired");
            expired.add(key!);
          } else if (request) await self.process(true);
          while (sent.some((one) => one.reply !== undefined && one.reply !== "gone")) await self.deliver();
          await self.read(true);
        }
      },
      async arrive(calm = false) {
        // An addition that the person still has on the page comes later, more often than not: they may remove it first.
        const first = late[0]?.body.changes[0];
        if (!calm && first?.action === "add" && find(itemKey(first)) && chance(0.4)) return;
        const one = late.shift();
        if (!one) return;
        log.push(`${who} late request arrives`);
        await serve(who, one.body, role);
      },
      async read(calm = false) {
        lineNow();
        const floor_ = floorReading;
        if (floor_ && (calm || !readings.length || chance(0.6))) {
          floor_.done = true;
          floorReading = null;
          answering = floor_;
          if (!calm && chance(0.12)) { count("floor without an answer"); floor_.resolve({ kind: "failed", noAnswer: true }); }
          else if (!calm && chance(0.1)) { count("floor answer unusable"); floor_.resolve({ kind: "failed" }); }
          else {
            const found = (!calm && floor_.early) || readRoom(floor_.floor);
            floor_.resolve({ kind: "found", project: { ...found, id: projectId, name: "Made up", serverTime: SERVER_TIME, accountId: who, role } });
          }
          await settled();
          return;
        }
        const reading = readings.shift();
        if (!reading) return;
        if (!calm && chance(0.2)) reading.resolve({ kind: "failed", noAnswer: true });
        else {
          const found = (!calm && asked.get(reading.resolve)) || readRoom(reading.floor);
          isLookAnswered = true;
          reading.resolve({ kind: "found", project: { ...found, id: projectId, name: "Made up", serverTime: SERVER_TIME, accountId: who, role } });
        }
        count("look");
        await settled();
        isLookAnswered = false;
      },
      async tell() {
        const waited = clocks.shift();
        if (!waited) return;
        waited({ kind: "found", project: { serverTime: SERVER_TIME } });
        count("time read");
        await settled();
      },
      /** A check is sent: the answer is what the room has now, the whole or a first part of it. */
      send(calm = false) {
        if (line) {
          lineNow();
          if (!lineCheck) runLineWaits();
          lineNow();
          const asked_ = lineCheck as { since: number } | null;
          if (check || !asked_) return;
          since = asked_.since;
        } else if (check || isHidden) return;
        const answer = op("readNews", { admission: admission(who, role), since });
        let { operations: all, sequence, isMore } = answer;
        if (!calm && all.length > 1 && chance(0.3)) {
          all = all.slice(0, 1 + Math.floor(random() * (all.length - 1)));
          sequence = all.at(-1).sequence;
          isMore = true;
          count("answer in parts");
        }
        check = { operations: all, sequence, role, isMore, of: line ? lineCheck!.signal : undefined };
      },
      async answer(calm = false) {
        if (line) {
          lineNow();
          if (!check) return;
          const answered = check, asked_ = lineCheck as { since: number; resolve: (value: unknown) => void } | null;
          check = null;
          // Given up meanwhile, by a floor that was chosen or a page that was covered.
          if (!asked_ || asked_.since !== since) { count("check given up"); return; }
          lineCheck = null;
          if (!calm && chance(0.12)) { count("check lost"); asked_.resolve({ kind: "noAnswer" }); }
          else {
            if (answered.isMore) count("answer in parts");
            hasParts = answered.isMore;
            asked_.resolve({ kind: "news", accountId: who, role: answered.role, sequence: answered.sequence, isMore: answered.isMore, operations: answered.operations });
          }
          await settled();
          return;
        }
        if (!check) return;
        const mine = check;
        check = null;
        if (!calm && chance(0.12)) { count("check lost"); return; }
        const may = mine.role === "editor";
        const changed = may !== mayEdit;
        mayEdit = may;
        since = mine.sequence;
        const changeRole = async () => {
          if (!changed) return;
          log.push(`${who} may ${may}`);
          if (!may && chooses) for (const row of rows) if (row.state === CONFLICT) count(`role lost on ${standing(itemKey(row as never))}`);
          if (may) queue.resume();
          else {
            inUse.clear();
            queue.mayEditChanged();
            // As the page does when something begun has ended (App.jsx): a request may be out, and the news waits no longer for it.
            queue.judgeNews();
          }
          await settled();
        };
        // A part that more follow brings the role alone; its operations are kept until the last has come.
        if (mine.isMore) {
          parts.push(...mine.operations);
          await changeRole();
          // The next part is asked for at once.
          self.send(calm);
          return;
        }
        mine.operations = [...parts, ...mine.operations];
        parts = [];
        expect(queue.takeNews(mine.operations), said("not taken")).toBe(true);
        for (const { changed: made, deleted } of mine.operations) hearAll({ ...made, deleted });
        for (const { changed: made, deleted } of mine.operations) for (const one of [...made.items, ...deleted]) count(`news of ${one.item}`);
        log.push(`${who} takes ${mine.operations.flatMap(({ changed: made, deleted }) => [...made.items.map((one: Obj) => `${one.id.slice(0, 4)}@${one.version}`), ...deleted.map((one: Obj) => `${one.id.slice(0, 4)}@${one.version}x`)]).join(" ")}`);
        for (const { changed: made } of mine.operations) { count("news of building", made.buildings.length); count("news of floor", made.floors.length); }
        if (!calm && chance(0.1)) { count("taken twice"); queue.takeNews(mine.operations); }
        // One from before, which says nothing new (E04-REQ-18).
        if (past.length && chance(0.15)) { count("taken again late"); queue.takeNews(pick(past)); }
        past.push(mine.operations);
        await changeRole();
        await settled();
      },
      hide() { isHidden = !isHidden; if (isHidden) count("hidden"); line?.silence({ hidden: isHidden, barred: isBarred }); },
      show() { isHidden = false; },
      pass() { const now = putOff; putOff = []; for (const waited of now) waited(); runLineWaits(); },
      takeRole() { role = role === "editor" ? "viewer" : "editor"; count(`role ${role}`); },
      giveRole() { role = "editor"; },
      sendAgain() {
        if (!mayEdit) return;
        if (renders.length) render();
        // A deletion that was refused for access has brought its item back: its line goes, and nothing is sent for it.
        for (const row of rows) {
          const key = itemKey(row as never);
          if (row.again && edits.get(key)?.fields === null && find(key)) { edits.delete(key); count("deletion taken back"); }
        }
        queue.sendAgain();
        log.push(`${who} Save again`);
      },
      resume() { queue.resume(); queue.lookAgain(); },
      dropUses() { inUse.clear(); form = null; queue.judgeNews(); },
      /** The keys of the items that are not saved, for the agent to act on. */
      listed: () => rows.map((row) => itemKey(row as never)),
      /** Additions that had no answer and that the page has not heard of since. */
      unheard: () => [...added].filter((key) => unanswered.has(key) && !queue.isHeld({ item: key.split(" ")[0], id: key.split(" ")[1] })),
      check() {
        // Over every item the queue has, so not at every step: it is most of what a run costs.
        if ((checks += 1) % 6 === 0) {
          wasSo();
          // An edit that is kept was made on a version that the page showed, or that was this person's own.
          for (const one of queue.kept() as Obj[]) {
            if (one.action !== "change" || one.version === null) continue;
            const key = itemKey(one as never);
            const made = history.get(key)?.find((each) => each.version === one.version);
            if (made && made.by !== who && !shown.has(`${key} ${text(made.values)}`)) wrong.push(`${key} is kept over version ${one.version} of ${made.by}, unseen: ${text(made.values)}`);
          }
        }
        // Nothing here keeps a request from being made: a queue that stopped for that failed inside.
        if (queue.isStopped("notSent")) wrong.push("the queue failed");
        expect(wrong, said("sent")).toEqual([]);
        const onPage = items();
        const keys = onPage.map(itemKey);
        expect(new Set(keys).size, said(`${who} has an item twice`)).toBe(keys.length);
        if (floors) {
          // Each on the floor that the store has it on, and nothing on a floor that is not loaded.
          for (const one of onPage) {
            const at = floorOf.get(itemKey(one));
            if (at && one.item !== "floor" && one.item !== "building") expect(one.floorId, said(`${who}: ${itemKey(one)} is on another floor`)).toBe(at);
          }
          for (const floor of project.floors as Obj[]) if (!isLoaded(floor as never)) expect(setUp.has(floor.id), said(`${who}: a floor that came by news is not loaded`)).toBe(true);
          for (const floor of project.floors as Obj[]) if (!isLoaded(floor as never)) expect(Object.keys(floor).filter((name) => !["id", "buildingId", "name", "notLoaded", "devicesTold"].includes(name)), said(`${who}: a floor not loaded has lists`)).toEqual([]);
          expect([...shownValues].filter((one) => one.startsWith("unseen ")), said(`${who} replaced a value that was neither shown nor own`)).toEqual([]);
          for (const floor of readSince) expect(unloaded(floor), said(`${who}: a floor that was read is not loaded`)).toBe(false);
        }
        if (renders.length) return;
        const out = new Set([...sent.filter((one) => one.reply !== "gone"), ...late].map((one) => itemKey(one.body.changes[0])));
        for (const [key, { version, values }] of told) {
          const [item, id] = key.split(" ") as [string, string];
          const listed_ = isListed(key);
          const known = queue.known({ item, id });
          // A deleted floor that the page still has keeps its name and its settings there (version 6 story 2.6).
          if (deletes && !listed_ && isLeftOfDeleted(key)) continue;
          if (queue.theirs({ item, id }) && !listed_ && known) expect.fail(said(`${who}: theirs stands beside ${key}, which is not listed`));
          if (listed_ || inUse.has(key) || out.has(key) || clocks.length || removed.has(key)) continue;
          // Nothing is said of what stands on a floor that the page has not loaded.
          if (item !== "building" && item !== "floor" && floorOf.has(key) && unloaded(floorOf.get(key)!)) continue;
          if (known) expect(known.version, said(`${who}: known of ${key} is older than was told`)).toBeGreaterThanOrEqual(version);
          const now = onPage.find((one) => itemKey(one) === key);
          const page_ = now ? text(valuesOf(now.item, now.object)) : null;
          if (page_ === (values === null ? null : text(values))) { count("as told"); continue; }
          // A reading or a reply may say more than was last told: what the store had since.
          const since_ = (history.get(key) ?? []).filter((one) => one.version > version).some((one) => (one.values === null ? null : text(one.values)) === page_);
          expect(since_ || (history.get(key)?.at(-1)?.values === null && page_ === null), said(`${who}: ${key} is not listed, and is ${page_} where v${version} was told: ${text(values)}`)).toBe(true);
        }
        for (const [key, values] of inUse) {
          const now = onPage.find((one) => itemKey(one) === key);
          expect(now ? text(valuesOf(now.item, now.object)) : null, said(`${who}: ${key} changed while in use`)).toBe(values);
        }
        for (const [key, { fields, from }] of edits) {
          // Also a value that the person put back to one that the page showed the store to hold: no edit of the store's.
          const stored = (history.get(key) ?? []).filter((one, at) => at >= from || (one.values !== null && shown.has(`${key} ${text(one.values)}`)));
          const now = onPage.find((one) => itemKey(one) === key);
          if (fields === null) {
            const restored = now && added.has(key) && !stored.some((one) => one.values === null);
            if (restored) count("deleted addition back");
            if (stored.some((one) => one.values === null) || (!history.has(key) && !now) || (restored && !isListed(key))) edits.delete(key);
            else expect(!now || isListed(key), said(`${who} deleted ${key}, which is back and not listed`)).toBe(true);
          } else if (stored.some((one) => has(one.values, fields))) edits.delete(key);
          else expect(has(now ? valuesOf(now.item, now.object) : null, fields), said(`${who}: the edit ${text(fields)} of ${key} is gone; page ${now ? text(valuesOf(now.item, now.object)) : "nothing"}`)).toBe(true);
        }
      },
      end_() {
        if (floors) expect(floorsNotLoaded(project as never), said(`${who}: a floor is not loaded with everything answered`)).toEqual([]);
        const store = contents();
        const held = new Map<string, Obj>();
        for (const item of ["building", "floor"]) for (const one of store[`${item}s`]) held.set(`${item} ${one.id}`, nameValues(item, one));
        const labels = new Map<string, string>();
        for (const one of store.items) {
          held.set(itemKey(one), valuesOf(one.item, kindOf(one.item).shown(one)));
          if (one.item === "device") labels.set(itemKey(one), one.values.label);
        }
        const onPage = new Map(items().map((one) => [itemKey(one), one]));
        for (const key of new Set([...held.keys(), ...onPage.keys()])) {
          const [item, id] = key.split(" ") as [string, string];
          // All news is taken in: what the queue answers of the store is so now.
          const known = queue.known({ item, id });
          const version = history.get(key)?.at(-1);
          if (deletes && !isListed(key) && isLeftOfDeleted(key)) continue;
          if (history.has(key)) expect(known ? text(known.values) : null, said(`${who}: known of ${key}`)).toBe(text(version!.values) === "null" ? null : text(version!.values));
          if (isListed(key)) {
            if (deletes && isLeftOfDeleted(key)) { count("a deleted place with something listed at the end"); continue; }
            count("listed at the end");
            const theirs = queue.theirs({ item, id });
            if (theirs) expect(theirs.version, said(`${who}: theirs of ${key} is not the last`)).toBe(version!.version);
            expect(touched.has(key), said(`${who}: ${key} is listed and was not edited here`)).toBe(true);
            expect(settled_.has(key), said(`${who}: ${key} was saved by its addition, not edited since, and is listed`)).toBe(false);
            const own = (queue.kept() as Obj[]).find((one) => itemKey(one as never) === key);
            // Listed for what a check said only while the page is not as the store is, but where something may still have been saved or a
            // deletion was taken back (E04-REQ-22). An edit set back to what it was made from is so, and `kept` has no value.
            const listedAs = onPage.get(key);
            if (theirs && !own?.sent.length && !own?.deletionNotSaved) expect(text(listedAs ? valuesOf(listedAs.item, listedAs.object) : null), said(`${who}: ${key} is listed and is as the store has it`)).not.toBe(text(held.get(key) ?? null));
            continue;
          }
          const now = onPage.get(key);
          // A new building's floor has no line of its own: its building's says it.
          if (item === "floor" && now && !held.has(key) && isListed(`building ${now.object.buildingId}`)) continue;
          expect(text(now ? valuesOf(now.item, now.object) : null), said(`${who}: ${key} is not as the store has it and is not listed`)).toBe(text(held.get(key) ?? null));
          if (labels.has(key)) expect([now!.object.label, now!.object.provisional], said(`${who}: ${key} label`)).toEqual([labels.get(key), undefined]);
          count("equal at the end");
        }
        expect(rows.filter((row) => row.state === SAVING), said(`${who} is saving for ever`)).toEqual([]);
        if (!deletes) return;
        const listedNow = notSaved(rows as never);
        const isNeeded = (place: Obj) => rowsOn(listedNow as never, project as never, place as never).length > 0;
        const marked = new Set(places.map((place) => `${place.item} ${place.id}`));
        for (const floor of project.floors as Obj[]) {
          if (!isDeletedPlace(`floor ${floor.id}`)) continue;
          expect(marked.has(`floor ${floor.id}`), said(`${who}: a deleted floor is not marked`)).toBe(true);
          const building = { item: "building", id: floor.buildingId };
          expect(shownFloor === floor.id || isNeeded({ item: "floor", id: floor.id }) || (isDeletedPlace(`building ${floor.buildingId}`) && isNeeded(building)), said(`${who}: a deleted floor is left that nothing needs`)).toBe(true);
          count(shownFloor === floor.id ? "deleted floor kept as shown" : "deleted floor kept for unsaved work");
        }
        for (const building of project.buildings as Obj[]) {
          if (!isDeletedPlace(`building ${building.id}`)) continue;
          expect((project.floors as Obj[]).some((floor) => floor.buildingId === building.id) || isNeeded({ item: "building", id: building.id }), said(`${who}: a deleted building is left that nothing needs`)).toBe(true);
        }
      },
    };
    render();
    return self;
  }

  const pages = [page("account-a"), page("account-b")];
  const acts = [
    ["change", 16], ["add", 8], ["remove", 5], ["rename", 3], ["begin", 7], ["end", 5], ["process", 14], ["deliver", 13], ["arrive", 3], ["read", 4],
    ["send", 12], ["answer", 11], ["tell", 5], ["settings", 12], ["hide", 1], ["pass", 6], ["takeRole", 1], ["giveRole", 1], ["sendAgain", 1], ["resume", 2], ["take", 6],
    ...(chooses ? [["open", 14], ["lookAt", 14], ["choose", 24]] as const : []),
    ...(floors ? [["chooseFloor", 2], ["giveUpFloor", 1], ["openWindow", 1], ["closeWindow", 1], ["bar", 1], ["back", 2], ["read", 10]] as const : []),
    ...(deletes ? [["show_", 14], ["openForm", 2], ["closeForm", 3], ["letGo", 5], ["add", 6]] as const : []),
    // More of them where names are freed: with the waits above, fewer floors would else be deleted while a page shows one.
    ...(own_ ? [["deletePlace", freesNames ? 11 : 8]] as const : []),
    ...(again_ ? [["addAgain", 9]] as const : []),
  ] as const;
  const total = acts.reduce((sum, [, weight]) => sum + weight, 0);
  // Only a page that something happened to is looked at: a check is most of what a run costs.
  const step = async (acted?: (typeof pages)[number]) => {
    await settled();
    for (const one of pages) {
      if (!((chance(0.65) && one.take()) || one === acted)) continue;
      // What the drawing of it has the queue judge, as the end of a use, is judged before the page is looked at.
      await settled();
      one.check();
    }
    // What a callback of either queue noted, at every step: it is cheap, and says which step did it (TESTING.md).
    for (const one of pages) expect(one.wrong, said("noted")).toEqual([]);
    expect(storeWrong, said("the store")).toEqual([]);
    if (deletes) for (const one of pages) one.placesKept();
    if (chooses) for (const one of pages) one.tallyStates();
  };
  /** The agent adds something on any floor, a page's unloaded ones among them, and now and then deletes it at once. */
  const agentOnAFloor = async () => {
    const store = contents();
    const unread = pages.flatMap((page) => page.unreadFloors());
    const floor = unread.length && chance(0.7) ? pick(unread) : (pick(store.floors as Obj[]).id as string);
    const cameras = (store.items as Obj[]).filter((each) => each.item === "device" && each.floorId === floor).map((each) => each.id);
    const item = pick(deletes && !setUp.has(floor) && chance(0.8) ? ["obstruction", "zone", "analysis", "placement"] : ["obstruction", "device", "route", "zone", "note", "analysis", "placement"]);
    const values = (make(pick, cameras) as Record<string, () => Obj | null>)[item]!();
    if (!values) return;
    // The settings of a floor are one each, under its identifier: added once.
    const id = item === "analysis" || item === "placement" ? floor : uuid();
    const reply = await agent([{ action: "add", item, id, floorId: floor, values: valuesOf(item, objectOf(item as never, id, values as never, undefined as never) as Obj) }]);
    if (reply.status !== 200) return;
    count(`agent adds ${item}`);
    log.push(`agent adds ${item} ${id.slice(0, 4)} on ${floor.slice(0, 4)}`);
    if (DELETABLE.includes(item) && chance(0.35)) {
      await agent([{ action: "delete", item, id, version: 1 }]);
      count("agent adds and deletes");
      log.push(`agent deletes ${id.slice(0, 4)} again`);
    }
  };
  /** A floor or a building is deleted by `who`, through the room as the route calls it. */
  const deletion = async (who: string) => {
    const store = contents();
    const items = store.items as Obj[];
    const onFloor = (id: string) => items.filter((each) => each.floorId === id && each.item !== "placement" && each.item !== "analysis");
    const remove = (item: string, one: Obj) => ({ action: "delete", item, id: one.id, version: one.version });
    const empties = (store.floors as Obj[]).filter((floor) => onFloor(floor.id).every((each) => DELETABLE.includes(each.item)));
    const changes: unknown[] = [];
    // An empty floor or building, for there to be one to delete: a floor with a device or a note keeps its place for good.
    if (chance(0.4)) {
      if ((store.floors as Obj[]).length >= 14) return;
      const [id, first, name] = [uuid(), uuid(), `A${uuid()}`];
      const building = chance(0.3) ? undefined : pick(store.buildings as Obj[]).id;
      await agent([building ? { action: "add", item: "floor", id, buildingId: building, name } : { action: "add", item: "building", id, name, floor: { id: first, name: "Ground floor" } }]);
      log.push(`agent adds an empty ${building ? "floor" : "building"} ${id.slice(0, 4)}`);
      return;
    }
    const roll = random();
    if (roll < 0.25 && !(pages.some((page) => page.openNames().length) && chance(0.5))) {
      // A building, with its floors now and then in the same operation.
      const building = pick(store.buildings as Obj[]);
      const inIt = (store.floors as Obj[]).filter((floor) => floor.buildingId === building.id);
      if (chance(0.6) && inIt.every((floor) => empties.includes(floor))) for (const floor of inIt) changes.push(remove("floor", floor), ...onFloor(floor.id).map((each) => remove(each.item, each)));
      changes.push(remove("building", building));
    } else {
      // Most often one that a person is at or has just looked at.
      const at = empties.filter((floor) => pages.some((page) => page.shown_() === floor.id || page.at().includes(floor.id)));
      // And more often one whose name had no answer, which only a reading then tells of.
      const open = empties.filter((floor) => pages.some((page) => page.openNames().includes(floor.id)));
      const floor = open.length && chance(0.7) ? pick(open) : roll < 0.35 || !empties.length ? pick(store.floors as Obj[]) : at.length && chance(0.6) ? pick(at) : pick(empties);
      if (chance(0.6) && empties.includes(floor)) changes.push(...onFloor(floor.id).map((each) => remove(each.item, each)));
      changes.push(remove("floor", floor));
    }
    const send = () => serve(who, { operationId: `${SERVER_TIME.slice(0, 19)}Z.${uuid()}`, changes }, "editor");
    const reply = await send() as Obj;
    log.push(`${who} deletes ${text(changes)}: ${reply.body.error?.code ?? "done"}`);
    if (reply.status !== 200) { count(`deletion refused ${reply.body.error.code}`); return; }
    // The other asks the same at once, of what is gone already.
    if (chance(0.15)) count(`deletion again refused ${((await send()) as Obj).body.error.code}`);
    // A page that waits for an answer about a name of such a floor now and then reads before it hears of the deletion.
    const deleted = (changes as Obj[]).filter((each) => each.item === "floor").map((each) => each.id);
    for (const page_ of pages) if (page_.openNames().some((id) => deleted.includes(id!)) && chance(0.7)) await page_.readsFirst();
  };
  for (let turn = 0; turn < (floors ? FLOOR_STEPS : STEPS); turn += 1) {
    let acted: (typeof pages)[number] | undefined;
    // Now and then the agent changes or deletes what a page added and has not heard of.
    const unheard = new Set(pages.flatMap((page) => page.unheard()));
    const fresh = unheard.size && chance(0.2) ? (contents().items as Obj[]).filter((each) => unheard.has(itemKey(each as never))) : [];
    if (deletes && chance(0.18)) {
      await deletion(pick(["agent", "account-a", "account-b"]));
      // Often a page hears of it at once.
      if (chance(0.5)) { const page_ = pick(pages); page_.send(true); await page_.answer(true); }
      await step();
      continue;
    }
    if (floors && chance(0.07)) {
      await agentOnAFloor();
      await step();
      continue;
    }
    const under = chooses && chance(0.3) ? (contents().items as Obj[]).filter((each) => pages.some((page) => [...page.onItsWay(), ...page.comparing()].includes(itemKey(each as never)))) : [];
    if (under.length) {
      // Changed once more, after the press and before the store has the chosen values (E05-REQ-28).
      const one = pick(under);
      if (DELETABLE.includes(one.item) && chance(0.3)) await agent([{ action: "delete", item: one.item, id: one.id, version: one.version }]);
      else await agent([{ action: "change", item: one.item, id: one.id, version: one.version, values: pick(CHANGES[one.item]!)(pick) }]);
      count("changed under a choice");
      log.push(`agent acts on ${one.item} ${one.id.slice(0, 4)}, just chosen or being compared`);
      // Heard of behind the open comparison, and not drawn in it: the next press is on what was shown before (E05-REQ-26).
      for (const page of pages) if (page.comparing().includes(itemKey(one as never)) && chance(0.7)) {
        page.send(true);
        await page.answer(true);
        if (chance(0.7)) { page.take(); page.choose(); }
      }
    } else if (fresh.length) {
      const one = pick(fresh);
      if (DELETABLE.includes(one.item) && chance(0.6)) await agent([{ action: "delete", item: one.item, id: one.id, version: one.version }]);
      else await agent([{ action: "change", item: one.item, id: one.id, version: one.version, values: pick(CHANGES[one.item]!)(pick) }]);
      log.push(`agent acts on ${one.item} ${one.id.slice(0, 4)}, which a page has not heard of`);
    } else if (chance(chooses ? 0.16 : 0.09)) {
      const store = contents();
      const items = store.items as Obj[];
      // More often one that a person is at.
      const listed = new Set(pages.flatMap((page) => page.listed()));
      const atWork = items.filter((each) => listed.has(itemKey(each as never)));
      const one = atWork.length && chance(0.5) ? pick(atWork) : pick(items);
      const last = (store.floors as Obj[]).at(-1)!;
      const what = random();
      if (what < 0.2) {
        const floor = chance(0.6) ? last : pick(store.floors as Obj[]);
        await agent([{ action: "rename", item: "floor", id: floor.id, version: floor.version, name: `${pick(["N", "M", "P"])}${turn}` }]);
        log.push(`agent renames floor ${floor.id.slice(0, 4)}`);
      } else if (what < 0.28) {
        const building = chance(0.6) ? (store.buildings as Obj[]).at(-1)! : pick(store.buildings as Obj[]);
        await agent([{ action: "rename", item: "building", id: building.id, version: building.version, name: `B${turn}` }]);
        log.push(`agent renames building ${building.id.slice(0, 4)}`);
      } else if (what < 0.42) {
        // On the floor added last, which a page may not be told is saved.
        const id = uuid();
        const values = valuesOf("obstruction", objectOf("obstruction", id, newOf.obstruction!() as never, undefined as never) as Obj);
        await agent([{ action: "add", item: "obstruction", id, floorId: last.id, values }]);
        log.push(`agent draws ${id.slice(0, 4)} on ${last.id.slice(0, 4)}`);
      } else {
        if (what < (listed.has(itemKey(one as never)) ? 0.8 : 0.62) && DELETABLE.includes(one.item)) await agent([{ action: "delete", item: one.item, id: one.id, version: one.version }]);
        else await agent([{ action: "change", item: one.item, id: one.id, version: one.version, values: pick(CHANGES[one.item]!)(pick) }]);
        log.push(`agent acts on ${one.item} ${one.id.slice(0, 4)}`);
      }
    } else {
      let at = random() * total;
      const [act] = acts.find(([, weight]) => (at -= weight) < 0)!;
      acted = pick(pages);
      // What the person set before is drawn by the time they do the next thing.
      if (["change", "add", "remove", "rename", "begin", "end", "settings", "sendAgain", "open", "lookAt", "openForm"].includes(act) || (act === "choose" && chance(0.5))) acted.take();
      await acted[act]();
    }
    await step(acted);
  }
  // Everything is answered from here on, and nothing is begun. Once both are quiet, "Save again" is pressed.
  const answerAll = async () => {
    for (let turn = 0; turn < 150 && (turn < 3 || pages.some((one) => !one.isQuiet())); turn += 1) {
      for (const one of pages) {
        one.giveRole();
        one.show();
        one.dropUses();
        one.send(true);
        await one.answer(true);
        one.take();
        one.resume();
        await settled();
        await one.process(true);
        await one.deliver();
        await one.read(true);
        await one.tell();
        one.pass();
        await one.arrive(true);
        await settled();
        one.take();
        one.check();
      }
    }
    expect(pages.map((one) => one.isQuiet()), said("not quiet")).toEqual([true, true]);
    expect(storeWrong, said("the store")).toEqual([]);
  };
  if (floors) for (const one of pages) await one.openAll();
  await answerAll();
  for (const one of pages) one.sendAgain();
  await step();
  await answerAll();
  if (chooses) {
    // Each round ends what is there; a choice can be refused by the store and be a conflict again, but not for ever.
    for (let round = 0; round < 6 && pages.some((one) => one.conflicts()); round += 1) {
      for (const one of pages) { one.endConflicts(); await step(one); await answerAll(); }
    }
    expect(pages.map((one) => one.conflicts()), said("a conflict cannot be ended")).toEqual([0, 0]);
  }
  // An answer that was captured before, then one of everything since.
  for (const one of pages) { await one.answer(true); one.send(true); await one.answer(true); one.take(); one.check(); one.end_(); }
}

// Each outcome that the runs are for, each cell of the table and each kind of item was met. The counts are those of one
// half; the rarer cells have a low minimum, and each a fixed test (project-save-news.test.ts, tests/intake.test.mjs).
function expectCounts() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  for (const kind of ["building", "floor", ...SAVED]) at(100, `news of ${kind}`);
  for (const kind of SAVED) at(50, `saved ${kind}`, `edit ${kind}`);
  at(50, "saved building", "saved floor", "rename building", "rename floor");
  at(100, "delete obstruction", "delete route", "delete zone");
  at(15, "delete device", "delete note", "remove unsent building", "remove unsent floor", "deletion taken back", "expired");
  at(1, "deleted addition back");
  // A reading of several floors is one of each, between which the store may change (version 6 story 2.6).
  at(20, "look at two floors");
  at(50, "begun before it is there", "answer in parts", "check lost", "taken twice", "taken again late", "time read", "reply lost", "request late", "hidden", "role viewer", "look", "finished", "dropped", "equal at the end", "listed at the end", "edit not drawn at once", "as told");
  const cells = (least: number, ...what: string[]) => at(least, ...what.map((one) => `cell ${one}`));
  cells(1000, "clean: changed -> show", "not known: changed -> add", "not newer: changed -> ignore", "edited: changed -> conflict", "busy: changed -> wait");
  cells(100, "clean: deleted -> show", "gone: deleted -> ignore", "busy: deleted -> wait", "edited: deleted -> conflict", "edited: deleted -> saved", "own addition: changed -> saved", "own addition: changed -> conflict");
  cells(20, "edited: changed -> saved", "in use: changed -> wait", "in use: deleted -> wait", "no answer: changed -> read", "no answer: changed -> saved", "own addition: changed -> read",
    "gone: changed -> ignore", "not known: deleted -> ignore");
  cells(5, "no answer: deleted -> read", "no answer: deleted -> saved", "own addition: changed -> wait", "not known, in use: changed -> wait");
  // "edited: deleted -> wait", a deletion taken back and in use as another's comes, is too rare to be asked of each half of
  // the seeds: one half meets it some ten times and the other may not. tests/intake.test.mjs has it.
  cells(1, "own addition: changed -> restore", "own addition: deleted -> used", "own addition: deleted -> forget");
}

// Of the runs with choices: each outcome of a press, each state that an item in conflict was left from, and each kind of
// item saved by a choice.
function expectChoices() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  at(500, "opened", "press both known: own values", "press both known: all saved");
  at(50, "press gone: let go", "press gone: add again", "press deleted here: delete", "press deleted here: all saved", "ended at the end");
  at(20, "press refused inUse", "press refused viewer");
  // A press on what was drawn before, and one of a deleted item's own values, are rarer.
  at(5, "press deleted here: own values");
  at(100, "press refused changed");
  at(1, "press refused over");
  for (const kind of SAVED) at(20, `chosen ${kind}`, `saved by choice ${kind}`);
  at(5, "chosen building", "chosen floor", "saved by choice building", "saved by choice floor");
  at(20, "went waiting -> both known", "went both known -> over", "went gone -> over", "went deleted here -> over", "went being saved -> over", "went both known -> being saved",
    "own edit on both known", "changed under a choice", "went being saved -> both known");
  at(5, "went both known -> gone", "own edit on gone", "own edit on waiting", "own edit on deleted here", "role lost on both known");
  at(1, "role lost on gone", "role lost on waiting");
}

/** The runs of the seeds `from` to `to`, with a person who chooses in each comparison. */
export function conflictRuns(from: number, to: number, found: number[] = []) {
  describe("choices at random in the comparisons of two people, with an agent, on the project's room (version 6 story 2.5; INV-1 to INV-4)", () => {
    it(`runs ${from} to ${to}, of ${STEPS} steps`, async () => {
      for (const seed of new Set([...Array.from({ length: to - from + 1 }, (_, n) => from + n), ...found])) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id, true));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectChoices();
    }, 900_000);
  });
}

/** The runs of the seeds `from` to `to`, and of those of `found`, as one test. */
export function newsRuns(from: number, to: number, found: number[] = []) {
  describe("others' changes at random, two people and an agent on the project's room (INV-1 to INV-3, E04-REQ-15 to 28)", () => {
    it(`runs ${from} to ${to}, of ${STEPS} steps`, async () => {
      // Once each, also a seed that a larger range takes in: a second run of one fails in its set-up.
      for (const seed of new Set([...Array.from({ length: to - from + 1 }, (_, n) => from + n), ...found])) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectCounts();
    }, 900_000);
  });
}

// Of the runs with floors: floors read before, during and after changes of them, readings given up and between two parts,
// news dropped of each kind, and each outcome of a reading.
function expectFloors() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  at(1000, "floor read", "floor read after changes of it", "changed after its floor was read");
  at(500, "floor chosen", "value replaced that was seen or own", "agent adds and deletes");
  at(100, "window opened", "reading given up", "floor changed while it was read", "floor read between two parts", "check given up", "covered");
  // A page reads each floor once, so few are read before anyone has changed them.
  at(30, "floor read before any change of it", "floor without an answer", "floor answer unusable");
  for (const kind of ["obstruction", "device", "route", "zone", "note"]) at(50, `news dropped ${kind}`, `news of ${kind}`, `saved ${kind}`);
  for (const kind of ["analysis", "placement"]) at(20, `news dropped ${kind}`, `saved ${kind}`);
  at(100, "saved capacity", "saved building", "saved floor", "role viewer", "look", "reply lost", "request late", "equal at the end", "listed at the end");
}

/** The runs of the seeds `from` to `to`, on a project opened floor by floor. */
export function floorRuns(from: number, to: number) {
  describe("two people who open a project floor by floor, and an agent, on the project's room (version 6 story 2.6; INV-1 to INV-3; E06-REQ-15, 20 to 23, 27)", () => {
    it(`runs ${from} to ${to}, of ${FLOOR_STEPS} steps`, async () => {
      for (let seed = from; seed <= to; seed += 1) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id, false, true));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectFloors();
    }, 900_000);
  });
}

// Of the runs with deletions: floors and buildings deleted and refused for each reason, met by a page that showed the
// floor and by one with unsaved work on it, kept and taken off, and let go.
function expectDeletions() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  at(300, "floor deleted", "floor taken off a page", "deletion refused item_not_empty");
  at(50, "building deleted", "building taken off a page", "deleted while a page showed it", "deleted with unsaved work on it", "deletion refused item_last", "deletion again refused item_not_found");
  at(30, "let go", "deleted floor kept as shown", "deleted floor kept for unsaved work");
  // Presses in comparisons that were drawn of an item on a deleted floor or in a deleted building.
  at(1, "chosen on a deleted place");
  at(100, "floor read", "saved floor", "saved building", "saved obstruction", "equal at the end");
  // What only a reading tells.
  at(1, "deletion learned from a reading", "first floor of a new building that the store no longer has");
}

/** The runs of the seeds `from` to `to`, on a project opened floor by floor, with floors and buildings deleted. */
export function deletionRuns(from: number, to: number) {
  describe("floors and buildings deleted under two people who work on them, on the project's room (version 6 story 2.6, part 3; INV-1, INV-3, INV-4)", () => {
    it(`runs ${from} to ${to}, of ${FLOOR_STEPS} steps`, async () => {
      for (let seed = from; seed <= to; seed += 1) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id, true, true, true));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectDeletions();
    }, 900_000);
  });
}

// Of the runs with the person's own deletions (part 4): each way that one ends, floors and buildings, and a name that a
// deletion freed for an addition that was refused for it. What the other runs count is asked of them alone.
function expectOwnDeletions() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  at(100, "own deletion of a floor", "own deletion refused");
  at(40, "own deletion of a building", "own deletion already", "own deletion failed", "own deletion without an answer", "own deletion not asked, unsaved");
  at(10, "own deletion deleted");
  at(1, "own deletion maybe", "own deletion held");
  at(10, "a refused name goes again");
  at(300, "floor deleted", "deletion refused item_not_empty");
  at(30, "let go", "deleted floor kept as shown", "deleted floor kept for unsaved work");
}

/** The runs of the seeds `from` to `to`, as `deletionRuns`, in which the two people delete from their pages too. */
export function ownDeletionRuns(from: number, to: number) {
  describe("two people who delete floors and buildings from their pages, on the project's room (version 6 story 2.6, part 4; INV-3, INV-4)", () => {
    it(`runs ${from} to ${to}, of ${FLOOR_STEPS} steps`, async () => {
      for (const what of Object.keys(tally)) delete tally[what];
      for (let seed = from; seed <= to; seed += 1) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id, true, true, true, true));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectOwnDeletions();
    }, 900_000);
  });
}

// Of the runs with floors added again (part 5): that floors were added again, also in a new building, and that it was
// refused while something was on its way. The rest of the deletion runs is asked for as there.
function expectAgain() {
  const at = (least: number, ...what: string[]) => { for (const one of what) expect(tally[one] ?? 0, one).toBeGreaterThanOrEqual(least); };
  at(100, "added again");
  at(10, "added again in a new building");
  at(1, "add again refused busy");
  // A route with its two devices, none saved, and a second building of a deleted one's name are on too few deleted floors
  // to be asked for: the fixed tests have both.
  at(300, "floor deleted", "deletion refused item_not_empty");
  at(30, "let go", "deleted floor kept as shown", "deleted floor kept for unsaved work");
}

/** The runs of the seeds `from` to `to`, as `ownDeletionRuns`, in which floors are added again too. */
export function againRuns(from: number, to: number) {
  describe("deleted floors added again among two people's edits and deletions, on the project's room (version 6 story 2.6, part 5; INV-1 to INV-3)", () => {
    it(`runs ${from} to ${to}, of ${FLOOR_STEPS} steps`, async () => {
      for (const what of Object.keys(tally)) delete tally[what];
      for (let seed = from; seed <= to; seed += 1) {
        seedIdentifiers(seed);
        const id = uuid();
        await runInDurableObject(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(id)), (room) => run(seed, room as ProjectRoom, id, true, true, true, true, true));
      }
      console.log(JSON.stringify(Object.fromEntries(Object.entries(tally).sort())));
      expectAgain();
    }, 900_000);
  });
}
