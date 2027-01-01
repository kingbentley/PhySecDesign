import { BUILDINGS_MAX, FLOORS_MAX, itemNameKey } from "../shared/projectItems";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { withoutPlaces } from "../src/deletedPlaces.js";
import { createItemQueue, SHARED_NAME_RULES } from "../src/projects/projectChanges.js";
import { nameRemoved, nameSaved, sharedProjectModel, withAdded } from "../src/projects/sharedProject.js";
import { withTakenIn } from "../src/sync/itemKinds.js";
import { notSaved, projectState } from "../src/sync/saveState.js";
import { listed } from "../src/sync/unsavedList.js";
import { asRead } from "./save-queue-helpers";

// A page on a shared project for the unit tests of the names of buildings and floors (version 6 story 2.3, story 8):
// the queue as the page has it, what the page does when a form is saved, a store that does what the server does with
// names, and every request and reading in the test's hands. Kept out of any *.test.ts file.

export const SERVER_TIME = "2026-12-28T12:00:00.000Z";
export const uuid = () => crypto.randomUUID();
export const settled = () => new Promise((resolve) => setImmediate(resolve));
export const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });
const nameOf = (value: string) => ({ value, source: "member" as const, ref: "account-1" });

export interface NameChange {
  action: "add" | "rename";
  item: "building" | "floor";
  id: string;
  name: string;
  version?: number;
  buildingId?: string;
  floor?: { id: string; name: string };
}
export interface Stored { id: string; version: number; name: ReturnType<typeof nameOf>; buildingId?: string }
export interface Held { buildings: Stored[]; floors: Stored[] }
/** What a store answers: what it made, or the code it refuses with. */
export type Applied = Held | { code: RefusalCode };
export interface Store {
  read(): Held;
  apply(change: NameChange): Applied;
}

/** The server's rules for names (server/project-room/projectItems.ts), held in memory. */
export function memoryStore(): Store {
  const held: Held = { buildings: [], floors: [] };
  const used = new Set<string>();
  const taken = (list: Stored[], id: string, name: string) => list.some((other) => other.id !== id && itemNameKey(other.name.value) === itemNameKey(name));
  return {
    read: () => structuredClone(held),
    apply(change) {
      if (change.action === "rename") {
        const list = change.item === "building" ? held.buildings : held.floors;
        const now = list.find(({ id }) => id === change.id);
        if (!now) return { code: "item_not_found" };
        if (now.version !== change.version) return { code: "item_changed" };
        const siblings = change.item === "building" ? list : list.filter(({ buildingId }) => buildingId === now.buildingId);
        if (taken(siblings, change.id, change.name)) return { code: "item_name_taken" };
        Object.assign(now, { version: now.version + 1, name: nameOf(change.name) });
        const answered = structuredClone([now]);
        return change.item === "building" ? { buildings: answered, floors: [] } : { buildings: [], floors: answered };
      }
      if (used.has(change.id) || (change.floor && used.has(change.floor.id))) return { code: "item_exists" };
      if (change.item === "floor") {
        if (!held.buildings.some(({ id }) => id === change.buildingId)) return { code: "item_not_found" };
        if (taken(held.floors.filter(({ buildingId }) => buildingId === change.buildingId), change.id, change.name)) return { code: "item_name_taken" };
        if (held.floors.length >= FLOORS_MAX) return { code: "item_limit" };
        const floor = { id: change.id, version: 1, name: nameOf(change.name), buildingId: change.buildingId! };
        held.floors.push(floor);
        used.add(change.id);
        return { buildings: [], floors: structuredClone([floor]) };
      }
      if (taken(held.buildings, change.id, change.name)) return { code: "item_name_taken" };
      if (held.buildings.length >= BUILDINGS_MAX || held.floors.length >= FLOORS_MAX) return { code: "item_limit" };
      const building = { id: change.id, version: 1, name: nameOf(change.name) };
      const floor = { id: change.floor!.id, version: 1, name: nameOf(change.floor!.name), buildingId: change.id };
      held.buildings.push(building);
      held.floors.push(floor);
      used.add(change.id).add(change.floor!.id);
      return { buildings: structuredClone([building]), floors: structuredClone([floor]) };
    },
  };
}

