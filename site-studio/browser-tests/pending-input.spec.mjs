import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { PROTOTYPE_PATH, answerPrototypeProject } from "./project-test-helpers.mjs";
import { openInvitePanel } from "./invite-helpers.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  emailFor as emailForSpec,
  expectAccessible,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Pending input bound to its account (story 1.6, spec 8; criteria 14 to 17; D-14, CA-20, CA-48;
// SPEC.md's "The session on the page", the pending-input column, E5's drop, E7's and E8's warning)
// against the real built Worker, on the first sign-in server of each project. My account's unsaved
// name is held in the page's memory and mirrored to `localStorage` under
// `site-survey-design:pending:‹accountId›`; these tests read that storage directly. Every account is
// made through an invitation with an email no other spec uses. Tabs are pages of one browser
// context: they share the session cookie, the storage and the `BroadcastChannel`. No test here
// leaves a counted sign-in failure (no wrong password or code is sent), so none sends its own
// address. Every password here is made up for the test; none is printed.

test.describe.configure({ timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a pending-input tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const SIGN_IN_PATH = "/api/v1/session/sign-in";
const SIGN_OUT_PATH = "/api/v1/session/sign-out";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const PREFIX = "site-survey-design:pending:";
const DAY = 24 * 60 * 60 * 1000;
const SEVEN_DAYS = 604_800_000;
const ENDED_HEADING = "Your session has ended";
const NOTICE_TEXT = "A change to your name was not saved.";
const WARNING_HEADING = "Sign out and remove your unsaved change?";
const WARNING_TEXT = "Your name change on My account has not been saved. Signing out removes it from this browser.";
const NOT_CONFIRMED = "You may still be signed in. Sign out again.";
const NOT_SAVED = "Not saved yet.";
const SEEDED_OTHER = "seeded-other-account";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "pending");
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });
const nameField = (page) => myAccount(page).getByLabel("Name", { exact: true });
const notice = (page) => page.getByTestId("pending-notice");
const warning = (page) => page.getByRole("group", { name: WARNING_HEADING });
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` });

/** Lets the page finish what it was doing: two animation frames and a task. */
async function settlePage(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Every pending-input key in the page's storage, with what it holds, sorted by key. */
async function pendingEntries(page) {
  return page.evaluate((prefix) => Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .sort()
    .map((key) => ({ key: key.slice(prefix.length), text: localStorage.getItem(key) })), PREFIX);
}

const pendingAccounts = async (page) => (await pendingEntries(page)).map((entry) => entry.key);

/** The name an account's entry holds, or null. */
async function pendingValue(page, accountId) {
  const found = (await pendingEntries(page)).find((entry) => entry.key === accountId);
  return found ? JSON.parse(found.text).items.name.value : null;
}

/** Writes an entry as the page writes one (or `text` as it is). */
async function seedEntry(page, accountId, { value = "A seeded name", changedAt, text } = {}) {
  await page.evaluate(({ key, body }) => localStorage.setItem(key, body), {
    key: `${PREFIX}${accountId}`,
    body: text ?? JSON.stringify({ v: 1, items: { name: { value, changedAt } } }),
  });
}

/** Makes every access to `localStorage` throw, from the first script on (a private window's storage may). */
async function storageThrows(page) {
  await page.addInitScript(() => {
    const deny = () => { throw new DOMException("denied", "SecurityError"); };
    Object.defineProperty(window, "localStorage", { configurable: true, get: deny });
  });
}

async function cookiesNamed(context, pattern) {
  return (await context.cookies()).filter((cookie) => pattern.test(cookie.name));
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const [session] = await cookiesNamed(context, SESSION_COOKIE);
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}${SIGN_OUT_PATH}`, {
      headers: { origin, ...APP, cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status(), "ending the session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A standard account made through an invitation, two-step verification off. */
async function newAccount(playwright, server, testInfo, label, name) {
  return accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD, twoStep: false });
}

/** Signs the browser context in through the API (it shares the pages' cookies); no page is told. */
async function signInContext(context, origin, account) {
  const reply = await context.request.post(`${origin}${SIGN_IN_PATH}`, { headers: { origin, ...APP }, data: { email: account.email, password: account.password } });
  expect(reply.status(), "the password through the API").toBe(200);
}

