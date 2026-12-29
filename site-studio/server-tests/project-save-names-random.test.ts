import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { OperationRefusal } from "../server/objects/ObjectBase";
import { ProjectItems } from "../server/project-room/projectItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { CHANGED_SINCE_OPENED } from "../src/projects/projectChanges.js";
import { SAVING } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { memoryStore, namesPage, refused, seeded, settled, type Editor, type NameChange, type Row, type Store } from "./names-helpers";

// Names of buildings and floors at random (version 6 story 2.3, story 8; INV-2, INV-3, INV-5): two tabs of one person
// type into forms against a store that does what the server does, a colleague renames, replies are lost and late,
// requests that got no answer arrive later, the role goes and comes and is learned late, and the person corrects, removes
// from a list that may be a step old, and chooses "Save again". The same seed makes the same run.
//
// What is accepted and not looked for: two tabs that give one item the same name can take each other's save for their own
// (accepted-limits.md), and a name refused for one already in use may still arrive once that one is freed.

const RUNS = 300;
/** How many of the same seeds go against the server's own `ProjectItems.apply` in place of the test's store. */
const SERVER_RUNS = 20;
const STEPS = 110;
/** The lines that give the queue's own stop, or the lost right to edit, as why a name is not saved. */
const HELD_BACK: string[] = [REASONS.access, REASONS.signedOut, REASONS.twoStep, REASONS.otherAccount];

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

