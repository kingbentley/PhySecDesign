import { expect, test } from "@playwright/test";
import { nextCode, wrongCode } from "./two-step-helpers.mjs";
import {
  LEAVE_PATH,
  PASSWORD,
  SECOND_STEP_PATH,
  SESSION_COOKIE,
  accountThroughApi,
  afterFrames,
  beforeEachSecondStep,
  codeField,
  cookiesNamed,
  countBodiesRead,
  countRequests,
  cutSecondStepAndFailReads,
  emailFor,
  expectSecretEqual,
  holdRoute,
  holdSecondStepBody,
  openSecondStep,
  passwordField,
  passwordStep,
  secondHeading,
  servers,
  sessionReadWith,
  signInElsewhere,
  signInHeading,
} from "./second-step-helpers.mjs";

// The sign-in page's second step (second-step.spec.mjs says how these files run): "Back to sign in" while a code is
// being checked, the sign-in it leaves, and what that leave must not end.
//
// Pull request 13, review round 2 (orchestrator ruling of 2026-11-24, option (b)): "Back to sign in"
// abandons the second-step request in flight. Round 1's real-server late-success tests stood here;
// with the request aborted, a late success can no longer reach the page from a real server, so they
// became the "Back while a correct code is being checked" and "finding 2's sequence" tests.

// Serial, as each server holds one installation. Each sign-in runs a deliberately slow scrypt hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeEach(beforeEachSecondStep);