/** The account the browser context is signed in as, read through the API: `{ accountId, name }`. */
async function sessionOf(context, origin) {
  const reply = await context.request.get(`${origin}${SESSION_PATH}`, { headers: APP });
  const body = await reply.json();
  return { accountId: body.accountId ?? null, name: body.name ?? null };
}

/** Opens the page signed in (at `path`) and waits for the app. */
async function openApp(page, origin, account, path = "/") {
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
}

/** Signs `page` in on the full sign-in page with the password and waits for the app. */
async function signInOnPage(page, origin, account) {
  if (!(await signInHeading(page).isVisible())) await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
}

async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  await expect(nameField(page)).toBeVisible();
}

async function closeMyAccount(page) {
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await expect(myAccount(page)).toHaveCount(0);
}

/** Opens My account (unless open) and types `value` into Name, which stays unsaved. */
async function typeName(page, value) {
  if (await myAccount(page).count() === 0) await openMyAccount(page);
  await nameField(page).fill(value);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
}

/** Chooses the account menu's Sign out. */
async function menuSignOut(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
}

/** Hides the tab, ends the session elsewhere, and shows it again: the session-ended dialog opens over the app. */
async function endSessionUnderPage(page, playwright, origin) {
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, page.context(), origin);
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toBeVisible();
}

/**
 * Records, at the moment each sign-out request reaches the network, which pending-input keys the
 * page's storage holds; `fail` answers the request with a 500 instead of sending it on.
 */
async function watchSignOut(page, { fail = false } = {}) {
  const seen = [];
  await page.route((url) => new URL(url).pathname === SIGN_OUT_PATH, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    seen.push(await pendingAccounts(page));
    if (fail) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal" } }) });
    return route.continue();
  });
  return seen;
}

/**
 * Collects every request the page sends; `texts()` gives, per request, its address (for the
 * message only) and its address, every header (`allHeaders()`, which includes `Cookie`, unlike
 * `headers()`; pull request 14, review round 1) and body as one text. A request whose full headers
 * can no longer be read falls back to `headers()`. The text also holds each query name and value as
 * `URLSearchParams` parses it, and so does a form-encoded body, so a value sent with `+` for its
 * spaces is matched too (review round 2); only the path is ever given for the message, never the
 * query.
 */
function watchRequests(page) {
  const requests = [];
  page.on("request", (request) => { requests.push(request); });
  return {
    async texts() {
      return Promise.all(requests.map(async (request) => {
        let headers;
        try { headers = await request.allHeaders(); } catch { headers = request.headers(); }
        const address = new URL(request.url());
        const query = [...address.searchParams].flat();
        let decoded;
        try { decoded = decodeURIComponent(request.url()); } catch { decoded = request.url(); }
        const body = request.postData() ?? "";
        const form = /application\/x-www-form-urlencoded/i.test(headers["content-type"] ?? "") ? [...new URLSearchParams(body)].flat() : [];
        return { url: address.pathname, text: [decoded, ...query, JSON.stringify(headers), body, ...form].join(" | ") };
      }));
    },
  };
}

/**
 * Holds `page`'s session reads (GET) until `release()`, so what a message does before its read
 * answers can be seen; `held()` counts the reads held.
 */
async function holdSessionReads(page) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let held = 0;
  const matches = (url) => new URL(url).pathname === SESSION_PATH;
  await page.route(matches, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    held += 1;
    await gate;
    await route.continue().catch(() => {});
  });
  return { held: () => held, release: async () => { release(); await page.unroute(matches); } };
}

