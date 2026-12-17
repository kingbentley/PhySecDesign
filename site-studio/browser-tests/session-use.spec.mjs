import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { USERS_PATH, invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  currentCode,
  emailFor as emailForSpec,
} from "./two-step-helpers.mjs";

// The page's use ping and the cross-tab message (story 1.6, spec 7b; criterion 11; D-1, D-11;
// SPEC.md's "The session on the page", events E2, E4, E5, the posting rule and the ping rule)
// against the real built Worker, on the first sign-in server of each project. Every account is
// made through an invitation with an email no other spec uses, and the browser context is signed
// in through the API (it shares the pages' cookies), so a page load is the page opening signed in.
// The page's time is moved with Playwright's `page.clock`, never by waiting. Tabs are pages of one
// browser context: they share the session cookie and the `BroadcastChannel`. The one test that
// leaves a counted failure (a sign-in left at its second step) sends its own address
// (test-addresses.mjs). Every password here is made up for the test; none is printed.

test.describe.configure({ timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a use-ping tester's long passphrase";
const NEW_PASSWORD = "a use-ping tester's renewed passphrase";
const SESSION_PATH = "/api/v1/session";
const USE_PATH = "/api/v1/session/use";
const SIGN_IN_PATH = "/api/v1/session/sign-in";
const SECOND_STEP_PATH = "/api/v1/session/second-step";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const ENDED_HEADING = "Your session has ended";
const TYPED_NAME = "A name typed and not yet saved";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "useping");
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });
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

/** Makes the page load hidden: its visibility reads "hidden" from the first script on. */
async function loadHidden(page) {
  await page.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
}

/**
 * Records every message the page posts on any `BroadcastChannel` (`window.__posts`, the kinds) and
 * every channel object it makes (`window.__channels`), from the first script on.
 */
async function watchChannel(page) {
  await page.addInitScript(() => {
    if (typeof BroadcastChannel !== "function") return;
    window.__posts = [];
    window.__channels = 0;
    const Real = BroadcastChannel;
    const post = Real.prototype.postMessage;
    Real.prototype.postMessage = function postMessage(data) {
      window.__posts.push(data && typeof data === "object" ? JSON.stringify(data) : String(data));
      return post.call(this, data);
    };
    window.BroadcastChannel = class extends Real {
      constructor(...args) {
        super(...args);
        window.__channels += 1;
      }
    };
  });
}

const posts = (page) => page.evaluate(() => window.__posts ?? []);

/** Logs the page's session reads and use pings, in order: "read" and "use". */
function watchRequests(page) {
  const log = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === "GET" && path === SESSION_PATH) log.push("read");
    if (request.method() === "POST" && path === USE_PATH) log.push("use");
  });
  return {
    log,
    reads: () => log.filter((entry) => entry === "read").length,
    uses: () => log.filter((entry) => entry === "use").length,
  };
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
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
      headers: { origin, ...APP, cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status(), "ending the session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A standard account made through an invitation (with `twoStep`, two-step verification on). */
async function newAccount(playwright, server, testInfo, label, name, { twoStep = false } = {}) {
  return accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD, twoStep });
}

/** Signs the browser context in through the API with the password (two-step off). */
async function signInContext(context, origin, account) {
  const reply = await context.request.post(`${origin}${SIGN_IN_PATH}`, { headers: { origin, ...APP }, data: { email: account.email, password: account.password } });
  expect(reply.status(), "the password through the API").toBe(200);
}

/** Signs the browser context in through the API with the password and a recovery code (two-step on). */
async function signInContextWithRecoveryCode(context, origin, account, recoveryCode) {
  const headers = { origin, ...APP };
  const first = await context.request.post(`${origin}${SIGN_IN_PATH}`, { headers, data: { email: account.email, password: account.password } });
  expect(first.status(), "the password through the API").toBe(200);
  const second = await context.request.post(`${origin}${SECOND_STEP_PATH}`, { headers, data: { method: "recovery", code: recoveryCode } });
  expect(second.status(), "the recovery code through the API").toBe(200);
}