test("Abort before headers (the premise of review round 2's fix): a reply whose request the page aborted before its headers arrived sets no cookie", async ({ page }) => {
  const { createServer } = await import("node:http");
  let releaseReply;
  const replyHeld = new Promise((resolve) => { releaseReply = resolve; });
  let reached;
  const requestReached = new Promise((resolve) => { reached = resolve; });
  let replied;
  const replySent = new Promise((resolve) => { replied = resolve; });
  // A local server: the page at `/`, and `/slow`, which the server completes only when the test
  // releases it, then answers with a cookie.
  const server = createServer(async (request, response) => {
    if (request.url === "/control") {
      // The control: answered at once with a cookie, to show this server's cookies are kept.
      response.writeHead(200, { "set-cookie": "control=kept; Path=/", "content-type": "application/json" });
      response.end("{}");
      return;
    }
    if (request.url === "/slow") {
      reached();
      await replyHeld;
      response.writeHead(200, { "set-cookie": "probe=late; Path=/", "content-type": "application/json" });
      response.end("{}");
      replied();
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>probe</title>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await page.goto(`${origin}/`);
    await page.evaluate(() => {
      window.__probe = new AbortController();
      window.__probeResult = fetch("/slow", { method: "POST", signal: window.__probe.signal }).then(() => "answered", (error) => error.name);
    });
    await requestReached;
    expect(await page.evaluate(() => { window.__probe.abort(); return window.__probeResult; })).toBe("AbortError");
    releaseReply();
    await replySent;
    // Time for a late reply to land, were the browser to apply it.
    await page.waitForTimeout(500);
    await page.evaluate(() => fetch("/control", { method: "POST" }).then((response) => response.text()));
    const names = (await page.context().cookies(origin)).map((cookie) => cookie.name);
    expect(names, "the control's cookie was kept, so the probe could have seen one").toContain("control");
    expect(names, "the aborted request's late reply set no cookie").not.toContain("probe");
  } finally {
    releaseReply();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("In flight, a late success after Back to sign in (mocked): the abandoned request's success never reaches the page, so the app does not open; the password form stays usable", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("latesuccess", testInfo), name: "Lena Late", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  await countBodiesRead(page);
  // Mocked: the success body only, with no session cookie, so nothing on the server changes. Since
  // review round 2 the page aborts the request on "Back to sign in", so the fulfil finds nothing to
  // answer; `answered` settles once it has been tried either way.
  let answered;
  const answerTried = new Promise((resolve) => { answered = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived();
    await held;
    try {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: account.name }) });
    } catch {
      // Aborted by the page.
    } finally {
      answered();
    }
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill(wrongCode(account.secret));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // Opening the app starts with a session read (`onSignedIn` in main.jsx); with no session cookie
  // that read would answer signed out and leave this page showing, so the read itself is what is
  // checked: none may follow the late reply.
  const sessionReads = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session") sessionReads.push(request.url()); });
  release();
  await answerTried;
  await afterFrames(page);
  expect(sessionReads, "no session read after the late reply").toHaveLength(0);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(passwordField(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).not.toHaveAttribute("aria-disabled", "true");
});

test("In flight, Back while a correct code is being checked: the request is abandoned and the sign-in left, whatever the page had seen; the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("abandoned", testInfo), name: "Abe Abandon", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  // Held, then passed to the real server if the browser still wants it (Playwright's continue of a
  // request the page has aborted does nothing, without an error). `continued` settles once that has
  // been tried, so the checks below come after anything the release could cause (review layer).
  let continueTried;
  const continued = new Promise((resolve) => { continueTried = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived();
    await held;
    try { await route.continue(); } catch { /* aborted by the page */ } finally { continueTried(); }
  });
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, "/api/v1/session/leave-sign-in");
  const abandoned = [];
  page.on("requestfailed", (request) => { if (new URL(request.url()).pathname === SECOND_STEP_PATH) abandoned.push(request.url()); });
  const { code } = await nextCode(account.secret, account.step);
  await codeField(page).fill(code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  // Waited for, not slept on (review round 3): the abort and the leave's reply.
  const failed = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === SECOND_STEP_PATH);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await failed;
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  release();
  await continued;
  await afterFrames(page);
  expect(abandoned, "the page abandoned (aborted) the second-step request").toHaveLength(1);
  // Signed out on every abandon of a second step in flight (orchestrator ruling of 2026-11-24, (a)).
  expect(leaves, "the sign-in was left once").toHaveLength(1);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await expect(passwordField(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).not.toHaveAttribute("aria-disabled", "true");
});

test("In flight, finding 2's sequence: A's second step held, Back, then B (two-step) signs in with password and code while A's reply is released: B's code signs in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("seqfirst", testInfo), name: "Ada Seq", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("seqsecond", testInfo), name: "Ben Seq", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  const context = page.context();
  let firstHeld = true;
  let firstStatus = null;
  let answered;
  const answerTried = new Promise((resolve) => { answered = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    // Only the first account's request is held; the second's goes straight to the server.
    if (!firstHeld) return route.continue();
    firstHeld = false;
    // A's second step reaches the server at once, with A's pending cookie, as a request already on
    // the wire does (a continued request would be sent with the cookies of the moment it is
    // continued, B's); only its reply's delivery to the page is held. It is sent from a separate
    // request context holding the browser's cookies of this moment, because `route.fetch()` stores
    // the reply's cookies in the browser at once (review round 3): A's cookies may reach the browser
    // only with the held reply.
    const isolated = await playwright.request.newContext({ storageState: { cookies: (await context.storageState()).cookies, origins: [] } });
    let response = null;
    try {
      response = await isolated.fetch(route.request());
      firstStatus = response.status();
    } catch (error) {
      // Fails the test at once below (A's status) rather than at its timeout.
      firstStatus = `fetch failed: ${error.message}`;
    }
    arrived();
    try {
      await held;
      if (response) {
        try { await route.fulfill({ response }); } catch { /* aborted by the page */ }
      }
    } finally {
      answered();
      await isolated.dispose();
    }
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  expect(firstStatus, "A's code signed in on the server").toBe(200);
  expect(await cookiesNamed(context, SESSION_COOKIE), "A's session cookie has not reached the browser").toEqual([]);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // B's password step: the page shows B's second step, with B's pending cookie set.
  await passwordStep(page, second);
  await expect(secondHeading(page)).toBeVisible();
  // A's held reply is released now, after B's pending cookie was set, and delivered (or refused,
  // the page having abandoned it) before B's code is sent.
  release();
  await answerTried;
  await afterFrames(page);
  const { code } = await nextCode(second.secret, second.step);
  await codeField(page).fill(code);
  const sending = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  expect((await sending).status(), "B's code signs in").toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
});

test("In flight, the gap: a success's cookies are stored but the page has not yet seen the reply when the person goes back: the page leaves the sign-in anyway, and the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("gap", testInfo), name: "Gail Gap", password: PASSWORD });
  // The page's second-step fetch goes to the real server and completes (the browser stores the
  // session cookie), but the page is not given the reply until `window.__releaseReply()`; the
  // page's abort rejects it. So when Back is pressed the cookie is stored and the page knows nothing.
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path) return realFetch(input, init);
      const { signal, ...rest } = init;
      const real = await realFetch(input, rest);
      window.__replyStored = true;
      return new Promise((resolve, reject) => {
        window.__releaseReply = () => resolve(real);
        signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    };
  }, SECOND_STEP_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => window.__replyStored === true);
  expect(await cookiesNamed(context, SESSION_COOKIE), "the server's session cookie is in the browser").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 }).catch(() => null);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await leftReply)?.status(), "the sign-in was left").toBe(200);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("");
});