test.beforeEach(async ({ request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
});

test("Criterion 14, another account in the dialog: A's unsaved name, the session ended, B signs in in the dialog; the page reloads as B and no field, notice or request holds A's value, which storage keeps only under A's key", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "dialog-a", "Ann Dialog");
  const bob = await newAccount(playwright, server, testInfo, "dialog-b", "Bob Dialog");
  const typed = "Ann's name, typed and not saved";
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  const requests = watchRequests(page);
  await openApp(page, server.origin, ann);
  await typeName(page, typed);
  expect(await pendingEntries(page)).toHaveLength(1);
  expect(await pendingValue(page, annId)).toBe(typed);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(bob.email);
  await dialog.getByLabel("Password").fill(bob.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(bob.name);
  const bobId = (await sessionOf(context, server.origin)).accountId;
  expect(bobId).not.toBe(annId);
  await settlePage(page);
  await expect(notice(page)).toHaveCount(0);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(bob.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  expect(await pendingAccounts(page)).toEqual([annId]);
  expect(await pendingValue(page, annId)).toBe(typed);
  // Only the request's path is reported, never its headers.
  for (const { url, text } of await requests.texts()) expect(text.includes(typed), `a request to ${url} carries A's typed name`).toBe(false);
});

test("Criterion 14, another tab signed in as another account: tab 2 shows A's My account with an unsaved name, B signs in elsewhere, Save in tab 2 is refused account_changed; B's name is unchanged and A's entry stays under A's key", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "tabs-a", "Ann Tabs");
  const bob = await newAccount(playwright, server, testInfo, "tabs-b", "Bob Tabs");
  const typed = "Ann's other name";
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  await typeName(page, typed);
  // Another tab of this browser signs in as B: the shared cookie is now B's (no message is posted).
  await signInContext(context, server.origin, bob);
  const bobId = (await sessionOf(context, server.origin)).accountId;
  // The reply is read before the page is given it: the page reloads on it, and its body is then gone.
  let saved = null;
  await page.route((url) => url.pathname === "/api/v1/account/name", async (route) => {
    const response = await route.fetch();
    saved = { status: response.status(), code: (await response.json()).error?.code };
    await route.fulfill({ response });
  });
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect.poll(() => saved).toEqual({ status: 409, code: "account_changed" });
  // The page reloads as B (E11), which holds nothing of A's.
  await expect(page.getByTestId("account-name")).toHaveText(bob.name);
  expect(await sessionOf(context, server.origin)).toEqual({ accountId: bobId, name: bob.name });
  await expect(notice(page)).toHaveCount(0);
  expect(await pendingAccounts(page)).toEqual([annId]);
  expect(await pendingValue(page, annId)).toBe(typed);
});

test("Criterion 15, offered again: A's unsaved name; B signs in and out on that browser; A signs in and the notice offers it (axe); Review opens My account with it, Save stores it and the entry goes", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "again-a", "Ann Again");
  const bob = await newAccount(playwright, server, testInfo, "again-b", "Bob Again");
  const typed = "Ann Again, renamed";
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  await typeName(page, typed);
  // B signs in on this browser (the page reloads as B), then signs out: no warning, B has no entry.
  await signInContext(context, server.origin, bob);
  await openApp(page, server.origin, bob);
  await expect(notice(page)).toHaveCount(0);
  await menuSignOut(page);
  await expect(warning(page)).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
  expect(await pendingAccounts(page)).toEqual([annId]);
  // A signs in again on this browser: the notice offers the unsaved name.
  await signInOnPage(page, server.origin, ann);
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText(NOTICE_TEXT);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".pending-notice" });
  await expectAccessible(page, '[data-testid="pending-notice"]');
  await notice(page).getByRole("button", { name: "Review" }).click();
  await expect(myAccount(page)).toBeVisible();
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(myAccount(page).getByTestId("account-name-status")).toHaveText("Name saved.");
  await expect(page.getByTestId("account-name")).toHaveText(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  expect(await pendingAccounts(page)).toEqual([]);
});

test("Other browser: A's unsaved name in one browser is not offered when A signs in in a new browser context", async ({ page, playwright, browser }, testInfo) => {
  const [server] = servers(testInfo);
  const ann = await newAccount(playwright, server, testInfo, "other-a", "Ann Other");
  await signInContext(page.context(), server.origin, ann);
  await openApp(page, server.origin, ann);
  await typeName(page, "Ann typed here");
  const elsewhere = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const other = await elsewhere.newPage();
    await signInOnPage(other, server.origin, ann);
    await settlePage(other);
    await expect(notice(other)).toHaveCount(0);
    await openMyAccount(other);
    await expect(nameField(other)).toHaveValue(ann.name);
    expect(await pendingAccounts(other)).toEqual([]);
  } finally {
    await elsewhere.close();
  }
});

