import { describe, expect, it } from "vitest";
import { OPERATION_ID_KEPT_MS, operationIdAge } from "../shared/accessTokens";
import { DEVICE_PREFIXES, nextDeviceLabel } from "../shared/deviceRules";
import type { RefusalCode } from "../shared/refusal";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { sameDesignValue } from "../src/projectHistory.js";
import { ITEM_KINDS, isOnlyOne, itemsIn, withNumbers, withoutDevice, withPlaced, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { SAVING, UNSAVED, CONFLICT, notSaved, projectState } from "../src/sync/saveState.js";
import { placeOf } from "../src/sync/unsavedList.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { BUILDING, asRead, FLOOR, PROJECT, SERVER_TIME, nameOf, refused, settled, uuid, type Body, type Row } from "./save-queue-helpers";

// Routes, zones, survey notes, analysis settings, drawing placements and capacity settings in the page's queue (story 2.2; E01-REQ-28, 37,
// 39, 58, INV-2 to INV-4):
// edits that wait for a device, devices refused and removed, and two members at once, each a page with its queue as the
// workspace has it, against one store that does what the server does.

type Kind = "device" | "route" | "zone" | "note" | "analysis" | "obstruction" | "placement" | "capacity";
type Values = Record<string, unknown>;
interface Held { item: Kind; version: number; values: Values; by: number }
interface Thing { id: string; retentionDays?: number; label?: string; provisional?: boolean; name?: string; title?: string; lng?: number; fromDeviceId?: string; toDeviceId?: string; anchor?: { kind: string; deviceId?: string }; points?: unknown[] }
interface Floor { id: string; plan: Values; devices: Thing[]; routes: Thing[]; zones: Thing[]; surveyNotes: Thing[]; coverageArea?: unknown; coverageTargetHeight?: number }
type Project = { floors: Floor[] };
interface Found { item: Kind; id: string; object: Record<string, unknown> }

const DAY = OPERATION_ID_KEPT_MS;
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const AT = { lat: 41.8898, lng: -87.6366 };
const SQUARE = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([north, east]) => ({ lat: AT.lat + north! * 0.0001, lng: AT.lng + east! * 0.0001 }));
const CAMERA = {
  ...AT, height: 3.2, range: 28, lens: 4, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, catalogId: "camera-dome-4mp", status: "proposed",
  sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 2688, bearing: 180,
};
const cameraValues = { type: "camera", name: "Dome", model: "Generic", mounting: "", requirement: "", notes: "", ...CAMERA, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 };
const TEXTS: Record<Kind, string[]> = { device: ["name", "model", "mounting", "requirement", "notes"], obstruction: ["name"], route: ["name"], zone: ["name"], note: ["title", "notes"], analysis: [], placement: ["name", "filename"], capacity: [] };
/** What the store refuses of a value, as a name of a zone or a route, or a title, that the page takes and it does not. */
const BAD = "bad";

/** A drawing as an import reads it, without the place the person gives it. */
const drawingOf = (name: string) => ({ url: `data:image/png;base64,${name}`, ...AT, width: 140, height: 105, rotation: 0, opacity: 0.75, visible: true, locked: false, name, filename: `${name}.png` });
/** A retention that the store here refuses, as `BAD` of a text. */
const BAD_DAYS = 3000;

/** The devices that `values` of `item` name. */
const namedBy = (item: Kind, values: Values): string[] => ITEM_KINDS[item as "route"].names?.(values as never) ?? [];

