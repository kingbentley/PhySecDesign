import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { expectSettingsBackdrop } from "./backdrop-helpers.mjs";
import { countHandledReplies } from "./handled-replies.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { routeOnce } from "./route-once.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { askWithToken } from "./token-request.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// Settings' Agent access group (story 1.19, build 11; D-17, D-20; criterion 1, supporting 38), against the real
// built Worker on each project's second sign-in server (`signInServers(project)[1]`), which other files share.
//
// The file makes its own administrator through an invitation, as email.spec.mjs does, and keeps its session in
// one request context opened in `beforeAll`; every browser here takes the session's cookies from it. Whatever a
// test did, `afterEach` revokes the tokens it made, puts agent access back to off and 365 days, and the public
// address back; `afterAll` checks both. Other files may leave tokens on this server, and a lower maximum counts
// every token, so a line's counts are compared with the save's own reply, and this file's tokens are looked at
// for themselves. No token past a lower maximum can be made in real time, so those counts, a refusal the served
// app cannot be brought to give, and an MCP address (no such route yet) are answered by `page.route`.
//
// Every password here is generated at run time. A token is held in memory only, sent by `askWithToken`, outside
// Playwright, and never printed: nothing compares one with a matcher.

// No trace: a trace would hold the tokens the tests create, in the replies that give them, and CI uploads a failed test's trace.
test.use({ trace: "off" });

test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = `pw ${randomBytes(18).toString("base64url")}`;
const SETTINGS_PAGE = "/administration/settings";
const SETTINGS_READ = "/api/v1/settings";
const SAVE = "/api/v1/settings/agent-access";
const INSTALLATION_SAVE = "/api/v1/settings/installation";
const TOKENS = "/api/v1/account/access-tokens";
const DEFAULTS = { enabled: false, maxDays: 365 };

