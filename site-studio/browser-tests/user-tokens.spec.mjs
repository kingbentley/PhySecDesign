import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { expectCreatedLines, expectNameStaysInPlace } from "./token-list-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, focusedOnAppear, watchFocusOnAppear } from "./two-step-helpers.mjs";

// A person's access tokens in Administration (story 1.19, builds 12 and 12b; criterion 21; D-3, D-21; wording.md, "Administration
// (build 12)"): the count in Users, and the section with Revoke in a user's detail, against the real built Worker on each
// project's second sign-in server. The accounts and their tokens are real, made through the API; no route makes a token
// that has expired, so such a row, and what is hard to reach, comes from a reply changed by `page.route`. Agent access is
// turned on for the file and put back at its end.
//
// No token is ever printed or shown: a real one is held in memory, sent in an `Authorization` header, and no check
// compares it. The trace is off, since it would hold those headers and replies, and CI uploads a failed test's trace.
test.use({ trace: "off" });
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = `pw ${randomBytes(18).toString("base64url")}`;
const USERS_PATH = "/administration/users";
const USERS_READ = "/api/v1/accounts";
const DETAIL_READ = "/api/v1/accounts/detail";
const REVOKE_PATH = "/api/v1/accounts/tokens/revoke";
const DAY = 24 * 60 * 60 * 1000;

const NONE = "They have no access tokens.";
const OWN_NONE = "You have no access tokens.";
const OFF = "Agent access is off, so none of these work now.";
const QUESTION_TEXT = "It stops working at once and cannot be turned on again. They are not told.";
const OWN_QUESTION_TEXT = "It stops working at once and cannot be turned on again.";
const BY_ADMINISTRATOR = "Revoked by an administrator.";
const BY_DEACTIVATION = "The account was deactivated.";
const DEACTIVATE_TEXT = "They can no longer sign in, every session they have ends now, their access tokens are revoked for good, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later.";
const NOT_FOUND = "Not saved: There is no such access token.";
const NO_ANSWER = "Not saved: there was no answer from the server. Read this person again before trying once more.";
const READ_FIRST = "Not saved: this person was read again first. Check what is shown, then try once more.";
const LOAD_FAILED = "This person's details could not be loaded. Check the connection and try again.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const isPath = (path) => (url) => new URL(url).pathname === path;
const detailRead = isPath(DETAIL_READ);
const revokePost = isPath(REVOKE_PATH);
const detail = (page) => page.locator(".user-detail");
const section = (page, name = "Access tokens") => detail(page).locator("section").filter({ has: page.getByRole("heading", { name, exact: true, level: 3 }) });
const list = (page) => section(page).locator("table").locator("xpath=..");
const row = (page, name) => section(page).locator("tbody tr").filter({ hasText: name });
const state = (page, name) => row(page, name).getByTestId("access-token-state");
const revokeButton = (page, name) => row(page, name).getByRole("button", { name: `Revoke ${name}`, exact: true });
const question = (page, name) => section(page).getByRole("group", { name: `Revoke "${name}"?`, exact: true });
const statusLine = (page) => detail(page).locator(".user-detail-status");
const line = (page) => section(page).getByRole("alert");
const readAgain = (page) => section(page).getByRole("button", { name: "Read again", exact: true });
const tokensHeading = (page) => section(page).getByRole("heading", { name: "Access tokens", exact: true });
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const activeTokens = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) }).locator("th, td").nth(6);

/** SECOND's requests, kept open for the file, and their account id. */
let second = null;
let before = null;

/** Saves the agent-access group as SECOND, reading its version first; answers the group as it was. */
async function saveAgentAccess(origin, { enabled, maxDays }) {
  const { agentAccess } = await (await second.api.get(`${origin}/api/v1/settings`, { headers: APP })).json();
  const saved = await second.api.post(`${origin}/api/v1/settings/agent-access`, {
    headers: { origin, ...APP }, data: { accountId: second.accountId, version: agentAccess.version, enabled, maxDays },
  });
  expect(saved.status(), "the agent-access save").toBe(200);
  return agentAccess;
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await setUpSecondServer(api, server(testInfo));
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  second = { api, accountId };
  before = await saveAgentAccess(origin, { enabled: true, maxDays: 365 });
});

test.afterAll(async ({}, testInfo) => {
  try {
    if (before) await saveAgentAccess(server(testInfo).origin, before);
  } finally {
    await second?.api.dispose();
  }
});