/** `initial` is what the store holds as the two pages are opened. */
function world(seed: number, initial: [string, Held][] = []) {
  const random = randomFrom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const store = { items: new Map<string, Held>(initial), results: new Map<string, unknown>(), now: Date.parse(SERVER_TIME), used: new Set<string>() };
  const problems: string[] = [];
  /** The items that a person deleted or removed on a page. */
  const deleted = new Set<string>();
  /** Items that a request changed which came after its page had stopped waiting: a later edit may meet it as another's. */
  const cameLate = new Set<string>();
  const keyOf = (item: string, id: string) => `${item} ${id}`;

  const answered = (key: string, { item, version, values }: Held) => {
    const id = key.slice(item.length + 1);
    const texts = Object.fromEntries(TEXTS[item].map((name) => [name, nameOf(values[name] as string)]));
    const rows = item === "note" ? { measurements: (values.measurements as Values[]).map((row) => ({ ...row, label: nameOf(row.label as string) })) } : {};
    return { item, id, version, floorId: item === "capacity" ? null : FLOOR, values: structuredClone({ ...values, ...texts, ...rows }) } as unknown as SavedItem;
  };
  /** Each value that the store has held of each item. */
  const past = new Map<string, Values[]>();
  const remember = () => {
    for (const [key, { values }] of store.items) if (!past.get(key)?.includes(values)) past.set(key, [...(past.get(key) ?? []), values]);
  };
  const items = () => [...store.items].map(([key, held]) => answered(key, held));
  const contents = () => ({ id: PROJECT, name: "Plant", serverTime: new Date(store.now).toISOString(), buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: items() });

  function member(who: number) {
    const account = `account-${who + 1}`;
    const state = { session: account as string | null, role: "editor" as "editor" | "viewer" | null, owesSetup: false, may: true, clockLost: false, isLate: false };
    const requests: { body: Body; answer: (reply: unknown) => void }[] = [];
    const readings: ((read: unknown) => void)[] = [];
    const times: ((read: unknown) => void)[] = [];
    const late: Body[] = [];
    let putOff: (() => void)[] = [];
    let rows: (Row & { unsent?: boolean })[] = [];
    const taken: { type: string; label: string }[] = [];
    /** The version of each item whose values this page last saw, and every change it has sent. */
    const shownAt = new Map<string, number>([...store.items].map(([key, held]) => [key, held.version]));
    let marked = new Set<string>();
    /**
     * What was not saved when the right to edit was lost, as the run saw it itself, and that the person has not edited or
     * sent since by "Save again": the page sends nothing of it (version 6 story 2.3, E03-REQ-12).
     */
    const heldBack = new Set<string>();
    let listed: Row[] = [];
    const holdBack = () => { for (const { item, id } of listed) heldBack.add(`${item} ${id}`); };
    const sentChanges: Body["changes"][0][] = [];
    const isOwnValues = (key: string, now: Held) =>
      sentChanges.some((change) => keyOf(change.item, change.id) === key && (change.version ?? 0) + 1 === now.version && Object.entries(change.values ?? {}).every(([name, value]) => sameDesignValue(now.values[name], value)));

    /**
     * The analysis settings that this page has had on it. Settings are named by their floor, so one with the very values
     * of the page's own is the page's own: nothing of it is unseen.
     */
    const settingsShown: [Kind, Values][] = [];
    const hasShown = (item: Kind, values: Values) => settingsShown.some(([kind, shown]) => kind === item && sameDesignValue(shown, values));
    const keepSettings = () => {
      for (const found of things()) if (isOnlyOne(found.item)) settingsShown.push([found.item, valuesOn(found)]);
    };
    /** The store's answer to a request of this member's that reaches it now. */
    function handle(body: Body, isLate = false) {
      const [change] = body.changes as [Body["changes"][0] & { item: Kind }];
      const age = operationIdAge(body.operationId, store.now);
      if (age !== "ok") return refused(age);
      if (state.session === null) return refused("not_signed_in");
      if (state.owesSetup) return refused("two_step_setup_required");
      if (state.session !== body.accountId) return refused("account_changed");
      if (state.role !== "editor") return refused("access_changed");
      const first = store.results.get(body.operationId);
      if (first) return first;
      const key = keyOf(change.item, change.id);
      const now = store.items.get(key);
      const answerWith = (held: Held | null) => {
        const reply = { status: 200, body: { buildings: [], floors: [], items: held ? [answered(key, held)] : [], deleted: held ? [] : [{ item: change.item, id: change.id }] } };
        store.results.set(body.operationId, reply);
        return structuredClone(reply);
      };
      if (change.action === "delete") {
        if (!deleted.has(key)) problems.push(`a deletion that no person made: ${change.item}`);
        if (change.item === "device" || change.item === "note") problems.push(`a ${change.item}'s deletion was sent`);
        if (!now) return refused("item_not_found", { field: "changes.0.id" });
        if (now.version !== change.version) return refused("item_changed", { current: [] });
        if (now.by !== who && now.by !== -1 && shownAt.get(key) !== now.version && !isOwnValues(key, now)) problems.push(`a ${change.item} was deleted over a change that the page never showed`);
        remember();
        store.items.delete(key);
        return answerWith(null);
      }
      const values = { ...now?.values, ...change.values } as Values;
      // A waiting edit is never sent before what it names is saved. A change of other values names nothing.
      for (const id of namedBy(change.item, change.values!)) {
        if (!store.items.has(keyOf("device", id))) problems.push(`a ${change.item} was sent before its device was saved`);
      }
      const wrong = () => {
        if (change.item === "device" && (values.lng as number) < -180) return refused("invalid_input", { field: "changes.0.values.lng" });
        if (values.name === BAD && change.item !== "device") return refused("invalid_input", { field: "changes.0.values.name" });
        if (values.retentionDays === BAD_DAYS) return refused("invalid_input", { field: "changes.0.values.retentionDays" });
        if (values.title === BAD) return refused("invalid_input", { field: "changes.0.values.title" });
        if (change.item === "route" && values.fromDeviceId === values.toDeviceId) return refused("invalid_input", { field: "changes.0.values.toDeviceId" });
        return null;
      };
      if (change.action === "add") {
        if (isOnlyOne(change.item)) {
          if (now) return refused("item_changed", { current: [] });
        } else if (store.used.has(key)) return refused("item_exists", { field: "changes.0.id" });
        const bad = wrong();
        if (bad) return bad;
        store.used.add(key);
        const label = change.item === "device"
          ? { label: nextDeviceLabel([...store.items.values()].filter((held) => held.item === "device").map(({ values: held }) => ({ type: held.type as string, label: held.label as string })), "camera", DEVICE_PREFIXES.camera) }
          : {};
        const held = { item: change.item, version: 1, by: who, values: structuredClone({ ...values, ...label }) };
        store.items.set(key, held);
        return answerWith(held);
      }
      if (!now) return refused("item_not_found", { field: "changes.0.id" });
      if (now.version !== change.version) return refused("item_changed", { current: [] });
      const bad = wrong();
      if (bad) return bad;
      if (now.by !== who && now.by !== -1 && shownAt.get(key) !== now.version && !isOwnValues(key, now) && !(isOnlyOne(change.item) && hasShown(change.item, now.values))) problems.push(`a change of a ${change.item} made over a value of the other member's that the page never showed`);
      const held = { item: change.item, by: who, version: now.version + 1, values: structuredClone(values) };
      store.items.set(key, held);
      return answerWith(held);
    }

    let project = sharedProjectModel(contents()) as unknown as Project;
    const floor = () => project.floors[0]!;
    const things = () => itemsIn(project as never) as unknown as Found[];
    let pending: ((before: Project) => Project)[] = [];
    let isTaking = false;
    const commit = () => {
      const before = project;
      project = pending.reduce((all, update) => update(all), project);
      pending = [];
      if (project === before) return;
      keepSettings();
      see();
      isTaking = true;
      void queue.take(project);
      isTaking = false;
    };
    /** What the page has just as the store holds it is seen at that version: the queue counts it as saved (version 6 story 2.5, E05-REQ-03). */
    const see = () => {
      for (const { item, id, object } of itemsIn(project as never) as unknown as { item: Kind; id: string; object: never }[]) {
        const held = store.items.get(keyOf(item, id));
        if (held && Object.entries(ITEM_KINDS[item].values(object)).every(([name, value]) => sameDesignValue((held.values as Values)[name], value))) shownAt.set(keyOf(item, id), held.version);
      }
    };
    const later = (update: (before: Project) => Project) => {
      pending.push(update);
      if (!state.isLate) commit();
    };
    const act = (update: (before: Project) => Project) => {
      // What the person's own act changes, they may send.
      const objects = (of: Project) => new Map((itemsIn(of as never) as { item: string; id: string; object: unknown }[]).map(({ item, id, object }) => [`${item} ${id}`, object]));
      const [was, now] = [objects(project), objects(update(project))];
      for (const key of [...was.keys(), ...now.keys()]) if (was.get(key) !== now.get(key)) heldBack.delete(key);
      pending.push(update);
      commit();
    };
    const onFloor = (update: (before: Floor) => Floor) => act((before) => ({ ...before, floors: before.floors.map((one) => update(one)) }));
    const found = () => (state.role === null ? { kind: "notFound", message: "" } : { kind: "found", project: { ...contents(), role: state.role } });
    const read = () => (state.session === null ? { kind: "signedOut", message: "" } : state.session !== account ? { kind: "failed", otherAccount: true } : state.owesSetup ? { kind: "failed" } : found());
    const queue = createItemQueue({
      contents: contents(),
      accountId: account,
      mayEdit: () => state.may,
      onSignedOut: async () => null,
      onRole: (role: string | null) => void Promise.resolve().then(() => {
        const may = role === "editor";
        if (may === state.may) return;
        state.may = may;
        if (!may) holdBack();
        void (may ? queue.resume() : queue.mayEditChanged());
      }),
      onStates: (next: Row[]) => {
        // As the queue says it, before the page has drawn it.
        listed = next;
        marked = new Set(next.filter((row) => (row as { marked?: boolean }).marked).map(({ item, id }) => `${item} ${id}`));
        void ((isTaking ? void (rows = next) : later((before) => (rows = next, before))));
      },
      onPutBack: (back: unknown[]) => later((before) => withPutBack(before as never, back as never) as unknown as Project),
      onTakeIn: (values: { item: string; id: string }[]) => {
        for (const { item, id } of values) shownAt.set(keyOf(item, id), store.items.get(keyOf(item, id))!.version);
        later((before) => withTakenIn(before as never, values as never) as unknown as Project);
      },
      onNumbered: (given: { id: string; type: string; label: string }[]) => {
        taken.push(...given);
        later((before) => withNumbers(before as never, given as never, taken as never) as unknown as Project);
      },
      session: async () => (state.session === null ? { kind: "signedOut" } : { kind: "signedIn", accountId: state.session, ...(state.owesSetup ? { twoStepSetupRequired: true } : {}) }),
      later: (run: () => void) => void putOff.push(run),
      ask: (body: Body) => new Promise((resolve) => {
        // Nothing that is marked goes, but by the person's "Save again" or a new edit of theirs (version 6 story 2.3).
        const key = `${body.changes[0].item} ${body.changes[0].id}`;
        if (marked.has(key)) problems.push("a marked edit was sent");
        if (heldBack.has(key)) problems.push(`a held edit was sent by itself: ${body.changes[0].action} ${body.changes[0].item}`);
        sentChanges.push(body.changes[0]);
        requests.push({ body, answer: (reply: unknown) => {
          if ((reply as { body?: { error?: { code?: string } } } | null)?.body?.error?.code === "access_changed") holdBack();
          resolve(reply);
        } });
      }),
      look: (floors: string[]) => new Promise((resolve) => void readings.push((answer: unknown) => resolve(asRead(answer, floors)))),
      lookAtClock: () => new Promise((resolve) => void times.push(resolve)),
      clock: { now: () => (state.clockLost ? null : store.now), guess: () => store.now, set: () => void (state.clockLost = false) },
    } as never);
    queue.open();
    void queue.take(project);

    const isUnsent = (item: string, id: string) => queue.isUnsent({ item, id } as never);
    /** The page's own change of one object of a list. */
    const editIn = (list: "devices" | "routes" | "zones" | "surveyNotes", id: string, part: Partial<Thing>) =>
      onFloor((one) => ({ ...one, [list]: one[list].map((thing) => (thing.id === id ? { ...thing, ...part } : thing)) }));
    const addTo = (list: "routes" | "zones" | "surveyNotes", thing: Thing) => onFloor((one) => ({ ...one, [list]: [...(one[list] ?? []), thing] }));

    return {
      /** The person presses "Save again": what the list offers may go. */
      saveAgain() {
        for (const { item, id, again } of listed as (Row & { again?: boolean })[]) if (again) heldBack.delete(`${item} ${id}`);
        void queue.sendAgain();
      },
      state, requests, readings, times, late, queue, handle, read, found, commit, floor, things, editIn, addTo, onFloor,
      isBehind: () => pending.length > 0,
      rows: () => rows,
      waits: () => putOff.length,
      project: () => project,
      async pass() {
        const now = putOff;
        putOff = [];
        for (const run of now) run();
        await settled();
      },
      place() {
        const capacity = { networked: true, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 };
        const device = { id: uuid(), provisional: true, type: "camera", name: "Dome", model: "Generic", mounting: "", requirement: "", notes: "", ...CAMERA, capacity };
        act((before) => withPlaced(before as never, FLOOR, device as never, "C", taken as never) as unknown as Project);
      },
      route(from: string, to: string) {
        const id = uuid();
        addTo("routes", { id, name: "Route", fromDeviceId: from, toDeviceId: to, via: [], cableType: "cat6", slackPercent: 10 } as never);
        return id;
      },
      note(anchor: Values) {
        const id = uuid();
        addTo("surveyNotes", { id, title: "Note", notes: "", anchor, measurements: [], photos: [] } as never);
        return id;
      },
      zone() {
        const id = uuid();
        addTo("zones", { id, name: "Zone", type: "other", targetLevel: null, targetPercent: 90, points: SQUARE } as never);
        return id;
      },
      /** As the page changes the floor's plan: an import, a move, or the same file imported again. */
      drawing(part: Values) {
        onFloor((one) => ({ ...one, plan: { ...one.plan, ...part } }));
      },
      settings(part: Partial<Floor>) {
        onFloor((one) => ({ ...one, ...part }));
      },
      /** As the Capacity window changes the retention. */
      retain(retentionDays: number) {
        act((before) => ({ ...before, capacity: { retentionDays } }));
      },
      /** As the page deletes a route or a zone. */
      delete(list: "routes" | "zones", id: string) {
        deleted.add(keyOf(list === "routes" ? "route" : "zone", id));
        onFloor((one) => ({ ...one, [list]: one[list].filter((thing) => thing.id !== id) }));
      },
      /** As App.jsx's `removeDevice`, offered only for a device that the store has nothing of. */
      remove(id: string) {
        if (!isUnsent("device", id)) return false;
        const device = floor().devices.find((one) => one.id === id)!;
        const held = new Map(things().filter(({ item }) => item === "route" || item === "note").map((one) => [keyOf(one.item, one.id), queue.stored(one as never)]));
        const stored = ((item: string, objectId: string) => held.get(keyOf(item, objectId))) as never;
        // As the page does it, on the state as it is by then: with what answers have it show and it has not drawn yet.
        onFloor((before) => {
          const next = withoutDevice(before as never, device as never, stored) as unknown as Floor;
          // What goes with the device, the person has removed with it; a route that the store has, or may have, stays.
          for (const route of before.routes) {
            if (!next.routes.some((one) => one.id === route.id)) {
              if (store.items.has(keyOf("route", route.id))) problems.push("a saved route went with a removed device");
              deleted.add(keyOf("route", route.id));
            }
          }
          if (next.surveyNotes.length !== (before.surveyNotes ?? []).length) problems.push("a note went with a removed device");
          return next;
        });
        return true;
      },
    };
  }
  const members = [member(0), member(1)];
  return { random, pick, store, past, remember, problems, cameLate, deleted, members, keyOf };
}

