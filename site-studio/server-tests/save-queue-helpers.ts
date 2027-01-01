import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import type { SavedItem } from "../shared/savedItems";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { withoutPlaces } from "../src/deletedPlaces.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { takeLabels, withNumbers, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { notSaved, projectState } from "../src/sync/saveState.js";
import { listed } from "../src/sync/unsavedList.js";

// A page on a shared project with walls, for the unit tests of its queue (story 2.2; src/sync/saveQueue.js): the queue as
// the page has it, with every request, reading of the project and clock in the test's hands. Kept out of any *.test.ts file.

export const SERVER_TIME = "2026-12-24T12:00:00.000Z";
export const uuid = () => crypto.randomUUID();
export const [PROJECT, BUILDING, FLOOR, WALL, OTHER] = [uuid(), uuid(), uuid(), uuid(), uuid()];
export const nameOf = (value: string, source: "member" | "agent" = "member") => ({ value, source, ref: "account-1" });
export const POINTS = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6366 }];
type Wall = Extract<SavedItem, { item: "obstruction" }>;
export const wallOf = (id: string, version: number, name = "Wall 1"): Wall => ({ item: "obstruction", id, version, floorId: FLOOR, values: { type: "wall", name: nameOf(name), points: POINTS, height: 3, blocksViews: true } });

export interface Barrier { id: string; name: string; kind: string; points: { lat: number; lng: number }[]; height: number; enabled: boolean }
export interface Change { action: "add" | "change" | "delete"; item: string; id: string; version?: number; floorId?: string; values?: Record<string, unknown> }
export interface Body { projectId: string; accountId: string; operationId: string; changes: [Change] }
export interface Row { item: string; id: string; floorId: string; state: string; reason?: string; marked?: boolean; again?: boolean; deleted?: { kind: string; name: string } }
export type Project = { buildings: { id: string; name: string }[]; floors: { id: string; buildingId: string; name: string; barriers: Barrier[] }[] };

export const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });

/**
 * Each time the queue asked the page to draw while it was inside a call of the page's own, as inside React's work, where
 * it cannot draw at once (saveQueue.js). A test file that gives the queue news asserts that this stays empty.
 */
export const brokenRule: string[] = [];

/**
 * `answer`, what a made-up reading of a project holds, as the reading of the floors `floors` that the queue asked for:
 * whole, so that every one of them counts as read (`readFloors` of projectsClient.js says which those were).
 */
export function asRead(answer: unknown, floors: string[]): unknown {
  const { kind, project } = (answer ?? {}) as { kind?: string; project?: object };
  return kind === "found" ? { ...(answer as object), project: { floorsRead: new Set(floors), ...project } } : answer;
}