test("Close keeps: a name typed, My account closed and opened again shows it with Not saved yet.; Discard change removes the entry and shows the saved name", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "close", "Ann Close");
  const typed = "Ann Close, kept";
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  await typeName(page, typed);
  await closeMyAccount(page);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
  await expectAccessible(page, ".my-account-panel");
  expect(await pendingValue(page, annId)).toBe(typed);
  await myAccount(page).getByRole("button", { name: "Discard change" }).click();
  await expect(nameField(page)).toHaveValue(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  await expect(nameField(page)).toBeFocused();
  expect(await pendingAccounts(page)).toEqual([]);
  await closeMyAccount(page);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(ann.name);
});

test("Discard, from the notice: an entry offered at the page's opening; Discard removes it and My account shows the saved name", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "discard", "Ann Discard");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  // An entry that only repeats the saved name is nothing unsaved: not offered, and removed.
  await seedEntry(page, annId, { value: ann.name, changedAt: await page.evaluate(() => Date.now() - 60_000) });
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(ann.name);
  await settlePage(page);
  await expect(notice(page)).toHaveCount(0);
  expect(await pendingAccounts(page)).toEqual([]);
  await seedEntry(page, annId, { value: "Ann Discard, earlier", changedAt: await page.evaluate(() => Date.now() - 60_000) });
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(ann.name);
  await expect(notice(page)).toBeVisible();
  await expectAccessible(page, '[data-testid="pending-notice"]');
  // Another tab of the account types a newer name: the notice offers that one, and Discard removes it.
  const other = await context.newPage();
  await openApp(other, server.origin, ann);
  await typeName(other, "Ann Discard, newer elsewhere");
  await other.close();
  await notice(page).getByRole("button", { name: "Discard" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator(".account-trigger")).toBeFocused();
  expect(await pendingAccounts(page)).toEqual([]);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
});

test("No storage: with localStorage throwing the page works, a typed name is kept on closing My account, no notice is offered, and the menu's sign-out has no warning", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const ann = await newAccount(playwright, server, testInfo, "nostore", "Ann Nostore");
  const typed = "Ann Nostore, in memory";
  await storageThrows(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signInContext(page.context(), server.origin, ann);
  await openApp(page, server.origin, ann);
  await expect(notice(page)).toHaveCount(0);
  await typeName(page, typed);
  await closeMyAccount(page);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
  await closeMyAccount(page);
  await menuSignOut(page);
  await expect(signInHeading(page)).toBeVisible();
  await expect(warning(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Criterion 16, the menu's sign-out: A's entry present and B's seeded; the warning (axe); Cancel keeps it; confirmed, A's entry is gone before the request, B's is kept, and the full sign-in page shows", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "menu", "Ann Menu");
  const typed = "Ann Menu, unsaved";
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  await seedEntry(page, SEEDED_OTHER, { value: "Someone else's", changedAt: await page.evaluate(() => Date.now()) });
  await typeName(page, typed);
  await closeMyAccount(page);
  const seen = await watchSignOut(page);
  await menuSignOut(page);
  await expect(warning(page)).toBeVisible();
  await expect(warning(page).getByRole("heading", { name: WARNING_HEADING })).toBeFocused();
  await expect(warning(page)).toContainText(WARNING_TEXT);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".signout-warning" });
  await expectAccessible(page, ".account-panel");
  await warning(page).getByRole("button", { name: "Cancel" }).click();
  await expect(warning(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeFocused();
  // Cancel: nothing removed and still signed in, with the typed name still in My account.
  expect(seen, "no sign-out sent").toEqual([]);
  expect(await pendingAccounts(page)).toEqual([annId, SEEDED_OTHER].sort());
  expect(await pendingValue(page, annId)).toBe(typed);
  await expect(page.getByTestId("account-name")).toHaveText(ann.name);
  expect(await sessionOf(context, server.origin)).toEqual({ accountId: annId, name: ann.name });
  await page.keyboard.press("Escape");
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(typed);
  await closeMyAccount(page);
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await warning(page).getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  expect(seen, "A's entry was gone when the request was sent; B's was kept").toEqual([[SEEDED_OTHER]]);
  expect(await pendingAccounts(page)).toEqual([SEEDED_OTHER]);
});

test("Criterion 16, the dialog's Sign out: the session-ended dialog with A's entry; the same warning (axe); confirmed, A's entry is gone before the request and the full sign-in page shows", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "dialog-out", "Ann Dialogout");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  await typeName(page, "Ann Dialogout, unsaved");
  await endSessionUnderPage(page, playwright, server.origin);
  expect(await pendingAccounts(page)).toEqual([annId]);
  const seen = await watchSignOut(page);
  const dialog = endedDialog(page);
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(dialog.getByRole("group", { name: WARNING_HEADING })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: WARNING_HEADING })).toBeFocused();
  await expect(dialog.getByRole("group", { name: WARNING_HEADING })).toContainText(WARNING_TEXT);
  await expectAccessible(page, '[data-testid="session-ended"]');
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByRole("group", { name: WARNING_HEADING })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Sign out", exact: true })).toBeFocused();
  // Cancel: nothing removed, no sign-out sent, the dialog stays and the typed name behind it too.
  expect(seen, "no sign-out sent").toEqual([]);
  expect(await pendingAccounts(page)).toEqual([annId]);
  await expect(endedDialog(page)).toBeVisible();
  expect(await typedNameBehind(page)).toBe("Ann Dialogout, unsaved");
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  expect(seen).toEqual([[]]);
  expect(await pendingAccounts(page)).toEqual([]);
});

