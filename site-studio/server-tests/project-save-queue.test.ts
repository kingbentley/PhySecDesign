import { describe, expect, it } from "vitest";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { savedItem, type SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { changeOutcome, createItemQueue } from "../src/projects/projectChanges.js";
import { editedBarrier, sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, itemsIn, withPutBack } from "../src/sync/itemKinds.js";
import { createSaveQueue } from "../src/sync/saveQueue.js";
import { SAVED, SAVING, UNSAVED, itemKey, notSaved, projectState, standingReasons } from "../src/sync/saveState.js";
import { createTypedValues } from "../src/sync/typedValues.js";
import { listed, newsText, placeOf } from "../src/sync/unsavedList.js";
import { REASONS } from "../src/sync/unsavedReasons.js";

// The page's queue of edits to a shared project's items (story 2.2, story 1; src/sync/saveQueue.js), with the requests and
// outcomes the page gives it (src/projects/projectChanges.js): what is sent, when, on which version, and what is not; and
// what it says of each item's save state (story 2; src/sync/saveState.js) and why (story 3; src/sync/unsavedReasons.js,
// unsavedList.js).

const SERVER_TIME = "2026-12-24T12:00:00.000Z";
const uuid = () => crypto.randomUUID();
const [PROJECT, BUILDING, FLOOR, WALL, OTHER] = [uuid(), uuid(), uuid(), uuid(), uuid()];
const nameOf = (value: string, source: "member" | "agent" = "member") => ({ value, source, ref: "account-1" });
const POINTS = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6366 }];
const wallOf = (id: string, version: number, name = "Wall 1"): SavedItem => ({ item: "obstruction", id, version, floorId: FLOOR, values: { type: "wall", name: nameOf(name), points: POINTS, height: 3, blocksViews: true } });

interface Barrier { id: string; name: string; kind: string; points: { lat: number; lng: number }[]; height: number; enabled: boolean }
interface Change { action: "add" | "change" | "delete"; item: string; id: string; version?: number; floorId?: string; values?: Record<string, unknown> }
interface Body { projectId: string; accountId: string; operationId: string; changes: [Change] }
interface Row { item: string; id: string; floorId: string; state: string; reason?: string; deleted?: { kind: string; name: string } }
type Project = { buildings: { id: string; name: string }[]; floors: { id: string; buildingId: string; name: string; barriers: Barrier[] }[] };

const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });

/** A page on a project that holds `items`. Each request waits in `sent` until it is answered. */
function pageWith(...items: SavedItem[]) {
  const contents = { id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items };
  const sent: { body: Body; answer: (reply: unknown) => Promise<void> }[] = [];
  const told: unknown[] = [];
  const held = new Map(items.map((item) => [item.id, structuredClone(item)]));
  const editing = { may: true };
  /** What the page learns of the session after a refusal, and a clock and a reading of the project a test may hold back. */
  const session: { line: string | null } = { line: null };
  const clock = { lost: false, read: async (): Promise<unknown> => ({ kind: "failed" }) };
  let rows: Row[] = [];
  /** What the queue has put off, until the test lets that time pass. */
  let putOff: { run: () => void; ms: number }[] = [];
  const restored: string[] = [];
  const queue = createItemQueue({
    contents,
    accountId: "account-1",
    mayEdit: () => editing.may,
    onSignedOut: async (reason: string) => {
      told.push(reason);
      return session.line;
    },
    onRole: (role: unknown) => void told.push(role),
    onStates: (states: Row[]) => void (rows = states),
    // As the page does: it shows them again, and gives the queue the project it has then.
    onPutBack: (back: { id: string }[]) => {
      restored.push(...back.map(({ id }) => id));
      project = withPutBack(project as never, back as never) as unknown as Project;
      void queue.take(project);
    },
    later: (run: () => void, ms: number) => void putOff.push({ run, ms }),
    look: () => clock.read(),
    clock: { now: () => (clock.lost ? null : Date.parse(SERVER_TIME)), guess: () => Date.parse(SERVER_TIME), set: () => undefined },
    ask: (body: Body) => new Promise((resolve) => void sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } })),
  } as never);
  let project = sharedProjectModel(contents) as unknown as Project;
  const show = async (update: (barriers: Barrier[]) => Barrier[]) => {
    project = { ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: update(floor.barriers) })) };
    void queue.take(project);
    await settled();
  };
  /** Has the store make the `n`th request's change, and answers its reply. */
  const make = (n: number) => {
    const change = sent[n]!.body.changes[0];
    const body = { buildings: [], floors: [], items: [] as SavedItem[], deleted: [] as unknown[] };
    if (change.action === "delete") {
      held.delete(change.id);
      body.deleted.push({ item: change.item, id: change.id });
    } else {
      const { name, ...values } = change.values!;
      const before = held.get(change.id) ?? { item: "obstruction", id: change.id, version: 0, floorId: change.floorId!, values: {} };
      const now = { ...before, version: before.version + 1, values: { ...before.values, ...values, ...(name === undefined ? {} : { name: nameOf(name as string) }) } } as SavedItem;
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
    /** The walls the page was told to show again. */
    restored,
    /** Lets the time pass that the queue waits for, and answers how long that was, in milliseconds. */
    async pass() {
      const now = putOff;
      putOff = [];
      for (const { run } of now) run();
      await settled();
      return now.map(({ ms }) => ms);
    },
    told,
    editing,
    session,
    clock,
    change: (n: number) => sent[n]!.body.changes[0],
    /** An edit of a wall on the page, a new wall, and a wall removed. */
    edit: (id: string, part: Partial<Barrier>) => show((barriers) => barriers.map((barrier) => (barrier.id === id ? { ...barrier, ...part } : barrier))),
    draw: async (id: string, { floorId = FLOOR, list = "barriers" } = {}) => {
      const wall = { id, name: "Wall 9", kind: "wall", points: POINTS, height: 3, enabled: true };
      project = { ...project, floors: project.floors.map((floor) => (floor.id === floorId ? { ...floor, [list]: [...((floor as never)[list] ?? []), wall] } : floor)) };
      void queue.take(project);
      await settled();
    },
    /** One more floor, with nothing on it. */
    addFloor: async (id: string) => {
      project = { ...project, floors: [...project.floors, { id, buildingId: BUILDING, name: "Level 2", barriers: [] }] };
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
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("what is sent (E01-REQ-01, 07, 09)", () => {
  it("opening sends nothing, and a stored wall is shown and kept exactly as saved, whatever the page's own rules make of its texts", async () => {
    const odd = wallOf(OTHER, 4, "  Lobby\u200b  partition ");
    const page = pageWith(wallOf(WALL, 1), odd);
    await settled();
    expect(page.sent).toEqual([]);
    expect(page.barrier(OTHER)).toEqual({ id: OTHER, name: "  Lobby\u200b  partition ", kind: "wall", points: POINTS, height: 3, enabled: true });
    // The page's edit of its height, by the page's rules, leaves the name out of the request.
    const now = page.barrier(OTHER)!;
    await page.edit(OTHER, editedBarrier(now, { ...now, height: 2 }) as Partial<Barrier>);
    expect(page.change(0)).toEqual({ action: "change", item: "obstruction", id: OTHER, version: 4, values: { height: 2 } });
    expect(savedItem.safeParse(odd).success).toBe(true);
  });

  it("a new wall goes with all its values, a change with the changed ones on the version held, a deletion with the version, each as the route takes it", async () => {
    const page = pageWith(wallOf(WALL, 3));
    const id = uuid();
    await page.draw(id);
    await page.save(0);
    await page.edit(id, { points: [...POINTS, { lat: 41.89, lng: -87.6366 }] });
    await page.save(1);
    await page.edit(WALL, { enabled: false, name: "Lobby" });
    await page.save(2);
    await page.remove(WALL);
    await page.save(3);
    expect(page.sent.map(({ body }) => body.changes)).toEqual([
      [{ action: "add", item: "obstruction", id, floorId: FLOOR, values: { type: "wall", name: "Wall 9", points: POINTS, height: 3, blocksViews: true } }],
      [{ action: "change", item: "obstruction", id, version: 1, values: { points: [...POINTS, { lat: 41.89, lng: -87.6366 }] } }],
      [{ action: "change", item: "obstruction", id: WALL, version: 3, values: { name: "Lobby", blocksViews: false } }],
      [{ action: "delete", item: "obstruction", id: WALL, version: 4 }],
    ]);
    for (const { body } of page.sent) {
      expect(ROUTES.projectChange.input.safeParse(body).success).toBe(true);
      expect(body).toMatchObject({ projectId: PROJECT, accountId: "account-1" });
    }
    expect(new Set(page.sent.map(({ body }) => body.operationId)).size).toBe(4);
  });

  it("one is on its way at a time, in the order they were edited; what was put back before its turn, or drawn and removed, is not sent", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    const [first, drawn] = [uuid(), uuid()];
    await page.draw(first);
    await page.edit(OTHER, { height: 4 });
    await page.edit(WALL, { height: 5 });
    await page.draw(drawn);
    await page.edit(OTHER, { height: 3 });
    await page.remove(drawn);
    await page.edit(OTHER, { enabled: false });
    expect(page.sent).toHaveLength(1);
    await page.save(0);
    await page.save(1);
    await page.save(2);
    expect(page.sent.map(({ body: { changes: [{ id, values }] } }) => [id, values?.height, values?.blocksViews])).toEqual([[first, 3, true], [OTHER, undefined, false], [WALL, 5, undefined]]);
  });
});

describe("edited again while it is saved (E01-REQ-08)", () => {
  it("the later value goes after the answer, on the version it gave, and stays", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(WALL, { height: 5 });
    expect(page.sent).toHaveLength(1);
    await page.save(0);
    expect(page.change(1)).toEqual({ action: "change", item: "obstruction", id: WALL, version: 2, values: { height: 5 } });
    await page.save(1);
    expect([page.sent.length, page.barrier(WALL)!.height]).toEqual([2, 5]);
  });

  it("put back to what it was while the change is on its way: the first value is sent again", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(WALL, { height: 3 });
    await page.save(0);
    expect(page.change(1)).toMatchObject({ version: 2, values: { height: 3 } });
  });

  it("a new wall removed while it is saved is deleted once it is there, and not at all when it was refused", async () => {
    const [kept, dropped] = [pageWith(), pageWith()];
    const id = uuid();
    for (const page of [kept, dropped]) {
      await page.draw(id);
      await page.remove(id);
      expect(page.sent).toHaveLength(1);
    }
    await kept.save(0);
    expect(kept.change(1)).toEqual({ action: "delete", item: "obstruction", id, version: 1 });
    await dropped.refuse(0, "item_limit");
    expect(dropped.sent).toHaveLength(1);
  });
});

