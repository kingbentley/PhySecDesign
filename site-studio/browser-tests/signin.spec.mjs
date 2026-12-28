import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { accountThroughApi, emailFor, focusedOnAppear, watchFocusOnAppear, watchFocusOnAppearFromLoad } from "./two-step-helpers.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { PROTOTYPE_PATH, SECOND, answerPrototypeProject, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { NO_ANSWER, answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";
import { countHandledReplies } from "./handled-replies.mjs";

// The sign-in page (S-26), the account menu and sign-out (story 1.3, CAP-1, CAP-4, CAP-5, CAP-14)
// against the real built Worker. Each project has its own pair of servers: the first holds the
// installation most tests use, completed through the API; the second is set up by the test of two
// installations on one host and holds the administrator with an 80-character name (A-20, V-14),
// whose set-up is shared with projects.spec.mjs (project-test-helpers.mjs; story 1.7, D-11). Since
// story 1.7 a signed-in landing shows the projects list; the tests that need the prototype sign in at
// a fixed project's address, whose record read the test answers (D-11).
// Requests with no `CF-Connecting-IP` do not come from the unknown address: the local runtime sets
// the header to 127.0.0.1 on a request that has none, so they all share one known address, with
// the limit of 20 failures over 15 minutes (V-15), across every spec file on the server. A test
// that produces failures therefore sends its own address (test-addresses.mjs), and the tests that
// exercise a limit on purpose keep their own fixed ones (192.0.2.61 and 192.0.2.62).

// Serial, as each server holds one installation. Each sign-in runs a deliberately slow scrypt hash,
// and the first test also meets six freshly started servers, so a test may take longer than 30 s.
test.describe.configure({ mode: "serial", timeout: 90_000 });

const ADMIN = {
  installationName: "Harbourside Facilities",
  name: "Robin Example",
  email: "robin.admin@harbourside.example",
  password: "a long and correct sign-in passphrase",
};
const LONG_NAME = SECOND.name;
const REVIEW_LINK = `#review=${"a".repeat(32)}.${"b".repeat(64)}`;
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const MARKER_COOKIE = /^__Host-ssd-m-[0-9a-f]{32}$/;
const ONE_MESSAGE = "That email and password do not match.";

const servers = (testInfo) => signInServers(testInfo.project.name);

/** Fails on any serious or critical axe violation (standing rule 15). */
async function expectAccessible(page, include, { legacy = false } = {}) {
  let builder = new AxeBuilder({ page });
  if (legacy) builder = builder.setLegacyMode();
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
  expect(serious, "serious or critical axe violations").toEqual([]);
}

async function expectNoSidewaysScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Completes set-up through the API (A-20), unless it is already complete. */
async function completeSetup(request, server, admin) {
  const state = await request.get(`${server.origin}/api/v1/setup/state`);
  if ((await state.json()).state === "closed") return;
  const reply = await request.post(`${server.origin}/api/v1/setup`, {
    headers: { origin: server.origin, "x-site-survey-design": "1" },
    data: { code: server.code, installationName: admin.installationName, name: admin.name, email: admin.email, password: admin.password },
  });
  expect(reply.status(), "set-up through the API").toBe(200);
}

/** The name the first server's installation has: whichever file of the run set it up, or last changed it, chose it. */
let served = ADMIN.installationName;
const signInHeading = (page, installationName = served) =>
  page.getByRole("heading", { name: `Sign in to ${installationName}` });

async function fillSignIn(page, email, password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function signIn(page, origin, admin = ADMIN, path = "/") {
  await page.goto(`${origin}${path}`);
  await expect(signInHeading(page, admin === ADMIN ? served : admin.installationName)).toBeVisible();
  await fillSignIn(page, admin.email, admin.password);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
}

async function openAccountMenu(page) {
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("group", { name: "Account" })).toBeVisible();
}

async function cookiesNamed(context, pattern) {
  return (await context.cookies()).filter((cookie) => pattern.test(cookie.name));
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const [session] = await cookiesNamed(context, SESSION_COOKIE);
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
    headers: { origin, "x-site-survey-design": "1", cookie: `${session.name}=${session.value}` },
    data: {},
  });
  expect(reply.status()).toBe(200);
  await api.dispose();
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

function minimumTarget(testInfo) {
  return testInfo.project.name === "webkit-iphone" ? 44 : 32;
}

test.beforeEach(async ({ request }, testInfo) => {
  const [server] = servers(testInfo);
  await completeSetup(request, server, ADMIN);
  const session = await request.get(`${server.origin}/api/v1/session`, { headers: { "x-site-survey-design": "1" } });
  served = (await session.json()).installationName;
});

test("the set-up done page says to sign in, with a plain Sign in link (D-9)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await page.route("**/api/v1/setup/state", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ state: "open" }) }));
  await page.route("**/api/v1/setup", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ installationName: "Mocked", email: "mocked@example.test" }) }));
  await page.goto(`${server.origin}/setup`);
  await page.getByLabel("Set-up code").fill("MOCKEDCODEMOCKEDCODE2345");
  await page.getByLabel("Name of this installation").fill("Mocked");
  await page.getByLabel("Your name").fill("Mocked Person");
  await page.getByLabel("Email").fill("mocked@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a mocked long password");
  await page.getByLabel("Password again").fill("a mocked long password");
  // The done page appears after the reply: its heading must have focus as it appears.
  await watchFocusOnAppear(page, "heading", "Set-up is complete");
  await page.getByRole("button", { name: "Create administrator and finish" }).click();
  await expect(page.getByTestId("setup-done-next")).toHaveText("Sign in with the email and password you just chose.");
  await expect(page.getByRole("heading", { name: "Set-up is complete" })).toBeFocused();
  expect(await focusedOnAppear(page, "Set-up is complete"), "the heading has focus as it appears").toBe(true);
  const link = page.getByRole("link", { name: "Sign in" });
  await expect(link).toHaveAttribute("href", "/");
  expect(await link.evaluate((element) => element.outerHTML)).toBe('<a href="/" class="ui-focus-ring">Sign in</a>');
  await expect(page.getByRole("link", { name: "Open Site Survey Design" })).toHaveCount(0);
  await expectAccessible(page);
  // SCRUM-290: a target of full height, with the line where the card's 18 px gap puts it.
  const targets = testInfo.project.name === "webkit-iphone" ? [[null, 44]] : [[null, 32], [{ width: 375, height: 700 }, 44]];
  for (const [viewport, minimum] of targets) {
    if (viewport) await page.setViewportSize(viewport);
    const box = await link.boundingBox();
    expect(box.height, `target height at ${page.viewportSize().width}`).toBeGreaterThanOrEqual(minimum);
    // As wide as its words, so the ring and the click stay on them.
    const words = await link.evaluate((element) => { const range = document.createRange(); range.selectNodeContents(element); return range.getBoundingClientRect().width; });
    expect(Math.abs(box.width - words), `target width at ${page.viewportSize().width}`).toBeLessThan(1);
    const above = await page.getByTestId("setup-done-next").boundingBox();
    const line = await link.evaluate((element) => Number.parseFloat(getComputedStyle(element).lineHeight));
    expect(Math.abs(box.y + box.height / 2 - (above.y + above.height + 18 + line / 2))).toBeLessThan(1);
  }
});

