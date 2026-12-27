import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { secondServerAdministrator, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Activity shows agents (story 1.19, build 9; D-19; criterion 23) against the real built Worker, on each project's
// second sign-in server, as activity.spec.mjs. No route an agent can use writes an entry yet, so entries made with a
// token are given by `page.route`: the stand-in answers by the request's own query, so that the page is seen to ask
// for them and to filter nothing itself; server-tests/activity-agents.test.ts reads stored ones. A token's own
// entries, created and revoked, are made through the routes, with agent access turned on for that test and put back.
// The password is made up for the test. The reply that holds the token is read for its entry's id alone, and no
// expectation is given an object that holds it.

// A trace kept after a failure would hold that reply.
test.use({ trace: "off" });
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an agents' activity tester's long passphrase";
const ACTIVITY_READ = "/api/v1/activity";
const TOKENS = "/api/v1/account/access-tokens";
const AGENTS_ONLY = "Agent actions only";
const NO_MATCH = "No entries match these filters.";
// As long as a name may be, without a space, and one with what a spreadsheet, a file and a line of text trip over.
const LONG_NAME = "Claude".padEnd(80, "-on-my-laptop");
const HARD_NAME = "=1+1, \u05E9\u05DC\u05D5\u05DD";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const isRead = (url) => new URL(url).pathname === ACTIVITY_READ;
const agentsOnly = (page) => page.getByRole("checkbox", { name: AGENTS_ONLY, exact: true });
const kindField = (page) => page.getByLabel("Kind", { exact: true });
const applyButton = (page) => page.getByRole("button", { name: "Apply filters" });
const clearButton = (page) => page.getByRole("button", { name: "Clear filters" });
const rows = (page) => page.getByRole("table", { name: "Activity on this installation, newest first" }).locator("tbody tr");
const whoCells = (page) => rows(page).locator(".activity-who");
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Does `press` and waits for the read it sends to be answered. */
async function pressAndWait(page, press) {
  const answered = page.waitForResponse((response) => isRead(response.url()));
  await press();
  await answered;
}

const BASE = Date.parse("2026-12-09T14:03:22.000Z");
const entry = (id, tokenName) => {
  const at = new Date(BASE - id * 1000).toISOString();
  return {
    id, at, lastAt: at, kind: "name_changed",
    actor: { kind: "account", id: "mock-actor", name: "Dana Mocked", email: "dana.mocked@harbourside.example", via: tokenName ? { tokenId: `token-${id}`, tokenName } : null },
    subject: null, project: null, networkAddress: null, count: 1, detail: { from: `Old ${id}`, to: `New ${id}` }, accounts: [],
  };
};
const FIRST = [entry(1, null), entry(2, LONG_NAME), entry(3, null), entry(4, HARD_NAME)];
const OLDER = [entry(5, null), entry(6, "Survey agent")];
const CURSOR = `${BASE - 4000}.4`;

/**
 * Answers the log's read with FIRST, then OLDER for its cursor, by the request's own `agents`; a kind has no entry.
 * Answers the queries asked.
 */
async function standIn(page) {
  const asked = [];
  await page.route(isRead, (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(Object.fromEntries(query));
    const all = query.has("group") ? [] : query.get("before") === CURSOR ? OLDER : FIRST;
    const entries = query.get("agents") === "true" ? all.filter(({ actor }) => actor.via) : all;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ entries, next: all === FIRST ? CURSOR : null }) });
  });
  return asked;
}

