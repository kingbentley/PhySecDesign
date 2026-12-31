import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, secondServerProjects, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  chooseWall, drawWall, expectAccessible, heldBack, holdTimers, open, originOf, setRole, signInAgain, status, store, withWalls, withoutChecks,
} from "./wall-helpers.mjs";
import { field, fillHidden, inspector, pressIn } from "./workspace-helpers.mjs";

// My kept edits are offered to me again (version 6 story 2.3, story 6; E03-REQ-25, 26, 27, 30): the notices on the
// project's page, the projects list and "Project not found", and the panel with Copy and Discard; to the account of the
// entry alone. Against the real built Worker, with real accounts on each browser project's second sign-in server. Where a
// test is not about how edits come to be kept (another-account.spec.mjs is), it writes the entry itself, in the form that
// account/keptEdits.js checks. Every password here is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

/** In every name that the first person types, and nowhere else. */
const WORD = "Quokka";
const PREFIX = "site-survey-design:unsaved:";
const APP = { "x-site-survey-design": "1" };
const DAY = 24 * 3_600_000;

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

const sessionOf = (page) => page.evaluate((headers) => fetch("/api/v1/session", { headers }).then((reply) => reply.json()), APP);
const storageOf = (page) => page.evaluate((prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)).map((key) => ({ key, ...JSON.parse(localStorage.getItem(key)) })), PREFIX);
const show = (page, state) => page.evaluate((next) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => next });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
async function shownAgain(page) {
  await show(page, "hidden");
  await show(page, "visible");
}

const notices = (page) => page.locator(".kept-notice");
const showThem = (page) => page.getByRole("button", { name: "Show them" });
const panel = (page) => page.getByRole("dialog", { name: "Edits that may not be saved" });
const rows = (page) => panel(page).getByRole("listitem");
const dated = (keptAt) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(keptAt + 7 * DAY));
const notSaved = (edits, where, keptAt) => `${edits} ${where} may not be saved. ${edits === "1 edit" ? "It is" : "They are"} kept in this browser until ${dated(keptAt)}.`;

/** A kept change of a wall's height. */
const wallEdit = (id, name, more = {}) => ({ item: "obstruction", id, floorId: "floor-1", kind: "Wall", name, place: "Building A · Ground floor", action: "change", version: 1, values: { height: 5 }, sent: [], ...more });

/** Writes an entry as a replaced page would, and answers its key. */
async function seed(page, accountId, projectId, edits, keptAt = Date.now()) {
  const key = `${PREFIX}${accountId}:${crypto.randomUUID()}`;
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [key, JSON.stringify({ v: 1, projectId, keptAt, edits })]);
  return key;
}

/** The page's clipboard, read back: Chromium's own, and in WebKit, which gives none, a stand-in. */
async function clipboard(page, testInfo) {
  if (testInfo.project.name === "chromium") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: originOf(testInfo) });
    await page.evaluate(() => navigator.clipboard.writeText(""));
    return () => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, "\n"));
  }
  await page.evaluate(() => {
    window.copied = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } } });
  });
  return () => page.evaluate(() => window.copied);
}

/** A new Editor of new projects named `names`, signed in in the page. */
async function memberOf(page, playwright, testInfo, label, count = 1) {
  const origin = originOf(testInfo);
  const names = Array.from({ length: count }, (_, place) => `Kept ${label} ${place + 1} ${testInfo.project.name}`);
  const projects = await secondServerProjects(playwright, origin, names);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, "kept"), name: `Kept ${label}`, projects: projects.map(({ id }) => ({ projectId: id, role: "editor" })) });
  await signInThroughApi(page.context(), origin, member);
  await page.goto(`${origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(member.name);
  const { accountId } = await sessionOf(page);
  return { origin, projects, member, accountId };
}

async function signOut(page) {
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
}
async function signInOnPage(page, who) {
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(who.name);
}

/** Nothing of the first person's edits in the page's text, its accessible names or its title, and no notice. */
async function expectNothingOfTheFirst(page, where) {
  await expect(notices(page)).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.outerHTML), `${where}: the page's text and attributes`).not.toContain(WORD);
  expect(await page.locator("body").ariaSnapshot(), `${where}: its accessible names`).not.toContain(WORD);
  expect(await page.title(), `${where}: its title`).not.toContain(WORD);
}

