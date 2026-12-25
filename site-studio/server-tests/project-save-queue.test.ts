import { describe, expect, it } from "vitest";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { savedItem, type SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { changeOutcome, createItemQueue } from "../src/projects/projectChanges.js";
import { editedBarrier, sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, itemsIn } from "../src/sync/itemKinds.js";
import { createSaveQueue } from "../src/sync/saveQueue.js";
import { SAVED, SAVING, UNSAVED, itemKey, notSaved, projectState } from "../src/sync/saveState.js";

// The page's queue of edits to a shared project's items (story 2.2, story 1; src/sync/saveQueue.js), with the requests and
// outcomes the page gives it (src/projects/projectChanges.js): what is sent, when, on which version, and what is not; and
// what it says of each item's save state (story 2; src/sync/saveState.js).

const SERVER_TIME = "2026-12-24T12:00:00.000Z";
const uuid = () => crypto.randomUUID();
const [PROJECT, BUILDING, FLOOR, WALL, OTHER] = [uuid(), uuid(), uuid(), uuid(), uuid()];
const nameOf = (value: string, source: "member" | "agent" = "member") => ({ value, source, ref: "account-1" });
const POINTS = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6366 }];
const wallOf = (id: string, version: number, name = "Wall 1"): SavedItem => ({ item: "obstruction", id, version, floorId: FLOOR, values: { type: "wall", name: nameOf(name), points: POINTS, height: 3, blocksViews: true } });

interface Barrier { id: string; name: string; kind: string; points: { lat: number; lng: number }[]; height: number; enabled: boolean }
interface Change { action: "add" | "change" | "delete"; item: string; id: string; version?: number; floorId?: string; values?: Record<string, unknown> }
interface Body { projectId: string; accountId: string; operationId: string; changes: [Change] }
interface Row { item: string; id: string; floorId: string; state: string }
type Project = { floors: { id: string; barriers: Barrier[] }[] };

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
    told,
    editing,
    session,
    clock,
    change: (n: number) => sent[n]!.body.changes[0],
    /** An edit of a wall on the page, a new wall, and a wall removed. */
    edit: (id: string, part: Partial<Barrier>) => show((barriers) => barriers.map((barrier) => (barrier.id === id ? { ...barrier, ...part } : barrier))),
    draw: (id: string) => show((barriers) => [...barriers, { id, name: "Wall 9", kind: "wall", points: POINTS, height: 3, enabled: true }]),
    putBack: (barrier: Barrier) => show((barriers) => [...barriers, barrier]),
    remove: (id: string) => show((barriers) => barriers.filter((barrier) => barrier.id !== id)),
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
    let broken = false;
    const page = queueWith({ mayEdit: () => { if (broken) throw new Error("test"); return true; }, send: async (_request, change) => savedAs(change) });
    broken = true;
    await expect(page.edit(WALL, { height: 4 })).resolves.toBeUndefined();
    expect(page.states()).toEqual([[WALL, UNSAVED]]);
    broken = false;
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