describe("edited while its request is being prepared", () => {
  it("a deletion taken back while its request is still being prepared is not sent, and a later value goes in place of an earlier one", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    page.clock.lost = true;
    let go: (read: unknown) => void = () => undefined;
    page.clock.read = () => new Promise((resolve) => void (go = resolve));
    const before = page.barrier(WALL)!;
    await page.remove(WALL);
    await page.putBack(before);
    await page.edit(OTHER, { height: 4 });
    const first = go;
    first({ kind: "failed" });
    await settled();
    await page.edit(OTHER, { height: 5 });
    page.clock.lost = false;
    go({ kind: "failed" });
    await settled();
    expect(page.sent.map(({ body }) => body.changes)).toEqual([[{ action: "change", item: "obstruction", id: OTHER, version: 1, values: { height: 5 } }]]);
  });
});

describe("someone else's change (E01-REQ-57, INV-3)", () => {
  it("refused as changed: nothing more of that wall is sent, not a later edit, one made before the answer or its deletion, whatever version the refusal names; other walls go on", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(WALL, { height: 5 });
    await page.refuse(0, "item_changed", { field: "changes.0.version", current: [{ ...wallOf(WALL, 2), values: { ...wallOf(WALL, 2).values, height: 9 } }] });
    expect(page.sent).toHaveLength(1);
    await page.edit(WALL, { height: 6 });
    expect([page.sent.length, page.barrier(WALL)!.height]).toEqual([1, 6]);
    await page.edit(OTHER, { height: 7 });
    expect(page.change(1)).toMatchObject({ id: OTHER, version: 1 });
    await page.save(1);
    void page.queue.resume();
    await page.remove(WALL);
    expect(page.sent).toHaveLength(2);
  });

  it("deleted by someone else: a change is not sent again, and is not made an addition", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_not_found", { field: "changes.0.id" });
    await page.edit(WALL, { height: 5 });
    expect(page.sent).toHaveLength(1);
  });

  it("no answer, or a reply that is not about the wall: nothing more of it is sent, and other walls go on", async () => {
    for (const reply of [NO_ANSWER, refused("may_have_been_saved"), refused("updating"), { status: 200, body: { buildings: [], floors: [], items: [], deleted: [] } }]) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(reply);
      await page.edit(WALL, { height: 5 });
      expect(page.sent).toHaveLength(1);
      await page.edit(OTHER, { height: 5 });
      expect(page.change(1)).toMatchObject({ id: OTHER });
    }
  });
});

describe("refused for another reason (E01-REQ-26 in the queue)", () => {
  it("a good value set while a bad one is on its way goes out by itself on the same version, and is saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { name: "x".repeat(101) });
    await page.edit(WALL, { name: "Lobby" });
    await page.refuse(0, "invalid_input", { field: "changes.0.values.name" });
    expect(page.change(1)).toEqual({ action: "change", item: "obstruction", id: WALL, version: 1, values: { name: "Lobby" } });
    await page.save(1);
    await page.edit(WALL, { height: 4 });
    expect(page.change(2)).toMatchObject({ version: 2, values: { height: 4 } });
  });

  it("the refused value is not sent again by itself, nor when it is set again; another one is, and so is a refused new wall", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { name: "bad" });
    await page.refuse(0, "invalid_input");
    void page.queue.resume();
    await settled();
    await page.edit(WALL, { name: "Wall 1" });
    await page.edit(WALL, { name: "bad" });
    expect(page.sent).toHaveLength(1);
    await page.edit(WALL, { name: "good" });
    expect(page.change(1)).toMatchObject({ version: 1, values: { name: "good" } });
    await page.save(1);
    const id = uuid();
    await page.draw(id);
    await page.refuse(2, "item_limit");
    await page.edit(id, { height: 4 });
    expect(page.change(3)).toMatchObject({ action: "add", id, values: { height: 4 } });
  });
});

describe("refused before the store looked", () => {
  it("the session ended, or the role changed: the page is told, the rest waits, and all of it goes in order once it may", async () => {
    for (const [code, heard] of [["not_signed_in", REFUSALS.not_signed_in.message], ["access_changed", null]] as const) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      await page.edit(OTHER, { height: 5 });
      await page.refuse(0, code);
      expect([page.sent.length, page.told], code).toEqual([1, [heard]]);
      page.editing.may = false;
      void page.queue.resume();
      await settled();
      expect(page.sent, "not while the person may not edit").toHaveLength(1);
      page.editing.may = true;
      void page.queue.resume();
      await settled();
      await page.save(1);
      expect([page.change(1), page.change(2)]).toMatchObject([{ id: WALL, version: 1, values: { height: 4 } }, { id: OTHER, values: { height: 5 } }]);
      expect(page.sent[1]!.body.operationId).not.toBe(page.sent[0]!.body.operationId);
    }
  });

  it("the session was only renewed: it goes on by itself once, not for ever, and again after something was saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.session.line = "Your session was renewed meanwhile.";
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "not_signed_in");
    expect(page.sent).toHaveLength(2);
    await page.refuse(1, "not_signed_in");
    expect(page.sent).toHaveLength(2);
    await page.edit(WALL, { height: 5 });
    await page.save(2);
    await page.edit(WALL, { height: 6 });
    await page.refuse(3, "not_signed_in");
    expect(page.sent).toHaveLength(5);
    // Not known, or signed out: it waits.
    for (const line of [null, REFUSALS.not_signed_in.message]) {
      const other = pageWith(wallOf(WALL, 1));
      other.session.line = line;
      await other.edit(WALL, { height: 4 });
      await other.refuse(0, "not_signed_in");
      expect(other.sent).toHaveLength(1);
    }
  });

  it("a page that was left sends nothing more and is told nothing", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    page.queue.close();
    await page.refuse(0, "not_signed_in");
    expect([page.sent.length, page.told]).toEqual([1, []]);
    const saving = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await saving.edit(WALL, { height: 4 });
    await saving.edit(OTHER, { height: 5 });
    saving.queue.close();
    await saving.save(0);
    expect(saving.sent).toHaveLength(1);
  });
});