type World = ReturnType<typeof world>;
type Member = World["members"][number];

/** The page's values of an item, as they are saved. */
const valuesOn = ({ item, object }: Found) => ITEM_KINDS[item as "route"].values(object as never) as Values;
const sameInStore = (found: Found, held: Held) => Object.entries(valuesOn(found)).every(([name, value]) => sameDesignValue(held.values[name], value));

/** What must hold after every step of a run. */
function check(run: World, where: string) {
  expect(run.problems, where).toEqual([]);
  run.remember();
  for (const [who, member] of run.members.entries()) {
    const at = `${where}, member ${who}`;
    const floor = member.floor();
    const devices = new Set(floor.devices.map(({ id }) => id));
    // A route or a note always names a device that the page has: a project file and a report could not be made of another.
    for (const found of member.things()) {
      for (const id of namedBy(found.item, valuesOn(found))) expect(devices.has(id), `${at}: a ${found.item} names a device that is not on the page`).toBe(true);
    }
    const rows = new Map(member.rows().map((row) => [run.keyOf(row.item, row.id), row]));
    for (const found of member.things()) {
      const key = run.keyOf(found.item, found.id);
      if (rows.has(key)) continue;
      const held = run.store.items.get(key);
      // The other member's later change or deletion of one both have is not shown until story 2.4.
      if (!held) {
        expect(run.deleted.has(key), `${at}: a ${found.item} with no line is in the store`).toBe(true);
        continue;
      }
      if (held.by !== 1 - who) expect(sameInStore(found, held), `${at}: Saved, and so in the store as on the page: ${found.item}`).toBe(true);
      // Whoever wrote it last, what reads Saved is something the store has held.
      expect(run.past.get(key)!.some((values) => sameInStore(found, { ...held, values })), `${at}: Saved, and never in the store: ${found.item}`).toBe(true);
    }
    for (const found of member.things()) {
      const reason = rows.get(run.keyOf(found.item, found.id))?.reason;
      // It waits only for a device that is itself not known to be saved.
      if (isWaiting(reason)) expect(namedBy(found.item, valuesOn(found)).some((id) => rows.has(run.keyOf("device", id))), `${at}: a ${found.item} waits for nothing`).toBe(true);
    }
    for (const { state, reason } of member.rows()) expect(Boolean(reason), `${at}: a reason for every row but Saving`).toBe(state !== SAVING);
    const [state, count] = [CONFLICT, UNSAVED].map((one) => [one, member.rows().filter((row) => row.state === one).length] as const).find(([, many]) => many) ?? [];
    if (state) expect(projectState(notSaved(member.rows())), at).toEqual({ state, count });
  }
}

