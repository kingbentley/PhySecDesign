// A shared project's walls in the browser tests (story 2.2): drawing and choosing them, the changes the page sends, and
// what the store holds. Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, secondServerProjects, signInThroughApi, untilClosed } from "./project-test-helpers.mjs";
import { emailFor } from "./two-step-helpers.mjs";
import { clickMap, field, inspector, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

const APP = { "x-site-survey-design": "1" };
export const CHANGE_PATH = "/api/v1/project/change";
/** The project's second sign-in server, where real projects are made. */
export const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;

export const walls = (page) => sidebar(page).locator(".barrier-sidebar-list").filter({ has: page.locator("small", { hasText: / m$/ }) }).locator("button > span");
export const chooseWall = (page, name) => press(sidebar(page).locator(".barrier-sidebar-list button", { hasText: name }));
export const heightShown = (page) => field(inspector(page), "Height above floor");
export const handle = (page, n) => page.locator(".physec-barrier-handle").nth(n - 1);
export const lines = (page) => page.locator("path.physec-barrier-shape");

export async function drawWall(page, ...places) {
  await pressTool(page, "Wall");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save wall");
}
export async function drawObstruction(page, ...places) {
  await pressTool(page, "Obstacle");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save obstruction");
}
/**
 * Keeps the page's timers of these lengths, in milliseconds, from ever running out, however slow the computer is: 2000 for a
 * typed value, 4500 for a short message.
 */
export const holdTimers = (page, ...lengths) => page.evaluate((held) => {
  const later = window.setTimeout;
  window.setTimeout = (run, delay, ...rest) => (held.includes(delay) ? 0 : later(run, delay, ...rest));
}, lengths);
/**
 * Keeps the page's requests from being given up for want of an answer. Such a timer is known by what it does, as the queue
 * waits 15 seconds too before it sends a change again (src/sync/saveQueue.js).
 */
export const holdTimeouts = (page) => page.evaluate(() => {
  const later = window.setTimeout;
  window.setTimeout = (run, delay, ...rest) => (delay === 15000 && String(run).includes(".abort(") ? 0 : later(run, delay, ...rest));
});
/**
 * Every change the page sends: `sent`, each one's body, and `held`, while `hold` is true, a function for each that lets it
 * go on to the server, or answers it with a reply, or hands its route to a function. The page as it is open now waits for
 * the answer as long as the test takes.
 */
export async function changesOf(page) {
  const changes = { sent: [], held: [], hold: false };
  await holdTimeouts(page);
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
    changes.sent.push(route.request().postDataJSON());
    if (!changes.hold) return route.continue();
    return new Promise((resolve) => { changes.held.push(async (reply) => { await (typeof reply === "function" ? reply(route) : reply ? route.fulfill(reply) : route.continue()); resolve(); }); });
  });
  return changes;
}
/**
 * Makes one edit and waits until the page has its answer. The page sends one change at a time and joins the edits made
 * meanwhile, so an edit is a request of its own only when the one before it is answered.
 */