const SWITCH = "Let people create access tokens for AI agents";
const SWITCH_LINE = "Agents act for the person who made the token and can never do more than that person. On a private network, only agents running inside it can connect.";
const LIFETIME = "Longest lifetime of a token, in days";
const LIFETIME_HINT = "From 1 to 365.";
const LIFETIME_BOUNDS = "Enter a whole number of days from 1 to 365.";
const OFF_HEADING = "Turn off agent access?";
const OFF_TEXT = "Every token stops working at once. Tokens are kept: turning it on again brings back those that have not expired or been revoked.";
const LOWER_TEXT = "Tokens that would last longer are shortened, counted from the day they were made. Those already older stop working now. Raising it again does not bring back the time.";
const lowerHeading = (days) => `Shorten the longest lifetime to ${days}?`;
const STALE = "Not saved: these settings were changed by someone else since you opened them.";
const NO_ANSWER = "Not known whether this was saved: there was no answer. Reload to check before saving again.";
const NOTHING_CHANGED = "Nothing changed.";
const TURNED_ON = "Agent access changed from Off to On.";
const TURNED_OFF = "Agent access changed from On to Off.";
const lifetimeChanged = (from, to) => `Longest lifetime changed from ${from} to ${to}.`;
const COPY_FAILED = "Could not copy. Select the address and copy it yourself.";
const STANDARD_ONLY = "Only an administrator can open Administration.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "agentaccess");
const nameFor = (label, testInfo) => `Agent access ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const refusal = (code, extra = {}) => jsonReply({ error: { code, message: REFUSALS[code].message, ...extra } }, REFUSALS[code].status);
const isPath = (path) => (url) => new URL(url).pathname === path;

const section = (page) => page.getByRole("region", { name: "Settings", exact: true });
const form = (page, name) => page.getByRole("form", { name, exact: true });
const group = (page) => form(page, "Agent access");
const groupHeading = (page) => page.getByRole("heading", { name: "Agent access", exact: true, level: 3 });
const switchGroup = (page) => group(page).getByRole("group", { name: SWITCH, exact: true });
const choice = (page, name) => switchGroup(page).getByRole("radio", { name, exact: true });
const daysField = (page) => group(page).getByLabel(LIFETIME, { exact: true });
const saveButton = (page) => group(page).getByRole("button", { name: /^(Save|Saving…)$/ });
const reloadButton = (page) => group(page).getByRole("button", { name: "Reload", exact: true });
const statusOf = (page, name = "Agent access") => form(page, name).locator(".settings-status");
const addressField = (page, name) => group(page).getByRole("textbox", { name, exact: true });
const copyButton = (page, name) => group(page).getByRole("button", { name: `Copy address: ${name}`, exact: true });
const copyStatus = (page, index = 0) => group(page).locator(".settings-copy-status").nth(index);
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });
const invitationField = (page) => page.getByLabel("Invitations last", { exact: true });
const publicAddressField = (page) => page.getByLabel("Public address", { exact: true });

/** Whether an address field has focus with the whole of its address selected. */
const selected = (field) => field.evaluate((element) => element === document.activeElement && element.selectionStart === 0 && element.selectionEnd === element.value.length && element.value.length > 0);

/** This file's administrator: its request context (kept open), account id, email, name and the session's cookies. */
let owner = null;
/** The Installation group's values as this file found them. */
let installationAtStart = null;
/** The tokens a test made, `{ userId, tokenId }` each, to be revoked after it. */
let made = [];

/** The settings as the read answers them to this file's administrator. */
async function readSettings(origin) {
  const reply = await owner.api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
  expect(reply.status(), "the settings read").toBe(200);
  return reply.json();
}

/** Saves `groupKey` at `path` as this file's administrator with `values`, re-reading the group's version first. */
async function saveThroughApi(origin, groupKey, path, values) {
  const { version } = (await readSettings(origin))[groupKey];
  const reply = await owner.api.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, version, ...values } });
  expect(reply.status(), `the ${groupKey} group saved through the API`).toBe(200);
  return (await reply.json())[groupKey];
}
const saveAgentAccess = (origin, values) => saveThroughApi(origin, "agentAccess", SAVE, values);
const saveInstallation = (origin, publicAddress) =>
  saveThroughApi(origin, "installation", INSTALLATION_SAVE, { installationName: installationAtStart.installationName, publicAddress });

/** Accepts an invitation from SECOND as a new administrator; answers its open request context, account id, email, name and cookies. */
async function newAdministrator(playwright, origin, label, testInfo) {
  const [email, name] = [emailFor(label, testInfo), nameFor(label, testInfo)];
  const second = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await signInThroughApi({ request: second }, origin, SECOND);
    const { accountId } = await (await second.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invited = await second.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "administrator", projects: [] } });
    expect(invited.status(), "inviting an administrator").toBe(200);
    ({ link } = await invited.json());
  } finally {
    await second.dispose();
  }
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accepted = await api.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
    expect(accepted.status(), "accepting as an administrator").toBe(200);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { cookies } = await api.storageState();
    return { api, accountId, cookies, email, name };
  } catch (error) {
    await api.dispose();
    throw error;
  }
}

/** The list My account reads, as this file's administrator (`GET /api/v1/account/access-tokens`); it never holds a token. */
async function myTokens(origin) {
  const reply = await owner.api.get(`${origin}${TOKENS}`, { headers: APP });
  expect(reply.status(), "the access tokens read").toBe(200);
  return reply.json();
}

/** Makes a token of this file's administrator; answers its id and the token, which is never printed. */
async function makeToken(origin, name, expiresInDays) {
  const reply = await owner.api.post(`${origin}${TOKENS}`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, name, kind: "read", projects: "all", expiresInDays, currentPassword: PASSWORD },
  });
  expect(reply.status(), "creating a token").toBe(200);
  const { token, entry } = await reply.json();
  made.push({ userId: owner.accountId, tokenId: entry.id });
  return { id: entry.id, token };
}

/** Opens Settings as this file's administrator, or with `cookies`, and waits for the group. */
async function openSettings(page, origin, cookies = owner.cookies) {
  await page.context().addCookies(cookies);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(page.getByRole("heading", { name: "Settings", exact: true, level: 2 })).toBeVisible();
  await expect(groupHeading(page)).toBeVisible();
}

/** Every agent-access save the page sends from now on: its body. */
function watchSaves(page) {
  const seen = [];
  page.on("request", (request) => { if (request.method() === "POST" && isPath(SAVE)(request.url())) seen.push(request.postDataJSON()); });
  return seen;
}

/** Presses `button` and answers the save's reply, as JSON. */
async function savedBy(page, button) {
  const answered = page.waitForResponse((response) => response.request().method() === "POST" && isPath(SAVE)(response.url()));
  await button.click();
  const reply = await answered;
  expect(reply.status(), "the agent-access save").toBe(200);
  return reply.json();
}

/** Holds the reply to the page's next `method` request on `path`, once the server has answered it: `answered`, then `release`. */
async function holdNext(page, path, method) {
  let arrived;
  let release;
  const answered = new Promise((resolve) => { arrived = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  let holding = true;
  await page.route(isPath(path), async (route) => {
    if (!holding || route.request().method() !== method) return route.fallback();
    holding = false;
    const response = await route.fetch();
    arrived();
    await held;
    return route.fulfill({ response });
  });
  return { answered, release };
}

/** Saves `address` as the public address, on the page, and waits for its line. */
async function saveAddress(page, address) {
  await publicAddressField(page).fill(address);
  await form(page, "Installation").getByRole("button", { name: "Save", exact: true }).click();
  await expect(statusOf(page, "Installation")).toContainText(` to ${address}.`);
}

/** The next save on `path` gets no answer. */
const loseNext = (page, path) => routeOnce(page, isPath(path), (route) => route.abort("connectionreset"));

/** The counts' sentences for a save's reply (wording.md), written here apart from the page's own. */
function countsLine({ shortened, expired }) {
  const lines = [];
  if (shortened > 0) lines.push(shortened === 1 ? "1 token now expires sooner." : `${shortened} tokens now expire sooner.`);
  if (expired > 0) lines.push(expired === 1 ? "1 token expired." : `${expired} tokens expired.`);
  return lines.map((sentence) => ` ${sentence}`).join("");
}

/** Keep, then Escape: each closes the question `heading`, sends nothing, keeps what was entered and gives focus back to Save. */
async function keepTwice(page, heading, keepLabel, saves, entered) {
  const sentBefore = saves.length;
  for (const keep of [() => dialog(page, heading).getByRole("button", { name: keepLabel, exact: true }).click(), () => page.keyboard.press("Escape")]) {
    await saveButton(page).click();
    await expect(dialog(page, heading)).toBeVisible();
    await expect(dialog(page, heading).getByRole("button", { name: keepLabel, exact: true })).toBeFocused();
    await keep();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(saveButton(page)).toBeFocused();
    await entered();
  }
  expect(saves, "nothing sent by Keep or Escape").toHaveLength(sentBefore);
  await expect(statusOf(page)).toHaveText("");
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await setUpSecondServer(request, server(testInfo));
  } finally {
    await request.dispose();
  }
  owner = await newAdministrator(playwright, origin, "owner", testInfo);
  const settings = await readSettings(origin);
  expect(settings.agentAccess, "agent access at the start of this file").toMatchObject(DEFAULTS);
  installationAtStart = settings.installation;
});

test.afterEach(async ({}, testInfo) => {
  if (installationAtStart === null) return;
  const { origin } = server(testInfo);
  const ending = made;
  made = [];
  // Other files share this server: each step runs whatever became of those before it, and every failure is reported.
  const failures = [];
  const attempt = async (step) => { try { await step(); } catch (error) { failures.push(error); } };
  for (const { userId, tokenId } of ending) {
    await attempt(async () => {
      const reply = await owner.api.post(`${origin}/api/v1/accounts/tokens/revoke`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, userId, tokenId } });
      expect(reply.status(), "revoking a token this test made").toBe(200);
    });
  }
  await attempt(() => saveAgentAccess(origin, DEFAULTS));
  await attempt(() => saveInstallation(origin, installationAtStart.publicAddress));
  if (failures.length > 0) throw new AggregateError(failures, failures.map((error) => error.message).join("\n"));
});

// The guard at the end, as a hook: it runs after a failed test too.
test.afterAll(async ({}, testInfo) => {
  try {
    if (installationAtStart === null) return;
    const { origin } = server(testInfo);
    const { agentAccess, installation } = await readSettings(origin);
    expect(agentAccess, "agent access at the end of this file").toMatchObject(DEFAULTS);
    const { installationName, publicAddress } = installationAtStart;
    expect(installation, "the Installation group at the end of this file").toMatchObject({ installationName, publicAddress });
    expect((await myTokens(origin)).tokens.filter((token) => token.state === "active"), "this file's active tokens at its end").toHaveLength(0);
  } finally {
    await owner?.api.dispose();
    owner = null;
    installationAtStart = null;
  }
});

test("A new installation (criterion 1): the group is last, Off and 365 days, with its line, its hint and the API address alone; keyboard order; phone targets; axe; shared classes", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openSettings(page, origin);
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText(["Installation", "Sign-in", "Email", "Maps", "Agent access"]);
  await expect(switchGroup(page)).toHaveAccessibleDescription(SWITCH_LINE);
  await expect(switchGroup(page).getByRole("radio")).toHaveCount(2);
  await expect(switchGroup(page).locator("label")).toHaveText(["On", "Off"]);
  await expect(choice(page, "Off")).toBeChecked();
  await expect(choice(page, "On")).not.toBeChecked();
  for (const name of ["On", "Off"]) await expect(choice(page, name)).toHaveClass(/\bui-focus-ring\b/);
  await expect(daysField(page)).toHaveValue("365");
  await expect(daysField(page)).toHaveAccessibleDescription(LIFETIME_HINT);
  await expect(daysField(page)).toHaveAttribute("inputmode", "numeric");
  // The addresses (D-20): the API's, read only, made from the public address; no MCP endpoint yet.
  await expect(addressField(page, "API address")).toHaveValue(`${installationAtStart.publicAddress}/api/v1/`);
  await expect(addressField(page, "API address")).toHaveAttribute("readonly", "");
  await expect(group(page).getByText("MCP endpoint address")).toHaveCount(0);
  await expect(group(page).getByRole("button", { name: /^Copy address/ })).toHaveCount(1);
  await expect(statusOf(page)).toHaveText("");
  // A person's tokens are never shown here.
  await expect(group(page).getByRole("table")).toHaveCount(0);

  if (testInfo.project.name === "chromium") {
    await expectSharedClasses(page);
    // One stop for the pair, then the days, the address, its Copy, and Save.
    await choice(page, "Off").focus();
    for (const next of [daysField(page), addressField(page, "API address"), copyButton(page, "API address"), saveButton(page)]) {
      await page.keyboard.press("Tab");
      await expect(next).toBeFocused();
    }
  } else {
    for (const name of ["On", "Off"]) {
      const box = await switchGroup(page).locator("label").filter({ hasText: new RegExp(`^${name}$`) }).boundingBox();
      expect(box.height, `the height of the choice ${name}`).toBeGreaterThanOrEqual(44);
      expect(box.width, `the width of the choice ${name}`).toBeGreaterThanOrEqual(44);
    }
    for (const control of [daysField(page), addressField(page, "API address"), copyButton(page, "API address"), saveButton(page)]) {
      expect((await control.boundingBox()).height, "a control's height on a phone").toBeGreaterThanOrEqual(44);
    }
  }
  await expectAccessible(page, ".settings");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);
});

test("Turn on (criterion 1): saved at once, without a question; the route My account reads then answers agent access on, and a token can be made; saved again, nothing changed", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const before = (await readSettings(origin)).agentAccess;
  expect((await myTokens(origin)).enabled, "My account's read before").toBe(false);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await choice(page, "On").check();
  await savedBy(page, saveButton(page));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON}`);
  expect(saves).toEqual([{ accountId: owner.accountId, version: before.version, enabled: true, maxDays: 365 }]);
  await expect(choice(page, "On")).toBeChecked();
  expect((await readSettings(origin)).agentAccess).toMatchObject({ version: before.version + 1, enabled: true, maxDays: 365 });

  // What My account offers Create by (its section is build 10's).
  expect((await myTokens(origin)).enabled, "My account's read after").toBe(true);
  const { token } = await makeToken(origin, "Made after turning on", 90);
  expect(await askWithToken(origin, token)).toEqual({ status: 200, code: null });

  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(NOTHING_CHANGED);
  expect(saves).toHaveLength(2);
  expect(saves[1].version).toBe(before.version + 1);
});