describe("when something fails that should not", () => {
  /** A queue of two stored walls whose `requestFor` and `send` the test gives. */
  function queueWith(given: { requestFor?: (change: Change) => Promise<unknown>; send: (request: unknown, change: Change) => Promise<unknown>; onStopped?: (outcome: unknown) => unknown; mayEdit?: () => boolean }) {
    const items = [wallOf(WALL, 1), wallOf(OTHER, 1)];
    let rows: Row[] = [];
    const queue = createSaveQueue({ items, requestFor: async (change: Change) => ({ change }), onStates: (states: Row[]) => void (rows = states), ...given } as never);
    let project = sharedProjectModel({ id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items }) as unknown as Project;
    queue.open();
    void queue.take(project);
    return {
      queue,
      states: () => rows.map(({ id, state }) => [id, state]),
      reasons: () => rows.map(({ reason }) => reason),
      edit(id: string, part: Partial<Barrier>): Promise<void> {
        project = { ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: floor.barriers.map((barrier) => (barrier.id === id ? { ...barrier, ...part } : barrier)) })) };
        return queue.take(project);
      },
    };
  }
  const savedAs = ({ id, version, values }: Change) => ({ kind: "saved", items: { items: [{ ...wallOf(id, version! + 1), values: { ...wallOf(id, 1).values, ...values } }] } });

  it("sending, or reading the answer, fails: the wall counts as not answered, and nothing more of it is sent; other walls go on", async () => {
    const failures: [string, () => unknown][] = [
      ["sending", () => { throw new Error("test"); }],
      ["an answer without items", () => ({ kind: "saved" })],
      ["an answer whose wall cannot be read", () => ({ kind: "saved", items: { items: [{ item: "obstruction", id: WALL, version: 2 }] } })],
    ];
    for (const [what, fail] of failures) {
      const asked: Change[] = [];
      const page = queueWith({ send: async (_request, change) => { asked.push(change); return change.id === WALL ? fail() : savedAs(change); } });
      await expect(page.edit(WALL, { height: 4 }), what).resolves.toBeUndefined();
      await page.edit(WALL, { height: 5 });
      await page.queue.resume();
      await page.edit(OTHER, { height: 6 });
      await page.edit(OTHER, { height: 7 });
      expect(asked.map(({ id, version, values }) => [id, version, values]), what).toEqual([[WALL, 1, { height: 4 }], [OTHER, 1, { height: 6 }], [OTHER, 2, { height: 7 }]]);
    }
  });

  it("making the request fails: nothing was sent and nothing is lost; it is tried again at the next edit or on resuming, not by itself", async () => {
    for (const again of ["resume", "edit"]) {
      let [tries, broken] = [0, true];
      const asked: Change[] = [];
      const page = queueWith({
        requestFor: async (change) => {
          tries += 1;
          // Far more than one: a queue that tries for ever fails here instead of hanging.
          if (broken && tries < 50) throw new Error("test");
          return { change };
        },
        send: async (_request, change) => { asked.push(change); return savedAs(change); },
      });
      await expect(page.edit(WALL, { height: 4 }), again).resolves.toBeUndefined();
      await settled();
      expect([tries, asked], again).toEqual([1, []]);
      expect(page.states(), "it is not on its way").toEqual([[WALL, UNSAVED]]);
      broken = false;
      if (again === "resume") await page.queue.resume();
      else await page.edit(OTHER, { height: 6 });
      expect(asked.map(({ id, version, values }) => [id, version, values]), again).toEqual([[WALL, 1, { height: 4 }], ...(again === "edit" ? [[OTHER, 1, { height: 6 }]] : [])]);
    }
  });

  it("making the request fails after an edit, or a call to go on, that came meanwhile: it is tried once more for that, and not for ever", async () => {
    for (const during of ["edit", "resume"]) {
      for (const failures of [1, Infinity]) {
        const what = `${during}, ${failures}`;
        const making: { fail: () => void; make: () => void }[] = [];
        const asked: Change[] = [];
        const page = queueWith({
          requestFor: (change) => new Promise((resolve, reject) => void making.push({ fail: () => reject(new Error("test")), make: () => resolve({ change }) })),
          send: async (_request, change) => { asked.push(change); return savedAs(change); },
        });
        void page.edit(WALL, { height: 4 });
        await settled();
        void (during === "edit" ? page.edit(WALL, { height: 5 }) : page.queue.resume());
        making[0]!.fail();
        await settled();
        expect(making, what).toHaveLength(2);
        if (failures === 1) making[1]!.make();
        else making[1]!.fail();
        await settled();
        expect(making, what).toHaveLength(2);
        expect(asked.map(({ values }) => values), what).toEqual(failures === 1 ? [{ height: during === "edit" ? 5 : 4 }] : []);
      }
    }
  });

  it("the queue itself fails: nothing more goes by itself, and the wall is Unsaved, not Saving for ever", async () => {
    let [broken, may] = [false, true];
    const page = queueWith({ mayEdit: () => { if (broken) { broken = false; throw new Error("test"); } return may; }, send: async (_request, change) => savedAs(change) });
    broken = true;
    await expect(page.edit(WALL, { height: 4 })).resolves.toBeUndefined();
    expect([page.states(), page.reasons()]).toEqual([[[WALL, UNSAVED]], [REASONS.notSent]]);
    // A Viewer has no next edit to send it with.
    may = false;
    page.queue.tell();
    expect(page.reasons()).toEqual([REASONS.access]);
    may = true;
    await page.queue.resume();
    expect(page.states()).toEqual([]);
  });

  it("a value that is not a number is sent once, as JSON has it, and holds up nothing", async () => {
    let tries = 0;
    const asked: Change[] = [];
    const page = queueWith({
      // Far more than one: a queue that tries for ever fails here instead of hanging.
      requestFor: async (change) => { if ((tries += 1) > 50) throw new Error("test"); return { change }; },
      send: async (_request, change) => { asked.push(change); return change.id === WALL ? { kind: "refused", settled: true } : savedAs(change); },
    });
    await page.edit(WALL, { height: NaN });
    await page.edit(OTHER, { height: 6 });
    expect([tries, asked.map(({ id }) => id)]).toEqual([2, [WALL, OTHER]]);
  });

  it("the page fails when it is told of a refusal, at once or later: the edit is kept, and goes once it may", async () => {
    for (const onStopped of [() => { throw new Error("test"); }, async () => { throw new Error("test"); }]) {
      const asked: Change[] = [];
      const page = queueWith({ onStopped, send: async (_request, change) => { asked.push(change); return asked.length === 1 ? { kind: "refused", code: "not_signed_in" } : savedAs(change); } });
      await expect(page.edit(WALL, { height: 4 })).resolves.toBeUndefined();
      await settled();
      await page.queue.resume();
      expect(asked.map(({ values }) => values)).toEqual([{ height: 4 }, { height: 4 }]);
    }
  });
});