export async function answered(page, edit) {
  const [reply] = await Promise.all([page.waitForResponse((response) => new URL(response.url()).pathname === CHANGE_PATH), edit()]);
  expect(reply.status(), "the edit is saved").toBe(200);
}
/** What the store holds, read as SECOND from outside the page; with `change`, after sending that. */
export async function store(playwright, origin, project, change) {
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
/**
 * A new project of `label`'s, an Editor, open in `page`; `spec` is the test file's own part of the email address, and `names`
 * the project's and the person's when a test needs its own.
 */
export async function openedBy(page, playwright, testInfo, label, spec = "projectwalls", names = {}) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [names.project ?? `Walls ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, spec), name: names.person ?? `Walls ${label}`, projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  return { origin, project, member };
}
export async function open(page, origin, project) {
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator("main.workspace")).toBeVisible();
}

// The save state (stories 2 and 3 of version 6 story 2.2).

/** The one status in the header: the mark in its button. */
export const status = (page) => page.locator(".project-save-state > button .save-state");
export const markOf = (page) => inspector(page).locator(".save-state");
export const rowOf = (page, name) => sidebar(page).locator(".barrier-sidebar-list button", { hasText: name }).locator(".save-state");
export const told = (page) => page.locator(".app > .sr-only[role=status]");
/** What the header, the chosen wall's properties and its row say. */
export async function expectState(page, header, wall, name = "Wall 1") {
  await expect(status(page)).toHaveText(header);
  await expect(markOf(page)).toHaveText(wall);
  await expect(rowOf(page, name)).toHaveText(wall);
}
/** Lets the page do what it has begun, and then says how many changes it has sent: a request of the test's own goes after them. */
export async function sentBy(page, changes) {
  await page.evaluate(async () => {
    for (let turn = 0; turn < 3; turn += 1) await new Promise((resolve) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = resolve; port2.postMessage(null); });
    await fetch("/api/v1/setup/state", { headers: { "x-site-survey-design": "1" } });
  });
  return changes.sent.length;
}
/** Stops the page's clock, which only `page.clock.runFor` then moves. */
export async function stopClock(page) {
  // The clock runs on until it is stopped, so on a busy computer the moment may be past by then: another one is taken.
  await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))).toPass();
}
export async function expectAccessible(page, selector) {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`), selector).toEqual([]);
}

// The list of what is not saved (stories 3 and 4 of version 6 story 2.2).

export const statusButton = (page) => page.locator(".project-save-state > button");
export const list = (page) => page.getByRole("region", { name: "Not saved yet" });
export const rows = (page) => list(page).getByRole("listitem");
export const close = (page) => list(page).getByRole("button", { name: "Close the list" });
export const heading = (page) => inspector(page).getByRole("heading", { level: 1 });
/** Opens the list and says what it shows: each row's text, piece by piece. */
export async function openList(page) {
  await statusButton(page).click();
  await expect(list(page)).toBeVisible();
}
const shown = (page) => rows(page).evaluateAll((items) => items.map((item) => [...item.querySelectorAll("strong, .save-state, .save-list-item > span:not(.save-list-name)")].map((part) => part.textContent.trim())));
/** The rows are these, and the header, whose number they must agree with, says `says`. */
export async function expectList(page, says, expected) {
  await expect.poll(() => shown(page)).toEqual(expected);
  await expect(status(page)).toHaveText(says);
  const unsaved = expected.filter(([, state]) => state === "Unsaved").length;
  const saving = expected.filter(([, state]) => state === "Saving").length;
  expect(says).toBe(unsaved ? `Unsaved ${unsaved}` : saving ? `Saving ${saving}` : "Saved");
}
export const setHeight = async (page, value) => { await heightShown(page).fill(value); await heightShown(page).press("Enter"); };