async function run(seed: number, under: Store) {
  const random = randomFrom(seed);
  const pick = <T>(of: T[]) => of[Math.floor(random() * of.length)]!;
  const log: string[] = [];
  const said = (what: string) => `seed ${seed}: ${what} ${JSON.stringify(log.slice(-40))}`;
  /** Every name each item has had in the store, and who gave it; and whose request the store is at. */
  const history: { id: string; name: string; by: string }[] = [];
  let acting = "init";
  let role = "editor";
  let typed = 0;

  function tab(who: string, store: Store) {
    /** The names this person has saved in this tab's forms, and each item's latest. */
    const saved = new Set<string>();
    const latest = new Map<string, string>();
    /** The items that the person added here, and removed; those held for lost access that nothing has asked to send. */
    const added = new Set<string>();
    const removed = new Set<string>();
    const marked = new Set<string>();
    /** Each name the page has shown, by item. */
    const shown = new Set<string>();
    /** The name last sent for each item, and whether the store made it. */
    const lastSent = new Map<string, { name: string; isMade: boolean }>();
    let form: (Editor & { draft?: string }) | null = null;
    /** The requests that got no answer and never arrived, which may arrive yet, by their place in `page.sent`. */
    const onTheWay: { at: number; aged: number }[] = [];
    /** How often a day has passed: the server takes no request made before. */
    let aged = 0;
    let isLate = false;
    /** The list as it was drawn at each of the last steps, the latest last. */
    const drawn: Row[][] = [[]];
    const wrong: string[] = [];
    const page = namesPage({
      read: store.read,
      apply(change: NameChange) {
        const last = history.findLast(({ id }) => id === change.id);
        const made = store.apply(change);
        if ("code" in made) return made;
        if (change.action === "rename" && last!.by !== who && last!.by !== "init") expect(shown.has(`${change.id} ${last!.name}`), said(`"${change.name}" was written over "${last!.name}" of ${last!.by}, unseen`)).toBe(true);
        // One that arrives late is heard of by nobody.
        if (!isLate) lastSent.get(change.id)!.isMade = true;
        return made;
      },
    }, {
      // Called inside `ask`, where the queue takes anything thrown for a request without an answer: what is wrong with it
      // is kept, and `check` says it.
      heard(change, operationId) {
        log.push(`${who} sends ${change.action} "${change.name}"@${change.version} ${operationId.slice(-4)}`);
        if (!saved.has(change.name)) wrong.push(`"${change.name}" was sent and nobody saved it here`);
        if (marked.has(change.id)) wrong.push(`"${change.name}" was sent by itself while held`);
        if (removed.has(change.id)) wrong.push(`"${change.name}" was sent after it was removed`);
        if (!page.editing.may) wrong.push(`"${change.name}" was sent by one who may not edit`);
        if (change.action === "add" && !(added.has(change.id) && (!change.floor || added.has(change.floor.id)))) wrong.push(`"${change.name}" was added under an identifier no press made`);
        lastSent.set(change.id, { name: change.name, isMade: lastSent.get(change.id)?.name === change.name && lastSent.get(change.id)!.isMade });
      },
    });
    const list = () => page.rows() as Row[];
    const nameOn = (id: string) => page.named(id);
    const canRename = (id: string) => page.queue.isHeld({ item: "floor", id }) || list().some((row) => row.id === id);
    const press = (item: "building" | "floor", id: string, name: string) => {
      saved.add(name);
      latest.set(id, name);
    };
    const outcomes = () => {
      const open = page.sent.findIndex((request) => request.reply === undefined);
      return open < 0 ? null : open;
    };
    return {
      page,
      isQuiet: () => page.sent.every((request) => request.reply === "gone") && !page.readings.length && !page.hasPutOff(),
      process(calm = false) {
        const at = outcomes();
        if (at === null) return;
        const how = random();
        acting = who;
        const request = page.sent[at]!;
        if (!calm && how < 0.14) request.reply = refused(pick(["two_step_setup_required", "account_changed", "not_signed_in", "updating"] as const));
        else if (!calm && how < 0.26) {
          request.reply = NO_ANSWER;
          onTheWay.push({ at, aged });
        }
        else {
          const reply = page.serve(at, role);
          request.reply = !calm && how < 0.48 ? NO_ANSWER : reply;
        }
      },
      hasOnTheWay: () => onTheWay.length > 0,
      /** The changes that may arrive yet. */
      coming: () => onTheWay.filter((late) => late.aged === aged).map(({ at }) => page.sent[at]!.change),
      /** One that never arrived arrives now. */
      arrive() {
        if (!onTheWay.length) return;
        const [late] = onTheWay.splice(Math.floor(random() * onTheWay.length), 1);
        if (late!.aged !== aged) return;
        acting = who;
        log.push(`${who} late "${page.sent[late!.at]!.change.name}"`);
        isLate = true;
        page.serve(late!.at, role);
        isLate = false;
      },
      async deliver() {
        const request = page.sent.find(({ reply }) => reply !== undefined && reply !== "gone");
        if (!request) return;
        const { reply } = request;
        const code = (reply as { body?: { error?: { code?: string } } }).body?.error?.code;
        log.push(`${who} reply "${request.change.name}" ${code ?? (reply === NO_ANSWER ? "none" : "saved")}`);
        request.reply = "gone";
        await request.answer(reply);
      },
      async read(calm = false) {
        if (!page.readings.length) return;
        const reading = page.readings.splice(Math.floor(random() * page.readings.length), 1)[0]!;
        if (!calm && random() < 0.25) return reading(pick([{ kind: "failed" }, { kind: "signedOut", message: "Signed out." }, { kind: "failed", setupRequired: true }, { kind: "failed", noAnswer: true }]));
        log.push(`${who} reads as ${role}`);
        reading(role === "none" ? { kind: "notFound", message: "" } : { kind: "found", project: { ...page.contents, role, ...under.read() } });
        await settled();
      },
      pass: () => page.pass(),
      resume() { void page.queue.resume(); void page.queue.lookAgain(); },
      tryNow: () => void page.queue.tryNow(),
      age() { page.clock.now += 25 * 3_600_000; aged += 1; },
      /** The page takes up the role. */
      async learn() {
        if (page.editing.may === (role === "editor")) return;
        log.push(`${who} may ${role === "editor"}`);
        await page.role(role);
        if (!page.editing.may) form = null;
      },
      open(kind = pick(["floor", "floor", "floor", "building", "newFloor", "newFloor", "newBuilding"])) {
        if (!page.editing.may) return;
        const project = page.project();
        if (kind === "floor") {
          const floors = project.floors.filter(({ id }) => canRename(id));
          const { id, buildingId, name } = pick(floors);
          form = { kind: "floor", id, buildingId, opened: name };
        } else if (kind === "building") {
          const { id, name } = pick(project.buildings);
          form = { kind: "building", id, opened: name };
        } else form = { kind: kind === "newBuilding" ? "building" : "floor", buildingId: kind === "newFloor" ? pick(project.buildings).id : undefined };
      },
      /** A row of the list is chosen: its form, with the name in it. */
      choose() {
        if (!page.editing.may || !list().length) return;
        const { item, id } = pick(list());
        const found = item === "building" ? page.project().buildings.find((one) => one.id === id) : page.project().floors.find((one) => one.id === id);
        if (found) form = { kind: item as "floor", id, buildingId: (found as { buildingId?: string }).buildingId, opened: found.name };
      },
      save() {
        if (!page.editing.may) return;
        if (!form) this.open();
        const { kind, id, buildingId } = form!;
        const project = page.project();
        const gone = id ? !nameOn(id) : kind === "floor" && !project.buildings.some((one) => one.id === buildingId);
        if (gone) { form = null; return; }
        // Now and then the name it has, or one that another may have.
        const how = random();
        // Or the one it has in other letters, which is another spelling of it.
        const draft = id && how < 0.3 ? nameOn(id)! : id && how < 0.37 ? nameOn(id)!.toUpperCase() : how > 0.92 ? pick([...project.buildings, ...project.floors]).name : `Name ${(typed += 1)}`;
        const why = page.form(form!, draft);
        if (why) {
          if (why === CHANGED_SINCE_OPENED) form!.opened = nameOn(id!);
          else if (random() < 0.5) form = null;
          log.push(`${who} form refuses "${draft}": ${why}`);
          return;
        }
        log.push(`${who} saves ${kind} "${draft}" ${id ? "rename" : "new"}`);
        form = null;
        if (id) {
          press(kind, id, draft);
          marked.delete(id);
          page.rename(kind, id, draft);
          expect(list().find((row) => row.id === id)?.marked, said(`"${draft}" was saved in its form and is still held`)).toBeFalsy();
        } else {
          saved.add(draft);
          // Nothing is sent before the page's change returns: the request is made first.
          const made = kind === "floor" ? [page.addFloor(buildingId!, draft)] : Object.values(page.addBuilding(draft));
          for (const one of made) added.add(one);
          latest.set(made[0]!, draft);
        }
      },
      cancel() { form = null; },
      sendAgain() {
        if (!page.editing.may) return;
        for (const row of list()) if (row.again) marked.delete(row.id);
        log.push(`${who} Save again`);
        void page.queue.sendAgain();
      },
      /** Remove, as offered by the list as it is, or as it was drawn some steps ago. */
      remove() {
        const offered = (random() < 0.5 ? pick(drawn) : list()).filter((row) => row.unsent && nameOn(row.id) !== undefined);
        if (!page.editing.may || !offered.length) return;
        const { item, id } = pick(offered);
        log.push(`${who} removes ${item}`);
        const gone = [id, ...page.project().floors.filter((floor) => floor.buildingId === id).map((floor) => floor.id)];
        if (page.remove(item as "floor", id)) for (const one of gone) removed.add(one);
      },
      check() {
        expect(wrong, said("sent")).toEqual([]);
        const project = page.project();
        for (const { id, name } of [...project.buildings, ...project.floors]) shown.add(`${id} ${name}`);
        drawn.push(list());
        if (drawn.length > 6) drawn.shift();
        for (const id of removed) expect(history.some((one) => one.id === id), said(`a removed item is in the store`)).toBe(false);
        // What has no row, and does not wait in a building that has one, is held under the name shown.
        const listed = new Set(list().map(({ id }) => id));
        for (const one of [...project.buildings, ...project.floors] as { id: string; name: string; buildingId?: string }[]) {
          if (listed.has(one.id) || listed.has(one.buildingId!)) continue;
          const item = one.buildingId ? "floor" : "building";
          expect(page.queue.saved({ item, id: one.id })?.name, said(`"${one.name}" has no row and is not held so`)).toBe(one.name);
        }
        const additions = this.coming().filter(({ action }) => action === "add");
        for (const row of list()) {
          if (row.unsent) expect(additions.some(({ id, floor }) => id === row.id || floor?.id === row.id), said(`Remove is offered for "${nameOn(row.id)}", of which an addition may still arrive`)).toBe(false);
          if (row.marked) marked.add(row.id);
          // Nothing is deleted here.
          expect(row.reason ?? "", said("something is said to be gone")).not.toMatch(/deleted|no longer in the project/);
          const mayArrive = onTheWay.some((late) => {
            if (late.aged !== aged) return false;
            const { change } = page.sent[late.at]!;
            if (change.id !== row.id || change.name !== nameOn(row.id)) return false;
            const held = under.read();
            const now = [...held.buildings, ...held.floors].find(({ id }) => id === change.id);
            return change.action === "add" ? !now : now?.version === change.version;
          });
          if (mayArrive) expect(HELD_BACK, said(`"${nameOn(row.id)}" may still arrive and is said to be not saved`)).not.toContain(row.reason);
          const last = lastSent.get(row.id);
          if (last?.isMade && last.name === nameOn(row.id)) expect(row.reason ?? "", said(`"${last.name}" is in the store and said to be not saved`)).not.toMatch(/^not saved:/);
        }
        // A name typed and saved in a form is in the store or was, was replaced by a later one, was removed, or is listed.
        for (const [id, name] of latest) {
          const isStored = history.some((one) => one.id === id && one.name === name);
          const isListed = nameOn(id) === name && list().some((row) => row.id === id);
          expect(isStored || isListed || removed.has(id), said(`"${name}" was saved and is lost`)).toBe(true);
        }
      },
      list,
    };
  }

  // The store's own history, whoever writes.
  const recording: Store = {
    read: under.read,
    apply(change) {
      const made = under.apply(change);
      if (!("code" in made)) for (const one of [...made.buildings, ...made.floors]) history.push({ id: one.id, name: one.name.value, by: acting });
      return made;
    },
  };
  seeded(recording);
  const tabs = [tab("one", recording), tab("two", recording)];
  const step = async () => {
    await settled();
    for (const one of tabs) one.check();
  };
  const acts = [
    ["process", 14], ["deliver", 14], ["read", 9], ["pass", 5], ["resume", 3], ["tryNow", 2], ["age", 1], ["learn", 8],
    ["open", 12], ["choose", 8], ["save", 24], ["cancel", 2], ["sendAgain", 4], ["remove", 8], ["arrive", 6],
  ] as const;
  const total = acts.reduce((sum, [, weight]) => sum + weight, 0);
  for (let turn = 0; turn < STEPS; turn += 1) {
    const how = random();
    if (how < (role === "editor" ? 0.02 : 0.1)) {
      role = role === "editor" ? pick(["viewer", "none"]) : "editor";
      log.push(`role ${role}`);
    } else if (how < 0.14) {
      const held = under.read();
      const item = random() < 0.25 ? "building" : "floor";
      const one = pick(held[`${item}s` as const]);
      acting = "colleague";
      // Now and then a name that the person may type next.
      const other = random();
      let name = other < 0.2 ? `Name ${typed + 1}` : other < 0.3 ? one.name.value.toUpperCase() : `Theirs ${turn}`;
      let target = one;
      // Or takes a name that is on its way, on another beside the one that is to get it.
      const wanted = tabs.flatMap((tab) => tab.coming());
      if (other >= 0.6 && wanted.length) {
        const change = pick(wanted);
        const buildingId = change.buildingId ?? held.floors.find(({ id }) => id === change.id)?.buildingId;
        const beside = (change.item === "building" ? held.buildings : held.floors.filter((floor) => floor.buildingId === buildingId)).filter(({ id }) => id !== change.id);
        if (change.item === item && beside.length) [name, target] = [change.name, pick(beside)];
      }
      recording.apply({ action: "rename", item, id: target.id, version: target.version, name });
      log.push(`colleague: ${item} "${target.name.value}" is "${name}"`);
    } else {
      let at = random() * total;
      const [act] = acts.find(([, weight]) => (at -= weight) < 0)!;
      await pick(tabs)[act]();
    }
    await step();
  }
  // Everything answers from here on, and what is on its way arrives. Once both tabs are quiet, "Save again" is pressed,
  // and everything answers once more.
  role = "editor";
  const answerAll = async () => {
    for (let turn = 0; turn < 120 && (turn < 3 || tabs.some((one) => !one.isQuiet() || one.hasOnTheWay())); turn += 1) {
      for (const one of tabs) {
        await one.learn();
        one.resume();
        await step();
        one.process(true);
        await one.deliver();
        await step();
        await one.read(true);
        await step();
        await one.pass();
        await step();
        one.arrive();
        await step();
      }
    }
    expect(tabs.map((one) => one.isQuiet()), said("not quiet")).toEqual([true, true]);
  };
  await answerAll();
  for (const one of tabs) one.sendAgain();
  await step();
  await answerAll();
  for (const one of tabs) expect(one.list().filter(({ state, marked }) => state === SAVING || marked), said("saving or held for ever")).toEqual([]);
}