describe("the save state (E01-REQ-19, 20; INV-2, INV-4)", () => {
  it("nothing edited: Saved; on its way or waiting its turn: Saving; answered: Saved, each on its own", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await settled();
    expect([page.states(), page.header()]).toEqual([[], [SAVED, 0]]);
    await page.edit(WALL, { height: 4 });
    expect([page.states(), page.header()]).toEqual([[[WALL, SAVING]], [SAVING, 1]]);
    await page.edit(OTHER, { height: 5 });
    expect([page.states(), page.header()]).toEqual([[[WALL, SAVING], [OTHER, SAVING]], [SAVING, 2]]);
    await page.save(0);
    expect(page.states()).toEqual([[OTHER, SAVING]]);
    // Edited again on its way: the first answer does not make it saved.
    await page.edit(OTHER, { height: 6 });
    await page.save(1);
    expect(page.states()).toEqual([[OTHER, SAVING]]);
    await page.save(2);
    expect([page.states(), page.header()]).toEqual([[], [SAVED, 0]]);
  });

  it("a new wall and a deletion the same; put back to what the store holds: Saved with nothing sent", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    const id = uuid();
    await page.draw(id);
    await page.remove(WALL);
    await page.edit(OTHER, { height: 4 });
    expect(page.states()).toEqual([[id, SAVING], [WALL, SAVING], [OTHER, SAVING]]);
    await page.edit(OTHER, { height: 3 });
    expect(page.states()).toEqual([[id, SAVING], [WALL, SAVING]]);
    // Removed while it is being added: not saved before its deletion is.
    await page.remove(id);
    await page.save(0);
    expect(page.states()).toEqual([[id, SAVING], [WALL, SAVING]]);
    await page.save(1);
    await page.save(2);
    expect([page.states(), page.sent.length]).toEqual([[], 3]);
  });

  it("refused, refused as stale, deleted by someone else, not answered, unreadable: Unsaved, with the later edits of that wall, while others are saved", async () => {
    const replies: [string, unknown][] = [
      ["refused", refused("invalid_input")], ["the limit", refused("item_limit")], ["stale", refused("item_changed", { field: "changes.0.version", current: [wallOf(WALL, 2)] })],
      ["deleted", refused("item_not_found")], ["expired", refused("operation_expired")], ["no answer", NO_ANSWER], ["may have been saved", refused("may_have_been_saved")],
      ["updating", refused("updating")], ["a failure", { status: 500, body: null }], ["unreadable", { status: 200, body: "saved" }],
    ];
    for (const [what, reply] of replies) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      await page.edit(OTHER, { height: 5 });
      await page.sent[0]!.answer(reply);
      expect(page.states(), what).toEqual([[WALL, UNSAVED], [OTHER, SAVING]]);
      expect(page.header(), "Unsaved comes before Saving, and counts its own alone").toEqual([UNSAVED, 1]);
      await page.save(1);
      expect([page.states(), page.header()], what).toEqual([[[WALL, UNSAVED]], [UNSAVED, 1]]);
      if (["stale", "deleted", "no answer", "may have been saved", "updating", "a failure", "unreadable"].includes(what)) {
        // Also when it is put back: the store may hold something else.
        for (const height of [6, 3]) {
          await page.edit(WALL, { height });
          expect([page.states(), page.sent.length], what).toEqual([[[WALL, UNSAVED]], 2]);
        }
      } else {
        await page.edit(WALL, { height: 3 });
        expect([page.states(), page.sent.length], `${what}: put back to what the store holds`).toEqual([[], 2]);
      }
    }
  });

  it("the queue stopped, for the session, the role or the account: everything that waits is Unsaved, and Saving again once it goes on", async () => {
    for (const code of ["not_signed_in", "two_step_setup_required", "access_changed", "account_changed", "project_not_found"] as const) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      await page.edit(OTHER, { height: 5 });
      await page.refuse(0, code);
      expect([page.states(), page.header()], code).toEqual([[[WALL, UNSAVED], [OTHER, UNSAVED]], [UNSAVED, 2]]);
      void page.queue.resume();
      await settled();
      expect(page.states(), code).toEqual([[WALL, SAVING], [OTHER, SAVING]]);
      await page.save(1);
      await page.save(2);
      expect(page.states(), code).toEqual([]);
    }
  });

  it("the person may not edit any more: what waits is Unsaved, what is on its way stays so until its answer", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    page.editing.may = false;
    page.queue.tell();
    expect(page.states()).toEqual([[WALL, SAVING], [OTHER, UNSAVED]]);
    await page.save(0);
    expect([page.states(), page.sent.length]).toEqual([[[OTHER, UNSAVED]], 1]);
  });

  it("while its request is being prepared: Saving, never Saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.clock.lost = true;
    let go: (read: unknown) => void = () => undefined;
    page.clock.read = () => new Promise((resolve) => void (go = resolve));
    await page.edit(WALL, { height: 4 });
    expect([page.states(), page.sent.length]).toEqual([[[WALL, SAVING]], 0]);
    page.clock.lost = false;
    go({ kind: "failed" });
    await settled();
    await page.save(0);
    expect(page.states()).toEqual([]);
  });

  it("the page's list: one row for each item, Unsaved when any of its rows is, and the count of the state shown alone", () => {
    const row = (id: string, state: string, item = "obstruction") => ({ item, id, floorId: FLOOR, state });
    const rows = notSaved([row(WALL, SAVING), row(OTHER, SAVING)], [row(WALL, UNSAVED), row(WALL, UNSAVED)]);
    expect([...rows].map(([key, { state }]) => [key, state])).toEqual([[itemKey({ item: "obstruction", id: WALL }), UNSAVED], [itemKey({ item: "obstruction", id: OTHER }), SAVING]]);
    expect(projectState(rows)).toEqual({ state: UNSAVED, count: 1 });
    expect([...notSaved([row(WALL, UNSAVED)], [row(WALL, SAVING)]).values()].map(({ state }) => state)).toEqual([UNSAVED]);
    expect(projectState(notSaved([row(FLOOR, SAVING, "placement"), row(FLOOR, SAVING, "analysis")]))).toEqual({ state: SAVING, count: 2 });
    expect(projectState(notSaved([], []))).toEqual({ state: SAVED, count: 0 });
  });

  it("100 random edits of three walls, answered at random moments and some never: Saved is said of no wall the store does not hold as the page shows it, at any step; at the end only the walls that lost a reply are Unsaved, and the count is theirs", async () => {
    /** Random numbers that are the same in every run (mulberry32). */
    const randomFrom = (seed: number) => () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const counts = new Set<number>();
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = randomFrom(seed);
      const lossRate = (seed % 4) * 0.04;
      const ids = [uuid(), uuid(), uuid()];
      const page = pageWith(...ids.map((id) => wallOf(id, 1)));
      const lost = new Set<string>();
      let [edits, answered] = [0, 0];
      const same = (id: string) => {
        const [shown, { values }] = [page.barrier(id)!, page.held.get(id)!];
        return shown.height === values.height && shown.enabled === values.blocksViews && shown.name === values.name.value;
      };
      const check = () => {
        const where = `seed ${seed}, after ${edits} edits and ${answered} answers`;
        const rows = new Map(page.states() as [string, string][]);
        const onItsWay = page.sent.length > answered ? page.change(answered).id : null;
        const expected = ids.map((id) => (lost.has(id) ? UNSAVED : id === onItsWay || !same(id) ? SAVING : undefined));
        expect(ids.map((id) => rows.get(id)), where).toEqual(expected);
        const unsaved = expected.filter((state) => state === UNSAVED).length;
        const saving = expected.filter((state) => state === SAVING).length;
        expect(page.header(), where).toEqual(unsaved ? [UNSAVED, unsaved] : saving ? [SAVING, saving] : [SAVED, 0]);
      };
      const answer = async (mayLose: boolean) => {
        const n = answered;
        answered += 1;
        if (mayLose && random() < lossRate) {
          lost.add(page.change(n).id);
          if (random() < 0.5) page.make(n);
          await page.sent[n]!.answer(NO_ANSWER);
        } else await page.save(n);
        check();
      };
      while (edits < 100) {
        if (page.sent.length > answered && random() < 0.45) { await answer(true); continue; }
        const id = ids[Math.floor(random() * 3)]!;
        const [what, value] = [random(), Math.floor(random() * 4)];
        await page.edit(id, what < 0.5 ? { height: 2 + value } : what < 0.8 ? { name: `Wall ${value}` } : { enabled: value > 1 });
        edits += 1;
        check();
      }
      while (page.sent.length > answered) await answer(false);
      for (const id of ids) if (!lost.has(id)) expect(same(id), `seed ${seed}: an answered wall is as the store has it`).toBe(true);
      expect(page.states().map(([id]) => id).sort(), `seed ${seed}`).toEqual([...lost].sort());
      expect(page.header()).toEqual(lost.size ? [UNSAVED, lost.size] : [SAVED, 0]);
      counts.add(lost.size);
    }
    expect([...counts].sort(), "runs with no lost reply, and with one, two and three walls that lost one").toEqual([0, 1, 2, 3]);
  });
});

describe("sent again by itself while the server updates (E01-REQ-25)", () => {
  const LINES = { updating: REASONS.updating, data_newer_than_build: REASONS.data, update_not_completed: REASONS.data } as const;

  it("each such answer twice, then a success: the same request with the same identifier three times, after 2 and 5 seconds, Unsaved with its line all the while, never \"not saved:\", then Saved", async () => {
    for (const [code, line] of Object.entries(LINES) as [keyof typeof LINES, string][]) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, code);
      expect([page.states(), page.reasons()], code).toEqual([[[WALL, UNSAVED]], [[WALL, line]]]);
      expect(line).not.toContain("not saved");
      // Edited again meanwhile: the first request still goes first.
      await page.edit(WALL, { height: 5 });
      expect(page.sent, code).toHaveLength(1);
      expect(await page.pass(), code).toEqual([2000]);
      page.queue.tell();
      expect([page.sent.length, page.states(), page.reasons()], `${code}, on its way again`).toEqual([2, [[WALL, UNSAVED]], [[WALL, line]]]);
      await page.refuse(1, code);
      expect(await page.pass(), code).toEqual([5000]);
      expect(page.sent.map(({ body }) => body), code).toEqual([page.sent[0]!.body, page.sent[0]!.body, page.sent[0]!.body]);
      await page.save(2);
      expect(page.change(3), `${code}: the later edit`).toMatchObject({ version: 2, values: { height: 5 } });
      expect(page.sent[3]!.body.operationId).not.toBe(page.sent[0]!.body.operationId);
      await page.save(3);
      expect([page.states(), page.header(), await page.pass(), page.sent.length], code).toEqual([[], [SAVED, 0], [], 4]);
    }
  });

  it("after 2, 5 and 15 seconds, and then every 30; other walls are saved meanwhile", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "updating");
    const waits: number[] = [];
    for (let n = 1; n <= 6; n += 1) {
      waits.push(...(await page.pass()));
      await page.refuse(n, "updating");
    }
    expect(waits).toEqual([2000, 5000, 15000, 30000, 30000, 30000]);
    await page.edit(OTHER, { height: 5 });
    await page.save(7);
    expect([page.change(7).id, page.states()]).toEqual([OTHER, [[WALL, UNSAVED]]]);
  });

  it("a reply lost while it is sent again: it may have been saved, says so, and still goes again as the same request, whatever comes then", async () => {
    for (const code of Object.keys(LINES) as (keyof typeof LINES)[]) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, code);
      await page.pass();
      page.make(1);
      await page.sent[1]!.answer(NO_ANSWER);
      expect(page.reasons(), code).toEqual([[WALL, REASONS.unansweredAgain]]);
      await page.pass();
      await page.refuse(2, code);
      expect(page.reasons(), code).toEqual([[WALL, LINES[code]]]);
      // The person may no longer edit: what may have been saved is not said to be refused, and nothing is sent.
      page.editing.may = false;
      page.queue.tell();
      expect(page.reasons(), code).toEqual([[WALL, REASONS.unanswered]]);
      await page.pass();
      expect(page.sent, code).toHaveLength(3);
      page.editing.may = true;
      void page.queue.resume();
      await settled();
      expect(new Set(page.sent.map(({ body }) => JSON.stringify(body))).size, `${code}: one request, four times`).toBe(1);
      await page.sent[3]!.answer({ status: 200, body: { buildings: [], floors: [], items: [page.held.get(WALL)], deleted: [] } });
      expect([page.sent.length, page.states()], code).toEqual([4, []]);
    }
  });

  it("made though the answer was that the server is updating, then stopped for each reason, and resumed: it may have been saved, the same request goes again, and there is one item; never Saved while the page and the store differ", async () => {
    // The server sends an identified operation twice by itself: the first may be made and cut off, the second refused so.
    const STOPS = ["not_signed_in", "two_step_setup_required", "access_changed", "project_not_found", "account_changed", "origin_refused"] as const;
    for (const again of Object.keys(LINES) as (keyof typeof LINES)[]) for (const stop of STOPS) for (const kind of ["add", "change", "delete", "add, then deleted"]) {
      const what = `${kind}, ${again}, ${stop}`;
      const isNew = kind.startsWith("add");
      const page = isNew ? pageWith() : pageWith(wallOf(WALL, 1));
      const agrees = () => {
        const [shown, held] = [page.barrier(WALL), page.held.get(WALL)];
        if (page.states().length === 0) expect([page.header(), shown?.height], what).toEqual([[SAVED, 0], held?.values.height]);
      };
      await (isNew ? page.draw(WALL) : kind === "change" ? page.edit(WALL, { height: 4 }) : page.remove(WALL));
      const result = page.make(0);
      await page.refuse(0, again);
      expect(page.reasons()[0]![1], what).toBe(LINES[again]);
      if (kind === "add, then deleted") await page.remove(WALL);
      agrees();
      await page.pass();
      await page.refuse(1, stop);
      expect(page.reasons()[0]![1], what).toBe(REASONS.unanswered);
      agrees();
      if (stop === "access_changed") {
        page.editing.may = false;
        page.queue.tell();
        // A deletion that may have been made is not taken back; one that waited behind the addition was never sent, and is.
        expect([page.reasons()[0]![1], page.restored], what).toEqual([REASONS.unanswered, kind === "add, then deleted" ? [WALL] : []]);
        agrees();
        page.editing.may = true;
      }
      void page.queue.resume();
      await settled();
      agrees();
      expect(page.sent.map(({ body }) => body), what).toEqual([page.sent[0]!.body, page.sent[0]!.body, page.sent[0]!.body]);
      await page.sent[2]!.answer(result);
      agrees();
      if (page.sent.length > 3) { expect([kind, page.change(3).action], what).toEqual(["add, then deleted", "delete"]); await page.save(3); }
      agrees();
      expect([page.states(), await page.pass(), page.held.size], what).toEqual([[], [], page.barrier(WALL) ? 1 : 0]);
    }
  });

  it("refused by the store itself when it is sent again: it was not made, and has that reason", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 60 });
    await page.refuse(0, "updating");
    await page.pass();
    await page.refuse(1, "invalid_input", { field: "changes.0.values.height" });
    expect(page.reasons()).toEqual([[WALL, "not saved: the height must be from 0.1 to 50."]]);
    await page.edit(WALL, { height: 4 });
    expect(page.sent[2]!.body.operationId).not.toBe(page.sent[0]!.body.operationId);
    await page.save(2);
    expect(page.states()).toEqual([]);
  });

  it("then refused as too old: one that may have been saved is not called refused", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "updating");
    await page.pass();
    await page.sent[1]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(2, "operation_expired");
    expect([page.reasons(), await page.pass(), page.sent.length]).toEqual([[[WALL, REASONS.unanswered]], [], 3]);
    // Nor does it hold up another wall, or go again with it.
    await page.edit(OTHER, { height: 5 });
    await page.save(3);
    expect([page.sent.length, page.change(3).id, page.states()]).toEqual([4, OTHER, [[WALL, UNSAVED]]]);
  });

  it("a wall removed while its addition waits to be sent again is deleted once it is there; it is back, as it may be saved, when the person may no longer edit", async () => {
    for (const may of [true, false]) {
      const page = pageWith();
      const id = uuid();
      await page.draw(id);
      await page.refuse(0, "updating");
      await page.remove(id);
      expect(page.reasons()).toEqual([[id, REASONS.updating, "Wall 9"]]);
      page.editing.may = may;
      page.queue.tell();
      if (!may) { expect([page.reasons(), page.restored]).toEqual([[[id, REASONS.unanswered]], [id]]); continue; }
      await page.pass();
      await page.save(1);
      expect(page.change(2)).toEqual({ action: "delete", item: "obstruction", id, version: 1 });
      await page.save(2);
      expect(page.states()).toEqual([]);
    }
  });
});