/** Makes an account through an invitation from SECOND; answers its email, name, password, id and `api`, its own requests, kept open until the test ends. */
const opened = [];
test.afterEach(async () => { while (opened.length > 0) await opened.pop().dispose(); });
async function person(playwright, testInfo, label, name, role = "standard") {
  const { origin } = server(testInfo);
  const email = emailForSpec(label, testInfo, "usertokens");
  const invited = await second.api.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId: second.accountId, email, name, role, projects: [] } });
  expect(invited.status(), "inviting through the API").toBe(200);
  const { link } = await invited.json();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  opened.push(api);
  const accepted = await api.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
  expect(accepted.status(), "accepting through the API").toBe(200);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  return { email, name, password: PASSWORD, id: accountId, api };
}

/** Makes a real token of `who`; answers its id and the token, which is never printed. */
async function makeToken(origin, who, name) {
  const reply = await who.api.post(`${origin}/api/v1/account/access-tokens`, {
    headers: { origin, ...APP }, data: { accountId: who.id, name, kind: "read", projects: "all", expiresInDays: 90, currentPassword: PASSWORD },
  });
  expect(reply.status(), "creating a token").toBe(200);
  const { token, entry } = await reply.json();
  return { id: entry.id, token };
}

/** What a request with `token` alone is answered: its status. The error of a request that fails names no header. */
async function askWithToken(playwright, origin, token) {
  const agent = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    return (await agent.get(`${origin}/api/v1/projects`, { headers: { authorization: `Bearer ${token}` } })).status();
  } catch {
    throw new Error("The request with the token failed.");
  } finally {
    await agent.dispose();
  }
}

/** An entry as the detail's reply has it. */
const entry = (over = {}) => ({
  id: `stand-in-${randomBytes(6).toString("hex")}`, name: "An agent", kind: "read", reach: "all", projects: [], createdAt: new Date(Date.now() - 2 * DAY).toISOString(),
  expiresAt: new Date(Date.now() + 60 * DAY).toISOString(), expiryLowered: false, lastUsedAt: null, state: "active", reason: null, ...over,
});

/** Changes the tokens in every read of the detail from now on: `change` is given the real ones and answers what the page gets. */
const changeTokens = (page, change) => page.route(detailRead, async (route) => {
  const response = await route.fetch();
  const body = await response.json();
  return route.fulfill({ response, json: { ...body, accessTokens: change(body.accessTokens) } });
});

/** Every request of the page to the account routes from now on, and every body posted to Revoke. */
function watch(page) {
  const seen = { requests: [], posts: [] };
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(USERS_READ)) seen.requests.push(`${request.method()} ${pathname}`);
    if (request.method() === "POST" && pathname === REVOKE_PATH) seen.posts.push(request.postDataJSON());
  });
  /** Whether the person and Users were both read after the last Revoke. */
  seen.bothRead = () => {
    const sent = seen.requests.lastIndexOf(`POST ${REVOKE_PATH}`);
    return sent >= 0 && [DETAIL_READ, USERS_READ].every((path) => seen.requests.indexOf(`GET ${path}`, sent) > sent);
  };
  return seen;
}

async function openAt(page, origin, admin, path) {
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
}

async function openDetail(page, origin, admin, who) {
  await openAt(page, origin, admin, `${USERS_PATH}/${who.id}`);
  await expect(page.getByRole("heading", { name: who.name, exact: true, level: 2 })).toBeVisible();
}

const settled = (page) => expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
async function revoke(page, name) {
  await revokeButton(page, name).click();
  await question(page, name).getByRole("button", { name: "Revoke token", exact: true }).click();
}

