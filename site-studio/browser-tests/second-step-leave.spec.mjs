import { expect, test } from "@playwright/test";
import { nextCode } from "./two-step-helpers.mjs";
import { countHandledReplies } from "./handled-replies.mjs";
import { refusalFor } from "./answer-in-turn.mjs";
import { addressFor } from "./test-addresses.mjs";
import {
  APP,
  EXPIRED,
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
  countSecondStepRequests,
  cutSecondStepAndFailReads,
  emailFor,
  expectSignedOut,
  holdRoute,
  holdSecondStepBody,
  isPath,
  openSecondStep,
  passwordField,
  passwordStep,
  secondHeading,
  servers,
  sessionReadWith,
  signInElsewhere,
  signInHeading,
  submitAndWait,
} from "./second-step-helpers.mjs";

// The sign-in page's second step (second-step.spec.mjs says how these files run): a second step the server took whose
// reply was lost, cut off or unreadable, and the leave that ends its session, confirmed or not.

// Serial, as each server holds one installation. Each sign-in runs a deliberately slow scrypt hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeEach(beforeEachSecondStep);

/**
 * The page's first second-step request is sent to the server from outside the browser, so the server does all of it
 * while the browser gets no reply's cookies: the page gets `answer`, or a dropped connection. `made()` answers the
 * session cookie the server set. Later requests go through.
 */
async function dropSecondStepReply(page, playwright, testInfo, answer = null) {
  let first = true;
  let cookie = null;
  await page.route(isPath(SECOND_STEP_PATH), async (route) => {
    if (!first) return route.continue();
    first = false;
    // With the browser's cookies of this moment: WebKit leaves the Cookie header off an intercepted request.
    const other = await playwright.request.newContext({ storageState: { cookies: (await page.context().storageState()).cookies, origins: [] } });
    try {
      const url = route.request().url();
      const headers = { origin: new URL(url).origin, "content-type": "application/json", ...APP, "CF-Connecting-IP": addressFor(testInfo) };
      const reply = await other.post(url, { headers, data: route.request().postData() });
      expect(reply.status()).toBe(200);
      [cookie] = (await other.storageState()).cookies.filter((each) => SESSION_COOKIE.test(each.name));
    } finally {
      await other.dispose();
    }
    return answer ? route.fulfill(answer) : route.abort("connectionreset");
  });
  return { made: () => cookie };
}

const leaveReply = (page) => page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 });

const NETWORK = "The server could not be reached. Check the connection and try again.";

/** An account on its second step whose first code the server takes and whose reply is lost. */
async function unansweredSecondStep(page, playwright, testInfo, label, name, answer = null) {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD });
  const dropped = await dropSecondStepReply(page, playwright, testInfo, answer);
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, LEAVE_PATH);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  return { server, account, leaves, made: dropped.made };
}

test("A second step the server took but never answered: Back to sign in ends the session it made", async ({ page, playwright }, testInfo) => {
  const { server, leaves, made } = await unansweredSecondStep(page, playwright, testInfo, "lostback", "Bea Lost");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is alive before the leave").toBe(true);
  expect(leaves, "not left at the failure itself: the same code can be tried again").toEqual([]);
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took but never answered: Verify again is refused as expired and ends the session it made", async ({ page, playwright }, testInfo) => {
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostagain", "Ada Again");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(EXPIRED);
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took and answered may_have_been_saved: the return to the password form ends the session it made", async ({ page, playwright }, testInfo) => {
  // Listened for from the start: the leave follows the reply at once.
  const replies = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === LEAVE_PATH) replies.push(response); });
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostmaybe", "May Lost", refusalFor("may_have_been_saved"));
  await expect(signInHeading(page)).toBeVisible();
  await expect.poll(() => replies.length).toBe(1);
  expect(await replies[0].json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took but never answered: the page going ends the session it made, and another sign-in stays", async ({ page, playwright }, testInfo) => {
  const context = page.context();
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostgone", "Gus Gone");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("lostgonekept", testInfo), name: "Kit Kept", password: PASSWORD, twoStep: false });
  await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  const answered = leaveReply(page);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // Its body cannot be read: the answer that a session was ended reloads the app, which another sign-in holds.
  expect((await answered).status()).toBe(200);
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
  await expect(page.getByTestId("account-name")).toHaveText(kept.name);
});