/** A project of a new Editor's with walls named `names`, each `{ name, floor, north }`, `north` being how far away in degrees, on "Ground floor" or a second floor "Level 2", open in `page`. */
export async function withWalls(page, playwright, testInfo, label, names, { spec, clock = false } = {}) {
  if (clock) await page.clock.install({ time: Date.now() });
  const opened = await openedBy(page, playwright, testInfo, label, spec);
  const { origin, project } = opened;
  const [ground, level] = [{}, { id: crypto.randomUUID() }];
  await store(playwright, origin, project, ({ buildings: [building], floors: [floor] }) => { ground.id = floor.id; return { action: "add", item: "floor", id: level.id, buildingId: building.id, name: "Level 2" }; });
  const ids = {};
  let row = 0;
  for (const { name, floor = "Ground floor", north = 0 } of names) {
    ids[name] = crypto.randomUUID();
    const lat = 41.8898 + 0.0001 * row + north;
    row += 1;
    await store(playwright, origin, project, () => ({ action: "add", item: "obstruction", id: ids[name], floorId: floor === "Level 2" ? level.id : ground.id, values: { type: "wall", name, points: [{ lat, lng: -87.6369 }, { lat, lng: -87.6364 }], height: 3, blocksViews: true } }));
  }
  await open(page, origin, project);
  await expect(status(page)).toHaveText("Saved");
  const changes = await changesOf(page);
  const byName = async () => Object.fromEntries((await store(playwright, origin, project)).map(({ values }) => [values.name.value, values.height]));
  /** Someone else changes or deletes a wall. */
  const other = (name, change) => store(playwright, origin, project, ({ items }) => { const { id, version } = items.find((item) => item.id === ids[name]); return { item: "obstruction", id, version, ...change }; });
  return { ...opened, ids, changes, byName, other };
}
/** The next change is held back; answers a function that lets it be answered. */
export async function heldBack(changes, edit) {
  const before = changes.held.length;
  changes.hold = true;
  await edit();
  await expect.poll(() => changes.held.length).toBe(before + 1);
  changes.hold = false;
  return changes.held[before];
}
/** An administrator changes the person's role in the project, or with null takes them out of it. */
export async function setRole(playwright, origin, project, member, role) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { members } = await (await admin.get(`${origin}/api/v1/project/members?projectId=${project.id}`, { headers: APP })).json();
    const { accountId: memberId, version } = members.find(({ email }) => email === member.email);
    const reply = await admin.post(`${origin}/api/v1/project/members/${role ? "role" : "remove"}`, { headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId, version, ...(role ? { role } : {}) } });
    expect(reply.status(), "the role is changed").toBe(200);
  } finally {
    await admin.dispose();
  }
}
/** An administrator deactivates the person's account. */
export async function deactivate(playwright, origin, member) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find(({ email }) => email === member.email);
    const reply = await admin.post(`${origin}/api/v1/accounts/deactivate`, { headers: { origin, ...APP }, data: { accountId, userId: id, version } });
    expect(reply.status(), "the account is deactivated").toBe(200);
  } finally {
    await admin.dispose();
  }
}
/**
 * Keeps what the page puts off for an edit without an answer (a request sent again, or the project read again) from coming by
 * itself: `waits()` says how long each was put off, in milliseconds, and `run()` has them come. They are known by what they
 * do, so every other timer runs.
 */
export async function heldRepeats(page) {
  await page.evaluate(() => {
    window.repeats = [];
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => {
      if (run?.waitFor !== "repeat") return later(run, delay, ...rest);
      window.repeats.push({ run, delay });
      return 0;
    };
  });
  return {
    waits: () => page.evaluate(() => window.repeats.map(({ delay }) => delay)),
    run: () => page.evaluate(() => { for (const { run } of window.repeats.splice(0)) run(); }),
  };
}
/** Signs in again in the dialog that lies over the page. */
export async function signInAgain(page, member) {
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
}

/**
 * From here the page's checks for others' changes are answered that the server is updating (version 6 story 2.4), so that
 * a test sees what a save or a reading tells the page without one. Answers a function that lets the checks through again.
 */
export async function withoutChecks(page) {
  const news = (url) => new URL(url).pathname === "/api/v1/project/news";
  await page.route(news, (route) => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "updating", message: "Updating." } }),
  }));
  return () => page.unroute(news);
}

/**
 * From here the page's checks are answered as the server answers them, but that nothing has changed (version 6 story 2.4):
 * the page hears of its role and goes on as after a check, and learns nothing of what was saved.
 */
export const withoutNews = (page) => page.route((url) => new URL(url).pathname === "/api/v1/project/news", untilClosed(page, async (route) => {
  const reply = await route.fetch();
  await route.fulfill(reply.ok() ? { response: reply, json: { ...(await reply.json()), operations: [] } } : { response: reply });
}));

/**
 * Moves the page's stopped clock in small steps until it sends its next check, and waits for that one's end: a longer step
 * would run out the check's own 10 seconds before the server answered. Answers how far the clock was moved.
 */
export async function nextCheck(page) {
  let request = null;
  const sent = page.waitForRequest((one) => new URL(one.url()).pathname === "/api/v1/project/news").then((one) => { request = one; });
  let moved = 0;
  while (!request) {
    expect(moved, "a check within 30 seconds").toBeLessThan(32_000);
    await page.clock.runFor(500);
    moved += 500;
    await sentBy(page, { sent: [] });
  }
  await sent;
  await (await request.response())?.finished();
  await sentBy(page, { sent: [] });
  return moved;
}