/** Opens the page signed in and waits for the app. */
async function openApp(page, origin, account) {
  await page.goto(`${origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
}

async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toBeVisible();
}

async function closeMyAccount(page) {
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await expect(myAccount(page)).toHaveCount(0);
}

/** Opens My account and types a name, which stays unsaved: something deliberate was done. */
async function typeNameInMyAccount(page) {
  await openMyAccount(page);
  await myAccount(page).getByLabel("Name", { exact: true }).fill(TYPED_NAME);
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/** Moves the page's clock `ms` forward without running its timers. */
async function moveClock(page, ms) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + ms);
}

/**
 * Wraps the page's `fetch` for its session reads (GET), from the first script on. It counts the
 * reads the page starts (`calls`) and the replies it has read and acted on (`handled`, one task
 * after the body is read, so every step the page chains on it without a timer has run, including
 * starting another read). With `overlap()` on, each read's reply reaches the page only once its next
 * read has started, or at `release()`: a slow network on which reads overlap (CI run of 1110f9c).
 */
async function watchSessionReads(page) {
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    const reads = { overlap: false, holdNext: false, calls: 0, handled: 0, held: null };
    window.__sessionReads = reads;
    reads.release = () => {
      const go = reads.held;
      reads.held = null;
      go?.();
    };
    window.fetch = function watchedFetch(input, init) {
      let pathname = null;
      const plain = typeof input === "string" || input instanceof URL;
      try { pathname = new URL(plain ? String(input) : input.url, location.href).pathname; } catch { pathname = null; }
      const method = String(init?.method ?? (plain ? "GET" : input.method) ?? "GET").toUpperCase();
      if (method !== "GET" || pathname !== path) return realFetch(input, init);
      reads.calls += 1;
      let turn = null;
      if (reads.overlap) {
        // The read before this one answers now that this one has started.
        reads.release();
        turn = new Promise((resolve) => { reads.held = resolve; });
      } else if (reads.holdNext) {
        // This one read is held until `release()`; the reads after it pass.
        reads.holdNext = false;
        turn = new Promise((resolve) => { reads.held = resolve; });
      }
      return realFetch(input, init).then(async (response) => {
        if (turn) await turn;
        const json = response.json.bind(response);
        response.json = () => {
          const reading = json();
          const handled = () => setTimeout(() => { reads.handled += 1; }, 0);
          reading.then(handled, handled);
          return reading;
        };
        return response;
      });
    };
  }, SESSION_PATH);
  const counts = () => page.evaluate(() => `${window.__sessionReads.calls} started, ${window.__sessionReads.handled} handled`).catch(() => "unreadable");
  const waitFor = (field, count) => page.waitForFunction(([name, n]) => window.__sessionReads[name] >= n, [field, count], { timeout: 10_000 })
    .catch(async (error) => { throw new Error(`waiting for ${count} session reads ${field}: ${await counts()}: ${error.message}`); });
  return {
    overlap: () => page.evaluate(() => { window.__sessionReads.overlap = true; }),
    holdNext: () => page.evaluate(() => { window.__sessionReads.holdNext = true; }),
    calls: () => page.evaluate(() => window.__sessionReads.calls),
    handledNow: () => page.evaluate(() => window.__sessionReads.handled),
    started: (count) => waitFor("calls", count),
    handled: (count) => waitFor("handled", count),
    release: () => page.evaluate(() => window.__sessionReads.release()),
  };
}

/**
 * Records, from the first script on, whether the session-ended dialog's heading was ever in the
 * page (`window.__endedSeen`), however briefly: checked on every change to the document.
 */
async function watchEndedDialog(page) {
  await page.addInitScript((heading) => {
    window.__endedSeen = false;
    const check = () => {
      if (!window.__endedSeen && [...document.querySelectorAll("h1, h2, h3")].some((element) => element.textContent.trim() === heading)) window.__endedSeen = true;
    };
    new MutationObserver(check).observe(document, { childList: true, subtree: true, characterData: true });
  }, ENDED_HEADING);
}

const endedDialogSeen = (page) => page.evaluate(() => window.__endedSeen === true);

/** Posts a message on the session channel from a page of its own (another tab, as far as `page` knows). */
async function postFrom(page, kind) {
  await page.evaluate((message) => {
    const channel = new BroadcastChannel("site-survey-design-session");
    channel.postMessage({ kind: message });
    channel.close();
  }, kind);
}

/** Changes the password in My account (open in `page`) and waits for its line. */
async function changePassword(page, account) {
  const panel = myAccount(page);
  const section = panel.getByTestId("account-password");
  await section.getByLabel("Current password", { exact: true }).fill(account.password);
  await section.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await section.getByLabel("New password again", { exact: true }).fill(NEW_PASSWORD);
  await section.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByTestId("account-password-status")).not.toBeEmpty({ timeout: 60_000 });
}

test.beforeEach(async ({ request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
});

test("Criterion 11: an open page sends no use request by itself; it sends one when it opens visible, none on visibility changes, messages, My account's reads or a minute with nothing done, and one on a deliberate opening after the minute", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "criterion", "Cora Criterion");
  await signInContext(context, server.origin, account);
  await page.clock.install();
  const requests = watchRequests(page);
  await openApp(page, server.origin, account);
  // Load, visible: exactly one ping.
  await expect.poll(requests.uses).toBe(1);
  await settlePage(page);
  expect(requests.uses()).toBe(1);
  // Opening inside the window: My account opened within 60 s of the page-open ping sends none.
  await openMyAccount(page);
  await closeMyAccount(page);
  // No automatic use: visibility changes, a cross-tab message, and a minute open with nothing done.
  const readsBefore = requests.reads();
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect.poll(requests.reads).toBeGreaterThanOrEqual(readsBefore + 2);
  const other = await context.newPage();
  await other.goto(`${server.origin}/`);
  await expect(other.getByTestId("account-name")).toHaveText(account.name);
  const readsBeforeMessage = requests.reads();
  await postFrom(other, "session-changed");
  await expect.poll(requests.reads).toBe(readsBeforeMessage + 1);
  await other.close();
  await page.clock.runFor(61_000);
  await settlePage(page);
  expect(requests.uses(), "nothing but the page-open ping so far").toBe(1);
  // Deliberate opening: more than a minute after the page-open ping, My account sends one ping;
  // closed and opened again within the minute, none.
  await openMyAccount(page);
  await expect.poll(requests.uses).toBe(2);
  await closeMyAccount(page);
  await openMyAccount(page);
  await settlePage(page);
  expect(requests.uses()).toBe(2);
  expect(requests.log.filter((entry) => entry === "use")).toHaveLength(2);
});

test("Deliberate opening, the invite panel: opened 60 seconds after the page-open ping it sends one ping; opened again within the minute, none", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await signInContext(page.context(), server.origin, SIGN_IN_ADMIN);
  await page.clock.install();
  // The page's clock is held at fixed times (timers keep running) from before the page loads, so the
  // page-open ping reads exactly `pageOpenAt`, the first opening is exactly 60 seconds after it, and
  // the second exactly 59 seconds after the first, however long the steps between take (pull request
  // 14, review rounds 1 and 2).
  const pageOpenAt = Date.now();
  await page.clock.setFixedTime(pageOpenAt);
  const requests = watchRequests(page);
  // Users, where the panel is opened (story 1.10, D-8): opened as the page, so its page-open ping is
  // the first.
  await page.goto(`${server.origin}${USERS_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(SIGN_IN_ADMIN.name);
  await expect.poll(requests.uses).toBe(1);
  const firstOpeningAt = pageOpenAt + 60_000;
  await page.clock.setFixedTime(firstOpeningAt);
  const openInvite = () => openInvitePanel(page);
  await openInvite();
  await expect.poll(requests.uses).toBe(2);
  await page.keyboard.press("Escape");
  await expect(invitePanel(page)).toHaveCount(0);
  await page.clock.setFixedTime(firstOpeningAt + 59_000);
  await openInvite();
  await settlePage(page);
  expect(requests.uses()).toBe(2);
});

test("Load, hidden: a page loaded hidden sends no ping while hidden; on its first show it reads the session and then sends one ping; on a second show, none", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "hidden", "Hilda Hidden");
  await signInContext(page.context(), server.origin, account);
  await loadHidden(page);
  const requests = watchRequests(page);
  await openApp(page, server.origin, account);
  await settlePage(page);
  expect(requests.uses(), "no ping while hidden").toBe(0);
  const readsBefore = requests.reads();
  // The first show's read is held: no ping goes out before it answers.
  let releaseRead;
  const readHeld = new Promise((resolve) => { releaseRead = resolve; });
  let held = 0;
  const sessionRoute = (url) => new URL(url).pathname === SESSION_PATH;
  await page.route(sessionRoute, async (route) => {
    if (route.request().method() !== "GET" || held > 0) return route.fallback();
    held += 1;
    await readHeld;
    await route.continue().catch(() => {});
  });
  await setVisibility(page, "visible");
  await expect.poll(() => held).toBe(1);
  await settlePage(page);
  await page.waitForTimeout(300);
  expect(requests.uses(), "no ping before the show's read answers").toBe(0);
  releaseRead();
  await expect.poll(requests.uses).toBe(1);
  await page.unroute(sessionRoute);
  // The show's read went first, then the ping.
  expect(requests.log.slice(-2)).toEqual(["read", "use"]);
  expect(requests.reads()).toBe(readsBefore + 1);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect.poll(requests.reads).toBe(readsBefore + 2);
  await settlePage(page);
  expect(requests.uses(), "none on the second show").toBe(1);
});