test("Criterion 16, every tab: tabs 1 and 2 on A with unsaved names; tab 1 signs out with the removal; after each step storage has no key for A, and tab 2 shows the sign-in page and writes nothing back", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "every", "Ann Every");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  const second = await context.newPage();
  await openApp(page, server.origin, ann);
  await openApp(second, server.origin, ann);
  // Tab 2 types first; tab 1 types last, so storage holds tab 1's value and tab 2 holds its own in memory.
  await typeName(second, "Typed in tab 2");
  await typeName(page, "Typed in tab 1");
  await expect(nameField(second)).toHaveValue("Typed in tab 2");
  expect(await pendingValue(page, annId)).toBe("Typed in tab 1");
  await closeMyAccount(page);
  const seen = await watchSignOut(page);
  const reads = await holdSessionReads(second);
  await menuSignOut(page);
  await warning(page).getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  expect(seen).toEqual([[]]);
  expect(await pendingAccounts(page)).toEqual([]);
  // E5: tab 2 drops its own value at the message, before its read answers (held here).
  await expect.poll(reads.held).toBeGreaterThan(0);
  await expect(nameField(second)).toHaveValue(ann.name);
  await expect(myAccount(second).getByText(NOT_SAVED)).toHaveCount(0);
  expect(await pendingAccounts(second)).toEqual([]);
  await reads.release();
  await expect(signInHeading(second)).toBeVisible();
  await expect(myAccount(second)).toHaveCount(0);
  await settlePage(second);
  await settlePage(page);
  expect(await pendingAccounts(second)).toEqual([]);
  expect(await pendingAccounts(page)).toEqual([]);
  await second.close();
});

test("Every tab, the other tab wrote last: tab 2's value is the stored one; tab 1 signs out with the removal; tab 2 drops it and writes nothing back", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "every-last", "Ann Everylast");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  const second = await context.newPage();
  await openApp(page, server.origin, ann);
  await openApp(second, server.origin, ann);
  await typeName(page, "Typed in tab 1");
  await closeMyAccount(page);
  await typeName(second, "Typed in tab 2, last");
  expect(await pendingValue(page, annId)).toBe("Typed in tab 2, last");
  const reads = await holdSessionReads(second);
  await menuSignOut(page);
  await warning(page).getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // Tab 2's value is dropped (by the storage event and the message) before its read answers.
  await expect(nameField(second)).toHaveValue(ann.name);
  await expect(myAccount(second).getByText(NOT_SAVED)).toHaveCount(0);
  await reads.release();
  await expect(signInHeading(second)).toBeVisible();
  await settlePage(second);
  expect(await pendingAccounts(second)).toEqual([]);
  await second.close();
});

test("Sign-out refused: the entry is removed on confirming; the sign-out answer fails; the field is reset to the saved name, You may still be signed in. Sign out again., and no later write brings it back", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "refused", "Ann Refused");
  await signInContext(context, server.origin, ann);
  await openApp(page, server.origin, ann);
  await typeName(page, "Ann Refused, unsaved");
  await closeMyAccount(page);
  const seen = await watchSignOut(page, { fail: true });
  await menuSignOut(page);
  await warning(page).getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(page.getByRole("alert").filter({ hasText: NOT_CONFIRMED })).toBeVisible();
  expect(seen).toEqual([[]]);
  expect(await pendingAccounts(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  await closeMyAccount(page);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await settlePage(page);
  expect(await pendingAccounts(page)).toEqual([]);
  await expect(notice(page)).toHaveCount(0);
});

