import { DEVICE_PREFIXES, nextDeviceLabel } from "../shared/deviceRules";
import { BUILDINGS_MAX, FLOORS_MAX, itemNameKey } from "../shared/projectItems";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { savedKind, type SavedKindName } from "../shared/savedItems";
import { keptCount, readKept, takeKept, writeKept } from "../src/account/keptEdits.js";
import { groupKept } from "../src/account/keptOffer.js";
import { putBackKept, putBackPage, rowId } from "../src/account/putBack.js";
import { withoutPlaces } from "../src/deletedPlaces.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, everyItemIn, isOnlyOne, objectOf, takeLabels, withItem, withNumbers, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { editsToKeep } from "../src/sync/unsavedWork.js";
import { asRead } from "./save-queue-helpers";

// For the unit tests of "Put back" (version 6 story 2.3, story 7): a store of every kind of item that answers as the
// server does, account A's page with its queue, and A's browser storage. Kept out of any *.test.ts file.

export const SERVER_TIME = "2026-12-29T12:00:00.000Z";
export const settled = () => new Promise((resolve) => setImmediate(resolve));
export const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });
export const ACCOUNT = "account-a";
/** The browser's clock, by which entries are dated and pages opened: it goes on with each. */
let ticks = 0;
export const tick = () => Date.parse(SERVER_TIME) - 1_000_000 + (ticks += 1);
const NO_TYPED = { typed: () => [], leaveAll() {} };
export const PLAN = { url: "", name: "No plan imported", filename: "", visible: false, lat: 0, lng: 0, width: 80, height: 50, rotation: 0, opacity: 0.7, locked: false };

export type Values = Record<string, unknown>;
export interface Change { action: "add" | "change" | "delete" | "rename"; item: string; id: string; version?: number; floorId?: string | null; buildingId?: string; name?: string; floor?: { id: string; name: string }; values?: Values }
export interface Item { item: string; id: string; version: number; floorId: string | null; values: Values }
export interface Name { id: string; version: number; name: { value: string; source: "member"; ref: string }; buildingId?: string }

export const textOf = (value: string) => ({ value, source: "member" as const, ref: "account-1" });
const TEXTS: Record<string, string[]> = { obstruction: ["name"], route: ["name"], zone: ["name"], note: ["title", "notes"], placement: ["name", "filename"], device: ["name", "model", "mounting", "requirement", "notes"] };
/** The values as the server keeps and answers them, its texts with where they came from. */
export const savedForm = (item: string, values: Values) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name,
    (TEXTS[item] ?? []).includes(name) ? textOf(value as string)
      : item === "note" && name === "measurements" ? (value as Values[]).map((row) => ({ ...row, label: textOf(row.label as string) }))
        : value]));

/**
 * The server's store, held in memory: versions, identifiers used once, names once beside each other, devices that are
 * named being on the item's floor, and labels of its own. `heard(before, change)` is told of each change as it is made.
 */