for (const width of [1280, 375]) {
  test(`Four edits kept for another account, ${width} wide: nothing of them for the second, and for the first the notice with 4, in the same tab and in a new one, with the panel, Copy and Discard (E03-REQ-25, 26, 27; INV-1, INV-5)`, async ({ page, context, playwright }, testInfo) => {
    const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, `four${width}`, [{ name: "North" }, { name: "South" }, { name: "East" }], { spec: "kept" });
    const other = await person(playwright, origin, { email: emailFor(`four${width}other`, testInfo, "kept"), name: "Another Other", projects: [{ projectId: project.id, role: "editor" }] });
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    const nameField = field(inspector(page), "Wall name");
    await holdTimers(page, 2000);
    await chooseWall(page, "North");
    const answer = await heldBack(changes, () => fillHidden(nameField, `${WORD} One`));
    changes.hold = true;
    await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
    await fillHidden(nameField, `${WORD} Two`);
    await chooseWall(page, "East");
    await pressIn(inspector(page), "Remove wall");
    await chooseWall(page, "South");
    await nameField.evaluate((input, text) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, `${WORD} Half`);
    await expect(status(page)).toHaveText("Unsaved 1");
    await context.clearCookies();
    await answer({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }) });
    await signInAgain(page, other);
    await expect(page.getByTestId("account-name")).toHaveText(other.name);
    await expect(page.locator("main.workspace")).toBeVisible();

    await expectNothingOfTheFirst(page, "the project's page");
    await page.goto(`${origin}/projects`);
    await expect(page.getByRole("link", { name: project.name })).toBeVisible();
    await expectNothingOfTheFirst(page, "the projects list");
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "My account" }).click();
    await expect(page.getByTestId("account-profile")).toBeVisible();
    await expectNothingOfTheFirst(page, "My account");
    await page.goto(`${origin}/projects/${crypto.randomUUID()}`);
    await expect(page.getByRole("heading", { name: "Project not found" })).toBeVisible();
    await expectNothingOfTheFirst(page, "Project not found");
    const [entry] = await storageOf(page);
    expect(entry.edits).toHaveLength(4);

    await page.goto(`${origin}/projects`);
    await signOut(page);
    await signInOnPage(page, member);
    // The one project opens, with the notice.
    await expect(page.locator("main.workspace")).toBeVisible();
    const says = notSaved("4 edits", "you made here", entry.keptAt);
    await expect(notices(page)).toHaveText(`${says}Show them`);
    const tab = await context.newPage();
    await tab.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await tab.goto(`${origin}/projects`);
    await expect(notices(tab)).toContainText(notSaved("4 edits", `in ${project.name}`, entry.keptAt));
    await expectAccessible(tab, ".kept-notice");
    await expectSharedClasses(tab, { within: ".kept-notice" });
    await tab.close();

    await expectAccessible(page, ".kept-notice");
    await expectSharedClasses(page, { within: ".kept-notice" });
    const copied = await clipboard(page, testInfo);
    await showThem(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).getByRole("heading", { name: "Edits that may not be saved" })).toBeFocused();
    await expect(rows(page)).toHaveCount(4);
    await expect(rows(page).nth(0)).toContainText(`${WORD} One`);
    // Its sending was answered, as not signed in, so it is known not to be saved.
    await expect(rows(page).nth(0)).toContainText("not saved: this was still waiting to be saved.");
    await expect(rows(page).nth(1)).toContainText("not saved: this was still waiting to be saved.");
    await expect(rows(page).nth(2)).toContainText("East");
    await expect(rows(page).nth(3)).toContainText(`The name: ${WORD} Half`);
    await expect(panel(page)).toContainText("Shapes, notes and names you had not finished were not kept.");
    await expectAccessible(page, ".kept-panel");
    await expectSharedClasses(page, { within: ".kept-panel" });
    await rows(page).nth(0).getByRole("button", { name: "Copy" }).click();
    await expect(rows(page).nth(0).getByText("Copied.")).toBeVisible();
    expect(await copied()).toBe([`Wall: ${WORD} One`, "Building A · Ground floor", "not saved: this was still waiting to be saved.", `The name: ${WORD} One`].join("\n"));
    await panel(page).getByRole("button", { name: "Copy all" }).click();
    await expect.poll(copied).toContain(`The name: ${WORD} Half`);
    expect((await copied()).split("\n\n")).toHaveLength(4);

    // Discard asks once more: cancelled, all is still there; confirmed, nothing is, and the project is as it was.
    await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
    await expect(panel(page)).toContainText("Discard these edits? They cannot be brought back.");
    await expect(panel(page).getByRole("button", { name: "Cancel" })).toBeFocused();
    await panel(page).getByRole("button", { name: "Cancel" }).click();
    await expect(panel(page).getByRole("button", { name: "Discard", exact: true })).toBeFocused();
    await expect(rows(page)).toHaveCount(4);
    await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
    const before = await store(playwright, origin, project);
    await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(notices(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Account:/ })).toBeFocused();
    expect(await storageOf(page)).toEqual([]);
    expect(await store(playwright, origin, project)).toEqual(before);
    await page.reload();
    await expect(page.locator("main.workspace")).toBeVisible();
    await expect(notices(page)).toHaveCount(0);
  });
}

