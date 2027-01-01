// Shared by the browser tests since story 1.7 (spec 3; D-11, review findings A1 and A5). Kept out of
// any *.spec.mjs file, which Playwright would register as tests.
//
// Each project's second sign-in server (`signInServers(project)[1]`) is where the projects tests
// make real projects, and where signin.spec.mjs's test of two installations on one host signs in.
// Whichever file runs first sets it up, so it is set up only here, with one administrator. No route
// removes a project, so how many SECOND sees (an administrator sees every project) depends on which
// files ran before: a sign-in there that is a landing (story 1.7, D-5) opens the project when there is
// exactly one, so a test that needs the projects list loads /projects after signing in, which is never
// a landing. The first
// sign-in server never holds a project: its administrators land on the empty projects list, and a
// test that needs the prototype there opens a fixed project address whose reads are answered by
// `page.route`. Every password here is made up for the test; none is printed.

import { expect } from "@playwright/test";
import { createDemoProject } from "../src/projectModel.js";
import { freePlace } from "./workspace-helpers.mjs";

const APP = { "x-site-survey-design": "1" };

/** The second sign-in server's administrator (signin.spec.mjs's, moved here), with an 80-character name. */
export const SECOND = {
  installationName: "Second Installation",
  name: "Alexandra Bartholomew-Fitzgerald Montgomery-Wellington of the Harbourside Estate",
  email: "second.admin@harbourside.example",
  password: "another long and correct passphrase",
};

/** Completes set-up of the second sign-in server through the API with SECOND, unless it is already complete. */
export async function setUpSecondServer(request, server) {
  const state = await request.get(`${server.origin}/api/v1/setup/state`);
  if ((await state.json()).state === "closed") return;
  const reply = await request.post(`${server.origin}/api/v1/setup`, {
    headers: { origin: server.origin, ...APP },
    data: { code: server.code, installationName: SECOND.installationName, name: SECOND.name, email: SECOND.email, password: SECOND.password },
  });
  if (reply.status() !== 200) throw new Error(`Set-up of the second server through the API answered ${reply.status()}.`);
}

/**
 * A project that exists on no server: its address opens the prototype on the first sign-in server,
 * with the project's record read answered by `answerPrototypeProject` (D-11).
 */
export const PROTOTYPE_PROJECT = { id: "00000000-0000-4000-8000-0000000000a1", name: "Prototype test project" };
export const PROTOTYPE_PATH = `/projects/${PROTOTYPE_PROJECT.id}`;

/** The project read's whole reply for `project` (`{ id, name }`) as a new project is answered to an Editor (story 2.1). */
export function projectReplyFor({ id, name }, accountId) {
  const entered = (value) => ({ value, source: "member", ref: "00000000-0000-4000-8000-0000000000b1" });
  const buildingId = "00000000-0000-4000-8000-0000000000c1";
  return {
    id, name, role: "editor",
    scope: { id: "00000000-0000-4000-8000-0000000000d1", name: "Initial design", state: "in_progress" },
    buildings: [{ id: buildingId, version: 1, name: entered("Building A") }],
    floors: [{ id: "00000000-0000-4000-8000-0000000000e1", buildingId, version: 1, name: entered("Ground floor"), devices: 0 }],
    projectItems: [],
    floor: { floorId: "00000000-0000-4000-8000-0000000000e1", items: [] },
    serverTime: new Date().toISOString(),
    accountId,
    sequence: 0,
  };
}

/**
 * The project `id` whole, read through `api` (a request context signed in): its first reading, and as `items` what it and
 * a reading of each other floor hold (version 6 story 2.6).
 */
export async function readWhole(api, origin, id) {
  const read = async (floor) => (await (await api.get(`${origin}/api/v1/project?${new URLSearchParams(floor ? { id, floor } : { id })}`, { headers: APP })).json());
  const first = await read();
  const items = [...first.projectItems, ...first.floor.items];
  for (const floor of first.floors.slice(1)) items.push(...(await read(floor.id)).floor.items);
  return { ...first, items };
}

/**
 * A route handler that asks the server before it answers. A request can still be with it when its test ends (the page
 * asks every 3 seconds, or has just been loaded again), and closing the test's context then breaks what it asked: the
 * handler ends without a word. While the context is open, what it throws fails the test.
 */
export const untilClosed = (page, handler) => async (route) => {
  try {
    await handler(route);
  } catch (error) {
    if (!page.context().isClosed()) throw error;
  }
};

/**
 * Answers the project's record read (`GET /api/v1/project`) with `project` (`{ id, name }`,
 * PROTOTYPE_PROJECT unless given), so its address opens the prototype; and its checks (`GET /api/v1/project/news`), so
 * that the page stays as it was opened.
 */
export async function answerPrototypeProject(page, project = PROTOTYPE_PROJECT) {
  await page.route((url) => new URL(url).pathname === "/api/v1/project", (route) => answerRecord(page, route, project));
  await page.route((url) => new URL(url).pathname === "/api/v1/project/news", untilClosed(page, async (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ accountId: await accountOf(page, route), role: "editor", serverTime: new Date().toISOString(), sequence: 0, isMore: false, operations: [] }),
  })));
}