/** A store with "Building A", its "Ground floor" and "Level 1". */
export function seeded(store: Store = memoryStore()) {
  const [building, ground, first] = [uuid(), uuid(), uuid()];
  store.apply({ action: "add", item: "building", id: building, name: "Building A", floor: { id: ground, name: "Ground floor" } });
  store.apply({ action: "add", item: "floor", id: first, buildingId: building, name: "Level 1" });
  return { store, building, ground, first };
}

export interface Body { projectId: string; accountId: string; operationId: string; changes: [NameChange & { values?: unknown }] }
export interface Row { item: string; id: string; floorId: string; state: string; reason?: string; marked?: boolean; again?: boolean; unsent?: boolean }
export interface Page { buildings: { id: string; name: string }[]; floors: { id: string; buildingId: string; name: string }[] }
export interface Editor { kind: "building" | "floor"; id?: string; buildingId?: string; opened?: string }
type Queue = {
  take(project: unknown): Promise<void>; open(): Promise<void>; close(): void; resume(): Promise<void>; sendAgain(): Promise<void> | undefined;
  mayEditChanged(): Promise<void>; lookAgain(): Promise<void>; tryNow(): Promise<void>; mayHold(item: object): { name?: string }[];
  isHeld(item: object): boolean; isUnsent(item: object): boolean; pressed(item: object): void; saved(item: object): { name: string } | null;
};

const PLAN = { url: "", name: "No plan imported", filename: "", visible: false, lat: 0, lng: 0, width: 80, height: 50, rotation: 0, opacity: 0.7, locked: false };