test("Rows 'A person with 2 active and 1 expired' and 'Revoke, then Keep it; then yes' (criterion 21): Users counts 2 and the detail has three rows; Keep it sends nothing; yes ends the token, and the count follows (axe, shared classes)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const chromium = testInfo.project.name === "chromium";
  await useOwnAddress(page, testInfo);
  const admin = await person(playwright, testInfo, "counts", "Cora Counts", "administrator");
  const owner = await person(playwright, testInfo, "counted", "Cal Counted");
  const { id, token } = await makeToken(origin, owner, "Claude on my laptop");
  await makeToken(origin, owner, "Nightly report");
  await openAt(page, origin, admin, USERS_PATH);
  await expect(usersTable(page).getByRole("columnheader").nth(6)).toHaveText("Active tokens");
  await expect(activeTokens(page, owner.email)).toHaveText("2");
  await expect(activeTokens(page, admin.email)).toHaveText("0");
  await expectAccessible(page);

  await changeTokens(page, (tokens) => [...tokens, entry({ name: "Ran its time", expiresAt: new Date(Date.now() - DAY).toISOString(), state: "expired" })]);
  await openDetail(page, origin, admin, owner);
  await expect(section(page).locator("tbody tr")).toHaveCount(3);
  await expect(section(page).getByRole("columnheader")).toHaveText(["Name", "Kind", "Projects", "Expires", "Created", "Last used", "State", "Revoke"]);
  await expect(detail(page).getByRole("region", { name: "Access tokens", exact: true }), "the section alone").toHaveCount(1);
  await expect(section(page).getByRole("region", { name: "Their access tokens", exact: true }), "the list in it").toHaveCount(1);
  await expect(row(page, "Nightly report")).toContainText("Read only");
  await expect(row(page, "Nightly report")).toContainText("All of their projects");
  await expect(state(page, "Nightly report")).toHaveText("Active");
  await expect(state(page, "Ran its time")).toHaveText("Expired");
  await expect(row(page, "Ran its time").getByRole("button")).toHaveCount(0);
  await expect(section(page).getByText(OFF)).toHaveCount(0);
  await expect(detail(page).locator("h3")).toHaveText(["Name", "Email", "Installation role", "Sessions", "Access tokens", "Password", "Two-step verification", "Account"]);
  await expect(detail(page).getByRole("button", { name: /create/i }), "no way to make a token for someone else").toHaveCount(0);

  const seen = watch(page);
  await watchFocusOnAppear(page, "heading", 'Revoke "Claude on my laptop"?');
  await revokeButton(page, "Claude on my laptop").click();
  const made = await row(page, "Claude on my laptop").locator("td").nth(3).innerText();
  await expect(question(page, "Claude on my laptop").locator("p")).toHaveText([`Created ${made}.`, QUESTION_TEXT]);
  await expect(question(page, "Claude on my laptop").locator("bdi")).toHaveText("Claude on my laptop");
  expect(await focusedOnAppear(page, 'Revoke "Claude on my laptop"?'), "focus on the question as it appears").toBe(true);
  await expectAccessible(page);
  if (chromium) await expectSharedClasses(page);
  await question(page, "Claude on my laptop").getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(question(page, "Claude on my laptop")).toHaveCount(0);
  await expect(revokeButton(page, "Claude on my laptop")).toBeFocused();
  expect(seen.requests, "Keep it sends nothing").toEqual([]);
  expect(await askWithToken(playwright, origin, token), "the token still works").toBe(200);

  await revoke(page, "Claude on my laptop");
  await expect(statusLine(page)).toHaveText('"Claude on my laptop" was revoked.');
  await expect(statusLine(page).locator("bdi")).toHaveText("Claude on my laptop");
  await expect(statusLine(page)).toBeFocused();
  await expect(state(page, "Claude on my laptop")).toHaveText("Revoked");
  await expect(row(page, "Claude on my laptop").getByText(BY_ADMINISTRATOR)).toBeVisible();
  await expect(row(page, "Claude on my laptop").getByRole("button")).toHaveCount(0);
  expect(seen.posts).toEqual([{ accountId: admin.id, userId: owner.id, tokenId: id }]);
  await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
  await settled(page);
  expect(await askWithToken(playwright, origin, token), "the token is refused").toBe(401);
  await page.getByRole("link", { name: "Back to Users", exact: true }).click();
  await expect(activeTokens(page, owner.email)).toHaveText("1");
  if (chromium) await expectSharedClasses(page);
});

test("Rows 'One's own detail' (builds 12 and 12b): without tokens the section says You; the list and Revoke's question speak to the person themselves; the log's entry says it was done by an administrator", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "own", "Ona Own", "administrator");
  await openDetail(page, origin, admin, admin);
  await expect(section(page).locator("p")).toHaveText([OWN_NONE]);
  const { id } = await makeToken(origin, admin, "My own agent");
  await page.reload();
  await expect(section(page).getByRole("region", { name: "Your access tokens", exact: true })).toBeVisible();
  await expect(section(page).getByRole("region", { name: "Their access tokens", exact: true })).toHaveCount(0);
  await expect(row(page, "My own agent"), "the rest as for another person").toContainText("All of their projects");
  await revokeButton(page, "My own agent").click();
  const made = await row(page, "My own agent").locator("td").nth(3).innerText();
  await expect(question(page, "My own agent").locator("p"), "not: They are not told.").toHaveText([`Created ${made}.`, OWN_QUESTION_TEXT]);
  await expectAccessible(page);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await question(page, "My own agent").getByRole("button", { name: "Revoke token", exact: true }).click();
  await expect(statusLine(page)).toHaveText('"My own agent" was revoked.');
  await settled(page);
  await expect(row(page, "My own agent").getByText(BY_ADMINISTRATOR)).toBeVisible();
  const activity = await (await admin.api.get(`${origin}/api/v1/activity?person=${admin.id}`, { headers: APP })).json();
  const ended = activity.entries.find((item) => item.kind === "token_revoked");
  expect(ended?.detail).toEqual({ tokenId: id, name: "My own agent", reason: "administrator", viaAdministration: true });
});