test("Two entries of one project make one notice with the sum; edits in two projects make a line each on the list (E03-REQ-25)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [one, two], accountId } = await memberOf(page, playwright, testInfo, "sum", 2);
  const keptAt = Date.now() - DAY;
  await seed(page, accountId, one.id, [wallEdit("a", "North"), wallEdit("b", "South")], keptAt);
  await seed(page, accountId, one.id, [wallEdit("c", "East")]);
  await seed(page, accountId, two.id, [wallEdit("d", "West")]);
  await page.reload();
  await expect(notices(page)).toHaveCount(2);
  await expect(notices(page).nth(0)).toContainText(notSaved("3 edits", `in ${one.name}`, keptAt));
  await expect(notices(page).nth(1)).toContainText(`1 edit in ${two.name} may not be saved. It is kept in this browser until`);
  await open(page, origin, one);
  await expect(notices(page)).toHaveCount(1);
  await expect(notices(page)).toContainText(notSaved("3 edits", "you made here", keptAt));
});

test("A person with one project signs in at the front page: the project opens and shows the notice; with edits of another project kept, the list is shown (E03-REQ-25, 30)", async ({ page, context, playwright }, testInfo) => {
  const { origin, projects: [project], member, accountId } = await memberOf(page, playwright, testInfo, "front");
  await seed(page, accountId, project.id, [wallEdit("a", "North")]);
  await context.clearCookies();
  await page.goto(`${origin}/`);
  await signInOnPage(page, member);
  await expect(page).toHaveURL(`${origin}/projects/${project.id}`);
  await expect(notices(page)).toContainText("1 edit you made here may not be saved.");
  await seed(page, accountId, crypto.randomUUID(), [wallEdit("b", "South")]);
  await context.clearCookies();
  await page.goto(`${origin}/`);
  await signInOnPage(page, member);
  await expect(notices(page)).toHaveCount(2);
  await expect(page).toHaveURL(`${origin}/projects`);
});

test("Removed from the project meanwhile: the front page shows the list with the offer and no name of the project, and its address says Project not found with the offer, with Copy and Discard (E03-REQ-30)", async ({ page, context, playwright }, testInfo) => {
  const { origin, projects: [gone, stays], member, accountId } = await memberOf(page, playwright, testInfo, "gone", 2);
  await seed(page, accountId, gone.id, [wallEdit("a", "North")]);
  await setRole(playwright, origin, gone, member, null);
  await context.clearCookies();
  await page.goto(`${origin}/`);
  await signInOnPage(page, member);
  await expect(page).toHaveURL(`${origin}/projects`);
  await expect(page.getByRole("link", { name: stays.name })).toBeVisible();
  await expect(notices(page)).toContainText("1 edit in a project that you cannot open may not be saved.");
  await expect(page.locator("body")).not.toContainText(gone.name);
  await expect(page.locator(`a[href*="${gone.id}"]`)).toHaveCount(0);
  await showThem(page).click();
  await expect(rows(page)).toHaveText([/North/]);
  await expect(panel(page)).not.toContainText(gone.name);
  await panel(page).getByRole("button", { name: "Close" }).click();
  await expect(showThem(page)).toBeFocused();
  await page.goto(`${origin}/projects/${gone.id}`);
  await expect(page.getByRole("heading", { name: "Project not found" })).toBeVisible();
  await expect(notices(page)).toContainText("1 edit in a project that you cannot open may not be saved.");
  await showThem(page).click();
  const copied = await clipboard(page, testInfo);
  await rows(page).getByRole("button", { name: "Copy" }).click();
  await expect.poll(copied).toContain("The height: 5");
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(notices(page)).toHaveCount(0);
  expect(await storageOf(page)).toEqual([]);
});

test("Nothing is said of a project out of reach until the list is read; a list cut without the project says no more than that (E03-REQ-30; INV-5)", async ({ page, playwright }, testInfo) => {
  const { projects: [project], accountId } = await memberOf(page, playwright, testInfo, "cut");
  await seed(page, accountId, crypto.randomUUID(), [wallEdit("a", "North")]);
  await seed(page, accountId, project.id, [wallEdit("b", "South")]);
  const listPath = (url) => new URL(url).pathname === "/api/v1/projects";
  await page.route(listPath, (route) => route.abort("connectionreset"));
  await page.reload();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(notices(page)).toHaveCount(0);
  await page.unroute(listPath);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(notices(page)).toHaveCount(2);
  await page.route(listPath, async (route) => {
    const reply = await route.fetch();
    const body = await reply.json();
    await route.fulfill({ response: reply, json: { ...body, projects: [], projectsTruncated: true } });
  });
  await page.reload();
  await expect(notices(page)).toHaveCount(2);
  for (const each of await notices(page).all()) {
    await expect(each).toContainText("1 edit in a project that is not in this list may not be saved.");
    await expect(each).not.toContainText(project.name);
  }
});