/** A page on a project that holds `items`. Each request waits in `sent` until it is answered. */
export function pageWith(...items: Wall[]) {
  const contents = { id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items };
  const sent: { body: Body; answer: (reply: unknown) => Promise<void> }[] = [];
  const told: unknown[] = [];
  const held = new Map(items.map((item) => [item.id, structuredClone(item)]));
  const editing = { may: true };
  /** How often the page has heard the person's role from the server: a reading sent before the latest says nothing of it. */
  const said = { times: 0 };
  /** What the page learns of the session after a refusal, and a clock and a reading of the project a test may hold back. */
  const session: { line: string | null; read: () => Promise<unknown> } = { line: null, read: async () => ({ kind: "unknown" }) };
  const clock = { lost: false, read: async (): Promise<unknown> => ({ kind: "failed" }), now: Date.parse(SERVER_TIME), sets: [] as string[] };
  /** How often the page read the project for an edit without an answer, and what it then learns; `inUse` is a wall that a field is typed for. */
  const reading = { count: 0, answer: async (): Promise<unknown> => ({ kind: "failed" }), inUse: null as string | null, isAllHeld: false };
  /** What the person has set and the page has not drawn yet: the queue has not heard of it. */
  let typed: ((now: Project) => Project)[] = [];
  /** How many of the page's own calls of the queue are under way. */
  let inPage = 0;
  const checkRule = (what: string) => { if (inPage > 0) brokenRule.push(what); };
  /** The walls the page was told to show as the store has them. */
  const takenIn: string[] = [];
  /**
   * Set, the page fails the next time it is given something to show: before it shows it, with "after" once it has, or with
   * "labels" the next time it is given the store's labels alone.
   */
  const cannotShow = { next: false as boolean | "after" | "labels" };
  /** How often the queue said that the page failed. */
  const failures = { count: 0 };
  const failIf = (when: true | "after" | "labels") => {
    if (cannotShow.next !== when) return;
    cannotShow.next = false;
    throw new Error("made up: the page cannot show this");
  };
  /** Of those, the person's own additions that are shown again (E04-REQ-23). */
  const shownAgain: string[] = [];
  /** Those a check told of, each with who and when. */
  const takenBy: { id: string; by: unknown; at: unknown }[] = [];
  /** Every label the store has named to the page. */
  const labels = new Map();
  let rows: Row[] = [];
  /** What the queue has put off, until the test lets that time pass. */
  let putOff: { run: () => void; ms: number }[] = [];
  const restored: string[] = [];
  /** Each list of the news that waits for an edit begun, as the page was told of them. */
  const waiting: unknown[][] = [];
  const queue = createItemQueue({
    contents,
    accountId: "account-1",
    mayEdit: () => editing.may,
    roleMark: () => said.times,
    onSignedOut: async (reason: string) => {
      told.push(reason);
      return session.line;
    },
    onRole: (role: unknown) => void told.push(role),
    onStates: (states: Row[]) => void (rows = states),
    // A deleted building or floor that nothing needs goes from the page, as App.jsx takes it (version 6 story 2.6).
    onPlaces: ({ removed }: { removed: { item: string; id: string }[] }) => {
      if (!removed.length) return;
      project = withoutPlaces(project as never, removed as never) as unknown as Project;
      void queue.take(project);
    },
    onWaiting: (news: unknown[]) => void waiting.push(news),
    // As the page does: it shows them again, and gives the queue the project it has then.
    onFailed: () => void (failures.count += 1),
    onPutBack: (back: { id: string }[]) => {
      failIf(true);
      restored.push(...back.map(({ id }) => id));
      project = withPutBack(project as never, back as never) as unknown as Project;
      void queue.take(project);
    },
    onTakeIn: (items: { id: string }[]) => {
      failIf(true);
      takenIn.push(...items.map(({ id }) => id));
      shownAgain.push(...(items as { id: string; isBack?: boolean }[]).filter(({ isBack }) => isBack).map(({ id }) => id));
      takenBy.push(...(items as { id: string; by?: unknown; at?: unknown }[]).filter(({ by }) => by).map(({ id, by, at }) => ({ id, by, at })));
      checkRule("onTakeIn");
      project = withTakenIn(project as never, items as never) as unknown as Project;
      void queue.take(project);
      failIf("after");
    },
    // As the page does: it shows them in place of its guesses.
    onNumbered: (devices: never) => {
      failIf("labels");
      takeLabels(labels, devices);
      const all = [...labels.values()];
      project = withNumbers(project as never, devices, all as never) as unknown as Project;
      void queue.take(project);
    },
    isInUse: ({ id }: { id: string }) => reading.isAllHeld || id === reading.inUse,
    drawNow: () => {
      checkRule("drawNow");
      drawTyped();
    },
    later: (run: () => void, ms: number) => void putOff.push({ run, ms }),
    look: async (floors: string[]) => {
      reading.count += 1;
      return asRead(await reading.answer(), floors);
    },
    lookAtClock: () => clock.read(),
    session: () => session.read(),
    clock: { now: () => (clock.lost ? null : clock.now), guess: () => clock.now, set: (time: string) => void clock.sets.push(time) },
    ask: (body: Body) => new Promise((resolve) => void sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } })),
  } as never);
  let project = sharedProjectModel(contents) as unknown as Project;
  for (const name of ["take", "judgeNews", "mayEditChanged", "resume", "open"] as const) {
    const real = queue[name].bind(queue) as (...args: unknown[]) => unknown;
    Object.assign(queue, { [name]: (...args: unknown[]) => { inPage += 1; try { return real(...args); } finally { inPage -= 1; } } });
  }
  /** The page draws what was typed, and gives the queue the project then. */
  function drawTyped() {
    if (typed.length === 0) return;
    for (const update of typed.splice(0)) project = update(project);
    void queue.take(project);
  }
  const show = async (update: (barriers: Barrier[]) => Barrier[]) => {
    project = { ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: update(floor.barriers) })) };
    void queue.take(project);
    await settled();
  };
  /** Has the store make the `n`th request's change, and answers its reply. */
  const make = (n: number) => {
    const change = sent[n]!.body.changes[0];
    const body = { buildings: [], floors: [], items: [] as Wall[], deleted: [] as unknown[] };
    if (change.action === "delete") {
      held.delete(change.id);
      body.deleted.push({ item: change.item, id: change.id });
    } else {
      const { name, ...values } = change.values!;
      const before = held.get(change.id) ?? { item: "obstruction", id: change.id, version: 0, floorId: change.floorId!, values: {} };
      const now = { ...before, version: before.version + 1, values: { ...before.values, ...values, ...(name === undefined ? {} : { name: nameOf(name as string) }) } } as Wall;
      held.set(change.id, now);
      body.items.push(now);
    }
    return { status: 200, body };
  };
  queue.open();
  void queue.take(project);
  return {
    queue,
    sent,
    held,
    make,
    /** How each wall not saved stands, in the order they were edited, and what the header says. */
    states: () => rows.map(({ id, state }) => [id, state]),
    header: () => { const { state, count } = projectState(notSaved(rows)); return [state, count]; },
    /** Why each is, and the names of those that were deleted on the page. */
    reasons: () => rows.map(({ id, reason, deleted }) => (deleted ? [id, reason, deleted.name] : [id, reason])),
    /** What the list of the save status shows. */
    list: () => listed(notSaved(rows), project as never) as unknown as { key: string; name: string; kind: string; place: string; reasons: string[]; row: Row }[],
    /** An edit of something else than a wall: the project as the page then has it. */
    async set(update: (now: Project) => Project) {
      drawTyped();
      project = update(project);
      void queue.take(project);
      await settled();
    },
    /** Sets a wall's values without the page drawing them: the queue hears of it when it next has the page draw. */
    type: (id: string, part: Partial<Barrier>) => void typed.push((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, barriers: floor.barriers.map((barrier) => (barrier.id === id ? { ...barrier, ...part } : barrier)) })) })),
    /** The same of any edit. */
    typeWith: (update: (now: Project) => Project) => void typed.push(update),
    /** The walls the page was told to show again. */
    restored,
    waiting,
    /** Who the list of unsaved items would name for each wall (saveQueue.js, `by`). */
    named: () => rows.map((row) => [row.id, (row as { by?: unknown }).by]),
    /** Has only what was put off first come. */
    async passFirst() {
      putOff.shift()!.run();
      await settled();
    },
    /** Lets the time pass that the queue waits for, and answers how long that was, in milliseconds. */
    async pass() {
      const now = putOff;
      putOff = [];
      for (const { run } of now) run();
      await settled();
      return now.map(({ ms }) => ms);
    },
    told,
    said,
    editing,
    session,
    clock,
    reading,
    takenIn,
    cannotShow,
    failures,
    shownAgain,
    takenBy,
    /** The project as the store holds it now, read as someone with `role` in it. */
    found: (role = "editor") => ({ kind: "found", project: { ...contents, role, items: structuredClone([...held.values()]) } }),
    /** Someone else changes a wall in the store. */
    theirs: (id: string, values: Record<string, unknown>) => {
      const before = held.get(id)!;
      held.set(id, { ...before, version: before.version + 1, values: { ...before.values, ...values } } as Wall);
    },
    change: (n: number) => sent[n]!.body.changes[0],
    /** An edit of a wall on the page, a new wall, and a wall removed. */
    edit: (id: string, part: Partial<Barrier>) => show((barriers) => barriers.map((barrier) => (barrier.id === id ? { ...barrier, ...part } : barrier))),
    draw: async (id: string, { floorId = FLOOR, list = "barriers" } = {}) => {
      const wall = { id, name: "Wall 9", kind: "wall", points: POINTS, height: 3, enabled: true };
      project = { ...project, floors: project.floors.map((floor) => (floor.id === floorId ? { ...floor, [list]: [...((floor as never)[list] ?? []), wall] } : floor)) };
      void queue.take(project);
      await settled();
    },
    /** One more floor, with nothing on it: one the store is taken to have, so it has no name here, which would be an addition. */
    addFloor: async (id: string) => {
      project = { ...project, floors: [...project.floors, { id, buildingId: BUILDING, barriers: [] } as unknown as Project["floors"][number]] };
      void queue.take(project);
      await settled();
    },
    putBack: (barrier: Barrier) => show((barriers) => [...barriers, barrier]),
    remove: (id: string) => show((barriers) => barriers.filter((barrier) => barrier.id !== id)),
    project: () => project,
    barrier: (id: string) => project.floors[0]!.barriers.find((barrier) => barrier.id === id),
    /** Answers the `n`th request as the server does when it saves it. */
    save: (n: number) => sent[n]!.answer(make(n)),
    refuse: (n: number, code: RefusalCode, more = {}) => sent[n]!.answer(refused(code, more)),
  };
}
export const settled = () => new Promise((resolve) => setImmediate(resolve));
