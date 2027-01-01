import { describe, expect, it } from "vitest";
import { OPERATION_ID_KEPT_MS, operationIdAge } from "../shared/accessTokens";
import { DEVICE_PREFIXES, nextDeviceLabel } from "../shared/deviceRules";
import type { RefusalCode } from "../shared/refusal";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, itemsIn, withNumbers, withPlaced, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { SAVING, UNSAVED, CONFLICT, notSaved, projectState } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { BUILDING, asRead, FLOOR, PROJECT, SERVER_TIME, nameOf, refused, settled, uuid, type Body, type Row } from "./save-queue-helpers";

// The extra check of a high-risk story (story 2.2, devices): two members at once, each a page with its queue and its
// numbering as the workspace has them, against one store that does what the server does, in random order.

interface Device { id: string; label: string; type: string; name: string; bearing: number; lat: number; lng: number; status: string; provisional?: boolean }
type Project = { floors: { id: string; devices: Device[] }[] };
interface Held { version: number; values: Record<string, unknown>; by: number }

const DAY = OPERATION_ID_KEPT_MS;
/** How many devices the random store's floor holds, so that it is full now and then. */
const FLOOR_HOLDS = 9;
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const CAMERA = {
  lat: 41.8898, lng: -87.6366, height: 3.2, range: 28, lens: 4, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, catalogId: "camera-dome-4mp", status: "proposed",
  sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 2688, bearing: 180,
};
const TEXTS = ["name", "model", "mounting", "requirement", "notes"];
/** The store's values of a camera, as a page's addition sends them. */
const cameraValues = { type: "camera", name: "Dome", model: "Generic", mounting: "", requirement: "", notes: "", ...CAMERA, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 };

/** What of a device a random edit changes, on the page and in the store. */
const same = (on: Device, held: Held) => (["name", "bearing", "lat", "lng", "status"] as const).every((key) => on[key] === held.values[key]);