/** A page on the project that `store` holds as it is opened. Each request waits in `sent`, each reading in `readings`. */
export function namesPage(store: Store, { heard = () => {}, serverClock }: { heard?: (change: NameChange, operationId: string) => void; serverClock?: object } = {}) {
  const contents = { id: uuid(), name: "Plant", serverTime: SERVER_TIME, items: [], ...store.read() };
  const sent: { body: Body; change: NameChange; reply?: unknown; answer: (reply: unknown) => Promise<void> }[] = [];
  const readings: ((read: unknown) => void)[] = [];
  const editing = { may: true };
  /** `lost` has the page ask the server for the time, which `read` then answers. */
  const clock = { now: Date.parse(SERVER_TIME), lost: false, read: async (): Promise<unknown> => ({ kind: "failed" }) };
  const roles: unknown[] = [];
  /** What the page was told as its session had ended. */
  const signedOut: string[] = [];
  let rows: Row[] = [];
  let putOff: (() => void)[] = [];
  /** The results of the operations this page had made, as the server keeps them. */
  const operations = new Map<string, unknown>();
  let project = sharedProjectModel(contents) as unknown as Page;
  const change = (update: (before: Page) => unknown) => {
    project = update(project) as Page;
    void queue.take(project);
  };
  const queue = createItemQueue({
    contents,
    accountId: "account-1",
    mayEdit: () => editing.may,
    onSignedOut: async (reason: string) => (signedOut.push(reason), null),
    onRole: (role: unknown) => void roles.push(role),
    onStates: (states: Row[]) => void (rows = states),
    onPutBack: () => { throw new Error("A name was put back."); },
    onTakeIn: (items: unknown[]) => change((before) => withTakenIn(before as never, items as never)),
    // A floor that the store has no more leaves the page by this alone, as App.jsx takes it (version 6 story 2.6).
    onPlaces: ({ removed }: { removed: { item: string; id: string }[] }) => {
      if (removed.length) change((before) => withoutPlaces(before as never, removed as never));
    },
    later: (run: () => void) => void putOff.push(run),
    look: (floors: string[]) => new Promise((resolve) => void readings.push((answer: unknown) => resolve(asRead(answer, floors)))),
    lookAtClock: () => clock.read(),
    session: async () => ({ kind: "unknown" }),
    clock: serverClock ?? { now: () => (clock.lost ? null : clock.now), guess: () => clock.now, set: () => {} },
    ask: (body: Body) => new Promise((resolve) => {
      const [asked] = body.changes;
      heard(asked, body.operationId);
      sent.push({ body, change: asked, answer: async (reply) => { resolve(reply); await settled(); } });
    }),
  } as never) as unknown as Queue;
  /** What the server answers the `n`th request, made now. */
  function serve(n: number, role = "editor") {
    const { body: { operationId }, change: asked } = sent[n]!;
    if (role !== "editor") return refused(role === "viewer" ? "access_changed" : "project_not_found");
    if (operations.has(operationId)) return operations.get(operationId);
    const made = store.apply(asked);
    if ("code" in made) return refused(made.code, made.code === "item_changed" ? { current: [] } : {});
    const reply = { status: 200, body: { ...made, items: [], deleted: [] } };
    operations.set(operationId, reply);
    return reply;
  }
  queue.open();
  void queue.take(project);
  return {
    queue,
    sent,
    readings,
    editing,
    clock,
    roles,
    signedOut,
    contents,
    serve,
    project: () => project,
    rows: () => rows,
    header: () => { const { state, count } = projectState(notSaved(rows)); return [state, count]; },
    reasons: () => rows.map(({ reason }) => reason),
    list: () => (listed(notSaved(rows), project as never) as unknown as { kind: string; name: string; place: string; state: string; reasons: string[] }[])
      .map(({ kind, name, place, state, reasons }) => [kind, name, place, state, ...reasons]),
    /** The name that the page shows for an item. */
    named: (id: string) => [...project.buildings, ...project.floors].find((one) => one.id === id)?.name,
    floorNames: () => project.floors.map(({ name }) => name),
    /** What a form's Save does (App.jsx), once the form has found nothing to refuse. */
    rename(item: "building" | "floor", id: string, name: string) { nameSaved(queue, project, change, item, id, name); },
    addFloor(buildingId: string, name: string) {
      const id = uuid();
      change((before) => withAdded(before as never, { item: "floor", id, buildingId, name } as never, PLAN));
      return id;
    },
    addBuilding(name: string) {
      const [id, floorId] = [uuid(), uuid()];
      change((before) => withAdded(before as never, { item: "building", id, floorId, name } as never, PLAN));
      return { id, floorId };
    },
    /** Remove in the list of floors: whether it was taken from the page. */
    remove: (item: "building" | "floor", id: string): boolean => nameRemoved(queue, change, item, id),
    /** Any other change of the page's. */
    change,
    /** Why the form `editor` refuses `draft`, or "". */
    form: (editor: Editor, draft: string) => (SHARED_NAME_RULES as unknown as { form(editor: Editor, name: string, project: Page, mayHold: (item: string, id: string) => unknown[]): string }).form(editor, draft, project, (item, id) => queue.mayHold({ item, id })),
    /** Answers the `n`th request as the server does when it saves it. */
    async save(n: number) { await sent[n]!.answer(serve(n)); },
    /** The `n`th request is made and its reply lost, or with `isMade` false never arrives. */
    async lose(n: number, isMade = true) {
      if (isMade) serve(n);
      await sent[n]!.answer(NO_ANSWER);
    },
    async refuse(n: number, code: RefusalCode, more = {}) { await sent[n]!.answer(refused(code, more)); },
    /** Answers the reading that waits with what the store holds now. */
    async read(role = "editor") {
      readings.shift()!(role === "none" ? { kind: "notFound", message: "" } : { kind: "found", project: { ...contents, role, ...store.read() } });
      await settled();
    },
    async pass() {
      const now = putOff;
      putOff = [];
      for (const run of now) run();
      await settled();
    },
    hasPutOff: () => putOff.length > 0,
    async role(role: string) {
      editing.may = role === "editor";
      if (editing.may) void queue.resume();
      else void queue.mayEditChanged();
      await settled();
    },
    /** Someone else renames, straight in the store. */
    colleague(item: "building" | "floor", id: string, name: string) {
      const now = store.read()[`${item}s` as const].find((found) => found.id === id)!;
      store.apply({ action: "rename", item, id, version: now.version, name });
    },
  };
}