export function memoryStore(uuid: () => string, heard: (change: Change, before: { version: number } | undefined) => void = () => {}) {
  const buildings: Name[] = [];
  const floors: Name[] = [];
  const items = new Map<string, Item>();
  const used = new Set<string>();
  const operations = new Map<string, unknown>();
  /** Each change as a check would tell of it (version 6 story 2.4), in order. */
  const news: unknown[] = [];
  const key = (item: string, id: string) => `${item} ${id}`;
  const answer = (made: { buildings?: Name[]; floors?: Name[]; items?: Item[]; deleted?: { item: string; id: string }[] }) =>
    ({ status: 200, body: structuredClone({ buildings: [], floors: [], items: [], deleted: [], ...made }) });
  const taken = (list: Name[], id: string, name: string) => list.some((one) => one.id !== id && itemNameKey(one.name.value) === itemNameKey(name));
  const names = (values: Values) => [values.fromDeviceId, values.toDeviceId, (values.anchor as { deviceId?: string } | undefined)?.deviceId].filter(Boolean) as string[];

  /** The change, and what a check tells of it. */
  function apply(change: Change) {
    const gone = change.action === "delete" ? items.get(key(change.item, change.id))?.version : undefined;
    const reply = write(change);
    if (reply.status === 200) {
      const { deleted, ...changed } = structuredClone(reply.body as { deleted: { item: string; id: string }[] } & Record<string, unknown>);
      news.push({ at: SERVER_TIME, by: { accountId: "account-b", name: "Bea", tokenName: null }, changed, deleted: deleted.map((one) => ({ ...one, version: gone })) });
    }
    return reply;
  }

  function write(change: Change) {
    const { action, item, id } = change;
    if (action === "rename") {
      const list = item === "building" ? buildings : floors;
      const now = list.find((one) => one.id === id);
      if (!now) return refused("item_not_found");
      if (now.version !== change.version) return refused("item_changed", { current: [] });
      if (taken(item === "building" ? list : list.filter(({ buildingId }) => buildingId === now.buildingId), id, change.name!)) return refused("item_name_taken");
      heard(change, now);
      Object.assign(now, { version: now.version + 1, name: textOf(change.name!) });
      return answer(item === "building" ? { buildings: [now] } : { floors: [now] });
    }
    if (item === "building") {
      if (used.has(id) || used.has(change.floor!.id)) return refused("item_exists");
      if (taken(buildings, id, change.name!)) return refused("item_name_taken");
      if (buildings.length >= BUILDINGS_MAX || floors.length >= FLOORS_MAX) return refused("item_limit");
      const building = { id, version: 1, name: textOf(change.name!) };
      const floor = { id: change.floor!.id, version: 1, name: textOf(change.floor!.name), buildingId: id };
      heard(change, undefined);
      buildings.push(building);
      floors.push(floor);
      used.add(id).add(floor.id);
      return answer({ buildings: [building], floors: [floor] });
    }
    if (item === "floor") {
      if (used.has(id)) return refused("item_exists");
      if (!buildings.some((one) => one.id === change.buildingId)) return refused("item_not_found");
      if (taken(floors.filter(({ buildingId }) => buildingId === change.buildingId), id, change.name!)) return refused("item_name_taken");
      if (floors.length >= FLOORS_MAX) return refused("item_limit");
      const floor = { id, version: 1, name: textOf(change.name!), buildingId: change.buildingId };
      heard(change, undefined);
      floors.push(floor);
      used.add(id);
      return answer({ floors: [floor] });
    }
    const now = items.get(key(item, id));
    const floorId = action === "add" ? change.floorId ?? null : now?.floorId ?? null;
    const missing = change.values ? names(change.values).filter((device) => items.get(key("device", device))?.floorId !== floorId) : [];
    if (action === "add") {
      // One a floor, or one a project: another who added it first has made it, and the addition is from an old version.
      if (isOnlyOne(item) && items.has(key(item, id))) return refused("item_changed", { current: [] });
      if (used.has(key(item, id))) return refused("item_exists");
      if (floorId !== null && !floors.some((one) => one.id === floorId)) return refused("item_not_found", { field: "changes.0.floorId" });
      if (missing.length) return refused("invalid_input", { field: "changes.0.values.fromDeviceId" });
      const values = { ...change.values! };
      if (item === "device") values.label = nextDeviceLabel([...items.values()].filter((one) => one.item === "device").map((one) => ({ type: one.values.type as string, label: one.values.label as string })), values.type as string, DEVICE_PREFIXES[values.type as "camera"]);
      const made = { item, id, version: 1, floorId, values: savedForm(item, values) };
      heard(change, undefined);
      items.set(key(item, id), made);
      used.add(key(item, id));
      return answer({ items: [made] });
    }
    if (!now) return refused("item_not_found");
    if (now.version !== change.version) return refused("item_changed", { current: [] });
    if (action === "delete") {
      heard(change, now);
      items.delete(key(item, id));
      return answer({ deleted: [{ item, id }] });
    }
    if (missing.length) return refused("invalid_input", { field: "changes.0.values.fromDeviceId" });
    heard(change, now);
    Object.assign(now, { version: now.version + 1, values: { ...now.values, ...savedForm(item, change.values!) } });
    return answer({ items: [now] });
  }

  return {
    buildings,
    floors,
    items,
    used,
    news,
    /** What the store answers a request, the same again for the same operation. */
    serve(operationId: string, change: Change) {
      if (operations.has(operationId)) return operations.get(operationId) as ReturnType<typeof answer>;
      const reply = apply(change);
      if (reply.status === 200) operations.set(operationId, reply);
      return reply as ReturnType<typeof answer>;
    },
    apply,
    /**
     * Deletes an empty floor with its settings, and tells of it as a check would (version 6 story 2.6), and answers whether
     * it did: never the last one, and never one that holds an item of a kind that does not go with its floor, as the server
     * has it (server/project-room/standsInWay.ts).
     */
    removeFloor(floorId: string): boolean {
      const at = floors.findIndex(({ id }) => id === floorId);
      const on = [...items.values()].filter((one) => one.floorId === floorId);
      if (at < 0 || floors.length < 2 || on.some((one) => !savedKind(one.item as SavedKindName).goesWithFloor)) return false;
      const [floor] = floors.splice(at, 1);
      for (const one of on) items.delete(key(one.item, one.id));
      const deleted = [...on.map(({ item, id, version }) => ({ item, id, version })), { item: "floor", id: floorId, version: floor!.version }];
      news.push({ at: SERVER_TIME, by: { accountId: "account-b", name: "Bea", tokenName: null }, changed: { buildings: [], floors: [], items: [] }, deleted });
      return true;
    },
    read: () => structuredClone({ buildings, floors, items: [...items.values()] }),
    /** What the store holds of an item, its values as the page reads them, or null. */
    holds(item: string, id: string): { version: number; values: Values } | null {
      const names = item === "building" ? buildings : item === "floor" ? floors : null;
      if (names) {
        const one = names.find((found) => found.id === id);
        return one ? { version: one.version, values: { name: one.name.value, ...(one.buildingId ? { buildingId: one.buildingId } : {}) } } : null;
      }
      const one = items.get(key(item, id));
      const kind = ITEM_KINDS[item as "device"];
      return one ? { version: one.version, values: kind.values(kind.shown(one as never) as never) as Values } : null;
    },
  };
}
export type Store = ReturnType<typeof memoryStore>;