test("Criterion 17, signed out: entries 7 days old exactly (604 800 000 ms), malformed or dated tomorrow are removed at the sign-in page's load; 604 799 999 ms and 6 days old are kept", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const now = Date.UTC(2026, 10, 28, 12, 0, 0);
  await page.clock.setFixedTime(now);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await seedEntry(page, "seven-days", { changedAt: now - SEVEN_DAYS });
  await seedEntry(page, "just-under", { changedAt: now - (SEVEN_DAYS - 1) });
  await seedEntry(page, "six-days", { changedAt: now - 6 * DAY });
  await seedEntry(page, "malformed", { text: "{\"v\":1,\"items\":{\"name\":{\"value\":\"x\"}}}" });
  await seedEntry(page, "tomorrow", { changedAt: now + DAY });
  await page.reload();
  await expect(signInHeading(page)).toBeVisible();
  expect(await pendingAccounts(page)).toEqual(["just-under", "six-days"]);
});

test("Criterion 17, signed in and shown again: an entry that turns 7 days old while the page is hidden is removed when it is shown, the page's own typed name with it", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "visible", "Ann Visible");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await page.clock.install();
  await openApp(page, server.origin, ann);
  const now = await page.evaluate(() => Date.now());
  await seedEntry(page, SEEDED_OTHER, { changedAt: now - SEVEN_DAYS + 60_000 });
  await typeName(page, "Ann Visible, a week ago");
  await closeMyAccount(page);
  await settlePage(page);
  expect(await pendingAccounts(page)).toEqual([annId, SEEDED_OTHER].sort());
  await setVisibility(page, "hidden");
  // Two minutes of timers run while hidden, every one as often as it is due (`runFor`), past the
  // seeded entry's expiry 60 seconds on: nothing purges on a timer (pull request 14, review round 1).
  await page.clock.runFor(2 * 60_000);
  await settlePage(page);
  expect(await pendingAccounts(page), "no periodic purge while hidden").toEqual([annId, SEEDED_OTHER].sort());
  // 7 days after the typed name's last change, firing every timer due meanwhile: none removes it.
  await page.clock.fastForward(SEVEN_DAYS);
  await settlePage(page);
  expect(await pendingAccounts(page), "nothing runs on a timer while hidden").toEqual([annId, SEEDED_OTHER].sort());
  await setVisibility(page, "visible");
  await expect.poll(() => pendingAccounts(page)).toEqual([]);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
});

test("Save in one tab: tabs A and B of one account with different unsaved names, B written last; Save in A keeps B's entry (compare and delete), A never shows B's typing, and B keeps its own", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "save", "Ann Save");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  const tabB = await context.newPage();
  await openApp(page, server.origin, ann);
  await openApp(tabB, server.origin, ann);
  await typeName(page, "Typed in tab A");
  await typeName(tabB, "Typed in tab B");
  expect(await pendingValue(page, annId)).toBe("Typed in tab B");
  await settlePage(page);
  await expect(nameField(page)).toHaveValue("Typed in tab A");
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(myAccount(page).getByTestId("account-name-status")).toHaveText("Name saved.");
  await expect(nameField(page)).toHaveValue("Typed in tab A");
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  expect(await pendingValue(page, annId)).toBe("Typed in tab B");
  await settlePage(tabB);
  await expect(nameField(tabB)).toHaveValue("Typed in tab B");
  await expect(myAccount(tabB).getByText(NOT_SAVED)).toBeVisible();
  // Tab A, closed and opened again, still does not take B's typing.
  await closeMyAccount(page);
  await openMyAccount(page);
  await expect(nameField(page)).toHaveValue("Typed in tab A");
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  await tabB.close();
});

test("Typed back: the saved name typed again is nothing pending; the entry goes and the menu's sign-out has no warning", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const ann = await newAccount(playwright, server, testInfo, "typed-back", "Ann Typedback");
  await signInContext(page.context(), server.origin, ann);
  await openApp(page, server.origin, ann);
  await typeName(page, "Ann Typedback, for a moment");
  expect(await pendingAccounts(page)).toHaveLength(1);
  await nameField(page).fill(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
  expect(await pendingAccounts(page)).toEqual([]);
  await closeMyAccount(page);
  await menuSignOut(page);
  await expect(signInHeading(page)).toBeVisible();
  await expect(warning(page)).toHaveCount(0);
});