test("signed out, the sign-in page names the installation and asks only for email and password, with no prototype", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator(".studio-label")).toHaveCount(0);
  const email = page.getByLabel("Email");
  const password = page.getByLabel("Password");
  await expect(email).toHaveAttribute("type", "email");
  await expect(email).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await expect(email).toHaveCSS("font-size", "16px");
  await expect(password).toHaveCSS("font-size", "16px");
  expect(await email.evaluate((element) => element.form !== null && element.form === document.querySelector("form"))).toBe(true);
  expect(await password.evaluate((element) => element.form !== null)).toBe(true);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Forgot password", exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
});

test("at /setup after set-up a signed-out visitor sees set-up is complete, and its link shows the sign-in page", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  // Shown after the app's set-up state read: its heading must have focus as it appears.
  await watchFocusOnAppearFromLoad(page, "heading", "Set-up is already complete");
  await page.goto(`${server.origin}/setup`);
  await expect(page.getByRole("heading", { name: "Set-up is already complete" })).toBeFocused();
  expect(await focusedOnAppear(page, "Set-up is already complete"), "the heading has focus as it appears").toBe(true);
  await page.getByRole("link", { name: "Open Site Survey Design" }).click();
  await expect(signInHeading(page)).toBeVisible();
});

test("a wrong password and an unknown email get the same one message, which repeats nothing typed", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  // Its own address, and an account and an unknown email of its own for each project and repeat,
  // so its two failures meet no other test's counts and `--repeat-each` never reaches a wait.
  await useOwnAddress(page, testInfo);
  const account = await accountThroughApi(playwright, server.origin, {
    email: emailFor("wrongpassword", testInfo, "signin"),
    name: "Wren Wrongpassword",
    password: "a wrong-password tester's long passphrase",
    twoStep: false,
  });
  await page.goto(`${server.origin}/`);
  const alert = page.getByRole("alert");
  const cases = [[account.email, "not the right password"], [emailFor("nobody.here", testInfo, "signin"), ADMIN.password]];
  for (const [index, [email, password]] of cases.entries()) {
    const reply = page.waitForResponse("**/api/v1/session/sign-in");
    // The first refusal appears after the reply: the alert must have focus as its message appears.
    // (The second shows the same message again, so only its focus is checked.)
    if (index === 0) await watchFocusOnAppear(page, "alert", ONE_MESSAGE);
    await fillSignIn(page, email, password);
    expect((await reply).status()).toBe(401);
    await expect(alert).toHaveText(ONE_MESSAGE);
    await expect(alert).toBeFocused();
    if (index === 0) expect(await focusedOnAppear(page, ONE_MESSAGE), "the alert has focus as its message appears").toBe(true);
    await expect(page.locator("main")).not.toContainText(email);
    await expect(page.getByLabel("Password")).toHaveValue("");
  }
  await expectAccessible(page);
});

test("after too many attempts for an email with no account the page states the wait", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  // Its own network address, so no other test meets this wait (V-15).
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": "192.0.2.61" });
  await page.goto(`${server.origin}/`);
  const email = "no.account.wait@harbourside.example";
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const reply = page.waitForResponse("**/api/v1/session/sign-in");
    await fillSignIn(page, email, `wrong password number ${attempt}`);
    expect((await reply).status(), `attempt ${attempt}`).toBe(401);
    // The page has shown the refusal and emptied the password before the next attempt is typed. The
    // message is the same each time, so the emptied field is what shows this attempt was handled.
    await expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE);
    await expect(page.getByLabel("Password")).toHaveValue("");
  }
  const reply = page.waitForResponse("**/api/v1/session/sign-in");
  await fillSignIn(page, email, "wrong password number 6");
  expect((await reply).status()).toBe(429);
  // The wait is counted from the fifth failure, so a second may pass before the reply.
  await expect(page.getByRole("alert")).toHaveText(/^Too many attempts\. Wait (1 minute|5\d seconds) before trying again\.$/);
  await expectAccessible(page);
});

test("signing in opens the app with an account menu holding the name and Sign out", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await answerPrototypeProject(page);
  await page.goto(`${server.origin}${PROTOTYPE_PATH}`);
  // The email in another letter case with spaces around it still signs in (CAP-2).
  await fillSignIn(page, `  ${ADMIN.email.toUpperCase()} `, ADMIN.password);
  const trigger = page.locator(".account-trigger");
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
  // A screen reader hears what the button is for, with the name (story 1.3 code review).
  await expect(page.getByRole("button", { name: `Account: ${ADMIN.name}` })).toBeVisible();
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  const minimum = minimumTarget(testInfo);
  const triggerBox = await trigger.boundingBox();
  expect(triggerBox.height).toBeGreaterThanOrEqual(minimum);
  expect(triggerBox.width).toBeGreaterThanOrEqual(minimum);
  expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  await openAccountMenu(page);
  await expect(page.getByTestId("account-full-name")).toHaveText(ADMIN.name);
  const signOut = page.getByRole("button", { name: "Sign out" });
  await expect(signOut).toBeVisible();
  const signOutBox = await signOut.boundingBox();
  expect(signOutBox.height).toBeGreaterThanOrEqual(minimum);
  expect(signOutBox.x).toBeGreaterThanOrEqual(0);
  expect(signOutBox.x + signOutBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  await expectAccessible(page, ".account-menu");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Account" })).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // A press outside the menu closes it too (story 1.3 code review).
  await openAccountMenu(page);
  // The header's top-left corner: outside the menu, and on screen in both viewports.
  await page.mouse.click(2, 2);
  await expect(page.getByRole("group", { name: "Account" })).toHaveCount(0);
});

test("signing out shows the sign-in page, removes the session cookie and keeps the marker", async ({ page, context }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator(".studio-label")).toHaveCount(0);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  expect(await cookiesNamed(context, MARKER_COOKIE)).toHaveLength(1);
});

test("when the server does not confirm sign-out the page says that the person may still be signed in, and Sign out stays (E-6; story 12.1, E01-REQ-21)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin);
  const answers = [refusalFor("may_have_been_saved"), refusalFor("updating"), NO_ANSWER, { status: 500, body: "" }];
  const sent = await answerInTurn(page, "/api/v1/session/sign-out", answers);
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  for (let asked = 1; asked <= answers.length; asked += 1) {
    await menu.getByRole("button", { name: "Sign out" }).click();
    await expect.poll(sent.count).toBe(asked);
    await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
    await expect(menu.getByRole("button", { name: "Sign out", exact: true })).not.toHaveAttribute("aria-disabled", /.*/);
    await expectNoneSentByItself(page, sent, asked);
    await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
    await expect(signInHeading(page)).toHaveCount(0);
  }
  await expectAccessible(page, ".account-panel");
  // The message described that attempt only: reopening the menu does not show it again.
  await page.keyboard.press("Escape");
  await openAccountMenu(page);
  await expect(menu.getByRole("alert")).toHaveCount(0);
  // Asked again and confirmed: signed out.
  await menu.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
});

