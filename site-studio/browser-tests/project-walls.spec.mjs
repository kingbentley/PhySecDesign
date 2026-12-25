import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, secondServerProjects, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec } from "./two-step-helpers.mjs";
import { centreOf, clearMap, clickMap, field, fillHidden, inspector, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// Walls and obstructions saved for everyone as they are drawn, moved and deleted (story 2.2, story 1), in the workspace
// against the real built Worker. Real projects, accounts and memberships are made on each browser project's second
// sign-in server, through the routes. Every password here is made up for the test; none is printed.

test.describe.configure({ mode: "serial", timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
const CHANGE_PATH = "/api/v1/project/change";
const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projectwalls");

const walls = (page) => sidebar(page).locator(".barrier-sidebar-list").filter({ has: page.locator("small", { hasText: / m$/ }) }).locator("button > span");
const chooseWall = (page, name) => press(sidebar(page).locator(".barrier-sidebar-list button", { hasText: name }));
const heightShown = (page) => field(inspector(page), "Height above floor");
const handle = (page, n) => page.locator(".physec-barrier-handle").nth(n - 1);
const lines = (page) => page.locator("path.physec-barrier-shape");

async function drawWall(page, ...places) {
  await pressTool(page, "Wall");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save wall");
}
async function drawObstruction(page, ...places) {
  await pressTool(page, "Obstacle");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save obstruction");
}
/** Every change the page sends: `sent`, each one's body, and `held`, each one's `answer` while `hold` is true. */
async function changesOf(page) {
  const changes = { sent: [], held: [], hold: false };
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
    changes.sent.push(route.request().postDataJSON());
    if (!changes.hold) return route.continue();
    return new Promise((resolve) => { changes.held.push(async (reply) => { await (reply ? route.fulfill(reply) : route.continue()); resolve(); }); });
  });
  return changes;
}
/**
 * Makes one edit and waits until the page has its answer. The page sends one change at a time and joins the edits made
 * meanwhile, so an edit is a request of its own only when the one before it is answered.
 */
async function answered(page, edit) {
  const [reply] = await Promise.all([page.waitForResponse((response) => new URL(response.url()).pathname === CHANGE_PATH), edit()]);
  expect(reply.status(), "the edit is saved").toBe(200);
}
/** What the store holds, read as SECOND from outside the page; with `change`, after sending that. */
async function store(playwright, origin, project, change) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const read = async () => (await (await admin.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json());
    if (change) {
      const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
      const reply = await admin.post(`${origin}${CHANGE_PATH}`, {
        headers: { origin, ...APP },
        data: { projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`, changes: [change(await read())] },
      });
      expect(reply.status(), "a change through the API").toBe(200);
    }
    return (await read()).items;
  } finally {
    await admin.dispose();
  }
}
/** Everything this origin keeps in the browser, as one text. */
const browserStorage = (page) => page.evaluate(async () => {
  const kept = [Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, await caches.keys()];
  for (const { name, version } of await indexedDB.databases()) {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open(name, version); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    for (const storeName of db.objectStoreNames) {
      const rows = db.transaction(storeName).objectStore(storeName).getAll();
      kept.push([name, storeName, await new Promise((resolve) => { rows.onsuccess = () => resolve(rows.result); })]);
    }
    db.close();
  }
  return JSON.stringify(kept);
});

/** A new project of `label`'s, an Editor, open in `page`. */
async function openedBy(page, playwright, testInfo, label) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Walls ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo), name: `Walls ${label}`, projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  return { origin, project, member };
}
async function open(page, origin, project) {
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator("main.workspace")).toBeVisible();
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("For everyone: a wall and an obstruction are saved as they are drawn, changed and deleted; a second member, and the first in a new browser, find what was left; the browser keeps nothing of it (E01-REQ-01, 04 to 06, 09; INV-5)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project, member } = await openedBy(page, playwright, testInfo, "author");
  const changes = await changesOf(page);
  await answered(page, () => drawWall(page, [0.35, 0.5], [0.55, 0.6]));
  await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await answered(page, () => drawObstruction(page, [0.5, 0.2], [0.6, 0.2], [0.55, 0.3]));
  await expect(walls(page)).toHaveText(["Wall 1", "Wall 2", "Obstruction 1"]);
  await answered(page, () => press(inspector(page).getByRole("checkbox", { name: /Blocks camera views/, includeHidden: true })));
  await chooseWall(page, "Wall 2");
  await answered(page, () => pressIn(inspector(page), "Remove wall"));
  await expect.poll(() => changes.sent.length).toBe(5);
  await expect.poll(async () => (await store(playwright, origin, project)).map(({ version, values }) => [values.name.value, version, values.blocksViews])).toEqual([["Wall 1", 1, true], ["Obstruction 1", 2, false]]);
  const stored = await browserStorage(page);
  expect(stored.includes(changes.sent[0].accountId), "the storage was read: it holds whose it is").toBe(true);
  for (const text of [project.id, project.name, "Wall 1", "Obstruction 1", changes.sent[0].changes[0].id]) expect(stored.includes(text), "nothing of the project in the browser's storage").toBe(false);

  const reader = await person(playwright, origin, { email: emailFor("reader", testInfo), name: "Walls reader", projects: [{ projectId: project.id, role: "viewer" }] });
  await page.close();
  for (const who of [reader, member]) {
    const context = await browser.newContext();
    try {
      await stayLocal(context);
      await signInThroughApi(context, origin, who);
      const other = await context.newPage();
      const theirs = await changesOf(other);
      await open(other, origin, project);
      await expect(walls(other)).toHaveText(["Wall 1", "Obstruction 1"]);
      await expect(lines(other)).toHaveCount(2);
      await chooseWall(other, "Obstruction 1");
      if (who === reader) await expect(inspector(other)).toContainText(/Blocks camera views\s*No/);
      else await expect(inspector(other).getByRole("checkbox", { name: /Blocks camera views/, includeHidden: true })).not.toBeChecked();
      await other.waitForTimeout(500);
      expect(theirs.sent, "opening sends nothing").toEqual([]);
      const theirStorage = await browserStorage(other);
      for (const text of [project.id, project.name, "Wall 1"]) expect(theirStorage.includes(text)).toBe(false);
    } finally {
      await context.close();
    }
  }
});

test("A drag: a corner moved through ten places sends nothing while it is held, and one change with the last place when it is released (E01-REQ-03)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "dragger");
  const changes = await changesOf(page);
  await answered(page, () => drawWall(page, [0.35, 0.5], [0.55, 0.6]));
  await expect.poll(async () => (await store(playwright, origin, project)).length).toBe(1);
  const [{ id, values: { points } }] = await store(playwright, origin, project);
  await clearMap(page);
  const [x, y] = await centreOf(handle(page, 2));
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) {
    await page.mouse.move(x - step * 3, y - step * 2);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(400);
  expect(changes.sent, "nothing while it is held").toHaveLength(1);
  const [atX, atY] = await centreOf(handle(page, 2));
  expect(atX, "the corner follows the pointer").toBeLessThan(x - 20);
  await answered(page, () => page.mouse.up());
  expect(changes.sent).toHaveLength(2);
  const [{ values, ...named }] = changes.sent[1].changes;
  expect(named).toEqual({ action: "change", item: "obstruction", id, version: 1 });
  expect(Object.keys(values)).toEqual(["points"]);
  expect(values.points[0]).toEqual(points[0]);
  expect(values.points[1]).not.toEqual(points[1]);
  await expect.poll(async () => (await store(playwright, origin, project))[0].values.points).toEqual(values.points);
  await page.waitForTimeout(500);
  expect(changes.sent, "one change for the drag").toHaveLength(2);
  const [endX, endY] = await centreOf(handle(page, 2));
  expect([Math.abs(endX - atX) < 3, Math.abs(endY - atY) < 3], "it stays where it was let go").toEqual([true, true]);
});

test("Edited again while it is saved: the second value goes after the answer, on the version that made, and stays (E01-REQ-07, 08)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "quick");
  const changes = await changesOf(page);
  await drawWall(page, [0.35, 0.5], [0.55, 0.6]);
  await expect.poll(async () => (await store(playwright, origin, project)).length).toBe(1);
  changes.hold = true;
  await fillHidden(heightShown(page), "4");
  await expect.poll(() => changes.held.length).toBe(1);
  await fillHidden(heightShown(page), "5");
  await page.waitForTimeout(500);
  expect(changes.sent).toHaveLength(2);
  changes.hold = false;
  await changes.held[0]();
  await expect.poll(() => changes.sent.length).toBe(3);
  expect(changes.sent.slice(1).map(({ changes: [{ version, values }] }) => [version, values])).toEqual([[1, { height: 4 }], [2, { height: 5 }]]);
  await expect.poll(async () => (await store(playwright, origin, project)).map(({ version, values }) => [version, values.height])).toEqual([[3, 5]]);
  await expect(heightShown(page)).toHaveValue("5");
});

test("Someone else was first: an edit held back and then refused is not sent again, nor is a later one; the store keeps their value, the page the person's, and nothing says it was saved (E01-REQ-57, INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "second");
  const changes = await changesOf(page);
  await drawWall(page, [0.35, 0.5], [0.55, 0.6]);
  await expect.poll(async () => (await store(playwright, origin, project)).length).toBe(1);
  changes.hold = true;
  await fillHidden(heightShown(page), "4");
  await expect.poll(() => changes.held.length).toBe(1);
  await fillHidden(heightShown(page), "5");
  await store(playwright, origin, project, ({ items: [{ id, version }] }) => ({ action: "change", item: "obstruction", id, version, values: { height: 9 } }));
  changes.hold = false;
  const refused = page.waitForResponse((response) => new URL(response.url()).pathname === CHANGE_PATH);
  await changes.held[0]();
  expect((await refused).status()).toBe(409);
  await page.waitForTimeout(500);
  await fillHidden(heightShown(page), "6");
  await page.waitForTimeout(500);
  expect(changes.sent, "no second request").toHaveLength(2);
  await expect(heightShown(page)).toHaveValue("6");
  expect((await store(playwright, origin, project)).map(({ version, values }) => [version, values.height])).toEqual([[2, 9]]);
  await expect(page.locator(".app").getByText(/\bsaved\b/i).filter({ visible: true })).toHaveCount(0);
  await expect(page.locator(".barrier-status")).toHaveText("Applied");
  // The rest of the project still goes.
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await expect.poll(async () => (await store(playwright, origin, project)).length).toBe(2);
});

test("Someone else's name: spaces the page would take out are shown and kept, and an edit of another value leaves them be (E01-REQ-05, 07)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "beside");
  const name = "  Lobby  partition ";
  const points = [{ lat: 41.8898, lng: -87.6368 }, { lat: 41.8899, lng: -87.6364 }];
  await store(playwright, origin, project, ({ floors: [floor] }) => ({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: floor.id, values: { type: "wall", name, points, height: 3, blocksViews: true } }));
  const changes = await changesOf(page);
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  await answered(page, () => drawWall(page, [0.35, 0.7], [0.45, 0.75]));
  await chooseWall(page, "partition");
  await expect(field(inspector(page), "Wall name")).toHaveValue(name);
  await answered(page, () => press(inspector(page).getByRole("checkbox", { name: /Blocks camera views/, includeHidden: true })));
  await pressIn(inspector(page), "Edit shape");
  await fillHidden(heightShown(page), "2.5");
  await answered(page, () => pressIn(inspector(page), "Save wall"));
  await expect.poll(() => changes.sent.length).toBe(3);
  expect(changes.sent.slice(1).map(({ changes: [{ values }] }) => values)).toEqual([{ blocksViews: false }, { height: 2.5 }]);
  await expect.poll(async () => (await store(playwright, origin, project))[0]).toMatchObject({ version: 3, values: { name: { value: name }, points, height: 2.5, blocksViews: false } });
});

test("Session ended: a wall drawn then stays on the page, and is saved once the same person has signed in again", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await openedBy(page, playwright, testInfo, "returning");
  const changes = await changesOf(page);
  changes.hold = true;
  await drawWall(page, [0.35, 0.5], [0.55, 0.6]);
  await expect.poll(() => changes.held.length).toBe(1);
  changes.hold = false;
  await page.context().clearCookies();
  await changes.held[0](refusalFor("not_signed_in"));
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(300);
  expect(changes.sent).toHaveLength(1);
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(walls(page)).toHaveText(["Wall 1"]);
  await expect.poll(async () => (await store(playwright, origin, project)).map(({ id }) => id)).toEqual([changes.sent[0].changes[0].id]);
  expect(changes.sent).toHaveLength(2);
});
