import { describe, expect, it } from "vitest";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { parseKept } from "../src/account/keptEdits.js";
import { withAdded, withName } from "../src/projects/sharedProject.js";
import { compare } from "../src/sync/conflict.js";
import { ITEM_KINDS, withPlaced } from "../src/sync/itemKinds.js";
import { sameValue } from "../src/sync/sameValue.js";
import {
  PLAN, browserStorage, count, everyItemIn, keptRows, memoryStore, objectOf, openPage, refused, rowId, settled, withItem,
  type Change, type Kept, type Page, type Request, type Values,
} from "./put-back-helpers";

// "Put back" at random (version 6 story 2.3, story 7, and story 2.5, story 4; INV-1 to INV-4): account A in up to two tabs, over every kind of
// item, against a store that answers as the server does; account B, who signs in and takes a page over, and works on the
// project meanwhile; replies that are lost or late, requests that arrive after all, readings that fail, a browser
// storage that fails in every way, "Put back" at any step, and the comparisons of what is then in conflict, drawn and
// ended by a press, also on what was drawn before. The same seed makes the same run.
//
// What is checked:
// - INV-3: a change or a deletion that the store makes of A's is on a version since which nobody but A has written the
//   item: none since the page that typed the value saw it, or showed it beside the value that the person then chose.
// - INV-2: each value that A typed is in the store's past, or kept in the browser, or on a page as an unsaved edit, or was
//   let go by a choice; and each addition and deletion likewise.
// - Nothing is made twice: an addition of A's has an identifier that a press made, and no name is two items'.
// - Every kept edit is one that the form of account/keptEdits.js takes.
//
// What is accepted and not looked for (accepted-limits.md, story 2.3): an item removed from a page while its addition may
// still arrive.
//
// A larger run is this file copied, with other figures here: the Workers runtime passes no variables of the shell on.

const RUNS = 500;
const KINDS_ENDED = ["building", "floor", "obstruction", "device", "route", "zone", "note", "analysis", "placement", "capacity"];
const FROM = 1;
const STEPS = 100;

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Compared { saved: { version: number; values: Values | null } | null; mine: Values; isDeletedHere: boolean }
interface At { item: string; id: string; floorId: string | null }
interface Intent { page: number; key: string; kind: "value" | "exists" | "deleted"; name?: string; value?: unknown }