describe("the reason of each refusal (E01-REQ-21, 26, 31)", () => {
  it("every reply the change route declares, a 5xx and an unreadable one: Saved for a success alone, and else Unsaved with a line that says \"not saved:\" only when that is known (INV-2)", async () => {
    const mayBe = new Set<RefusalCode>(["updating", "data_newer_than_build", "update_not_completed"]);
    for (const code of Object.keys(REFUSALS) as RefusalCode[]) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, code);
      expect(page.states(), code).toEqual([[WALL, UNSAVED]]);
      const [[, reason]] = page.reasons() as [[string, string]];
      const known = REFUSALS[code].status < 500;
      expect([reason.startsWith("not saved:"), reason.includes("may have been saved")], `${code}: ${reason}`).toEqual([known, !known && !mayBe.has(code)]);
      expect(page.barrier(WALL)!.height, code).toBe(4);
    }
    for (const reply of [NO_ANSWER, { status: 500, body: null }, { status: 502, body: "<html>" }, { status: 404, body: null }, { status: 200, body: "saved" }, { status: 200, body: { buildings: [], floors: [], items: [], deleted: [] } }]) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(reply);
      expect([page.states(), page.reasons()]).toEqual([[[WALL, UNSAVED]], [[WALL, REASONS.unanswered]]]);
    }
  });

  it("each reason the store has: its own line, the value kept, nothing sent again until it is changed, then on the same version; other walls are saved", async () => {
    const crossing = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6365 }, { lat: 41.8898, lng: -87.6365 }, { lat: 41.8899, lng: -87.6366 }];
    const at = (key: string) => ({ field: `changes.0.values.${key}` });
    const cases: [string, Partial<Barrier>, RefusalCode, object, string][] = [
      ["a name too long", { name: "x".repeat(101) }, "invalid_input", at("name"), "not saved: use 100 characters or fewer."],
      ["a name with a character it may not have", { name: "a\u0007b" }, "invalid_input", at("name"), "not saved: the server did not accept the name."],
      ["too low", { height: 0.05 }, "invalid_input", at("height"), "not saved: the height must be from 0.1 to 50."],
      ["too high", { height: 51 }, "invalid_input", at("height"), "not saved: the height must be from 0.1 to 50."],
      ["crossing", { kind: "obstacle", points: crossing }, "invalid_input", at("points"), "not saved: this outline crosses itself."],
      ["a wall may cross itself, so it is something else", { points: crossing }, "invalid_input", at("points"), "not saved: the server did not accept the outline."],
      ["one corner of it", { points: crossing }, "invalid_input", at("points.2.lat"), "not saved: the server did not accept the outline."],
      ["blocks views", { enabled: false }, "invalid_input", at("blocksViews"), "not saved: the server did not accept whether it blocks views."],
      ["no value named", { height: 4 }, "invalid_input", { field: "operationId" }, "not saved: the server did not accept this change."],
      ["nothing named", { height: 4 }, "invalid_input", {}, "not saved: the server did not accept this change."],
      ["the identifier's time", { height: 4 }, "operation_from_future", { field: "operationId" }, "not saved: the server did not accept this change."],
      ["the identifier used", { height: 4 }, "operation_reused", { field: "operationId" }, "not saved: the server did not accept this change."],
      ["the floor is full", { height: 4 }, "item_limit", {}, "not saved: this floor already has 100 walls and obstructions, the most it can hold."],
    ];
    for (const [what, part, code, more, line] of cases) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, part);
      await page.refuse(0, code, more);
      expect(page.reasons(), what).toEqual([[WALL, line]]);
      expect(page.barrier(WALL), what).toMatchObject(part);
      await page.edit(OTHER, { height: 7 });
      await page.save(1);
      void page.queue.resume();
      await settled();
      expect([page.sent.length, page.reasons()], what).toEqual([2, [[WALL, line]]]);
      await page.edit(WALL, { name: "Good", height: 5, points: POINTS, kind: "wall", enabled: true });
      expect(page.states(), what).toEqual([[WALL, SAVING]]);
      expect(page.change(2), what).toMatchObject({ version: 1, values: { height: 5 } });
      await page.save(2);
      expect(page.states(), what).toEqual([]);
    }
  });

  it("the store's own rules refuse exactly what these lines say: the limits are the shared ones", () => {
    const add = (values: object) => ROUTES.projectChange.input.safeParse({ projectId: PROJECT, accountId: "account-1", operationId: `2026-12-24T12:00:00Z.${WALL}`, changes: [{ action: "add", item: "obstruction", id: WALL, floorId: FLOOR, values: { type: "wall", name: "", points: POINTS, height: 3, blocksViews: true, ...values } }] }).success;
    expect([add({ name: "x".repeat(100) }), add({ name: "x".repeat(101) })]).toEqual([true, false]);
    expect([add({ height: 0.1 }), add({ height: 0.05 }), add({ height: 50 }), add({ height: 51 })]).toEqual([true, false, true, false]);
  });

  it("the queue stopped: each reason on every wall that waits, a view-only page above the others, and none once it goes on", async () => {
    const cases = [["not_signed_in", REASONS.signedOut], ["two_step_setup_required", REASONS.twoStep], ["access_changed", REASONS.access], ["project_not_found", REASONS.access], ["account_changed", REASONS.otherAccount], ["origin_refused", REASONS.refused]] as const;
    for (const [code, line] of cases) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      await page.edit(OTHER, { height: 5 });
      await page.refuse(0, code);
      expect(page.reasons(), code).toEqual([[WALL, line], [OTHER, line]]);
      expect(page.told.includes(null), `${code}: the page is view-only`).toBe(line === REASONS.access);
      page.editing.may = false;
      page.queue.tell();
      expect(page.reasons(), `${code}, then a Viewer`).toEqual([[WALL, REASONS.access], [OTHER, REASONS.access]]);
      page.editing.may = true;
      void page.queue.resume();
      await settled();
      expect(page.reasons(), code).toEqual([[WALL, undefined], [OTHER, undefined]]);
    }
  });
});