test("Discarded in one tab, the offer goes in the other; another account's edits stay (E03-REQ-27; INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "tabs");
  await seed(page, "someone-else", project.id, [wallEdit("x", "Theirs")]);
  await seed(page, accountId, project.id, [wallEdit("a", "North")]);
  await open(page, origin, project);
  const second = await context.newPage();
  await open(second, origin, project);
  await showThem(second).click();
  await expect(rows(second)).toHaveCount(1);
  await showThem(page).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(panel(second)).toHaveCount(0);
  await expect(notices(second)).toHaveCount(0);
  const left = await storageOf(page);
  expect(left.map(({ edits }) => edits[0].name)).toEqual(["Theirs"]);
});

test("An edit of each kind, a deletion, a half-typed text, a floor's new name, a new building with its first floor and one that may have been saved: each with its kind, name, place, values and reason, and Copy gives story 3's text (E03-REQ-26; INV-5)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "each");
  const places = [{ lat: 41.8898, lng: -87.6366 }, { lat: 41.8899, lng: -87.6364 }];
  const base = (item, id, kind, name, more) => ({ item, id, floorId: "floor-1", kind, name, place: "Building A · Ground floor", action: "add", version: null, sent: [], ...more });
  await seed(page, accountId, project.id, [
    base("placement", "floor-1", "Drawing", "Ground plan", { values: { opacity: 0.5, name: "Ground plan" }, action: "change", version: 1 }),
    base("device", "d1", "Camera", "C-09 · provisional", { values: { type: "camera", name: "Door", lat: 41.8898, lng: -87.6366 } }),
    base("obstruction", "w1", "Wall", "North", { values: { type: "wall", name: "North", points: places, height: 3, blocksViews: true } }),
    base("route", "r1", "Cable route", "Cable route 2", { values: { name: "", fromDeviceId: "d1", toDeviceId: "d-elsewhere", via: [], cableType: "fiber", slackPercent: 10 } }),
    base("zone", "z1", "Security zone", "Gate", { values: { name: "Gate", type: "restricted", targetLevel: "recognize", targetPercent: 90, points: places } }),
    base("note", "n1", "Survey note", "Door", { values: { title: "Door", notes: "Line", anchor: { kind: "device", deviceId: "d1" }, measurements: [] } }),
    base("analysis", "floor-1", "Analysis settings", "Analysis settings", { values: { targetHeight: 1.25 }, action: "change", version: 2 }),
    base("capacity", project.id, "Capacity settings", "Capacity settings", { floorId: null, place: "", values: { retentionDays: 45 }, action: "change", version: 2 }),
    base("obstruction", "w2", "Wall", "East", { action: "delete", version: 1, sent: [null] }),
    base("obstruction", "w3", "Wall", "South", { action: "typed", version: 1, typed: [{ field: "Height above floor", text: "4." }] }),
    base("floor", "f2", "Floor", "Cellar", { action: "change", version: 1, values: { name: "Cellar" }, place: "Building A · Level 2" }),
    base("building", "b2", "Building", "Annex", { values: { name: "Annex" }, floor: { id: "f3", name: "Ground floor" }, place: "Annex" }),
    wallEdit("w4", "West", { values: { height: 7.125 }, sent: [{ height: 6 }], base: { height: 3 } }),
  ]);
  await open(page, origin, project);
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(13);
  const expected = [
    ["Ground plan", "Drawing", "The opacity: 50%"], ["C-09 · provisional", "Camera", "Its type: Camera", "The position: 41.8898, -87.6366"],
    ["North", "Wall", "Whether it blocks views: Yes"], ["Cable route 2", "The first device: C-09 · provisional", "The second device: a device whose name is not known here"],
    ["Gate", "Security zone", "The DORI target: Recognize"], ["Door", "Survey note", "The place of the note: device C-09 · provisional"],
    ["Analysis settings", "The target height: 1.25"], ["Capacity settings", "The retention: 45"], ["East", "This may have been saved."],
    ["South", "Height above floor: “4.”", "not saved: this was still being typed."], ["Cellar", "Floor", "Building A · Level 2", "The name: Cellar"],
    ["Annex", "Building", "First floor: Ground floor"], ["West", "An earlier change of it may have been saved.", "The height: 7.125", "Sent without an answer:", "The height: 6"],
  ];
  for (const [place, texts] of expected.entries()) {
    for (const text of texts) await expect(rows(page).nth(place), `row ${place + 1}`).toContainText(text);
  }
  await expect(rows(page).nth(12)).not.toContainText("not saved");
  await expect(panel(page)).not.toContainText("a value this page does not know");
  const copied = await clipboard(page, testInfo);
  await rows(page).nth(12).getByRole("button", { name: "Copy" }).click();
  await expect.poll(copied).toBe(["Wall: West", "Building A · Ground floor", "An earlier change of it may have been saved.", "The height: 7.125", "Sent without an answer:", "  The height: 6"].join("\n"));
  await rows(page).nth(8).getByRole("button", { name: "Copy" }).click();
  await expect.poll(copied).toBe(["Wall: East (deleted)", "Building A · Ground floor", "This may have been saved.", "deleted"].join("\n"));
});