test("a sign-in that may have been completed asks to sign in again, with nothing about the email or password, and holds no session (story 12.1, E01-REQ-10)", async ({ page, context }, testInfo) => {
  const [server] = servers(testInfo);
  const sent = await answerInTurn(page, "/api/v1/session/sign-in", [refusalFor("may_have_been_saved")]);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const line = "The server was updating. Sign in again.";
  await watchFocusOnAppear(page, "alert", line);
  await fillSignIn(page, ADMIN.email, ADMIN.password);
  await expect(page.getByRole("alert")).toHaveText(line);
  await expect(page.getByRole("alert")).toBeFocused();
  expect(await focusedOnAppear(page, line), "the alert has focus as its message appears").toBe(true);
  await expect(page.getByText(ONE_MESSAGE)).toHaveCount(0);
  await expect(page.locator('.signin-form [aria-invalid="true"]')).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue(ADMIN.email);
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expectNoneSentByItself(page, sent, 1);
  await expect(signInHeading(page)).toBeVisible();
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // Signing in again, as asked, opens the app.
  await page.getByLabel("Password").fill(ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
  expect(sent.count()).toBe(2);
});

test("a session ended elsewhere shows the sign-in page, not the prototype, and its cookie is cleared", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin);
  await endSessionThroughApi(playwright, context, server.origin);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator(".studio-label")).toHaveCount(0);
  await expect.poll(async () => (await cookiesNamed(context, SESSION_COOKIE)).length).toBe(0);
});

// Story 1.6, spec 7a1 (D-10): once the person has done something in the app (here, opened the
// account menu), a sign-out elsewhere asks to sign in again in place, over the app, instead of
// replacing it with the sign-in page. A page where nothing was done still shows the sign-in page
// (session-in-place.spec.mjs, "Nothing done yet").
test("when the tab becomes visible again after a sign-out elsewhere, the session-ended dialog shows over the app (D-16; story 1.6, D-10)", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin);
  await openAccountMenu(page);
  // The app's own nodes are marked, so a remount (which would draw new ones with the same text and
  // drop the open menu) cannot pass for the app kept (pull request 14, review round 1).
  await page.evaluate(() => {
    document.querySelector('[data-testid="account-name"]').__keptNode = true;
    document.querySelector('.account-panel[role="group"]').__keptNode = true;
  });
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, server.origin);
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
  await setVisibility(page, "visible");
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await expect(signInHeading(page)).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveCount(1);
  expect(await page.evaluate(() => ({
    name: document.querySelector('[data-testid="account-name"]')?.__keptNode === true,
    menu: document.querySelector('.account-panel[role="group"]')?.__keptNode === true,
  })), "the same app, with its account menu still open under the dialog").toEqual({ name: true, menu: true });
});

test("opening and closing Revisions, not available yet in a shared project, leaves the account menu showing the name (V-13, as story 2.1 changes it)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await answerPrototypeProject(page);
  await signIn(page, server.origin, ADMIN, PROTOTYPE_PATH);
  await page.getByRole("button", { name: "Revisions" }).click();
  await expect(page.getByRole("dialog").getByText("Not available yet in a shared project.")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
});

test("keeps separate sessions and markers on one host; not isolated", async ({ page, context, request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await setUpSecondServer(request, second);
  await signIn(page, first.origin);
  await signIn(page, second.origin, SECOND);
  await page.goto(`${first.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
  await page.goto(`${second.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(SECOND.name);
  // One host name: the browser holds both installations' cookies for it (D-12).
  const sessions = await cookiesNamed(context, SESSION_COOKIE);
  const markers = await cookiesNamed(context, MARKER_COOKIE);
  expect(new Set(sessions.map((cookie) => cookie.name)).size).toBe(2);
  expect(markers).toHaveLength(2);
  expect(new Set(markers.map((cookie) => cookie.name)).size).toBe(2);
});

test("an 80-character name is cut short in the header and shown in full in the menu, with no sideways scroll", async ({ page, request }, testInfo) => {
  const [, second] = servers(testInfo);
  await setUpSecondServer(request, second);
  expect([...LONG_NAME].length).toBe(80);
  // On desktop, 200% zoom is a 640 px wide window; the iPhone profile keeps its own viewport.
  if (testInfo.project.name !== "webkit-iphone") await page.setViewportSize({ width: 640, height: 900 });
  await signIn(page, second.origin, SECOND);
  // The sign-in is a landing (story 1.7, D-5): should the server hold exactly one project, as it does
  // after projects-standard-create.spec.mjs alone (projects cannot be removed), the app opens it, and
  // while the project page loads React hides the list with display:none, where the name measures 0.
  // A signed-in load of /projects is not a landing, so the header is measured on the list, shown.
  await page.goto(`${second.origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  const name = page.getByTestId("account-name");
  await expect(name).toBeVisible();
  expect(await name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  const box = await page.locator(".account-trigger").boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  await openAccountMenu(page);
  const full = page.getByTestId("account-full-name");
  await expect(full).toHaveText(LONG_NAME);
  const fullBox = await full.boundingBox();
  expect(fullBox.x).toBeGreaterThanOrEqual(0);
  expect(fullBox.x + fullBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page, ".account-menu");
});

// Only the set-up state read, the first one, can find no server. A session read that answers 404 or
// not JSON comes after set-up has answered, so it shows "Sign-in cannot be checked" instead (fail
// closed, story 1.3 code review; the next test).
test("where there is no server the prototype opens: the set-up state answering 404 or not JSON", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const cases = [
    ["**/api/v1/setup/state", { status: 404, body: "" }],
    ["**/api/v1/setup/state", { status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "not_found", message: "x" } }) }],
    ["**/api/v1/setup/state", { status: 200, contentType: "text/html", body: "<!doctype html><title>x</title>" }],
  ];
  for (const [pattern, reply] of cases) {
    await page.route(pattern, (route) => route.fulfill(reply));
    await page.goto(`${server.origin}/`);
    await expect(page.locator(".studio-label"), `${pattern} ${reply.status}`).toHaveText("Site Survey Design");
    await expect(page.locator(".account-trigger")).toHaveCount(0);
    await expect(signInHeading(page)).toHaveCount(0);
    await page.unroute(pattern);
  }
});

test("when the session read cannot be checked the page says so, offers Try again, and opens no prototype", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const heading = page.getByRole("heading", { name: "Sign-in cannot be checked" });
  // Shown after the session read fails: the heading must have focus as it appears, in each case.
  await watchFocusOnAppearFromLoad(page, "heading", "Sign-in cannot be checked");
  const failures = [
    ["a 500", (route) => route.fulfill({ status: 500, body: "" })],
    ["a 503 updating", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "updating", message: "x" } }) })],
    ["a failed request", (route) => route.abort("connectionrefused")],
    ["no answer within 5 seconds", () => new Promise(() => {})],
    // Fail closed (story 1.3 code review): set-up has answered, so a server is there.
    ["a 404 after set-up answered", (route) => route.fulfill({ status: 404, body: "" })],
    ["a 403 refusal", (route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: "origin_refused", message: "x" } }) })],
    ["a reply of the wrong shape", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedIn: "yes" }) })],
    ["a page that is not JSON", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>x</title>" })],
  ];
  for (const [name, handler] of failures) {
    await page.route("**/api/v1/session", handler);
    await page.goto(`${server.origin}/`);
    await expect(heading, name).toBeVisible();
    await expect(heading, name).toBeFocused();
    expect(await focusedOnAppear(page, "Sign-in cannot be checked"), `${name}: the heading has focus as it appears`).toBe(true);
    await expect(page.locator(".studio-label")).toHaveCount(0);
    await page.unroute("**/api/v1/session");
  }
  await page.route("**/api/v1/session", (route) => route.fulfill({ status: 500, body: "" }));
  await page.goto(`${server.origin}/`);
  await expect(heading).toBeVisible();
  await expectAccessible(page);
  let reads = 0;
  await page.unroute("**/api/v1/session");
  page.on("request", (request) => { if (request.url().endsWith("/api/v1/session")) reads += 1; });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(signInHeading(page)).toBeVisible();
  expect(reads).toBe(1);
});

test("a well-formed reviewer link opens without sign-in; a malformed one shows the sign-in page", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const reviewHeading = page.getByRole("heading", { name: /^(Review unavailable|Opening revision review)$/ });
  await page.goto(`${server.origin}/${REVIEW_LINK}`);
  await expect(reviewHeading).toBeVisible();
  await expect(signInHeading(page)).toHaveCount(0);
  await page.goto(`${server.origin}/#review=x`);
  await expect(signInHeading(page)).toBeVisible();
  await expect(reviewHeading).toHaveCount(0);
});

test("a reviewer link that arrives by a hash change on the sign-in page opens the review without a reload", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.evaluate((hash) => {
    window.__notReloaded = true;
    location.hash = hash;
  }, REVIEW_LINK);
  await expect(page.getByRole("heading", { name: /^(Review unavailable|Opening revision review)$/ })).toBeVisible();
  expect(await page.evaluate(() => window.__notReloaded)).toBe(true);
});

test("empty fields are explained on the page, the email field is focused, and nothing is sent", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  let sent = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/v1/session/sign-in")) sent += 1; });
  await page.goto(`${server.origin}/`);
  await page.getByRole("button", { name: "Sign in" }).click();
  const email = page.getByLabel("Email");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription("Enter your email address, of at most 254 characters.");
  await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
  expect(sent).toBe(0);
});

test("Try again on 'Set-up cannot be checked' after set-up shows the sign-in page, or at /setup that set-up is complete", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  // Both headings appear after a reply (the failed read, then Try again's): each must have focus
  // as it appears.
  await watchFocusOnAppearFromLoad(page, "heading", "Set-up cannot be checked");
  for (const address of ["/", "/setup"]) {
    await page.route("**/api/v1/setup/state", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto(`${server.origin}${address}`);
    await expect(page.getByRole("heading", { name: "Set-up cannot be checked" })).toBeFocused();
    expect(await focusedOnAppear(page, "Set-up cannot be checked"), `${address}: the heading has focus as it appears`).toBe(true);
    await page.unroute("**/api/v1/setup/state");
    if (address === "/setup") await watchFocusOnAppear(page, "heading", "Set-up is already complete");
    await page.getByRole("button", { name: "Try again" }).click();
    if (address === "/") await expect(signInHeading(page)).toBeVisible();
    else {
      await expect(page.getByRole("heading", { name: "Set-up is already complete" })).toBeFocused();
      expect(await focusedOnAppear(page, "Set-up is already complete"), "the heading has focus as it appears").toBe(true);
    }
    await expect(page.locator(".studio-label")).toHaveCount(0);
  }
});

test("when the tab becomes visible after signing in from another tab, the sign-in page opens the app (D-16)", async ({ page, context }, testInfo) => {
  const [server] = servers(testInfo);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await setVisibility(page, "hidden");
  // Shares the browser's cookies, as another tab would.
  const reply = await context.request.post(`${server.origin}/api/v1/session/sign-in`, {
    headers: { origin: server.origin, "x-site-survey-design": "1" },
    data: { email: ADMIN.email, password: ADMIN.password },
  });
  expect(reply.status()).toBe(200);
  await expect(signInHeading(page)).toBeVisible();
  await setVisibility(page, "visible");
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
});

test("with the marker, the account holder signs in from the same browser while the email is locked elsewhere", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin);
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // Lock the email from another address, with no cookies (CA-44, V-1).
  const attacker = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let locked = false;
  for (let attempt = 1; attempt <= 6 && !locked; attempt += 1) {
    const reply = await attacker.post(`${server.origin}/api/v1/session/sign-in`, {
      headers: { origin: server.origin, "x-site-survey-design": "1", "CF-Connecting-IP": "192.0.2.62" },
      data: { email: ADMIN.email, password: `not the password ${attempt}` },
    });
    locked = reply.status() === 429;
  }
  await attacker.dispose();
  expect(locked, "the email is locked").toBe(true);
  await fillSignIn(page, ADMIN.email, ADMIN.password);
  await expect(page.getByTestId("account-name")).toHaveText(ADMIN.name);
});

