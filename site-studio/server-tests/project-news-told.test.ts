import { beforeAll, describe, expect, it } from "vitest";
import { changedItems, projectNewsReply, type ProjectNewsReply } from "../shared/projectItems";
import { projectReply } from "../shared/projects";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { addBuilding, addFloor, addWall, bodyOf, change, changeItem, deleteItem, line, logOf, opened, read, rename, saved, SQUARE, store, uuid, withheld, worldOf, type World } from "./project-change-helpers";
import { gateAccountOn, get, insertMembership, post, type GateBrowser } from "./signin-helpers";
import { bearer, send, tokenOf, type Token } from "./token-helpers";

// Only Editors are told who made a change (version 6 story 2.27; E27-REQ-02 to 08 and 21; INV-1). Every request goes
// through the router and the access gate, and what a reply holds is looked for in its whole text.

let world: World;
beforeAll(async () => {
  world = await worldOf("told");
}, 120_000);

const AT = { lat: 41.8898, lng: -87.6366 };
const PDF = { filename: "Set.pdf", pageNumber: 2, pageCount: 3, pageLabel: "A-101", widthPoints: 1224, heightPoints: 792, rasterWidth: 3200, rasterHeight: 2071 };
const fov = (2 * Math.atan(6.4 / 8) * 180) / Math.PI;
/** One new item of every kind on a floor, the route and the note at its devices. */
function everyKind(floorId: string, projectId: string) {
  const [one, two] = [uuid(), uuid()];
  const device = (id: string) => ({ action: "add", item: "device", id, floorId, values: { type: "camera", name: "Dome", ...AT, bearing: 180, height: 3, fov, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "Wall", requirement: "", notes: "Seen", status: "proposed", sensorWidth: 6.4, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 15, bitrateMbps: 4, recordingPercent: 100 } });
  return [
    device(one),
    device(two),
    addWall(floorId),
    { action: "add", item: "route", id: uuid(), floorId, values: { name: "Route", fromDeviceId: one, toDeviceId: two, via: [], cableType: "cat6", slackPercent: 10 } },
    { action: "add", item: "zone", id: uuid(), floorId, values: { name: "Dock", type: "restricted", targetLevel: null, targetPercent: 90, points: SQUARE } },
    { action: "add", item: "note", id: uuid(), floorId, values: { title: "Visit", notes: "", measurements: [{ label: "Ceiling", value: 3, unit: "m" }], anchor: { kind: "device", deviceId: one } } },
    { action: "add", item: "placement", id: floorId, floorId, values: { ...AT, width: 140, height: 105, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Set · A-101", filename: "Set.pdf · Page 2", sourcePdf: PDF } },
    { action: "add", item: "analysis", id: floorId, floorId, values: { area: null, targetHeight: 1.5 } },
    { action: "add", item: "capacity", id: projectId, values: { retentionDays: 30 } },
  ];
}
type Added = { item: string; id: string };
const SECOND_VALUES: Record<string, Record<string, unknown>> = {
  device: { height: 4 }, obstruction: { height: 4 }, route: { slackPercent: 20 }, zone: { targetPercent: 80 }, note: { notes: "More" },
  placement: { rotation: 5 }, analysis: { targetHeight: 2 }, capacity: { retentionDays: 40 },
};

const pathOf = (projectId: string) => `${ROUTES.project.path}?id=${projectId}`;
const newsPath = (projectId: string, since: number) => `${ROUTES.projectNews.path}?id=${projectId}&since=${since}`;
/** A caller's requests, each answered as the reply's text. */
function callerOf(who: GateBrowser, token?: Token) {
  const { installed } = who;
  return {
    get: (path: string) => (token ? send(installed, path, { method: "GET", authorization: bearer(token) }) : get(installed.env, path, { cookies: who.cookies })),
    change: (body: Record<string, unknown>) =>
      token ? send(installed, ROUTES.projectChange.path, { authorization: bearer(token), body }) : post(installed.env, ROUTES.projectChange.path, { ...body, accountId: who.accountId }, { cookies: who.cookies }),
  };
}
async function textOf(reply: Promise<Response>, status = 200) {
  const response = await reply;
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return text;
}
const checkOf = async (who: GateBrowser, projectId: string, since = 0, token?: Token): Promise<ProjectNewsReply> => projectNewsReply.parse(JSON.parse(await textOf(callerOf(who, token).get(newsPath(projectId, since)))));
/** Every `ref` and every `source` that a reply holds, at any depth. */
function textsOf(text: string) {
  const found: { ref: unknown; source: unknown }[] = [];
  JSON.parse(text, (_, value) => {
    if (value && typeof value === "object" && "source" in value) found.push(value);
    return value as unknown;
  });
  return found;
}

describe("no reply holds who anyone else is (E27-REQ-02 to 07; INV-1)", { timeout: 180_000 }, () => {
  it("to a Viewer, a Viewer's and an Editor's read-only token and an Editor's read-and-draft token, after four people and an agent made changes", async () => {
    const { installed, admin, editor, viewer } = world;
    const p = await opened(world, "Told");
    const edda = await gateAccountOn(installed, { email: "edda@acme.test", name: "Edda Second" });
    const vera = await gateAccountOn(installed, { email: "vera@acme.test", name: "Vera Was" });
    for (const who of [edda, vera]) await insertMembership(installed, { projectId: p.id, accountId: who.accountId, role: "editor" });
    const agent = await tokenOf(edda, { name: "Edda's agent" });
    const own = await tokenOf(vera, { name: "Vera's agent" });
    const items = everyKind(p.floor.id, p.id);
    const annexe = addBuilding("Annexe");
    await saved(change(editor, p.id, [annexe]));
    await saved(change(edda, p.id, items.slice(0, 5)));
    await saved(change(admin, p.id, items.slice(5)));
    await saved(callerOf(edda, agent).change(bodyOf(p.id, [addFloor(annexe.id, "Level 1")])));
    await saved(change(vera, p.id, [rename("floor", p.floor, "Lobby")]));
    await saved(callerOf(vera, own).change(bodyOf(p.id, [addWall(annexe.floor.id)])));
    const of = (kind: string) => items.find(({ item }) => item === kind) as Added;
    const second = async (who: GateBrowser, kind: string) => saved(change(who, p.id, [changeItem({ ...(of(kind) as never as Parameters<typeof changeItem>[0]), version: 1 }, SECOND_VALUES[kind]!)]));
    for (const [n, kind] of ["device", "obstruction", "note", "placement", "analysis", "capacity"].entries()) await second([editor, admin, edda][n % 3]!, kind);
    await saved(change(edda, p.id, [deleteItem({ ...(of("route") as never as Parameters<typeof deleteItem>[0]), version: 1 })]));
    await insertMembership(installed, { projectId: p.id, accountId: vera.accountId, role: "viewer", version: 2 });

    const people = [admin, editor, edda, vera];
    const names = ["Dana Admin", "Eve Editor", "Edda Second", "Vera Was"];
    const sequence = (await read(editor, p.id)).sequence;
    const log = await logOf(p.id);

    // The routes a signed-in Viewer or a token may call about a project: a new one has to be looked at here.
    const aboutProjects = ROUTE_LIST.filter(({ path, class: of }) => path.startsWith("/api/v1/project") && of !== "administratorOnly").map(({ id }) => id);
    expect(aboutProjects.sort()).toEqual(["project", "projectChange", "projectCreate", "projectNews", "projects"]);

    const callers: { who: string; account: GateBrowser; token?: Token; saves: boolean }[] = [
      { who: "a Viewer", account: vera, saves: false },
      { who: "a Viewer's read-only token", account: vera, token: await tokenOf(vera, { kind: "read", name: "Vera's reader" }), saves: false },
      { who: "an Editor's read-only token", account: editor, token: await tokenOf(editor, { kind: "read", name: "Eve's reader" }), saves: false },
      { who: "an Editor's read-and-draft token", account: editor, token: await tokenOf(editor, { name: "Eve's drafter" }), saves: true },
    ];
    // Another's token: its identifier and name, and the two of the log's that are the caller's account's.
    const tokens = [agent, own, ...callers.flatMap(({ token }) => token ?? [])];
    for (const { who, account, token, saves } of callers) {
      const asks = callerOf(account, token);
      const replies: string[] = [await textOf(asks.get(pathOf(p.id))), await textOf(asks.get(ROUTES.projects.path))];
      const reading = projectReply.parse(JSON.parse(replies[0]!));
      // The reading and each check name the caller's own account (E27-REQ-07).
      expect(reading.accountId, who).toBe(account.accountId);
      for (let since = 0; since <= sequence; since += 1) replies.push(await textOf(asks.get(newsPath(p.id, since))));
      if (saves) {
        const body = bodyOf(p.id, everyKind(p.building.id === reading.buildings[0]!.id ? reading.floors[1]!.id : p.floor.id, p.id).slice(0, 4));
        replies.push(await textOf(asks.change(body)), await textOf(asks.change(body)));
        // Refused with the items as they are now: a floor's name, a wall and the drawing.
        const stale = [rename("floor", p.floor, "Hall"), ...["obstruction", "placement"].map((kind) => changeItem({ ...(of(kind) as never as Parameters<typeof changeItem>[0]), version: 1 }, SECOND_VALUES[kind]!))];
        const refused = await textOf(asks.change(bodyOf(p.id, stale)), 409);
        expect(JSON.parse(refused).error.code).toBe("item_changed");
        expect(JSON.parse(refused).error.current).toHaveLength(3);
        replies.push(refused);
      }
      const isViewer = account === vera && !token;
      for (const [n, text] of replies.entries()) {
        // The account of the caller is named as whose answer it is, and, for the Viewer, as the maker of their own changes.
        for (const [index, person] of people.entries()) {
          if (person === account) continue;
          expect(text.includes(person.accountId), `${who}, reply ${n}: the account of ${names[index]}`).toBe(false);
          expect(text.includes(names[index]!), `${who}, reply ${n}: the name of ${names[index]}`).toBe(false);
        }
        if (token) expect(text.includes(names[people.indexOf(account)]!), `${who}, reply ${n}: the owner's name`).toBe(false);
        for (const each of tokens) {
          expect(text.includes(each.id), `${who}, reply ${n}: the identifier of ${each.name}`).toBe(false);
          if (!(isViewer && each === own)) expect(text.includes(each.name), `${who}, reply ${n}: ${each.name}`).toBe(false);
        }
        // Each entered text has its kind of source, and no reference (E27-REQ-05, 06).
        for (const { ref, source } of textsOf(text)) expect([ref, typeof source], `${who}, reply ${n}`).toEqual([null, "string"]);
      }
      expect(replies.reduce((sum, text) => sum + textsOf(text).length, 0), who).toBeGreaterThan(20);
      const news = projectNewsReply.parse(JSON.parse(replies[2]!));
      expect(news.accountId).toBe(account.accountId);
      // The Viewer is named as the maker of what their account made, their token's too (E27-REQ-03); a token of nobody
      // (E27-REQ-04).
      const expected = news.operations.map(({ sequence: number }) => {
        const entry = log.find(({ id }) => id === number)!;
        return isViewer && entry.account_id === vera.accountId ? { accountId: vera.accountId, name: "Vera Was", tokenName: entry.via ? "Vera's agent" : null } : null;
      });
      expect(news.operations.map(({ by }) => by), who).toEqual(expected);
      if (isViewer) expect(expected.filter(Boolean).map((by) => by!.tokenName)).toEqual([null, "Vera's agent"]);
    }

    // The same account's read-only token is told of neither (E27-REQ-04), checked above as "a Viewer's read-only token".
    // What is stored keeps every reference.
    expect((await store(p.id)).includes(agent.id)).toBe(true);
    // An Editor, an administrator who is no member, and an administrator whose membership is Viewer are told (E27-REQ-01).
    const boss = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Viewer-Admin", role: "administrator" });
    await insertMembership(installed, { projectId: p.id, accountId: boss.accountId, role: "viewer" });
    for (const who of [edda, admin, boss]) {
      const news = await checkOf(who, p.id);
      expect(news.accountId).toBe(who.accountId);
      expect(news.operations.map(({ by }) => by)).toEqual(news.operations.map(({ sequence: number }) => {
        const entry = (at: number) => log.find(({ id }) => id === at);
        const found = entry(number);
        // The saves of the draft token above came after the log was read here.
        return found ? { accountId: found.account_id, name: found.account_name, tokenName: found.via ? (found.via as { tokenName: string }).tokenName : null } : { accountId: editor.accountId, name: "Eve Editor", tokenName: "Eve's drafter" };
      }));
      for (const { ref } of textsOf(await textOf(callerOf(who).get(pathOf(p.id))))) expect(typeof ref).toBe("string");
    }
  });

  it("by the role of each request: an Editor made a Viewer between two checks, and Editor again (E27-REQ-08)", async () => {
    const { installed, admin, editor } = world;
    const p = await opened(world, "By turns");
    const rae = await gateAccountOn(installed, { email: "rae@acme.test", name: "Rae Turns" });
    await insertMembership(installed, { projectId: p.id, accountId: rae.accountId, role: "editor" });
    await saved(change(admin, p.id, [addBuilding("One")]));
    await saved(change(editor, p.id, [addBuilding("Two")]));
    const told = async () => (await checkOf(rae, p.id)).operations.map(({ by }) => by?.name ?? null);
    expect(await told()).toEqual(["Dana Admin", "Eve Editor"]);
    await insertMembership(installed, { projectId: p.id, accountId: rae.accountId, role: "viewer", version: 2 });
    expect(await told()).toEqual([null, null]);
    await insertMembership(installed, { projectId: p.id, accountId: rae.accountId, role: "editor", version: 3 });
    expect(await told()).toEqual(["Dana Admin", "Eve Editor"]);
  });

  it("a save's result as it is stored, with its references, is answered to a token without them when the save is sent again", async () => {
    const { editor } = world;
    const p = await opened(world, "Stored");
    const token = await tokenOf(editor);
    const asks = callerOf(editor, token);
    const body = bodyOf(p.id, [addWall(p.floor.id), rename("floor", p.floor, "Lobby")]);
    const first = await textOf(asks.change(body));
    // The stored result holds them, as one kept by the build before does.
    const held = await store(p.id);
    expect(held.split(token.id).length - 1).toBeGreaterThan(3);
    expect(first).not.toContain(token.id);
    expect(await textOf(asks.change(body))).toBe(first);
    expect(changedItems.parse(JSON.parse(first)).floors[0]!.name).toEqual({ value: "Lobby", source: "agent", ref: null });
  });
});

describe("a program that sends back what it read (E27-REQ-21)", { timeout: 180_000 }, () => {
  it("every text of every kind, sent as its value, keeps its source and reference; one that is changed is the agent's; one sent with its source is refused", async () => {
    const { editor } = world;
    const p = await opened(world, "Sent back");
    const items = everyKind(p.floor.id, p.id);
    await saved(change(editor, p.id, items));
    const token = await tokenOf(editor);
    const asks = callerOf(editor, token);
    // Everything is on the first floor or on none, so the one reading holds all of it.
    const reading = async () => {
      const first = projectReply.parse(JSON.parse(await textOf(asks.get(pathOf(p.id)))));
      return { ...first, items: [...first.projectItems, ...first.floor!.items] };
    };
    type Item = { item: string; id: string; version: number; values: Record<string, any> };
    /** The values that a change sends of an item as it was read, each text as `sent` has it. */
    function changesOf(now: Awaited<ReturnType<typeof reading>>, sent: (text: { value: string }) => unknown) {
      const values: Record<string, (v: Record<string, any>) => Record<string, unknown>> = {
        device: (v) => ({ name: sent(v.name), model: sent(v.model), mounting: sent(v.mounting), requirement: sent(v.requirement), notes: sent(v.notes) }),
        obstruction: (v) => ({ name: sent(v.name) }),
        route: (v) => ({ name: sent(v.name) }),
        zone: (v) => ({ name: sent(v.name) }),
        note: (v) => ({ title: sent(v.title), notes: sent(v.notes), measurements: v.measurements.map((row: any) => ({ ...row, label: sent(row.label) })) }),
        placement: (v) => ({ name: sent(v.name), filename: sent(v.filename), sourcePdf: { ...v.sourcePdf, filename: sent(v.sourcePdf.filename), pageLabel: sent(v.sourcePdf.pageLabel) } }),
        analysis: (v) => ({ targetHeight: v.targetHeight }),
        capacity: (v) => ({ retentionDays: v.retentionDays }),
      };
      return [
        ...now.buildings.map((one) => ({ action: "rename", item: "building", id: one.id, version: one.version, name: sent(one.name) })),
        ...now.floors.map((one) => ({ action: "rename", item: "floor", id: one.id, version: one.version, name: sent(one.name) })),
        ...(now.items as unknown as Item[]).map((one) => changeItem(one as never, values[one.item]!(one.values))),
      ];
    }
    const textsNow = async () => {
      const { buildings, floors, items: held } = await read(editor, p.id);
      return { buildings: buildings.map(({ name }) => name), floors: floors.map(({ name }) => name), items: held.map(({ id, item, values }) => ({ id, item, values })) };
    };
    const before = await textsNow();
    const sentBack = changesOf(await reading(), ({ value }) => value);
    expect((await saved(asks.change(bodyOf(p.id, sentBack)))).items).toHaveLength(items.length);
    expect(await textsNow()).toEqual(before);

    const wall = (await reading()).items.find(({ item }) => item === "obstruction")!;
    await saved(asks.change(bodyOf(p.id, [changeItem(wall as never, { name: "Found" })])));
    const after = await textsNow();
    expect(after.items.find(({ item }) => item === "obstruction")!.values).toMatchObject({ name: { value: "Found", source: "agent", ref: token.id } });
    expect(after.items.filter(({ item }) => item !== "obstruction")).toEqual(before.items.filter(({ item }) => item !== "obstruction"));
    expect(after.buildings).toEqual(before.buildings);

    const held = await store(p.id);
    const zone = (await reading()).items.find(({ item }) => item === "zone") as unknown as Item;
    const refused = await textOf(asks.change(bodyOf(p.id, [changeItem(zone as never, { name: zone.values.name })])), 400);
    expect(JSON.parse(refused).error).toMatchObject({ code: "invalid_input", field: "changes.0.values.name" });
    expect(await store(p.id)).toBe(held);
  });
});