test("40 edits at 375 wide, a note of 5,000 characters among them: all of it is reached by scrolling, markup is text, and Escape and Close give the focus back to Show them (E03-REQ-26)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "long");
  const markup = '<img src=x onerror="window.ran=true">';
  const long = `${"a".repeat(2500)} ${"word ".repeat(499)}end`.padEnd(5000, "z").slice(0, 5000);
  const edits = [
    { item: "note", id: "note-1", floorId: "floor-1", kind: "Survey note", name: markup, place: markup, action: "add", version: null, values: { title: markup, notes: long, anchor: { kind: "point", lat: 1, lng: 2 }, measurements: [] }, sent: [] },
    ...Array.from({ length: 39 }, (_, place) => wallEdit(`wall-${place}`, `Wall ${place + 1}`)),
  ];
  await seed(page, accountId, project.id, edits);
  await page.setViewportSize({ width: 375, height: 700 });
  await open(page, origin, project);
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(40);
  await expect(rows(page).first()).toContainText(markup);
  await expect(rows(page).first()).toContainText(long);
  await expect(panel(page).locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  // Nothing is wider than what holds it, and the last button can be brought into view.
  expect(await panel(page).evaluate((dialog) => [dialog, ...dialog.querySelectorAll("*")].filter((element) => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).position !== "absolute" && !element.classList.contains("sr-only")).map((element) => element.className))).toEqual([]);
  const last = panel(page).getByRole("button", { name: "Discard", exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await rows(page).last().scrollIntoViewIfNeeded();
  await expect(rows(page).last()).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(showThem(page)).toBeFocused();
  await showThem(page).click();
  await panel(page).getByRole("button", { name: "Close" }).click();
  await expect(showThem(page)).toBeFocused();
});

test("The page left with the offer open or not looked at: no warning, and it is offered the next time (E03-REQ-26; INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "leave");
  await seed(page, accountId, project.id, [wallEdit("a", "North")]);
  await open(page, origin, project);
  const warns = () => page.evaluate(() => {
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
  });
  await expect(notices(page)).toHaveCount(1);
  expect(await warns()).toBe(false);
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
  expect(await warns()).toBe(false);
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  await expect(notices(page)).toContainText("1 edit you made here may not be saved.");
});

test("Kept edits that are 7 days old while the page is open go when it is shown again, with the panel (INV-5)", async ({ page, playwright }, testInfo) => {
  await page.clock.install({ time: Date.now() });
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "week");
  await seed(page, accountId, project.id, [wallEdit("a", "North")], Date.now() - 7 * DAY + 3_600_000);
  await open(page, origin, project);
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
  await page.clock.setSystemTime(Date.now() + 7_200_000);
  await shownAgain(page);
  await expect(panel(page)).toHaveCount(0);
  await expect(notices(page)).toHaveCount(0);
  expect(await storageOf(page)).toEqual([]);
});

/** A member with the panel's project, another member of it, and one kept edit. */
async function withAnother(page, playwright, testInfo, label) {
  const made = await memberOf(page, playwright, testInfo, label);
  const [project] = made.projects;
  const other = await person(playwright, made.origin, { email: emailFor(`${label}other`, testInfo, "kept"), name: "Another Other", projects: [{ projectId: project.id, role: "editor" }] });
  await seed(page, made.accountId, project.id, [wallEdit("a", `${WORD} North`)]);
  await open(page, made.origin, project);
  await expect(notices(page)).toContainText("1 edit you made here");
  return { ...made, project, other };
}
async function expectTheOthersPage(page, other) {
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expectNothingOfTheFirst(page, "the page as the other");
}
const SESSION = (url) => new URL(url).pathname === "/api/v1/session";