// Story 1.17, spec 8 (D-11, D-16, D-22; criteria 13, 16): "Forgot password" on the sign-in page. The server's
// email is off on this server, so the real session read says false; a test that needs the view has the
// signed-out session read say true (`sessionSaysEmail`), and answers the request itself. No real message is
// sent: only email.spec.mjs and email-smtp.spec.mjs turn email on and go the whole way, with stand-ins.
const FORGOT_PATH = "/api/v1/password/forgot";
const SESSION_PATH = "/api/v1/session";
const WITHOUT_EMAIL = "Ask an administrator for a reset link.";
const FORGOT_LEAD = "Enter your email. If it has an account here, we will send a link to set a new password.";
const FORGOT_REPLY = "If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.";
const FORGOT_FAILED = "We could not send that request. Check the connection and try again.";
const EMAIL_LINE = "Enter your email address, of at most 254 characters.";
const forgotButton = (page) => page.getByRole("button", { name: "Forgot password", exact: true });
const forgotHeading = (page) => page.getByRole("heading", { name: "Reset your password", exact: true });
const sendButton = (page) => page.getByRole("button", { name: /^(Send reset link|Sending…)$/ });
const backButton = (page) => page.getByRole("button", { name: "Back to sign in", exact: true });
const lineOf = (page) => page.getByRole("main").getByRole("status");
const pathMatchers = new Map();
const isPath = (path) => {
  if (!pathMatchers.has(path)) pathMatchers.set(path, (url) => new URL(url).pathname === path);
  return pathMatchers.get(path);
};
const jsonReply = (status, body) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

/** Makes every signed-out session read say `value` for "a reset can be sent by email", the rest as the server answers. */
async function sessionSaysEmail(page, value) {
  await page.route(isPath(SESSION_PATH), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    if (body.signedIn === false) body.passwordResetByEmail = value;
    return route.fulfill({ response, body: JSON.stringify(body) });
  });
}

/** The bodies of the "Forgot password" requests the page sends from now on. */
function watchForgot(page) {
  const seen = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === FORGOT_PATH) seen.push(request.postDataJSON());
  });
  return seen;
}

