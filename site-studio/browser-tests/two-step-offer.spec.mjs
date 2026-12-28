import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, turnOnThroughApi } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// The two-step offer when the set-up's code cannot be loaded (SCRUM-294, story 1.5 row 39): it stays, says so, lets the
// page's hold go and offers a try that can succeed, on the invitation page and in the dialog after a sign-in. The failed
// loads are made with page.route. Nothing here prints a password, a code, a key or a link.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a set-up loader's long first passphrase";
const OFFER = "Protect your account";
const FAILED = "The set-up could not be loaded. Check the connection and try again, or skip for now and turn it on later from My account.";
const SET_UP = "Set up two-step verification";
// The chunk at its plain address, and at the address a retry asks (a query added).
const PLAIN = /\/assets\/TwoStepSetup-[^/?]*\.js$/;
const RETRIED = /\/assets\/TwoStepSetup-[^/?]*\.js\?retry=\d+$/;

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "offerload");
const heading = (page) => page.getByRole("heading", { name: OFFER });
const confirmHeading = (page) => page.getByRole("heading", { name: "Confirm it is you" });
const setUpDialog = (page) => page.getByRole("dialog", { name: SET_UP });
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", level: 1 });
const line = (page) => page.getByRole("alert").filter({ hasText: FAILED });
const tryAgain = (page) => page.getByRole("button", { name: "Try again" });
const skip = (page) => page.getByRole("button", { name: "Skip for now" });

/** The administrator's API, from a request context of its own. */
async function asAdministrator(playwright, origin, change) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const headers = { origin, ...APP };
  try {
    const signIn = await api.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: SECOND.email, password: SECOND.password } });
    expect(signIn.status(), "the administrator's sign-in through the API").toBe(200);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const post = async (path, data) => {
      const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, ...data } });
      expect(reply.status(), path).toBe(200);
      return reply.json();
    };
    const entry = async (email) => {
      const { accounts } = await (await api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
      return accounts.find((account) => account.email === email);
    };
    return await change({
      invite: async (email, name) => (await post("/api/v1/invitations", { email, name, role: "standard" })).link,
      require: async (email) => {
        const { id, version } = await entry(email);
        await post("/api/v1/accounts/two-step/require", { userId: id, required: true, version });
      },
      resetTwoStep: async (email) => post("/api/v1/accounts/two-step/reset", { userId: (await entry(email)).id }),
    });
  } finally {
    await api.dispose();
  }
}

/** Accepts an invitation on the invitation page, which then shows the offer. */
async function acceptOnPage(page, playwright, testInfo, label) {
  const { origin } = servers(testInfo)[1];
  const link = await asAdministrator(playwright, origin, (admin) => admin.invite(emailFor(label, testInfo), `${label} person`));
  await page.goto(`${origin}/invite${new URL(link).hash}`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again").fill(PASSWORD);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await expect(heading(page)).toBeVisible();
}

/** Signs in on the sign-in page as a new account whose two-step was reset, so the offer shows in its dialog. */
async function signInToOffer(page, playwright, testInfo, label) {
  const { origin } = servers(testInfo)[1];
  const email = emailFor(label, testInfo);
  const link = await asAdministrator(playwright, origin, (admin) => admin.invite(email, `${label} person`));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name: `${label} person`, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
    await turnOnThroughApi(person, origin, PASSWORD, { confirmPreviousStep: true });
  } finally {
    await person.dispose();
  }
  await asAdministrator(playwright, origin, (admin) => admin.resetTwoStep(email));
  await page.goto(`${origin}/`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(heading(page)).toBeVisible();
  return email;
}

/** Aborts every request for `matcher`; answers the addresses asked for. */
async function block(page, matcher) {
  const asked = [];
  await page.route(matcher, (route) => {
    asked.push(route.request().url());
    return route.abort("failed");
  });
  return asked;
}

/** Holds every request for `matcher` until `release(how)`, "continue" or "abort". */
async function hold(page, matcher) {
  const held = [];
  await page.route(matcher, (route) => { held.push(route); });
  return {
    held,
    async release(how = "continue") {
      await expect.poll(() => held.length, { message: "a request is held" }).toBeGreaterThan(0);
      await Promise.all(held.splice(0).map((route) => (how === "abort" ? route.abort("failed") : route.continue())));
    },
  };
}

/**
 * After a sign-in the set-up's code is already loaded, as the set-up-only dialog that holds the offer imports it, so no
 * blocked request can fail the offer's load there. The failure is made in the built file that asks for it instead: while
 * `window.__setUpGate` is set, the load waits for it and fails when it rejects. `window.__setUpLoads` counts the loads.
 */
async function gateSetUpLoad(page) {
  let changed = 0;
  await page.route(/\/assets\/TwoStepOffer-[^/?]*\.js$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/import\("(\.\/TwoStepSetup-[^"]+)"\)/, (whole) => {
      changed += 1;
      return `(window.__setUpLoads=(window.__setUpLoads||0)+1,window.__setUpGate?window.__setUpGate.then(()=>${whole}):${whole})`;
    });
    await route.fulfill({ response, body });
  });
  return () => expect(changed, "the built offer asks for the set-up where the test expects").toBeGreaterThan(0);
}