test("In flight, Back's leave confirmed after the app has opened (the visibility check found the stored session): the page reloads and shows the sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("reopened", testInfo), name: "Rhys Reopened", password: PASSWORD });
  // As in "the gap": the browser stores the success's cookies, the page is never given the reply.
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path) return realFetch(input, init);
      const { signal, ...rest } = init;
      const real = await realFetch(input, rest);
      window.__replyStored = true;
      return new Promise((resolve, reject) => {
        window.__releaseReply = () => resolve(real);
        signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    };
  }, SECOND_STEP_PATH);
  // Back's leave is held until the app has opened.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => window.__replyStored === true);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaveSent;
  // The tab's visibility check (D-16) reads the session, which the browser still holds: the app opens.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  const reloaded = page.waitForEvent("load");
  releaseLeave();
  await reloaded;
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("In flight, a success's headers already arrived when the person goes back: that session is ended at once, and the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("headers", testInfo), name: "Hedy Headers", password: PASSWORD });
  await holdSecondStepBody(page);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  expect(await cookiesNamed(context, SESSION_COOKIE), "the server's session cookie is in the browser").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 }).catch(() => null);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await leftReply)?.status(), "the page ended the session at once").toBe(200);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await expect(passwordField(page)).toBeFocused();
});

test("Leaving keeps another tab's sign-in (SCRUM-293): after Back to sign in, the session made meanwhile elsewhere stays and the abandoned one is ended", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const left = await accountThroughApi(playwright, server.origin, { email: emailFor("leftback", testInfo), name: "Lena Left", password: PASSWORD });
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("keptback", testInfo), name: "Kim Kept", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  await openSecondStep(page, server.origin, left);
  await codeField(page).fill((await nextCode(left.secret, left.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  const other = await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is alive before the leave").toBe(true);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is ended").toBe(false);
  expect(await sessionReadWith(playwright, server.origin, other)).toMatchObject({ signedIn: true, name: kept.name });
  expectSecretEqual((await cookiesNamed(context, SESSION_COOKIE))[0]?.value, other.value, "the newer cookie is not cleared");
});

test("Leaving keeps another tab's sign-in (SCRUM-297): a failed session read ends the abandoned session only, not one made while the request was on its way", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const left = await accountThroughApi(playwright, server.origin, { email: emailFor("leftread", testInfo), name: "Rolf Left", password: PASSWORD });
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("keptread", testInfo), name: "Kaja Kept", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, left);
  await codeField(page).fill((await nextCode(left.secret, left.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaving.reached;
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  const other = await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is alive before the leave").toBe(true);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  leaving.release();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is ended").toBe(false);
  expect(await sessionReadWith(playwright, server.origin, other)).toMatchObject({ signedIn: true, name: kept.name });
});