test("Forgot password without email (criterion 13): the control sits under the form, a link-styled button; pressed it shows the one line, takes focus there and sends nothing; the form stays (axe, shared classes)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const sent = watchForgot(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const control = forgotButton(page);
  await expect(control).toBeVisible();
  await expect(control).toHaveClass(/\bui-button-link\b/);
  // Under the form, after the Sign in button.
  const [formBottom, controlTop] = await page.evaluate(() => [
    document.querySelector("form.signin-form").getBoundingClientRect().bottom,
    [...document.querySelectorAll("button")].find((element) => element.textContent === "Forgot password").getBoundingClientRect().top,
  ]);
  expect(controlTop).toBeGreaterThanOrEqual(formBottom);
  await expect(lineOf(page)).toHaveCount(0);
  await control.click();
  await expect(lineOf(page)).toHaveText(WITHOUT_EMAIL);
  await expect(lineOf(page)).toBeFocused();
  // Still the password form; nothing was sent.
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(forgotHeading(page)).toHaveCount(0);
  await control.click();
  await expect(lineOf(page)).toHaveText(WITHOUT_EMAIL);
  expect(sent).toEqual([]);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test("Forgot password view: the email typed so far, a heading that takes focus, its lead, Send reset link and Back to sign in; an empty or malformed email shows the field's line and sends nothing (axe, shared classes)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  const sent = watchForgot(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const typed = emailFor("forgotview", testInfo, "signin");
  await page.getByLabel("Email").fill(typed);
  await page.getByLabel("Password").fill("typed and then dropped");
  await forgotButton(page).click();
  const heading = forgotHeading(page);
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(heading).toHaveJSProperty("tagName", "H1");
  await expect(page.getByText(FORGOT_LEAD, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(typed);
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await expect(sendButton(page)).toHaveText("Send reset link");
  await expect(backButton(page)).toBeVisible();
  await expect(signInHeading(page)).toHaveCount(0);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // An empty email, then one that cannot be an address: the field's line, focus on the field, nothing sent.
  for (const bad of ["", "not an address"]) {
    await page.getByLabel("Email").fill(bad);
    await sendButton(page).click();
    await expect(page.getByText(EMAIL_LINE, { exact: true })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeFocused();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  }
  expect(sent).toEqual([]);
  // Back to sign in: the password form, the email kept, focus on the email field; the password was dropped.
  await page.getByLabel("Email").fill(typed);
  await backButton(page).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(typed);
  await expect(page.getByLabel("Email")).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveValue("");
});

test("While a sign-in is in flight, Forgot password does nothing: the form stays, and the sign-in's refusal then shows on it", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let asked = false;
  await page.route(isPath("/api/v1/session/sign-in"), async (route) => {
    asked = true;
    await held;
    return route.continue();
  });
  await page.goto(`${server.origin}/`);
  const email = emailFor("inflight", testInfo, "signin");
  await fillSignIn(page, email, "a password nobody has");
  await expect.poll(() => asked, { message: "the sign-in was sent" }).toBe(true);
  await expect(forgotButton(page)).toHaveAttribute("aria-disabled", "true");
  await forgotButton(page).click({ force: true });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(forgotHeading(page)).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
  release();
  await expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE);
  await expect(signInHeading(page)).toBeVisible();
  await expect(forgotHeading(page)).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue(email);
  // Answered, the control works again.
  await forgotButton(page).click();
  await expect(forgotHeading(page)).toBeFocused();
});

test("The one reply: after the request the same line shows for any email, without the email in it, with focus on it and the form kept to send again; the button reads Sending… meanwhile", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  const sent = watchForgot(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let hold = true;
  await page.route(isPath(FORGOT_PATH), async (route) => {
    if (hold) await held;
    return route.fulfill(jsonReply(200, {}));
  });
  await page.goto(`${server.origin}/`);
  await forgotButton(page).click();
  const email = emailFor("onereply", testInfo, "signin");
  await page.getByLabel("Email").fill(email);
  await sendButton(page).click();
  await expect(sendButton(page)).toHaveText("Sending…");
  await expect(sendButton(page)).toHaveAttribute("aria-disabled", "true");
  // A second press while it is on its way sends nothing more.
  await sendButton(page).click({ force: true });
  hold = false;
  release();
  await expect(lineOf(page)).toHaveText(FORGOT_REPLY);
  await expect(lineOf(page)).toBeFocused();
  expect(await lineOf(page).evaluate((element) => element.textContent.includes("@"))).toBe(false);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toEqual({ email });
  // The form stays: the email is still typed and the button is ready again.
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await expect(sendButton(page)).toHaveText("Send reset link");
  await expect(sendButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
  // Sent again, for another email: the very same text.
  await page.getByLabel("Email").fill(emailFor("another", testInfo, "signin"));
  await sendButton(page).click();
  await expect.poll(() => sent.length).toBe(2);
  await expect(lineOf(page)).toHaveText(FORGOT_REPLY);
  await expect(page.locator("main")).not.toContainText("@harbourside.example");
  await expectAccessible(page);
});

test("May have been received: the server's own reply for an address with an account and for one without, no answer and a 500 all read the one line, focused, with the form usable; one request each (story 12.1, E01-REQ-22)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  const cases = [
    [ADMIN.email, refusalFor("may_have_been_saved")],
    [emailFor("noaccounthere", testInfo, "signin"), refusalFor("may_have_been_saved")],
    [ADMIN.email, NO_ANSWER],
    [ADMIN.email, refusalFor("internal_error")],
  ];
  const sent = await answerInTurn(page, FORGOT_PATH, cases.map(([, answer]) => answer));
  await page.goto(`${server.origin}/`);
  await forgotButton(page).click();
  for (const [index, [email]] of cases.entries()) {
    await page.getByLabel("Email").fill(email);
    await sendButton(page).click();
    await expect.poll(sent.count).toBe(index + 1);
    await expect(page.getByRole("alert")).toHaveText("Your request may have been received. If no message arrives in a few minutes, try again.");
    await expect(page.getByRole("alert")).toBeFocused();
    await expect(page.getByText(FORGOT_FAILED)).toHaveCount(0);
    await expect(lineOf(page)).toHaveCount(0);
    await expect(sendButton(page)).toHaveText("Send reset link");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await expectNoneSentByItself(page, sent, index + 1);
  }
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test("Failures: updating and a limit read the one failure line with the form usable; email turned off meanwhile reads the without-email line", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  await page.goto(`${server.origin}/`);
  await forgotButton(page).click();
  const email = emailFor("failures", testInfo, "signin");
  await page.getByLabel("Email").fill(email);
  const answers = [
    (route) => route.fulfill(jsonReply(503, { error: { code: "updating", message: "x" } })),
    (route) => route.fulfill(jsonReply(429, { error: { code: "signin_wait", message: "x" } })),
  ];
  for (const answer of answers) {
    await page.route(isPath(FORGOT_PATH), answer);
    await sendButton(page).click();
    await expect(page.getByRole("alert")).toHaveText(FORGOT_FAILED);
    await expect(page.getByRole("alert")).toBeFocused();
    await expect(sendButton(page)).toHaveText("Send reset link");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await expect(lineOf(page)).toHaveCount(0);
    await page.unroute(isPath(FORGOT_PATH), answer);
  }
  await expectAccessible(page);
  // Email turned off meanwhile: the server's own refusal, shown as the without-email line.
  await page.route(isPath(FORGOT_PATH), (route) => route.fulfill(jsonReply(409, { error: { code: "password_reset_email_off", message: WITHOUT_EMAIL } })));
  await sendButton(page).click();
  await expect(lineOf(page)).toHaveText(WITHOUT_EMAIL);
  await expect(lineOf(page)).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("Late reply: Back to sign in pressed while the request is held; the reply then shows nothing, moves no focus, and the sign-in form is as Back left it", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await sessionSaysEmail(page, true);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let replied = false;
  await page.route(isPath(FORGOT_PATH), async (route) => {
    await held;
    replied = true;
    return route.fulfill(jsonReply(200, {}));
  });
  await page.goto(`${server.origin}/`);
  await forgotButton(page).click();
  await page.getByLabel("Email").fill(emailFor("late", testInfo, "signin"));
  await sendButton(page).click();
  await expect(sendButton(page)).toHaveText("Sending…");
  await backButton(page).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  release();
  await expect.poll(() => replied).toBe(true);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50)))));
  await expect(lineOf(page)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("Email")).toBeFocused();
  await expect(forgotHeading(page)).toHaveCount(0);
});

test("After a deliberate sign-out the value is unknown: Forgot password shows the view; sent to a server with email off, the refusal reads the without-email line", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin);
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await forgotButton(page).click();
  await expect(forgotHeading(page)).toBeFocused();
  await page.getByLabel("Email").fill(emailFor("afterout", testInfo, "signin"));
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === FORGOT_PATH);
  await sendButton(page).click();
  expect((await answered).status()).toBe(409);
  await expect(lineOf(page)).toHaveText(WITHOUT_EMAIL);
  await expectAccessible(page);
});