function arriveLate(run: World, member: Member) {
  const body = member.late.shift()!;
  const isNew = !run.store.results.has(body.operationId);
  const change = body.changes[0];
  if ((member.handle(body, true) as { status: number }).status === 200 && isNew) run.cameLate.add(run.keyOf(change.item, change.id));
}

const OPEN = ["updating", "data_newer_than_build", "update_not_completed", "may_have_been_saved"] as const satisfies readonly RefusalCode[];
const CONFLICTS = new Set<string>([REASONS.changed, REASONS.changedSince, REASONS.deleted, REASONS.deletedSince, REASONS.used]);
const isWaiting = (reason = "") => reason.startsWith("Waiting for ");

/** An edit of the person's, drawn at random: a device, or what names one or lies beside it. */
function editOnce(run: World, member: Member) {
  const { random, pick } = run;
  const floor = member.floor();
  const devices = floor.devices.map(({ id }) => id);
  const routes = floor.routes ?? [];
  const notes = floor.surveyNotes ?? [];
  const zones = floor.zones ?? [];
  const what = random();
  if (what < 0.13 && devices.length < 5) member.place();
  else if (what < 0.2 && devices.length > 0) member.remove(pick(devices));
  // A longitude past 180 degrees is refused, so that a device is often one that the store does not have.
  else if (what < 0.29 && devices.length > 0) member.editIn("devices", pick(devices), { lng: pick([AT.lng, -190]) });
  else if (what < 0.37 && devices.length > 1) {
    const from = pick(devices);
    member.route(from, pick(devices.filter((id) => id !== from)));
  } else if (what < 0.47 && routes.length > 0) {
    const route = pick(routes);
    const end = pick(devices.filter((id) => id !== route.fromDeviceId && id !== route.toDeviceId));
    member.editIn("routes", route.id, pick([end ? { toDeviceId: end } : { name: "R2" }, end ? { fromDeviceId: end } : { name: "R3" }, { name: pick(["Route", "R1", BAD]) }]));
  } else if (what < 0.5 && routes.length > 0) member.delete("routes", pick(routes).id);
  else if (what < 0.58 && notes.length < 4) member.note(devices.length > 0 && random() < 0.8 ? { kind: "device", deviceId: pick(devices) } : { kind: "point", ...AT });
  else if (what < 0.66 && notes.length > 0) member.editIn("surveyNotes", pick(notes).id, { title: pick(["Note", "N1", "N2", BAD]) });
  else if (what < 0.7 && zones.length < 3) member.zone();
  else if (what < 0.76 && zones.length > 0) member.editIn("zones", pick(zones).id, { name: pick(["Zone", "Z1", BAD]) });
  else if (what < 0.78 && zones.length > 0) member.delete("zones", pick(zones).id);
  else if (what < 0.9) member.settings(pick([{ coverageTargetHeight: pick([0, 1, 2]) }, { coverageArea: { points: SQUARE } }, { coverageArea: null }]));
  else if (what < 0.93) member.retain(pick([30, 45, 60, BAD_DAYS]));
  else if (!floor.plan.filename) member.drawing(drawingOf(pick(["A", "B"])));
  else member.drawing(pick([{ lng: pick([AT.lng, AT.lng + 0.001]) }, { opacity: pick([0.3, 0.75]) }, { visible: false }, { locked: true }, { name: pick(["A", "East", BAD]) }, drawingOf(pick(["A", "B"])), { url: "data:image/png;base64,again" }]));
}

/** A route or a zone that the page shows again as its deletion was refused for the role. */
const takenBack = (member: Member) =>
  member.rows().find((row) => row.reason === REASONS.access && (row.item === "route" || row.item === "zone") && member.things().some(({ id }) => id === row.id));

/** What a store holds that two members then edit at once: devices, routes, a zone, notes and a drawing's placement. */
function sharedStore(): [string, Held][] {
  const [one, two, three] = [uuid(), uuid(), uuid()];
  const held = (item: Kind, values: Values, id: string = uuid()): [string, Held] => [`${item} ${id}`, { item, version: 1, by: -1, values }];
  const route = (from: string, to: string) => held("route", { name: "Route", fromDeviceId: from, toDeviceId: to, via: [], cableType: "cat6", slackPercent: 10 });
  const note = (anchor: Values) => held("note", { title: "Note", notes: "", anchor, measurements: [] });
  const { url, ...placement } = drawingOf("A");
  return [
    ...[one, two, three].map((id, n) => held("device", { ...cameraValues, label: `C-0${n + 1}` }, id)),
    route(one, two),
    route(two, three),
    held("zone", { name: "Zone", type: "other", targetLevel: null, targetPercent: 90, points: SQUARE }),
    note({ kind: "device", deviceId: one }),
    note({ kind: "point", ...AT }),
    held("placement", { ...placement, sourcePdf: null }, FLOOR),
    held("capacity", { retentionDays: 30 }, PROJECT),
  ];
}