test("Turn off: it asks first; Keep it on and Escape send nothing and keep Off entered; confirmed, it is saved and every token stops; turned on again, without a question, the token works again", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
  const { token } = await makeToken(origin, "Stopped and started", 90);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await choice(page, "Off").check();
  await keepTwice(page, OFF_HEADING, "Keep it on", saves, () => expect(choice(page, "Off")).toBeChecked());
  expect(await askWithToken(origin, token)).toEqual({ status: 200, code: null });

  await saveButton(page).click();
  const question = dialog(page, OFF_HEADING);
  await expect(question).toHaveAccessibleDescription(OFF_TEXT);
  await expect(question.locator("p")).toHaveText([OFF_TEXT]);
  await expect(question.getByRole("button")).toHaveText(["Turn off agent access", "Keep it on"]);
  await expectSettingsBackdrop(page, question);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { except: [".settings-dialog"] });
  await expectAccessible(page);
  await savedBy(page, question.getByRole("button", { name: "Turn off agent access", exact: true }));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_OFF}`);
  await expect(saveButton(page)).toBeFocused();
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ enabled: false, maxDays: 365 });
  expect(await askWithToken(origin, token)).toEqual({ status: 403, code: "agent_access_off" });

  await choice(page, "On").check();
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON}`);
  expect(await askWithToken(origin, token)).toEqual({ status: 200, code: null });
});