describe("a full floor (E01-REQ-26, its exception)", () => {
  const FULL = "not saved: this floor already has 100 walls and obstructions, the most it can hold.";

  it("room is made by a deletion that is saved, or was done already: the refused walls of that floor and kind go again as they are, the first edited first, until it is full again; none of another floor or kind, and none for another refusal", async () => {
    const kinds = ITEM_KINDS as Record<string, (typeof ITEM_KINDS)["obstruction"]>;
    kinds.stub = { ...ITEM_KINDS.obstruction, list: "stubs" };
    try {
      for (const done of ["saved", "not there"]) {
        const level = uuid();
        const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
        await page.addFloor(level);
        const [first, second, elsewhere, stub] = [uuid(), uuid(), uuid(), uuid()];
        await page.draw(first);
        await page.refuse(0, "item_limit");
        await page.draw(second);
        await page.refuse(1, "item_limit");
        await page.draw(elsewhere, { floorId: level });
        await page.refuse(2, "item_limit");
        await page.draw(stub, { list: "stubs" });
        await page.refuse(3, "item_limit");
        await page.edit(OTHER, { height: 60 });
        await page.refuse(4, "invalid_input");
        // Another person's change is no deletion of this page's.
        void page.queue.resume();
        await settled();
        expect(page.sent, done).toHaveLength(5);
        await page.remove(WALL);
        await (done === "saved" ? page.save(5) : page.refuse(5, "item_not_found", { field: "changes.0.id" }));
        expect([page.change(6).id, page.change(6).action], done).toEqual([first, "add"]);
        expect(new Map(page.states() as [string, string][]).get(second), done).toBe(SAVING);
        await page.save(6);
        expect(page.change(7).id, done).toBe(second);
        await page.refuse(7, "item_limit");
        expect([page.sent.length, page.reasons()], done).toEqual([8, [[second, FULL], [elsewhere, FULL], [stub, FULL], [OTHER, REASONS.refused]]]);
      }
    } finally {
      delete kinds.stub;
    }
  });

  it("a limit of the whole project: a deletion on another floor makes room too, and the line speaks of the project", async () => {
    const kind = ITEM_KINDS.obstruction as { limit?: { per: string } };
    const before = kind.limit;
    kind.limit = { ...before!, per: "project" };
    try {
      const level = uuid();
      const page = pageWith(wallOf(WALL, 1));
      await page.addFloor(level);
      const id = uuid();
      await page.draw(id, { floorId: level });
      await page.refuse(0, "item_limit");
      expect(page.reasons()).toEqual([[id, "not saved: this project already has 100 walls and obstructions, the most it can hold."]]);
      await page.remove(WALL);
      await page.save(1);
      expect(page.change(2).id).toBe(id);
    } finally {
      kind.limit = before;
    }
  });
});

describe("deletions that are not made (E01-REQ-27, 54, 57, 58)", () => {
  it("refused as changed by someone else, or for another reason: the wall is back in its place, with the reason, and only a new deletion of the second goes out", async () => {
    const third = uuid();
    for (const [code, more, line] of [["item_changed", { field: "changes.0.version", current: [wallOf(WALL, 2)] }, REASONS.changed], ["invalid_input", {}, REASONS.refused]] as const) {
      const page = pageWith(wallOf(OTHER, 1, "First"), wallOf(WALL, 1), wallOf(third, 1, "Third"));
      const before = page.barrier(WALL);
      await page.remove(WALL);
      expect(page.reasons(), "on its way").toEqual([[WALL, undefined, "Wall 1"]]);
      await page.refuse(0, code, more);
      expect([page.reasons(), page.restored, page.barrier(WALL)], code).toEqual([[[WALL, line]], [WALL], before]);
      expect(page.list().map(({ name, place }) => [name, place])).toEqual([["Wall 1", "Building A · Ground floor"]]);
      expect(itemsIn(page.project() as never).map(({ id }: { id: string }) => id), "in its place").toEqual([OTHER, WALL, third]);
      void page.queue.resume();
      await settled();
      expect(page.sent, code).toHaveLength(1);
      await page.remove(WALL);
      if (code === "item_changed") expect([page.sent.length, page.restored.length, page.reasons()]).toEqual([1, 2, [[WALL, line]]]);
      else {
        expect(page.change(1)).toMatchObject({ action: "delete", version: 1 });
        await page.save(1);
        expect([page.states(), page.barrier(WALL)]).toEqual([[], undefined]);
      }
    }
  });

  it("one refused because the person may no longer edit, and one that then still waited: both walls are back, with that reason, and are not deleted by themselves when the role is back", async () => {
    for (const how of ["refused", "read"]) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1, "Wall 2"));
      await page.remove(WALL);
      await page.remove(OTHER);
      if (how === "refused") await page.refuse(0, "access_changed");
      page.editing.may = false;
      page.queue.tell();
      if (how === "read") {
        expect([page.states(), page.restored], "the first is still on its way").toEqual([[[WALL, SAVING], [OTHER, UNSAVED]], [OTHER]]);
        await page.refuse(0, "access_changed");
      }
      expect([page.reasons(), page.restored.toSorted()], how).toEqual([[[WALL, REASONS.access], [OTHER, REASONS.access]], [WALL, OTHER].toSorted()]);
      page.editing.may = true;
      void page.queue.resume();
      await settled();
      expect([page.sent.length, page.states()], how).toEqual([1, [[WALL, UNSAVED], [OTHER, UNSAVED]]]);
      // The person decides anew: an edit is saved, a deletion made.
      await page.edit(WALL, { height: 4 });
      expect(page.states(), how).toEqual([[WALL, SAVING], [OTHER, UNSAVED]]);
      await page.save(1);
      await page.remove(OTHER);
      await page.save(2);
      expect([page.states(), page.barrier(OTHER)], how).toEqual([[], undefined]);
    }
  });

  it("one without an answer is not taken back, whatever the person may do then", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.remove(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    page.queue.tell();
    expect([page.reasons(), page.restored]).toEqual([[[WALL, REASONS.unanswered, "Wall 1"]], []]);
  });

  it("taken back with an edit of its own still to save: once the role is back that edit goes, and the line goes with its answer; a value the store refused is not sent again and keeps its own line", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(OTHER, { height: 6 });
    await page.edit(WALL, { height: 4 });
    await page.remove(WALL);
    page.editing.may = false;
    page.queue.tell();
    expect(page.reasons()).toEqual([[OTHER, undefined], [WALL, REASONS.access]]);
    page.editing.may = true;
    void page.queue.resume();
    await page.save(0);
    await page.save(1);
    expect([page.held.get(WALL)!.values.height, page.barrier(WALL)!.height, page.states()]).toEqual([4, 4, []]);

    // Stopped again before that edit could go: the present reason, not the past one.
    const stoppedAgain = pageWith(wallOf(WALL, 1));
    await stoppedAgain.edit(WALL, { height: 4 });
    await stoppedAgain.remove(WALL);
    await stoppedAgain.refuse(0, "access_changed");
    stoppedAgain.editing.may = false;
    stoppedAgain.queue.tell();
    expect([stoppedAgain.restored, stoppedAgain.reasons()]).toEqual([[WALL], [[WALL, REASONS.access]]]);
    stoppedAgain.editing.may = true;
    void stoppedAgain.queue.resume();
    await settled();
    expect(stoppedAgain.states(), "its edit is on its way").toEqual([[WALL, SAVING]]);
    await stoppedAgain.refuse(1, "not_signed_in");
    expect(stoppedAgain.reasons()).toEqual([[WALL, REASONS.signedOut]]);

    const line = "not saved: use 100 characters or fewer.";
    const other = pageWith(wallOf(WALL, 1));
    await other.edit(WALL, { name: "x".repeat(101) });
    await other.refuse(0, "invalid_input", { field: "changes.0.values.name" });
    await other.remove(WALL);
    await other.refuse(1, "access_changed");
    other.editing.may = false;
    other.queue.tell();
    expect([other.restored, other.reasons()]).toEqual([[WALL], [[WALL, line]]]);
    other.editing.may = true;
    void other.queue.resume();
    await settled();
    expect([other.sent.length, other.reasons()]).toEqual([2, [[WALL, line]]]);
  });

  it("a deletion refused after an edit that had not been sent: the wall is back with that value, which then goes by itself and is saved; the line until then is never that it may have been", async () => {
    for (const code of ["operation_from_future", "operation_expired", "invalid_input"] as const) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(OTHER, { height: 6 });
      await page.edit(WALL, { height: 4 });
      await page.remove(WALL);
      await page.save(0);
      expect(page.change(1), code).toMatchObject({ action: "delete", id: WALL });
      await page.refuse(1, code);
      expect([page.restored, page.barrier(WALL)?.height, page.reasons()], code).toEqual([[WALL], 4, [[WALL, undefined]]]);
      expect(page.change(2), code).toEqual({ action: "change", item: "obstruction", id: WALL, version: 1, values: { height: 4 } });
      await page.save(2);
      expect([page.states(), page.held.get(WALL)!.values.height], code).toEqual([[], 4]);
    }
  });

  it("a deletion that waits behind an earlier edit without an answer was never sent: back when the role is lost, and the line is that of the edit, also for a wall whose addition got none", async () => {
    for (const isNew of [false, true]) {
      const page = isNew ? pageWith() : pageWith(wallOf(WALL, 1));
      await (isNew ? page.draw(WALL) : page.edit(WALL, { height: 4 }));
      await page.sent[0]!.answer(NO_ANSWER);
      await page.remove(WALL);
      expect([page.sent.length, page.restored], `new: ${isNew}, an Editor`).toEqual([1, []]);
      page.editing.may = false;
      page.queue.tell();
      expect([page.restored, page.reasons(), Boolean(page.barrier(WALL))], `new: ${isNew}`).toEqual([[WALL], [[WALL, REASONS.unanswered]], true]);
    }
  });

  it("several taken back are in their places again, in whatever order they were deleted", async () => {
    const ids = [uuid(), uuid(), uuid(), uuid()];
    for (const order of [[0, 1], [1, 0], [2, 0, 1], [3, 2, 1, 0]]) {
      const page = pageWith(...ids.map((id) => wallOf(id, 1)));
      // Edited first, so that the queue holds them in another order than they are deleted in.
      for (const n of order.toReversed()) await page.edit(ids[n]!, { height: 4 });
      for (const n of order) await page.remove(ids[n]!);
      page.editing.may = false;
      page.queue.tell();
      await page.refuse(0, "access_changed");
      expect(page.project().floors[0]!.barriers.map(({ id }) => id), order.join()).toEqual(ids);
    }
  });

  it("one that waits for a new sign-in stays, says so with its name, and is made then", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.remove(WALL);
    await page.refuse(0, "not_signed_in");
    expect([page.reasons(), page.list()[0]!.name, page.restored]).toEqual([[[WALL, REASONS.signedOut, "Wall 1"]], "Wall 1 (deleted)", []]);
    void page.queue.resume();
    await settled();
    await page.save(1);
    expect(page.states()).toEqual([]);
  });

  it("the wall is not there any more: the deletion is done, and Saved (E01-REQ-54)", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.remove(WALL);
    await page.refuse(0, "item_not_found", { field: "changes.0.id" });
    expect([page.states(), page.header(), page.restored, page.sent.length]).toEqual([[], [SAVED, 0], [], 1]);
  });

  it("deleted after its change was refused: gone and Saved when someone else had deleted it, back when they had changed it; nothing is sent, also when the deletion came before that answer", async () => {
    for (const early of [false, true]) {
      for (const [code, isBack] of [["item_not_found", false], ["item_changed", true]] as const) {
        const page = pageWith(wallOf(WALL, 1));
        await page.edit(WALL, { height: 4 });
        if (early) await page.remove(WALL);
        await page.refuse(0, code);
        if (!early) await page.remove(WALL);
        const what = `${code}, early: ${early}`;
        expect([page.sent.length, page.barrier(WALL)?.height, page.reasons()], what).toEqual([1, isBack ? 4 : undefined, isBack ? [[WALL, REASONS.changed]] : []]);
        expect(page.header(), what).toEqual(isBack ? [UNSAVED, 1] : [SAVED, 0]);
      }
    }
  });

  it("a wall whose addition was refused, or that was never sent: gone with its deletion, and nothing is sent for it (E01-REQ-58)", async () => {
    const page = pageWith(wallOf(WALL, 1));
    const [refusedOne, unsent] = [uuid(), uuid()];
    await page.draw(refusedOne);
    await page.refuse(0, "item_limit");
    await page.edit(WALL, { height: 4 });
    await page.draw(unsent);
    expect(page.states()).toEqual([[refusedOne, UNSAVED], [WALL, SAVING], [unsent, SAVING]]);
    await page.remove(refusedOne);
    await page.remove(unsent);
    expect(page.states()).toEqual([[WALL, SAVING]]);
    await page.save(1);
    expect([page.states(), page.header(), page.sent.length]).toEqual([[], [SAVED, 0], 2]);
  });

  it("the page's project of a moment before, without the wall that comes back, is not taken for a new deletion", async () => {
    const back: { id: string }[] = [];
    const items = [wallOf(WALL, 1), wallOf(OTHER, 1)];
    let rows: Row[] = [];
    const queue = createSaveQueue({ items, requestFor: async (change: Change) => ({ change }), send: async (_request: unknown, change: Change) => (change.id === WALL ? { kind: "refused", code: "invalid_input", settled: true } : new Promise(() => undefined)), onStates: (states: Row[]) => void (rows = states), onPutBack: (list: { id: string }[]) => void back.push(...list) } as never);
    const all = sharedProjectModel({ id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items }) as unknown as Project;
    const only = (update: (barriers: Barrier[]) => Barrier[]) => ({ ...all, floors: all.floors.map((floor) => ({ ...floor, barriers: update(floor.barriers) })) });
    queue.open();
    void queue.take(all);
    void queue.take(only((barriers) => barriers.slice(1)));
    await settled();
    void queue.take(only((barriers) => [{ ...barriers[1]!, height: 5 }]));
    await settled();
    expect([back.map(({ id }) => id), rows.find(({ id }) => id === WALL)]).toEqual([[WALL], { item: "obstruction", id: WALL, floorId: FLOOR, state: UNSAVED, reason: REASONS.refused }]);
  });
});