async function randomRun(seed: number, initial: [string, Held][] = []) {
  const run = world(seed, initial);
  const { random, pick, store, members } = run;
  const isGarbled = seed % 4 === 0;
  await settled();
  const recover = async (who: number) => {
    const member = members[who]!;
    Object.assign(member.state, { session: `account-${who + 1}`, owesSetup: false, role: "editor", may: true });
    void member.queue.resume();
    // And presses "Save again" for what was marked when the role went (version 6 story 2.3, E03-REQ-13).
    member.saveAgain();
    await settled();
  };
  for (const member of members) member.state.isLate = true;
  for (let step = 0; step < 220; step += 1) {
    const who = random() < 0.5 ? 0 : 1;
    const member = members[who]!;
    const what = random();
    const { requests, readings, times, late, state } = member;
    if (member.isBehind() && random() < 0.4) {
      member.commit();
      await settled();
    } else if (requests.length > 0 && what < 0.4) {
      const { body, answer } = requests.shift()!;
      const how = isGarbled && random() < 0.7 ? 0.85 : random();
      let reply: unknown;
      if (how < 0.6) reply = member.handle(body);
      else {
        reply = how < 0.72 ? NO_ANSWER : how < 0.84 ? refused(pick(OPEN)) : how < 0.92 ? { status: 200, body: "saved" } : null;
        const made = random();
        if (reply !== null && made < 0.45) member.handle(body);
        else if (reply !== null && made < 0.7) late.push(body);
        if (reply === null) {
          pick([() => { state.session = null; }, () => { state.owesSetup = true; }, () => { state.session = "account-9"; }, () => { state.role = "viewer"; }, () => { state.role = null; }])();
          reply = member.handle(body);
        }
      }
      answer(reply);
      await settled();
    } else if (readings.length > 0 && what < 0.4) {
      const how = random();
      readings.shift()!(how < 0.7 ? member.read() : how < 0.9 ? { kind: "failed" } : { kind: "failed", otherAccount: true });
      await settled();
    } else if (times.length > 0 && what < 0.4) {
      times.shift()!(random() < 0.5 ? { kind: "failed" } : member.found());
      await settled();
    } else if (what < 0.45) await member.pass();
    else if (what < 0.49 && late.length > 0) arriveLate(run, member);
    else if (what < 0.5) { store.now += DAY + 60_000; store.results.clear(); }
    else if (what < 0.51) state.clockLost = true;
    else if (what < 0.57) await recover(who);
    else if (state.may) {
      editOnce(run, member);
      await settled();
    }
    check(run, `seed ${seed}, step ${step}`);
  }
  // From here on everything answers, and every edit settles by itself.
  for (const member of members) member.state.isLate = false, member.commit();
  await recover(0);
  await recover(1);
  for (const member of members) while (member.late.length > 0) arriveLate(run, member);
  for (let turn = 0; turn < 900; turn += 1) {
    let moved = false;
    for (const [who, member] of members.entries()) {
      if (member.requests.length > 0) { const { body, answer } = member.requests.shift()!; answer(member.handle(body)); moved = true; }
      else if (member.readings.length > 0) { member.readings.shift()!(member.read()); moved = true; }
      else if (member.times.length > 0) { member.times.shift()!(member.found()); moved = true; }
      else if (member.waits() > 0) { await member.pass(); moved = true; }
      // A deletion that was taken back as the role was gone is listed until the person deletes again (E01-REQ-27).
      else if (takenBack(member)) {
        const row = takenBack(member)!;
        await recover(who);
        if (row.item === "route" || row.item === "zone") member.delete(row.item === "route" ? "routes" : "zones", row.id);
        moved = true;
      } else if (member.rows().some(({ again, reason }) => again || reason === REASONS.access || reason === REASONS.mayBeAccess)) { await recover(who); moved = true; }
      else {
        // The person puts right what the store refused: a device that stands astray is moved back or removed, a name typed anew.
        const astray = member.floor().devices.find(({ lng }) => lng! < -180);
        const isRefused = (id: string) => member.rows().some((row) => row.id === id && row.reason?.startsWith("not saved: the server did not accept"));
        const bad = member.things().find(({ id, object }) => (object.name === BAD || object.title === BAD || object.retentionDays === BAD_DAYS) && isRefused(id));
        if (astray && !(random() < 0.5 && member.remove(astray.id))) { member.editIn("devices", astray.id, { lng: AT.lng }); moved = true; }
        else if (astray) moved = true;
        else if (bad) {
          const list = bad.item === "route" ? "routes" : bad.item === "zone" ? "zones" : "surveyNotes";
          if (bad.item === "capacity") member.retain(90);
          else if (bad.item === "placement") member.drawing({ name: "Put right" });
          else member.editIn(list, bad.id, bad.item === "note" ? { title: "Put right" } : { name: "Put right" });
          moved = true;
        }
      }
      await settled();
      check(run, `seed ${seed}, at the end, turn ${turn}, member ${who}`);
    }
    if (!moved) break;
  }
  return run;
}

/** After a run has come to rest: nothing waits, and what is not saved says that someone else changed or deleted it. */
function atRest(run: World, seed: number, seen: Set<string>) {
  for (const [who, member] of run.members.entries()) {
    const where = `seed ${seed}, member ${who}`;
    expect([member.requests.length, member.readings.length, member.waits()], `${where}: it comes to rest`).toEqual([0, 0, 0]);
    for (const { item, id, reason } of member.rows()) {
      seen.add(reason!);
      // A page whose replies are all unreadable may be told that the server does not accept an edit: a device so refused
      // still holds what names it.
      const allowed = CONFLICTS.has(reason!) || (seed % 4 === 0 && (reason === REASONS.refused || isWaiting(reason)));
      expect(allowed, `${where}: ${item} ${id}: ${reason}`).toBe(true);
    }
  }
}

describe("routes, notes, zones, analysis settings, drawing placements and capacity settings, two members at once (E01-REQ-12, 28, 58; INV-2 to 4)", () => {
  const RUNS = 150;

  it("220 random steps each: nothing is sent before what it names is saved, nothing saved is deleted with a removed device, nothing waits for good and in the end every edit is Saved or says why", async () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const run = await randomRun(seed);
      atRest(run, seed, seen);
    }
    expect(seen).toContain(REASONS.changed);
  }, 600_000);

  it("the same over a store that holds devices, routes, a zone, notes and a placement, which both edit at once", async () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const run = await randomRun(seed, sharedStore());
      atRest(run, seed, seen);
    }
    expect(seen).toContain(REASONS.changed);
  }, 600_000);
});

