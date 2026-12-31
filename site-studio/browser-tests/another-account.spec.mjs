import { expect, test } from "@playwright/test";
import { madeButNotKnown } from "./answer-in-turn.mjs";
import { logOf } from "./change-log.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi, currentCode, emailFor } from "./two-step-helpers.mjs";
import {
  CHANGE_PATH, changesOf, chooseWall, deactivate, drawWall, expectAccessible, heightShown, heldBack, heldRepeats, holdTimers, open, setHeight, signInAgain, status, store, walls, withWalls as withWallsFor, withoutChecks,
} from "./wall-helpers.mjs";
import { field, fillHidden, inspector, pressIn } from "./workspace-helpers.mjs";

// Another account neither sees nor sends my unsaved edits (version 6 story 2.3, story 5; E03-REQ-20 to 24, 28, 29): when
// another person signs in over a page with unsaved edits, the page is kept for its own account before it goes, or stays
// covered. Against the real built Worker, with two real accounts on each browser project's second sign-in server. After
// each way of changing accounts the page's text, its accessible names, its title, what it sends and the browser's storage
// are searched for a word that only the first person's edits have. Every password here is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

/** In every name that the first person types, and nowhere else. */
const WORD = "Quokka";
const PREFIX = "site-survey-design:unsaved:";
const APP = { "x-site-survey-design": "1" };
const PROJECT_PATH = "/api/v1/project";
const NOT_KEPT = "This page still holds edits of the account that was signed in here before. They are not kept in this browser.";
const ENDED = "Your session has ended";
const DAY = 24 * 3_600_000;

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

const dialogOf = (page) => page.getByRole("dialog", { name: ENDED });
const discard = (page) => dialogOf(page).getByRole("button", { name: "Discard them and go on" });
const nameField = (page) => field(inspector(page), "Wall name");
/** Types a name in the chosen wall's field and leaves it, also where a phone has the field out of sight. */
const rename = (page, name) => fillHidden(nameField(page), name);
/** Types a name and does not leave the field, so that it stays typed and not committed. */
const typeName = (page, name) => nameField(page).evaluate((input, text) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name);
const refusal = (code, status, message) => ({ status, contentType: "application/json", body: JSON.stringify({ error: { code, message } }) });
const NOT_SIGNED_IN = refusal("not_signed_in", 401, "Sign in to do this.");
const ANOTHER = refusal("account_changed", 409, "Another account is signed in in this browser. Reload the page.");
const show = (page, state) => page.evaluate((next) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => next });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
async function shownAgain(page) {
  await show(page, "hidden");
  await show(page, "visible");
}
const sessionOf = (page) => page.evaluate((headers) => fetch("/api/v1/session", { headers }).then((reply) => reply.json()), APP);
/** Everything the browser's storage holds for the origin, as `[area, key, value]`. */
const storageOf = (page) => page.evaluate(() => [["local", localStorage], ["session", sessionStorage]]
  .flatMap(([area, storage]) => Object.keys(storage).map((key) => [area, key, storage.getItem(key)])));
const entriesOf = async (page) => (await storageOf(page)).filter(([, key]) => key.startsWith(PREFIX)).map(([, key, value]) => ({ key, ...JSON.parse(value) }));

/** A project with walls, open for a member of it, and another member who may sign in over them. */
async function twoPeople(page, playwright, testInfo, label, names = [{ name: "North" }, { name: "South" }, { name: "East" }]) {
  const opened = await withWallsFor(page, playwright, testInfo, label, names, { spec: "another" });
  const other = await person(playwright, opened.origin, { email: emailFor(`${label}other`, testInfo, "another"), name: "Another Other", projects: [{ projectId: opened.project.id, role: "editor" }] });
  const first = (await sessionOf(page)).accountId;
  return { ...opened, other, first };
}

/**
 * Four edits, none saved: a change (its sending held), an addition, a deletion and a name typed and not left. Answers the
 * function that answers the held sending.
 */
async function fourUnsaved(page, changes) {
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => rename(page, `${WORD} One`));
  changes.hold = true;
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await rename(page, `${WORD} Two`);
  await chooseWall(page, "East");
  await pressIn(inspector(page), "Remove wall");
  await chooseWall(page, "South");
  await typeName(page, `${WORD} Half`);
  await expect(status(page)).toHaveText("Unsaved 1");
  return answer;
}

/** Each request the page sends from here on, to be looked through for the word, `status` being that of its answer. */
function sentFrom(page) {
  const sent = [];
  page.on("request", (request) => {
    const one = { path: new URL(request.url()).pathname, text: `${request.url()} ${request.postData() ?? ""}`, status: null };
    sent.push(one);
    request.response().then((reply) => { one.status = reply?.status() ?? null; }, () => {});
  });
  return sent;
}
const wordIn = (sent) => sent.filter(({ text }) => text.includes(WORD));