test("Settings, then My account (criteria 1 and 20): once agent access is turned on here, My account offers Create token; once it is turned off, it does not and says so", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const tokens = page.getByTestId("access-tokens");
  const create = tokens.getByRole("button", { name: "Create token", exact: true });
  const showMyAccount = async () => {
    await page.locator(".account-trigger").click();
    await page.getByRole("button", { name: "My account" }).click();
    await expect(tokens.getByRole("heading", { name: "Access tokens" })).toBeVisible();
    await expect(tokens).not.toHaveAttribute("aria-busy", "true");
  };
  await openSettings(page, origin);
  await choice(page, "On").check();
  await savedBy(page, saveButton(page));
  await showMyAccount();
  await expect(create).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tokens).toHaveCount(0);
  await choice(page, "Off").check();
  await saveButton(page).click();
  await savedBy(page, dialog(page, OFF_HEADING).getByRole("button", { name: "Turn off agent access", exact: true }));
  await showMyAccount();
  await expect(tokens.getByText("Agent access is turned off for this installation.")).toBeVisible();
  await expect(create).toHaveCount(0);
});

test("365 to 30 with tokens (supporting 38): it asks first; Keep 365 days and Escape send nothing; confirmed, the line counts what the save answered, and the longer tokens alone are shortened; 30 to 365 asks nothing and lengthens none", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
  const long = [await makeToken(origin, "A year", 365), await makeToken(origin, "Ninety days", 90)];
  const short = await makeToken(origin, "Ten days", 10);
  const entryOf = async ({ id }) => (await myTokens(origin)).tokens.find((entry) => entry.id === id);
  const lifeOf = (entry) => (Date.parse(entry.expiresAt) - Date.parse(entry.createdAt)) / 86_400_000;
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await daysField(page).fill("30");
  await keepTwice(page, lowerHeading("30 days"), "Keep 365 days", saves, () => expect(daysField(page)).toHaveValue("30"));

  await saveButton(page).click();
  const question = dialog(page, lowerHeading("30 days"));
  await expect(question).toHaveAccessibleDescription(LOWER_TEXT);
  await expect(question.locator("p")).toHaveText([LOWER_TEXT]);
  await expect(question.getByRole("button")).toHaveText(["Shorten it", "Keep 365 days"]);
  await expectAccessible(page);
  const lowered = await savedBy(page, question.getByRole("button", { name: "Shorten it", exact: true }));
  expect(lowered.shortened, "at least the two longer tokens of this test").toBeGreaterThanOrEqual(2);
  await expect(statusOf(page)).toHaveText(`Saved. ${lifetimeChanged("365 days", "30 days")}${countsLine(lowered)}`);
  await expect(saveButton(page)).toBeFocused();
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ enabled: true, maxDays: 30 });
  for (const token of long) {
    const entry = await entryOf(token);
    expect(entry).toMatchObject({ state: "active", expiryLowered: true });
    expect(lifeOf(entry), "counted from the day it was made").toBe(30);
  }
  expect(await entryOf(short)).toMatchObject({ state: "active", expiryLowered: false });

  // Raising saves at once, and gives no time back. Spaces around the number are allowed.
  await daysField(page).fill(" 365 ");
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(`Saved. ${lifetimeChanged("30 days", "365 days")}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(daysField(page)).toHaveValue("365");
  expect(saves[1]).toMatchObject({ maxDays: 365 });
  for (const token of long) expect(lifeOf(await entryOf(token)), "still shortened").toBe(30);
});

test("Off and lower together: one question, the turning-off one, with both texts; confirmed, one save and both changes in the line", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
  const { id } = await makeToken(origin, "Shortened while off", 90);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await choice(page, "Off").check();
  await daysField(page).fill("1");
  await saveButton(page).click();
  const question = dialog(page, OFF_HEADING);
  await expect(question).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(question.locator("p")).toHaveText([OFF_TEXT, LOWER_TEXT]);
  await expect(question).toHaveAccessibleDescription(`${OFF_TEXT} ${LOWER_TEXT}`);
  await expect(question.getByRole("button")).toHaveText(["Turn off agent access", "Keep it on"]);
  const gap = await question.locator("p").evaluateAll(([first, second]) => second.getBoundingClientRect().top - first.getBoundingClientRect().bottom);
  expect(gap, "the two texts are apart").toBeGreaterThanOrEqual(8);
  await expectAccessible(page);
  const saved = await savedBy(page, question.getByRole("button", { name: "Turn off agent access", exact: true }));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_OFF} ${lifetimeChanged("365 days", "1 day")}${countsLine(saved)}`);
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ enabled: false, maxDays: 1 });
  expect((await myTokens(origin)).tokens.find((entry) => entry.id === id)).toMatchObject({ expiryLowered: true });
});