test("Another account signed in and the page not yet told: an entry written meanwhile has the page read the session, and it goes to the other with nothing shown of either edit (INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, other, accountId } = await withAnother(page, playwright, testInfo, "stale");
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await signInThroughApi(context, origin, other);
  await seed(tab, accountId, project.id, [wallEdit("b", `${WORD} late`)]);
  await expectTheOthersPage(page, other);
  expect(await storageOf(page)).toHaveLength(2);
});

for (const press of ["Show them", "Discard"]) {
  test(`Another account signed in and the page not yet told: ${press} reads the session first, and the page goes to the other with everything still kept (INV-1, INV-2)`, async ({ page, context, playwright }, testInfo) => {
    const { origin, other } = await withAnother(page, playwright, testInfo, `press${press.slice(0, 4).toLowerCase()}`);
    if (press === "Discard") {
      await showThem(page).click();
      await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
    }
    // A check would tell the page first (version 6 story 2.4), and the page would go before the press.
    const checksThrough = await withoutChecks(page);
    await signInThroughApi(context, origin, other);
    await (press === "Discard" ? panel(page).getByRole("button", { name: "Discard", exact: true }) : showThem(page)).click();
    await checksThrough();
    await expectTheOthersPage(page, other);
    expect(await storageOf(page)).toHaveLength(1);
  });
}

test("The page is out of sight from the moment it goes for the other account, with the panel open and nothing unsaved (INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin, other } = await withAnother(page, playwright, testInfo, "held");
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(1);
  // Chromium runs no script of the test's while a reload is under way: the page says how it was as it left.
  await page.evaluate(() => window.addEventListener("beforeunload", () => sessionStorage.setItem("left", getComputedStyle(document.querySelector(".kept-panel")).visibility)));
  await signInThroughApi(context, origin, other);
  await shownAgain(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("left")).catch(() => null)).toBe("hidden");
  await expectTheOthersPage(page, other);
});

test("A session reading that fails: Show them and Discard do nothing and say why; with no answer at all the edits can be shown and copied, and still not discarded (INV-1, INV-2)", async ({ page, playwright }, testInfo) => {
  await withAnother(page, playwright, testInfo, "unread");
  await page.route(SESSION, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await showThem(page).click();
  await expect(notices(page)).toContainText("They cannot be shown now: the sign-in could not be checked. Try again.");
  await expect(panel(page)).toHaveCount(0);
  await page.unroute(SESSION);
  await page.route(SESSION, (route) => route.abort("connectionreset"));
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(1);
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(panel(page)).toContainText("Not discarded: the sign-in could not be checked. Try again.");
  expect(await storageOf(page)).toHaveLength(1);
  await page.unroute(SESSION);
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(panel(page)).toHaveCount(0);
  expect(await storageOf(page)).toEqual([]);
});

test("An edit that comes while Discard is asked stays, and is asked about afresh (E03-REQ-27; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, accountId } = await withAnother(page, playwright, testInfo, "comes");
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await showThem(page).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await seed(tab, accountId, project.id, [wallEdit("b", "South", { action: "delete", values: undefined })]);
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(1)).toContainText("South (deleted)");
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(rows(page)).toHaveText([/South \(deleted\)/]);
  await expect(panel(page)).not.toContainText("Discard these edits?");
  await expect(panel(page).getByRole("button", { name: "Discard", exact: true })).toBeFocused();
});

test("No clipboard: the text is shown in a field, selected, and Escape closes it first, then the question, then the panel (E03-REQ-26)", async ({ page, playwright }, testInfo) => {
  await withAnother(page, playwright, testInfo, "noclip");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
  await showThem(page).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await rows(page).getByRole("button", { name: "Copy" }).click();
  const text = panel(page).getByRole("textbox");
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(new RegExp(`^Wall: ${WORD} North\n`));
  await expectAccessible(page, ".kept-panel");
  await expectSharedClasses(page, { within: ".kept-panel" });
  await page.keyboard.press("Escape");
  await expect(text).toHaveCount(0);
  await expect(rows(page).getByRole("button", { name: "Copy" })).toBeFocused();
  await expect(panel(page)).toContainText("Discard these edits?");
  await page.keyboard.press("Escape");
  await expect(panel(page)).not.toContainText("Discard these edits?");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

test("A reviewer link shows nothing of the kept edits (INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = await withAnother(page, playwright, testInfo, "review");
  await page.goto(`${origin}/#review=${crypto.randomUUID()}.${"a".repeat(43)}`);
  await expect(page.getByText(/review/i).first()).toBeVisible();
  await expectNothingOfTheFirst(page, "a reviewer link");
});

test("A session that ends, with the panel open: nothing of the edits is left under the dialog, and it is back for the same account alone (INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin, projects: [project], member, accountId } = await memberOf(page, playwright, testInfo, "ended");
  await seed(page, accountId, project.id, [wallEdit("a", `${WORD} North`)]);
  await open(page, origin, project);
  await showThem(page).click();
  await expect(rows(page)).toHaveText([new RegExp(WORD)]);
  await context.clearCookies();
  await shownAgain(page);
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await expect(notices(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.outerHTML)).not.toContain(WORD);
  await signInAgain(page, member);
  await expect(notices(page)).toContainText("1 edit you made here");
  await expect(panel(page)).toHaveCount(0);
  // The focus was in the panel as the session ended: it is back on the notice.
  await expect(showThem(page)).toBeFocused();
  await context.clearCookies();
  await shownAgain(page);
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await signInAgain(page, member);
  await expect(showThem(page)).toBeFocused();
});