test("Same account in the dialog: with My account open showing the unsaved name, a same-account sign-in in place offers no notice; with My account closed, it offers the page's own value, which Review shows", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const ann = await newAccount(playwright, server, testInfo, "same", "Ann Same");
  const typed = "Ann Same, kept in place";
  await signInContext(page.context(), server.origin, ann);
  await openApp(page, server.origin, ann);
  const signInAgain = async () => {
    const dialog = endedDialog(page);
    await dialog.getByLabel("Email").fill(ann.email);
    await dialog.getByLabel("Password").fill(ann.password);
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await expect(endedDialog(page)).toHaveCount(0);
  };
  await typeName(page, typed);
  await endSessionUnderPage(page, playwright, server.origin);
  await signInAgain();
  await settlePage(page);
  await expect(notice(page)).toHaveCount(0);
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
  await closeMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await signInAgain();
  await expect(notice(page)).toBeVisible();
  await notice(page).getByRole("button", { name: "Review" }).click();
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
});

test("The dialog's Sign out refused: confirmed, the entry is gone before the request; the sign-out answer fails; the dialog stays with You may still be signed in. Sign out again. and the field behind it shows the saved name", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const ann = await newAccount(playwright, server, testInfo, "dialog-refused", "Ann Dialogrefused");
  await signInContext(page.context(), server.origin, ann);
  await openApp(page, server.origin, ann);
  await typeName(page, "Ann Dialogrefused, unsaved");
  await endSessionUnderPage(page, playwright, server.origin);
  const seen = await watchSignOut(page, { fail: true });
  const dialog = endedDialog(page);
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(dialog.getByText(NOT_CONFIRMED)).toBeVisible();
  expect(seen).toEqual([[]]);
  await expect(endedDialog(page)).toBeVisible();
  expect(await typedNameBehind(page)).toBe(ann.name);
  await settlePage(page);
  expect(await pendingAccounts(page)).toEqual([]);
});

/** What My account's Name field holds behind the session-ended dialog (it is inert and hidden there). */
async function typedNameBehind(page) {
  return page.evaluate(() => {
    const label = [...document.querySelectorAll(".my-account-panel label")].find((element) => element.textContent === "Name");
    return label ? document.getElementById(label.htmlFor)?.value ?? null : null;
  });
}

/** What is drawn at the middle of the account menu's trigger: whether it is the header's, and the dialog layer it belongs to. */
async function drawnOverTrigger(page) {
  return page.evaluate(() => {
    const box = document.querySelector(".account-trigger").getBoundingClientRect();
    const element = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const header = document.querySelector(".app-header");
    const layer = element?.closest(".my-account-backdrop, .invite-backdrop, dialog");
    const screenClass = layer && ["my-account-backdrop", "invite-backdrop"].find((name) => layer.classList.contains(name));
    return { inHeader: header.contains(element), layer: layer ? (layer.tagName === "DIALOG" ? "DIALOG" : screenClass) : null };
  });
}

/**
 * The header's z-index. The locator waits for an `.app-header` to be attached and reads that one
 * element, but that guard alone is not enough at a project's address: the project page's own
 * interim header is also an `.app-header`, and between it and the prototype's header the prototype
 * shows "Opening your workspace" with no header at all. A caller must first wait for the header it
 * means to check.
 */
const headerLayer = (page) => page.locator(".app-header").evaluate((header) => getComputedStyle(header).zIndex);