test("Lower while agent access is off, and while it is being turned on: each asks about the lifetime, since tokens are shortened then too; raised and turned on together, nothing is asked", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await daysField(page).fill("200");
  await saveButton(page).click();
  await savedBy(page, dialog(page, lowerHeading("200 days")).getByRole("button", { name: "Shorten it", exact: true }));
  await expect(statusOf(page)).toContainText(`Saved. ${lifetimeChanged("365 days", "200 days")}`);
  await choice(page, "On").check();
  await daysField(page).fill("1");
  await saveButton(page).click();
  await expect(dialog(page, lowerHeading("1 day")).getByRole("button")).toHaveText(["Shorten it", "Keep 200 days"]);
  await savedBy(page, dialog(page, lowerHeading("1 day")).getByRole("button", { name: "Shorten it", exact: true }));
  await expect(statusOf(page)).toContainText(`Saved. ${TURNED_ON} ${lifetimeChanged("200 days", "1 day")}`);
  expect(saves.map(({ enabled, maxDays }) => [enabled, maxDays])).toEqual([[false, 200], [true, 1]]);

  await saveAgentAccess(origin, { enabled: false, maxDays: 1 });
  await page.reload();
  await expect(daysField(page)).toHaveValue("1");
  await choice(page, "On").check();
  await daysField(page).fill("2");
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON} ${lifetimeChanged("1 day", "2 days")}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("The counts in the saved line (stand-in replies): sooner first, then expired, singular for one, neither at nought", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { agentAccess: stored } = await readSettings(origin);
  const answers = [
    { from: 365, to: 30, shortened: 2, expired: 1, line: " 2 tokens now expire sooner. 1 token expired." },
    { from: 30, to: 20, shortened: 1, expired: 3, line: " 1 token now expires sooner. 3 tokens expired." },
    { from: 20, to: 10, shortened: 0, expired: 2, line: " 2 tokens expired." },
    { from: 10, to: 5, shortened: 0, expired: 0, line: "" },
  ];
  let answering = null;
  await page.route(isPath(SAVE), (route) => {
    const { from, to, shortened, expired } = answering;
    return route.fulfill(jsonReply({
      agentAccess: { ...stored, version: route.request().postDataJSON().version + 1, maxDays: to },
      changes: [{ setting: "agent_access_max_days", from, to }], shortened, expired,
    }));
  });
  await openSettings(page, origin);
  for (const answer of answers) {
    answering = answer;
    const { from, to, line } = answer;
    await daysField(page).fill(String(to));
    await saveButton(page).click();
    await savedBy(page, page.getByRole("button", { name: "Shorten it", exact: true }));
    await expect(statusOf(page)).toHaveText(`Saved. ${lifetimeChanged(`${from} days`, `${to} days`)}${line}`);
  }
});

test("0, 366, -5, spaces only, ten, 1.5 and empty days: the field's line, focus on the field, no question though Off is entered, and nothing sent; axe; a server's refusal of the days reads the same", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await choice(page, "Off").check();
  // Marked for assistive technology alone: the lines below are the page's own, as the form is still submitted.
  await expect(daysField(page)).toHaveAttribute("required", "");
  const line = group(page).getByText(LIFETIME_BOUNDS, { exact: true });
  for (const entered of ["0", "366", "-5", "   ", "ten", "1.5", ""]) {
    await daysField(page).fill(entered);
    await expect(line).toHaveCount(0);
    await saveButton(page).click();
    await expect(line).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(daysField(page)).toHaveAttribute("aria-invalid", "true");
    await expect(daysField(page)).toHaveAccessibleDescription(`${LIFETIME_HINT} ${LIFETIME_BOUNDS}`);
    await expect(daysField(page)).toBeFocused();
    await expect(daysField(page)).toHaveValue(entered);
    await expect(statusOf(page)).toHaveText("");
  }
  await expectAccessible(page, ".settings");
  expect(saves).toEqual([]);

  await page.route(isPath(SAVE), (route) => route.fulfill(refusal("invalid_input", { field: "maxDays" })));
  await choice(page, "On").check();
  await daysField(page).fill("365");
  await saveButton(page).click();
  await expect(line).toBeVisible();
  await expect(daysField(page)).toBeFocused();
  expect(saves).toHaveLength(1);
});

test("Stale: another session saves first; the confirmed save reads Not saved with Reload and keeps what was entered; Reload shows the stored values, focus on the heading, another group's entry kept; the next save uses the version read", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await invitationField(page).fill("12");
  const { version } = await saveAgentAccess(origin, { enabled: true, maxDays: 100 });
  await choice(page, "Off").check();
  await daysField(page).fill("50");
  await saveButton(page).click();
  await dialog(page, OFF_HEADING).getByRole("button", { name: "Turn off agent access", exact: true }).click();
  await expect(statusOf(page)).toHaveText(STALE);
  await expect(choice(page, "Off")).toBeChecked();
  await expect(daysField(page)).toHaveValue("50");
  await expectAccessible(page, ".settings");
  await reloadButton(page).click();
  await expect(daysField(page)).toHaveValue("100");
  await expect(choice(page, "On")).toBeChecked();
  await expect(groupHeading(page)).toBeFocused();
  await expect(statusOf(page)).toHaveText("");
  await expect(reloadButton(page)).toHaveCount(0);
  await expect(invitationField(page)).toHaveValue("12");
  await daysField(page).fill("101");
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(`Saved. ${lifetimeChanged("100 days", "101 days")}`);
  expect(saves).toHaveLength(2);
  expect(saves[1].version).toBe(version);
});