test("A second step the server took, answered by a success of another shape: Back to sign in ends the session it made", async ({ page, playwright }, testInfo) => {
  const answer = { status: 200, contentType: "application/json", body: "{}" };
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostshape", "Sia Shape", answer);
  await expect(page.getByRole("alert")).not.toBeEmpty();
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step that never reached the server: Verify again signs in, and nothing is left", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("neversent", testInfo), name: "Nils Never", password: PASSWORD });
  let first = true;
  await page.route(isPath(SECOND_STEP_PATH), (route) => {
    if (!first) return route.continue();
    first = false;
    return route.abort("connectionreset");
  });
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, LEAVE_PATH);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  expect(await submitAndWait(page, "Verify and sign in")).toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await afterFrames(page);
  expect(leaves).toEqual([]);
});

test("A correct code's 200 cut off and the session read failing (review round 4): the page ends the session as Back does and shows the existing refusal on the code form; a code sent meanwhile waits for that leave", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("readfails", testInfo), name: "Reid Readfails", password: PASSWORD });
  await cutSecondStepAndFailReads(page);
  // The leave is held, so the test can see the browser still holds the session, and a code sent
  // meanwhile, before it is answered.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  expect(await page.evaluate(() => window.__failedReads ?? 0), "the settling session read failed").toBeGreaterThanOrEqual(1);
  // Session reads work again from here, so the rest runs under normal conditions.
  await page.evaluate(() => { window.__failSessionReads = false; });
  expect(await cookiesNamed(context, SESSION_COOKIE), "the session is still in the browser while the leave is held").toHaveLength(1);
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  await expect(secondHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  // A code sent while that leave runs waits for its reply.
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === SECOND_STEP_PATH) order.push("second step sent"); });
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await afterFrames(page);
  expect(secondSteps, "no second step sent while the leave runs").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  const retried = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  releaseLeave();
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  // The success had consumed the pending sign-in, so the code sent after the leave finds it expired.
  expect((await retried).status()).toBe(401);
  expect(secondSteps).toHaveLength(2);
  expect(order, "the code was sent only after the leave's reply").toEqual(["leave answered", "second step sent"]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText(EXPIRED);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("A visibility read that found the session before the failed-read leave was confirmed (review round 5): its answer, arriving after the confirmation, does not open the app; the refusal stays on the code form, and a later read applies", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("staleread", testInfo), name: "Stella Stale", password: PASSWORD });
  const other = await accountThroughApi(playwright, server.origin, { email: emailFor("laterread", testInfo), name: "Lars Later", password: PASSWORD, twoStep: false });
  await countBodiesRead(page);
  // The leave's reply is read as text (`postJson.js`): counted here, so the test knows the page has its confirmation.
  await page.addInitScript(() => {
    const read = Response.prototype.text;
    Response.prototype.text = async function text() {
      try {
        return await read.call(this);
      } finally {
        if (new URL(this.url, location.href).pathname === "/api/v1/session/leave-sign-in") window.__leavesRead = (window.__leavesRead ?? 0) + 1;
      }
    };
  });
  await cutSecondStepAndFailReads(page);
  // The failed read's leave is held, so a visibility read can be answered while the browser still holds the session.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  // The tab's visibility check (D-16) reads the session; the server answers while the leave is held.
  await page.evaluate(() => { window.__failSessionReads = false; window.__holdSessionReads = true; });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(() => window.__heldReadSignedIn !== undefined);
  expect(await page.evaluate(() => window.__heldReadSignedIn), "the held read found the session").toBe(true);
  await page.evaluate(() => { window.__holdSessionReads = false; });
  // The leave is answered and the page has read its body (the confirmation) before the read's reply reaches it.
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  releaseLeave();
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  await page.waitForFunction(() => (window.__leavesRead ?? 0) >= 1);
  await afterFrames(page);
  const readsBefore = await page.evaluate(() => window.__bodiesRead?.["/api/v1/session"] ?? 0);
  // Released before the read's own 5-second deadline (`readSession`) aborted it; an aborted read answers
  // "cannot be checked", which the page ignores whatever the fix, so the test would prove nothing.
  const abortedAtRelease = await page.evaluate(() => { const aborted = window.__heldReadSignal?.aborted === true; window.__releaseSessionRead(); return aborted; });
  expect(abortedAtRelease, "the held read was still live when released").toBe(false);
  await page.waitForFunction((before) => (window.__bodiesRead?.["/api/v1/session"] ?? 0) > before, readsBefore);
  await afterFrames(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(secondHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  await expectSignedOut(context, server.origin);
  // A read started after the confirmation applies as usual: signed in from another tab, the app opens.
  const tab = await context.newPage();
  await tab.setExtraHTTPHeaders({ "CF-Connecting-IP": addressFor(testInfo) });
  await tab.goto(`${server.origin}/`);
  await passwordStep(tab, other);
  await expect(tab.getByTestId("account-name")).toHaveText(other.name);
  await tab.close();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
});