test("A re-read that finds email turned on while the page is open: the page loaded with false, the read then says true, a visibility read follows, and Forgot password opens the view", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  let value = false;
  await page.route(isPath(SESSION_PATH), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    if (body.signedIn === false) body.passwordResetByEmail = value;
    return route.fulfill({ response, body: JSON.stringify(body) });
  });
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  value = true;
  const reread = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH && response.request().method() === "GET");
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await reread;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50)))));
  await forgotButton(page).click();
  await expect(forgotHeading(page)).toBeFocused();
  await expect(lineOf(page)).toHaveCount(0);
});

test("After a deliberate sign-out with email on: the forgot request answered {} by the test shows the one reply", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  await page.route(isPath(FORGOT_PATH), (route) => route.fulfill(jsonReply(200, {})));
  await signIn(page, server.origin);
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await forgotButton(page).click();
  await expect(forgotHeading(page)).toBeFocused();
  await page.getByLabel("Email").fill(emailFor("afteroutreply", testInfo, "signin"));
  await sendButton(page).click();
  await expect(lineOf(page)).toHaveText(FORGOT_REPLY);
  await expect(lineOf(page)).toBeFocused();
});

// SCRUM-290: the first reads' line, and the account menu.
const OPENING = "Opening Site Survey Design…";

/** Records, from the page's start, each change of the opening region: `[which element, its text]`, or null. */
async function recordOpening(page) {
  await page.addInitScript(() => {
    const seen = new Map();
    const log = [null];
    window.openingLog = log;
    new MutationObserver(() => {
      const element = document.querySelector('.opening[role="status"]');
      if (element && !seen.has(element)) seen.set(element, seen.size + 1);
      const state = element ? [seen.get(element), element.textContent] : null;
      if (JSON.stringify(state) !== JSON.stringify(log.at(-1))) log.push(state);
    }).observe(document, { childList: true, characterData: true, subtree: true });
  });
}
const openingLog = (page) => page.evaluate(() => window.openingLog);

/** Holds every request for a page's code: the build may preload it before the import asks. */
const holdCode = (page, pattern, reply) => holdOnce(page, pattern, reply, { times: Infinity });

/** Holds the first request to a path (or `times` of them) until the returned function is called, which answers it (or lets it through). */
async function holdOnce(page, pattern, reply, { times = 1 } = {}) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const asked = new Promise((resolve) => { arrived = resolve; });
  await page.route(pattern, async (route) => {
    arrived(route.request().url());
    await held;
    if (reply) await route.fulfill(reply);
    else await route.continue();
  }, { times });
  return {
    release,
    /** The first request's address; fails, naming the pattern, when none comes within 20 s of being waited for. */
    get asked() {
      let timer;
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`no request for ${pattern} in 20 s`)), 20_000); });
      return Promise.race([asked, late]).finally(() => clearTimeout(timer));
    },
  };
}

/** Pauses the page's timers, so only `page.clock.runFor` makes time pass. */
async function pauseClock(page) {
  await page.clock.install({ time: new Date("2026-06-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-06-01T12:00:10Z"));
}

const SIGN_IN_CODE = /\/assets\/SignInPage-[^/]*\.js$/;
const MY_ACCOUNT_CODE = /\/assets\/MyAccount-[^/]*\.js$/;

/** Lets the paused page's timers run until `check` passes: React shows loaded code only after one. */
async function runUntil(page, check) {
  await expect(async () => {
    await page.clock.runFor(100);
    await check();
  }).toPass();
}
const showSignIn = (page) => runUntil(page, () => expect(signInHeading(page)).toBeVisible({ timeout: 100 }));

/** Once the page's own import of the code at `address` has settled and been acted on. */
async function codeHandled(page, address) {
  await page.evaluate(async (url) => {
    await import(url);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }, address);
}

/** Waits two frames and a task, by when the menu just drawn takes the keys. */
async function drawn(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

/** Puts an element of the page's own, outside the account menu, at the start of main. */
async function addToPage(page, html) {
  await page.evaluate((markup) => document.querySelector("main").insertAdjacentHTML("afterbegin", markup), html);
}

/** Counts the Escapes that get past the menu to listeners placed as a dialog's and the app's are. */
async function countEscapes(page) {
  await page.evaluate(() => {
    window.passed = 0;
    const count = (event) => { if (event.key === "Escape") window.passed += 1; };
    document.addEventListener("keydown", count, true);
    window.addEventListener("keydown", count);
  });
  return () => page.evaluate(() => window.passed);
}

test("a slow set-up read and session read show one line after half a second, in one status region that takes no focus (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await recordOpening(page);
  await pauseClock(page);
  const setup = await holdOnce(page, "**/api/v1/setup/state");
  const session = await holdOnce(page, "**/api/v1/session");
  const code = await holdCode(page, SIGN_IN_CODE);
  await page.goto(`${server.origin}/`);
  await setup.asked;
  const status = page.getByRole("status");
  await expect(status).toBeAttached();
  await page.clock.runFor(499);
  await expect(status).toHaveText("");
  await page.clock.runFor(1);
  await expect(status).toHaveText(OPENING);
  await expect(status).toBeInViewport();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  // axe waits on timers, so the paused clock is stepped while it works. In legacy mode it opens no
  // second page, which that clock would hold too.
  let checked = false;
  const check = expectAccessible(page, undefined, { legacy: true }).finally(() => { checked = true; });
  while (!checked) await page.clock.runFor(1);
  await check;
  if (testInfo.project.name === "chromium") {
    await page.setViewportSize({ width: 320, height: 700 });
    await expectNoSidewaysScroll(page);
  }
  setup.release();
  await session.asked;
  await expect(status).toHaveText(OPENING);
  session.release();
  // The page's code is still on its way: the line stays, in the region that takes the first one's place.
  await code.asked;
  await expect.poll(() => openingLog(page)).toContainEqual([2, OPENING]);
  await page.clock.runFor(2000);
  await expect(page.locator('.opening[role="status"]')).toHaveText(OPENING);
  code.release();
  await showSignIn(page);
  expect(await openingLog(page)).toEqual([null, [1, ""], [1, OPENING], [2, OPENING], null]);
});

test("the half second counts from the first wait, not anew for the page's code, and a later page's wait counts anew (SCRUM-290)", async ({ page, request }, testInfo) => {
  const [, second] = servers(testInfo);
  await setUpSecondServer(request, second);
  // Through the API, so that the browser has loaded no page's code: WebKit serves loaded code from memory, past the route.
  await signInThroughApi(page, second.origin, SECOND);
  await recordOpening(page);
  await pauseClock(page);
  const session = await holdOnce(page, "**/api/v1/session");
  const code = await holdCode(page, /\/assets\/AdministrationPage-[^/]*\.js$/);
  await page.goto(`${second.origin}/administration/users`);
  await session.asked;
  await page.clock.runFor(300);
  session.release();
  await code.asked;
  await expect.poll(() => openingLog(page)).toContainEqual([2, ""]);
  const status = page.locator('.opening[role="status"]');
  await page.clock.runFor(199);
  await expect(status).toHaveText("");
  await page.clock.runFor(1);
  await expect(status).toHaveText(OPENING);
  code.release();
  await runUntil(page, () => expect(page.getByRole("button", { name: "Invite a person" })).toBeVisible({ timeout: 100 }));
  // Another address's code, asked for once a page has been shown.
  const later = await holdCode(page, /\/assets\/ProjectsPage-[^/]*\.js$/);
  await page.evaluate(() => { history.pushState(null, "", "/projects"); window.dispatchEvent(new PopStateEvent("popstate")); });
  await later.asked;
  await expect(status).toBeAttached();
  await page.clock.runFor(499);
  await expect(status).toHaveText("");
  await page.clock.runFor(1);
  await expect(status).toHaveText(OPENING);
  later.release();
});

test("a load whose reads answer before half a second never shows the line (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await recordOpening(page);
  await pauseClock(page);
  const code = page.waitForResponse(SIGN_IN_CODE);
  await page.goto(`${server.origin}/`);
  await (await code).finished();
  await showSignIn(page);
  // The second region is the one shown while the page's code loads.
  expect(await openingLog(page)).toEqual([null, [1, ""], [2, ""], null]);
});