test("Row 'Two tokens of one name' (build 12b): each question says when its own token was made, Keep it goes back to that token's Revoke, and the one confirmed is the one sent", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "twins", "Tea Twins", "administrator");
  const owner = await person(playwright, testInfo, "twinsowner", "Theo Owner");
  let tokens = [2, 40].map((days) => entry({ name: "Same name", createdAt: new Date(Date.now() - days * DAY).toISOString() }));
  await changeTokens(page, () => tokens);
  // Answered here: the server knows no token with these ids.
  await page.route(revokePost, (route) => {
    const { tokenId } = route.request().postDataJSON();
    tokens = tokens.map((token) => (token.id === tokenId ? { ...token, state: "revoked", reason: "administrator" } : token));
    return route.fulfill({ status: 200, json: { entry: tokens.find((token) => token.id === tokenId) } });
  });
  await openDetail(page, origin, admin, owner);
  await expectCreatedLines(list(page), question(page, "Same name"), "Same name", QUESTION_TEXT);
  await question(page, "Same name").getByRole("button", { name: "Keep it", exact: true }).click();
  const older = section(page).locator("tbody tr").nth(1);
  await expect(older.getByRole("button")).toBeFocused();
  const seen = watch(page);
  await older.getByRole("button").click();
  await question(page, "Same name").getByRole("button", { name: "Revoke token", exact: true }).click();
  await expect(statusLine(page)).toHaveText('"Same name" was revoked.');
  await settled(page);
  expect(seen.posts).toEqual([{ accountId: admin.id, userId: owner.id, tokenId: tokens[1].id }]);
  await expect(older.getByTestId("access-token-state")).toHaveText("Revoked");
});

test("Row 'Ended meanwhile by its owner': Revoke succeeds, and the list says Revoked with no reason under it", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "meanwhile", "Mia Meanwhile", "administrator");
  const owner = await person(playwright, testInfo, "quick", "Quin Quick");
  const { id } = await makeToken(origin, owner, "Ended by me");
  await openDetail(page, origin, admin, owner);
  const ended = await owner.api.post(`${origin}/api/v1/account/access-tokens/revoke`, { headers: { origin, ...APP }, data: { accountId: owner.id, tokenId: id } });
  expect(ended.status(), "the owner's own revoke").toBe(200);
  await revoke(page, "Ended by me");
  await expect(statusLine(page)).toHaveText('"Ended by me" was revoked.');
  await settled(page);
  await expect(state(page, "Ended by me")).toHaveText("Revoked");
  await expect(row(page, "Ended by me").locator("p")).toHaveCount(0);
});

test("Row 'Deactivate': the step says that tokens are revoked for good; afterwards all are shown as Revoked for it, at once though the read after it fails, and again once it is read; the section then stands before Account", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "ends", "Edda Ends", "administrator");
  const owner = await person(playwright, testInfo, "ended", "Ede Ended");
  await makeToken(origin, owner, "First agent");
  await makeToken(origin, owner, "Second agent");
  const { id } = await makeToken(origin, owner, "Ended before");
  const ended = await owner.api.post(`${origin}/api/v1/account/access-tokens/revoke`, { headers: { origin, ...APP }, data: { accountId: owner.id, tokenId: id } });
  expect(ended.status(), "the owner's own revoke").toBe(200);
  await openDetail(page, origin, admin, owner);
  await page.route(detailRead, (route) => route.abort("failed"));
  const seen = watch(page);
  await section(page, "Account").getByRole("button", { name: "Deactivate", exact: true }).click();
  const step = detail(page).getByRole("group", { name: `Deactivate ${owner.name}?`, exact: true });
  await expect(step).toContainText(DEACTIVATE_TEXT);
  await step.getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  const allEnded = async () => {
    for (const name of ["First agent", "Second agent"]) {
      await expect(state(page, name)).toHaveText("Revoked");
      await expect(row(page, name).getByText(BY_DEACTIVATION)).toBeVisible();
      await expect(row(page, name).getByRole("button")).toHaveCount(0);
    }
    await expect(state(page, "Ended before")).toHaveText("Revoked");
    await expect(row(page, "Ended before").locator("p"), "ended by its owner, not by the deactivation").toHaveCount(0);
    await expect(detail(page).locator("h3")).toHaveText(["Name", "Email", "Installation role", "Password", "Two-step verification", "Access tokens", "Account"]);
  };
  await allEnded();
  await expect.poll(() => seen.requests.filter((request) => request === `GET ${DETAIL_READ}`).length, "the person is read again").toBe(1);
  await page.unroute(detailRead);
  await page.reload();
  await allEnded();
  await page.getByRole("link", { name: "Back to Users", exact: true }).click();
  await expect(activeTokens(page, owner.email)).toHaveText("0");
});