test("Load, hidden, ended: a page loaded hidden whose session ended shows the full sign-in page on its first show, with no ping and no dialog", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "hidden-ended", "Hal Hidden");
  await signInContext(page.context(), server.origin, account);
  await loadHidden(page);
  const requests = watchRequests(page);
  await openApp(page, server.origin, account);
  await endSessionThroughApi(playwright, page.context(), server.origin);
  await setVisibility(page, "visible");
  await expect(signInHeading(page)).toBeVisible();
  await settlePage(page);
  await expect(endedDialog(page)).toHaveCount(0);
  expect(requests.uses()).toBe(0);
});

test("Refused ping on load: the page-open ping answered not_signed_in shows the full sign-in page, never the dialog", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "refused", "Rafe Refused");
  await signInContext(context, server.origin, account);
  const requests = watchRequests(page);
  let refused = null;
  // The session ends just before the ping reaches the server, so the server refuses it.
  await page.route((url) => new URL(url).pathname === USE_PATH, async (route) => {
    await endSessionThroughApi(playwright, context, server.origin);
    const reply = await route.fetch();
    refused = { status: reply.status(), body: await reply.json() };
    await route.fulfill({ response: reply });
  });
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  expect(refused).toMatchObject({ status: 401, body: { error: { code: "not_signed_in" } } });
  await settlePage(page);
  await expect(endedDialog(page)).toHaveCount(0);
  expect(requests.uses()).toBe(1);
});

test("Sign-in in place: a same-account sign-in in the session-ended dialog sends one ping, also within a minute of the page-open ping", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "inplace", "Ines Inplace");
  await signInContext(page.context(), server.origin, account);
  await page.clock.install();
  await watchChannel(page);
  const requests = watchRequests(page);
  await openApp(page, server.origin, account);
  await expect.poll(requests.uses).toBe(1);
  await typeNameInMyAccount(page);
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, page.context(), server.origin);
  await setVisibility(page, "visible");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await settlePage(page);
  expect(requests.uses(), "the visibility read sends no ping").toBe(1);
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByLabel("Password").fill(account.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect.poll(requests.uses).toBe(2);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  await settlePage(page);
  expect(requests.uses()).toBe(2);
  // Posted: its own move into `ended` (the visibility read), then its own sign-in in the dialog.
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "session-changed" }), JSON.stringify({ kind: "session-changed" })]);
});

test("Row 20, cross-tab sign-out: a sign-out from the account menu in one tab shows the full sign-in page in the other at once, without it being hidden and shown", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "crosstab", "Cris Crosstab");
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  await openApp(page, server.origin, account);
  const other = await context.newPage();
  await watchChannel(other);
  await openApp(other, server.origin, account);
  // Something was done in the other tab: still, a confirmed sign-out elsewhere shows the full page.
  await typeNameInMyAccount(other);
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  // Spec 8 (E8): the typed name is pending input, so the warning comes first; it is confirmed.
  await page.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(signInHeading(other)).toBeVisible();
  await expect(endedDialog(other)).toHaveCount(0);
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "signed-out" })]);
  expect(await posts(other)).toEqual([]);
});

test("Finding 15, the bound: with three tabs, one sign-out makes at most one session read per other tab within 2 seconds, none in the tab that signed out, and no further posts", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "bound", "Bo Bound");
  await signInContext(context, server.origin, account);
  const tabs = [page, await context.newPage(), await context.newPage()];
  const watched = [];
  for (const tab of tabs) {
    await watchChannel(tab);
    await openApp(tab, server.origin, account);
  }
  for (const tab of tabs) {
    await settlePage(tab);
    watched.push(watchRequests(tab));
  }
  await page.locator(".account-trigger").click();
  const signedOut = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-out");
  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await signedOut).status()).toBe(200);
  for (const tab of tabs) await expect(signInHeading(tab)).toBeVisible();
  // A real wait, not the page's clock: the bound is on what the tabs send in that time.
  await page.waitForTimeout(2_000);
  expect(watched[0].reads(), "the tab that signed out does not act on its own message").toBe(0);
  expect(watched[1].reads()).toBeLessThanOrEqual(1);
  expect(watched[2].reads()).toBeLessThanOrEqual(1);
  expect(await posts(tabs[0])).toEqual([JSON.stringify({ kind: "signed-out" })]);
  expect(await posts(tabs[1])).toEqual([]);
  expect(await posts(tabs[2])).toEqual([]);
  for (const tab of tabs) expect(await tab.evaluate(() => window.__channels), "one channel object per tab").toBe(1);
});

test("Cross-tab, ended: the tab that finds the session ended on its own visibility check posts once; the other shows the dialog at once and posts nothing", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "ended", "Edie Ended");
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  await openApp(page, server.origin, account);
  const other = await context.newPage();
  await watchChannel(other);
  await openApp(other, server.origin, account);
  await typeNameInMyAccount(page);
  await typeNameInMyAccount(other);
  await markDocument(other);
  const otherRequests = watchRequests(other);
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, server.origin);
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toBeVisible();
  await expect(endedDialog(other)).toBeVisible();
  await expect(other.getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  await settlePage(other);
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
  expect(await posts(other)).toEqual([]);
  // The message came just before the other tab's read: one read and one confirming read.
  expect(otherRequests.reads()).toBe(2);
  expect(await documentMarked(other)).toBe(true);
});

test("Rotation: a password change in one tab posts session-changed once; the other tab's read finds the same account and nothing changes there", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "rotation", "Ross Rotation");
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  await openApp(page, server.origin, account);
  const other = await context.newPage();
  await watchChannel(other);
  await openApp(other, server.origin, account);
  await typeNameInMyAccount(other);
  await markDocument(other);
  await settlePage(other);
  const otherRequests = watchRequests(other);
  await openMyAccount(page);
  await changePassword(page, account);
  await expect.poll(otherRequests.reads).toBe(1);
  await settlePage(other);
  expect(otherRequests.reads()).toBe(1);
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
  expect(await posts(other)).toEqual([]);
  await expect(endedDialog(other)).toHaveCount(0);
  await expect(other.getByTestId("account-name")).toHaveText(account.name);
  await expect(myAccount(other).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(other)).toBe(true);
});