test("No answer, and a public address that is not https: (stand-in replies): not known whether it was saved, with Reload, the entry kept; then Not saved and the refusal's own text", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const answers = [
    (route) => route.abort("connectionreset"),
    (route) => route.fulfill(refusal("internal_error")),
    (route) => route.fulfill(refusal("agent_access_needs_https")),
  ];
  await page.route(isPath(SAVE), (route) => answers.shift()(route));
  await openSettings(page, origin);
  for (const left of [2, 1]) {
    await choice(page, "On").check();
    await saveButton(page).click();
    await expect.poll(() => answers.length).toBe(left);
    await expect(statusOf(page)).toHaveText(NO_ANSWER);
    await expect(choice(page, "On")).toBeChecked();
    await reloadButton(page).click();
    await expect(choice(page, "Off")).toBeChecked();
    await expect(groupHeading(page)).toBeFocused();
    await expect(statusOf(page)).toHaveText("");
  }
  await choice(page, "On").check();
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText("Not saved: Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed.");
  await expect(reloadButton(page)).toHaveCount(0);
  await expect(choice(page, "On")).toBeChecked();
});

test("Demoted meanwhile: the save is refused, reads Not saved with the refusal's text and changes nothing, and the session read takes Administration from the menu", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAdministrator(playwright, origin, "demoted", testInfo);
  try {
    await openSettings(page, origin, person.cookies);
    const { accounts } = await (await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { version } = accounts.find((account) => account.id === person.accountId);
    const demoted = await owner.api.post(`${origin}/api/v1/accounts/role`, {
      headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.accountId, version, role: "standard" },
    });
    expect(demoted.status(), "the demotion").toBe(200);
    await choice(page, "On").check();
    const sessionRead = page.waitForResponse((response) => isPath("/api/v1/session")(response.url()));
    await saveButton(page).click();
    await expect(statusOf(page)).toHaveText(`Not saved: ${REFUSALS.administrator_only.message}`);
    await sessionRead;
    await expect(choice(page, "On")).toBeChecked();
    await page.locator(".account-trigger").click();
    await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
    await expect(page.locator(".account-panel").getByText("Administration", { exact: true })).toHaveCount(0);
    expect((await readSettings(origin)).agentAccess).toMatchObject(DEFAULTS);
  } finally {
    await person.api.dispose();
  }
});

test("Both addresses (stand-in reply, D-20): each read only and selected on focus, with a Copy of its own name and its own status; copied, then could not copy, which selects the address; axe; shared classes", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const stored = await readSettings(origin);
  const addresses = { "API address": stored.agentAccess.apiAddress, "MCP endpoint address": `${installationAtStart.publicAddress}/mcp` };
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply({ ...stored, agentAccess: { ...stored.agentAccess, mcpAddress: addresses["MCP endpoint address"] } })));
  // The clipboard as the page sees it: what is written is kept, or the write fails while `failing`.
  await page.addInitScript(() => {
    window.__copying = { failing: false, written: [] };
    const writeText = async (text) => {
      if (window.__copying.failing) throw new Error("denied");
      window.__copying.written.push(text);
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  });
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await expect(group(page).getByRole("button", { name: /^Copy address/ })).toHaveText(["Copy address", "Copy address"]);
  const names = Object.keys(addresses);
  for (const [index, name] of names.entries()) {
    const field = addressField(page, name);
    await expect(field).toHaveValue(addresses[name]);
    await expect(field).toHaveAttribute("readonly", "");
    await field.click();
    expect(await selected(field), `${name} is selected by a click`).toBe(true);
    await daysField(page).focus();
    await field.focus();
    expect(await selected(field), `${name} is selected on focus`).toBe(true);
    await expect(copyStatus(page, index)).toHaveText("");
    await copyButton(page, name).click();
    await expect(copyStatus(page, index)).toHaveText("Copied.");
    // The other's status is its own.
    if (index === 0) await expect(copyStatus(page, 1)).toHaveText("");
  }
  expect(await page.evaluate(() => window.__copying.written)).toEqual(Object.values(addresses));
  await page.evaluate(() => { window.__copying.failing = true; });
  await copyButton(page, names[1]).click();
  await expect(copyStatus(page, 1)).toHaveText(COPY_FAILED);
  expect(await selected(addressField(page, names[1])), "the address that could not be copied is selected").toBe(true);
  await expect(copyStatus(page, 0)).toHaveText("Copied.");
  // No clipboard at all fails in the same way.
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
  await copyButton(page, names[0]).click();
  await expect(copyStatus(page, 0)).toHaveText(COPY_FAILED);
  expect(await selected(addressField(page, names[0])), "the address with no clipboard is selected").toBe(true);
  // Copying saves nothing.
  expect(saves).toEqual([]);
  await expect(statusOf(page)).toHaveText("");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, ".settings");
});