test("Header stacking: the header is raised only while the account menu is open; My account, the invite panel and the app's own modal are each drawn over it", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await signInContext(page.context(), server.origin, SIGN_IN_ADMIN);
  // The prototype's header, at a fixed project's address (story 1.7, D-11).
  await answerPrototypeProject(page);
  await openApp(page, server.origin, SIGN_IN_ADMIN, PROTOTYPE_PATH);
  // `openApp` returns on the project page's interim header; wait for the prototype's own (Export is
  // only there), past the header-less "Opening your workspace" view between them.
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  expect(await headerLayer(page)).toBe("600");
  await page.locator(".account-trigger").click();
  expect(await headerLayer(page)).toBe("800");
  // My account: opening it closes the menu, and its backdrop covers the header.
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  expect(await headerLayer(page)).toBe("600");
  expect(await drawnOverTrigger(page)).toMatchObject({ inHeader: false, layer: "my-account-backdrop" });
  await closeMyAccount(page);
  // The app's own modal (a native modal dialog, in the top layer): drawn over the header, and the
  // menu cannot be opened beneath it.
  await page.locator(".account-trigger").click();
  expect(await headerLayer(page)).toBe("800");
  await page.getByRole("button", { name: "Export" }).click();
  await expect(page.getByRole("dialog", { name: "Export design" })).toBeVisible();
  expect(await headerLayer(page)).toBe("600");
  expect(await drawnOverTrigger(page)).toMatchObject({ inHeader: false, layer: "DIALOG" });
  // The invite panel, opened from Users (story 1.10, D-8), whose header is the same app header: the
  // same as My account.
  await openInvitePanel(page);
  expect(await headerLayer(page)).toBe("600");
  expect(await drawnOverTrigger(page)).toMatchObject({ inHeader: false, layer: "invite-backdrop" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Invite a person" })).toHaveCount(0);
});

// Pull request 14, review round 1.

test("Round 1, first open bound to the page's account: with A's unsaved name offered and the cookie now B's, Review draws no Profile (and so no A's name under B), sends no name change, and the page reloads as B", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const abe = await newAccount(playwright, server, testInfo, "bound-a", "Abe Bound");
  const bea = await newAccount(playwright, server, testInfo, "bound-b", "Bea Bound");
  await signInContext(context, server.origin, abe);
  const abeId = (await sessionOf(context, server.origin)).accountId;
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(abe.name);
  await seedEntry(page, abeId, { value: "Abe's name, not saved", changedAt: await page.evaluate(() => Date.now()) });
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(abe.name);
  await expect(notice(page)).toBeVisible();
  // Any Profile drawn is recorded in the tab's session storage, which survives the reload.
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="account-profile"]')) sessionStorage.setItem("__profileDrawn", "yes");
    }).observe(document.body, { childList: true, subtree: true });
  });
  let namePosts = 0;
  page.on("request", (request) => { if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/account/name") namePosts += 1; });
  // B signs in in this browser elsewhere (no visibility change reaches this page).
  await signInContext(context, server.origin, bea);
  expect((await sessionOf(context, server.origin)).accountId).not.toBe(abeId);
  await notice(page).getByRole("button", { name: "Review" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(bea.name);
  expect(await page.evaluate(() => sessionStorage.getItem("__profileDrawn")), "no Profile was drawn for B's read").toBeNull();
  expect(namePosts).toBe(0);
  expect(await pendingValue(page, abeId), "A's entry stays under A's key").toBe("Abe's name, not saved");
});

test("Round 1, the storage event: a removed entry clears this tab's draft only when it held that draft itself, its changedAt too", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const ann = await newAccount(playwright, server, testInfo, "removal-identity", "Ann Removal");
  await signInContext(context, server.origin, ann);
  const annId = (await sessionOf(context, server.origin)).accountId;
  await openApp(page, server.origin, ann);
  const typed = "Robin H.";
  await typeName(page, typed);
  const stored = JSON.parse((await pendingEntries(page)).find((entry) => entry.key === annId).text).items.name;
  expect(stored.value).toBe(typed);
  // A removal event that comes late, for an entry of the same text written earlier (another tab's
  // removal of an older draft): this tab's newer draft stays.
  const removal = (changedAt) => page.evaluate(({ key, oldValue }) => {
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue: null, storageArea: localStorage }));
  }, { key: `${PREFIX}${annId}`, oldValue: JSON.stringify({ v: 1, items: { name: { value: typed, changedAt } } }) });
  await removal(stored.changedAt - 1_000);
  await settlePage(page);
  await expect(nameField(page)).toHaveValue(typed);
  await expect(myAccount(page).getByText(NOT_SAVED)).toBeVisible();
  // The removal of this very draft clears it.
  await removal(stored.changedAt);
  await expect(nameField(page)).toHaveValue(ann.name);
  await expect(myAccount(page).getByText(NOT_SAVED)).toHaveCount(0);
});