/** A browser's storage that works, or with `mode` throws on reading or writing, is full, or keeps nothing. */
export function browserStorage() {
  const data = new Map<string, string>();
  const state = { mode: "ok" };
  return {
    data,
    state,
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem(key: string) {
      if (state.mode === "unreadable") throw new Error("denied");
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (state.mode === "throws") throw new Error("denied");
      // A browser leaves what was under a key when it cannot write it; a new key may be left with a part.
      if (state.mode === "full") { if (!data.has(key)) data.set(key, value.slice(0, 20)); throw new Error("full"); }
      if (state.mode === "keeps nothing") return;
      data.set(key, value);
      // Written, and then not to be read.
      if (state.mode === "written, then unreadable") state.mode = "unreadable";
    },
    removeItem(key: string) {
      if (state.mode === "throws") throw new Error("denied");
      if (state.mode !== "keeps nothing") data.delete(key);
      if (state.mode === "written, then unreadable") state.mode = "unreadable";
    },
  };
}
export type Storage = ReturnType<typeof browserStorage>;

export interface Kept { item: string; id: string; floorId: string | null; name: string; action: string; version: number | null; values?: Values; sent: (Values | null)[]; base?: Values; why?: string; deletionNotSaved?: boolean; typed?: unknown }
export interface Row { item: string; id: string; floorId: string; state: string; reason?: string; unsent?: boolean }
export interface Model { id: string; buildings: { id: string; name: string }[]; floors: ({ id: string; buildingId: string; name: string; devices: { id: string; type: string; label: string; provisional?: boolean }[] } & Record<string, unknown>)[]; capacity?: unknown }
export interface Body { operationId: string; accountId: string; changes: [Change] }
export interface Request { body: Body; reply?: unknown; resolve: (reply: unknown) => void; isDone: boolean }

const expectTaken = (taken: boolean) => { if (!taken) throw new Error("not taken"); };

/**
 * Account A's page on the project that `store` holds as it is opened. Each request waits in `sent`, each reading of the
 * project in `readings`, and what the queue puts off in `waits`.
 */