test("The failed-read leave not confirmed (review round 4): a code submit and, after Back, a password submit both wait for it; the code is never sent, and the sign-in waits for the one retry's reply", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("retryfirst", testInfo), name: "Rory Retry", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("retrysecond", testInfo), name: "Rena Retry", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // The first leave is held, then gets no confirmation (a server error); the second, the one
  // retry, is held, then goes through; later ones go through.
  let leaveCalls = 0;
  let releaseFirst;
  const firstHeld = new Promise((resolve) => { releaseFirst = resolve; });
  let releaseRetry;
  const retryHeld = new Promise((resolve) => { releaseRetry = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) { await firstHeld; return route.fulfill({ status: 500, body: "" }); }
    if (leaveCalls === 2) await retryHeld;
    return route.continue();
  });
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const firstSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await firstSent;
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  // A code submit waits for that leave; Back; then a password submit as another account waits too.
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  // The first leave is answered unconfirmed: one waiter starts the retry, and neither sends anything else meanwhile.
  const retrySent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  releaseFirst();
  await retrySent;
  await afterFrames(page);
  expect(order, "no sign-in sent while the retry runs").toEqual(["leave answered"]);
  releaseRetry();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "leave answered", "sign-in sent"]);
  expect(secondSteps, "the code typed before Back was never sent").toHaveLength(1);
  expect(leaveCalls, "the leave and one retry, no more").toBe(2);
});

test("An unanswered second step, then a failed session read on the next: Back sends no second leave, and the next sign-in waits for the one running", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("onceleft", testInfo), name: "Opal Once", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("oncenext", testInfo), name: "Oren Next", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // The first leave is held; any later one goes through.
  let leaveCalls = 0;
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) await leaveHeld;
    return route.continue();
  });
  await openSecondStep(page, server.origin, first);
  // The first code gets no reply and never reaches the server.
  const secondStepUrl = (url) => url.pathname === SECOND_STEP_PATH;
  await page.route(secondStepUrl, (route) => route.abort());
  await page.evaluate(() => { window.__cutDone = true; });
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  // The same code again: the server takes it, its reply is cut off and the session read fails.
  await page.unroute(secondStepUrl);
  await page.evaluate(() => { window.__cutDone = false; });
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  expect(order, "no sign-in sent while the leave runs").toEqual([]);
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "sign-in sent"]);
  expect(leaveCalls, "one leave for that run").toBe(1);
});

for (const unansweredFirst of [true, false]) {
  test(`${unansweredFirst ? "An unanswered second step, then a failed session read" : "A first code whose session read failed,"} whose leave is not confirmed: Back sends it once more, which ends the session`, async ({ page, playwright }, testInfo) => {
    const [server] = servers(testInfo);
    const account = await accountThroughApi(playwright, server.origin, { email: emailFor(unansweredFirst ? "putback" : "putbackfirst", testInfo), name: "Perry Back", password: PASSWORD });
    const handled = await countHandledReplies(page, LEAVE_PATH);
    await cutSecondStepAndFailReads(page);
    // The first leave gets no confirmation (a server error); the next goes through.
    let leaveCalls = 0;
    await page.route((url) => url.pathname === LEAVE_PATH, (route) => {
      leaveCalls += 1;
      return leaveCalls === 1 ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : route.continue();
    });
    await openSecondStep(page, server.origin, account);
    if (unansweredFirst) {
      const secondStepUrl = (url) => url.pathname === SECOND_STEP_PATH;
      await page.route(secondStepUrl, (route) => route.abort());
      await page.evaluate(() => { window.__cutDone = true; });
      await codeField(page).fill((await nextCode(account.secret, account.step)).code);
      await page.getByRole("button", { name: "Verify and sign in" }).click();
      await expect(page.getByRole("alert")).toHaveText(NETWORK);
      await page.unroute(secondStepUrl);
      await page.evaluate(() => { window.__cutDone = false; });
    } else {
      await codeField(page).fill((await nextCode(account.secret, account.step)).code);
    }
    const unconfirmed = leaveReply(page);
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    expect((await unconfirmed).status()).toBe(500);
    await page.evaluate(() => { window.__failSessionReads = false; });
    await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
    // The page has finished with the unconfirmed reply.
    await handled.atLeast(1);
    const [abandoned] = await cookiesNamed(page.context(), SESSION_COOKIE);
    expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the session is alive after the unconfirmed leave").toBe(true);
    const answered = leaveReply(page);
    await page.getByRole("button", { name: "Back to sign in" }).click();
    expect(await (await answered).json()).toEqual({ sessionEnded: true });
    expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the session is ended").toBe(false);
    expect(leaveCalls).toBe(2);
  });
}

