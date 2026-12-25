import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { answerInTurn, expectNoneSentByItself, madeButNotKnown } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { expectCreatedLines, expectNameStaysInPlace } from "./token-list-helpers.mjs";
import { askWithToken } from "./token-request.mjs";
import { SIGN_IN_ADMIN, accountThroughApi, completeSetupThroughApi, emailFor, expectAccessible, signInWithPassword } from "./two-step-helpers.mjs";

// My account's Access tokens and the Create token panel (story 1.19, build 10; criteria 2, 3, 20, 39 and 57; D-2, D-5,
// D-16, D-20; wording.md) against the real built Worker, on the first sign-in server of each project. One test
// makes a real token, uses it and revokes it; what is hard to reach (expiries, reasons, refusals, the MCP address, no
// answer, a refused clipboard) is answered by `page.route`. Agent access is turned on for the file and put back at its end.
//
// No token is ever printed. Nothing here points a locator's check, or an action, at the token's field, since a failing one
// prints the element with its value: the field is read in the page, and only true or false is asserted. The token is
// used through `askWithToken`, outside Playwright, whose own request would leave it in the report's steps. A failed test's
// page snapshot holds every field's value, so `tokenTest` leaves the page before the test ends, also after a failure, and
// takes anything shaped as a token out of the error. At the test's own limit Playwright takes the snapshot first, so a
// test's body has a limit well below it: `page.evaluate` has none of its own, and one that hangs would wait for the test's.
// The trace is off because the config keeps one after a failure and CI uploads it: it would hold the token. Screenshots and
// video are off for the same reason.
test.use({ trace: "off", screenshot: "off", video: "off", actionTimeout: 15_000, navigationTimeout: 30_000 });
test.describe.configure({ timeout: 150_000 });
// A test's body, and then leaving its page: together well below the test's limit, which counts opening the page too.
const BODY_LIMIT = 110_000;
const LEAVE_LIMIT = 10_000;

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a token maker's long passphrase";
const WRONG_PASSWORD = "not this person's passphrase at all";
const TOKENS_PATH = "/api/v1/account/access-tokens";
const REVOKE_PATH = "/api/v1/account/access-tokens/revoke";
const DAY = 24 * 60 * 60 * 1000;
const NAME = "Claude on my laptop";
const READY = `"${NAME}" is ready`;
const LOAD_FAILED = "Access tokens could not be loaded. Check the connection and try again.";
const CREATE_UNKNOWN = "Not known whether the token was created: there was no answer. Look in the list. If it is there, revoke it and create another.";
const REVOKE_UNKNOWN = "Not known whether the token was revoked: there was no answer. The list was read again.";
const NAME_LINE = "Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token.";
const RENEWED = "That did not go through because your session was renewed meanwhile. Try again.";
const KEEP_WORKING = "Your access tokens keep working. Revoke any you do not recognise under Access tokens.";
const QUESTION_TEXT = "It stops working at once and cannot be turned on again. What it has done stays.";
const CLOSE_QUESTION = "Close without copying the token?";
const TOKEN = /ssat_[A-Za-z0-9_-]{43}/g;

const server = (testInfo) => signInServers(testInfo.project.name)[0];
const myAccount = (page) => page.locator(".my-account-panel");
const section = (page) => page.getByTestId("access-tokens");
const panel = (page) => page.locator(".access-token-panel");
const createButton = (page) => section(page).getByRole("button", { name: "Create token" });
const row = (page, name) => section(page).getByRole("row").filter({ hasText: name });
const endedDialog = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const madeUpToken = () => `ssat_${randomBytes(32).toString("base64url")}`;

/** A test that may show a token: whatever happens, the page is left before the test ends, and no error holds a token. */
function tokenTest(title, body) {
  test(title, async ({ page, context, playwright }, testInfo) => {
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`The test's body was not done after ${BODY_LIMIT / 1000} seconds: a step hangs, or all of them are slow.`)), BODY_LIMIT);
    });
    try {
      // A body that goes on after the limit fails at its next step on the page, closed by then; the race takes that failure too.
      await Promise.race([body({ page, context, playwright, origin: server(testInfo).origin }, testInfo), limit]);
    } catch (error) {
      const clean = new Error(String(error?.message ?? error).replace(TOKEN, "(a token)"));
      clean.stack = String(error?.stack ?? "").replace(TOKEN, "(a token)");
      throw clean;
    } finally {
      clearTimeout(timer);
      await page.goto("about:blank", { timeout: LEAVE_LIMIT }).catch(() => {});
      await page.close().catch(() => {}); // also a page that could not be left
    }
  });
}

/** Runs `change` with the administrator's requests: `read()` and `save({ enabled, maxDays })` of the agent-access group. */
async function agentAccess(playwright, origin, change) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const headers = { origin, ...APP };
    const signedIn = await api.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password } });
    expect(signedIn.status(), "the administrator's sign-in through the API").toBe(200);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const read = async () => (await (await api.get(`${origin}/api/v1/settings`, { headers: APP })).json()).agentAccess;
    return await change({
      read,
      save: async ({ enabled, maxDays }) => {
        const { version } = await read();
        const saved = await api.post(`${origin}/api/v1/settings/agent-access`, { headers, data: { accountId, version, enabled, maxDays } });
        expect(saved.status(), "the agent-access save").toBe(200);
      },
    });
  } finally {
    await api.dispose();
  }
}

let before = null;
/** The person of the tests that answer the token routes themselves; made once for each worker, so its email is its own. */
let person = null;

test.beforeAll(async ({ playwright }, testInfo) => {
  const target = server(testInfo);
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try { await completeSetupThroughApi(api, target); } finally { await api.dispose(); }
  await agentAccess(playwright, target.origin, async ({ read, save }) => {
    before = await read();
    await save({ enabled: true, maxDays: 365 });
  });
  person = await newAccount(playwright, target.origin, testInfo, "shared", "Tomas Tokens");
});

test.afterAll(async ({ playwright }, testInfo) => {
  if (before) await agentAccess(playwright, server(testInfo).origin, ({ save }) => save(before));
});

function newAccount(playwright, origin, testInfo, label, name) {
  const email = emailFor(`${label}-${randomBytes(4).toString("hex")}`, testInfo, "tokens");
  return accountThroughApi(playwright, origin, { email, name, password: PASSWORD, twoStep: false });
}

/** Opens My account on the page that is loaded, and waits for the list's first read. */
async function showMyAccount(page, { read = true } = {}) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(section(page)).toBeVisible();
  if (read) await expect(section(page)).not.toHaveAttribute("aria-busy", "true");
}