test("Rotation post: session-changed is posted after a successful password change and after a successful Sign out everywhere else, and not after a refused change or one with no answer", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "rotation-post", "Rory Rotationpost");
  await signInContext(context, server.origin, account);
  // A second session, on another device, so "Sign out everywhere else" is offered.
  const elsewhere = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await elsewhere.post(`${server.origin}${SIGN_IN_PATH}`, { headers: { origin: server.origin, ...APP }, data: { email: account.email, password: account.password } });
    expect(reply.status(), "the other device's sign-in").toBe(200);
  } finally {
    await elsewhere.dispose();
  }
  await watchChannel(page);
  await openApp(page, server.origin, account);
  await openMyAccount(page);
  const section = myAccount(page).getByTestId("account-password");
  const fill = async (current) => {
    await section.getByLabel("Current password", { exact: true }).fill(current);
    await section.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await section.getByLabel("New password again", { exact: true }).fill(NEW_PASSWORD);
  };
  const passwordRoute = (url) => new URL(url).pathname === "/api/v1/account/password";
  // Refused: the reply is made here (no password is checked, so no failure is counted).
  await page.route(passwordRoute, (route) => route.fulfill({
    status: 403, contentType: "application/json",
    body: JSON.stringify({ error: { code: "account_password_wrong", message: "That password is not correct." } }),
  }));
  await fill(account.password);
  await section.getByRole("button", { name: "Change password" }).click();
  await expect(section.getByText("That password is not correct.")).toBeVisible();
  await page.unroute(passwordRoute);
  // No answer: the request fails before it reaches the server.
  let aborted = false;
  await page.route(passwordRoute, (route) => { aborted = true; return route.abort(); });
  await fill(account.password);
  await section.getByRole("button", { name: "Change password" }).click();
  await expect.poll(() => aborted).toBe(true);
  // Settled: the button is back from "Changing…".
  await expect(section.getByRole("button", { name: "Change password" })).toBeVisible();
  await page.unroute(passwordRoute);
  await settlePage(page);
  expect(await posts(page), "nothing posted after a refused change or one with no answer").toEqual([]);
  // Succeeded: one post each, "Sign out everywhere else" first (the password change ends the other session).
  const signedOutOthers = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/account/sessions/sign-out-others");
  await myAccount(page).getByRole("button", { name: "Sign out everywhere else" }).click();
  expect((await signedOutOthers).status()).toBe(200);
  await expect.poll(() => posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
  await fill(account.password);
  await section.getByRole("button", { name: "Change password" }).click();
  await expect(myAccount(page).getByTestId("account-password-status")).not.toBeEmpty({ timeout: 60_000 });
  await expect.poll(() => posts(page)).toEqual([JSON.stringify({ kind: "session-changed" }), JSON.stringify({ kind: "session-changed" })]);
});

test("Rotation elsewhere: a tab whose read answers signed out on the old cookie while the other tab changes the password makes one confirming read and stays on the app, with no dialog", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "elsewhere", "Elsa Elsewhere");
  await signInContext(context, server.origin, account);
  await openApp(page, server.origin, account);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  await typeNameInMyAccount(other);
  await markDocument(other);
  await openMyAccount(page);
  const [oldCookie] = await cookiesNamed(context, SESSION_COOKIE);
  // The other tab's next session read was sent on the old cookie: it is held until the password has
  // changed, then answered by the server for that cookie (signed out, without clearing anything).
  let rotated;
  const rotation = new Promise((resolve) => { rotated = resolve; });
  let held = 0;
  let answeredOnOldCookie = null;
  await other.route((url) => new URL(url).pathname === SESSION_PATH, async (route) => {
    if (route.request().method() !== "GET" || held > 0) return route.fallback();
    held += 1;
    await rotation;
    const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const reply = await api.get(`${server.origin}${SESSION_PATH}`, { headers: { cookie: `${oldCookie.name}=${oldCookie.value}` } });
      answeredOnOldCookie = await reply.json();
      await route.fulfill({ status: reply.status(), contentType: "application/json", body: JSON.stringify(answeredOnOldCookie) });
    } finally {
      await api.dispose();
    }
  });
  const otherRequests = watchRequests(other);
  await setVisibility(other, "hidden");
  await setVisibility(other, "visible");
  await expect.poll(() => held).toBe(1);
  await changePassword(page, account);
  rotated();
  await expect.poll(otherRequests.reads).toBe(2);
  await settlePage(other);
  expect(answeredOnOldCookie).toMatchObject({ signedIn: false });
  expect(otherRequests.reads(), "one confirming read").toBe(2);
  await expect(endedDialog(other)).toHaveCount(0);
  await expect(other.getByTestId("account-name")).toHaveText(account.name);
  await expect(myAccount(other).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(other)).toBe(true);
});

// Story 1.16, spec 4 (ruling 1 of 2026-12-16): a set-up's confirm that answers with the recovery codes
// may have rotated the session (owed set-up gives the confirming session a new cookie, D-19), so the
// page tells the other tabs once, as the other changes that rotate it do.
const CONFIRM_PATH = "/api/v1/account/two-step/confirm";
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });

test("Set-up post (story 1.16, ruling 1): session-changed is posted once when a set-up's confirm answers with the recovery codes, and not after a refused confirm or one with no answer", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "setup-post", "Sue Setuppost");
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  await openApp(page, server.origin, account);
  await openMyAccount(page);
  const section = myAccount(page).getByTestId("two-step-section");
  await section.getByRole("button", { name: "Turn on two-step verification" }).click();
  await section.getByLabel("Password", { exact: true }).fill(account.password);
  await section.getByRole("button", { name: "Continue" }).click();
  const key = await section.getByTestId("two-step-key").textContent();
  await section.getByLabel("Code from the app").fill(currentCode(key).code);
  const confirmRoute = (url) => new URL(url).pathname === CONFIRM_PATH;
  const turnOn = section.getByRole("button", { name: "Turn on", exact: true });
  // Refused: the reply is made here, so the code is not spent.
  await page.route(confirmRoute, (route) => route.fulfill({
    status: 403, contentType: "application/json",
    body: JSON.stringify({ error: { code: "two_step_code_wrong", message: "That code is not correct." } }),
  }));
  await turnOn.click();
  await expect(section.getByRole("alert")).not.toBeEmpty();
  await page.unroute(confirmRoute);
  // No answer: the request fails before it reaches the server.
  let aborted = false;
  await page.route(confirmRoute, (route) => { aborted = true; return route.abort(); });
  await turnOn.click();
  await expect.poll(() => aborted).toBe(true);
  await expect(turnOn).toBeVisible();
  await page.unroute(confirmRoute);
  await settlePage(page);
  expect(await posts(page), "nothing posted after a refused confirm or one with no answer").toEqual([]);
  // Answered with the codes: one post.
  await turnOn.click();
  await expect(section.getByTestId("two-step-codes")).toBeVisible();
  await expect.poll(() => posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
  await settlePage(page);
  expect(await posts(page), "one post, when the codes arrive").toEqual([JSON.stringify({ kind: "session-changed" })]);
});