describe("the list (E01-REQ-21, 22; src/sync/unsavedList.js)", () => {
  const project = { buildings: [{ id: BUILDING, name: "Building A" }], floors: [{ id: FLOOR, buildingId: BUILDING, name: "Ground floor", barriers: [{ id: WALL, name: "Lobby", kind: "wall", points: POINTS, height: 3, enabled: true }, { id: OTHER, name: "  ", kind: "obstacle", points: POINTS, height: 3, enabled: true }] }] } as never;
  const row = (id: string, state: string, more = {}) => ({ item: "obstruction", id, floorId: FLOOR, state, ...more });
  const typedRows = (use: (typed: ReturnType<typeof createTypedValues>) => void) => {
    let rows: unknown[] = [];
    use(createTypedValues({ mayEdit: () => true, onRows: (now: unknown[]) => void (rows = now) } as never));
    return rows as never[];
  };

  it("one row for each item the header counts, with its kind, name, place, state, every reason once and what is typed", () => {
    const of = { item: "obstruction", id: WALL, floorId: FLOOR };
    const typing = typedRows((typed) => typed.hold({}, of));
    const kept = typedRows((typed) => { typed.keep({}, of, { field: "Name", text: "Lob" }, () => undefined); typed.keep({}, of, { field: "Height above floor", text: "4." }, () => undefined); });
    const queued = [row(WALL, UNSAVED, { reason: REASONS.access }), row(OTHER, SAVING), row("gone", UNSAVED, { reason: REASONS.signedOut, deleted: { kind: "Wall", name: "Old" } })];
    const shown = (...lists: never[][]) => listed(notSaved(...lists), project).map(({ kind, name, place, state, reasons, typed }) => ({ kind, name, place, state, reasons, typed }));
    const place = "Building A · Ground floor";
    expect(shown(queued as never, kept)).toEqual([
      { kind: "Wall", name: "Lobby", place, state: UNSAVED, reasons: [REASONS.access], typed: [{ field: "Name", text: "Lob" }, { field: "Height above floor", text: "4." }] },
      { kind: "Solid obstruction", name: "Solid obstruction", place, state: SAVING, reasons: [], typed: [] },
      { kind: "Wall", name: "Old (deleted)", place, state: UNSAVED, reasons: [REASONS.signedOut], typed: [] },
    ]);
    expect(shown([row(WALL, SAVING)] as never, typing)).toEqual([{ kind: "Wall", name: "Lobby", place, state: UNSAVED, reasons: [REASONS.typing], typed: [] }]);
    const both = notSaved([row(WALL, UNSAVED, { reason: REASONS.changed })] as never, typing);
    expect(both.get(itemKey({ item: "obstruction", id: WALL }))!.reasons).toEqual([REASONS.changed, REASONS.typing]);
    expect(standingReasons(both.get(itemKey({ item: "obstruction", id: WALL })))).toEqual([REASONS.changed]);
    expect(projectState(both)).toEqual({ state: UNSAVED, count: 1 });
  });

  it("choosing one: a wall on its floor, selected, with its middle on the map; a deleted one its floor alone", () => {
    expect(placeOf(row(WALL, UNSAVED), project)).toEqual({ floorId: FLOOR, select: { kind: "barrier", id: WALL }, at: { lat: (POINTS[0]!.lat + POINTS[1]!.lat) / 2, lng: -87.6366 } });
    expect(placeOf(row("gone", UNSAVED, { deleted: { kind: "Wall", name: "Old" } }), project)).toEqual({ floorId: FLOOR });
    expect(placeOf(row("nowhere", UNSAVED), project)).toEqual({ floorId: FLOOR });
  });

  it("what is told: one item with its name and reason, several with each reason once", () => {
    const rows = listed(notSaved([row(WALL, UNSAVED, { reason: REASONS.access }), row(OTHER, UNSAVED, { reason: REASONS.access })] as never), project);
    expect(newsText(rows.slice(0, 1))).toBe("Lobby: not saved: access changed");
    expect(newsText(rows)).toBe("not saved: access changed");
  });
});