/** Signs the browser in as an administrator made for this test, and answers it. */
async function signedIn(page, playwright, testInfo, label) {
  const { origin } = server(testInfo);
  const name = `Agents ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  const admin = await secondServerAdministrator(playwright, origin, { email: emailForSpec(label, testInfo, "agents"), name, password: PASSWORD });
  await signInThroughApi(page.context(), origin, admin);
  return admin;
}

async function openActivity(page, testInfo) {
  await page.goto(`${server(testInfo).origin}/administration/activity`);
  await expect(page.getByRole("heading", { name: "Activity", exact: true, level: 2 })).toBeVisible();
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("The page (23), by mouse: an agent's entry names it beside a robot icon; ticked and applied, the read asks for agents' entries alone, as do older ones and the export; Clear resets it", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "mouse");
  const asked = await standIn(page);
  await openActivity(page, testInfo);
  // As typed, word for word; the icon beside exactly the agents' entries, hidden from assistive technology.
  await expect(rows(page)).toHaveCount(4);
  const [long, hard] = [LONG_NAME, HARD_NAME].map((name) => `Dana Mocked via agent ${name}`);
  expect(await whoCells(page).evaluateAll((cells) => cells.map((cell) => [cell.textContent, cell.querySelectorAll("svg[aria-hidden=true]").length, cell.querySelectorAll("svg").length]))).toEqual([
    ["Dana Mocked", 0, 0], [long, 1, 1], ["Dana Mocked", 0, 0], [hard, 1, 1],
  ]);

  // Ticking alone reads nothing and hides nothing.
  await expect(agentsOnly(page)).not.toBeChecked();
  await page.getByText(AGENTS_ONLY, { exact: true }).click();
  await expect(agentsOnly(page)).toBeChecked();
  await expect(rows(page)).toHaveCount(4);
  expect(asked).toEqual([{ limit: "100" }]);
  await pressAndWait(page, () => applyButton(page).click());
  await expect(whoCells(page)).toHaveText([long, hard]);
  expect(asked.at(-1)).toEqual({ agents: "true", limit: "100" });

  // Unticked but not applied: older entries and the export keep the filter applied.
  await agentsOnly(page).uncheck();
  await pressAndWait(page, () => page.getByRole("button", { name: "Show older entries" }).click());
  await expect(whoCells(page)).toHaveText([long, hard, "Dana Mocked via agent Survey agent"]);
  expect(asked.at(-1)).toEqual({ agents: "true", before: CURSOR, limit: "100" });
  const before = asked.length;
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await readFile(await (await downloading).path(), "utf8");
  expect(asked.slice(before)).toEqual([{ agents: "true", limit: "500" }, { agents: "true", before: CURSOR, limit: "500" }]);
  expect(file.split("\r\n").length, "the header, three entries and the end").toBe(5);
  expect(file).toContain(`,"${hard}","'${HARD_NAME}",Name changed,`);

  // It counts as a filter, together with a kind, and Clear resets both.
  await agentsOnly(page).check();
  await kindField(page).selectOption({ label: "Access tokens" });
  await pressAndWait(page, () => applyButton(page).click());
  expect(asked.at(-1)).toEqual({ group: "access_tokens", agents: "true", limit: "100" });
  await expect(page.locator(".activity-status")).toHaveText(NO_MATCH);
  await pressAndWait(page, () => clearButton(page).click());
  await expect(agentsOnly(page)).not.toBeChecked();
  await expect(rows(page)).toHaveCount(4);
  expect(asked.at(-1)).toEqual({ limit: "100" });
});

test("The page (23), by keyboard: the checkbox comes after Kind and before From, Space ticks it and Enter on Apply filters applies it", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "keyboard");
  const asked = await standIn(page);
  await openActivity(page, testInfo);
  await expect(rows(page)).toHaveCount(4);
  const order = await page.locator(".activity-fields").locator("select, input").evaluateAll((fields) => fields.map((field) => field.labels[0].textContent));
  expect(order).toEqual(["Person", "Kind", AGENTS_ONLY, "From", "To"]);
  await kindField(page).focus();
  // Safari's Tab passes over a checkbox unless the person's settings say otherwise, so WebKit shows Space and Enter
  // alone, and the order only as that of the page's elements, above. Chromium shows it with Tab.
  if (testInfo.project.name === "chromium") {
    await page.keyboard.press("Tab");
    await expect(agentsOnly(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("From", { exact: true })).toBeFocused();
  }
  await agentsOnly(page).focus();
  await expect(agentsOnly(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(agentsOnly(page)).toBeChecked();
  await applyButton(page).focus();
  await pressAndWait(page, () => page.keyboard.press("Enter"));
  await expect(rows(page)).toHaveCount(2);
  expect(asked.at(-1)).toEqual({ agents: "true", limit: "100" });
});

test("The page (23), a phone and a desktop: nothing wider than the screen, the checkbox beside its label and large enough to touch, axe and the shared classes", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "look");
  await standIn(page);
  await openActivity(page, testInfo);
  await expect(rows(page)).toHaveCount(4);
  expect(await fits(page), "no sideways scroll of the page").toBe(true);
  const box = await agentsOnly(page).boundingBox();
  const label = await page.getByText(AGENTS_ONLY, { exact: true }).boundingBox();
  const phone = testInfo.project.name === "webkit-iphone";
  expect([Math.round(box.width), Math.round(box.height)]).toEqual(phone ? [24, 24] : [20, 20]);
  expect(label.x, "the label is on the right of the box").toBeGreaterThanOrEqual(box.x + box.width);
  expect(Math.abs(label.y + label.height / 2 - (box.y + box.height / 2)), "on one line").toBeLessThan(3);
  if (phone) {
    expect(label.height, "the touch target").toBeGreaterThanOrEqual(44);
    for (const date of ["From", "To"]) expect((await page.getByLabel(date, { exact: true }).boundingBox()).height, date).toBeGreaterThanOrEqual(44);
  }
  await expectSharedClasses(page);
  await expectAccessible(page);
  await agentsOnly(page).check();
  await pressAndWait(page, () => applyButton(page).click());
  await expect(rows(page)).toHaveCount(2);
  expect(await fits(page), "nor with agents' entries alone").toBe(true);
  await expectAccessible(page);
});

test("The page (23), a desktop: the checkbox is in line with the Kind select, with Person's note shown and without it", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "On a phone the fields are stacked.");
  await signedIn(page, playwright, testInfo, "line");
  await standIn(page);
  const note = page.getByText("People could not be loaded, so only Everyone can be chosen.");
  const middle = async (field) => {
    const { y, height } = await field.boundingBox();
    return y + height / 2;
  };
  const apart = async () => Math.abs((await middle(agentsOnly(page))) - (await middle(kindField(page))));
  await openActivity(page, testInfo);
  await expect(page.getByLabel("Person", { exact: true }).locator("option")).not.toHaveCount(1);
  await expect(note).toHaveCount(0);
  expect(await apart(), "without the note").toBeLessThanOrEqual(3);
  await page.route((url) => url.pathname === "/api/v1/accounts", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await openActivity(page, testInfo);
  await expect(note).toBeVisible();
  expect(await apart(), "with the note").toBeLessThanOrEqual(3);
});

test("A token's own entries, made for real: created and revoked, as wording.md words them, under Access tokens; a person made them, so Agent actions only leaves them out", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await signedIn(page, playwright, testInfo, "real");
  const headers = { origin, ...APP };
  const { accountId } = await (await page.request.get(`${origin}/api/v1/session`, { headers: APP })).json();
  /** Posts and checks the status alone: no reply is given to an expectation. */
  const post = async (path, data) => {
    const reply = await page.request.post(origin + path, { headers, data: { accountId, ...data } });
    expect(reply.status(), path).toBe(200);
    return reply;
  };
  const agentAccess = async () => (await (await page.request.get(`${origin}/api/v1/settings`, { headers: APP })).json()).agentAccess;
  const save = async (enabled, maxDays) => post("/api/v1/settings/agent-access", { version: (await agentAccess()).version, enabled, maxDays });

  const was = await agentAccess();
  const tokenName = `Agent ${testInfo.project.name}`;
  let tokenId = null;
  try {
    await save(true, was.maxDays);
    const made = await post(TOKENS, { name: tokenName, kind: "read", projects: "all", expiresInDays: 1, currentPassword: PASSWORD });
    tokenId = (await made.json()).entry.id;
    await post(`${TOKENS}/revoke`, { tokenId });
    tokenId = null;
  } finally {
    if (tokenId !== null) await page.request.post(`${origin}${TOKENS}/revoke`, { headers, data: { accountId, tokenId } });
    await save(was.enabled, was.maxDays);
  }
  expect((await agentAccess()).enabled).toBe(was.enabled);

  await openActivity(page, testInfo);
  await page.getByLabel("Person", { exact: true }).selectOption({ label: `${admin.name} (${admin.email})` });
  await kindField(page).selectOption({ label: "Access tokens" });
  await pressAndWait(page, () => applyButton(page).click());
  await expect(rows(page)).toHaveCount(2);
  await expect(whoCells(page)).toHaveText([admin.name, admin.name]);
  await expect(page.locator(".activity-who svg")).toHaveCount(0);
  await expect(rows(page).locator(".activity-what")).toHaveText(["Access token revoked", "Access token created"]);
  const details = rows(page).locator(".activity-detail");
  await expect(details.nth(0)).toHaveText(`Account: ${admin.name} (${admin.email}). "${tokenName}".`);
  await expect(details.nth(1)).toHaveText(new RegExp(`^"${tokenName}", Read only\\. Projects: all of their projects\\. Expires \\d{1,2} [A-Z][a-z]+ \\d{4}, \\d{2}:\\d{2}:\\d{2}\\.$`));

  // The real read, asked for agents' entries: the checkbox alone counts as a filter.
  await pressAndWait(page, () => clearButton(page).click());
  await agentsOnly(page).check();
  await pressAndWait(page, () => applyButton(page).click());
  await expect(page.locator(".activity-status")).toHaveText(NO_MATCH);
});