export function openPage(store: Store, projectId: string, uuid: () => string) {
  const contents = { id: projectId, name: "Plant", serverTime: SERVER_TIME, ...store.read() };
  /** As of when the page knows the project: its reading, and then each check. */
  let readAt = tick();
  let heard = store.news.length;
  /** The items that the person has begun an edit of. */
  const inUse = new Set<string>();
  const labels = new Map<string, { type: string; label: string }>();
  const sent: Request[] = [];
  const readings: ((read: unknown) => void)[] = [];
  let waits: (() => void)[] = [];
  let rows: Row[] = [];
  const editing = { may: true };
  /** Whether the page fails as it is given what to show. */
  const showing = { fails: false };
  let project = sharedProjectModel(contents as never) as unknown as Model;
  const change = (update: (before: Model) => unknown) => {
    project = update(project) as Model;
    void queue.take(project as never);
  };
  const queue = createItemQueue({
    contents,
    accountId: ACCOUNT,
    mayEdit: () => editing.may,
    isInUse: ({ item, id }: { item: string; id: string }) => inUse.has(`${item} ${id}`),
    onSignedOut: async () => null,
    onRole: () => {},
    // A deleted floor that nothing needs goes from the page, as App.jsx takes it (version 6 story 2.6). None is shown.
    onPlaces: ({ removed }: { removed: { item: string; id: string }[] }) => { if (removed.length) change((before) => withoutPlaces(before as never, removed as never)); },
    onStates: (states: Row[]) => void (rows = states),
    onPutBack: (back: never) => change((before) => withPutBack(before as never, back)),
    onTakeIn: (taken: never) => { if (showing.fails) throw new Error("made up: the page cannot show it"); change((before) => withTakenIn(before as never, taken)); },
    onNumbered: (devices: never) => { takeLabels(labels, devices); change((before) => withNumbers(before as never, devices, [...labels.values()])); },
    later: (run: () => void) => void waits.push(run),
    look: (floors: string[]) => new Promise((resolve) => void readings.push((answer: unknown) => resolve(asRead(answer, floors)))),
    lookAtClock: async () => ({ kind: "failed" }),
    session: async () => ({ kind: "unknown" }),
    clock: { now: () => Date.parse(SERVER_TIME), guess: () => Date.parse(SERVER_TIME), set: () => {} },
    ask: (body: Body) => new Promise((resolve) => void sent.push({ body, resolve, isDone: false })),
  } as never);
  queue.open();
  void queue.take(project as never);

  const page = {
    queue,
    sent,
    readings,
    inUse,
    /** A check is sent and answered: what was changed since the one before is taken in. */
    async check() {
      const at = tick();
      expectTaken(queue.takeNews(store.news.slice(heard) as never));
      heard = store.news.length;
      readAt = at;
      await settled();
    },
    editing,
    showing,
    change,
    project: () => project,
    rows: () => rows,
    /** The project's read, as it is answered now. */
    found: () => ({ kind: "found", project: { ...contents, role: "editor", ...store.read() } }),
    waits: () => waits.length,
    pass() {
      const now = waits;
      waits = [];
      for (const run of now) run();
    },
    /** The server answers the `n`th request as it does when it saves it, and the page takes the answer. */
    async save(n: number) {
      const { body } = sent[n]!;
      await page.answer(n, store.serve(body.operationId, body.changes[0]));
    },
    async answer(n: number, reply: unknown) {
      sent[n]!.isDone = true;
      sent[n]!.resolve(reply);
      await settled();
    },
    /** Every request that waits, and every that follows, is saved. */
    async saveAll() {
      await settled();
      for (let n = 0; n < sent.length; n += 1) if (!sent[n]!.isDone) await page.save(n);
    },
    /** What the page would keep for its account. */
    edits: () => editsToKeep(queue as never, NO_TYPED as never) as unknown as Kept[],
    /** Another account takes the page over: its unsaved edits go to the browser. Answers whether all are kept. */
    keep(storage: Storage, keptAt = tick()) {
      queue.close();
      const edits = page.edits();
      const isKept = edits.length === 0 || writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId, keptAt, edits } as never });
      if (!isKept) { void queue.open(); void queue.resume(); }
      return isKept;
    },
    /** "Put back", with all that is kept for the project. */
    putBack(storage: Storage, isBusy: (of: { item: string; id: string }) => boolean = (of) => queue.isUnsaved(of)) {
      return putBackKept({
        rows: keptRows(storage, projectId),
        page: putBackPage({ project: project as never, queue, busy: isBusy, openedAt: readAt }),
        take: (refs: never) => takeKept({ storage, accountId: ACCOUNT, refs }),
        queue,
        change: change as never,
        plan: PLAN,
      });
    },
  };
  return page;
}
export type Page = ReturnType<typeof openPage>;

export interface KeptRow { key: string; item: string; id: string; keptAt: number; edit: Kept }
export const keptRows = (storage: Storage, projectId: string) =>
  ((groupKept(readKept({ storage, accountId: ACCOUNT, now: Date.parse(SERVER_TIME) })) as { projectId: string; rows: KeptRow[] }[]).find((group) => group.projectId === projectId)?.rows ?? []);
export const count = (storage: Storage) => keptCount({ storage, accountId: ACCOUNT, now: Date.parse(SERVER_TIME) });
export { everyItemIn, objectOf, rowId, withItem };