test("A changed public address: after its Installation save the group shows the new address, while its unsaved entry, version and saved line stay, and Copied goes; its next save is saved", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const changed = `https://agents-${testInfo.project.name}.example.com`;
  const saves = watchSaves(page);
  await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } }); });
  await openSettings(page, origin);
  await choice(page, "On").check();
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON}`);
  await daysField(page).fill("300");
  await copyButton(page, "API address").click();
  await expect(copyStatus(page)).toHaveText("Copied.");

  await publicAddressField(page).fill(changed);
  await form(page, "Installation").getByRole("button", { name: "Save", exact: true }).click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Public address changed from ${installationAtStart.publicAddress} to ${changed}.`);
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
  await expect(copyStatus(page), "what was copied is not the address shown now").toHaveText("");
  await expect(daysField(page)).toHaveValue("300");
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON}`);

  await saveButton(page).click();
  await savedBy(page, dialog(page, lowerHeading("300 days")).getByRole("button", { name: "Shorten it", exact: true }));
  await expect(statusOf(page)).toContainText(`Saved. ${lifetimeChanged("365 days", "300 days")}`);
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
  expect(saves[1].version).toBe(saves[0].version + 1);
});

test("Late answers: a read of the addresses, and an agent-access save's reply, each made before a later Installation save changed the address and answered after it, do not bring the older address back; a later save of the name alone does not drop the read", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const addressOf = (label) => `https://agents-${label}-${testInfo.project.name}.example.com`;
  const replies = await countHandledReplies(page, SETTINGS_READ);
  await openSettings(page, origin);
  // A later Installation save that leaves the address alone does not make the address's own read an older answer.
  const readThenRenamed = await holdNext(page, SETTINGS_READ, "GET");
  await saveAddress(page, addressOf("renamed"));
  await readThenRenamed.answered;
  await page.getByLabel("Installation name", { exact: true }).fill(`${installationAtStart.installationName} renamed`);
  await form(page, "Installation").getByRole("button", { name: "Save", exact: true }).click();
  await expect(statusOf(page, "Installation")).toContainText("Installation name changed from ");
  readThenRenamed.release();
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("renamed")}/api/v1/`);

  // The read that follows the first address's save is held until the second address is shown.
  const read = await holdNext(page, SETTINGS_READ, "GET");
  await saveAddress(page, addressOf("one"));
  await read.answered;
  await saveAddress(page, addressOf("two"));
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("two")}/api/v1/`);
  const before = await replies.handled();
  read.release();
  await replies.atLeast(before + 1);
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("two")}/api/v1/`);

  // An agent-access save answered with the second address is held until the third is shown.
  const save = await holdNext(page, SAVE, "POST");
  await choice(page, "On").check();
  await saveButton(page).click();
  await save.answered;
  await saveAddress(page, addressOf("three"));
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("three")}/api/v1/`);
  save.release();
  await expect(statusOf(page)).toHaveText(`Saved. ${TURNED_ON}`);
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("three")}/api/v1/`);
});

test("Late answers to a Reload of the group: read before the public address changed on this page and answered after it, it does not bring the older address back", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const changed = `https://agents-reload-${testInfo.project.name}.example.com`;
  const replies = await countHandledReplies(page, SETTINGS_READ);
  await openSettings(page, origin);
  await loseNext(page, SAVE);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(NO_ANSWER);
  const read = await holdNext(page, SETTINGS_READ, "GET");
  await reloadButton(page).click();
  await read.answered;
  await saveAddress(page, changed);
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
  const before = await replies.handled();
  read.release();
  await replies.atLeast(before + 1);
  // The Reload is done: its line is gone and focus is on the heading.
  await expect(groupHeading(page)).toBeFocused();
  await expect(statusOf(page)).toHaveText("");
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
});

test("Late answers to the read after the session-ended dialog: read before the public address changed on this page and answered after it, it does not bring the older address back", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const changed = `https://agents-merge-${testInfo.project.name}.example.com`;
  const person = await newAdministrator(playwright, origin, "merge", testInfo);
  await person.api.dispose();
  const replies = await countHandledReplies(page, SETTINGS_READ);
  await openSettings(page, origin, person.cookies);
  // Another session lowers the lifetime, which this read will show; then this person's sessions end.
  await saveAgentAccess(origin, { enabled: false, maxDays: 200 });
  const ended = await owner.api.post(`${origin}/api/v1/accounts/sign-out`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.accountId } });
  expect(ended.status(), "ending the person's sessions").toBe(200);

  const read = await holdNext(page, SETTINGS_READ, "GET");
  await saveButton(page).click();
  const ask = dialog(page, "Your session has ended");
  await expect(ask).toBeVisible();
  await ask.getByLabel("Email").fill(person.email);
  await ask.getByLabel("Password").fill(PASSWORD);
  await ask.getByRole("button", { name: "Sign in" }).click();
  await expect(ask).toHaveCount(0);
  await read.answered;
  await saveAddress(page, changed);
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
  const before = await replies.handled();
  read.release();
  await replies.atLeast(before + 1);
  // The read was used: the group takes its days.
  await expect(daysField(page)).toHaveValue("200");
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
});

test("The read after a changed public address refused (stand-in reply): no address field is left, neither the older address nor its Copy; a Reload that answers brings the new address", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const changed = `https://agents-unread-${testInfo.project.name}.example.com`;
  await openSettings(page, origin);
  await expect(addressField(page, "API address")).toHaveCount(1);
  const refused = await routeOnce(page, isPath(SETTINGS_READ), (route) => route.fulfill(refusal("internal_error")));
  await saveAddress(page, changed);
  await expect.poll(refused.used, { message: "the read after the save" }).toBe(true);
  await expect(addressField(page, "API address")).toHaveCount(0);
  await expect(group(page).getByRole("button", { name: /^Copy address/ })).toHaveCount(0);
  await loseNext(page, SAVE);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(NO_ANSWER);
  await reloadButton(page).click();
  await expect(addressField(page, "API address")).toHaveValue(`${changed}/api/v1/`);
});