test("Set-up elsewhere (story 1.16, ruling 1): a tab whose session read was in flight on the old cookie while the other tab completes owed set-up reads again and stays on the app, with no session-ended dialog", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "setup-elsewhere", "Seth Setupelsewhere");
  // The administrator requires two-step for the account, so its set-up is owed.
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const headers = { origin: server.origin, ...APP };
    const adminSignIn = await admin.post(`${server.origin}${SIGN_IN_PATH}`, { headers, data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password } });
    expect(adminSignIn.status(), "the administrator's sign-in").toBe(200);
    const { accountId } = await (await admin.get(`${server.origin}${SESSION_PATH}`, { headers: APP })).json();
    const listed = await (await admin.get(`${server.origin}/api/v1/accounts`, { headers: APP })).json();
    const entry = listed.accounts.find((item) => item.email === account.email);
    expect(entry, "the account is listed").toBeTruthy();
    const required = await admin.post(`${server.origin}/api/v1/accounts/two-step/require`, {
      headers, data: { accountId, userId: entry.id, required: true, version: entry.version },
    });
    expect(required.status(), "requiring two-step through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
  await signInContext(context, server.origin, account);
  await openApp(page, server.origin, account);
  await expect(setupDialog(page)).toBeVisible();
  const other = await context.newPage();
  await watchEndedDialog(other);
  await openApp(other, server.origin, account);
  await expect(setupDialog(other)).toBeVisible();
  // Something deliberate in the other tab, so an ended session would show the dialog.
  await setupDialog(other).getByLabel("Password", { exact: true }).fill("typed and not sent");
  const [oldCookie] = await cookiesNamed(context, SESSION_COOKIE);
  // The other tab's next session read is sent on the old cookie and held until the set-up is done here.
  let rotated;
  const rotation = new Promise((resolve) => { rotated = resolve; });
  let held = 0;
  let answeredOnOldCookie = null;
  let heldRequest = null;
  await other.route((url) => new URL(url).pathname === SESSION_PATH, async (route) => {
    if (route.request().method() !== "GET" || held > 0) return route.fallback();
    held += 1;
    heldRequest = route.request();
    await rotation;
    const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const reply = await api.get(`${server.origin}${SESSION_PATH}`, { headers: { cookie: `${oldCookie.name}=${oldCookie.value}` } });
      answeredOnOldCookie = await reply.json();
      await route.fulfill({ status: reply.status(), contentType: "application/json", body: JSON.stringify(answeredOnOldCookie) });
    } finally {
      await api.dispose();
    }
  });
  const otherRequests = watchRequests(other);
  // This tab completes the set-up: the confirm rotates the session, and the codes' arrival is posted.
  const dialog = setupDialog(page);
  await dialog.getByLabel("Password", { exact: true }).fill(account.password);
  await dialog.getByRole("button", { name: "Continue" }).click();
  const key = await dialog.getByTestId("two-step-key").textContent();
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  // The read is held across the confirm alone: the page gives a session read up after 5 seconds.
  await setVisibility(other, "hidden");
  await setVisibility(other, "visible");
  await expect.poll(() => held).toBe(1);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await expect(dialog.getByTestId("two-step-codes")).toBeVisible();
  const [newCookie] = await cookiesNamed(context, SESSION_COOKIE);
  // A boolean, so a failure prints no token.
  expect(newCookie.value === oldCookie.value, "the confirm left the session cookie as it was").toBe(false);
  expect(heldRequest.failure(), "the page gave the held read up before the set-up was done").toBeNull();
  // The held read's reply must reach the page before the checks, or the "signed out" answer could
  // still be on its way.
  const heldReply = other.waitForResponse((response) => response.request() === heldRequest);
  rotated();
  // `finished` answers the error, not a rejection, when the body did not arrive.
  expect(await (await heldReply).finished(), "the held read's reply reached the page").toBeNull();
  await expect.poll(otherRequests.reads, { message: "the other tab reads again" }).toBeGreaterThanOrEqual(2);
  await settlePage(other);
  expect(answeredOnOldCookie?.signedIn, "the old cookie is signed out").toBe(false);
  // The other tab is free: the set-up-only dialog closed at its read on the new cookie. An ended
  // session would close it too, so the session-ended dialog is looked for after it.
  await expect(setupDialog(other)).toHaveCount(0);
  await expect(endedDialog(other)).toHaveCount(0);
  expect(await endedDialogSeen(other), "the session-ended dialog was never shown").toBe(false);
});

test("Deferred, in the dialog: a message and a visibility change while the dialog's second step is held start no read until it settles, then one", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "deferred", "Dee Deferred", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await openApp(page, server.origin, account);
  // Something deliberate, with My account then closed, so its own reads after the sign-in are not counted.
  await typeNameInMyAccount(page);
  await closeMyAccount(page);
  await markDocument(page);
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, server.origin);
  await setVisibility(page, "visible");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByLabel("Password").fill(account.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[1]);
  // The second step is held at the route until released.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived = false;
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived = true;
    await held;
    await route.continue().catch(() => {});
  });
  const other = await context.newPage();
  await other.goto(`${server.origin}/`);
  await expect(signInHeading(other)).toBeVisible();
  const requests = watchRequests(page);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect.poll(() => arrived).toBe(true);
  await postFrom(other, "session-changed");
  await postFrom(other, "signed-out");
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await settlePage(page);
  await page.waitForTimeout(500);
  expect(requests.reads(), "no read while the second step is held").toBe(0);
  release();
  await expect(endedDialog(page)).toHaveCount(0);
  await settlePage(page);
  await page.waitForTimeout(500);
  expect(requests.reads(), "one read once it settled").toBe(1);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  expect(await documentMarked(page)).toBe(true);
});