test("Row 'Agent access off': its line stands above the tokens and Revoke works; a person without tokens has the line that says so, alone", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "off", "Olga Off", "administrator");
  const owner = await person(playwright, testInfo, "offowner", "Olaf Owner");
  const without = await person(playwright, testInfo, "offwithout", "Ole Without");
  await makeToken(origin, owner, "Kept while off");
  const was = await saveAgentAccess(origin, { enabled: false, maxDays: 365 });
  try {
    await openDetail(page, origin, admin, owner);
    await expect(section(page).getByText(OFF)).toBeVisible();
    await revoke(page, "Kept while off");
    await expect(statusLine(page)).toHaveText('"Kept while off" was revoked.');
    await expect(state(page, "Kept while off")).toHaveText("Revoked");
    await openDetail(page, origin, admin, without);
    await expect(section(page).locator("p")).toHaveText([NONE]);
    await expect(section(page).locator("table")).toHaveCount(0);
  } finally {
    await saveAgentAccess(origin, was);
  }
});

test("Rows 'A phone' and 'The list scrolled sideways' (build 12b): the table scrolls in its own region with the name, and a line beside it, in place while Revoke is reached, nothing is wider than the screen, in Users neither, and targets are 44 px (axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "phone", "Pia Phone", "administrator");
  const owner = await person(playwright, testInfo, "phoneowner", "Per Pocket");
  const longName = "Wide".repeat(20);
  await makeToken(origin, owner, longName);
  await makeToken(origin, owner, "Short");
  // An Invited row in Users: the text of its dash, for screen readers alone, must not make the page wider.
  const email = emailForSpec("phoneinvited", testInfo, "usertokens");
  const invited = await admin.api.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId: admin.id, email, name: "Ina Invited", role: "standard", projects: [] } });
  expect(invited.status(), "inviting through the API").toBe(200);
  const pageFits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await openDetail(page, origin, admin, owner);
    await expectNameStaysInPlace(list(page), revokeButton(page, longName), longName);
    expect(await pageFits(), `the detail at ${width}`).toBe(true);
    await expect(list(page)).toHaveAttribute("tabindex", "0");
    await page.goto(`${origin}${USERS_PATH}`);
    await expect(activeTokens(page, owner.email)).toHaveText("2");
    await expect(activeTokens(page, email).locator(".sr-only")).toHaveText("None");
    expect(await pageFits(), `Users at ${width}`).toBe(true);
  }
  await openDetail(page, origin, admin, owner);
  await revokeButton(page, "Short").click();
  const buttons = section(page).getByRole("button");
  await expect(buttons).toHaveCount(4);
  for (const button of await buttons.all()) expect((await button.boundingBox()).height, "a button's height").toBeGreaterThanOrEqual(44);
  expect(await pageFits(), "with the question open").toBe(true);
  await expectAccessible(page);
});

test("Revoke, no answer: one that never arrived keeps the line, whose Read again reads the person; one that landed shows as Revoked, and the line goes", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "unsure", "Una Unsure", "administrator");
  const owner = await person(playwright, testInfo, "unsureowner", "Uwe Owner");
  await makeToken(origin, owner, "Unsure");
  await openDetail(page, origin, admin, owner);
  const seen = watch(page);
  let land = false;
  await page.route(revokePost, async (route) => {
    if (land) await route.fetch();
    return route.abort("connectionreset");
  });
  await revoke(page, "Unsure");
  await expect(line(page)).toHaveText(NO_ANSWER);
  await expect(line(page)).toBeFocused();
  await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
  await settled(page);
  await expect(line(page)).toHaveText(NO_ANSWER);
  await expect(state(page, "Unsure")).toHaveText("Active");
  expect(seen.posts, "sent once").toHaveLength(1);
  const reads = seen.requests.length;
  await section(page).getByRole("button", { name: "Read again", exact: true }).click();
  await expect(line(page)).toHaveCount(0);
  await expect(section(page).getByRole("heading", { name: "Access tokens", exact: true })).toBeFocused();
  expect(seen.requests.slice(reads), "Read again reads the person alone").toEqual([`GET ${DETAIL_READ}`]);

  land = true;
  await revoke(page, "Unsure");
  await expect(state(page, "Unsure")).toHaveText("Revoked");
  await expect(line(page)).toHaveCount(0);
  await expect(section(page).getByRole("heading", { name: "Access tokens", exact: true })).toBeFocused();
  expect(seen.posts, "sent once more").toHaveLength(2);
});