/** Nothing of the first person's edits in the page's text, its accessible names or its title. */
async function expectNotSeen(page, where) {
  expect(await page.evaluate(() => document.documentElement.outerHTML), `${where}: the page's text and attributes`).not.toContain(WORD);
  expect(await page.locator("body").ariaSnapshot(), `${where}: its accessible names`).not.toContain(WORD);
  expect(await page.title(), `${where}: its title`).not.toContain(WORD);
}

/** The page's text but for its testing notice, which speaks of unsaved edits to everyone. */
const textBesideTheNotice = (page) => page.evaluate(() => {
  const body = document.body.cloneNode(true);
  for (const note of body.querySelectorAll('[role="note"]')) note.remove();
  return body.textContent;
});

/**
 * The page is the other person's: nothing of the edits, no count and no notice on the project's page, the projects list or My
 * account; nothing of them sent; the store has none of them; and the browser holds one entry, the first account's.
 */
async function expectTheOthers(page, playwright, { origin, project, other, first, member }, sent, { entries = 1 } = {}) {
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expect(status(page)).toHaveText("Saved");
  await expect(dialogOf(page)).toHaveCount(0);
  const says = /may not be saved|not saved|kept in this browser|Unsaved/;
  await expectNotSeen(page, "the project's page");
  expect(await textBesideTheNotice(page)).not.toMatch(says);
  // Only the first person's edits, as its own account's, and none of them taken: the page may have sent one on before it had
  // heard of the other sign-in.
  for (const { path, text, status: answered } of wordIn(sent)) {
    expect([path, JSON.parse(text.slice(text.indexOf(" ") + 1)).accountId, answered === 200], "a request with the word").toEqual([CHANGE_PATH, first, false]);
  }
  const later = sentFrom(page);
  await page.goto(`${origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.getByRole("link", { name: project.name })).toBeVisible();
  await expectNotSeen(page, "the projects list");
  expect(await textBesideTheNotice(page)).not.toMatch(says);
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(page.getByTestId("account-profile")).toBeVisible();
  await expectNotSeen(page, "My account");
  expect(wordIn(later), "requests of the other's pages with the word").toEqual([]);

  const kept = await storageOf(page);
  expect(kept.map(([, key]) => key).join(" "), "a storage key's words").not.toContain(WORD);
  expect(kept.filter(([, key, value]) => !key.startsWith(PREFIX) && value.includes(WORD)), "elsewhere in storage").toEqual([]);
  const found = await entriesOf(page);
  expect(found.map(({ key }) => key.slice(PREFIX.length).split(":")[0])).toEqual(Array(entries).fill(first));

  const held = await store(playwright, origin, project);
  expect(JSON.stringify(held)).not.toContain(WORD);
  expect(held.map(({ values }) => values.name.value).sort()).toEqual(["East", "North", "South"]);
  const { accountId: second } = await sessionOf(page);
  expect(second).not.toBe(first);
  expect(JSON.stringify(logOf(project.id, { whole: true })()), "the change log").not.toContain(second);
  return found;
}

/** The entry holds exactly the parts the epic names, and nothing else of the project or the person. */
function expectFormOnly(entry, { project, member }) {
  const { key, ...value } = entry;
  expect(Object.keys(value).sort()).toEqual(["edits", "keptAt", "projectId", "v"]);
  expect(value.projectId).toBe(project.id);
  const text = JSON.stringify(value);
  for (const never of ["@", member.name, member.email, member.password, project.name, "Another", "data:", "url"]) expect(text, never).not.toContain(never);
}

for (const width of [1280, 375]) {
  test(`Four edits unsaved, the session ends and another member signs in in the dialog, ${width} wide: the page is theirs, with nothing of the edits; they are kept under the first account (E03-REQ-20, 21, 22; INV-1, INV-4)`, async ({ page, context, playwright }, testInfo) => {
    const people = await twoPeople(page, playwright, testInfo, `dialog${width}`);
    const { changes, other } = people;
    const answer = await fourUnsaved(page, changes);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await context.clearCookies();
    await answer(NOT_SIGNED_IN);
    await expect(dialogOf(page)).toBeVisible();
    const sent = sentFrom(page);
    await signInAgain(page, other);
    const [entry] = await expectTheOthers(page, playwright, people, sent);
    expectFormOnly(entry, people);
    expect(entry.edits.map(({ action, name, version, values, typed }) => [action, name, version, values?.name ?? null, typed ?? null])).toEqual([
      ["change", `${WORD} One`, 1, `${WORD} One`, null],
      ["add", `${WORD} Two`, null, `${WORD} Two`, null],
      ["delete", "East", 1, null, null],
      ["change", `${WORD} Half`, 1, `${WORD} Half`, null],
    ]);
  });
}

const WAYS = {
  "another tab signs in, and this one is shown": async ({ page, context, origin, other, answer }) => {
    await signInThroughApi(context, origin, other);
    await shownAgain(page);
  },
  "a save is answered account_changed": async ({ context, origin, other, answer }) => {
    await signInThroughApi(context, origin, other);
    await answer(ANOTHER);
  },
  "a request is refused as not signed in while the other is signed in": async ({ context, origin, other, answer }) => {
    await signInThroughApi(context, origin, other);
    await answer(NOT_SIGNED_IN);
  },
  "a change on My account finds the other": async ({ page, context, origin, other }) => {
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "My account" }).click();
    const profile = page.getByTestId("account-profile");
    await profile.getByLabel("Name", { exact: true }).fill("Another Renamed");
    // A check would tell the page first (version 6 story 2.4), and the page would go before the name is saved.
    const checksThrough = await withoutChecks(page);
    await signInThroughApi(context, origin, other);
    await profile.getByRole("button", { name: "Save name" }).click();
    await checksThrough();
  },
  "another tab signs in on the sign-in page and says so": async ({ context, origin, other }) => {
    await context.clearCookies();
    const tab = await context.newPage();
    await tab.goto(`${origin}/projects`);
    await tab.getByLabel("Email").fill(other.email);
    await tab.getByLabel("Password").fill(other.password);
    await tab.getByRole("button", { name: "Sign in" }).click();
    await expect(tab.getByTestId("account-name")).toHaveText(other.name);
    await tab.close();
  },
  "the other's sign-in in the dialog gets no reply, and the page is shown again": async ({ page, context, origin, other, answer }) => {
    await context.clearCookies();
    await answer(NOT_SIGNED_IN);
    await expect(dialogOf(page)).toBeVisible();
    await page.route((url) => new URL(url).pathname === "/api/v1/session/sign-in", async (route) => {
      // The server makes the session and sets its cookie; the page never has the reply.
      await route.fetch();
      await route.abort("connectionreset");
    });
    await dialogOf(page).getByLabel("Email").fill(other.email);
    await dialogOf(page).getByLabel("Password").fill(other.password);
    await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
    await expect(dialogOf(page).getByRole("alert")).toBeVisible();
    await expect(dialogOf(page)).not.toContainText(WORD);
    await shownAgain(page);
  },
};

for (const [what, change] of Object.entries(WAYS)) {
  test(`Another account, where ${what}: the page is theirs, with nothing of the edits, and they are kept under the first account (E03-REQ-20, 21, 22; INV-1)`, async ({ page, context, playwright }, testInfo) => {
    const people = await twoPeople(page, playwright, testInfo, `way${Object.keys(WAYS).indexOf(what)}`);
    const answer = await fourUnsaved(page, people.changes);
    const sent = sentFrom(page);
    await change({ ...people, page, context, answer });
    const [entry] = await expectTheOthers(page, playwright, people, sent);
    expectFormOnly(entry, people);
    expect(entry.edits).toHaveLength(4);
  });
}

test("A save on its way as the page goes, and made: kept as one that may have been saved, with one entry in the change log, under the first account (E03-REQ-21)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "onway", [{ name: "North" }]);
  const { origin, project, other, first, changes, byName } = people;
  const log = logOf(project.id, { whole: true });
  const before = log().length;
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => setHeight(page, "4"));
  let made = null;
  // Made at the store, and the reply never reaches the page.
  await answer(async (route) => { made = (await route.fetch()).status(); });
  expect(made).toBe(200);
  await signInThroughApi(context, origin, other);
  await shownAgain(page);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  const [entry] = await entriesOf(page);
  expect(entry.edits.map(({ action, version, values, sent }) => [action, version, values, sent])).toEqual([["change", 1, { height: 4 }, [{ height: 4 }]]]);
  expect(await byName()).toMatchObject({ North: 4 });
  const entries = log().slice(before);
  expect(entries.map(({ account_id: by }) => by)).toEqual([first]);
});

test("All saved, then the session ends and the same account signs in, and then another: nothing of the project is in the browser's storage (E03-REQ-22; INV-4)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "saved", [{ name: "North" }]);
  const { origin, member, other, project } = people;
  const nothing = async () => {
    const held = await storageOf(page);
    expect(held.filter(([, key]) => key.startsWith(PREFIX))).toEqual([]);
    expect(JSON.stringify(held)).not.toMatch(new RegExp(`North|${project.id}`));
  };
  await chooseWall(page, "North");
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Saved");
  await nothing();
  await context.clearCookies();
  await shownAgain(page);
  await expect(dialogOf(page)).toBeVisible();
  await nothing();
  await signInAgain(page, member);
  await nothing();
  await signInThroughApi(context, origin, other);
  await shownAgain(page);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await nothing();
});

test("Two tabs with different edits of one project, both replaced: two entries, neither lost (E03-REQ-22; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "tabs", [{ name: "North" }, { name: "South" }]);
  const { origin, project, other, changes } = people;
  const second = await context.newPage();
  await open(second, origin, project);
  await expect(status(second)).toHaveText("Saved");
  const theirs = await changesOf(second);
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  await chooseWall(second, "South");
  await heldBack(theirs, () => setHeight(second, "5"));
  await signInThroughApi(context, origin, other);
  for (const tab of [page, second]) {
    await shownAgain(tab);
    await expect(tab.getByTestId("account-name")).toHaveText(other.name);
  }
  const entries = await entriesOf(page);
  expect(entries.map(({ edits }) => edits.map(({ name, values }) => `${name} ${values.height}`)).flat().sort()).toEqual(["North 4", "South 5"]);
  expect(new Set(entries.map(({ key }) => key)).size).toBe(2);
});

/** Storage that does not take what the page keeps: it throws, is full after a part, or takes the value and keeps none. */
const BROKEN = {
  "throws": "throws",
  "is full": "full",
  "takes a value and keeps none": "drops",
};
async function breakStorage(page, how) {
  await page.evaluate(([kind, prefix]) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (!key.startsWith(prefix)) return write.call(this, key, value);
      if (kind === "throws") throw new DOMException("denied", "SecurityError");
      if (kind === "full") {
        write.call(this, key, String(value).slice(0, 40));
        throw new DOMException("full", "QuotaExceededError");
      }
      return undefined;
    };
  }, [how, PREFIX]);
}
/** The page is covered for another account: the line, no edit, the page behind taking nothing, and nothing kept. */
async function expectCovered(page, sent) {
  const dialog = dialogOf(page);
  await expect(dialog).toContainText(NOT_KEPT);
  await expect(dialog).not.toContainText(WORD);
  await expect(dialog.locator(".access-list")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await expect(discard(page)).toBeVisible();
  expect((await discard(page).boundingBox()).height, "a target a finger can press").toBeGreaterThanOrEqual(44);
  expect(await dialog.ariaSnapshot()).not.toContain(WORD);
  expect(await page.title()).not.toContain(WORD);
  expect(await page.evaluate(() => {
    const root = document.querySelector('[data-testid="session-ended"]');
    const [width, height] = [innerWidth, innerHeight];
    // What lies over each corner and the middle, and whether everything else is out of reach.
    const over = [[2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3], [width / 2, height / 2]].every(([x, y]) => document.elementFromPoint(x, y)?.closest('dialog, [data-testid="session-ended"]'));
    return Boolean(root) && over;
  }), "the cover lies over the whole page").toBe(true);
  const held = await storageOf(page);
  expect(held.filter(([, key]) => key.startsWith(PREFIX)), "nothing half written").toEqual([]);
  expect(JSON.stringify(held)).not.toContain(WORD);
  expect(wordIn(sent).filter(({ status: answered }) => answered === 200)).toEqual([]);
}

for (const [what, how] of Object.entries(BROKEN)) {
  for (const width of [1280, 375]) {
    test(`Storage that ${what}, ${width} wide: the page stays covered with the line, nothing is kept or seen, and the first account back finds all of it saved (E03-REQ-23; INV-2; axe)`, async ({ page, context, playwright }, testInfo) => {
      const people = await twoPeople(page, playwright, testInfo, `${how}${width}`);
      const { origin, project, member, other, changes } = people;
      const answer = await fourUnsaved(page, changes);
      await breakStorage(page, how);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
      await page.evaluate(() => { window.stayed = true; });
      await signInThroughApi(context, origin, other);
      const sent = sentFrom(page);
      await shownAgain(page);
      await expectCovered(page, sent);
      await expectAccessible(page, ".signin-dialog");
      await expectSharedClasses(page, { within: ".signin-dialog" });
      // Read again, and nothing changes.
      await shownAgain(page);
      await expectCovered(page, sent);
      expect(await page.evaluate(() => window.stayed)).toBe(true);
      changes.hold = false;
      await signInAgain(page, member);
      // The sendings that were held go on: whatever became of them, the page finds out by itself.
      await answer();
      for (const rest of changes.held.slice(1)) await rest();
      await expect(status(page)).toHaveText("Saved", { timeout: 30_000 });
      expect((await store(playwright, origin, project)).map(({ values }) => values.name.value).sort()).toEqual([`${WORD} Half`, `${WORD} One`, `${WORD} Two`]);
      expect((await entriesOf(page))).toEqual([]);
    });
  }
}

test("Discard them and go on, after the tab was hidden and shown: still covered until then, then the other account's page (E03-REQ-23; INV-1)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "discard");
  const { origin, other, changes } = people;
  await fourUnsaved(page, changes);
  await breakStorage(page, "throws");
  await page.evaluate(() => { window.stayed = true; });
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  await shownAgain(page);
  await expectCovered(page, sent);
  expect(await page.evaluate(() => window.stayed), "not loaded again").toBe(true);
  await discard(page).click();
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expectNotSeen(page, "the other account's page");
  expect(await entriesOf(page)).toEqual([]);
  expect(wordIn(sent)).toEqual([]);
});

for (const where of ["its own tab, in the dialog", "the second tab"]) {
  test(`Edits unsaved in one tab, the first account signs out in a second, and another member signs in in ${where}: covered with the line, and nothing of the project is kept (E03-REQ-23; INV-4)`, async ({ page, context, playwright }, testInfo) => {
    const people = await twoPeople(page, playwright, testInfo, `signout${where.length}`);
    const { origin, project, other, changes } = people;
    const tab = await context.newPage();
    await open(tab, origin, project);
    await fourUnsaved(page, changes);
    await page.evaluate(() => { window.stayed = true; });
    await tab.getByRole("button", { name: /^Account:/ }).click();
    await tab.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(tab.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(dialogOf(page)).toBeVisible();
    const sent = sentFrom(page);
    if (where === "the second tab") {
      await tab.getByLabel("Email").fill(other.email);
      await tab.getByLabel("Password").fill(other.password);
      await tab.getByRole("button", { name: "Sign in" }).click();
      await expect(tab.getByTestId("account-name")).toHaveText(other.name);
    } else {
      await dialogOf(page).getByLabel("Email").fill(other.email);
      await dialogOf(page).getByLabel("Password").fill(other.password);
      await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
    }
    await expectCovered(page, sent);
    expect(await page.evaluate(() => window.stayed)).toBe(true);
    expect(JSON.stringify(await storageOf(page))).not.toContain(project.id);
  });
}

for (const how of ["as usual", "that throws"]) {
  test(`The first account deactivated, the dialog lists its edits, and another member signs in with storage ${how}: the list is gone at once (E03-REQ-20, 23; INV-1)`, async ({ page, context, playwright }, testInfo) => {
    const people = await twoPeople(page, playwright, testInfo, `deactivated${how.length}`);
    const { origin, member, other, changes } = people;
    const answer = await fourUnsaved(page, changes);
    await deactivate(playwright, origin, member);
    await shownAgain(page);
    await expect(dialogOf(page).locator(".access-list")).toContainText(`${WORD} One`);
    await answer();
    await expect(dialogOf(page).locator(".access-list")).toContainText("so these edits were not saved");
    if (how === "that throws") await breakStorage(page, "throws");
    changes.hold = false;
    const sent = sentFrom(page);
    await dialogOf(page).getByLabel("Email").fill(other.email);
    await dialogOf(page).getByLabel("Password").fill(other.password);
    await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
    if (how === "that throws") {
      await expectCovered(page, sent);
    } else {
      await expect(page.getByTestId("account-name")).toHaveText(other.name);
      await expect(page.locator("main.workspace")).toBeVisible();
      await expectNotSeen(page, "the other account's page");
      const [entry] = await entriesOf(page);
      expect(entry.edits.length).toBeGreaterThanOrEqual(3);
      expect(entry.edits.every(({ why }) => why === "access")).toBe(true);
    }
  });
}

test("Covered with nothing unsaved but a value typed and not left: still covered after the other signs out, and the first account back finds it saved (E03-REQ-23; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "typed", [{ name: "North" }]);
  const { origin, project, member, other } = people;
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  await typeName(page, `${WORD} Typed`);
  await expect(status(page)).toHaveText("Unsaved 1");
  await breakStorage(page, "throws");
  const tab = await context.newPage();
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  // The other signs out in a second tab: nobody is signed in, and the page is kept all the same.
  await tab.goto(`${origin}/projects`);
  await tab.getByRole("button", { name: /^Account:/ }).click();
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await tab.getByRole("button", { name: "Sign out", exact: true }).click();
  await (await read).finished();
  await expect(tab.getByRole("button", { name: "Sign in" })).toBeVisible();
  await shownAgain(page);
  await expectCovered(page, sent);
  await signInAgain(page, member);
  await expect(status(page)).toHaveText("Saved");
  expect((await store(playwright, origin, project)).map(({ values }) => values.name.value)).toEqual([`${WORD} Typed`]);
});

test("Covered already, and the other signs in again in the dialog: the form is empty again, and nothing else changes (E03-REQ-23)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "again");
  const { origin, other, changes } = people;
  await fourUnsaved(page, changes);
  await breakStorage(page, "throws");
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  await dialogOf(page).getByLabel("Email").fill(other.email);
  await dialogOf(page).getByLabel("Password").fill(other.password);
  await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
  await expect(dialogOf(page).getByLabel("Password")).toHaveValue("");
  await expectCovered(page, sent);
});

test("Sign out confirmed here and its answer lost, then another member signs in: covered, and nothing of the project is kept (E03-REQ-23; INV-4)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "lostout");
  const { origin, project, other, changes } = people;
  await fourUnsaved(page, changes);
  await page.route((url) => new URL(url).pathname === "/api/v1/session/sign-out", async (route) => {
    // The server ends the session; the page never hears of it.
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("group", { name: "Sign out and lose what is not saved?" }).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("You may still be signed in. Sign out again.")).toBeVisible();
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  expect(JSON.stringify(await storageOf(page))).not.toContain(project.id);
});

test("A save, and a reading for an edit without an answer, answered as another account's with the first back before the page reads the session: nothing is kept or replaced, and both go by themselves (E03-REQ-24)", async ({ page, playwright }, testInfo) => {
  const { changes, byName } = await twoPeople(page, playwright, testInfo, "back", [{ name: "North" }, { name: "South" }]);
  // No wait of 2 seconds ever runs out, so what goes does so at once, not after the queue has waited for the session.
  await holdTimers(page, 2000);
  await page.evaluate(() => { window.stayed = true; });
  await chooseWall(page, "North");
  const first = await heldBack(changes, () => setHeight(page, "4"));
  await first(ANOTHER);
  await expect(status(page)).toHaveText("Saved");
  // Too old to be sent again: the project is read for it. That reading names another account, as one made while one was
  // signed in has it, and every later one the page's own again (version 6 story 2.4, E04-REQ-08).
  await chooseWall(page, "South");
  const second = await heldBack(changes, () => setHeight(page, "5"));
  let readings = 0;
  await page.route((url) => new URL(url).pathname === PROJECT_PATH, async (route) => {
    if ((readings += 1) > 1) return route.continue();
    const reply = await route.fetch();
    return route.fulfill({ response: reply, json: { ...await reply.json(), accountId: "00000000-0000-4000-8000-0000000000ff" } });
  });
  await second(refusal("operation_expired", 409, "This change is too old to apply."));
  await expect(status(page)).toHaveText("Saved", { timeout: 30_000 });
  expect(readings, "read again").toBeGreaterThan(1);
  expect(await byName()).toMatchObject({ North: 4, South: 5 });
  expect(await page.evaluate(() => window.stayed), "the page was not replaced").toBe(true);
  expect(await entriesOf(page)).toEqual([]);
});

/** Entries of each age and shape, and a key of another feature, put into the page's storage. */
async function seedEntries(page, account) {
  await page.evaluate(([prefix, id, day]) => {
    const edit = { item: "capacity", id: "c", floorId: null, kind: "Capacity settings", name: "Capacity settings", place: "", action: "change", version: 1, values: { retentionDays: 30 }, sent: [] };
    const entry = (age, v = 1) => JSON.stringify({ v, projectId: "p", keptAt: Date.now() - age, edits: [edit] });
    const values = {
      "young": entry(7 * day - 3_600_000),
      "old": entry(7 * day),
      "future": entry(-day),
      "text": "no JSON",
      "format": entry(0, 2),
    };
    for (const [name, value] of Object.entries(values)) localStorage.setItem(`${prefix}${id}:${name}`, value);
    localStorage.setItem("another-feature", "kept");
  }, [PREFIX, account, DAY]);
}
const keysLeft = async (page) => (await storageOf(page)).map(([, key]) => key).filter((key) => key === "another-feature" || key.startsWith(PREFIX)).map((key) => key.split(":").at(-1)).sort();

test("Kept edits 7 days old, dated in the future, unreadable or of an unknown format are removed at the next page load, and when a page is shown, whoever is signed in (E03-REQ-28)", async ({ page, playwright }, testInfo) => {
  await twoPeople(page, playwright, testInfo, "purge", [{ name: "North" }]);
  await seedEntries(page, "someone-else");
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  expect(await keysLeft(page)).toEqual(["another-feature", "young"]);
  await seedEntries(page, "someone-else");
  await shownAgain(page);
  await expect.poll(() => keysLeft(page)).toEqual(["another-feature", "young"]);
});

test("The second account signs out without a warning and the entry stays; the first signs in and signs out: asked with the number, Cancel keeps them, confirmed none is left (E03-REQ-29; INV-1; axe)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "signsout");
  const { origin, member, other, first, changes } = people;
  await fourUnsaved(page, changes);
  await signInThroughApi(context, origin, other);
  await shownAgain(page);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  const menu = async () => {
    // The page that opens a project has a header of its own: a menu open in it goes as the project comes.
    await expect(page.locator("main.workspace")).toBeVisible();
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
  };
  const warning = page.getByRole("group", { name: "Sign out and lose what is not saved?" });
  await menu();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect((await entriesOf(page)).length).toBe(1);
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(member.name);
  await menu();
  await expect(warning).toContainText("4 edits kept in this browser may not be saved. Signing out removes them.");
  await expectAccessible(page, ".account-panel");
  await warning.getByRole("button", { name: "Cancel" }).click();
  expect((await entriesOf(page)).map(({ key }) => key.slice(PREFIX.length).split(":")[0])).toEqual([first]);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await warning.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect(JSON.stringify(await storageOf(page))).not.toMatch(new RegExp(`${WORD}|site-survey-design:unsaved:`));
});

test("Covered, and the other account deactivated: the page asks nothing of the project under that session, and the first account back finds all of it saved, none of it marked (E03-REQ-21, 23; INV-1)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "otherdeact");
  const { origin, project, member, other, changes } = people;
  const answer = await fourUnsaved(page, changes);
  await breakStorage(page, "throws");
  let reads = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === PROJECT_PATH) reads += 1; });
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  await deactivate(playwright, origin, other);
  // Shown and focused again, the page reads its session and nothing else.
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await shownAgain(page);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await (await read).finished();
  expect(reads, "readings of the project").toBe(0);
  changes.hold = false;
  await signInAgain(page, member);
  await answer();
  for (const rest of changes.held.slice(1)) await rest();
  await expect(status(page)).toHaveText("Saved", { timeout: 30_000 });
  expect((await store(playwright, origin, project)).map(({ values }) => values.name.value).sort()).toEqual([`${WORD} Half`, `${WORD} One`, `${WORD} Two`]);
});

test("A session reading answered while a confirmed Sign out is on its way, and the sign-out's answer lost: another member signs in, and nothing of the project is kept (E03-REQ-23; INV-4)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "between");
  const { origin, project, other, changes } = people;
  await fourUnsaved(page, changes);
  let go;
  const held = new Promise((resolve) => { go = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/sign-out", async (route) => {
    await held;
    // The server ends the session; the page never hears of it.
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  const request = page.waitForRequest((one) => new URL(one.url()).pathname === "/api/v1/session/sign-out");
  await page.getByRole("group", { name: "Sign out and lose what is not saved?" }).getByRole("button", { name: "Sign out", exact: true }).click();
  await request;
  // Sent after the sign-out was confirmed here, and answered while the account is still signed in.
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await shownAgain(page);
  await (await read).finished();
  go();
  await expect(page.getByText("You may still be signed in. Sign out again.")).toBeVisible();
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  expect(JSON.stringify(await storageOf(page))).not.toContain(project.id);
});

test("Covered after a two-step set-up that may have been done: the line about the first account's two-step verification is not shown to the other (E03-REQ-20; INV-1)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "maybeon");
  const { origin, member, other, changes } = people;
  const MAY_BE_ON = "Two-step verification may be on";
  await fourUnsaved(page, changes);
  await breakStorage(page, "throws");
  await requireTwoStep(playwright, origin, member);
  await page.route((url) => new URL(url).pathname === "/api/v1/account/two-step/confirm", madeButNotKnown());
  await shownAgain(page);
  const setup = page.getByRole("dialog", { name: "Set up two-step verification" });
  await setup.getByLabel("Password", { exact: true }).fill(member.password);
  await setup.getByRole("button", { name: "Continue" }).click();
  await setup.getByLabel("Code from the app").fill(currentCode(await setup.getByTestId("two-step-key").textContent()).code);
  await setup.getByRole("button", { name: "Turn on", exact: true }).click();
  // Its own account is told.
  await expect(dialogOf(page)).toContainText(MAY_BE_ON);
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expect(dialogOf(page)).toContainText(NOT_KEPT);
  await expect(dialogOf(page)).not.toContainText(MAY_BE_ON);
  await expectCovered(page, sent);
});

test("Asking why the session ended with a reading under way as another member signs in: covered, and no second reading is sent under that session (E03-REQ-21; INV-1)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "askwhy");
  const { other } = people;
  const answer = await fourUnsaved(page, people.changes);
  await breakStorage(page, "throws");
  // The first reading of the project is held, so that the next one asked for waits for it.
  let go;
  const held = new Promise((resolve) => { go = resolve; });
  let reads = 0;
  await page.route((url) => new URL(url).pathname === PROJECT_PATH, async (route) => {
    reads += 1;
    if (reads === 1) await held;
    await route.continue();
  });
  await context.clearCookies();
  await answer(NOT_SIGNED_IN);
  await expect(dialogOf(page)).toBeVisible();
  await expect.poll(() => reads).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await dialogOf(page).getByLabel("Email").fill(other.email);
  await dialogOf(page).getByLabel("Password").fill(other.password);
  await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
  await expect(dialogOf(page)).toContainText(NOT_KEPT);
  // The held reading ends, and the page has had its turn since.
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === PROJECT_PATH);
  go();
  await (await read).finished();
  await sessionOf(page);
  await sessionOf(page);
  expect(reads, "readings of the project").toBe(1);
});

test("Signed in again in place while a confirmed Sign out is under way, which then gets no answer: the sign-in is the later, and another member's page keeps the edits (E03-REQ-22; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "againin");
  const { origin, member, other, first, changes } = people;
  await fourUnsaved(page, changes);
  let go;
  const held = new Promise((resolve) => { go = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/sign-out", async (route) => {
    await held;
    // It never reaches the server.
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  const request = page.waitForRequest((one) => new URL(one.url()).pathname === "/api/v1/session/sign-out");
  await page.getByRole("group", { name: "Sign out and lose what is not saved?" }).getByRole("button", { name: "Sign out", exact: true }).click();
  await request;
  await context.clearCookies();
  await shownAgain(page);
  await signInAgain(page, member);
  const failed = page.waitForEvent("requestfailed", (one) => new URL(one.url()).pathname === "/api/v1/session/sign-out");
  go();
  await failed;
  await signInThroughApi(context, origin, other);
  await shownAgain(page);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  expect((await entriesOf(page)).map(({ key }) => key.slice(PREFIX.length).split(":")[0])).toEqual([first]);
});

/** Has the administrator require two-step verification of `member`. */
async function requireTwoStep(playwright, origin, member) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find(({ email }) => email === member.email);
    const reply = await admin.post(`${origin}/api/v1/accounts/two-step/require`, { headers: { origin, ...APP }, data: { accountId, userId: id, required: true, version } });
    expect(reply.status(), "two-step verification is required").toBe(200);
  } finally {
    await admin.dispose();
  }
}

// A sign-out whose answer comes late (the review of the whole of version 6 story 2.3, F1, F2 and F5).

const SIGN_OUT_PATH = "/api/v1/session/sign-out";
const WARNING = "Sign out and lose what is not saved?";
const idsKept = async (page) => (await entriesOf(page)).map(({ key }) => key.slice(PREFIX.length).split(":")[0]);

/**
 * Confirms Sign out with work on the page, the request held. With `isAnswered`, the server has ended the session before
 * the request is held, and the page hears it when `go` is called; otherwise it never reaches the server. Answers `go`.
 */
async function lateSignOut(page, { isAnswered = true } = {}) {
  let go;
  let reach;
  const held = new Promise((resolve) => { go = resolve; });
  // The server has answered, or the request is held before it: only then, so that no late cookie meets the next sign-in.
  const reached = new Promise((resolve) => { reach = resolve; });
  await page.route((url) => new URL(url).pathname === SIGN_OUT_PATH, async (route) => {
    if (!isAnswered) { reach(); await held; return route.abort("connectionreset"); }
    const reply = await route.fetch();
    reach();
    await held;
    return route.fulfill({ response: reply });
  });
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("group", { name: WARNING }).getByRole("button", { name: "Sign out", exact: true }).click();
  await reached;
  return go;
}

test("Covered, then the confirmed Sign out is answered late: the page is loaded again, and the next account's edits are kept for it (E03-REQ-22, 23; INV-1, INV-2)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "lateout");
  const { origin, member, other, changes } = people;
  await fourUnsaved(page, changes);
  await page.evaluate(() => { window.stayed = true; });
  const go = await lateSignOut(page);
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  go();
  await expect.poll(() => page.evaluate(() => window.stayed ?? false).catch(() => true), "the page is loaded again").toBe(false);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(dialogOf(page)).toHaveCount(0);
  expect(await entriesOf(page), "nothing of the account that signed out").toEqual([]);
  // The next account, on this page: its edits are kept when another takes the page over.
  await page.getByLabel("Email").fill(other.email);
  await page.getByLabel("Password").fill(other.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("main.workspace")).toBeVisible();
  const second = (await sessionOf(page)).accountId;
  await chooseWall(page, "South");
  await heldBack(changes, () => rename(page, "Second Person"));
  await signInThroughApi(context, origin, member);
  await shownAgain(page);
  await expect(page.getByTestId("account-name")).toHaveText(member.name);
  expect(await idsKept(page)).toEqual([second]);
});

test("Signed in again in place before the confirmed Sign out is answered: the edits made since are not dropped, the session is read (E03-REQ-22; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "lateagain");
  const { origin, project, member, changes } = people;
  await fourUnsaved(page, changes);
  const go = await lateSignOut(page);
  await context.clearCookies();
  await shownAgain(page);
  changes.hold = false;
  await signInAgain(page, member);
  await chooseWall(page, "South");
  await rename(page, "Typed Since");
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === SIGN_OUT_PATH);
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  go();
  await (await answered).finished();
  await (await read).finished();
  // The late reply takes the cookie with it, so the reading finds nobody signed in: the page stays under the dialog.
  await expect(dialogOf(page)).toBeVisible();
  await signInAgain(page, member);
  await expect(nameField(page)).toHaveValue("Typed Since");
  await expect(status(page)).not.toHaveText("Saved");
});

test("A reading that finds the account while its confirmed Sign out is on its way: another member signs in before the answer, and nothing of the project is kept (E03-REQ-23; INV-4)", async ({ page, context, playwright }, testInfo) => {
  const people = await twoPeople(page, playwright, testInfo, "during");
  const { origin, project, other, changes } = people;
  await fourUnsaved(page, changes);
  const go = await lateSignOut(page, { isAnswered: false });
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await shownAgain(page);
  await (await read).finished();
  await signInThroughApi(context, origin, other);
  const sent = sentFrom(page);
  await shownAgain(page);
  await expectCovered(page, sent);
  expect(JSON.stringify(await storageOf(page))).not.toContain(project.id);
  go();
});