test("Not deferred on the full sign-in page: a message during an in-flight sign-in runs its read at once, that read's answer is not applied over the sign-in, and the sign-in still opens the app", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "page-message", "Pia Pagemessage");
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  // The sign-in is held at the route until released.
  let releaseSignIn;
  const signInHeld = new Promise((resolve) => { releaseSignIn = resolve; });
  let signInArrived = false;
  await page.route((url) => new URL(url).pathname === SIGN_IN_PATH, async (route) => {
    signInArrived = true;
    await signInHeld;
    await route.continue().catch(() => {});
  });
  // The message's read is held too, and then answered signed out, as it would have been when sent.
  let releaseRead;
  const readHeld = new Promise((resolve) => { releaseRead = resolve; });
  let readsHeld = 0;
  let readAnswered = false;
  await page.route((url) => new URL(url).pathname === SESSION_PATH, async (route) => {
    if (route.request().method() !== "GET" || readsHeld > 0) return route.fallback();
    readsHeld += 1;
    await readHeld;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedIn: false, installationName: SIGN_IN_ADMIN.installationName }) });
    readAnswered = true;
  });
  const other = await context.newPage();
  await other.goto(`${server.origin}/`);
  await expect(signInHeading(other)).toBeVisible();
  const requests = watchRequests(page);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect.poll(() => signInArrived).toBe(true);
  await postFrom(other, "session-changed");
  // At once, while the sign-in is still held.
  await expect.poll(requests.reads).toBe(1);
  expect(readsHeld).toBe(1);
  releaseSignIn();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await markDocument(page);
  // The message's read answers signed out after the sign-in: from an older generation, not applied.
  releaseRead();
  await expect.poll(() => readAnswered).toBe(true);
  await settlePage(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(signInHeading(page)).toHaveCount(0);
  expect(await documentMarked(page)).toBe(true);
});

test("Sign-in elsewhere: a sign-in on the full page posts session-changed once, and another tab on the sign-in page opens the app at once, without being hidden and shown", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "elsewhere-in", "Ivo Elsewherein");
  await watchChannel(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const other = await context.newPage();
  await watchChannel(other);
  await other.goto(`${server.origin}/`);
  await expect(signInHeading(other)).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(other.getByTestId("account-name")).toHaveText(account.name);
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
  expect(await posts(other)).toEqual([]);
});

test("Deferred, in the dialog, which stays: a signed-out message and a visibility change held while the second step is in flight run as one read once it is refused, with the signed-out message's outcome: the full sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  // The sign-in is left at its second step (a counted failure): this test's own address.
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "deferred-stays", "Dora Deferred", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await openApp(page, server.origin, account);
  await typeNameInMyAccount(page);
  await closeMyAccount(page);
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, server.origin);
  await setVisibility(page, "visible");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByLabel("Password").fill(account.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[1]);
  // The second step is held, then answered with a failure the server never saw: the dialog stays.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived = false;
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived = true;
    await held;
    await route.fulfill({ status: 503, contentType: "text/plain", body: "unavailable" });
  });
  const other = await context.newPage();
  await other.goto(`${server.origin}/`);
  await expect(signInHeading(other)).toBeVisible();
  const requests = watchRequests(page);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect.poll(() => arrived).toBe(true);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await postFrom(other, "signed-out");
  await postFrom(other, "session-changed");
  await settlePage(page);
  await page.waitForTimeout(500);
  expect(requests.reads(), "no read while the second step is held").toBe(0);
  release();
  // One read, with the signed-out message's outcome (E5): the session is gone, so the full page.
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  await settlePage(page);
  await page.waitForTimeout(500);
  expect(requests.reads(), "one read once it settled").toBe(1);
});

test("Signed-out message, the other outcomes (E5): another account found reloads the page; a read that cannot be checked shows Sign-in cannot be checked", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "e5", "Esme Efive");
  await signInContext(context, server.origin, account);
  await openApp(page, server.origin, account);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  const sessionRoute = (url) => new URL(url).pathname === SESSION_PATH;
  // Another account: the page's next read answers as someone else.
  await markDocument(page);
  let answered = false;
  await page.route(sessionRoute, async (route) => {
    if (route.request().method() !== "GET" || answered) return route.fallback();
    answered = true;
    await route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ signedIn: true, name: "Someone Else", accountId: "another-account-id", role: "standard", installationName: SIGN_IN_ADMIN.installationName }),
    });
  });
  const reloaded = page.waitForEvent("load");
  await postFrom(other, "signed-out");
  await reloaded;
  await page.unroute(sessionRoute);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  expect(await documentMarked(page), "the page reloaded").toBe(false);
  // Cannot be checked: the page's next read fails.
  await page.route(sessionRoute, (route) => (route.request().method() === "GET" ? route.fulfill({ status: 503, contentType: "text/plain", body: "unavailable" }) : route.fallback()));
  await postFrom(other, "signed-out");
  await expect(page.getByRole("heading", { name: "Sign-in cannot be checked" })).toBeVisible();
});

test("Confirming read, the 2-second window: a read answering signed out within 2 seconds of a session-changed message is confirmed (a visibility read, and E1's read after a refusal), and one later than that is not", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "window", "Wynn Window");
  await signInContext(context, server.origin, account);
  await page.clock.install();
  const sessionReads = await watchSessionReads(page);
  await openApp(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  const requests = watchRequests(page);
  const sessionRoute = (url) => new URL(url).pathname === SESSION_PATH;
  const signedOutBody = JSON.stringify({ signedIn: false, installationName: SIGN_IN_ADMIN.installationName });
  /** The page's next session read answers signed out, as a read on a rotated-away cookie does. */
  async function nextReadSignedOut() {
    let used = false;
    await page.unroute(sessionRoute);
    await page.route(sessionRoute, async (route) => {
      if (route.request().method() !== "GET" || used) return route.fallback();
      used = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: signedOutBody });
    });
  }
  /** Posts a message from the other tab and sets the page's time back to just after it, so the next read starts within 2 seconds of it whatever the machine's speed. */
  async function messageNow() {
    const at = await page.evaluate(() => Date.now());
    await postFrom(other, "session-changed");
    return async () => page.clock.setSystemTime(at + 500);
  }
  // A message, its own read (signed in), then within 2 seconds a visibility read answering signed out.
  let backToMessage = await messageNow();
  await expect.poll(requests.reads).toBe(1);
  await nextReadSignedOut();
  await backToMessage();
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect.poll(requests.reads).toBe(3);
  await settlePage(page);
  await expect(endedDialog(page)).toHaveCount(0);
  // E1 within the window: Save name refused not signed in, its read answering signed out, then confirmed.
  backToMessage = await messageNow();
  await expect.poll(requests.reads).toBe(4);
  // Every read started so far, the message's own included, has answered and been handled before
  // the refusal, so this tests the window alone; a refusal while that read is in flight has a test
  // of its own (below).
  await sessionReads.handled(await sessionReads.calls());
  await nextReadSignedOut();
  await backToMessage();
  const nameRoute = (url) => new URL(url).pathname === "/api/v1/account/name";
  await page.route(nameRoute, (route) => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }),
  }));
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(myAccount(page).getByText("That did not go through because your session was renewed meanwhile. Try again.")).toBeVisible();
  expect(requests.reads()).toBe(6);
  await expect(endedDialog(page)).toHaveCount(0);
  await page.unroute(nameRoute);
  // More than 2 seconds after the last message: a read answering signed out is not confirmed.
  await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + 5_000);
  await nextReadSignedOut();
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toBeVisible();
  expect(requests.reads()).toBe(7);
  expect(await documentMarked(page)).toBe(true);
});