test("the set-up and invitation addresses show the same line while the set-up read is pending (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await pauseClock(page);
  for (const path of ["/setup", "/invite"]) {
    const setup = await holdOnce(page, "**/api/v1/setup/state");
    await page.goto(`${server.origin}${path}`);
    await setup.asked;
    await expect(page.getByRole("status")).toBeAttached();
    await page.clock.runFor(500);
    await expect(page.getByRole("status"), path).toHaveText(OPENING);
    setup.release();
    await runUntil(page, () => expect(page.locator(".opening"), path).toHaveCount(0, { timeout: 100 }));
  }
});

test("where there is no server a slow set-up read shows the line, then the page (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await pauseClock(page);
  const setup = await holdOnce(page, "**/api/v1/setup/state", { status: 404, body: "" });
  await page.goto(`${server.origin}/`);
  await setup.asked;
  await expect(page.getByRole("status")).toBeAttached();
  await page.clock.runFor(500);
  await expect(page.getByRole("status")).toHaveText(OPENING);
  setup.release();
  await runUntil(page, () => expect(page.locator(".studio-label")).toHaveText("Site Survey Design", { timeout: 100 }));
  await expect(page.locator(".opening")).toHaveCount(0);
});

/** The second server's projects list, signed in as its administrator. */
async function openProjectsList(page, request, testInfo) {
  const [, second] = servers(testInfo);
  await setUpSecondServer(request, second);
  await signIn(page, second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  return second;
}

test("the account menu closes when focus moves outside it, moving no focus, and stays for focus inside it or lost to nothing (SCRUM-290)", async ({ page, request }, testInfo) => {
  await openProjectsList(page, request, testInfo);
  const menu = page.getByRole("group", { name: "Account" });
  const trigger = page.locator(".account-trigger");
  await openAccountMenu(page);
  await menu.getByRole("link", { name: "Projects" }).focus();
  await trigger.focus();
  await menu.getByRole("button", { name: "Sign out" }).focus();
  await page.evaluate(() => document.activeElement.blur());
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Sign out" }).focus();
  // Something outside the menu to take focus, after it in the document.
  await page.evaluate(() => document.querySelector("main").insertAdjacentHTML("afterbegin", '<button type="button" id="elsewhere">Elsewhere</button>'));
  if (testInfo.project.name === "chromium") await page.keyboard.press("Tab");
  else await page.locator("#elsewhere").focus();
  await expect(menu).toHaveCount(0);
  expect(await page.evaluate(() => Boolean(document.activeElement) && !document.activeElement.closest(".account-menu") && document.activeElement !== document.body)).toBe(true);
  // From the trigger too.
  await openAccountMenu(page);
  await trigger.focus();
  await page.locator("#elsewhere").focus();
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#elsewhere")).toBeFocused();
});

test("focus leaving the menu while My account's code is loading does not cancel it (SCRUM-290)", async ({ page, request }, testInfo) => {
  await openProjectsList(page, request, testInfo);
  const code = await holdCode(page, MY_ACCOUNT_CODE);
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  await menu.getByRole("button", { name: "My account" }).click();
  await code.asked;
  await menu.getByRole("button", { name: "My account" }).focus();
  await page.evaluate(() => document.querySelector("main").insertAdjacentHTML("afterbegin", '<button type="button" id="elsewhere">Elsewhere</button>'));
  await page.locator("#elsewhere").focus();
  await expect(menu).toHaveCount(0);
  code.release();
  await expect(page.locator(".my-account-panel")).toBeVisible();
});

test("a press outside the menu that focus closed cancels My account's loading (SCRUM-290)", async ({ page, request }, testInfo) => {
  await openProjectsList(page, request, testInfo);
  const code = await holdCode(page, MY_ACCOUNT_CODE);
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  await menu.getByRole("button", { name: "My account" }).click();
  const address = await code.asked;
  await addToPage(page, '<button type="button" id="elsewhere">Elsewhere</button>');
  // Safari's click focuses no button: focus is put in the menu, to be moved out of it.
  await menu.getByRole("button", { name: "My account" }).focus();
  await page.locator("#elsewhere").focus();
  await expect(menu).toHaveCount(0);
  await page.mouse.click(2, 2);
  code.release();
  await codeHandled(page, address);
  await expect(page.locator(".my-account-panel")).toHaveCount(0);
  await openAccountMenu(page);
  await menu.getByRole("button", { name: "My account" }).click();
  await expect(page.locator(".my-account-panel")).toBeVisible();
});

test("My account does not open beneath one of the workspace's dialogs (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await answerPrototypeProject(page);
  await signIn(page, server.origin, ADMIN, PROTOTYPE_PATH);
  const exportButton = page.getByRole("button", { name: "Export", exact: true });
  await expect(exportButton).toBeVisible();
  const code = await holdCode(page, MY_ACCOUNT_CODE);
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  await menu.getByRole("button", { name: "My account" }).click();
  const address = await code.asked;
  // By the keyboard: a press would cancel the request. Safari's click focuses no button, so focus is put in the menu first.
  await page.locator(".account-trigger").focus();
  await exportButton.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  code.release();
  await codeHandled(page, address);
  await expect(page.locator(".my-account-panel")).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});