describe("an edit that waits for a device (E01-REQ-28, 58; INV-3)", () => {
  /** A member alone, on a store that has two cameras, a route between them and a note on the first. */
  async function alone() {
    const [one, two, route, note] = [uuid(), uuid(), uuid(), uuid()];
    const run = world(1, [
      [`device ${one}`, { item: "device", version: 1, by: -1, values: { ...cameraValues, label: "C-01" } }],
      [`device ${two}`, { item: "device", version: 1, by: -1, values: { ...cameraValues, label: "C-02" } }],
      [`route ${route}`, { item: "route", version: 1, by: -1, values: { name: "Saved route", fromDeviceId: one, toDeviceId: two, via: [], cableType: "cat6", slackPercent: 10 } }],
      [`note ${note}`, { item: "note", version: 1, by: -1, values: { title: "Saved note", notes: "", anchor: { kind: "device", deviceId: one }, measurements: [] } }],
    ]);
    await settled();
    return { run, member: run.members[0]!, one, two, route, note };
  }
  /** A member alone on an empty floor, with a camera placed and its request taken. */
  async function placed() {
    const run = world(1);
    const member = run.members[0]!;
    await settled();
    member.place();
    await settled();
    return { run, member, camera: member.floor().devices[0]!.id, first: member.requests.shift()! };
  }
  const answerAll = async (member: Member) => {
    const sent: Body["changes"][0][] = [];
    while (member.requests.length > 0) {
      const { body, answer } = member.requests.shift()!;
      sent.push(body.changes[0]);
      answer(member.handle(body));
      await settled();
    }
    return sent;
  };
  const rowOf = (member: Member, id: string) => member.rows().find((row) => row.id === id);

  it("a route and a note on a camera whose answer is held back wait for it by its name, hold back no other item, and are sent after it, in the order made", async () => {
    const { run, member, camera, first } = await placed();
    member.place();
    await settled();
    const other = member.floor().devices[1]!.id;
    const route = member.route(camera, other);
    const note = member.note({ kind: "device", deviceId: camera });
    const zone = member.zone();
    await settled();
    expect(member.requests, "one at a time").toEqual([]);
    expect([rowOf(member, route), rowOf(member, note)].map((row) => [row!.state, row!.reason])).toEqual(Array(2).fill([UNSAVED, "Waiting for Dome to be saved."]));
    first.answer(member.handle(first.body));
    await settled();
    const sent = await answerAll(member);
    expect(sent.map(({ item, id }) => [item, id])).toEqual([["device", other], ["route", route], ["note", note], ["zone", zone]]);
    expect([member.rows(), run.problems]).toEqual([[], []]);
  });

  it("with the camera refused both stay waiting, what was made after them goes, and nothing of them is sent; removed, the route goes with it and the note is saved as a pin at its place", async () => {
    const { run, member, camera, first } = await placed();
    member.place();
    await settled();
    const other = member.floor().devices[1]!.id;
    const route = member.route(camera, other);
    const note = member.note({ kind: "device", deviceId: camera });
    first.answer(refused("invalid_input", { field: "changes.0.values.lng" }));
    await settled();
    const zone = member.zone();
    await settled();
    expect((await answerAll(member)).map(({ id }) => id)).toEqual([other, zone]);
    expect([rowOf(member, route)!.reason, rowOf(member, note)!.reason]).toEqual(Array(2).fill("Waiting for Dome to be saved."));
    await member.pass();
    expect(member.requests).toEqual([]);
    expect(member.remove(camera)).toBe(true);
    await settled();
    const sent = await answerAll(member);
    expect(sent).toEqual([expect.objectContaining({ action: "add", item: "note", id: note })]);
    expect(sent[0]!.values!.anchor).toEqual({ kind: "point", ...AT });
    expect(member.floor().routes).toEqual([]);
    expect([member.rows(), run.problems]).toEqual([[], []]);
  });

  it("a saved route and a saved note pointed at a camera that was refused go back to what is saved when it is removed: nothing is sent and nothing is deleted", async () => {
    const { run, member, one, two, route, note } = await alone();
    member.place();
    await settled();
    const camera = member.floor().devices[2]!.id;
    const first = member.requests.shift()!;
    member.editIn("routes", route, { toDeviceId: camera });
    member.editIn("surveyNotes", note, { anchor: { kind: "device", deviceId: camera } });
    first.answer(refused("invalid_input", { field: "changes.0.values.lng" }));
    await settled();
    expect([member.requests, rowOf(member, route)!.state, rowOf(member, note)!.state]).toEqual([[], UNSAVED, UNSAVED]);
    member.remove(camera);
    await settled();
    expect(member.requests).toEqual([]);
    expect(member.floor().routes).toMatchObject([{ id: route, fromDeviceId: one, toDeviceId: two, name: "Saved route" }]);
    expect(member.floor().surveyNotes).toMatchObject([{ id: note, anchor: { kind: "device", deviceId: one } }]);
    expect([member.rows(), run.problems, run.store.items.size]).toEqual([[], [], 4]);
  });

  it("a route whose addition is on its way and was then pointed at a new camera goes back to the ends it was sent with", async () => {
    const { run, member, one, two } = await alone();
    const route = member.route(two, one);
    await settled();
    const sending = member.requests.shift()!;
    member.place();
    await settled();
    const camera = member.floor().devices[2]!.id;
    member.editIn("routes", route, { toDeviceId: camera });
    await settled();
    expect(member.queue.stored({ item: "route", id: route } as never)).toMatchObject({ fromDeviceId: two, toDeviceId: one });
    // The camera has not gone yet, as one request is on its way at a time.
    expect(member.remove(camera)).toBe(true);
    await settled();
    sending.answer(member.handle(sending.body));
    await settled();
    expect(await answerAll(member)).toEqual([]);
    expect(member.floor().routes.find(({ id }) => id === route)).toMatchObject({ fromDeviceId: two, toDeviceId: one });
    expect([member.rows(), run.problems]).toEqual([[], []]);
  });

  const refusedCamera = () => refused("invalid_input", { field: "changes.0.values.lng" });

  it("the other end of a saved route, changed to a saved device while the route waits, stays when the refused camera is removed; both go back when the two would be one", async () => {
    for (const [other, ends, values] of [["third", ["third", "two"], { fromDeviceId: "third" }], ["two", ["one", "two"], null]] as const) {
      const { member, one, two, route } = await alone();
      member.place();
      await settled();
      await answerAll(member);
      const third = member.floor().devices[2]!.id;
      const ids = { one, two, third };
      member.place();
      await settled();
      const camera = member.floor().devices[3]!.id;
      member.requests.shift()!.answer(refusedCamera());
      await settled();
      member.editIn("routes", route, { toDeviceId: camera });
      await settled();
      member.editIn("routes", route, { fromDeviceId: ids[other] });
      await settled();
      expect(member.remove(camera)).toBe(true);
      await settled();
      const sent = await answerAll(member);
      expect([member.floor().routes[0]!.fromDeviceId, member.floor().routes[0]!.toDeviceId], other).toEqual(ends.map((end) => ids[end]));
      expect([member.rows(), sent.map((change) => change.values)], other).toEqual([[], values ? [{ fromDeviceId: third }] : []]);
    }
  });

  it("a route added without an answer, then pointed by someone else at a device this page does not show, keeps its ends", async () => {
    const { run, member, one, two } = await alone();
    const route = member.route(one, two);
    await settled();
    const first = member.requests.shift()!;
    member.handle(first.body);
    first.answer(NO_ANSWER);
    await settled();
    const theirs = uuid();
    run.store.items.set(run.keyOf("device", theirs), { item: "device", version: 1, by: 1, values: { ...cameraValues, label: "C-09" } });
    const held = run.store.items.get(run.keyOf("route", route))!;
    run.store.items.set(run.keyOf("route", route), { ...held, version: 2, by: 1, values: { ...held.values, toDeviceId: theirs } });
    run.store.now += DAY + 60_000;
    await member.pass();
    member.readings.shift()!(member.read());
    await settled();
    expect(rowOf(member, route)?.reason).toBe(REASONS.changedSince);
    expect(member.floor().routes.find(({ id }) => id === route)).toMatchObject({ fromDeviceId: one, toDeviceId: two });
    expect(member.requests).toEqual([]);
  });

  it("a change of the floor that is none of its settings does not have a stopped queue go on", async () => {
    const { member } = await alone();
    member.settings({ coverageTargetHeight: 1 });
    await settled();
    await answerAll(member);
    member.zone();
    await settled();
    member.state.session = null;
    const { body, answer } = member.requests.shift()!;
    answer(member.handle(body));
    await settled();
    expect(member.rows().map(({ reason }) => reason)).toEqual([REASONS.signedOut]);
    member.settings({ elevation: 3 } as never);
    await settled();
    expect(member.requests).toEqual([]);
  });

  it("settings of this page that were made, and changed by another page since, may have been saved", async () => {
    const run = world(1);
    const one = run.members[0]!;
    await settled();
    one.settings({ coverageTargetHeight: 1 });
    await settled();
    const first = one.requests.shift()!;
    one.handle(first.body);
    first.answer(NO_ANSWER);
    await settled();
    const key = run.keyOf("analysis", FLOOR);
    const held = run.store.items.get(key)!;
    run.store.items.set(key, { ...held, version: 2, by: 1, values: { ...held.values, targetHeight: 2 } });
    run.store.now += DAY + 60_000;
    await one.pass();
    one.readings.shift()!(one.read());
    await settled();
    expect(one.rows().map(({ reason }) => reason)).toEqual([REASONS.changedSince]);
    expect(one.requests).toEqual([]);
  });

  it("a saved route that someone else pointed at a device this page does not show goes back to what it last sent, not to that device, when a refused camera is removed", async () => {
    const { run, member, one, two } = await alone();
    const route = member.route(one, two);
    await settled();
    const first = member.requests.shift()!;
    member.handle(first.body);
    first.answer(NO_ANSWER);
    await settled();
    // Someone else points it at a device of their own.
    const theirs = uuid();
    run.store.items.set(run.keyOf("device", theirs), { item: "device", version: 1, by: 1, values: { ...cameraValues, label: "C-09" } });
    const held = run.store.items.get(run.keyOf("route", route))!;
    run.store.items.set(run.keyOf("route", route), { ...held, version: 2, by: 1, values: { ...held.values, toDeviceId: theirs } });
    member.place();
    await settled();
    const camera = member.floor().devices[2]!.id;
    member.editIn("routes", route, { toDeviceId: camera });
    await settled();
    member.requests.shift()!.answer(refusedCamera());
    await settled();
    run.store.now += DAY + 60_000;
    await member.pass();
    member.readings.shift()!(member.read());
    await settled();
    expect(rowOf(member, route)!.reason).toBe(REASONS.changed);
    expect(member.remove(camera)).toBe(true);
    await settled();
    expect(member.floor().routes.find(({ id }) => id === route)).toMatchObject({ fromDeviceId: one, toDeviceId: two });
    expect([member.requests, run.problems]).toEqual([[], []]);
  });

  it("a deletion taken back after its camera was removed shows the route with the ends that it was sent with, and nothing waits for the camera", async () => {
    const { run, member, one, two } = await alone();
    const route = member.route(one, two);
    await settled();
    member.requests.shift()!.answer(NO_ANSWER);
    await settled();
    member.place();
    await settled();
    const camera = member.floor().devices[2]!.id;
    member.requests.shift()!.answer(refusedCamera());
    await settled();
    member.editIn("routes", route, { toDeviceId: camera });
    member.delete("routes", route);
    expect(member.remove(camera)).toBe(true);
    await settled();
    member.state.role = "viewer";
    member.state.may = false;
    void member.queue.mayEditChanged();
    await settled();
    expect(member.floor().routes.find(({ id }) => id === route)).toMatchObject({ fromDeviceId: one, toDeviceId: two });
    member.state.role = "editor";
    member.state.may = true;
    void member.queue.resume();
    await settled();
    expect(member.rows().map(({ reason }) => reason).filter((reason) => reason?.startsWith("Waiting"))).toEqual([]);
    expect(run.problems).toEqual([]);
  });

  it("settings whose first addition arrives after a later one was refused are found to be this page's own, not another's", async () => {
    const run = world(1);
    const member = run.members[0]!;
    await settled();
    member.settings({ coverageTargetHeight: 1 });
    await settled();
    const first = member.requests.shift()!;
    // Four answers that the page cannot read have it read the project, which does not hold them.
    let request = first;
    for (let turn = 0; turn < 4; turn += 1) {
      request.answer({ status: 200, body: "saved" });
      await settled();
      if (turn < 3) {
        await member.pass();
        request = member.requests.shift()!;
      }
    }
    member.readings.shift()!(member.read());
    await settled();
    member.requests.shift()!.answer(refused("invalid_input", { field: "changes.0.values.targetHeight" }));
    await settled();
    member.handle(first.body, true);
    member.settings({ coverageTargetHeight: 2 });
    await settled();
    for (let turn = 0; turn < 3; turn += 1) {
      await answerAll(member);
      while (member.readings.length > 0) {
        member.readings.shift()!(member.read());
        await settled();
      }
    }
    expect([member.rows(), [...run.store.items.values()].map(({ values }) => values.targetHeight), run.problems]).toEqual([[], [2], []]);
  });

  it("a drawing's placement is one change for each edit of it, the image in none of them; the same image again sends nothing (E01-REQ-37, 39)", async () => {
    const run = world(1);
    const member = run.members[0]!;
    await settled();
    const sent: Body["changes"][0][] = [];
    for (const part of [drawingOf("A"), { lat: AT.lat + 0.001 }, { rotation: 12 }, { width: 70, height: 52.5 }, { opacity: 0.4 }, { locked: true }]) {
      member.drawing(part);
      await settled();
      sent.push(...(await answerAll(member)));
    }
    expect(sent.map(({ action, item, values }) => [action, item, Object.keys(values!).sort().join()])).toEqual([
      ["add", "placement", "filename,height,lat,lng,locked,name,opacity,rotation,sourcePdf,visible,width"],
      ["change", "placement", "lat"],
      ["change", "placement", "rotation"],
      ["change", "placement", "height,width"],
      ["change", "placement", "opacity"],
      ["change", "placement", "locked"],
    ]);
    expect(JSON.stringify(sent)).not.toContain("data:");
    member.drawing({ url: "data:image/png;base64,again" });
    await settled();
    expect([member.requests, member.rows(), run.problems]).toEqual([[], [], []]);
  });

  it("two pages that import the first drawing of one floor at once: the second is in conflict as changed by someone else, and writes nothing over the first", async () => {
    const run = world(1);
    const [one, two] = run.members as [Member, Member];
    await settled();
    one.drawing(drawingOf("A"));
    two.drawing(drawingOf("B"));
    await settled();
    await answerAll(one);
    await answerAll(two);
    expect(two.rows().map(({ item, state, reason }) => [item, state, reason])).toEqual([["placement", CONFLICT, REASONS.changed]]);
    expect([...run.store.items.values()].map(({ version, values }) => [version, values.filename])).toEqual([[1, "A.png"]]);
    expect([two.floor().plan.filename, run.problems]).toEqual(["B.png", []]);
    expect(placeOf({ item: "placement", id: FLOOR, floorId: FLOOR } as never, two.project() as never)).toEqual({ floorId: FLOOR, select: { kind: "plan" }, at: AT });
  });

  it("a note is offered for removal only while the store has nothing of it", async () => {
    const { member, camera, first } = await placed();
    const note = member.note({ kind: "device", deviceId: camera });
    await settled();
    expect(rowOf(member, note)!.unsent).toBe(true);
    first.answer(member.handle(first.body));
    await settled();
    expect([rowOf(member, note)!.unsent, member.queue.isUnsent({ item: "note", id: note } as never)]).toEqual([undefined, false]);
    await answerAll(member);
    expect(member.queue.isUnsent({ item: "note", id: note } as never)).toBe(false);
  });

  it("a floor's first settings made by two pages: the second says that someone else changed it, also after an answer that was lost, and writes nothing over the first", async () => {
    for (const lost of [false, true]) {
      const run = world(1);
      const [one, two] = run.members as [Member, Member];
      await settled();
      one.settings({ coverageTargetHeight: 1 });
      two.settings({ coverageTargetHeight: 2 });
      await settled();
      await answerAll(one);
      const request = two.requests.shift()!;
      if (lost) {
        request.answer(NO_ANSWER);
        await settled();
        await two.pass();
      } else {
        request.answer(two.handle(request.body));
        await settled();
      }
      await answerAll(two);
      while (two.readings.length > 0) {
        two.readings.shift()!(two.read());
        await settled();
      }
      expect(two.rows().map(({ item, reason }) => [item, reason]), String(lost)).toEqual([["analysis", REASONS.changed]]);
      expect([...run.store.items.values()].map(({ version, values }) => [version, values.targetHeight])).toEqual([[1, 1]]);
      expect([two.floor().coverageTargetHeight, run.problems]).toEqual([2, []]);
    }
  });

  it("a first addition of settings that was lost, not found and then made by another page is not taken for this page's own", async () => {
    const run = world(1);
    const [one, two] = run.members as [Member, Member];
    await settled();
    one.settings({ coverageTargetHeight: 1 });
    await settled();
    one.requests.shift()!.answer(NO_ANSWER);
    await settled();
    two.settings({ coverageTargetHeight: 2 });
    await settled();
    await answerAll(two);
    // Too old to send again: the project is read for it, and holds the other's at version 1.
    run.store.now += DAY + 60_000;
    await one.pass();
    one.readings.shift()!(one.read());
    await settled();
    expect(one.rows().map(({ reason }) => reason)).toEqual([REASONS.changed]);
    expect(one.requests).toEqual([]);
  });

  it("capacity settings made by two pages: the second says that someone else changed them, also after an answer that was lost, and writes nothing over the first (E01-REQ-42)", async () => {
    for (const lost of [false, true]) {
      const run = world(1);
      const [one, two] = run.members as [Member, Member];
      await settled();
      one.retain(45);
      two.retain(60);
      await settled();
      await answerAll(one);
      const request = two.requests.shift()!;
      expect([request.body.changes[0].action, request.body.changes[0].id]).toEqual(["add", PROJECT]);
      if (lost) {
        request.answer(NO_ANSWER);
        await settled();
        await two.pass();
      } else {
        request.answer(two.handle(request.body));
        await settled();
      }
      await answerAll(two);
      while (two.readings.length > 0) {
        two.readings.shift()!(two.read());
        await settled();
      }
      expect(two.rows().map(({ item, reason }) => [item, reason]), String(lost)).toEqual([["capacity", REASONS.changed]]);
      expect([...run.store.items.values()].map(({ version, values }) => [version, values.retentionDays])).toEqual([[1, 45]]);
      expect([(two.project() as never as { capacity: unknown }).capacity, run.problems]).toEqual([{ retentionDays: 60 }, []]);
    }
  });

  it("the capacity settings are one change for each edit, on no floor, and a value the store refuses says which it is; the list goes to the Capacity window (E01-REQ-22, 26)", async () => {
    const run = world(1);
    const member = run.members[0]!;
    await settled();
    const row = () => member.rows().map(({ item, floorId, state, reason }) => [item, floorId, state, reason]);
    member.retain(45);
    await settled();
    expect(member.requests.map(({ body }) => body.changes[0])).toEqual([{ action: "add", item: "capacity", id: PROJECT, floorId: null, values: { retentionDays: 45 } }]);
    await answerAll(member);
    member.retain(BAD_DAYS);
    await settled();
    expect(member.requests.map(({ body }) => body.changes[0])).toEqual([{ action: "change", item: "capacity", id: PROJECT, version: 1, values: { retentionDays: BAD_DAYS } }]);
    await answerAll(member);
    expect(row()).toEqual([["capacity", null, UNSAVED, "not saved: the server did not accept the retention."]]);
    expect(placeOf({ item: "capacity", id: PROJECT, floorId: null } as never, member.project() as never)).toEqual({ floorId: null, select: { kind: "capacity" }, at: undefined });
    // Also while it is only typed, and the project has none.
    const other = world(2).members[0]!;
    await settled();
    expect(placeOf({ item: "capacity", id: PROJECT, floorId: null } as never, other.project() as never)).toEqual({ floorId: null, select: { kind: "capacity" } });
  });

  it("an item of each kind that someone else changed first says so, and its value stays (INV-2 to 4)", async () => {
    const run = world(1);
    const [one, two] = run.members as [Member, Member];
    await settled();
    one.place();
    one.place();
    await settled();
    await answerAll(one);
    const [a, b] = one.floor().devices.map(({ id }) => id) as [string, string];
    const [route, note, zone] = [one.route(a, b), one.note({ kind: "point", ...AT }), one.zone()];
    one.settings({ coverageTargetHeight: 1 });
    await settled();
    await answerAll(one);
    // Someone else changes each in the store.
    for (const [key, held] of run.store.items) if (held.item !== "device") run.store.items.set(key, { ...held, version: 2, by: 1 });
    one.editIn("routes", route, { name: "Mine" });
    one.editIn("surveyNotes", note, { title: "Mine" });
    one.editIn("zones", zone, { name: "Mine" });
    one.settings({ coverageTargetHeight: 3 });
    await settled();
    await answerAll(one);
    expect(one.rows().map(({ item, state, reason }) => [item, state, reason])).toEqual(["route", "note", "zone", "analysis"].map((item) => [item, CONFLICT, REASONS.changed]));
    expect([one.floor().routes[0]!.name, one.floor().surveyNotes[0]!.title, one.floor().zones[0]!.name, one.floor().coverageTargetHeight]).toEqual(["Mine", "Mine", "Mine", 3]);
  });

  it("the list goes to each where it is edited: a route, a zone and a note selected, analysis settings with the combined coverage, also while only typed", async () => {
    const run = world(1);
    const member = run.members[0]!;
    await settled();
    member.place();
    member.place();
    const [a, b] = member.floor().devices.map(({ id }) => id) as [string, string];
    const [route, note, zone] = [member.route(a, b), member.note({ kind: "device", deviceId: b }), member.zone()];
    member.settings({ coverageTargetHeight: 1 });
    await settled();
    const at = (item: string, id: string) => placeOf({ item, id, floorId: FLOOR } as never, member.project() as never);
    expect([at("route", route).select, at("zone", zone).select, at("note", note).select]).toEqual([{ kind: "route", id: route }, { kind: "zone", id: zone }, { kind: "survey", id: note }]);
    expect(at("analysis", FLOOR)).toEqual({ floorId: FLOOR, select: { kind: "coverage" }, at: undefined });
    expect(at("note", note).at).toMatchObject(AT);
    const other = uuid();
    expect(at("analysis", other)).toEqual({ floorId: FLOOR, select: { kind: "coverage" } });
  });
});