test("Revoke, no answer, the person renamed meanwhile: the token is still active, so the line and its Read again stay", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "renames", "Rhea Watches", "administrator");
  const owner = await person(playwright, testInfo, "renamed", "Rolf Before");
  await makeToken(origin, owner, "Unsure");
  await openDetail(page, origin, admin, owner);
  await page.route(revokePost, async (route) => {
    await owner.api.post(`${origin}/api/v1/account/name`, { headers: { origin, ...APP }, data: { accountId: owner.id, name: "Rolf After" } });
    return route.abort("connectionreset");
  });
  await revoke(page, "Unsure");
  await expect(page.getByRole("heading", { name: "Rolf After", exact: true, level: 2 }), "the person is read again").toBeVisible();
  await settled(page);
  await expect(line(page)).toHaveText(NO_ANSWER);
  await expect(readAgain(page)).toBeVisible();
  await expect(state(page, "Unsure")).toHaveText("Active");
});

test("Revoke, no answer, Read again fails: its line keeps Read again, with focus, and the next press reads; a refusal's line has no Read again, and takes focus", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "again", "Agda Again", "administrator");
  const owner = await person(playwright, testInfo, "againowner", "Arno Owner");
  await makeToken(origin, owner, "Unsure");
  await openDetail(page, origin, admin, owner);
  await page.route(revokePost, (route) => route.abort("connectionreset"));
  await revoke(page, "Unsure");
  await expect(line(page)).toHaveText(NO_ANSWER);
  await settled(page);
  await page.route(detailRead, (route) => route.abort("failed"));
  await readAgain(page).click();
  await expect(line(page)).toHaveText(LOAD_FAILED);
  await settled(page);
  await expect(readAgain(page)).toBeFocused();
  await page.unroute(detailRead);
  await readAgain(page).click();
  await expect(line(page)).toHaveCount(0);
  await expect(tokensHeading(page)).toBeFocused();

  await revoke(page, "Unsure");
  await expect(line(page)).toHaveText(NO_ANSWER);
  await settled(page);
  await page.route(detailRead, (route) => route.fulfill({ status: 404, json: { error: { code: "account_not_found", message: "The page has its own text." } } }));
  await readAgain(page).click();
  await expect(line(page)).not.toHaveText(NO_ANSWER);
  await expect(line(page)).not.toHaveText(LOAD_FAILED);
  await expect(readAgain(page)).toHaveCount(0);
  await expect(line(page)).toBeFocused();
});

for (const [what, answer] of [
  ["fails", (route) => route.abort("failed")],
  ["is refused", (route) => route.fulfill({ status: 404, json: { error: { code: "account_not_found", message: "The page has its own text." } } })],
]) {
  test(`Revoke, no answer, landed, then a Read again that ${what}, then Save name: the read it makes first takes that line away too, and the token shows Revoked`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    const label = what === "fails" ? "marked" : "refused";
    const admin = await person(playwright, testInfo, label, "Mara Marks", "administrator");
    const owner = await person(playwright, testInfo, `${label}owner`, "Milo Owner");
    await makeToken(origin, owner, "Landed");
    await openDetail(page, origin, admin, owner);
    await page.route(revokePost, async (route) => {
      await route.fetch();
      return route.abort("connectionreset");
    });
    await page.route(detailRead, (route) => route.abort("failed"));
    await revoke(page, "Landed");
    await expect(line(page)).toHaveText(NO_ANSWER);
    await settled(page);
    await page.unroute(detailRead);
    await page.route(detailRead, answer);
    await readAgain(page).click();
    await expect(line(page)).not.toHaveText(NO_ANSWER);
    await settled(page);
    await page.unroute(detailRead);

    // The first press reads the person, as after any change without an answer; the next one saves.
    const saveName = detail(page).getByRole("button", { name: "Save name", exact: true });
    await section(page, "Name").getByRole("textbox").fill("Milo Renamed");
    await saveName.click();
    await expect(section(page, "Name").getByRole("alert")).toHaveText(READ_FIRST);
    await expect(state(page, "Landed")).toHaveText("Revoked");
    await expect(line(page), "the line of the read that failed").toHaveCount(0);
    await saveName.click();
    await expect(page.getByRole("heading", { name: "Milo Renamed", exact: true, level: 2 })).toBeVisible();
    await expect(detail(page).getByRole("alert")).toHaveCount(0);
  });
}