test("Overlapping reads: a refusal while a session-changed message's read is in flight; the message's read, retired by the refusal's, is read again only after it, so neither retires the other and the form shows the renewed-meanwhile line (CI run of 1110f9c; orchestrator ruling of 2026-11-29)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "overlap", "Olly Overlap");
  await signInContext(context, server.origin, account);
  const sessionReads = await watchSessionReads(page);
  await openApp(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  await settlePage(page);
  await page.route((url) => new URL(url).pathname === "/api/v1/account/name", (route) => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }),
  }));
  const before = await sessionReads.calls();
  const handled = await sessionReads.handledNow();
  await sessionReads.overlap();
  // The message's read starts, and its reply is held.
  await postFrom(other, "session-changed");
  await sessionReads.started(before + 1);
  const heldAt = await page.evaluate(() => performance.now());
  // The refusal's read starts (retiring the message's), and the message's reply then arrives.
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await sessionReads.started(before + 2);
  // Held past its 5-second deadline the message's read would have given up as the newest read,
  // and nothing would overlap: the refusal came well within it.
  expect(await page.evaluate((at) => performance.now() - at, heldAt), "the refusal came while the message's read was held").toBeLessThan(4_000);
  await sessionReads.handled(handled + 1);
  // Before the fix the retired message's read was read again here at once, which retired the
  // refusal's read, which read again, and so on until the refusal gave up with "Sign in to do this.".
  expect(await sessionReads.calls(), "no read starts while the refusal's read runs").toBe(before + 2);
  await sessionReads.release();
  await expect(myAccount(page).getByText("That did not go through because your session was renewed meanwhile. Try again.")).toBeVisible();
  // Then the message's read runs again, once, after the refusal's.
  await sessionReads.started(before + 3);
  await sessionReads.release();
  await sessionReads.handled(handled + 3);
  expect(await sessionReads.calls()).toBe(before + 3);
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Overlapping reads, signed out: another tab's sign-out while a refusal's read runs; the refusal's read finds the session gone and shows the full sign-in page, as the waiting signed-out read would, with no session-ended dialog and nothing posted (E5; the round's review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "overlap-out", "Ola Overlap");
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  const sessionReads = await watchSessionReads(page);
  await openApp(page, server.origin, account);
  await typeNameInMyAccount(page);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  await settlePage(page);
  await page.route((url) => new URL(url).pathname === "/api/v1/account/name", (route) => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }),
  }));
  // The session ends on the server (the other tab's sign-out), so every read now answers signed out.
  await endSessionThroughApi(playwright, context, server.origin);
  const before = await sessionReads.calls();
  const handled = await sessionReads.handledNow();
  await sessionReads.overlap();
  await postFrom(other, "signed-out");
  await sessionReads.started(before + 1);
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await sessionReads.started(before + 2);
  await sessionReads.handled(handled + 1);
  expect(await sessionReads.calls(), "no read starts while the refusal's read runs").toBe(before + 2);
  await sessionReads.release();
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  // Then the waiting signed-out read runs, and changes nothing more.
  await sessionReads.started(before + 3);
  await sessionReads.release();
  await sessionReads.handled(handled + 3);
  await settlePage(page);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await posts(page), "this tab posted nothing: the sign-out was another tab's").toEqual([]);
});

/**
 * Review round 4: a message's read is held in flight (started before the refusal, so it runs and
 * does not wait), the session has ended on the server, and Save name is refused; the refusal's read
 * answers signed out first. Answers what the page showed and posted.
 */
async function refusalAnsweredBeforeHeldRead(page, playwright, testInfo, label, name, { kind, refusalReads = 1, visibilityFirst = false }) {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, label, name);
  await signInContext(context, server.origin, account);
  await watchChannel(page);
  await watchEndedDialog(page);
  const sessionReads = await watchSessionReads(page);
  await openApp(page, server.origin, account);
  await typeNameInMyAccount(page);
  const other = await context.newPage();
  await openApp(other, server.origin, account);
  await settlePage(page);
  await page.route((url) => new URL(url).pathname === "/api/v1/account/name", (route) => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }),
  }));
  await endSessionThroughApi(playwright, context, server.origin);
  const before = await sessionReads.calls();
  const handled = await sessionReads.handledNow();
  // The test's own channel, made after the app's: a message it has received has reached the app.
  await page.evaluate(() => {
    window.__received = [];
    const channel = new BroadcastChannel("site-survey-design-session");
    channel.addEventListener("message", (event) => window.__received.push(event.data?.kind));
  });
  await sessionReads.holdNext();
  if (visibilityFirst) {
    // A visibility read starts and is held; the message then comes while it runs (its pending source).
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
  } else {
    // The message's read starts and is held: it is running when the refusal comes.
  }
  // The page's clock is held at one time from here, so the message and the refused save are 0 ms
  // apart however long the steps between them take: a session-changed message within 2 seconds of
  // the refusal's read always gets its confirming read (timers still run; review round 5).
  await page.clock.setFixedTime(await page.evaluate(() => Date.now()));
  await postFrom(other, kind);
  await page.waitForFunction((message) => window.__received.includes(message), kind);
  await sessionReads.started(before + 1);
  expect(await sessionReads.calls(), "one read held: the message started none of its own, or its own").toBe(before + 1);
  // The refusal's read starts after it, and answers signed out first (with its confirming read when
  // a session-changed message came within 2 seconds).
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await sessionReads.started(before + 2);
  await sessionReads.handled(handled + refusalReads);
  await settlePage(page);
  // The full sign-in page loads its form's code first, so it is waited for (a state, not a time).
  const signInShown = kind === "signed-out"
    ? await signInHeading(page).waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false)
    : null;
  const whileHeld = { endedSeen: await endedDialogSeen(page), posts: await posts(page), signInShown };
  // Then the held read answers (retired, it is read again as before).
  await sessionReads.release();
  await sessionReads.handled(handled + refusalReads + 1);
  await sessionReads.handled(await sessionReads.calls());
  await settlePage(page);
  return { whileHeld, endedSeen: await endedDialogSeen(page), posts: await posts(page) };
}