test("Escape closes one of the workspace's dialogs and leaves the open menu (SCRUM-290)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  await answerPrototypeProject(page);
  await signIn(page, server.origin, ADMIN, PROTOTYPE_PATH);
  const exportButton = page.getByRole("button", { name: "Export", exact: true });
  await expect(exportButton).toBeVisible();
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  await page.evaluate(() => document.activeElement?.blur());
  // A click with no press before it, which would close the menu.
  await exportButton.evaluate((button) => button.click());
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(menu).toBeVisible();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("opening the menu focuses its button, also where a click does not, so that focus leaving closes it (SCRUM-290)", async ({ page, request }, testInfo) => {
  await openProjectsList(page, request, testInfo);
  const menu = page.getByRole("group", { name: "Account" });
  const trigger = page.locator(".account-trigger");
  await addToPage(page, '<button type="button" id="elsewhere">Elsewhere</button>');
  await page.locator("#elsewhere").focus();
  // As Safari's click: the event, with focus left where it was.
  await trigger.dispatchEvent("click");
  await expect(menu).toBeVisible();
  await expect(trigger).toBeFocused();
  await page.locator("#elsewhere").focus();
  await expect(menu).toHaveCount(0);
});

for (const [what, path, reply, button, message] of [
  ["an unconfirmed sign-out", "**/api/v1/session/sign-out", { status: 500, body: "" }, "Sign out", "You may still be signed in. Sign out again."],
  ["a My account that failed to load", MY_ACCOUNT_CODE, { status: 404, body: "" }, "My account", "My account could not be loaded. Check the connection and try again."],
]) {
  test(`Escape closes the menu that ${what} opened again, with focus left in a page field (SCRUM-290)`, async ({ page, request }, testInfo) => {
    await openProjectsList(page, request, testInfo);
    const held = await (path === MY_ACCOUNT_CODE ? holdCode : holdOnce)(page, path, reply);
    await openAccountMenu(page);
    const menu = page.getByRole("group", { name: "Account" });
    await menu.getByRole("button", { name: button }).click();
    await held.asked;
    await addToPage(page, '<input id="field" aria-label="Field">');
    const field = page.locator("#field");
    // Safari's click focuses no button: focus is put in the menu, to be moved out of it.
    await page.locator(".account-trigger").focus();
    await field.focus();
    await expect(menu).toHaveCount(0);
    held.release();
    await expect(menu.getByRole("alert")).toHaveText(message);
    await expect(field).toBeFocused();
    const passed = await countEscapes(page);
    await drawn(page);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(field).toBeFocused();
    expect(await passed()).toBe(0);
  });
}

test("a sign-out not confirmed after the menu closed opens it again with the message, or once My account over it closes (SCRUM-290)", async ({ page, request }, testInfo) => {
  const replies = await countHandledReplies(page, "/api/v1/session/sign-out");
  await openProjectsList(page, request, testInfo);
  const menu = page.getByRole("group", { name: "Account" });
  const askAndClose = async () => {
    const reply = await holdOnce(page, "**/api/v1/session/sign-out", { status: 500, body: "" });
    await openAccountMenu(page);
    await menu.getByRole("button", { name: "Sign out" }).click();
    await reply.asked;
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    return reply;
  };
  (await askAndClose()).release();
  await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
  await drawn(page);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  const reply = await askAndClose();
  await openAccountMenu(page);
  await menu.getByRole("button", { name: "My account" }).click();
  await expect(page.locator(".my-account-panel")).toBeVisible();
  reply.release();
  await replies.atLeast(2);
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".my-account-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".my-account-panel")).toHaveCount(0);
  await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
  await expect(page.locator(".account-trigger")).toBeFocused();
  // Once a menu has held it, closing clears it.
  await page.keyboard.press("Escape");
  await openAccountMenu(page);
  await expect(menu.getByRole("alert")).toHaveCount(0);
});

test("a sign-out not confirmed while My account's code is loading shows again once My account closes (SCRUM-290)", async ({ page, request }, testInfo) => {
  await openProjectsList(page, request, testInfo);
  const code = await holdCode(page, MY_ACCOUNT_CODE);
  const reply = await holdOnce(page, "**/api/v1/session/sign-out", { status: 500, body: "" });
  await openAccountMenu(page);
  const menu = page.getByRole("group", { name: "Account" });
  await menu.getByRole("button", { name: "Sign out" }).click();
  await reply.asked;
  await menu.getByRole("button", { name: "My account" }).click();
  await code.asked;
  reply.release();
  await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
  code.release();
  await expect(page.locator(".my-account-panel")).toBeVisible();
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".my-account-panel")).toHaveCount(0);
  await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
});

test("a sign-out not confirmed under another dialog shows when the menu is next opened (SCRUM-290)", async ({ page, request }, testInfo) => {
  const replies = await countHandledReplies(page, "/api/v1/session/sign-out");
  const second = await openProjectsList(page, request, testInfo);
  await page.goto(`${second.origin}/administration/users`);
  const menu = page.getByRole("group", { name: "Account" });
  const reply = await holdOnce(page, "**/api/v1/session/sign-out", { status: 500, body: "" });
  await openAccountMenu(page);
  await menu.getByRole("button", { name: "Sign out" }).click();
  await reply.asked;
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Invite a person" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite a person" });
  await expect(dialog).toBeVisible();
  reply.release();
  await replies.atLeast(1);
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(menu).toHaveCount(0);
  await openAccountMenu(page);
  await expect(menu.getByRole("alert")).toHaveText("You may still be signed in. Sign out again.");
  await page.keyboard.press("Escape");
  await openAccountMenu(page);
  await expect(menu.getByRole("alert")).toHaveCount(0);
});

test("one Escape closes one thing: the open menu wherever focus is, and a dialog above it first (SCRUM-290)", async ({ page, request }, testInfo) => {
  const second = await openProjectsList(page, request, testInfo);
  await page.goto(`${second.origin}/administration/users`);
  const menu = page.getByRole("group", { name: "Account" });
  const trigger = page.locator(".account-trigger");
  await expect(trigger).toBeVisible();
  const passed = await countEscapes(page);
  for (const place of ["in the menu", "nowhere"]) {
    await openAccountMenu(page);
    if (place === "nowhere") await page.evaluate(() => document.activeElement?.blur());
    else await menu.getByRole("button", { name: "My account" }).focus();
    await page.keyboard.press("Escape");
    await expect(menu, place).toHaveCount(0);
    await expect(trigger, place).toBeFocused();
    expect(await passed(), place).toBe(0);
  }
  // With focus elsewhere (reached from nowhere, so the menu stays) the key is the menu's, and focus stays.
  await openAccountMenu(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.getByRole("button", { name: "Invite a person" }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Invite a person" })).toBeFocused();
  expect(await passed()).toBe(0);
  // With the menu closed the key gets to both listeners.
  await page.keyboard.press("Escape");
  expect(await passed()).toBe(2);
  // A dialog over the open menu, taking the focus from in it, leaves it open; Escape is the dialog's.
  await openAccountMenu(page);
  await menu.getByRole("button", { name: "My account" }).focus();
  await page.evaluate(() => {
    [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "Invite a person").click();
  });
  const dialog = page.getByRole("dialog", { name: "Invite a person" });
  await expect(dialog).toBeVisible();
  await expect(menu).toBeVisible();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(menu).toBeVisible();
});

test("a long name has the header's room on the projects list and in Administration at narrow widths, and no more on the project page (SCRUM-290)", async ({ page, request }, testInfo) => {
  const second = await openProjectsList(page, request, testInfo);
  await answerPrototypeProject(page);
  for (const [width, least] of [[700, 180], [501, 180], [500, 180], [375, 180], [320, 140]]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of ["/projects", "/administration/users"]) {
      await page.goto(`${second.origin}${path}`);
      const trigger = page.locator(".account-trigger");
      await expect(trigger).toBeVisible();
      const box = await trigger.boundingBox();
      expect(box.width, `${path} at ${width}`).toBeGreaterThanOrEqual(least);
      expect(box.height).toBeGreaterThanOrEqual(44);
      // The button ends at the header's content edge and leaves the logo clear.
      const edge = await page.locator(".app-header").evaluate((element) => element.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(element).paddingRight));
      expect(Math.abs(box.x + box.width - edge), `${path} at ${width}: right edge`).toBeLessThan(1);
      const brand = await page.locator(".app-header .brand").boundingBox();
      expect(box.x - (brand.x + brand.width), `${path} at ${width}: gap to the logo`).toBeGreaterThanOrEqual(width === 375 ? 24 : 0);
      expect(await page.locator(".app-header").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
    }
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`${second.origin}${PROTOTYPE_PATH}`);
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  await expect(page.locator(".account-trigger")).toBeVisible();
  expect((await page.locator(".account-trigger").boundingBox()).width).toBeLessThanOrEqual(76);
});