test("Revoke, no answer, landed, with focus on Read again as the read after it answers: the line goes and focus moves to the heading", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "onbutton", "Olof Button", "administrator");
  const owner = await person(playwright, testInfo, "onbuttonowner", "Oona Owner");
  await makeToken(origin, owner, "Landed");
  await openDetail(page, origin, admin, owner);
  await page.route(revokePost, async (route) => {
    await route.fetch();
    return route.abort("connectionreset");
  });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(detailRead, async (route) => { await held; return route.continue(); }, { times: 1 });
  await revoke(page, "Landed");
  await expect(line(page)).toBeFocused();
  await readAgain(page).focus();
  await expect(readAgain(page)).toBeFocused();
  release();
  await expect(state(page, "Landed")).toHaveText("Revoked");
  await expect(line(page)).toHaveCount(0);
  await expect(tokensHeading(page)).toBeFocused();
});

for (const landed of [false, true]) {
  test(`Revoke, no answer, then the read fails, then Revoke again, ${landed ? "the first having landed: the person is read first and nothing is sent; the step closes, with focus on the line" : "the first not having landed: the person is read first and nothing is sent; the step stays open, and a further confirm sends exactly one"}`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    const label = landed ? "firstlanded" : "firstlost";
    const admin = await person(playwright, testInfo, label, "Fia First", "administrator");
    const owner = await person(playwright, testInfo, `${label}owner`, "Finn Owner");
    await makeToken(origin, owner, "Unread");
    await openDetail(page, origin, admin, owner);
    await page.route(revokePost, async (route) => {
      if (landed) await route.fetch();
      return route.abort("connectionreset");
    });
    await page.route(detailRead, (route) => route.abort("failed"));
    const seen = watch(page);
    await revoke(page, "Unread");
    await expect(line(page)).toHaveText(NO_ANSWER);
    await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
    await settled(page);
    await page.unroute(revokePost);
    await page.unroute(detailRead);
    await revoke(page, "Unread");
    await expect(line(page)).toHaveText(READ_FIRST);
    await settled(page);
    expect(seen.posts, "only the first was sent").toHaveLength(1);
    if (landed) {
      await expect(question(page, "Unread")).toHaveCount(0);
      await expect(line(page)).toBeFocused();
      await expect(state(page, "Unread")).toHaveText("Revoked");
      return;
    }
    await question(page, "Unread").getByRole("button", { name: "Revoke token", exact: true }).click();
    await expect(statusLine(page)).toHaveText('"Unread" was revoked.');
    await settled(page);
    expect(seen.posts, "exactly one more").toHaveLength(2);
  });
}

test("Revoke, the read after it failing: the reply's entry is shown at once, Revoked and without a button; a token that is not there loses its row", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "unread", "Ute Unread", "administrator");
  const owner = await person(playwright, testInfo, "unreadowner", "Udo Owner");
  await makeToken(origin, owner, "Ended here");
  await makeToken(origin, owner, "Not there");
  await openDetail(page, origin, admin, owner);
  await page.route(detailRead, (route) => route.abort("failed"));
  const seen = watch(page);
  await revoke(page, "Ended here");
  await expect(statusLine(page)).toHaveText('"Ended here" was revoked.');
  await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
  await settled(page);
  await expect(state(page, "Ended here")).toHaveText("Revoked");
  await expect(row(page, "Ended here").getByRole("button")).toHaveCount(0);
  await page.route(revokePost, (route) => route.fulfill({ status: 404, json: { error: { code: "access_token_not_found", message: "The page has its own text." } } }));
  await revoke(page, "Not there");
  await expect(line(page)).toHaveText(NOT_FOUND);
  await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
  await settled(page);
  await expect(row(page, "Not there")).toHaveCount(0);
});