async function run(seed: number, tally: Record<string, number>) {
  const random = randomFrom(seed);
  const pick = <T>(of: readonly T[]) => of[Math.floor(random() * of.length)]!;
  const log: string[] = [];
  const said = (what: string) => `seed ${seed}: ${what}\n${log.slice(-80).join("\n")}`;
  const counted = (what: string, by = 1) => { tally[what] = (tally[what] ?? 0) + by; };
  let made = 0;
  const uuid = () => `00000000-0000-4000-8000-${String((made += 1)).padStart(12, "0")}`;
  /** A number no value has had. */
  let number = 0;
  const next = () => (number += 1);

  /** Who the store is at the request of. */
  let actor: "A" | "B" = "B";
  /** Who wrote each version of each item, and every value each item has had. */
  const writers = new Map<string, Map<number, string>>();
  const history = new Set<string>();
  /** What the store had of each item at each version. */
  const versions = new Map<string, Values>();
  /** The version that the page saw as each value was typed, or each deletion asked for. */
  const basis = new Map<string, number>();
  /** The tab whose request the store has, and what a kept deletion was made on, by the row that holds it. */
  let sender = 0;
  const keptBasis = new Map<string, number>();
  const deletedKey = (key: string, who: number) => `${key} deleted ${who}`;
  const wrong: string[] = [];
  const valueKey = (key: string, name: string, value: unknown) => `${key} ${name} ${JSON.stringify(value)}`;

  const store = memoryStore(uuid, (change, before) => {
    const key = `${change.item} ${change.id}`;
    if (actor !== "A" || change.action === "add") return;
    const now = store.holds(change.item, change.id)!;
    const sent = change.action === "rename" ? { name: change.name } : change.action === "delete" ? null : change.values!;
    const since = (seen: number | undefined, what: string) => {
      if (seen === undefined) { wrong.push(`${what} of ${key} was sent and A never made it`); return; }
      for (let version = seen + 1; version <= before!.version; version += 1) {
        if (writers.get(key)!.get(version) !== "A") wrong.push(`${what} of ${key}, made on version ${seen}, was written over version ${version} of B's`);
      }
    };
    if (sent === null) { since(basis.get(deletedKey(key, sender)), "a deletion"); return; }
    for (const [name, value] of Object.entries(sent)) {
      if (!sameValue(now.values[name], value)) since(basis.get(valueKey(key, name, value)), `the ${name} ${JSON.stringify(value)}`);
    }
  });
  /** Has the store take a change, and notes who wrote what. */
  function take(by: "A" | "B", operationId: string, change: Change, who = 0) {
    actor = by;
    sender = who;
    const reply = store.serve(operationId, change);
    if (reply.status === 200) {
      const body = reply.body as { buildings: { id: string; version: number }[]; floors: { id: string; version: number }[]; items: { item: string; id: string; version: number }[] };
      for (const { item, id, version } of [...body.buildings.map((one) => ({ ...one, item: "building" })), ...body.floors.map((one) => ({ ...one, item: "floor" })), ...body.items]) {
        const key = `${item} ${id}`;
        if (!writers.has(key)) writers.set(key, new Map());
        if (!writers.get(key)!.has(version)) writers.get(key)!.set(version, by);
        const now = store.holds(item, id);
        if (now && !versions.has(`${key} ${version}`)) versions.set(`${key} ${version}`, now.values);
        for (const [name, value] of Object.entries(now?.values ?? {})) history.add(valueKey(key, name, value));
      }
    }
    return reply;
  }

  // The project.
  const building = uuid();
  const [ground, first] = [uuid(), uuid()];
  take("B", "seed-building", { action: "add", item: "building", id: building, name: "Building A", floor: { id: ground, name: "Ground floor" } });
  take("B", "seed-floor", { action: "add", item: "floor", id: first, buildingId: building, name: "Level 1" });
  const places = () => [{ lat: 41 + next() / 1e6, lng: -87 }, { lat: 41.1, lng: -87.1 }, { lat: 41.2, lng: -87 }];
  const camera = () => ITEM_KINDS.device.values({ type: "camera", name: `Device ${next()}`, lat: 41.5, lng: -87.5, bearing: 0, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920 } as never) as Values;
  /** All the values of a new item of the kind `item` on the floor, or null where it can have none. */
  function valuesOf(item: string, devices: string[]): Values | null {
    if (item === "obstruction") return { type: "wall", name: `Wall ${next()}`, points: places().slice(0, 2), height: 3, blocksViews: true };
    if (item === "device") return camera();
    if (item === "route") return devices.length < 2 ? null : { name: `Run ${next()}`, fromDeviceId: devices[0], toDeviceId: devices[devices.length - 1], via: [], cableType: "cat6", slackPercent: 10 };
    if (item === "zone") return { name: `Zone ${next()}`, type: "perimeter", targetLevel: null, targetPercent: 80, points: places() };
    if (item === "note") return { title: `Note ${next()}`, notes: "", measurements: [], anchor: devices.length && random() < 0.5 ? { kind: "device", deviceId: pick(devices) } : { kind: "point", lat: 41, lng: -87 } };
    if (item === "analysis") return { area: null, targetHeight: next() / 1000 };
    if (item === "capacity") return { retentionDays: next() % 3000 + 1 };
    return { lat: 41, lng: -87, width: 80, height: 50, rotation: 0, opacity: 0.5, visible: true, locked: false, name: `Plan ${next()}`, filename: "plan.png", sourcePdf: null };
  }
  /** A value of an item of the kind `item` that can be typed anew: its name and what it is. */
  function newValue(item: string): [string, unknown] {
    if (item === "obstruction") return random() < 0.6 ? ["height", 1 + next() / 1000] : ["name", `Wall ${next()}`];
    if (item === "device") return pick<() => [string, unknown]>([() => ["height", 1 + next() / 1000], () => ["name", `Device ${next()}`], () => ["lat", 41 + next() / 1e5],
      // Of the values that belong together, each side may change another.
      () => ["lens", 3 + next() / 1000], () => ["fov", 60 + next() / 1000]])();
    if (item === "note") return ["title", `Note ${next()}`];
    if (item === "analysis") return ["targetHeight", next() / 1000];
    if (item === "capacity") return ["retentionDays", next() % 3000 + 1];
    if (item === "zone") return random() < 0.5 ? ["name", `Zone ${next()}`] : ["targetPercent", 1 + (next() % 990) / 10];
    if (item === "route") return ["name", `Run ${next()}`];
    if (item === "placement") return ["name", `Plan ${next()}`];
    return ["name", `${item} ${next()}`];
  }
  const KINDS = ["obstruction", "obstruction", "obstruction", "device", "device", "route", "zone", "note", "analysis", "placement", "capacity"];
  const isOnly = (item: string) => ["analysis", "placement", "capacity"].includes(item);
  const project = uuid();
  const idOf = (item: string, floorId: string) => (item === "capacity" ? project : isOnly(item) ? floorId : uuid());
  const floorOf = (item: string, floorId: string) => (item === "capacity" ? null : floorId);
  {
    const devices: string[] = [];
    for (const item of ["device", "device", "obstruction", "obstruction", "route", "zone", "note", "analysis"]) {
      const id = idOf(item, ground);
      take("B", `seed-${next()}`, { action: "add", item, id, floorId: floorOf(item, ground), values: valuesOf(item, devices)! });
      if (item === "device") devices.push(id);
    }
  }
  // Nothing of the set-up was answered as an earlier operation of it, or refused.
  expect([store.buildings.length, store.floors.length, [...store.items.values()].map((one) => one.item).sort()], said("the set-up"))
    .toEqual([1, 2, ["analysis", "device", "device", "note", "obstruction", "obstruction", "route", "zone"]]);
  /** Every identifier that A or B has made. */
  const ids = new Set<string>();
  const storage = browserStorage();
  const lost: { operationId: string; change: Change; who: number }[] = [];
  let intents: Intent[] = [];
  let pages: { page: Page; who: number }[] = [];
  let opened = 0;
  function open() {
    pages.push({ page: openPage(store, project, uuid), who: (opened += 1) });
    log.push(`tab ${opened} opens`);
  }
  open();

  const meant = (who: number, key: string, name: string | undefined, intent: Omit<Intent, "page" | "key" | "name">) => {
    intents = intents.filter((one) => !(one.page === who && one.key === key && (name === undefined || one.name === name || one.kind === "deleted")));
    intents.push({ page: who, key, name, ...intent });
  };

  /** One edit of the kind the page's controls make. */
  function edit({ page, who }: { page: Page; who: number }) {
    const now = page.project();
    const how = random();
    const all = everyItemIn(now as never) as unknown as (At & { object: Values })[];
    const openFloors = now.floors.filter((floor) => page.queue.isHeld({ item: "floor", id: floor.id }));
    const version = (at: At) => (page.queue.describe(at as never) as { version: number | null }).version ?? 0;
    if (how < 0.06) {
      const item = random() < 0.4 ? "building" : "floor";
      const [id, floorId, name] = [uuid(), uuid(), `${item} ${next()}`];
      const buildingId = item === "building" ? undefined : pick(now.buildings).id;
      ids.add(id).add(floorId);
      meant(who, `${item} ${id}`, undefined, { kind: "exists" });
      page.change((before) => withAdded(before as never, { item, id, buildingId, floorId: item === "building" ? floorId : id, name } as never, PLAN));
      log.push(`tab ${who} adds ${item} ${id}`);
    } else if (how < 0.3) {
      const item = pick(KINDS);
      const floor = pick(openFloors.length ? openFloors : now.floors);
      if (!page.queue.isHeld({ item: "floor", id: floor.id })) return;
      const devices = floor.devices.map(({ id }) => id);
      const id = idOf(item, floor.id);
      if (isOnly(item) && all.some((one) => one.item === item && one.id === id)) return;
      // A device or a note that was removed keeps its identifier, so a kind named by its floor is made once on a page.
      const values = valuesOf(item, devices);
      if (!values) return;
      const floorId = floorOf(item, floor.id);
      const key = `${item} ${id}`;
      ids.add(id);
      meant(who, key, undefined, { kind: "exists" });
      for (const [name, value] of Object.entries(values)) basis.set(valueKey(key, name, value), 0);
      const object = objectOf(item, id, values, undefined) as Values;
      if (item === "device") page.change((before) => withPlaced(before as never, floor.id, { ...object, provisional: true } as never, "C", []));
      else page.change((before) => withItem(before as never, { item, id, floorId } as never, object as never));
      log.push(`tab ${who} adds ${key}`);
    } else if (how < 0.85) {
      if (!all.length) return;
      // Mostly an item of another kind than a name.
      const target = random() < 0.85 ? pick(all.filter((one) => one.item !== "building" && one.item !== "floor").length ? all.filter((one) => one.item !== "building" && one.item !== "floor") : all) : pick(all);
      const { item, id, floorId, object } = target;
      const key = `${item} ${id}`;
      // The first floor of a building that is not saved has no addition to carry a new name, and no form (App.jsx).
      if (item === "floor" && !page.queue.isHeld({ item, id }) && !page.queue.isUnsaved({ item, id })) return;
      let [name, value] = newValue(item);
      // Now and then a value that the item had before, as a person puts one back.
      if (name !== "name" && name !== "title" && random() < 0.15) {
        const past = [...versions].filter(([at]) => at.startsWith(`${key} `)).map(([, values]) => values[name]).filter((one) => one !== undefined);
        if (past.length) value = pick(past);
      }
      // Now and then back to what the store holds, where an earlier sending of another value may still arrive.
      const known = page.queue.known(target as never)?.values as Values | undefined;
      if (known && Object.hasOwn(known, name) && random() < 0.25) value = known[name];
      // The person's own edit of an item in use is no change under their hands.
      page.inUse.delete(key);
      basis.set(valueKey(key, name, value), version(target));
      meant(who, key, name, { kind: "value", value });
      log.push(`tab ${who} sets ${name} of ${key} to ${JSON.stringify(value)}, seen at ${version(target)}`);
      if (item === "building" || item === "floor") {
        page.change((before) => withName(before as never, item, id, value as string));
        return;
      }
      const kind = ITEM_KINDS[item as "zone"];
      const values = { ...(kind.values(object as never) as Values), [name]: value };
      page.change((before) => withItem(before as never, { item, id, floorId } as never, objectOf(item, id, values, object) as never));
    } else {
      const removable = all.filter(({ item, id }) => ["obstruction", "route", "zone"].includes(item) || (["device", "note"].includes(item) && page.queue.isUnsent({ item, id })));
      if (!removable.length) return;
      const target = pick(removable);
      const { item, id, floorId } = target;
      const key = `${item} ${id}`;
      // A device that something names stays, as the page's control takes what names it along.
      if (item === "device" && all.some((one) => JSON.stringify(one.object).includes(id) && one.id !== id)) return;
      // The latest of the versions that this tab saw as it was asked for: which of them a sending carries is not told.
      basis.set(deletedKey(key, who), Math.max(version(target), basis.get(deletedKey(key, who)) ?? 0));
      page.inUse.delete(key);
      intents = intents.filter((one) => !(one.page === who && one.key === key));
      if (!page.queue.isUnsent({ item, id })) intents.push({ page: who, key, kind: "deleted" });
      // Removed for good, also from what another tab kept of it.
      else intents = intents.filter((one) => one.key !== key);
      const wasKnown = Boolean(page.queue.known({ item, id }));
      page.change((before) => withItem(before as never, { item, id, floorId } as never, null));
      log.push(`tab ${who} removes ${key}`);
      // Accepted (limit 12): an item that the store is not known to have goes with no trace, unless its sending is open,
      // though an earlier one may still arrive.
      if (!wasKnown && !page.edits().some((one) => one.item === item && one.id === id)) intents = intents.filter((one) => one.key !== key);
    }
  }

  /** B, or an agent, at work on the project. */
  function colleague(of?: string) {
    const { buildings, floors, items } = store;
    // One that is being compared: changed, or deleted where that can be.
    const compared = of ? [...items.values()].find((one) => `${one.item} ${one.id}` === of) : undefined;
    const how = compared ? 0.3 + random() * 0.7 : random();
    if (how < 0.15) {
      const item = pick(["capacity", "analysis", "placement", "obstruction"]);
      const floorId = pick(floors).id;
      const id = idOf(item, floorId);
      const reply = take("B", `b-${next()}`, { action: "add", item, id, floorId: floorOf(item, floorId), values: valuesOf(item, [])! });
      if (reply.status === 200) { ids.add(id); log.push(`B adds ${item} ${id}`); }
      return;
    }
    if (how < 0.3) {
      const item = random() < 0.4 ? "building" : "floor";
      const one = pick(item === "building" ? buildings : floors);
      take("B", `b-${next()}`, { action: "rename", item, id: one.id, version: one.version, name: `${item} ${next()}` });
      log.push(`B renames ${item} ${one.id}`);
      return;
    }
    const all = [...items.values()];
    if (!all.length) return;
    // Mostly what A has lately edited.
    const edited = all.filter((one) => intents.some((intent) => intent.key === `${one.item} ${one.id}`));
    const one = compared ?? (edited.length && random() < 0.7 ? pick(edited) : pick(all));
    const { item, id, version, floorId } = one;
    if (how < 0.5 && ["obstruction", "route", "zone"].includes(item)) {
      take("B", `b-${next()}`, { action: "delete", item, id, version });
      log.push(`B deletes ${item} ${id}`);
      return;
    }
    const [name, value] = newValue(item);
    take("B", `b-${next()}`, { action: "change", item, id, floorId, version, values: { [name]: value } });
    log.push(`B sets ${name} of ${item} ${id} to ${JSON.stringify(value)}`);
  }

  /** What a page sends of an item is made on no older version than the page knew as it put a kept edit of it back. */
  const atPut = new Map<string, number>();

  /** The server takes the oldest request of the page that has had no reply, or does not. */
  function serve({ page, who }: { page: Page; who: number }, calm = false) {
    const request = page.sent.find((one) => !one.isDone && one.reply === undefined) as Request | undefined;
    if (!request) return;
    const { operationId, changes: [change] } = request.body;
    const floor = atPut.get(`${who} ${change.item} ${change.id}`);
    if (change.action !== "add" && floor !== undefined && change.version! < floor) wrong.push(`${change.action} of ${change.item} ${change.id} is sent on version ${change.version}, though the page knew ${floor}`);
    const how = calm ? 1 : random();
    if (change.action === "add" && !ids.has(change.id)) wrong.push(`an addition under an identifier that no press made: ${change.item} ${change.id}`);
    if (how < 0.08) { request.reply = NO_ANSWER; lost.push({ operationId, change, who }); }
    else if (how < 0.13) request.reply = refused(pick(["updating", "two_step_setup_required", "not_signed_in"] as const));
    else if (how < 0.2) {
      // Too old, which says nothing of whether it was made; nothing of this identifier is taken from here on.
      if (random() < 0.6) take("A", operationId, change, who);
      request.reply = refused("operation_expired");
    } else {
      const reply = take("A", operationId, change, who);
      request.reply = !calm && how < 0.38 ? NO_ANSWER : reply;
    }
    log.push(`tab ${who}: ${change.action} ${change.item} ${change.id} -> ${request.reply === NO_ANSWER ? "no answer" : (request.reply as { status: number }).status}`);
  }
  async function deliver({ page }: { page: Page }) {
    const at = page.sent.findIndex((one) => !one.isDone && one.reply !== undefined);
    if (at >= 0) await page.answer(at, page.sent[at]!.reply);
  }
  function arrive() {
    if (!lost.length) return;
    const [{ operationId, change, who }] = lost.splice(Math.floor(random() * lost.length), 1) as [{ operationId: string; change: Change; who: number }];
    const reply = take("A", operationId, change, who);
    log.push(`${change.action} ${change.item} ${change.id} arrives late: ${reply.status}`);
  }
  function read({ page }: { page: Page }, isFailed: boolean) {
    page.readings.shift()?.(isFailed ? {} : page.found());
  }
  function putBack({ page, who }: { page: Page; who: number }) {
    if (!keptRows(storage, project).length) return;
    const before = count(storage);
    const rows = keptRows(storage, project);
    /** The floors that are gone as this page knows: a page that has yet to hear of it puts back, and the store refuses. */
    const knownGone = new Set([...goneFloors].filter((id) => page.queue.isOnDeleted({ item: "floor", id }) || !page.project().floors.some((floor) => floor.id === id)));
    const answer = page.putBack(storage);
    counted("pressed");
    // Nothing of an edit on a deleted floor is put back or called saved: it stays.
    for (const row of rows) {
      const { item, floorId } = row.edit as { item: string; floorId: string | null };
      if (item === "building" || item === "floor" || !floorId || !knownGone.has(floorId)) continue;
      if (!answer.left.has(rowId(row))) wrong.push(`${item} ${row.id} of a deleted floor does not stay in the offer`);
      else counted("stays as its floor is deleted");
    }
    counted("put back", answer.put);
    counted("compared", answer.compared);
    counted("saved after all", answer.saved.length);
    for (const outcome of answer.left.values()) counted(`left: ${outcome}`);
    log.push(`tab ${who} puts back ${answer.put} of ${before}, ${answer.saved.length} saved, left ${[...answer.left.values()]}`);
    if (!answer.put) return;
    for (const row of rows) {
      const known = page.queue.known(row as never);
      if (!answer.left.has(rowId(row)) && known) atPut.set(`${who} ${row.item} ${row.id}`, known.version);
    }
    // What was put back and were kept again now would say the same: each value, or the store holds it and nothing sent can make it other.
    for (const [at, row] of rows.entries()) {
      // An earlier edit of an item that was saved says nothing beside a later one that goes.
      if (answer.left.has(rowId(row)) || rows.slice(at + 1).some((other) => other.item === row.item && other.id === row.id && !answer.left.has(rowId(other)))) continue;
      const again = page.edits().find((one) => one.item === row.item && one.id === row.id);
      const held = page.queue.known(row as never)?.values as Values | undefined;
      if (row.edit.action === "delete" && again && again.action !== "delete") wrong.push(`a deletion of ${row.item} ${row.id} would be kept again as ${again.action}`);
      for (const [name, value] of Object.entries(row.edit.values ?? {})) {
        const isSaid = again?.values && Object.hasOwn(again.values, name) && sameValue(again.values[name], value);
        const isStored = held && sameValue(held[name], value) && !again?.sent.some((one) => one && Object.hasOwn(one, name) && !sameValue(one[name], value));
        if (!isSaid && !isStored) wrong.push(`put back, and would be kept again without the ${name} of ${row.item} ${row.id}`);
      }
    }
    // A deletion that this tab sends now was made on what the tab that kept it saw.
    for (const row of rows) {
      if (row.edit.action !== "delete" || answer.left.has(rowId(row))) continue;
      const key = `${row.item} ${row.id}`;
      basis.set(deletedKey(key, who), Math.max(keptBasis.get(rowId(row)) ?? 0, basis.get(deletedKey(key, who)) ?? 0));
    }
    // What this page now shows as its own unsaved edit is meant by it from now on.
    const shown = shownBy(page);
    intents = intents.map((intent) => (isShown(shown, page, intent) ? { ...intent, page: who } : intent));
  }
  /** What each tab drew last of an item in conflict, which a press may then name. */
  const drawn = new Map<string, Compared>();
  /** The person at the tab opens a comparison, or presses in one that they opened before. */
  async function choose(tab: { page: Page; who: number }) {
    const { page, who } = tab;
    const conflicts = page.rows().filter((row) => row.state === "conflict");
    if (!conflicts.length) return;
    const { item, id } = pick(conflicts);
    const key = `${item} ${id}`;
    const earlier = drawn.get(`${who} ${key}`);
    const now = page.queue.comparing({ item, id }) as Compared | null;
    if (!now) return;
    const shown = earlier && random() < 0.3 ? earlier : now;
    drawn.set(`${who} ${key}`, shown);
    // Drawn and not pressed yet: now and then the item is changed meanwhile, and the page hears of it.
    if (random() < 0.35) {
      if (random() < 0.7) { colleague(key); if (random() < 0.7) await hear(tab); }
      return;
    }
    if (!shown.saved) { counted("chose before the saved one was known"); return; }
    const isGone = shown.saved.values === null;
    const addAs = isGone && random() < 0.5 && ["obstruction", "route", "zone"].includes(item) ? uuid() : undefined;
    const rows = compare(item, shown as never) as { names: string[]; whose: string }[];
    const keep = rows.filter((row) => row.whose !== "other" && random() < 0.6).flatMap((row) => row.names);
    const use = isGone ? (addAs ? { addAs } : { isLetGo: true }) : shown.isDeletedHere && random() < 0.5 ? { isDelete: true } : { keep };
    if (addAs) ids.add(addAs);
    const answer = page.queue.choose({ item, id }, shown as never, use) as { refused?: string };
    log.push(`tab ${who} presses ${JSON.stringify(use)} on ${key}: ${JSON.stringify(answer)}`);
    if (answer.refused) { counted(`press refused: ${answer.refused}`); return; }
    counted(`ended ${item}`);
    const without = (is: (intent: Intent) => boolean) => { intents = intents.filter((one) => !(one.page === who && one.key === key && is(one))); };
    const saw = (what: string, version: number) => basis.set(what, Math.max(version, basis.get(what) ?? 0));
    if (isGone) {
      // Let go, or meant from now on under the new identifier: each value too, which the new item has to have. Forgotten is
      // only one that the store had already, as a later change of it may be what the page then showed.
      const typed = intents.filter((one) => one.page === who && one.key === key && one.kind === "value" && !history.has(valueKey(key, one.name!, one.value)));
      without(() => true);
      if (!addAs) { counted("let go"); return; }
      counted("added again");
      meant(who, `${item} ${addAs}`, undefined, { kind: "exists" });
      for (const { name, value } of typed) { meant(who, `${item} ${addAs}`, name, { kind: "value", value }); counted("value added again"); }
      for (const [name, value] of Object.entries(shown.mine)) basis.set(valueKey(`${item} ${addAs}`, name, value), 0);
    } else if ("isDelete" in use) {
      counted("deleted by choice");
      saw(deletedKey(key, who), shown.saved.version);
    } else {
      counted(shown.isDeletedHere ? "kept after a deletion" : keep.length ? "own values chosen" : "all shown as saved");
      // Forgotten is what the person was offered and did not take, and what is saved: never a value that was not shown.
      const offered = new Set(rows.filter((row) => row.whose !== "other").flatMap((row) => row.names));
      without((one) => one.kind === "deleted" || (one.kind === "value" && !keep.includes(one.name!) && (offered.has(one.name!) || sameValue(shown.saved!.values![one.name!], one.value))));
      for (const name of keep) saw(valueKey(key, name, shown.mine[name]), shown.saved.version);
    }
  }
  const shownBy = (page: Page) => new Map((everyItemIn(page.project() as never) as unknown as (At & { object: Values })[]).map((one) => [`${one.item} ${one.id}`, one]));
  /** Whether the page shows what the intent meant, as an edit that it lists as unsaved. */
  function isShown(items: ReturnType<typeof shownBy>, page: Page, { key, kind, name, value }: Intent) {
    const { item, id } = splitKey(key);
    const now = items.get(key);
    // A deletion that the page has not saved, or has taken back and says so.
    if (kind === "deleted") return (!now && page.queue.isUnsaved({ item, id })) || page.edits().some((one) => one.item === item && one.id === id && (one.action === "delete" || Boolean(one.deletionNotSaved)));
    if (!now) return false;
    if (kind === "exists") return true;
    const values = ITEM_KINDS[item as "zone"].values(now.object as never) as Values;
    return page.queue.isUnsaved({ item, id }) && Object.hasOwn(values, name!) && sameValue(values[name!], value);
  }
  const splitKey = (key: string) => ({ item: key.split(" ")[0]!, id: key.split(" ")[1]! });
  const keptEdits = () => [...storage.data.values()].flatMap((text) => (parseKept(text)?.edits ?? []) as Kept[]);

  /** The floors that B has deleted (version 6 story 2.6, E06-REQ-66). */
  const goneFloors = new Set<string>();
  function deleteFloor() {
    const floor = pick(store.floors);
    if (!store.removeFloor(floor.id)) return;
    goneFloors.add(floor.id);
    counted("floor deleted");
    log.push(`B deletes floor ${floor.id}`);
  }

  function replace(tab: { page: Page; who: number }) {
    if (!tab.page.keep(storage)) { counted("not kept"); return; }
    for (const row of keptRows(storage, project)) {
      const seen = basis.get(deletedKey(`${row.item} ${row.id}`, tab.who));
      if (row.edit.action === "delete" && seen !== undefined && !keptBasis.has(rowId(row))) keptBasis.set(rowId(row), seen);
    }
    counted("taken over");
    pages = pages.filter((one) => one !== tab);
    log.push(`B signs in, and tab ${tab.who} goes with ${count(storage)} kept`);
  }

  /** A check of the tab: now and then the person has begun something with an item first, or has done with what they had. */
  async function hear({ page, who }: { page: Page; who: number }) {
    const all = everyItemIn(page.project() as never) as unknown as At[];
    if (random() < 0.5) page.inUse.clear();
    else if (all.length && random() < 0.6) { const one = pick(all.filter(({ item }) => item !== "building" && item !== "floor")); if (one) page.inUse.add(`${one.item} ${one.id}`); }
    await page.check();
    counted("checked");
    if (all.some(({ item, id }) => page.queue.isBehind({ item, id }))) counted("news waiting");
    log.push(`tab ${who} checks, ${[...page.inUse].length} in use`);
  }

  function check() {
    expect(wrong, said("")).toEqual([]);
    for (const [, text] of storage.data) expect(parseKept(text), said(`an entry that is not of the form: ${text}`)).not.toBeNull();
    for (const { page, who } of pages) {
      const edits = page.edits();
      if (edits.length) expect(parseKept(JSON.stringify({ v: 1, projectId: project, keptAt: 1, edits })), said(`tab ${who} would keep what the form refuses: ${JSON.stringify(edits)}`)).not.toBeNull();
    }
    const kept = keptEdits();
    // What an entry says of the version that an edit was made on is what the store had at it, also of a conflict kept again.
    for (const one of [...kept, ...pages.flatMap(({ page }) => page.edits())]) {
      const then = versions.get(`${one.item} ${one.id} ${one.version}`);
      for (const [name, value] of Object.entries(one.base ?? {})) expect(then && sameValue(then[name], value), said(`the ${name} of ${one.item} ${one.id} at version ${one.version} is said to be ${JSON.stringify(value)}`)).toBeTruthy();
    }
    const live = pages.map(({ page }) => ({ page, items: shownBy(page) }));
    for (const intent of intents) {
      const { key, kind, name, value } = intent;
      const { item, id } = splitKey(key);
      const of = kept.filter((one) => one.item === item && one.id === id);
      const has = (values: Values | null | undefined) => Boolean(values) && Object.hasOwn(values!, name!) && sameValue(values![name!], value);
      const isThere = live.some(({ page, items }) => isShown(items, page, intent))
        || (kind === "exists" ? writers.has(key) || of.length > 0
          : kind === "deleted" ? !store.holds(item, id) || of.some((one) => one.action === "delete" || one.deletionNotSaved)
            : history.has(valueKey(key, name!, value)) || of.some((one) => has(one.values) || one.sent.some(has)));
      expect(isThere, said(`${kind} ${key} ${name ?? ""} ${JSON.stringify(value) ?? ""} of tab ${intent.page} is nowhere: ${JSON.stringify([of, store.holds(item, id), live.map(({ items }) => items.get(key)?.object)])}`)).toBe(true);
    }
    const named = [...store.items.values()].map((one) => ((one.values.name ?? one.values.title) as { value?: string } | undefined)?.value).filter(Boolean);
    expect(new Set(named).size, said(`one thing was made twice: ${named}`)).toBe(named.length);
  }

  const acts = [
    ["edit", 26], ["serve", 16], ["deliver", 15], ["arrive", 3], ["read", 7], ["pass", 5], ["resume", 3], ["colleague", 9],
    ["replace", 6], ["open", 6], ["putBack", 8], ["storage", 4], ["hear", 8], ["choose", 10], ["deleteFloor", 2],
  ] as const;
  const total = acts.reduce((sum, [, weight]) => sum + weight, 0);
  for (let step = 0; step < STEPS; step += 1) {
    if (!pages.length) open();
    let at = random() * total;
    const [act] = acts.find(([, weight]) => (at -= weight) < 0)!;
    const tab = pick(pages);
    if (act === "edit") edit(tab);
    else if (act === "serve") serve(tab);
    else if (act === "deliver") await deliver(tab);
    else if (act === "arrive") arrive();
    else if (act === "read") read(tab, random() < 0.2);
    else if (act === "pass") tab.page.pass();
    else if (act === "resume") void (random() < 0.3 ? tab.page.queue.sendAgain() : tab.page.queue.resume());
    else if (act === "colleague") colleague();
    else if (act === "replace") replace(tab);
    else if (act === "open") { if (pages.length < 2) open(); }
    else if (act === "putBack") putBack(tab);
    else if (act === "hear") await hear(tab);
    else if (act === "choose") await choose(tab);
    else if (act === "deleteFloor") deleteFloor();
    else {
      storage.state.mode = pick(["ok", "ok", "ok", "ok", "ok", "throws", "full", "keeps nothing", "written, then unreadable", "unreadable"]);
      log.push(`storage ${storage.state.mode}`);
    }
    await settled();
    // What storage that cannot be read holds is looked at once it can be.
    const mode = storage.state.mode;
    storage.state.mode = "ok";
    check();
    storage.state.mode = mode === "written, then unreadable" || mode === "unreadable" ? "ok" : mode;
  }
  // Everything answers from here on, and what is kept is put back once more.
  storage.state.mode = "ok";
  if (!pages.length) open();
  putBack(pages[0]!);
  for (let turn = 0; turn < 40; turn += 1) {
    await settled();
    let isBusy = false;
    for (const tab of pages) {
      const { page } = tab;
      read(tab, false);
      serve(tab, true);
      await deliver(tab);
      page.pass();
      if (turn % 8 === 0) void page.queue.resume();
      isBusy ||= page.sent.some((one) => !one.isDone) || page.readings.length > 0 || page.waits() > 0;
    }
    check();
    if (!isBusy) break;
  }
  // Nothing is left on its way: each edit still on a page says why it is not saved.
  await settled();
  for (const { page, who } of pages) {
    const waiting = page.rows().filter((row) => row.state === "saving" || !row.reason);
    if (!page.sent.some((one) => !one.isDone) && !page.readings.length && !page.waits()) expect(waiting, said(`tab ${who} is left with edits that neither go nor say why`)).toEqual([]);
    else counted("still busy");
  }
}

describe("Put back, in random orders", () => {
  it(`writes nothing over another's work, loses nothing and makes nothing twice, in ${RUNS} orders from seed ${FROM}`, { timeout: 3_600_000 }, async () => {
    const tally: Record<string, number> = {};
    for (let seed = FROM; seed < FROM + RUNS; seed += 1) await run(seed, tally);
    // The run reaches what it is for.
    for (const what of ["taken over", "pressed", "put back", "saved after all", "checked", "news waiting", "left: changed", "left: later", "left: mine", "left: deleted", "not kept",
      "compared", "own values chosen", "all shown as saved", "floor deleted", "left: floorDeleted", "stays as its floor is deleted"]) expect(tally[what] ?? 0, what).toBeGreaterThan(RUNS / 50);
    // The rarer ends of a comparison.
    for (const what of ["let go", "added again", "deleted by choice", "kept after a deletion", "value added again", "press refused: changed", "press refused: inUse"]) expect(tally[what] ?? 0, what).toBeGreaterThan(RUNS / 100);
    // A conflict of each kind of item was ended.
    for (const item of KINDS_ENDED) expect(tally[`ended ${item}`] ?? 0, item).toBeGreaterThan(0);
  });
});