test("A public address changed by another session: this group's next save shows the new address, and changed again, a Reload shows the newest", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const addressOf = (label) => `https://agents-${label}-${testInfo.project.name}.example.com`;
  await openSettings(page, origin);
  await saveInstallation(origin, addressOf("elsewhere"));
  await savedBy(page, saveButton(page));
  await expect(statusOf(page)).toHaveText(NOTHING_CHANGED);
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("elsewhere")}/api/v1/`);
  await saveInstallation(origin, addressOf("newest"));
  await loseNext(page, SAVE);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(NO_ANSWER);
  await reloadButton(page).click();
  await expect(addressField(page, "API address")).toHaveValue(`${addressOf("newest")}/api/v1/`);
});

test("Copy and a changed address: Copied does not come back when the address is changed and changed back, and a copy refused after the address changed takes no focus and shows no line", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const changed = `https://agents-copied-${testInfo.project.name}.example.com`;
  // The first write is done at once; the second waits for the test to refuse it.
  await page.addInitScript(() => {
    let calls = 0;
    window.__refuseCopy = null;
    const writeText = () => {
      calls += 1;
      return calls === 1 ? Promise.resolve() : new Promise((_, reject) => { window.__refuseCopy = () => reject(new Error("denied")); });
    };
    Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true, value: { writeText } });
  });
  /** Another session changes the address; this group's save, with nothing changed, shows it. */
  const changeElsewhere = async (address) => {
    await saveInstallation(origin, address);
    await savedBy(page, saveButton(page));
    await expect(addressField(page, "API address")).toHaveValue(`${address}/api/v1/`);
  };
  await openSettings(page, origin);
  await copyButton(page, "API address").click();
  await expect(copyStatus(page)).toHaveText("Copied.");
  await changeElsewhere(changed);
  await expect(copyStatus(page)).toHaveText("");
  await changeElsewhere(installationAtStart.publicAddress);
  await expect(copyStatus(page), "copied two addresses ago").toHaveText("");

  await copyButton(page, "API address").click();
  await expect.poll(() => page.evaluate(() => typeof window.__refuseCopy === "function"), { message: "the copy is waiting" }).toBe(true);
  await changeElsewhere(changed);
  await daysField(page).focus();
  await page.evaluate(() => window.__refuseCopy());
  await page.waitForTimeout(300);
  await expect(daysField(page)).toBeFocused();
  await expect(copyStatus(page)).toHaveText("");
});

test("Copy result order: a copy whose result comes after a later press's is dropped, so the line shows the last press's result", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Before any page script runs: the first write waits for the test, every later one is refused at once.
  await page.addInitScript(() => {
    let calls = 0;
    window.__releaseFirstCopy = null;
    const writeText = () => {
      calls += 1;
      if (calls === 1) return new Promise((resolve) => { window.__releaseFirstCopy = resolve; });
      return Promise.reject(new Error("denied"));
    };
    Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true, value: { writeText } });
  });
  await openSettings(page, origin);
  await copyButton(page, "API address").click();
  await expect.poll(() => page.evaluate(() => typeof window.__releaseFirstCopy === "function"), { message: "the first copy is waiting" }).toBe(true);
  await copyButton(page, "API address").click();
  await expect(copyStatus(page)).toHaveText(COPY_FAILED);
  await page.evaluate(() => window.__releaseFirstCopy());
  await page.waitForTimeout(300);
  await expect(copyStatus(page)).toHaveText(COPY_FAILED);
});

test("Copy with no clipboard API (a plain-http install): Copy address says how to copy by hand and selects the address in the same click, and pressing it twice renders the status once, never emptied between", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, "clipboard", { value: undefined, configurable: true }); });
  await openSettings(page, origin);
  expect(await page.evaluate(() => navigator.clipboard), "no clipboard API").toBeUndefined();
  const field = addressField(page, "API address");
  await copyButton(page, "API address").click();
  await expect(copyStatus(page)).toHaveText(COPY_FAILED);
  expect(await selected(field), "the address is selected").toBe(true);
  // The second press: the status line is never seen empty, so the line is not announced a second time.
  await copyStatus(page).evaluate((element) => {
    window.__statusTexts = [];
    new MutationObserver(() => window.__statusTexts.push(element.textContent)).observe(element, { childList: true, characterData: true, subtree: true });
  });
  await copyButton(page, "API address").click();
  await expect(field).toBeFocused();
  expect(await selected(field), "the address is selected again").toBe(true);
  await expect(copyStatus(page)).toHaveText(COPY_FAILED);
  expect(await page.evaluate(() => window.__statusTexts), "no emptied status between the two presses").not.toContain("");
});

test("Enter in the read-only address submits nothing: an unsaved entry is not sent, and no question opens", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await choice(page, "On").check();
  const enter = async () => {
    await addressField(page, "API address").focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect(saves, "nothing sent by Enter").toHaveLength(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(statusOf(page)).toHaveText("");
  };
  await enter();
  // With a lower lifetime entered too, which Save asks about.
  await daysField(page).fill("30");
  await enter();
  await expect(choice(page, "On")).toBeChecked();
  await expect(daysField(page)).toHaveValue("30");
});

test("The question open when another group's Reload is answered administrators only (stand-in reply): with a lifetime entered, the settings and the question stay (SCRUM-274)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saves = watchSaves(page);
  await openSettings(page, origin);
  await loseNext(page, INSTALLATION_SAVE);
  await form(page, "Installation").getByRole("button", { name: "Save", exact: true }).click();
  await expect(statusOf(page, "Installation")).toHaveText(NO_ANSWER);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const refused = await routeOnce(page, isPath(SETTINGS_READ), async (route) => { await held; return route.fulfill(refusal("administrator_only")); });
  await form(page, "Installation").getByRole("button", { name: "Reload", exact: true }).click();
  await expect.poll(refused.used, { message: "the Reload is answered by the test, not by the server" }).toBe(true);
  await daysField(page).fill("30");
  await saveButton(page).click();
  await expect(dialog(page, lowerHeading("30 days"))).toBeVisible();
  const session = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session" && response.request().method() === "GET");
  release();
  // The refusal brings the session read, which still shows an administrator: what was entered stays.
  await session;
  await expect(dialog(page, lowerHeading("30 days"))).toBeVisible();
  await expect(daysField(page)).toHaveValue("30");
  await expect(page.getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  await expect(page.locator(".role-lost")).toHaveCount(0);
  expect(saves).toEqual([]);
});