test("Overlapping reads, signed out, reverse order (review round 4): another tab's sign-out read is already running when a refusal's read answers signed out; the page shows the full sign-in page with no session-ended dialog at any point and nothing posted", async ({ page, playwright }, testInfo) => {
  const seen = await refusalAnsweredBeforeHeldRead(page, playwright, testInfo, "reverse-out", "Rhea Reverse", { kind: "signed-out" });
  // Soft, so a failure reports every one of them.
  expect.soft(seen.whileHeld.endedSeen, "no session-ended dialog while the sign-out's read is held").toBe(false);
  expect.soft(seen.whileHeld.posts, "nothing posted while the sign-out's read is held").toEqual([]);
  expect.soft(seen.whileHeld.signInShown, "the full sign-in page as soon as the refusal's read answers").toBe(true);
  await expect.soft(signInHeading(page)).toBeVisible();
  await expect.soft(endedDialog(page)).toHaveCount(0);
  expect.soft(seen.endedSeen, "no session-ended dialog at any point").toBe(false);
  expect.soft(seen.posts, "this tab posted nothing: the sign-out was another tab's").toEqual([]);
});

test("Overlapping reads, control (review round 4): a session-changed message's read running when a refusal's read answers signed out still opens the session-ended dialog, and the tab posts session-changed once", async ({ page, playwright }, testInfo) => {
  // Signed out within 2 seconds of the session-changed message: the refusal's read is confirmed by a second read.
  const seen = await refusalAnsweredBeforeHeldRead(page, playwright, testInfo, "reverse-changed", "Cato Control", { kind: "session-changed", refusalReads: 2 });
  expect(seen.whileHeld.endedSeen, "the dialog opens on the refusal's answer").toBe(true);
  await expect(endedDialog(page)).toBeVisible();
  expect(seen.posts).toEqual([JSON.stringify({ kind: "session-changed" })]);
});

test("Overlapping reads, signed out, pending (review round 4's review): another tab's sign-out comes while a visibility read is running, so its read is that read's pending one; a refusal's read answering signed out first shows the full sign-in page with no dialog at any point and nothing posted", async ({ page, playwright }, testInfo) => {
  const seen = await refusalAnsweredBeforeHeldRead(page, playwright, testInfo, "reverse-pending", "Pia Pending", { kind: "signed-out", visibilityFirst: true });
  expect.soft(seen.whileHeld.endedSeen, "no session-ended dialog while the visibility read is held").toBe(false);
  expect.soft(seen.whileHeld.posts, "nothing posted while the visibility read is held").toEqual([]);
  expect.soft(seen.whileHeld.signInShown, "the full sign-in page as soon as the refusal's read answers").toBe(true);
  await expect.soft(signInHeading(page)).toBeVisible();
  await expect.soft(endedDialog(page)).toHaveCount(0);
  expect.soft(seen.endedSeen, "no session-ended dialog at any point").toBe(false);
  expect.soft(seen.posts, "this tab posted nothing: the sign-out was another tab's").toEqual([]);
});

test("Refused deliberate ping, and E1's post: My account opened after the minute with the session ended elsewhere opens the session-ended dialog, and the tab posts session-changed once", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "refused-opening", "Rena Refused");
  await signInContext(context, server.origin, account);
  await page.clock.install();
  await watchChannel(page);
  const requests = watchRequests(page);
  // The page-open ping's reply is waited for, not only its request: still in flight, it would be
  // the first ping reply after the opening below, and its 200 was taken for the opening's (it failed
  // that way on WebKit in 1 to 2 runs of 20; review round 4's check).
  const pageOpenReply = page.waitForResponse((response) => new URL(response.url()).pathname === USE_PATH);
  await openApp(page, server.origin, account);
  expect((await pageOpenReply).status(), "the page-open ping is accepted").toBe(200);
  expect(requests.uses()).toBe(1);
  await moveClock(page, 60_000);
  // The session ends just before the opening's ping reaches the server.
  await page.route((url) => new URL(url).pathname === USE_PATH, async (route) => {
    await endSessionThroughApi(playwright, context, server.origin);
    await route.continue();
  });
  // My account's load (its account, two-step and session reads) is held for the whole test, so no
  // reply of the load can open the dialog: only the ping's refusal can (pull request 14, review
  // rounds 1 and 2). Held, each read gives up at its own deadline as failed or cannot be checked,
  // never signed out, so the load then shows its failure, not the dialog. The ping's refusal starts
  // E1's session read, which comes after the load's and is sent on.
  const held = { account: 0, twoStep: 0, session: 0 };
  let loadSessionHeld = false;
  await page.route((url) => new URL(url).pathname === "/api/v1/account", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    held.account += 1;
    return new Promise(() => {});
  });
  await page.route((url) => new URL(url).pathname === "/api/v1/account/two-step", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    held.twoStep += 1;
    return new Promise(() => {});
  });
  let opening = false;
  await page.route((url) => new URL(url).pathname === SESSION_PATH, (route) => {
    if (route.request().method() !== "GET" || !opening || loadSessionHeld) return route.fallback();
    loadSessionHeld = true;
    held.session += 1;
    return new Promise(() => {});
  });
  const pingReply = page.waitForResponse((response) => new URL(response.url()).pathname === USE_PATH);
  await page.locator(".account-trigger").click();
  opening = true;
  await page.getByRole("button", { name: "My account" }).click();
  const ping = await pingReply;
  expect(ping.status(), "the ping is refused").toBe(401);
  expect((await ping.json()).error?.code).toBe("not_signed_in");
  await expect(endedDialog(page)).toBeVisible();
  expect(held, "My account's three reads were sent and are still held").toEqual({ account: 1, twoStep: 1, session: 1 });
  expect(requests.uses()).toBe(2);
  expect(await posts(page)).toEqual([JSON.stringify({ kind: "session-changed" })]);
});

test("No channel: in a browser without BroadcastChannel the page opens without an error and the visibility check still works", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "nochannel", "Nell Nochannel");
  await signInContext(page.context(), server.origin, account);
  await page.addInitScript(() => { delete window.BroadcastChannel; });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await openApp(page, server.origin, account);
  expect(await page.evaluate(() => typeof window.BroadcastChannel)).toBe("undefined");
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, page.context(), server.origin);
  await setVisibility(page, "visible");
  await expect(signInHeading(page)).toBeVisible();
  expect(errors).toEqual([]);
});