/** The account that the browser is signed in as: a reading and a check name it. */
const accountOf = async (page, route) => (await (await page.request.get(new URL("/api/v1/session", route.request().url()).href, { headers: APP })).json()).accountId;

/** Answers one request for the record of `project`. */
export const answerRecord = (page, route, project = PROTOTYPE_PROJECT) => untilClosed(page, async () => route.fulfill({
  status: 200, contentType: "application/json", body: JSON.stringify(projectReplyFor(project, await accountOf(page, route))),
}))(route);

// Story 1.7, spec 4: the project page and the browser's project data (D-4, D-8, D-10, D-11).

const PROJECTS_PATH = "/api/v1/projects";
const SESSION_PATH = "/api/v1/session";
/** The project data's IndexedDB database (src/projectStorage.js) and the review owner keys' prefix (src/reviewClient.js). */
export const PROJECT_DATABASE = "physec-site-studio";
export const REVIEW_OWNER_PREFIX = "physec-review-owner:";

/** Signs a request context (or a browser context, through its `request`) in through the API. */
export async function signInThroughApi(context, origin, who) {
  const reply = await context.request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: who.email, password: who.password } });
  if (reply.status() !== 200) throw new Error(`A sign-in through the API answered ${reply.status()}.`);
}

// The administrator who makes the helpers' projects on each origin, in this worker. One account may create 200
// projects in an hour, which a whole run passes, and SECOND's own creations in the tests must not meet that limit.
const projectMakers = new Map();

async function newProjectMaker(playwright, origin) {
  const unique = crypto.randomUUID();
  const maker = await secondServerAdministrator(playwright, origin, { email: `project-maker-${unique}@harbourside.example`, name: "Project Maker", password: PERSON_PASSWORD });
  projectMakers.set(origin, maker);
  return maker;
}

/** A request context signed in as `maker`, with its `accountId`; or null when the sign-in is refused. */
async function makerSignedIn(playwright, origin, maker) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const reply = await api.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: maker.email, password: maker.password } });
  if (reply.status() !== 200) {
    await api.dispose();
    return null;
  }
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  return { api, accountId };
}

/**
 * Makes projects named `names` on `origin` through the API, from a separate request context, as an administrator kept
 * for this; answers `{ id, name }` each. When that account has reached the limit, or can no longer sign in, another is made.
 */
export async function secondServerProjects(playwright, origin, names) {
  const freshMaker = async () => {
    const signedIn = await makerSignedIn(playwright, origin, await newProjectMaker(playwright, origin));
    if (!signedIn) throw new Error("A new project maker could not sign in.");
    return signedIn;
  };
  const kept = projectMakers.get(origin);
  let session = (kept && (await makerSignedIn(playwright, origin, kept))) || (await freshMaker());
  try {
    const create = (name) => session.api.post(`${origin}${PROJECTS_PATH}`, { headers: { origin, ...APP }, data: { accountId: session.accountId, name, scopeName: "Initial design" } });
    const made = [];
    for (const name of names) {
      let reply = await create(name);
      if (reply.status() === 429 && (await reply.json()).error.code === "project_create_wait") {
        await session.api.dispose();
        session = await freshMaker();
        reply = await create(name);
      }
      if (reply.status() !== 200) throw new Error(`A create through the API answered ${reply.status()}.`);
      made.push((await reply.json()).project);
    }
    return made;
  } finally {
    await session.api.dispose();
  }
}

/**
 * Makes an administrator on `origin` through an invitation from SECOND, from separate request
 * contexts, so the test's browser holds no session for it. Answers `{ email, name, password }`.
 */
export async function secondServerAdministrator(playwright, origin, { email, name, password }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "administrator" } });
    if (invite.status() !== 200) throw new Error(`Inviting through the API answered ${invite.status()}.`);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password },
    });
    if (accept.status() !== 200) throw new Error(`Accepting through the API answered ${accept.status()}.`);
  } finally {
    await person.dispose();
  }
  return { email, name, password };
}

/**
 * Reads, in the page, the browser's project data: `{ owner, draftName, reviewKeys }`, where `owner`
 * is the account id recorded in IndexedDB (null if none, or no database), `draftName` the stored
 * draft's project name (null if none) and `reviewKeys` the review owner keys in localStorage. The
 * database is opened at its current version only if it exists, and closed at once, so the read
 * never creates it or holds a connection that could block the app's upgrade.
 */