function world(seed: number, shared: number) {
  const random = randomFrom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const store = { items: new Map<string, Held>(), results: new Map<string, unknown>(), now: Date.parse(SERVER_TIME), used: new Set<string>(), holds: FLOOR_HOLDS };
  for (let n = 1; n <= shared; n += 1) store.items.set(uuid(), { version: 1, by: -1, values: { ...cameraValues, label: `C-0${n}` } });
  const problems: string[] = [];
  /** Devices that a page removed before the store had anything of them: they never arrive. */
  const removed = new Set<string>();
  /** Devices that a request changed which came after its page had stopped waiting: a later edit may meet it as another's. */
  const cameLate = new Set<string>();

  const answered = ([id, { version, values }]: [string, Held]) => {
    const texts = Object.fromEntries(TEXTS.map((key) => [key, nameOf(values[key] as string)]));
    return { item: "device", id, version, floorId: FLOOR, values: { ...values, ...texts } } as unknown as SavedItem;
  };
  const items = () => [...store.items].map(answered);
  const contents = () => ({ id: PROJECT, name: "Plant", serverTime: new Date(store.now).toISOString(), buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: items() });

  function member(who: number) {
    const account = `account-${who + 1}`;
    const state = { session: account as string | null, role: "editor" as "editor" | "viewer" | null, owesSetup: false, may: true, clockLost: false, inUse: null as string | null, isLate: false };
    const requests: { body: Body; answer: (reply: unknown) => void }[] = [];
    const readings: ((read: unknown) => void)[] = [];
    const times: ((read: unknown) => void)[] = [];
    const late: Body[] = [];
    let putOff: (() => void)[] = [];
    let rows: (Row & { unsent?: boolean })[] = [];
    const taken: { type: string; label: string }[] = [];
    /** The version of each device whose values this page last saw, and every change it has sent. */
    const shownAt = new Map<string, number>([...store.items.keys()].map((id) => [id, 1]));
    let marked = new Set<string>();
    /**
     * What was not saved when the right to edit was lost, as the run saw it itself, and that the person has not edited or
     * sent since by "Save again": the page sends nothing of it (version 6 story 2.3, E03-REQ-12).
     */
    const heldBack = new Set<string>();
    let listed: Row[] = [];
    const holdBack = () => { for (const { item, id } of listed) heldBack.add(`${item} ${id}`); };
    const sentChanges: { id: string; version?: number; values?: Record<string, unknown> }[] = [];
    const isOwnValues = (id: string, now: Held) => sentChanges.some((change) => change.id === id && (change.version ?? 0) + 1 === now.version && Object.entries(change.values ?? {}).every(([key, value]) => JSON.stringify(now.values[key]) === JSON.stringify(value)));

    /** The store's answer to a request of this member's that reaches it now, in the server's order. */
    function handle(body: Body, isLate = false) {
      const [change] = body.changes;
      const age = operationIdAge(body.operationId, store.now);
      if (age !== "ok") return refused(age);
      if (state.session === null) return refused("not_signed_in");
      if (state.owesSetup) return refused("two_step_setup_required");
      if (state.session !== body.accountId) return refused("account_changed");
      if (state.role !== "editor") return refused("access_changed");
      const first = store.results.get(body.operationId);
      if (first) return first;
      const now = store.items.get(change.id);
      if (change.action === "delete") problems.push("a device's deletion was sent");
      const wrong = () => {
        const { lng } = { ...now?.values, ...change.values } as { lng: number };
        return lng < -180 ? refused("invalid_input", { field: "changes.0.values.lng" }) : null;
      };
      if (change.action === "add") {
        if (store.used.has(change.id)) return refused("item_exists", { field: "changes.0.id" });
        const bad = wrong();
        if (bad) return bad;
        if (store.items.size >= store.holds) return refused("item_limit");
        // One of a request that was left without an answer may arrive after its device was removed (an accepted limit).
        if (removed.has(change.id) && !isLate) problems.push("a device removed as never sent was sent");
        store.used.add(change.id);
        const all = [...store.items.values()].map(({ values }) => ({ type: values.type as string, label: values.label as string }));
        store.items.set(change.id, { version: 1, by: who, values: { ...change.values, label: nextDeviceLabel(all, "camera", DEVICE_PREFIXES.camera) } });
      } else {
        if (!now) return refused("item_not_found", { field: "changes.0.id" });
        if (now.version !== change.version) return refused("item_changed", { current: [] });
        const bad = wrong();
        if (bad) return bad;
        if (now.by !== who && now.by !== -1 && shownAt.get(change.id) !== now.version && !isOwnValues(change.id, now)) problems.push("a change made over a value of the other member's that the page never showed");
        store.items.set(change.id, { by: who, version: now.version + 1, values: { ...now.values, ...change.values } });
      }
      const answer = structuredClone({ status: 200, body: { buildings: [], floors: [], items: [answered([change.id, store.items.get(change.id)!])], deleted: [] } });
      store.results.set(body.operationId, answer);
      return answer;
    }

    let project = sharedProjectModel(contents()) as unknown as Project;
    const devices = () => project.floors[0]!.devices;
    /** What answers have the page show and it has not drawn yet: React draws them later, at once only for a person's own act. */
    let pending: ((before: Project) => Project)[] = [];
    const commit = () => {
      const before = project;
      project = pending.reduce((all, update) => update(all), project);
      pending = [];
      if (project === before) return;
      see();
      isTaking = true;
      void queue.take(project);
      isTaking = false;
    };
    /** While the queue is given the page's project: what it says then is drawn with it, before the person sees it. */
    let isTaking = false;
    /** What the page has just as the store holds it is seen at that version: the queue counts it as saved (version 6 story 2.5, E05-REQ-03). */
    const see = () => {
      for (const device of devices()) {
        const held = store.items.get(device.id);
        if (held && Object.entries(ITEM_KINDS.device.values(device as never)).every(([name, value]) => JSON.stringify(held.values[name]) === JSON.stringify(value))) shownAt.set(device.id, held.version);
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
    const show = (update: (list: Device[]) => Device[]) => act((before) => ({ ...before, floors: before.floors.map((floor) => ({ ...floor, devices: update(floor.devices) })) }));
    /** The devices that the store has named to this page. */
    const named = new Set<string>();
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
      onTakeIn: (values: { id: string }[]) => {
        for (const { id } of values) shownAt.set(id, store.items.get(id)!.version);
        later((before) => withTakenIn(before as never, values as never) as unknown as Project);
      },
      // As App.jsx does: every label the store named is kept, and the page shows its own and moves its guesses.
      onNumbered: (given: { id: string; type: string; label: string }[]) => {
        for (const { id } of given) named.add(id);
        taken.push(...given);
        later((before) => withNumbers(before as never, given as never, taken as never) as unknown as Project);
      },
      isInUse: ({ id }: { id: string }) => id === state.inUse,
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

    return {
      /** The person presses "Save again": what the list offers may go. */
      saveAgain() {
        for (const { item, id, again } of listed as (Row & { again?: boolean })[]) if (again) heldBack.delete(`${item} ${id}`);
        void queue.sendAgain();
      },
      state, requests, readings, times, late, queue, handle, show, devices, read, found, commit, named,
      isBehind: () => pending.length > 0,
      rows: () => rows,
      waits: () => putOff.length,
      async pass() {
        const now = putOff;
        putOff = [];
        for (const run of now) run();
        await settled();
      },
      /** As App.jsx's `place`: a guess, marked, and an identifier of its own. */
      place() {
        const capacity = { networked: true, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 };
        const device = { id: uuid(), provisional: true, type: "camera", name: "Dome", model: "Generic", mounting: "", requirement: "", notes: "", ...CAMERA, capacity };
        act((before) => withPlaced(before as never, FLOOR, device as never, "C", taken as never) as unknown as Project);
      },
      /** As App.jsx's `removeDevice`, offered only for a device that the store has nothing of. */
      remove(id: string) {
        if (!queue.isUnsent({ item: "device", id } as never)) return false;
        if (store.items.has(id) && named.has(id)) problems.push("a device the page was told of was offered removal");
        removed.add(id);
        show((list) => list.filter((device) => device.id !== id));
        return true;
      },
      edit(id: string, part: Partial<Device>) {
        show((list) => list.map((device) => (device.id === id ? { ...device, ...part } : device)));
      },
    };
  }
  const members = [member(0), member(1)];
  return { random, pick, store, problems, cameLate, members, late: () => members.flatMap((one) => one.late) };
}

type World = ReturnType<typeof world>;

/** What must hold after every step of a run. */
function check(run: World, where: string) {
  expect(run.problems, where).toEqual([]);
  const stored = [...run.store.items.values()].map(({ values }) => values.label);
  expect(new Set(stored).size, `${where}: no two devices in the store with one label`).toBe(stored.length);
  for (const [who, member] of run.members.entries()) {
    const at = `${where}, member ${who}`;
    const devices = member.devices();
    expect(new Set(devices.map(({ label }) => label)).size, `${at}: no two devices on a page with one label`).toBe(devices.length);
    const rows = new Map(member.rows().map((row) => [row.id, row]));
    for (const device of devices) {
      if (rows.has(device.id)) continue;
      const held = run.store.items.get(device.id)!;
      expect(held, `${at}: a device with no line is in the store`).toBeTruthy();
      expect([device.label, Boolean(device.provisional)], `${at}: Saved, so with the store's label, and no guess`).toEqual([held.values.label, false]);
      // The other member's later change of one both have is not shown until story 2.4.
      if (held.by !== 1 - who) expect(same(device, held), `${at}: Saved, and so in the store as on the page`).toBe(true);
    }
    for (const { state, reason } of member.rows()) expect(Boolean(reason), `${at}: a reason for every row but Saving`).toBe(state !== SAVING);
    const [state, count] = [CONFLICT, UNSAVED].map((one) => [one, member.rows().filter((row) => row.state === one).length] as const).find(([, many]) => many) ?? [];
    if (state) expect(projectState(notSaved(member.rows())), at).toEqual({ state, count });
  }
}

function arriveLate(run: World, member: World["members"][number]) {
  const body = member.late.shift()!;
  const isNew = !run.store.results.has(body.operationId);
  if ((member.handle(body, true) as { status: number }).status === 200 && isNew) run.cameLate.add(body.changes[0].id);
}

const OPEN = ["updating", "data_newer_than_build", "update_not_completed", "may_have_been_saved"] as const satisfies readonly RefusalCode[];
const CONFLICTS = new Set<string>([REASONS.changed, REASONS.changedSince]);

/** `shared` devices that both members have and may edit: with none, nothing either does meets what the other did. */
/** With `comesBack` the network comes back, or both pages are shown again, after some of the steps. */
async function randomRun(seed: number, shared: number, comesBack = false) {
  const back = randomFrom(seed + 5_000);
  const run = world(seed, shared);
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
  /** The edits that each device's owner or members made last, to see that none is lost. */
  for (let step = 0; step < 200; step += 1) {
    const who = random() < 0.5 ? 0 : 1;
    const member = members[who]!;
    const what = random();
    const { requests, readings, times, late, state } = member;
    if (member.isBehind() && random() < 0.4) {
      member.commit();
      await settled();
    } else if (requests.length > 0 && what < 0.5) {
      const { body, answer } = requests.shift()!;
      const how = isGarbled && random() < 0.7 ? 0.85 : random();
      let reply: unknown;
      if (how < 0.55) reply = member.handle(body);
      else {
        reply = how < 0.68 ? NO_ANSWER : how < 0.82 ? refused(pick(OPEN)) : how < 0.9 ? { status: 200, body: "saved" } : null;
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
    } else if (readings.length > 0 && what < 0.5) {
      const how = random();
      readings.shift()!(how < 0.7 ? member.read() : how < 0.9 ? { kind: "failed" } : { kind: "failed", otherAccount: true });
      await settled();
    } else if (times.length > 0 && what < 0.5) {
      times.shift()!(random() < 0.5 ? { kind: "failed" } : member.found());
      await settled();
    } else if (what < 0.54) await member.pass();
    else if (what < 0.58 && late.length > 0) arriveLate(run, member);
    else if (what < 0.595) { store.now += DAY + 60_000; store.results.clear(); }
    else if (what < 0.61) state.clockLost = true;
    else if (what < 0.67) await recover(who);
    // The floor fills, or room is made on it.
    else if (what < 0.69) store.holds = random() < 0.5 ? Math.max(store.items.size, 1) : FLOOR_HOLDS;
    else if (state.may) {
      const devices = member.devices();
      const one = devices.length > 0 ? pick(devices) : null;
      if (what < 0.77 && devices.length < FLOOR_HOLDS) member.place();
      else if (one && what < 0.82) member.remove(one.id);
      // Few values of each, so that one is often put back; a longitude past 180 degrees is refused.
      else if (one) member.edit(one.id, pick([{ bearing: pick([180, 10, 20]) }, { name: pick(["Dome", "Dome 1", "Dome 2"]) }, { lat: pick([CAMERA.lat, 41.81]) }, { status: pick(["proposed", "existing"]) }, { lng: pick([CAMERA.lng, CAMERA.lng, -190]) }]));
      await settled();
    }
    if (comesBack && back() < 0.25) {
      for (const one of members) void one.queue.tryNow();
      await settled();
    }
    check(run, `seed ${seed}, shared ${shared}, step ${step}`);
  }
  // From here on everything answers, and every edit settles by itself.
  store.holds = FLOOR_HOLDS;
  for (const member of members) member.state.isLate = false, member.commit();
  await recover(0);
  await recover(1);
  for (const member of members) while (member.late.length > 0) arriveLate(run, member);
  for (let turn = 0; turn < 600; turn += 1) {
    let moved = false;
    for (const [who, member] of members.entries()) {
      if (member.requests.length > 0) { const { body, answer } = member.requests.shift()!; answer(member.handle(body)); moved = true; }
      else if (member.readings.length > 0) { member.readings.shift()!(member.read()); moved = true; }
      else if (member.times.length > 0) { member.times.shift()!(member.found()); moved = true; }
      else if (member.waits() > 0) { await member.pass(); moved = true; }
      // A reading asked for while the role was gone, and answered after, is believed once (projectChanges.js): the queue
      // goes on at the project's next reading, or the next edit.
      else if (member.rows().some(({ again, reason }) => again || reason === REASONS.access || reason === REASONS.mayBeAccess)) { await recover(who); moved = true; }
      else {
        // Of the devices the full floor has no room for, the person removes each.
        const full = member.rows().find(({ reason }) => reason?.startsWith("not saved: this floor already has"));
        if (full && member.remove(full.id)) moved = true;
        // And puts back a place that the store refused.
        const astray = member.devices().find(({ lng }) => lng < -180);
        if (!moved && astray) { member.edit(astray.id, { lng: CAMERA.lng }); moved = true; }
      }
      await settled();
      check(run, `seed ${seed}, shared ${shared}, at the end, turn ${turn}, member ${who}`);
    }
    if (!moved) break;
  }
  return run;
}

/**
 * After a run has come to rest: nothing waits, and what is not saved says that someone else changed it, or, in a run of
 * replies the page cannot read, that the server did not accept it. With `shared` none, only a request of the page's own
 * that came late can read as someone else's (story 4).
 */
function atRest(run: World, seed: number, shared: number, seen: Set<string>) {
  for (const [who, member] of run.members.entries()) {
    const where = `seed ${seed}, member ${who}`;
    expect([member.requests.length, member.readings.length, member.waits()], `${where}: it comes to rest`).toEqual([0, 0, 0]);
    for (const { id, reason } of member.rows()) {
      seen.add(reason!);
      expect(CONFLICTS.has(reason!) || (seed % 4 === 0 && reason === REASONS.refused), `${where}: ${reason}`).toBe(true);
      if (shared === 0 && CONFLICTS.has(reason!)) expect(run.cameLate.has(id), `${where}: ${reason}`).toBe(true);
    }
    // Every label on the page is the store's, but for a device whose addition the page was told the server does not accept.
    for (const device of member.devices()) {
      const held = run.store.items.get(device.id);
      // An addition that the page was told is refused may have arrived all the same, unseen (an accepted limit).
      if (held && device.provisional && !member.named.has(device.id)) expect(member.rows().map(({ id }) => id), where).toContain(device.id);
      else if (held) expect([device.label, device.provisional], where).toEqual([held.values.label, undefined]);
      else expect([seed % 4, device.provisional], `${where}: not in the store`).toEqual([0, true]);
    }
  }
}

describe("a device's number, in the page's queue (E01-REQ-36, 59)", () => {
  /** A member alone, with one camera placed and its request taken. */
  async function placed(beforeItGoes?: (member: World["members"][number]) => Promise<void>) {
    const run = world(1, 0);
    const member = run.members[0]!;
    await settled();
    if (beforeItGoes) member.state.clockLost = true;
    member.place();
    if (beforeItGoes) {
      await settled();
      await beforeItGoes(member);
      member.state.clockLost = false;
      member.times.shift()!({ kind: "failed" });
    }
    await settled();
    return { run, member, id: member.devices()[0]!.id, first: member.requests.shift()! };
  }

  it("the label of the reply takes the guess's place and sends nothing; a value changed meanwhile stays, and goes on the version that save made", async () => {
    const { run, member, id, first } = await placed();
    member.edit(id, { name: "Lobby" });
    // Someone else took C-01 meanwhile.
    run.store.items.set(uuid(), { version: 1, by: 1, values: { ...cameraValues, label: "C-01" } });
    first.answer(member.handle(first.body));
    await settled();
    expect(member.devices()).toMatchObject([{ label: "C-02", name: "Lobby" }]);
    expect(member.devices()[0]!.provisional).toBeUndefined();
    expect(member.requests.map(({ body }) => body.changes[0])).toEqual([{ action: "change", item: "device", id, version: 1, values: { name: "Lobby" } }]);
    member.requests[0]!.answer(member.handle(member.requests[0]!.body));
    member.requests.shift();
    await settled();
    expect([member.rows(), member.requests]).toEqual([[], []]);
  });

  it("a guess that gives way is no edit: a queue that a refusal stopped stays stopped", async () => {
    const { run, member, first } = await placed();
    member.state.session = null;
    first.answer(member.handle(first.body));
    await settled();
    member.place();
    await settled();
    // The queue went on for the new edit, and is stopped again.
    member.requests.shift()!.answer(refused("not_signed_in"));
    await settled();
    expect(member.requests).toEqual([]);
    const moved = withNumbers({ floors: [{ id: FLOOR, devices: member.devices() }] } as never, [], [{ type: "camera", label: "C-01" }]) as unknown as Project;
    expect(moved.floors[0]!.devices.map(({ label }) => label)).toEqual(["C-03", "C-02"]);
    member.show(() => moved.floors[0]!.devices);
    await settled();
    expect(member.requests, "nothing goes by itself").toEqual([]);
    expect(run.problems).toEqual([]);
  });

  it("removable until its request goes; not while it is on its way or unanswered, nor once a reading did not find it, as it may still arrive", async () => {
    let before: boolean[] = [];
    const unsentOf = (member: World["members"][number], id: string) => [member.queue.isUnsent({ item: "device", id } as never), Boolean(member.rows()[0]!.unsent)];
    const { member, id, first } = await placed(async (member) => void (before = unsentOf(member, member.devices()[0]!.id)));
    const unsent = () => unsentOf(member, id);
    expect(before, "while its request is being made").toEqual([true, true]);
    expect(unsent()).toEqual([false, false]);
    first.answer(NO_ANSWER);
    await settled();
    expect(unsent()).toEqual([false, false]);
    // The person may only view: the project is read once, and does not hold it.
    member.state.role = "viewer";
    member.state.may = false;
    void member.queue.mayEditChanged();
    await settled();
    member.readings.shift()!(member.read());
    await settled();
    expect(unsent()).toEqual([false, false]);
  });

  it("not removable once a newer addition is left without an answer, whatever was refused before it: that one may still arrive", async () => {
    const { member, id, first } = await placed();
    first.answer(refused("invalid_input", { field: "changes.0.values.lng" }));
    await settled();
    expect(member.queue.isUnsent({ item: "device", id } as never), "refused, and nothing of it on its way").toBe(true);
    member.edit(id, { lng: -87.6 });
    await settled();
    member.requests.shift()!.answer(NO_ANSWER);
    await settled();
    member.state.role = "viewer";
    member.state.may = false;
    void member.queue.mayEditChanged();
    await settled();
    member.readings.shift()!(member.read());
    await settled();
    expect(member.queue.isUnsent({ item: "device", id } as never)).toBe(false);
  });

  it("removable when its addition was refused before the store looked, and when the store refused it", async () => {
    for (const code of ["not_signed_in", "item_limit"] as const) {
      const { member, id, first } = await placed();
      first.answer(refused(code));
      await settled();
      expect([member.queue.isUnsent({ item: "device", id } as never), member.rows()[0]!.unsent], code).toEqual([true, true]);
      expect(member.remove(id)).toBe(true);
      await settled();
      expect([member.rows(), member.requests]).toEqual([[], []]);
    }
  });

  /** A member whose one addition got no answer: a reading that did not find it has it sent anew, as the person may edit again and chooses so. */
  async function notFound(edit?: (member: World["members"][number], id: string) => void) {
    const { run, member, id, first } = await placed();
    first.answer(NO_ANSWER);
    await settled();
    edit?.(member, id);
    await settled();
    await lose(member);
    await regain(member);
    return { run, member, id, first };
  }
  /** The person may only view, and the project is read once for what is open. */
  async function lose(member: World["members"][number]) {
    member.state.role = "viewer";
    member.state.may = false;
    void member.queue.mayEditChanged();
    await settled();
    member.readings.shift()!(member.read());
    await settled();
  }
  async function regain(member: World["members"][number]) {
    member.state.role = "editor";
    member.state.may = true;
    void member.queue.resume();
    member.saveAgain();
    await settled();
  }
  /** Answers every request with what the store does, and returns the changes that were sent. */
  async function answerAll(member: World["members"][number]) {
    const sent: Body["changes"][0][] = [];
    while (member.requests.length > 0) {
      const { body, answer } = member.requests.shift()!;
      sent.push(body.changes[0]);
      answer(member.handle(body));
      await settled();
    }
    return sent;
  }
  /** Another device's addition gets no answer, and the reading made for it names everything the store holds. */
  async function readForAnother(member: World["members"][number]) {
    member.place();
    await settled();
    member.requests.shift()!.answer(NO_ANSWER);
    await settled();
    await lose(member);
  }

  it("an addition that arrived late, named by a reading made for another device, is in the store: it cannot be removed, and what the store refused of it stays refused, sent as a change (E01-REQ-36)", async () => {
    const { run, member, id, first } = await notFound((member, id) => member.edit(id, { lng: -190 }));
    member.requests.shift()!.answer(refused("invalid_input", { field: "changes.0.values.lng" }));
    await settled();
    expect(member.queue.isUnsent({ item: "device", id } as never), "refused, and not found").toBe(true);
    member.handle(first.body, true);
    await readForAnother(member);
    expect([member.queue.isUnsent({ item: "device", id } as never), member.remove(id)]).toEqual([false, false]);
    expect(member.devices()[0]!.provisional).toBeUndefined();
    await regain(member);
    expect((await answerAll(member)).filter((change) => change.id === id)).toEqual([{ action: "change", item: "device", id, version: 1, values: { lng: -190 } }]);
    expect(member.rows().find((row) => row.id === id)).toMatchObject({ state: UNSAVED, reason: "not saved: the server did not accept the position." });
    expect(run.problems).toEqual([]);
  });

  it("one that someone else has changed since says so, is not written over and cannot be removed (E01-REQ-57)", async () => {
    const { run, member, id, first } = await notFound((member, id) => member.edit(id, { lng: -190 }));
    member.requests.shift()!.answer(refused("invalid_input", { field: "changes.0.values.lng" }));
    await settled();
    member.handle(first.body, true);
    const held = run.store.items.get(id)!;
    run.store.items.set(id, { ...held, version: 2, by: 1, values: { ...held.values, bearing: 10 } });
    await readForAnother(member);
    await regain(member);
    expect(member.queue.isUnsent({ item: "device", id } as never)).toBe(false);
    expect(member.rows().find((row) => row.id === id)!.reason).toBe(REASONS.changed);
    expect(member.requests.filter(({ body }) => body.changes[0].id === id)).toEqual([]);
    expect(member.devices()[0]).toMatchObject({ lng: -190 });
  });

  it("a value put back while the earlier change may still arrive is sent, and Saved is said only when the store has it (INV-2)", async () => {
    const run = world(1, 2);
    const [id, other] = [...run.store.items.keys()] as [string, string];
    const member = run.members[0]!;
    await settled();
    member.edit(id, { status: "existing" });
    await settled();
    const first = member.requests.shift()!;
    first.answer(NO_ANSWER);
    await settled();
    // Another device's request is on its way as the first one grows too old for the page: the project is read for it, and
    // the other device, edited again meanwhile, goes before it.
    run.store.now += DAY - 60_000;
    member.edit(other, { bearing: 9 });
    await settled();
    const held = member.requests.shift()!;
    run.store.now += 121_000;
    await member.pass();
    held.answer(member.handle(held.body));
    await settled();
    member.edit(other, { bearing: 8 });
    member.readings.shift()!(member.read());
    await settled();
    expect(member.requests.map(({ body }) => body.changes[0].id)).toEqual([other]);
    // The first request reaches the store now, just inside its day there, and the person sets the status back.
    run.store.now -= 121_000;
    member.handle(first.body, true);
    run.store.now += 121_000;
    expect(run.store.items.get(id)!.values.status).toBe("existing");
    member.edit(id, { status: "proposed" });
    await settled();
    expect(member.rows().map((row) => row.id), "not Saved while the store may hold the other value").toContain(id);
    for (let turn = 0; turn < 6; turn += 1) {
      await answerAll(member);
      while (member.readings.length > 0) {
        member.readings.shift()!(member.read());
        await settled();
      }
      await member.pass();
    }
    expect([run.store.items.get(id)!.values.status, member.devices()[0]!.status ?? "proposed", member.rows()]).toEqual(["proposed", "proposed", []]);
  });

  it("a reading that names another member's device, which the page does not show, moves a guess of its number (E01-REQ-59)", async () => {
    const { run, member, first } = await placed();
    first.answer(NO_ANSWER);
    await settled();
    run.store.items.set(uuid(), { version: 1, by: 1, values: { ...cameraValues, label: "C-01" } });
    expect(member.devices()).toMatchObject([{ label: "C-01", provisional: true }]);
    await lose(member);
    expect(member.devices()).toMatchObject([{ label: "C-02", provisional: true }]);
  });

  it("a device held on the map as a reading finds it changed keeps the person's values, and says that someone else changed it", async () => {
    const { run, member, id, first } = await placed();
    member.handle(first.body);
    first.answer(NO_ANSWER);
    await settled();
    const held = run.store.items.get(id)!;
    run.store.items.set(id, { ...held, version: 2, by: 1, values: { ...held.values, bearing: 10 } });
    member.state.inUse = id;
    run.store.now += DAY + 60_000;
    await member.pass();
    member.readings.shift()!(member.read());
    await settled();
    expect(member.devices()).toMatchObject([{ label: "C-01", bearing: 180 }]);
    expect(member.rows().map(({ reason }) => reason)).toEqual([REASONS.changed]);
    expect(member.requests).toEqual([]);
  });
});

describe("devices, two members at once (E01-REQ-33, 59; INV-1 to 4)", () => {
  const RUNS = 150;
  /**
   * Seeds past those runs at which a fault of the queue was first found, and are run too: an item that the store holds and
   * the page offered to remove (388, 1139), and "Saved" for a value put back while the earlier one still arrived (1816).
   */
  const FOUND = { own: [388, 1816], shared: [1139] };
  const seeds = (first: number, found: number[]) => [...Array.from({ length: RUNS }, (_, n) => first + n), ...found];

  it("200 random steps each on devices of their own, with replies made and not made, lost, late or unreadable, every stop and a full floor: in the end every edit is Saved, no label is given twice and every label on each page is the store's", async () => {
    for (const seed of seeds(1, FOUND.own)) {
      const run = await randomRun(seed, 0);
      atRest(run, seed, 0, new Set<string>());
      for (const member of run.members) {
        const unsaved = new Set(member.rows().map(({ id }) => id));
        for (const device of member.devices().filter(({ id }) => !unsaved.has(id))) expect(same(device, run.store.items.get(device.id)!), `seed ${seed}: no edit is lost`).toBe(true);
      }
    }
  }, 600_000);

  it("the same with the network coming back and the pages shown again between the steps (version 6 story 2.3; E03-REQ-08, 09): every edit is Saved in the end", async () => {
    for (const seed of seeds(2001, [])) atRest(await randomRun(seed, 0, true), seed, 0, new Set<string>());
  }, 600_000);

  it("the same with three devices both members edit: the other's value is never written over unseen, and what is not saved says that someone else changed it", async () => {
    const seen = new Set<string>();
    for (const seed of seeds(1001, FOUND.shared)) {
      const run = await randomRun(seed, 3);
      atRest(run, seed, 3, seen);
    }
    expect(seen).toContain(REASONS.changed);
  }, 600_000);
});