test("A session that ends with the focus on Show them, the edits discarded elsewhere meanwhile: signed in again, the focus is on the account button (E03-REQ-26)", async ({ page, context, playwright }, testInfo) => {
  const { origin, projects: [project], member, accountId } = await memberOf(page, playwright, testInfo, "endedgone");
  const key = await seed(page, accountId, project.id, [wallEdit("a", "North")]);
  await open(page, origin, project);
  // Something done on the page, so that an ended session is shown as the dialog over it.
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(showThem(page)).toBeFocused();
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await context.clearCookies();
  await shownAgain(page);
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await tab.evaluate((name) => localStorage.removeItem(name), key);
  await signInAgain(page, member);
  await expect(page.getByRole("button", { name: /^Account:/ })).toBeFocused();
});

/** Holds back every reading of the session, until `release()` lets them go and no more are held. */
async function holdSession(page) {
  const held = [];
  await page.route(SESSION, (route) => { held.push(route); });
  return {
    held,
    async release() {
      const answered = page.waitForResponse((reply) => SESSION(reply.url()));
      for (const route of held) await route.continue();
      await page.unroute(SESSION);
      await (await answered).finished();
      // The answer is read and whatever it leads to is drawn.
      await page.evaluate(() => new Promise((resolve) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(resolve)), 0)));
    },
  };
}
const CHECKING = "Checking the sign-in…";

for (const [way, takeBack] of [
  ["Cancel", (page) => panel(page).getByRole("button", { name: "Cancel" }).click()],
  ["Escape", (page) => page.keyboard.press("Escape")],
  ["Close", (page) => panel(page).getByRole("button", { name: "Close" }).click()],
]) {
  test(`Discard taken back with ${way} while the session is read: the answer comes and nothing is removed; the reading shows that it runs, and a second press does nothing (E03-REQ-27; INV-2)`, async ({ page, playwright }, testInfo) => {
    await withAnother(page, playwright, testInfo, `back${way.toLowerCase()}`);
    await showThem(page).click();
    await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
    const before = await storageOf(page);
    const session = await holdSession(page);
    const confirm = panel(page).locator(".kept-discard-confirm");
    await confirm.click();
    await expect.poll(() => session.held.length).toBe(1);
    await expect(panel(page).locator(".kept-checking[aria-live]")).toHaveText(CHECKING);
    await expect(confirm).toHaveAttribute("aria-disabled", "true");
    await confirm.click({ force: true });
    await expectSharedClasses(page, { within: ".kept-panel" });
    await takeBack(page);
    await session.release();
    expect(session.held).toHaveLength(1);
    expect(await storageOf(page)).toEqual(before);
    await expect(notices(page)).toContainText("1 edit you made here");
    // Asked again, it does what it says.
    if (way === "Close") await showThem(page).click();
    if (way !== "Cancel") {
      if (await panel(page).locator(".kept-discard-cancel").count()) await panel(page).locator(".kept-discard-cancel").click();
    }
    await panel(page).locator(".kept-discard").click();
    await expect(panel(page)).not.toContainText(CHECKING);
    await panel(page).locator(".kept-discard-confirm").click();
    await expect(notices(page)).toHaveCount(0);
    expect(await storageOf(page)).toEqual([]);
  });
}

test("Show them says that it is reading the session, takes one press at a time, and Escape takes it back (E03-REQ-26)", async ({ page, playwright }, testInfo) => {
  await withAnother(page, playwright, testInfo, "showing");
  const line = page.locator(".kept-notice .kept-checking");
  let session = await holdSession(page);
  await showThem(page).click();
  await expect.poll(() => session.held.length).toBe(1);
  await expect(line).toHaveText(CHECKING);
  await expect(line).toHaveAttribute("aria-live", "polite");
  await expect(showThem(page)).toHaveAttribute("aria-disabled", "true");
  await showThem(page).click({ force: true });
  await page.keyboard.press("Escape");
  await expect(line).toHaveText("");
  await session.release();
  expect(session.held).toHaveLength(1);
  await expect(panel(page)).toHaveCount(0);

  session = await holdSession(page);
  await showThem(page).click();
  await expect.poll(() => session.held.length).toBe(1);
  await session.release();
  await expect(panel(page)).toBeVisible();
  await expect(line).toHaveText("");
});