/** Signs the browser in through the API and opens My account. */
async function openMyAccount(page, origin, who = person, options = {}) {
  const signedIn = await page.context().request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: who.email, password: who.password } });
  expect(signedIn.status(), "signing in through the API").toBe(200);
  await page.goto(`${origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(who.name);
  await showMyAccount(page, options);
}

const at = (ms) => new Date(Date.now() + ms).toISOString();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let entries = 0;
const entry = (over = {}) => ({
  id: `token-${(entries += 1)}`, name: "An agent", kind: "read", reach: "all", projects: [], createdAt: at(-DAY), expiresAt: at(60 * DAY),
  expiryLowered: false, lastUsedAt: null, state: "active", reason: null, ...over,
});
const refusal = (code, extra = {}) => ({ error: { code, message: "The page has its own text.", ...extra } });
const PROJECTS = [{ id: uuid(1), name: "Harbour offices" }, { id: uuid(2), name: "Quay warehouse" }, { id: uuid(3), name: "Lock house" }];

/**
 * Answers the three token routes in the page: `list` is what the read answers now, with the account that the server's own
 * answer names unless `list` has one, `reads` counts the reads, `created` and
 * `revoked` hold what was sent (the password only as `passwordSent`). `onCreate` and `onRevoke` answer `[status, body]`, or
 * "abort"; by default they do what the server does. `failReads` makes the read answer 500. `hold` holds a change until its
 * promise settles.
 */
async function answerTokens(page, over = {}) {
  const stub = {
    list: { enabled: true, maxDays: 365, defaultDays: 90, apiAddress: "https://survey.example.com/api/v1/", mcpAddress: null, projects: PROJECTS, tokens: [], ...over },
    reads: 0, created: [], revoked: [], failReads: false, hold: null, token: madeUpToken(),
    onCreate: (input) => {
      const made = entry({ name: input.name, kind: input.kind, reach: input.projects === "all" ? "all" : "chosen", expiresAt: at(input.expiresInDays * DAY) });
      stub.list = { ...stub.list, tokens: [made, ...stub.list.tokens] };
      return [200, { token: stub.token, entry: made }];
    },
    onRevoke: ({ tokenId }) => {
      const ended = { ...stub.list.tokens.find((token) => token.id === tokenId), state: "revoked", reason: "owner" };
      stub.list = { ...stub.list, tokens: stub.list.tokens.map((token) => (token.id === tokenId ? ended : token)) };
      return [200, { entry: ended }];
    },
  };
  const answer = async (route, result) => {
    await stub.hold;
    if (result === "abort") return route.abort("connectionreset").catch(() => {});
    return route.fulfill({ status: result[0], json: result[1] }).catch(() => {});
  };
  await page.route((url) => url.pathname === TOKENS_PATH, async (route) => {
    if (route.request().method() === "GET") {
      stub.reads += 1;
      if (stub.failReads) return route.fulfill({ status: 500, json: refusal("internal_error") });
      const { list } = stub;
      const real = await route.fetch().then((reply) => reply.json()).catch(() => ({})); // also when the test ends meanwhile
      return route.fulfill({ status: 200, json: { accountId: real.accountId, ...list } }).catch(() => {});
    }
    const { currentPassword, ...input } = route.request().postDataJSON();
    stub.created.push({ ...input, passwordSent: currentPassword === PASSWORD });
    return answer(route, stub.onCreate(input));
  });
  await page.route((url) => url.pathname === REVOKE_PATH, (route) => {
    const input = route.request().postDataJSON();
    stub.revoked.push(input);
    return answer(route, stub.onRevoke(input));
  });
  return stub;
}

/** Opens the panel; with `fill`, a name and the password are typed. */
async function openPanel(page, { fill = true } = {}) {
  await createButton(page).click();
  await expect(panel(page).getByRole("heading", { name: "Create token" })).toBeFocused();
  if (!fill) return;
  await panel(page).getByLabel("Name", { exact: true }).fill(NAME);
  await panel(page).getByLabel("Your current password").fill(PASSWORD);
}
const submit = (page) => panel(page).getByRole("button", { name: "Create token" }).click();

/** Makes a token in the panel, up to the screen that shows it. */
async function createToken(page) {
  await openPanel(page);
  await submit(page);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeFocused();
}

/** What the token's field holds, read in the page. Never put it in a check. */
const tokenOnScreen = (page) => page.evaluate(() => {
  const label = [...document.querySelectorAll(".access-token-panel label")].find((element) => element.textContent === "Access token");
  return label ? document.getElementById(label.htmlFor)?.value ?? null : null;
});

/** True when the field labelled `label` has focus and its whole value is selected. */
const wholeSelected = (page, label) => page.evaluate((text) => {
  const field = document.activeElement;
  return field?.labels?.[0]?.textContent === text && field.value.length > 0 && field.selectionStart === 0 && field.selectionEnd === field.value.length;
}, label);

/** Where `token` is found: the address, the title, storage, the history's state, and the document itself. */
const placesOf = (page, token) => page.evaluate((value) => {
  const places = {
    address: location.href, title: document.title, history: JSON.stringify(history.state) ?? "",
    local: JSON.stringify({ ...localStorage }), session: JSON.stringify({ ...sessionStorage }),
    document: document.documentElement.outerHTML + [...document.querySelectorAll("input, textarea")].map((field) => field.value).join("\n"),
  };
  return Object.keys(places).filter((place) => places[place].includes(value));
}, token);

/** Makes the page's clipboard accept every text, or refuse it. */
const setClipboard = (page, accepts) => page.evaluate((ok) => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => (ok ? Promise.resolve() : Promise.reject(new Error("denied"))) } });
}, accepts);

/** Makes the page's clipboard keep every copy waiting, as while a browser asks the person, until `endCopy` ends the oldest. */
const holdClipboard = (page) => page.evaluate(() => {
  window.__copies = [];
  const writeText = () => new Promise((accept, refuse) => { window.__copies.push({ accept, refuse: () => refuse(new Error("denied")) }); });
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});
const endCopy = (page, accepted = true) => page.evaluate((ok) => new Promise((resolve) => {
  const copy = window.__copies.shift();
  if (ok) copy.accept();
  else copy.refuse();
  setTimeout(resolve, 50);
}), accepted);

/** The middle of the token's field on the screen, read in the page, to press it there: an action on the field itself could print it. */
const middleOfToken = (page) => page.evaluate(() => {
  const label = [...document.querySelectorAll(".access-token-panel label")].find((element) => element.textContent === "Access token");
  const field = document.getElementById(label.htmlFor);
  field.scrollIntoView({ block: "center" });
  const { left, top, width, height } = field.getBoundingClientRect();
  return [left + width / 2, top + height / 2];
});

/** Ends the browser's session from a request context of its own, the tab hidden meanwhile; the page then finds it ended. */
async function endSessionUnderPage(page, playwright, origin) {
  const setVisibility = (state) => page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await setVisibility("hidden");
  const session = (await page.context().cookies()).find((cookie) => /^__Host-ssd-[0-9a-f]{32}$/.test(cookie.name));
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, { headers: { origin, ...APP, cookie: `${session.name}=${session.value}` }, data: {} });
    expect(reply.status(), "ending the session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
  await setVisibility("visible");
  await expect(endedDialog(page)).toBeVisible();
}

async function signInAgain(page, who) {
  await endedDialog(page).getByLabel("Email").fill(who.email);
  await endedDialog(page).getByLabel("Password").fill(who.password);
  await endedDialog(page).getByRole("button", { name: "Sign in" }).click();
}

/** Nothing on the screen is wider than it, but for what scrolls in its own region. */
async function expectNoSidewaysScroll(page) {
  const wider = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(".my-account-backdrop, .my-account-panel, .access-token-backdrop, .access-token-panel")]
    .filter((element) => element.scrollWidth > element.clientWidth).map((element) => element.className || element.tagName));
  expect(wider, "wider than the screen").toEqual([]);
}

/** Every button, field and choice in `root` is at least 44 px high (standing rule 5); a choice is its whole label. */
async function expectTargets(page, root) {
  const small = await page.locator(root).evaluate((element) => [...element.querySelectorAll("button, input:not([hidden])")]
    .map((control) => (["radio", "checkbox"].includes(control.type) ? control.closest("label") : control))
    .filter((control) => control.getBoundingClientRect().height < 44).map((control) => control.textContent || control.type));
  expect(small, "targets under 44 px").toEqual([]);
}

const focusIn = (page, selector) => page.evaluate((root) => Boolean(document.activeElement?.closest(root)), selector);

tokenTest("Rows 'Create, read only, all projects' and 'The token used for real' (criteria 2, 3, 20, 57): a wrong password makes nothing; the right one makes a token, shown once, listed, that works until it is revoked here", async ({ page, context, playwright, origin }, testInfo) => {
  const chromium = testInfo.project.name === "chromium";
  if (chromium) await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await useOwnAddress(page, testInfo);
  const said = [];
  page.on("console", (message) => said.push(message.text()));
  const account = await newAccount(playwright, origin, testInfo, "real", "Rea Real");
  await openMyAccount(page, origin, account);
  await expect(section(page).getByText("A token lets an AI agent or another program act for you. It can never do more than you can, and you can revoke it at any time.")).toBeVisible();
  await expect(section(page).getByText("You have no access tokens.")).toBeVisible();

  await openPanel(page);
  await expect(panel(page).getByRole("radio", { name: "Read only. It can look at your projects and change nothing." })).toBeChecked();
  await expect(panel(page).getByRole("radio", { name: "All of my projects" })).toBeChecked();
  await expect(panel(page).getByLabel("Expires after this many days")).toHaveValue("90");
  await expect(panel(page).getByText("Tokens reach only projects you are a member of, even though you are an administrator.")).toHaveCount(0);
  await panel(page).getByLabel("Your current password").fill(WRONG_PASSWORD);
  await submit(page);
  const password = panel(page).getByLabel("Your current password");
  await expect(password).toBeFocused();
  await expect(password).toHaveAccessibleDescription(/That password is not correct\./);
  await expect(password).toHaveValue("");
  await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue(NAME);

  await password.fill(PASSWORD);
  await submit(page);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeFocused();
  const token = await tokenOnScreen(page);
  expect(/^ssat_[A-Za-z0-9_-]{43}$/.test(token), "the panel shows a token").toBe(true);
  await expect(panel(page).getByText("You will not see this token again. Copy it now and give it only to the agent it is for. Anyone who has it can use it.")).toBeVisible();
  // The address as the server stores it, which behind the tests' own server is not the one in the browser.
  const { apiAddress } = await (await context.request.get(`${origin}${TOKENS_PATH}`, { headers: APP })).json();
  expect(apiAddress).toMatch(/\/api\/v1\/$/);
  await expect(panel(page).getByLabel("API address")).toHaveValue(apiAddress);
  await expect(panel(page).getByLabel("MCP endpoint address")).toHaveCount(0);
  expect(await placesOf(page, token), "the token is on the page alone").toEqual(["document"]);
  expect(await askWithToken(origin, token)).toEqual({ status: 200, code: null });

  if (!chromium) await setClipboard(page, true);
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await expect(panel(page).getByTestId("access-token-copy-status")).toHaveText("Copied.");
  if (chromium) expect(await page.evaluate(() => navigator.clipboard.readText()) === token, "the clipboard holds the token").toBe(true);
  await panel(page).getByRole("button", { name: "Done" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(createButton(page)).toBeFocused();
  expect(await placesOf(page, token), "the token is gone").toEqual([]);

  const made = row(page, NAME);
  await expect(made.getByRole("cell").filter({ hasText: "Read only" })).toBeVisible();
  await expect(made).toContainText("All of my projects");
  await expect(made.getByTestId("access-token-state")).toHaveText("Active");
  await made.getByRole("button", { name: `Revoke ${NAME}` }).click();
  const question = section(page).getByRole("group", { name: `Revoke "${NAME}"?` });
  await question.getByRole("button", { name: "Revoke token" }).click();
  const status = section(page).getByRole("status");
  await expect(status).toHaveText(`"${NAME}" was revoked.`);
  await expect(status).toBeFocused();
  await expect(made.getByTestId("access-token-state")).toHaveText("Revoked");
  await expect(made.getByText("Never")).toHaveCount(0); // it was used
  await expect(made.getByRole("button")).toHaveCount(0);
  expect(await askWithToken(origin, token)).toEqual({ status: 401, code: "token_not_accepted" });
  expect(said.some((text) => text.includes(token)), "a console message holds the token").toBe(false);
});

tokenTest("Row 'Chosen projects; none chosen; an administrator' (criterion 2): chosen projects are sent, none is refused by its line, and an administrator is told what tokens reach", async ({ page, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin, SIGN_IN_ADMIN);
  await openPanel(page);
  await expect(panel(page).getByText("Tokens reach only projects you are a member of, even though you are an administrator.")).toBeVisible();
  await expect(panel(page).getByRole("radio", { name: "All of my projects" })).toHaveAccessibleDescription("Includes projects you join later, and leaves out those you leave.");
  await expect(panel(page).getByText("Approving, issuing, closing out and recording results always need a person.")).toBeVisible();
  await panel(page).getByRole("radio", { name: "Read and draft. It can also prepare changes in projects where you are an Editor." }).check();
  const chosen = panel(page).getByRole("radio", { name: "Chosen projects" });
  await expect(panel(page).getByRole("checkbox")).toHaveCount(0);
  await chosen.check();
  await expect(chosen).toHaveAccessibleDescription("If you are removed from a project, the token loses it for good.");
  await submit(page);
  const projects = panel(page).getByRole("group", { name: "Projects", exact: true });
  await expect(projects).toBeFocused();
  await expect(projects).toHaveAccessibleDescription(/Choose at least one project\./);
  expect(stub.created).toEqual([]);
  await panel(page).getByRole("checkbox", { name: "Lock house" }).check();
  await panel(page).getByRole("checkbox", { name: "Harbour offices" }).check();
  await expect(panel(page).getByText("Choose at least one project.")).toHaveCount(0);
  await submit(page);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeVisible();
  const [{ accountId, ...sent }] = stub.created;
  expect(typeof accountId).toBe("string");
  expect(sent).toEqual({ name: NAME, kind: "draft", projects: [uuid(1), uuid(3)], expiresInDays: 90, passwordSent: true });
});

tokenTest("Row 'Chosen projects', a member of none, a name that is not valid, and one that holds a token's prefix: each has its line, and many projects scroll in their own list", async ({ page, origin }) => {
  const stub = await answerTokens(page, { projects: [] });
  await openMyAccount(page, origin);
  await openPanel(page);
  await panel(page).getByRole("radio", { name: "Chosen projects" }).check();
  await expect(panel(page).getByText("You are not a member of any project yet.")).toBeVisible();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page)).toHaveCount(0);
  stub.list = { ...stub.list, projects: Array.from({ length: 60 }, (_, index) => ({ id: uuid(index), name: `Site ${index + 1}` })) };
  await page.reload();
  await showMyAccount(page);
  await openPanel(page);
  const name = panel(page).getByLabel("Name", { exact: true });
  await expect(name).toHaveAccessibleDescription('For example "Claude on my laptop". It is shown beside everything the token does.');
  await name.fill('a "quoted" name');
  await submit(page);
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(new RegExp(NAME_LINE.replace(/\./g, "\\.")));
  await name.fill("my ssat_ name");
  await panel(page).getByRole("radio", { name: "Chosen projects" }).check();
  const list = panel(page).getByRole("group", { name: "Chosen projects" });
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight && element.clientHeight <= 300), "the list scrolls by itself").toBe(true);
  await submit(page);
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(new RegExp(NAME_LINE.replace(/\./g, "\\.")));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  expect(stub.created).toEqual([]);
});

tokenTest("Name, the days and the password are marked required; submitted empty, each shows the panel's own line, focus is on the name, and nothing is sent", async ({ page, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await openPanel(page, { fill: false });
  const name = panel(page).getByLabel("Name", { exact: true });
  const days = panel(page).getByLabel("Expires after this many days");
  const password = panel(page).getByLabel("Your current password");
  for (const field of [name, days, password]) await expect(field).toHaveAttribute("required", "");
  await days.fill("");
  // The lines show only because the form was submitted: a browser's own check would have stopped it, with its bubble.
  await submit(page);
  await expect(name).toHaveAccessibleDescription(new RegExp(NAME_LINE.replace(/\./g, "\\.")));
  await expect(days).toHaveAccessibleDescription(/Enter a whole number of days from 1 to 365\./);
  await expect(password).toHaveAccessibleDescription(/Enter your current password\./);
  await expect(name).toBeFocused();
  expect(stub.created).toEqual([]);
});

tokenTest("Row 'The maximum at 30' (criterion 39): 30 is offered with 'At most 30 days'; a lower maximum found by the server is said by the days, and the hint follows it", async ({ page, origin }) => {
  const stub = await answerTokens(page, { maxDays: 30, defaultDays: 30 });
  await openMyAccount(page, origin);
  await openPanel(page);
  const days = panel(page).getByLabel("Expires after this many days");
  await expect(days).toHaveValue("30");
  await expect(days).toHaveAttribute("inputmode", "numeric");
  await expect(days).toHaveAccessibleDescription(/^At most 30 days\. It would expire on \d{1,2} \w+ \d{4}, \d{2}:\d{2}\.$/);
  await days.fill("31");
  await expect(days).toHaveAccessibleDescription("At most 30 days.");
  await submit(page);
  await expect(days).toBeFocused();
  await expect(days).toHaveAccessibleDescription(/Enter a whole number of days from 1 to 30\./);
  expect(stub.created).toEqual([]);
  await days.fill("25");
  stub.list = { ...stub.list, maxDays: 20, defaultDays: 20 };
  stub.onCreate = () => [400, refusal("token_expiry", { message: "Enter a whole number of days from 1 to 20. No token was created." })];
  await submit(page);
  await expect(days).toBeFocused();
  await expect(days).toHaveAccessibleDescription(/Enter a whole number of days from 1 to 20\. No token was created\./);
  await expect(days).toHaveAccessibleDescription(/At most 20 days\./);
  await expect(days).toHaveValue("25");
  await expect(panel(page).getByLabel("Your current password")).toHaveValue("");
  expect(stub.reads, "the list was read again").toBe(2);
});

tokenTest("Row 'A wrong password; 10 active; turned off meanwhile': the limit, agent access off and a lost project show their line; what was typed stays, but the password, and the section is read again", async ({ page, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await openPanel(page);
  await panel(page).getByRole("radio", { name: "Chosen projects" }).check();
  await panel(page).getByRole("checkbox", { name: "Harbour offices" }).check();
  await panel(page).getByRole("checkbox", { name: "Quay warehouse" }).check();
  // A refusal that only names the field: the page's own line stands by it, and it takes focus.
  for (const [field, control, line] of [
    ["currentPassword", panel(page).getByLabel("Your current password"), /Enter your current password\./],
    ["projects", panel(page).getByRole("group", { name: "Projects", exact: true }), /Choose at least one project\./],
  ]) {
    stub.onCreate = () => [400, refusal("invalid_input", { field })];
    await panel(page).getByLabel("Your current password").fill(PASSWORD);
    await submit(page);
    await expect(control).toHaveAccessibleDescription(line);
    await expect(control).toBeFocused();
  }
  const cases = [
    ["project_not_found", 404, "This project is not on this installation, or you do not have access to it.", { projects: PROJECTS.slice(1) }],
    ["token_limit", 409, "You have 10 active tokens, the most allowed. Revoke one first. No token was created.", { tokens: Array.from({ length: 10 }, () => entry()) }],
    ["agent_access_off", 403, "Agent access is off on this installation. An administrator can turn it on in Settings.", { enabled: false, tokens: [] }],
  ];
  for (const [index, [code, status, line, list]] of cases.entries()) {
    stub.list = { ...stub.list, ...list };
    stub.onCreate = () => [status, refusal(code)];
    await panel(page).getByLabel("Your current password").fill(PASSWORD);
    await submit(page);
    const alert = panel(page).getByRole("alert");
    await expect(alert).toHaveText(line);
    await expect(alert).toBeFocused();
    await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue(NAME);
    await expect(panel(page).getByLabel("Your current password")).toHaveValue("");
    await expect.poll(() => stub.reads, `the section is read again after ${code}`).toBe(index + 2);
    if (code === "token_limit") {
      await expect(section(page).getByText("You have 10 active tokens, the most allowed. Revoke one to create another.")).toHaveCount(1);
      await expect(section(page).locator("button", { hasText: "Create token" })).toHaveCount(0);
    }
  }
  // The project that is gone is no longer offered; the other choice stays.
  await expect(panel(page).getByRole("checkbox", { name: "Harbour offices" })).toHaveCount(0);
  await expect(panel(page).getByRole("checkbox", { name: "Quay warehouse" })).toBeChecked();
  expect(stub.created.at(-1).projects).toEqual([uuid(2)]);
  // Agent access is off now: no Create token to go back to, so the section's heading takes focus.
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(createButton(page)).toHaveCount(0);
  await expect(section(page).getByRole("heading", { name: "Access tokens" })).toBeFocused();
});

tokenTest("Row 'Close before copying; after copying' (criterion 3): Escape, Close and Done ask first; after a copy by the button, or of the whole token by keyboard, they close", async ({ page, origin }, testInfo) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  const question = panel(page).getByRole("heading", { name: CLOSE_QUESTION });
  const done = panel(page).getByRole("button", { name: "Done" });
  for (const close of [() => page.keyboard.press("Escape"), () => panel(page).getByRole("button", { name: "Close", exact: true }).click(), () => done.click()]) {
    await close();
    await expect(question).toBeFocused();
    await expect(panel(page).getByText("You will not see it again. You would have to revoke it and create another.")).toBeVisible();
    await expect(done).toHaveCount(0);
    expect(await tokenOnScreen(page) !== null, "the token stays on the screen").toBe(true);
    await page.keyboard.press("Escape"); // Go back
    await expect(done).toBeFocused();
    await expect(question).toHaveCount(0);
  }
  // Part of the token, and an address, do not count as a copy of it.
  await setClipboard(page, true);
  await panel(page).getByRole("button", { name: "Copy address" }).click();
  await expect(panel(page).getByTestId("api-address-copy-status")).toHaveText("Copied.");
  const copySelected = (from, to) => page.evaluate(([start, end]) => {
    const label = [...document.querySelectorAll(".access-token-panel label")].find((element) => element.textContent === "Access token");
    const field = document.getElementById(label.htmlFor);
    field.focus();
    field.setSelectionRange(start, end ?? field.value.length);
    field.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true }));
  }, [from, to]);
  await copySelected(0, 10);
  await copySelected(1, null);
  await page.keyboard.press("Escape");
  await expect(question).toBeFocused();
  await panel(page).getByRole("button", { name: "Go back" }).click();
  await expect(done).toBeFocused();
  // By keyboard: a real copy in Chromium, where a page may be sent one.
  if (testInfo.project.name === "chromium") {
    await copySelected(0, 0);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+C");
  } else await copySelected(0, null);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(myAccount(page)).toBeVisible();

  await createToken(page);
  await done.click();
  await panel(page).getByRole("button", { name: "Close anyway" }).click();
  await expect(panel(page)).toHaveCount(0);
  await createToken(page);
  await setClipboard(page, true);
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await expect(panel(page).getByTestId("access-token-copy-status")).toHaveText("Copied.");
  await panel(page).getByRole("button", { name: "Close", exact: true }).click();
  await expect(panel(page)).toHaveCount(0);

  // Copied while the question is open: there is nothing left to ask.
  await createToken(page);
  await page.keyboard.press("Escape");
  await expect(question).toBeFocused();
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await expect(panel(page).getByTestId("access-token-copy-status")).toHaveText("Copied.");
  await expect(question).toHaveCount(0);
  await expect(done).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

tokenTest("Row 'Copy refused by the browser': the token is selected and the line says to copy it; an address is too, with its own line; neither counts as copied; a late answer is dropped", async ({ page, origin }) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  await setClipboard(page, false);
  const status = panel(page).getByTestId("access-token-copy-status");
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await expect(status).toHaveText("Could not copy. Select the token and copy it yourself.");
  expect(await wholeSelected(page, "Access token"), "the whole token is selected").toBe(true);
  await panel(page).getByRole("button", { name: "Copy address" }).click();
  await expect.poll(() => wholeSelected(page, "API address"), "the whole address is selected").toBe(true);
  const addressStatus = panel(page).getByTestId("api-address-copy-status");
  await expect(addressStatus).toHaveText("Could not copy. Select the address and copy it yourself.");
  await expect(addressStatus).toHaveAttribute("role", "status");
  expect(await addressStatus.evaluate((element, other) => getComputedStyle(element).color === getComputedStyle(document.querySelector(other)).color, '[data-testid="access-token-copy-status"]'), "in the colour of the token's own line").toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("heading", { name: CLOSE_QUESTION })).toBeFocused();
  await page.keyboard.press("Escape");
  // The first press's refusal comes after the second press was accepted.
  await page.evaluate(() => {
    let press = 0;
    window.__refuseFirst = null;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: () => { press += 1; return press === 1 ? new Promise((_, reject) => { window.__refuseFirst = () => reject(new Error("denied")); }) : Promise.resolve(); },
    } });
  });
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await panel(page).getByRole("button", { name: "Copy token" }).click();
  await expect(status).toHaveText("Copied.");
  await page.evaluate(() => new Promise((resolve) => { window.__refuseFirst(); setTimeout(resolve, 50); }));
  await expect(status).toHaveText("Copied.");
});

tokenTest("A click or a tap on the new token leaves the whole of it selected, in WebKit too (whole-story review, finding 4)", async ({ page, origin }, testInfo) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  const presses = { click: (x, y) => page.mouse.click(x, y) };
  if (testInfo.project.use.hasTouch) presses.tap = (x, y) => page.touchscreen.tap(x, y);
  for (const [name, press] of Object.entries(presses)) {
    await panel(page).getByRole("button", { name: "Copy token" }).focus();
    await press(...await middleOfToken(page));
    await page.waitForTimeout(100); // WebKit puts its caret in after the focus event
    expect(await wholeSelected(page, "Access token"), `the whole token is selected after a ${name}`).toBe(true);
    await page.waitForTimeout(500); // a press of its own, not the second half of a double click
    await press(...await middleOfToken(page));
    await page.waitForTimeout(100);
    expect(await wholeSelected(page, "Access token"), `and after another ${name}, with focus there already, as a refused copy leaves it`).toBe(true);
  }
});

tokenTest("A second Copy (whole-story review, finding 5): the line empties and says Copied. again, for the token and for an address; with no clipboard at all a second press never empties it", async ({ page, origin }) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  const copies = [["Copy token", "access-token-copy-status", "Could not copy. Select the token and copy it yourself."], ["Copy address", "api-address-copy-status", "Could not copy. Select the address and copy it yourself."]];
  for (const [name, testId, failed] of copies) {
    const button = panel(page).getByRole("button", { name });
    const status = panel(page).getByTestId(testId);
    await holdClipboard(page);
    await button.click();
    await endCopy(page);
    await expect(status).toHaveText("Copied.");
    await button.click();
    await expect(status, `${name}: empty while the second copy waits`).toHaveText("");
    await endCopy(page);
    await expect(status).toHaveText("Copied.");

    await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
    await button.click();
    await expect(status).toHaveText(failed);
    await status.evaluate((element) => {
      window.__statusTexts = [];
      new MutationObserver(() => window.__statusTexts.push(element.textContent)).observe(element, { childList: true, characterData: true, subtree: true });
    });
    await button.click();
    await page.waitForTimeout(100);
    await expect(status).toHaveText(failed);
    expect(await page.evaluate(() => window.__statusTexts), `${name}: a repeated failure is not announced again`).toEqual([]);
  }
  // Copied once, so it closes without a question, whatever became of a later press.
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

tokenTest("An address that changes while the panel is open (whole-story review, finding 5): read again after a sign-in in place, it starts afresh, with no Copied. beside it", async ({ page, playwright, origin }) => {
  const stub = await answerTokens(page, { mcpAddress: "https://survey.example.com/mcp" });
  await openMyAccount(page, origin);
  await createToken(page);
  await setClipboard(page, true);
  const statuses = ["api-address-copy-status", "mcp-address-copy-status"].map((testId) => panel(page).getByTestId(testId));
  for (const [index, status] of statuses.entries()) {
    await panel(page).getByRole("button", { name: "Copy address" }).nth(index).click();
    await expect(status).toHaveText("Copied.");
  }
  await endSessionUnderPage(page, playwright, origin);
  stub.list = { ...stub.list, apiAddress: "https://moved.example.com/api/v1/", mcpAddress: "https://moved.example.com/mcp" };
  await signInAgain(page, person);
  await expect(panel(page).getByLabel("API address")).toHaveValue("https://moved.example.com/api/v1/");
  await expect(panel(page).getByLabel("MCP endpoint address")).toHaveValue("https://moved.example.com/mcp");
  for (const status of statuses) await expect(status, "what was copied is not the address shown now").toHaveText("");
});

tokenTest("A copy accepted under the closing question (whole-story review, finding 7): the question goes, and Done has focus when focus was in it; elsewhere focus stays", async ({ page, origin }) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  const question = panel(page).getByRole("heading", { name: CLOSE_QUESTION });
  const button = (name) => panel(page).getByRole("button", { name, exact: true });
  for (const [focused, after] of [[null, "Done"], ["Close anyway", "Done"], ["Copy address", "Copy address"]]) {
    await createToken(page);
    await holdClipboard(page);
    await button("Copy token").click();
    await button("Done").click();
    await expect(question).toBeFocused();
    if (focused) await button(focused).focus();
    await endCopy(page);
    await expect(question).toHaveCount(0);
    await expect(panel(page).getByTestId("access-token-copy-status")).toHaveText("Copied.");
    await expect(button(after), `focus was on ${focused ?? "the question"}`).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  }
  // Refused, the question stays, and the token is selected to be copied by hand.
  await createToken(page);
  await holdClipboard(page);
  await button("Copy token").click();
  await button("Done").click();
  await expect(question).toBeFocused();
  await endCopy(page, false);
  await expect(question).toBeVisible();
  expect(await wholeSelected(page, "Access token"), "the whole token is selected").toBe(true);
});

tokenTest("Row 'The MCP address' (D-20): once the reply has one, a second address stands under the first, each with its own Copy; the token's field is read only and keeps nothing (axe, shared classes)", async ({ page, origin }, testInfo) => {
  const chromium = testInfo.project.name === "chromium";
  await answerTokens(page, { mcpAddress: "https://survey.example.com/mcp" });
  await openMyAccount(page, origin);
  await openPanel(page);
  await panel(page).getByRole("radio", { name: "Chosen projects" }).check();
  if (chromium) await expectSharedClasses(page, { within: ".access-token-panel" });
  await expectAccessible(page, ".access-token-panel");
  await panel(page).getByRole("radio", { name: "All of my projects" }).check();
  await submit(page);
  await expect(panel(page).getByLabel("API address")).toHaveValue("https://survey.example.com/api/v1/");
  await expect(panel(page).getByLabel("MCP endpoint address")).toHaveValue("https://survey.example.com/mcp");
  const copies = panel(page).getByRole("button", { name: "Copy address" });
  await expect(copies).toHaveCount(2);
  await expect(copies.nth(0)).toHaveAccessibleDescription("API address");
  await expect(copies.nth(1)).toHaveAccessibleDescription("MCP endpoint address");
  const kept = await page.evaluate(() => {
    const label = [...document.querySelectorAll(".access-token-panel label")].find((element) => element.textContent === "Access token");
    const field = document.getElementById(label.htmlFor);
    return { readOnly: field.readOnly, spellcheck: field.spellcheck, autocomplete: field.autocomplete, name: field.name, form: field.form !== null, data: Object.keys(field.dataset) };
  });
  expect(kept).toEqual({ readOnly: true, spellcheck: false, autocomplete: "off", name: "", form: false, data: [] });
  if (chromium) await expectSharedClasses(page, { within: ".access-token-panel" });
  await expectAccessible(page, ".access-token-panel");
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("heading", { name: CLOSE_QUESTION })).toBeFocused();
  if (chromium) await expectSharedClasses(page, { within: ".access-token-panel" });
  await expectAccessible(page, ".access-token-panel");
});

tokenTest("Row 'Off' (criterion 20): the line, no Create token, and the tokens with a Revoke that works", async ({ page, origin }) => {
  const stub = await answerTokens(page, { enabled: false, tokens: [entry({ name: "Kept while off" })] });
  await openMyAccount(page, origin);
  await expect(section(page).getByText("Agent access is turned off for this installation.")).toBeVisible();
  await expect(createButton(page)).toHaveCount(0);
  await row(page, "Kept while off").getByRole("button", { name: "Revoke Kept while off" }).click();
  await section(page).getByRole("button", { name: "Revoke token" }).click();
  await expect(section(page).getByRole("status")).toHaveText('"Kept while off" was revoked.');
  expect(stub.revoked.map((input) => Object.keys(input).sort())).toEqual([["accountId", "tokenId"]]);
  await expect(row(page, "Kept while off").getByTestId("access-token-state")).toHaveText("Revoked");
});

tokenTest("Row 'Expiring in 8 and 6 days; expired; revoked by each reason' (criterion 20): columns, chips with a shape, reasons, greyed rows, and what each token reaches (axe, shared classes)", async ({ page, origin }, testInfo) => {
  const lowered = "The longest lifetime was lowered.";
  const rows = [
    [{ name: "In 8 days", expiresAt: at(8 * DAY), kind: "draft", lastUsedAt: at(-DAY) }, "Active", null],
    [{ name: "In 6 days", expiresAt: at(6 * DAY), expiryLowered: true }, "Expires soon", null],
    [{ name: "Passed since", expiresAt: at(-1000) }, "Expired", null],
    [{ name: "Ended early", expiresAt: at(-DAY), state: "expired", expiryLowered: true, reach: "chosen", projects: [PROJECTS[0], PROJECTS[2]] }, "Expired", lowered],
    [{ name: "By me", state: "revoked", reason: "owner", reach: "chosen" }, "Revoked", null],
    [{ name: "By admin", state: "revoked", reason: "administrator" }, "Revoked", "Revoked by an administrator."],
    [{ name: "By deactivation", state: "revoked", reason: "deactivated" }, "Revoked", "The account was deactivated."],
    [{ name: "By a link", state: "revoked", reason: "reset_link" }, "Revoked", "A password reset link was used."],
    [{ name: "By a code", state: "revoked", reason: "recovery_code" }, "Revoked", "An administrator recovery code was used."],
    [{ name: "Ran its time", expiresAt: at(-2 * DAY), state: "expired" }, "Expired", null],
  ];
  await answerTokens(page, { tokens: rows.map(([over]) => entry(over)) });
  await openMyAccount(page, origin);
  const region = section(page).getByRole("region", { name: "Your access tokens" });
  await expect(region).toHaveAttribute("tabindex", "0");
  await expect(region.getByRole("columnheader")).toHaveText(["Name", "Kind", "Projects", "Expires", "Created", "Last used", "State", "Revoke"]);
  await expect(region.getByRole("columnheader", { name: "Revoke", exact: true }).locator(".sr-only"), "read, and not seen").toHaveText("Revoke");
  for (const [{ name }, chip, line] of rows) {
    const shown = row(page, name);
    const state = shown.getByTestId("access-token-state");
    await expect(state, name).toHaveText(chip);
    await expect(state.locator("svg"), "a shape beside the label").toHaveCount(1);
    await expect(shown.locator("td").nth(5).locator("p"), `under the chip of ${name}`).toHaveText(line === null ? [] : [line]);
    const live = chip === "Active" || chip === "Expires soon";
    // The server alone says whether a token still works: this device's clock may run ahead.
    await expect(shown.getByRole("button"), `Revoke of ${name}`).toHaveCount(live || name === "Passed since" ? 1 : 0);
    expect(await shown.getAttribute("data-ended")).toBe(live ? null : "true");
  }
  const colour = (name) => row(page, name).locator("td").first().evaluate((cell) => getComputedStyle(cell).color);
  expect(await colour("By me"), "an ended row is greyed").not.toBe(await colour("In 8 days"));
  await expect(row(page, "In 6 days").locator("td").nth(2).locator("p"), "a moved expiry is explained under its date").toHaveText(lowered);
  await expect(row(page, "In 8 days")).toContainText("Read and draft");
  await expect(row(page, "In 8 days").getByText("Never")).toHaveCount(0);
  await expect(row(page, "In 6 days").getByText("Never")).toHaveCount(1);
  await expect(row(page, "In 6 days").locator("td").nth(1)).toHaveText("All of my projects");
  await expect(row(page, "Ended early").locator("td").nth(1)).toHaveText("Harbour offices, Lock house");
  await expect(row(page, "By me").locator("td").nth(1)).toHaveText("None left");
  await expect(region.locator("th bdi")).toHaveText(rows.map(([{ name }]) => name));
  await expect(row(page, "Ended early").locator("td bdi")).toHaveText(["Harbour offices", "Lock house"]);
  // Ten rows, of which two count towards the ten allowed.
  await expect(region.locator("tbody tr")).toHaveCount(10);
  await expect(createButton(page)).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: '[data-testid="access-tokens"]' });
  await expectAccessible(page, '[data-testid="access-tokens"]');
});

tokenTest("Row 'Revoke, Keep it; twice in two tabs': the question takes focus, Keep it gives it back; one already revoked in another tab reads the same", async ({ page, origin }, testInfo) => {
  const token = entry({ name: "Two tabs" });
  const stub = await answerTokens(page, { tokens: [token] });
  await openMyAccount(page, origin);
  const revoke = row(page, "Two tabs").getByRole("button", { name: "Revoke Two tabs" });
  await revoke.click();
  const question = section(page).getByRole("heading", { name: 'Revoke "Two tabs"?' });
  await expect(question).toBeFocused();
  await expect(question.locator("bdi")).toHaveText("Two tabs");
  const made = await row(page, "Two tabs").locator("td").nth(3).innerText();
  await expect(section(page).getByRole("group").locator("p")).toHaveText([`Created ${made}.`, QUESTION_TEXT]);
  await expectAccessible(page, '[data-testid="access-tokens"]');
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: '[data-testid="access-tokens"]' });
  await section(page).getByRole("button", { name: "Keep it" }).click();
  await expect(revoke).toBeFocused();
  await expect(question).toHaveCount(0);
  expect(stub.revoked).toEqual([]);
  // Another tab revoked it meanwhile: the server answers the entry as it is.
  await revoke.click();
  const reads = stub.reads;
  await section(page).getByRole("button", { name: "Revoke token" }).click();
  const status = section(page).getByRole("status");
  await expect(status).toHaveText('"Two tabs" was revoked.');
  await expect(status.locator("bdi")).toHaveText("Two tabs");
  await expect(status).toBeFocused();
  expect(stub.revoked).toEqual([{ accountId: expect.any(String), tokenId: token.id }]);
  await expect.poll(() => stub.reads, "the list is read again").toBe(reads + 1);
  // It goes as Create token is pressed: it would stand beside a new token of the same name.
  await openPanel(page, { fill: false });
  await expect(section(page).getByText('"Two tabs" was revoked.')).toHaveCount(0);
  await page.keyboard.press("Escape");
  // One that had expired when the request came stays expired, and the line says so.
  stub.list = { ...stub.list, tokens: [entry({ name: "Ran out" })] };
  await page.reload();
  await showMyAccount(page);
  stub.onRevoke = () => { stub.list = { ...stub.list, tokens: [{ ...stub.list.tokens[0], expiresAt: at(-1000), state: "expired" }] }; return [200, { entry: stub.list.tokens[0] }]; };
  await row(page, "Ran out").getByRole("button").click();
  await section(page).getByRole("button", { name: "Revoke token" }).click();
  await expect(row(page, "Ran out").getByTestId("access-token-state")).toHaveText("Expired");
  await expect(status).toHaveText('"Ran out" had already expired.');
  await expect(status.locator("bdi")).toHaveText("Ran out");
  await expect(status).toBeFocused();
});

tokenTest("Row 'Two tokens of one name' (build 12b): each question says when its own token was made, and the one confirmed is the one sent", async ({ page, origin }) => {
  const tokens = [2, 40].map((days) => entry({ name: "Same name", createdAt: at(-days * DAY) }));
  const stub = await answerTokens(page, { tokens });
  await openMyAccount(page, origin);
  const question = section(page).getByRole("group", { name: 'Revoke "Same name"?', exact: true });
  await expectCreatedLines(section(page).getByRole("region", { name: "Your access tokens" }), question, "Same name", QUESTION_TEXT);
  await question.getByRole("button", { name: "Revoke token" }).click();
  await expect(section(page).getByRole("status")).toHaveText('"Same name" was revoked.');
  expect(stub.revoked.map(({ tokenId }) => tokenId)).toEqual([tokens[1].id]);
});

tokenTest("Whose list it is: another account's list is never shown; the page reads the session, as when the account changed, and the section says that it could not be loaded, with Try again", async ({ page, origin }) => {
  const stub = await answerTokens(page, { accountId: "somebody-else", tokens: [entry({ name: "Not yours" })] });
  let sessionReads = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session" && stub.reads > 0) sessionReads += 1; });
  await openMyAccount(page, origin);
  await expect(section(page).getByText(LOAD_FAILED)).toBeVisible();
  await expect.poll(() => sessionReads, "the session is read").toBeGreaterThan(0);
  await expect(section(page).getByText("Not yours")).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);
  const { accountId: _other, ...list } = stub.list;
  stub.list = { ...list, tokens: [entry({ name: "Yours" })] };
  await section(page).getByRole("button", { name: "Try again" }).click();
  await expect(row(page, "Yours")).toBeVisible();
  await expect(section(page).getByText(LOAD_FAILED)).toHaveCount(0);
});

tokenTest("A longest lifetime of 1 day: the hint reads At most 1 day.", async ({ page, origin }) => {
  await answerTokens(page, { maxDays: 1, defaultDays: 1 });
  await openMyAccount(page, origin);
  await openPanel(page, { fill: false });
  const days = panel(page).getByLabel("Expires after this many days");
  await expect(days).toHaveAccessibleDescription(/^At most 1 day\. It would expire on /);
  await days.fill("2");
  await expect(days).toHaveAccessibleDescription("At most 1 day.");
});

tokenTest("Row 'Revoke, no answer': the list is read again and the line says so; while that read fails its own line stands, and Try again brings the other", async ({ page, origin }) => {
  const stub = await answerTokens(page, { tokens: [entry({ name: "Unsure" })] });
  await openMyAccount(page, origin);
  const press = async () => {
    await row(page, "Unsure").getByRole("button", { name: "Revoke Unsure" }).click();
    await section(page).getByRole("button", { name: "Revoke token" }).click();
  };
  const alert = section(page).getByRole("alert").filter({ hasText: "Not known" });
  stub.onRevoke = () => "abort";
  await press();
  await expect(alert).toHaveText(REVOKE_UNKNOWN);
  await expect(alert).toBeFocused();
  expect([stub.reads, stub.revoked.length], "read again, sent once").toEqual([2, 1]);
  await expect(row(page, "Unsure").getByRole("button")).toHaveCount(1);
  stub.onRevoke = () => [500, refusal("internal_error")];
  stub.failReads = true;
  await press();
  await expect(section(page).getByText(LOAD_FAILED)).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(row(page, "Unsure"), "the list as last read stays").toBeVisible();
  const again = section(page).getByRole("button", { name: "Try again" });
  await expect(again).toBeFocused();
  stub.failReads = false;
  await again.click();
  await expect(alert).toHaveText(REVOKE_UNKNOWN);
  await expect(alert).toBeFocused();
  await expect(section(page).getByText(LOAD_FAILED)).toHaveCount(0);
  // One that is not there: its sentence, and the list is read again.
  stub.onRevoke = () => { stub.list = { ...stub.list, tokens: [] }; return [404, refusal("access_token_not_found")]; };
  await press();
  await expect(section(page).getByRole("alert").filter({ hasText: "There is no such access token." })).toBeFocused();
  await expect(section(page).getByText("You have no access tokens.")).toBeVisible();
});

tokenTest("Row 'Revoke, no answer', then Create token: the line never takes focus out of the open panel; it is shown, with focus, as the panel closes, or by the next read that succeeds", async ({ page, origin }) => {
  const stub = await answerTokens(page, { tokens: [entry({ name: "Unsure" })] });
  await openMyAccount(page, origin);
  stub.onRevoke = () => "abort";
  const line = section(page).getByText(REVOKE_UNKNOWN);
  const again = section(page).getByRole("button", { name: "Try again" });
  const revokeUnread = async () => {
    stub.failReads = true;
    await row(page, "Unsure").getByRole("button", { name: "Revoke Unsure" }).click();
    await section(page).getByRole("button", { name: "Revoke token" }).click();
    await expect(again).toBeFocused();
  };
  await revokeUnread();
  await openPanel(page);
  stub.failReads = false;
  await submit(page);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeVisible();
  await expect(section(page).getByText(LOAD_FAILED), "the list was read").toHaveCount(0);
  expect(await focusIn(page, ".access-token-panel"), "focus stays in the panel").toBe(true);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeFocused();
  await expect(line).toHaveCount(0);
  await page.keyboard.press("Escape");
  await panel(page).getByRole("button", { name: "Close anyway" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(line).toBeVisible();
  await expect(section(page).getByRole("alert").filter({ hasText: REVOKE_UNKNOWN })).toBeFocused();

  // No read succeeded while the panel was open: the line waits for one, and focus goes back to the button.
  await revokeUnread();
  await openPanel(page, { fill: false });
  await page.keyboard.press("Escape");
  await expect(createButton(page)).toBeFocused();
  await expect(line).toHaveCount(0);
  stub.failReads = false;
  await again.click();
  await expect(section(page).getByRole("alert").filter({ hasText: REVOKE_UNKNOWN })).toBeFocused();
});

tokenTest("No answer to Create: the line, the list read again, nothing sent twice; the password must be typed again", async ({ page, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await openPanel(page);
  stub.onCreate = () => { stub.list = { ...stub.list, tokens: [entry({ name: NAME })] }; return "abort"; };
  await submit(page);
  const alert = panel(page).getByRole("alert");
  await expect(alert).toHaveText(CREATE_UNKNOWN);
  await expect(alert).toBeFocused();
  await expect(panel(page).getByLabel("Your current password")).toHaveValue("");
  await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue(NAME);
  await expect(section(page).locator("tbody tr")).toHaveCount(1);
  await submit(page);
  await expect(panel(page).getByLabel("Your current password")).toHaveAccessibleDescription(/Enter your current password\./);
  expect(stub.created.length, "sent once").toBe(1);
  await panel(page).getByLabel("Your current password").fill(PASSWORD);
  stub.onCreate = () => [500, refusal("internal_error")];
  await submit(page);
  await expect.poll(() => stub.created.length).toBe(2);
  await expect(alert).toHaveText(CREATE_UNKNOWN);
});

tokenTest("Create, may have been saved: the token was really made and its reply lost; the line, the list read again with the token, and nothing sent again (story 12.1, E01-REQ-13)", async ({ page, playwright, origin }, testInfo) => {
  const maker = await newAccount(playwright, origin, testInfo, "maybe", "May Maker");
  await openMyAccount(page, origin, maker);
  await openPanel(page);
  const sent = await answerInTurn(page, TOKENS_PATH, [madeButNotKnown()]);
  await submit(page);
  await expect(panel(page).getByRole("alert")).toHaveText(CREATE_UNKNOWN);
  await expect(section(page).locator("tbody tr")).toHaveCount(1);
  await expect(section(page).locator("tbody tr")).toContainText(NAME);
  await expectNoneSentByItself(page, sent, 1);
  await expect(panel(page).getByRole("alert")).toHaveText(CREATE_UNKNOWN);
});

tokenTest("A failed read has its own line and Try again, and leaves the rest of My account usable; the password change and Sign out everywhere else each say that tokens keep working", async ({ page, playwright, origin }) => {
  await signInWithPassword(playwright, origin, person); // another session, so that Sign out everywhere else shows
  const stub = await answerTokens(page);
  stub.failReads = true;
  await openMyAccount(page, origin);
  await expect(section(page).getByText(LOAD_FAILED)).toBeVisible();
  await expect(createButton(page)).toHaveCount(0);
  await expect(page.getByTestId("account-password").getByText(KEEP_WORKING)).toBeVisible();
  await expect(page.getByTestId("account-sessions-section").getByText(KEEP_WORKING)).toBeVisible();
  await expect(page.getByTestId("account-sessions-section").getByRole("button", { name: "Sign out everywhere else" })).toBeVisible();
  await expect(myAccount(page).getByRole("button", { name: "Save name" })).toBeEnabled();
  await expectAccessible(page, '[data-testid="access-tokens"]');
  stub.failReads = false;
  await section(page).getByRole("button", { name: "Try again" }).click();
  await expect(section(page).getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(createButton(page)).toBeVisible();
  await expect(section(page).getByRole("heading", { name: "Access tokens" })).toBeFocused();
  // A change that worked shows by itself, though the read after it fails.
  stub.failReads = true;
  await createToken(page);
  await page.keyboard.press("Escape");
  await panel(page).getByRole("button", { name: "Close anyway" }).click();
  await expect(section(page).getByText(LOAD_FAILED)).toBeVisible();
  await expect(row(page, NAME).getByTestId("access-token-state")).toHaveText("Active");
  const reads = stub.reads;
  await row(page, NAME).getByRole("button").click();
  await section(page).getByRole("button", { name: "Revoke token" }).click();
  await expect(row(page, NAME).getByTestId("access-token-state")).toHaveText("Revoked");
  await expect(row(page, NAME).getByRole("button")).toHaveCount(0);
  await expect.poll(() => stub.reads).toBe(reads + 1);
  await expect(section(page).getByText(LOAD_FAILED)).toBeVisible();
});

tokenTest("Held while sending: with Create in flight Escape, Close and Cancel do nothing and it is sent once; with Revoke in flight My account stays open", async ({ page, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await openPanel(page);
  let release;
  const hold = () => { stub.hold = new Promise((resolve) => { release = resolve; }); };
  hold();
  await submit(page);
  const sending = panel(page).getByRole("button", { name: "Creating…" });
  await expect(sending).toHaveAttribute("aria-disabled", "true");
  await sending.click({ force: true });
  await page.keyboard.press("Escape");
  for (const name of ["Close", "Cancel"]) await panel(page).getByRole("button", { name, exact: true }).click({ force: true });
  await expect(panel(page)).toBeVisible();
  release();
  await expect(panel(page).getByRole("heading", { name: READY })).toBeVisible();
  expect(stub.created.length, "sent once").toBe(1);
  await page.keyboard.press("Escape");
  await panel(page).getByRole("button", { name: "Close anyway" }).click();
  hold();
  await row(page, NAME).getByRole("button").click();
  await section(page).getByRole("button", { name: "Revoke token" }).click();
  await expect.poll(() => stub.revoked.length).toBe(1);
  await section(page).getByRole("button", { name: "Revoke token" }).click({ force: true });
  await section(page).getByRole("button", { name: "Keep it" }).click({ force: true });
  await page.keyboard.press("Escape");
  await expect(section(page).getByRole("button", { name: "Keep it" })).toBeVisible();
  release();
  await expect(section(page).getByRole("status")).toHaveText(`"${NAME}" was revoked.`);
  expect(stub.revoked.length, "sent once").toBe(1);
  await page.keyboard.press("Escape");
  await expect(myAccount(page)).toHaveCount(0);
});

tokenTest("Two panels: Tab goes round inside Create token both ways, Escape closes it alone and gives focus back, and the set-up-only dialog closes both", async ({ page, origin }) => {
  await answerTokens(page);
  await openMyAccount(page, origin);
  await openPanel(page, { fill: false });
  await page.keyboard.press("Shift+Tab");
  await expect(panel(page).getByRole("button", { name: "Cancel" })).toBeFocused();
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press(key);
      expect(await focusIn(page, ".access-token-panel"), `${key} ${press + 1} stays in the panel`).toBe(true);
    }
  }
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(myAccount(page)).toBeVisible();
  await expect(createButton(page)).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await focusIn(page, ".my-account-panel"), "My account has its keys again").toBe(true);
  await openPanel(page, { fill: false });
  await page.evaluate(() => window.dispatchEvent(new Event("site-survey-design:two-step-dialog-opened")));
  await expect(panel(page)).toHaveCount(0);
  await expect(myAccount(page)).toHaveCount(0);
});

tokenTest("The session ends with My account alone open: signed in again as the same person, the tokens are read again", async ({ page, playwright, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  expect(stub.reads).toBe(1);
  stub.list = { ...stub.list, tokens: [entry({ name: "Made meanwhile" })] };
  await endSessionUnderPage(page, playwright, origin);
  await signInAgain(page, person);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(row(page, "Made meanwhile")).toBeVisible();
  expect(stub.reads, "read again once").toBe(2);
});

tokenTest("The session ends while the token is on the screen: signed in again as the same person the panel stays and My account and its tokens are read again; a sign-out removes it", async ({ page, playwright, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  await expect.poll(() => stub.reads).toBe(2);
  await endSessionUnderPage(page, playwright, origin);
  // The session-ended dialog is above both panels: Escape closes none, and Tab stays in it.
  await page.keyboard.press("Escape");
  for (let press = 0; press < 8; press += 1) await page.keyboard.press("Tab");
  expect(await focusIn(page, ".access-token-panel, .my-account-panel"), "Tab stays in the dialog above").toBe(false);
  await expect(panel(page)).toHaveCount(1);
  const accountRead = page.waitForResponse((reply) => new URL(reply.url()).pathname === "/api/v1/account");
  await signInAgain(page, person);
  await expect(endedDialog(page)).toHaveCount(0);
  await accountRead;
  await expect.poll(() => stub.reads, "the tokens are read again").toBe(3);
  await expect(panel(page).getByRole("heading", { name: READY })).toBeVisible();
  expect(await tokenOnScreen(page) === stub.token, "the same token is still shown").toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("heading", { name: CLOSE_QUESTION })).toBeFocused();

  await endSessionUnderPage(page, playwright, origin);
  await endedDialog(page).getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  expect(await placesOf(page, stub.token), "the token is gone").toEqual([]);
});

tokenTest("The session ends while the token is on the screen: another account signed in removes it", async ({ page, playwright, origin }) => {
  const stub = await answerTokens(page);
  await openMyAccount(page, origin);
  await createToken(page);
  await endSessionUnderPage(page, playwright, origin);
  await signInAgain(page, SIGN_IN_ADMIN);
  await expect(page.getByTestId("account-name")).toHaveText(SIGN_IN_ADMIN.name);
  await expect(panel(page)).toHaveCount(0);
  expect(await placesOf(page, stub.token), "the token is gone").toEqual([]);
});

tokenTest("A read of the tokens that this dialog's own change of the session crossed, answered as signed out, is made again and says nothing", async ({ page, playwright, origin }) => {
  await signInWithPassword(playwright, origin, person); // another session, for Sign out everywhere else
  const stub = await answerTokens(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let first = true;
  await page.route((url) => url.pathname === TOKENS_PATH, async (route) => {
    if (!first) return route.fallback();
    first = false;
    await held;
    return route.fulfill({ status: 401, json: refusal("not_signed_in") });
  });
  await openMyAccount(page, origin, person, { read: false });
  await page.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(page.getByTestId("account-sessions-status")).toHaveText(/^(Signed out of|No other session)/);
  release();
  await expect(createButton(page)).toBeVisible();
  await expect(section(page).getByText(LOAD_FAILED)).toHaveCount(0);
  expect(stub.reads, "read again").toBe(1);
});

tokenTest("Refused as another account, or as signed out while still signed in: the line shows in the panel and by the list, what was typed stays, and the page reads the session", async ({ page, origin }) => {
  const stub = await answerTokens(page, { tokens: [entry({ name: "Kept" })] });
  await openMyAccount(page, origin);
  await openPanel(page);
  const alert = panel(page).getByRole("alert");
  const sessionRead = () => page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session");
  const otherAccount = "This page was showing a different account from the one now signed in. Nothing was changed.";
  for (const [code, status, line] of [
    ["account_changed", 409, otherAccount],
    ["not_signed_in", 401, RENEWED],
  ]) {
    stub.onCreate = () => [status, refusal(code)];
    const session = sessionRead();
    await panel(page).getByLabel("Your current password").fill(PASSWORD);
    await submit(page);
    await session;
    await expect(alert).toHaveText(line);
    await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue(NAME);
    await expect(panel(page).getByLabel("Your current password")).toHaveValue("");
  }
  await page.keyboard.press("Escape");
  await row(page, "Kept").getByRole("button").click();
  for (const [code, status, line] of [["account_changed", 409, otherAccount], ["not_signed_in", 401, RENEWED]]) {
    stub.onRevoke = () => [status, refusal(code)];
    const session = sessionRead();
    await section(page).getByRole("button", { name: "Revoke token" }).click();
    await session;
    await expect(section(page).getByRole("alert")).toHaveText(line);
    await expect(section(page).getByRole("button", { name: "Keep it" })).toBeVisible();
  }
  // An earlier refusal goes as Create token is pressed.
  await openPanel(page, { fill: false });
  await expect(section(page).getByText(RENEWED)).toHaveCount(0);
});

tokenTest("Row 'A phone; keyboard only': on a phone's width nothing is wider than the screen, targets are 44 px and the name, with a line beside it (build 12b), stays in place while the list scrolls; every control is reached by keyboard, and a token is made and revoked with it alone", async ({ page, origin }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  const longName = `Long${"name".repeat(28)}`;
  await answerTokens(page, { mcpAddress: "https://survey.example.com/mcp", projects: [{ id: uuid(1), name: longName }], tokens: [entry({ name: "W".repeat(80) })] });
  await openMyAccount(page, origin);
  /** Presses `key` until what has focus is named `text`. The error names no element, since one may hold the token. */
  const tabTo = async (text, key = "Tab") => {
    for (let press = 0; press < 60; press += 1) {
      const found = await page.evaluate((wanted) => {
        const active = document.activeElement;
        return (active?.labels?.[0]?.textContent ?? active?.getAttribute("aria-label") ?? active?.textContent ?? "") === wanted;
      }, text);
      if (found) return;
      await page.keyboard.press(key);
    }
    throw new Error(`"${text}" was not reached by ${key}.`);
  };
  await expectNoSidewaysScroll(page);
  await expectTargets(page, '[data-testid="access-tokens"]');
  await expectNameStaysInPlace(section(page).getByRole("region", { name: "Your access tokens" }), section(page).getByRole("button", { name: `Revoke ${"W".repeat(80)}` }), "W".repeat(80));
  await expectAccessible(page, '[data-testid="access-tokens"]');
  await section(page).getByRole("heading", { name: "Access tokens" }).focus();
  await tabTo("Your access tokens");
  await tabTo("Create token", "Shift+Tab");
  await page.keyboard.press("Enter");
  await tabTo("Name");
  await page.keyboard.type(NAME);
  await tabTo("Read only. It can look at your projects and change nothing.");
  await page.keyboard.press("ArrowDown");
  await expect(panel(page).getByRole("radio", { name: /^Read and draft/ })).toBeChecked();
  await tabTo("All of my projects");
  await page.keyboard.press("ArrowDown");
  await tabTo(longName);
  await page.keyboard.press("Space");
  await expect(panel(page).getByRole("checkbox")).toBeChecked();
  await expectNoSidewaysScroll(page);
  await expectTargets(page, ".access-token-panel");
  await tabTo("Expires after this many days");
  await tabTo("Your current password");
  await page.keyboard.type(PASSWORD);
  await tabTo("Create token");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("heading", { name: READY })).toBeFocused();
  await expectNoSidewaysScroll(page);
  await expectTargets(page, ".access-token-panel");
  for (const text of ["Access token", "Copy token", "API address", "Copy address", "MCP endpoint address", "Copy address", "Done"]) await tabTo(text);
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("heading", { name: CLOSE_QUESTION })).toBeFocused();
  await expectTargets(page, ".access-token-panel");
  await tabTo("Close anyway");
  await page.keyboard.press("Enter");
  await expect(createButton(page)).toBeFocused();
  await tabTo(`Revoke ${NAME}`);
  await page.keyboard.press("Enter");
  await tabTo("Revoke token");
  await expectNoSidewaysScroll(page);
  await expectTargets(page, '[data-testid="access-tokens"]');
  await page.keyboard.press("Enter");
  await expect(section(page).getByRole("status")).toBeFocused();
});