test("Stand-in replies: a token that is not there has its sentence and both are read again; one that had already expired is said so; one whose time has passed on this device alone keeps its Revoke", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "standin", "Stig Stand-In", "administrator");
  const owner = await person(playwright, testInfo, "standinowner", "Sana Owner");
  let tokens = [entry({ name: "Not there" }), entry({ name: "Ran out", expiresAt: new Date(Date.now() - 1000).toISOString() })];
  await changeTokens(page, () => tokens);
  await openDetail(page, origin, admin, owner);
  await expect(state(page, "Ran out")).toHaveText("Expired");
  const seen = watch(page);
  await page.route(revokePost, (route) => {
    const { tokenId } = route.request().postDataJSON();
    const { name } = tokens.find((token) => token.id === tokenId);
    if (name === "Not there") {
      tokens = tokens.filter((token) => token.id !== tokenId);
      return route.fulfill({ status: 404, json: { error: { code: "access_token_not_found", message: "The page has its own text." } } });
    }
    tokens = tokens.map((token) => (token.id === tokenId ? { ...token, state: "expired" } : token));
    return route.fulfill({ status: 200, json: { entry: tokens.find((token) => token.id === tokenId) } });
  });
  await revoke(page, "Not there");
  await expect(line(page)).toHaveText(NOT_FOUND);
  await expect(line(page)).toBeFocused();
  await expect(row(page, "Not there")).toHaveCount(0);
  await expect.poll(seen.bothRead, "the person and Users are read again").toBe(true);
  await settled(page);
  await revoke(page, "Ran out");
  await expect(statusLine(page)).toHaveText('"Ran out" had already expired.');
  await expect(statusLine(page).locator("bdi")).toHaveText("Ran out");
  await expect(statusLine(page)).toBeFocused();
  await expect(line(page)).toHaveCount(0);
  await expect(state(page, "Ran out")).toHaveText("Expired");
  await expect(row(page, "Ran out").getByRole("button")).toHaveCount(0);
  await settled(page);
});

test("An open question closes once a read shows its token ended, and stays while it is active; with a Revoke in flight every other change waits, and with another change in flight Revoke does", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await person(playwright, testInfo, "one", "Oda One", "administrator");
  const owner = await person(playwright, testInfo, "oneowner", "Otto Owner");
  const first = await makeToken(origin, owner, "First agent");
  await makeToken(origin, owner, "Second agent");
  await openDetail(page, origin, admin, owner);
  const nameSection = section(page, "Name");
  /** The owner renames themselves, so that the page's next Save name is refused as stale and offers Read again. */
  const staleRename = async (name) => {
    const renamed = await owner.api.post(`${origin}/api/v1/account/name`, { headers: { origin, ...APP }, data: { accountId: owner.id, name } });
    expect(renamed.status(), "the owner's own rename").toBe(200);
    await nameSection.getByRole("textbox").fill("Refused as stale");
    await nameSection.getByRole("button", { name: "Save name", exact: true }).click();
    await expect(nameSection.getByRole("button", { name: "Read again", exact: true })).toBeVisible();
  };
  await staleRename("Otto Renamed");
  await revokeButton(page, "First agent").click();
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Otto Renamed", exact: true, level: 2 })).toBeVisible();
  await expect(question(page, "First agent"), "still active: the question stays").toBeVisible();
  await staleRename("Otto Again");
  const ended = await owner.api.post(`${origin}/api/v1/account/access-tokens/revoke`, { headers: { origin, ...APP }, data: { accountId: owner.id, tokenId: first.id } });
  expect(ended.status(), "the owner's own revoke").toBe(200);
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(state(page, "First agent")).toHaveText("Revoked");
  await expect(question(page, "First agent")).toHaveCount(0);
  await settled(page);

  const seen = watch(page);
  let release;
  const hold = async (path) => {
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(isPath(path), async (route) => { await held; return route.continue(); }, { times: 1 });
  };
  // Another change in flight: Revoke is held.
  await hold("/api/v1/accounts/name");
  await nameSection.getByRole("textbox").fill("Otto Last");
  await nameSection.getByRole("button", { name: "Save name", exact: true }).click();
  await expect(revokeButton(page, "Second agent")).toHaveAttribute("aria-disabled", "true");
  await expect(revokeButton(page, "Second agent"), "drawn as held").toHaveCSS("opacity", "0.6");
  await revokeButton(page, "Second agent").click({ force: true });
  await expect(question(page, "Second agent")).toHaveCount(0);
  release();
  await expect(statusLine(page)).toHaveText("Name saved.");
  await expect(revokeButton(page, "Second agent")).not.toHaveAttribute("aria-disabled", "true");
  await expect(revokeButton(page, "Second agent")).toHaveCSS("opacity", "1");
  // A Revoke in flight: the others are held, and it is sent once.
  await hold(REVOKE_PATH);
  await revoke(page, "Second agent");
  await expect(revokeButton(page, "Second agent")).toHaveAttribute("aria-disabled", "true");
  await nameSection.getByRole("textbox").fill("Never sent");
  await nameSection.getByRole("button", { name: "Save name", exact: true }).click();
  await section(page, "Account").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(detail(page).getByRole("group")).toHaveCount(0);
  release();
  await expect(statusLine(page)).toHaveText('"Second agent" was revoked.');
  await settled(page);
  expect(seen.requests.filter((request) => request.startsWith("POST"))).toEqual(["POST /api/v1/accounts/name", `POST ${REVOKE_PATH}`]);
});