test("While one Show them is checked, the other project's says so too and takes no press (E03-REQ-26)", async ({ page, playwright }, testInfo) => {
  const { projects: [one, two], accountId } = await memberOf(page, playwright, testInfo, "both", 2);
  await seed(page, accountId, one.id, [wallEdit("a", "North")]);
  await seed(page, accountId, two.id, [wallEdit("b", "South")]);
  await page.reload();
  await expect(notices(page)).toHaveCount(2);
  const session = await holdSession(page);
  await showThem(page).nth(0).click();
  await expect.poll(() => session.held.length).toBe(1);
  await expect(showThem(page).nth(1)).toHaveAttribute("aria-disabled", "true");
  await showThem(page).nth(1).click({ force: true });
  await expect(notices(page).nth(1).locator(".kept-checking")).toHaveText("");
  await session.release();
  expect(session.held).toHaveLength(1);
  await expect(rows(page)).toHaveText([/North/]);
});

test("An entry written while the session-ended dialog's reading is out is offered when the page is back (E03-REQ-25)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, member, accountId } = await withAnother(page, playwright, testInfo, "during");
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await context.clearCookies();
  await shownAgain(page);
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  const session = await holdSession(page);
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect.poll(() => session.held.length).toBe(1);
  await seed(tab, accountId, project.id, [wallEdit("b", "South")]);
  await session.release();
  await expect(notices(page)).toContainText("2 edits you made here");
});

test("Another tab said that the session changed and no reading has said how: with no answer, Show them opens nothing (INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin } = await withAnother(page, playwright, testInfo, "told");
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await page.route(SESSION, (route) => route.abort("connectionreset"));
  const heard = page.waitForRequest((request) => SESSION(request.url()));
  await tab.evaluate(() => new BroadcastChannel("site-survey-design-session").postMessage({ kind: "session-changed" }));
  await heard;
  await showThem(page).click();
  await expect(notices(page)).toContainText("They cannot be shown now: the sign-in could not be checked. Try again.");
  await expect(panel(page)).toHaveCount(0);
  await page.unroute(SESSION);
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(1);
});

test("Under the session-ended dialog, an entry written in another tab starts no reading of the session (E03-REQ-25)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, member, accountId } = await withAnother(page, playwright, testInfo, "quiet");
  const tab = await context.newPage();
  await tab.goto(`${origin}/projects`);
  await expect(tab.getByTestId("account-name")).toBeVisible();
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await context.clearCookies();
  await shownAgain(page);
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  const readings = [];
  page.on("request", (request) => { if (SESSION(request.url())) readings.push(request); });
  await page.evaluate(() => { window.heard = new Promise((resolve) => window.addEventListener("storage", resolve, { once: true })); });
  await seed(tab, accountId, project.id, [wallEdit("b", "South")]);
  await page.evaluate(() => window.heard);
  expect(readings).toHaveLength(0);
  await signInAgain(page, member);
  await expect(notices(page)).toContainText("2 edits you made here");
});

test("Signing out after discarding says nothing of kept edits, and the menu's warning goes with them (E03-REQ-29)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "signout");
  await seed(page, accountId, project.id, [wallEdit("a", "North")]);
  await open(page, origin, project);
  await showThem(page).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await panel(page).getByRole("button", { name: "Discard", exact: true }).click();
  await expect(notices(page)).toHaveCount(0);
  await signOut(page);
});

test("A row above goes as another tab removes its entry: the focus stays on the same edit's Copy (E03-REQ-26)", async ({ page, playwright }, testInfo) => {
  const { origin, projects: [project], accountId } = await memberOf(page, playwright, testInfo, "focus");
  const first = await seed(page, accountId, project.id, [wallEdit("a", "North")], Date.now() - DAY);
  await seed(page, accountId, project.id, [wallEdit("b", "South")]);
  await seed(page, accountId, project.id, [wallEdit("c", "East")]);
  await open(page, origin, project);
  await showThem(page).click();
  await expect(rows(page)).toHaveCount(3);
  const copy = rows(page).filter({ hasText: "South" }).getByRole("button", { name: "Copy", exact: true });
  await copy.focus();
  // As the page hears of what another tab did to its storage.
  await page.evaluate((key) => {
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, first);
  await expect(rows(page)).toHaveCount(2);
  await expect(copy).toBeFocused();
});