describe("whatever happens (INV-2 to 4, the extra check of story 3)", () => {
  it("140 random steps with three walls or more, edited, drawn and deleted, with every kind of answer and someone else at work: a wall without a row is as the store last answered it, each Unsaved one has a reason, the list has as many rows as the header counts, and the other person's value stays in the store", async () => {
    const randomFrom = (seed: number) => () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = randomFrom(seed);
      const ids = [uuid(), uuid(), uuid()];
      const page = pageWith(...ids.map((id) => wallOf(id, 1)));
      /** The other person's heights, and every wall they touched, which this page hears of only by an answer. */
      const theirs = new Map<string, number>();
      const touched = new Set<string>();
      /** What the store last answered of each wall. */
      const known = new Map([...page.held].map(([id, { values }]) => [id, values]));
      let answered = 0;
      const check = (step: string) => {
        const where = `seed ${seed}, ${step}`;
        const rows = new Map(page.states() as [string, string][]);
        for (const [id, reason] of page.reasons() as [string, string | undefined][]) {
          expect(Boolean(reason), `${where}: a reason for Unsaved alone`).toBe(rows.get(id) === UNSAVED);
          if (reason) seen.add(reason);
        }
        for (const id of new Set([...ids, ...rows.keys()])) {
          if (rows.has(id)) continue;
          const shown = page.barrier(id);
          if (shown) expect([shown.height, shown.name], where).toEqual([known.get(id)?.height, known.get(id)?.name.value]);
          if (!touched.has(id)) expect(page.held.get(id)?.values, `${where}: in the store as on the page`).toEqual(shown && known.get(id));
        }
        for (const [id, height] of theirs) if (page.held.has(id)) expect(page.held.get(id)!.values.height, `${where}: the other person's value`).toBe(height);
        const count = [...rows.values()].filter((state) => state === UNSAVED).length;
        if (count) expect(page.header(), where).toEqual([UNSAVED, count]);
        expect(page.list(), where).toHaveLength(rows.size);
      };
      /** What the store answered to each operation that it made without the page being told. */
      const results = new Map<string, { status: number; body: { items: SavedItem[] } }>();
      /** What the store says to the `n`th request, as it does: its first result again, or by the version and by whether the wall is there. */
      const answer = async (n: number) => {
        const change = page.change(n);
        const first = results.get(page.sent[n]!.body.operationId);
        if (first) {
          await page.sent[n]!.answer(first);
          if (change.action === "delete") known.delete(change.id);
          else known.set(change.id, first.body.items[0]!.values);
          return;
        }
        if (change.action === "add" && page.held.has(change.id)) expect.fail(`seed ${seed}: one item, added twice`);
        const held = page.held.get(change.id);
        if (change.action !== "add" && !held) return page.refuse(n, "item_not_found", { field: "changes.0.id" });
        if (change.action !== "add" && held!.version !== change.version) return page.refuse(n, "item_changed", { current: [held] });
        if (change.action === "delete") known.delete(change.id);
        await page.save(n);
        if (change.action !== "delete") known.set(change.id, page.held.get(change.id)!.values);
      };
      for (let step = 0; step < 140; step += 1) {
        const what = random();
        const id = ids[Math.floor(random() * ids.length)]!;
        if (page.sent.length > answered && what < 0.45) {
          const n = answered;
          answered += 1;
          const how = random();
          if (how < 0.15) {
            // The server may have made it all the same.
            const { action, id: made, version } = page.change(n);
            const operation = page.sent[n]!.body.operationId;
            if (random() < 0.5 && !results.has(operation) && (action === "add" ? !page.held.has(made) : page.held.get(made)?.version === version)) { results.set(operation, page.make(n)); touched.add(made); }
            await page.refuse(n, (["updating", "data_newer_than_build"] as const)[Math.floor(random() * 2)]!);
          }
          else if (how < 0.25 && !results.has(page.sent[n]!.body.operationId)) await page.refuse(n, "invalid_input", { field: "changes.0.values.height" });
          else if (how < 0.28) { const { action, id: lostOne, version } = page.change(n); touched.add(lostOne); if (random() < 0.5 && !results.has(page.sent[n]!.body.operationId) && (action === "add" || page.held.get(lostOne)?.version === version)) page.make(n); await page.sent[n]!.answer(NO_ANSWER); }
          else if (how < 0.3) { page.editing.may = false; await page.refuse(n, "access_changed"); check(`${step}: a Viewer`); for (const [, reason] of page.reasons()) expect(reason, `seed ${seed}, ${step}: nothing goes by itself now`).not.toContain("again by itself"); expect(page.list().filter(({ row, reasons }) => row.deleted && !reasons[0]?.includes("may have")), `seed ${seed}, ${step}`).toEqual([]); page.editing.may = true; void page.queue.resume(); await settled(); }
          else if (how < 0.35) { await page.refuse(n, "not_signed_in"); check(`${step}: signed out`); void page.queue.resume(); await settled(); }
          else await answer(n);
        } else if (what < 0.5) await page.pass();
        else if (what < 0.54) {
          // Someone else, and then this page, which has not heard of it.
          touched.add(id);
          const held = page.held.get(id);
          if (held && random() < 0.5) { const height = 40 + Math.floor(random() * 9); theirs.set(id, height); page.held.set(id, { ...held, version: held.version + 1, values: { ...held.values, height } } as SavedItem); }
          else page.held.delete(id);
          await page.edit(id, { height: 30 + Math.floor(random() * 9) });
        } else if (what < 0.62) await page.remove(id);
        else if (what < 0.66) { const added = uuid(); ids.push(added); await page.draw(added); }
        else await page.edit(id, random() < 0.6 ? { height: 2 + Math.floor(random() * 4) } : { name: `Wall ${Math.floor(random() * 4)}` });
        check(`step ${step}`);
      }
      for (let turn = 0; turn < 60; turn += 1) {
        while (page.sent.length > answered) { answered += 1; await answer(answered - 1); }
        if ((await page.pass()).length === 0 && page.sent.length === answered) break;
      }
      check("at the end");
      // Not on the page, not on the list, and yet in the store: that would be the page saying Saved of what is not so.
      const listedNow = new Set(page.states().map(([id]) => id));
      for (const id of page.held.keys()) expect(Boolean(page.barrier(id)) || listedNow.has(id), `seed ${seed}: ${id} is left in the store alone`).toBe(true);
      for (const [, state] of page.states()) expect(state, `seed ${seed}: nothing is on its way for ever`).toBe(UNSAVED);
    }
    for (const line of [REASONS.updating, REASONS.data, REASONS.changed, REASONS.deleted, REASONS.signedOut, "not saved: the server did not accept the height."]) expect(seen, line).toContain(line);
  });
});

describe("what later kinds rely on", () => {
  it("two kinds named by one identifier, as a floor's placement and settings will be, are two items", async () => {
    const kinds = ITEM_KINDS as Record<string, (typeof ITEM_KINDS)["obstruction"]>;
    kinds.stub = { ...ITEM_KINDS.obstruction, list: "stubs" };
    try {
      const page = pageWith(wallOf(WALL, 1), { ...wallOf(WALL, 7), item: "stub" } as never);
      await settled();
      expect(page.sent).toEqual([]);
      await page.edit(WALL, { height: 4 });
      expect(page.change(0)).toMatchObject({ item: "obstruction", id: WALL, version: 1 });
      await page.remove(WALL);
      await page.sent[0]!.answer({ status: 200, body: { buildings: [], floors: [], items: [wallOf(WALL, 2)], deleted: [] } });
      expect(page.change(1)).toEqual({ action: "delete", item: "obstruction", id: WALL, version: 2 });
    } finally {
      delete kinds.stub;
    }
  });

  it("a floor that is full is told in the server's words, which name that limit", () => {
    const message = "A floor holds at most 100 walls and obstructions. Nothing was changed.";
    expect(changeOutcome(refused("item_limit", { message }) as never, "obstruction")).toMatchObject({ code: "item_limit", settled: true, reason: message });
  });
});

describe("an edit by the page's rules (editedBarrier)", () => {
  const theirs = { id: WALL, name: "  Lobby ", kind: "obstacle", points: [...POINTS, { lat: 41.8899, lng: -87.6365 }], height: 3, enabled: true };

  it("touches only what was edited, and refuses a wrong outline", () => {
    expect(editedBarrier(theirs, { ...theirs, height: 5 })).toEqual({ ...theirs, height: 5 });
    expect(editedBarrier(theirs, { ...theirs, name: " Lift " }).name).toBe("Lift");
    const closed = [...theirs.points.map((point) => ({ ...point, lat: point.lat + 0.0001 })), { lat: 41.8899, lng: -87.6366 }];
    expect(editedBarrier(theirs, { ...theirs, points: closed })).toEqual({ ...theirs, points: closed.slice(0, 3) });
    expect(() => editedBarrier(theirs, { ...theirs, points: POINTS })).toThrow("needs at least three");
    expect(editedBarrier(undefined, theirs).name).toBe("Lobby");
  });

  it("every item on a floor is found, and a floor without any is no problem", () => {
    expect(itemsIn({ floors: [{ id: FLOOR, barriers: [theirs] }, { id: uuid() }] })).toEqual([{ item: "obstruction", id: WALL, floorId: FLOOR, object: theirs }]);
  });
});