/** Makes the next loads wait until `failSetUpLoad`. */
const gate = (page) => page.evaluate(() => {
  window.__setUpGate = new Promise((resolve, reject) => { window.__failSetUpLoad = () => reject(new TypeError("blocked by the test")); });
  window.__setUpGate.catch(() => {});
});
const failSetUpLoad = (page) => page.evaluate(() => { window.__failSetUpLoad(); window.__setUpGate = null; });

async function comeToFront(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, servers(testInfo)[1]);
});

test("invitation page: a set-up that cannot be loaded leaves the offer with a line, and Try again gets it from a new address", async ({ page, playwright }, testInfo) => {
  const plain = await block(page, PLAIN);
  const retried = [];
  page.on("request", (request) => { if (RETRIED.test(request.url())) retried.push(request.url()); });
  await acceptOnPage(page, playwright, testInfo, "retry");
  await page.getByRole("button", { name: SET_UP }).click();
  await expect(line(page)).toBeVisible();
  await expect(line(page)).toBeFocused();
  await expect(heading(page)).toBeVisible();
  await expect(skip(page)).toBeVisible();
  expect(plain.length).toBeGreaterThan(0);
  expect(retried, "the first try asks no other address").toEqual([]);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await tryAgain(page).click();
  await expect(confirmHeading(page)).toBeVisible();
  expect(retried).toHaveLength(1);
});

test("invitation page: while a try is under way the line is gone, and a second failure says so again", async ({ page, playwright }, testInfo) => {
  await block(page, PLAIN);
  const again = await hold(page, RETRIED);
  await acceptOnPage(page, playwright, testInfo, "twice");
  await page.getByRole("button", { name: SET_UP }).click();
  await expect(line(page)).toBeFocused();
  await tryAgain(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => again.held.length).toBe(1);
  await expect(line(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveAttribute("aria-disabled", "true");
  await again.release("abort");
  await expect(line(page)).toBeFocused();
  await expect(tryAgain(page)).not.toHaveAttribute("aria-disabled");
  // Each try asks its own address, so a third can still succeed.
  const asked = [];
  page.on("request", (request) => { if (RETRIED.test(request.url())) asked.push(new URL(request.url()).search); });
  await page.unroute(RETRIED);
  await tryAgain(page).click();
  await expect(confirmHeading(page)).toBeVisible();
  expect(asked).toEqual(["?retry=2"]);
});

for (const [ending, how] of [["arrives", "continue"], ["fails", "abort"]]) {
  test(`invitation page: a load that ${ending} after Skip for now does nothing`, async ({ page, playwright }, testInfo) => {
    const setUp = await hold(page, PLAIN);
    await acceptOnPage(page, playwright, testInfo, `skipped${how}`);
    await page.getByRole("button", { name: SET_UP }).click();
    await expect.poll(() => setUp.held.length).toBe(1);
    // The app's own load is answered with no content, so the invitation page stays when the set-up's code arrives.
    let asked = 0;
    const appAddress = `${servers(testInfo)[1].origin}/`;
    await page.route(appAddress, (route) => { asked += 1; return route.fulfill({ status: 204 }); });
    // How the held request ends, listened for from before Skip: WebKit may cancel it at Skip's navigation.
    const ofSetUp = (request) => PLAIN.test(request.url());
    const over = Promise.race(["requestfinished", "requestfailed"].map((event) => page.waitForEvent(event, ofSetUp).then(() => event)));
    await skip(page).click();
    await expect.poll(() => asked).toBe(1);
    // A request WebKit has cancelled can no longer be answered.
    await setUp.release(how).catch((error) => { if (testInfo.project.name === "chromium") throw error; });
    const ended = await over;
    if (testInfo.project.name === "chromium") expect(ended).toBe(how === "abort" ? "requestfailed" : "requestfinished");
    // Nothing to wait for by name: the page is given the time an answer takes to show.
    await page.waitForTimeout(1000);
    await expect(heading(page)).toBeVisible();
    await expect(confirmHeading(page)).toHaveCount(0);
    await expect(line(page)).toHaveCount(0);
  });
}

test("after a sign-in: a failed load lets the hold go, so a requirement that arrived meanwhile opens its dialog", async ({ page, playwright }, testInfo) => {
  const built = await gateSetUpLoad(page);
  const email = await signInToOffer(page, playwright, testInfo, "release");
  built();
  await gate(page);
  await page.getByRole("button", { name: SET_UP }).click();
  await failSetUpLoad(page);
  await expect(line(page)).toBeFocused();
  await expect(heading(page)).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: "dialog.two-step-modal-backdrop" });
  await expectAccessible(page, '[data-testid="two-step-offer"]');
  await asAdministrator(playwright, servers(testInfo)[1].origin, (admin) => admin.require(email));
  await comeToFront(page);
  await expect(setUpDialog(page)).toBeVisible();
  await expect(heading(page)).toHaveCount(0);
});