test("A left run put back, then a sign-in that succeeds with the password alone: no further leave, and the app is not reloaded", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("dropfirst", testInfo), name: "Dora Drop", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("dropsecond", testInfo), name: "Dirk Drop", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // Neither the leave nor its retry is confirmed; a later one would go through. The first is held until after Back.
  let leaveCalls = 0;
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => url.pathname === LEAVE_PATH, async (route) => {
    leaveCalls += 1;
    if (leaveCalls > 2) return route.continue();
    if (leaveCalls === 1) await leaveHeld;
    return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const sent = page.waitForRequest((request) => new URL(request.url()).pathname === LEAVE_PATH, { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await sent;
  await page.evaluate(() => { window.__failSessionReads = false; window.__sameDocument = true; });
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  // A check that nothing more is sent, and nothing reloads, has to wait.
  await page.waitForTimeout(1000);
  expect(leaveCalls, "the leave and its one retry").toBe(2);
  expect(await page.evaluate(() => window.__sameDocument === true), "the page did not reload").toBe(true);
});

test("In flight, a leave from Back still running: the next password submit waits for its reply before the sign-in is sent", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("waitfirst", testInfo), name: "Wyn Wait", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("waitsecond", testInfo), name: "Wes Wait", password: PASSWORD, twoStep: false });
  // The second-step request is held (and abandoned by Back); the leave it causes is held too.
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    await new Promise(() => {});
    void route;
  });
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  const order = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  await openSecondStep(page, server.origin, first);
  order.length = 0;
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaveSent;
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  expect(order, "no sign-in sent while the leave runs").toEqual([]);
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "sign-in sent"]);
});

test("In flight, the leave at Back not confirmed: the next password submit first tries it once more, then signs in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("unconfirmed", testInfo), name: "Una Confirmed", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("unconfirmednext", testInfo), name: "Ned Next", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  // The first leave gets no confirmation (a server error); later ones go through.
  let leaveCalls = 0;
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) return route.fulfill({ status: 500, body: "" });
    return route.continue();
  });
  const order = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/session/leave-sign-in" || path === "/api/v1/session/sign-in") order.push(path);
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  order.length = 0;
  const unconfirmed = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await unconfirmed).status()).toBe(500);
  await expect(signInHeading(page)).toBeVisible();
  // The next password submit: the leave is tried again first, then the sign-in is sent.
  await passwordStep(page, second);
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order, "leave at Back, the retry, then the sign-in").toEqual(["/api/v1/session/leave-sign-in", "/api/v1/session/leave-sign-in", "/api/v1/session/sign-in"]);
});

test("A leave the server does not confirm is kept (SCRUM-293): each later submit and leave tries it again, until its session is ended", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("keptleave", testInfo), name: "Ulla Unended", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("keptleavenext", testInfo), name: "Ivar Next", password: PASSWORD });
  await holdSecondStepBody(page);
  // The first three leaves get no confirmation (a server error); later ones go through.
  const left = [];
  await page.route(isPath(LEAVE_PATH), async (route) => {
    left.push(route.request().postDataJSON().run);
    if (left.length <= 3) return route.fulfill({ status: 500, body: "" });
    return route.continue();
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect.poll(() => left.length).toBe(1);
  // Each next submit tries it once more, unconfirmed again, and is not held back.
  await passwordStep(page, second);
  await expect(secondHeading(page)).toBeVisible();
  expect(left).toEqual([left[0], left[0]]);
  const secondSent = await holdRoute(page, SECOND_STEP_PATH);
  await codeField(page).fill((await nextCode(second.secret, second.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await secondSent.reached;
  expect(left).toEqual([left[0], left[0], left[0]]);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "still alive after three unconfirmed leaves").toBe(true);
  const confirmed = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH && response.request().postDataJSON().run === left[0]);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await confirmed).json()).toEqual({ sessionEnded: true });
  await expect.poll(() => left.length, "both sign-ins are left").toBe(5);
  expect(new Set(left.slice(3)).size).toBe(2);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the first session is ended").toBe(false);
});