export function readProjectData(page) {
  return page.evaluate(async ({ database, prefix }) => {
    const reviewKeys = Object.keys(localStorage).filter((key) => key.startsWith(prefix)).sort();
    const names = (await indexedDB.databases()).map((entry) => entry.name);
    if (!names.includes(database)) return { owner: null, draftName: null, reviewKeys };
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(database);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("drafts")) { db.close(); resolve({ owner: null, draftName: null, reviewKeys }); return; }
        const tx = db.transaction("drafts", "readonly");
        const store = tx.objectStore("drafts");
        const owner = store.get("owner");
        const draft = store.get("current");
        tx.oncomplete = () => { db.close(); resolve({ owner: owner.result ?? null, draftName: draft.result?.name ?? null, reviewKeys }); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  }, { database: PROJECT_DATABASE, prefix: REVIEW_OWNER_PREFIX });
}

/**
 * Stores, in the page's origin, project data as a build before story 2.1 left it: a full draft named `draftName`
 * (the demo project's drawing and devices) owned by `owner` (an account id, or null for nobody). A page of the
 * origin must be showing. The database is made if there is none, and closed at once.
 */
export function seedProjectData(page, { owner = null, draftName }) {
  return page.evaluate(({ database, owner, draft }) => new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("drafts")) request.result.createObjectStore("drafts"); };
    request.onblocked = () => reject(new Error("The project data's database is held open by another page."));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("drafts", "readwrite");
      const store = tx.objectStore("drafts");
      store.put(draft, "current");
      if (owner === null) store.delete("owner"); else store.put(owner, "owner");
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), { database: PROJECT_DATABASE, owner, draft: { ...createDemoProject(), name: draftName, revisions: [] } });
}

/** The browser's stored draft, whole, as JSON text (null if none); the database must exist. */
export function readStoredDraft(page) {
  return page.evaluate((database) => new Promise((resolve, reject) => {
    const request = indexedDB.open(database);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction("drafts", "readonly").objectStore("drafts").get("current");
      read.onsuccess = () => { db.close(); resolve(read.result === undefined ? null : JSON.stringify(read.result)); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }), PROJECT_DATABASE);
}

/**
 * Opens the workspace where there is no server, as the Sites package does: the set-up state answers 404, so
 * the browser's own project shows with every control. `origin`'s server still serves the files.
 */
export async function openWithoutServer(page, origin) {
  await page.route((url) => new URL(url).pathname === "/api/v1/setup/state", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto(`${origin}/`);
}

/** In an open project, places the catalog's first device on the map, at `position` in it, and names it `name` in its properties. */
export async function placeNamedDevice(page, name, position) {
  await page.getByRole("button", { name: "Equipment", exact: true }).click();
  await page.getByRole("dialog", { name: "Equipment" }).getByRole("button", { name: /^Place / }).first().click();
  // With no place given, one that nothing lies over: how much of a phone's map is free depends on how its text wraps.
  if (position) await page.locator(".leaflet-container").click({ position });
  else await page.mouse.click(...await freePlace(page, 0.3, 0.45));
  const field = page.getByLabel("Device name");
  if (!(await field.isVisible())) await page.getByRole("button", { name: "Properties", exact: true }).click();
  await field.fill(name);
}

/** Renames the prototype's draft where there is no server (an edit the app autosaves to IndexedDB), as signin.spec.mjs's restore test does. */
export async function renameDraft(page, name) {
  const rename = page.getByRole("button", { name: "Rename project" });
  const manage = page.getByRole("button", { name: "Manage" });
  // On a phone the project panel is opened from "Project & layers", which closes it again when it is
  // already open; after an earlier rename it is open and already managing (Done shows, not Manage).
  const panel = page.getByRole("button", { name: "Project & layers" });
  if (!(await rename.isVisible()) && !(await manage.isVisible()) && await panel.isVisible()) await panel.click();
  await manage.or(rename).first().waitFor();
  if (!(await rename.isVisible())) await manage.click();
  await rename.click();
  await page.getByLabel("Project name").fill(name);
  await page.getByLabel("Project name").press("Enter");
}

const PERSON_PASSWORD = "a shared project tester's long passphrase";

/** Makes an account with `role` through an invitation from SECOND, a member of `projects` (`[{ projectId, role }]`). */
export async function person(playwright, origin, { email, name, role = "standard", projects }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const invited = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role, ...(projects ? { projects } : {}) } });
    expect(invite.status(), "inviting through the API").toBe(200);
    const { link } = await invite.json();
    const accept = await invited.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PERSON_PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await admin.dispose();
    await invited.dispose();
  }
  return { email, name, password: PERSON_PASSWORD };
}

/** The list of the project's buildings and floors. */
export const buildings = (page) => page.getByRole("region", { name: "Project buildings and floors" });

/** Shows the project panel, which a phone opens from "Project & layers". */
export async function showBuildings(page) {
  await expect(page.locator("main.workspace"), "the workspace is open").toBeVisible();
  if (!(await buildings(page).isVisible())) await page.getByRole("button", { name: "Project & layers" }).click();
  await expect(buildings(page)).toBeVisible();
}

/** Refuses everything but this computer, map tiles included, so the tests use no outside service. */
export const stayLocal = (context) => context.route((url) => new URL(url).hostname !== "127.0.0.1" && /^https?:$/.test(new URL(url).protocol), (route) => route.abort());