/** The server's own rules (`ProjectItems.apply`) on a room's storage, emptied first. */
function serverStore(storage: DurableObjectStorage): Store {
  const items = new ProjectItems(storage);
  for (const table of ["floors", "buildings", "scopes"]) storage.sql.exec(`DELETE FROM ${table}`);
  // What a reading of a room always has.
  storage.sql.exec(`INSERT INTO scopes (id, name, state, started_by, started_by_name, started_at) VALUES ('scope', 'Phase', 'in_progress', 'account-1', 'A', 0)`);
  return {
    read: () => {
      const { buildings, floors } = items.read();
      return { buildings, floors } as never;
    },
    apply(change) {
      try {
        return storage.transactionSync(() => ProjectItems.changed(items.apply([change] as never, { accountId: "account-1", via: null } as never))) as never;
      } catch (error) {
        if (error instanceof OperationRefusal) return { code: error.code as never };
        throw error;
      }
    },
  };
}

describe("names at random in two tabs (INV-2, INV-3, INV-5, E03-REQ-13, 41 to 51)", () => {
  it(`${RUNS} runs of ${STEPS} steps`, async () => {
    for (let seed = 1; seed <= RUNS; seed += 1) await run(seed, memoryStore());
  }, 600_000);

  it(`${SERVER_RUNS} of them against the server's own rules`, async () => {
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("names-at-random"));
    await runInDurableObject(room, async (_instance, state) => {
      for (let seed = 1; seed <= SERVER_RUNS; seed += 1) await run(seed, serverStore(state.storage));
    });
  }, 600_000);
});