test("after a sign-in: two presses start one load; Try again then opens the set-up", async ({ page, playwright }, testInfo) => {
  await gateSetUpLoad(page);
  await signInToOffer(page, playwright, testInfo, "presses");
  await gate(page);
  await page.getByRole("button", { name: SET_UP }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__setUpLoads)).toBe(1);
  await failSetUpLoad(page);
  await expect(line(page)).toBeFocused();
  await tryAgain(page).click();
  await expect(confirmHeading(page)).toBeVisible();
});

// A retry with a query mends only the set-up's own file: whatever else it imports, and its stylesheets, must be
// loaded with the offer already, as a browser keeps a failed file as failed and the build asks for a stylesheet once.
test("the built files: the set-up is a chunk of its own with its default export, and all it needs comes with the offer", async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the files are the same for every browser");
  const assets = new URL("../dist/client/assets/", import.meta.url);
  const files = readdirSync(assets);
  const text = (file) => readFileSync(new URL(file, assets), "utf8");
  const only = (name) => {
    const own = files.filter((file) => new RegExp(`^${name}-[^.]*\\.js$`).test(file));
    expect(own, `${name}: one chunk`).toHaveLength(1);
    return own[0];
  };
  const imports = (file) => [...text(file).matchAll(/(?:from|import)"\.\/([^"]+\.js)"/g)].map((match) => match[1]);
  const closure = (file, seen = new Set()) => {
    for (const next of imports(file)) if (!seen.has(next)) { seen.add(next); closure(next, seen); }
    return seen;
  };
  const setUp = only("TwoStepSetup");
  const list = /export\s*\{([^{}]*)\};?\s*$/.exec(text(setUp).trim())?.[1] ?? "";
  expect(list.split(",").map((entry) => entry.trim().split(" as ").pop())).toContain("default");
  // The set-up-only dialog holds the offer after a sign-in and imports the set-up itself; the invitation page does not.
  const host = only("InvitationPage");
  const loaded = new Set([host, ...closure(host)]);
  expect([...closure(setUp)].filter((file) => !loaded.has(file)), "imported by the set-up, not by the invitation page").toEqual([]);
  // Their stylesheets: each file's table of what the build asks for with what it imports.
  const sheets = (source) => [...(/m\.f=(?:\|\|)?\(?\[([^\]]*)\]/.exec(source)?.[1] ?? "").matchAll(/"assets\/([^"]+\.css)"/g)].map((match) => match[1]);
  const entry = text(files.find((file) => /^index-.*\.js$/.test(file) && text(file).includes(`import("./${host}")`)));
  const table = JSON.parse(`[${/m\.f=\[([^\]]*)\]/.exec(entry)[1]}]`);
  const asked = new RegExp(`import\\("\\./${host}"\\),__vite__mapDeps\\(\\[([\\d,]*)\\]`).exec(entry)[1].split(",");
  const inPage = [...readFileSync(new URL("../index.html", assets), "utf8").matchAll(/href="\/assets\/([^"]+\.css)"/g)].map((match) => match[1]);
  const loadedSheets = new Set([...asked.map((index) => table[Number(index)].replace("assets/", "")), ...inPage]);
  const needed = sheets(text(only("TwoStepOffer")));
  expect(needed.length, "the set-up's stylesheets were found").toBeGreaterThan(0);
  expect(needed.filter((sheet) => !loadedSheets.has(sheet)), "asked for with the set-up, not with the invitation page").toEqual([]);
});
