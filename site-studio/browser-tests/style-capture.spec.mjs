import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { openInvitePanel } from "./invite-helpers.mjs";
import {
  PROTOTYPE_PATH, SECOND, answerPrototypeProject, secondServerProjects, setUpSecondServer, signInThroughApi,
} from "./project-test-helpers.mjs";
import { SIGN_IN_ADMIN, accountThroughApi, completeSetupThroughApi } from "./two-step-helpers.mjs";

// The computed-style capture (story 1.20, spec 2, D-11, D-15; criterion 13). It writes, for each of
// 28 screen states at 1280 x 800 and again at 390 x 844, every element's computed style (and its
// pseudo-elements') to `<STYLE_CAPTURE_OUT>/<state>-<width>.json`, for
// qa/style-equivalence/compare-computed.mjs to compare between two builds. It does not assert how
// anything looks. It runs only when STYLE_CAPTURE_OUT names an output folder, and only in the
// `chromium` project; CI never sets the variable, so a normal run skips every test here.
//
// Every state is reached as the named browser file reaches it (see STATES below), with fixed names,
// emails and passwords written here, never generated, so two runs of one build show the same text.
// Every password is a made-up test value, and the one map key is generated at run time and never
// printed. Values the server makes (dates, codes, links) may differ between runs; they can affect
// only text-sized properties, which the comparer leaves out. No authenticator key is written: the `d`
// of state 12's QR code path is drawn from the account's two-step key, so it is never recorded; the
// fixed text `left-out-key-derived` is written in its place (the `path` elements inside the QR code
// only). State 12 fails unless exactly one `d` was replaced; the count is not written to the file.
//
// A same-origin /assets/*.css request that fails or is answered other than 200 or 304 fails the
// capture at once, naming the file (deferred I1): a slow machine's failed stylesheet load must not
// pass for a style difference. Requests to other hosts (fonts, map tiles) are answered empty.

test.skip(!process.env.STYLE_CAPTURE_OUT, "style capture runs only when asked (story 1.20, D-11)");
test.skip(({ browserName }) => browserName !== "chromium", "the style capture runs in desktop Chromium only (story 1.20, D-11)");

// Serial and in order: the first test needs the project's own server fresh (set-up still open), and
// the later ones build on the accounts the earlier ones made.
test.describe.configure({ mode: "serial", timeout: 300_000 });

const APP = { "x-site-survey-design": "1" };
const OUT = process.env.STYLE_CAPTURE_OUT ? resolve(process.env.STYLE_CAPTURE_OUT) : null;
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };
/** Every capture waits until the DOM has been still this long and nothing animates (review E6, E7). */
const STILL_MS = 500;
/** The five prototype variables of styles.css, moved to the token file by story 1.20 (review E2). */
const PROTOTYPE_VARIABLES = ["--teal", "--deep", "--mint", "--line", "--muted"];

// Fixed test values. Each account is its own, and none is a real person's.
const PASSWORD = "a style capture tester's long passphrase";
const NEW_PASSWORD = "a style capture tester's brand-new passphrase";
const PEOPLE = {
  setup: { email: "setup.capture@harbourside.example", name: "Tess Setup", password: PASSWORD, twoStep: false },
  required: { email: "required.capture@harbourside.example", name: "Rhea Required", password: PASSWORD, twoStep: false },
  reset: { email: "reset.capture@harbourside.example", name: "Rory Reset", password: PASSWORD, twoStep: false },
  offer: { email: "offer.capture@harbourside.example", name: "Olive Offer", password: PASSWORD, twoStep: true },
  second: { email: "second.capture@harbourside.example", name: "Sam Second", password: PASSWORD, twoStep: true },
};
const INVITEE = { email: "invitee.capture@harbourside.example", name: "Ines Invitee", role: "standard" };
const DETAIL_PERSON = { email: "detail.capture@harbourside.example", name: "Dana Detail", password: PASSWORD };
const PROJECT_NAMES = ["Capture North site", "Capture South site"];
/** The first sign-in server's list, answered by `page.route` as projects.spec.mjs answers it. */
const LIST = [
  { id: "11111111-1111-4111-8111-111111111111", name: "The Only Project", createdAt: "2026-11-30T09:00:00.000Z", role: "editor" },
  { id: "22222222-2222-4222-8222-222222222222", name: "The Other Project", createdAt: "2026-11-30T10:00:00.000Z", role: "editor" },
];
/** This file's own network address for its one counted sign-in failure (test-addresses.mjs has none for it). */
const OWN_ADDRESS = "fd00:ca:0:1::1";
const ONE_MESSAGE = "That email and password do not match.";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;

/** The states, in the table's order of spec 2 (the file's name numbers them). */
const STATES = [
  "01-setup", "02-sign-in", "03-sign-in-refused", "04-projects-list", "05-create-project", "06-project-page",
  "07-workspace", "08-account-menu", "09-pending-notice", "10-sign-out-warning", "11-my-account",
  "12-two-step-setup", "13-two-step-required", "14-session-ended", "15-reset-notice", "16-users",
  "17-user-detail-reset-link", "18-invite-panel", "19-admin-projects", "20-project-members", "21-settings",
  "22-remove-key", "23-activity", "24-invitation", "25-reset-password", "26-recover", "27-two-step-offer",
  "28-second-step",
];

const servers = (testInfo) => signInServers(testInfo.project.name);
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const isPath = (path) => (url) => new URL(url).pathname === path;
const signInHeading = (page, installationName = SIGN_IN_ADMIN.installationName) => page.getByRole("heading", { name: `Sign in to ${installationName}` });
const menuButton = (page) => page.locator(".account-trigger");
const accountGroup = (page) => page.getByRole("group", { name: "Account" });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });

// ---------------------------------------------------------------------------------------------
// Failed stylesheet requests (deferred I1)
// ---------------------------------------------------------------------------------------------

/**
 * Watches `page` for a same-origin /assets/*.css request that fails or is answered other than 200
 * or 304. The first one is kept and the page is closed at once, so the test stops at its next step;
 * `check()` throws the error naming the file.
 */
function watchStylesheets(page) {
  const failures = [];
  const isStylesheet = (url) => {
    const address = new URL(url);
    return address.hostname === "127.0.0.1" && /^\/assets\/.+\.css$/.test(address.pathname);
  };
  const fail = (url, what) => {
    if (failures.length > 0) return;
    failures.push(new Error(`The stylesheet ${new URL(url).pathname} ${what}: the capture is stopped, so a failed load cannot pass for a style difference.`));
    page.close().catch(() => {});
  };
  page.on("response", (response) => {
    if (isStylesheet(response.url()) && ![200, 304].includes(response.status())) fail(response.url(), `was answered ${response.status()}`);
  });
  page.on("requestfailed", (request) => {
    if (isStylesheet(request.url())) fail(request.url(), `failed (${request.failure()?.errorText ?? "no reason given"})`);
  });
  return { check() { if (failures.length > 0) throw failures[0]; } };
}

// ---------------------------------------------------------------------------------------------
// The capture
// ---------------------------------------------------------------------------------------------

/**
 * Runs in the page: waits until nothing animates and the DOM has not changed for `stillMs`
 * (review E6, E7), or fails after 20 seconds.
 */
function waitUntilStill(stillMs) {
  return new Promise((resolveStill, rejectStill) => {
    let last = performance.now();
    const started = last;
    const observer = new MutationObserver(() => { last = performance.now(); });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => {
      const now = performance.now();
      if (document.getAnimations().length === 0 && now - last >= stillMs) {
        observer.disconnect();
        resolveStill();
      } else if (now - started > 20_000) {
        observer.disconnect();
        rejectStill(new Error("The page did not settle (an animation or a DOM change kept going) within 20 seconds."));
      } else {
        setTimeout(tick, 50);
      }
    };
    tick();
  });
}

/**
 * Runs in the page: every element in document order (the head and the `.leaflet-container`
 * subtree left out), each with its path and its computed style, and for its pseudo-elements that
 * exist, `::before`, `::after`, `::placeholder`, `::marker` and `::backdrop`. Custom properties
 * (names starting `--`) are not read per element; the five prototype variables are read once from
 * `html`. A property list is kept once (`props`) and an element's own only if it differs.
 */
function collectStyles(prototypeVariables) {
  const KEY_DERIVED_PLACEHOLDER = "left-out-key-derived";
  const readStyle = (style) => {
    const names = [];
    const values = [];
    for (const name of style) {
      if (name.startsWith("--")) continue;
      names.push(name);
      values.push(style.getPropertyValue(name));
    }
    return { names, values };
  };
  const root = document.documentElement;
  const rootStyle = getComputedStyle(root);
  const props = readStyle(rootStyle).names;
  const same = (names) => names.length === props.length && names.every((name, index) => name === props[index]);
  const protoVars = {};
  for (const name of prototypeVariables) protoVars[name] = rootStyle.getPropertyValue(name).trim();
  const entry = (style) => {
    const read = readStyle(style);
    return same(read.names) ? { s: read.values } : { s: read.values, n: read.names };
  };
  const elements = [];
  let pseudoCount = 0;
  let keyDerivedReplaced = 0;
  const visit = (element, path) => {
    const style = getComputedStyle(element);
    const record = { p: path, ...entry(style) };
    // The two-step QR code's path is drawn from an authenticator key, so its `d` is never recorded:
    // a fixed placeholder stands in its place (`path` elements inside the QR code only; every other
    // path's `d` is kept). Replacements are counted so the caller can check the count.
    if (element.localName === "path" && element.closest('[data-testid="two-step-qr"]')) {
      const at = (record.n ?? props).indexOf("d");
      if (at >= 0) {
        record.s[at] = KEY_DERIVED_PLACEHOLDER;
        keyDerivedReplaced += 1;
      }
    }
    const extras = {};
    for (const [kind, pseudo] of [["before", "::before"], ["after", "::after"]]) {
      const content = getComputedStyle(element, pseudo).getPropertyValue("content");
      if (content !== "none" && content !== "normal") extras[kind] = entry(getComputedStyle(element, pseudo));
    }
    if (element.matches("input, textarea")) extras.placeholder = entry(getComputedStyle(element, "::placeholder"));
    if (style.getPropertyValue("display") === "list-item") extras.marker = entry(getComputedStyle(element, "::marker"));
    let modal = false;
    try { modal = element.matches(":modal"); } catch { modal = false; }
    if (modal) extras.backdrop = entry(getComputedStyle(element, "::backdrop"));
    if (Object.keys(extras).length > 0) {
      record.x = extras;
      pseudoCount += Object.keys(extras).length;
    }
    elements.push(record);
    if (element.matches(".leaflet-container")) return;
    let index = 0;
    for (const child of element.children) {
      if (!(element === root && child.localName === "head")) visit(child, `${path}/${child.localName}[${index}]`);
      index += 1;
    }
  };
  visit(root, "html");
  return { props, protoVars, elements, pseudoCount, keyDerivedReplaced };
}

/**
 * One test's captures. `state(name, options)` is called with the page already at the state: it
 * captures at 1280 x 800, then sets 390 x 844 on the same page and captures again, then puts the
 * wide viewport back so the next state of the same test starts from it.
 */
function captureFor(page, stylesheets) {
  async function settle() {
    stylesheets.check();
    await page.evaluate(waitUntilStill, STILL_MS);
    stylesheets.check();
  }

  async function capture(name, width, { hover, tab }) {
    stylesheets.check();
    // The mouse is parked at (0, 0), except where a state hovers (review E12).
    await page.mouse.move(0, 0);
    if (hover) await hover();
    // One control focused with the Tab key, once per state, so the focus ring is seen (review E12).
    if (tab) await page.keyboard.press("Tab");
    await settle();
    const data = await page.evaluate(collectStyles, PROTOTYPE_VARIABLES);
    stylesheets.check();
    if (name === "12-two-step-setup") {
      expect(data.keyDerivedReplaced, `state 12's QR code must have exactly one path with its key-derived "d" replaced, but ${data.keyDerivedReplaced} were`).toBe(1);
    }
    const viewport = page.viewportSize();
    await mkdir(OUT, { recursive: true });
    const file = `${name}-${width}.json`;
    await writeFile(join(OUT, file), JSON.stringify({
      state: name,
      width,
      viewport,
      props: data.props,
      protoVars: data.protoVars,
      elementCount: data.elements.length,
      pseudoCount: data.pseudoCount,
      elements: data.elements,
    }));
    console.log(`CAPTURED ${file}: ${data.elements.length} elements, ${data.pseudoCount} pseudo-elements`);
  }

  return {
    async state(name, { ready, hover = null }) {
      expect(STATES, "a state of the list").toContain(name);
      await page.setViewportSize(WIDE);
      await ready();
      await capture(name, 1280, { hover, tab: true });
      await page.setViewportSize(NARROW);
      await ready();
      await capture(name, 390, { hover, tab: false });
      await page.setViewportSize(WIDE);
    },
  };
}

test.beforeEach(async ({ page, context, request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
  // Requests to other hosts (Google Fonts, map tiles) are answered empty in every run (review E6).
  await context.route((url) => url.hostname !== "127.0.0.1", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "" }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(WIDE);
  testInfo.stylesheets = watchStylesheets(page);
});

test.afterEach(async ({}, testInfo) => {
  testInfo.stylesheets?.check();
});

// ---------------------------------------------------------------------------------------------
// Helpers that reach states
// ---------------------------------------------------------------------------------------------

/** An administrator's API, from a request context of its own, for `who` (SIGN_IN_ADMIN or SECOND). */
async function adminApi(playwright, origin, who) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const headers = { origin, ...APP };
  const signIn = await api.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: who.email, password: who.password } });
  if (signIn.status() !== 200) throw new Error(`The administrator's sign-in through the API answered ${signIn.status()}.`);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    if (reply.status() !== 200) throw new Error(`The accounts read answered ${reply.status()}.`);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    if (!found) throw new Error("An account the capture made is not listed.");
    return found;
  }
  async function post(path, data) {
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, ...data } });
    if (reply.status() !== 200) throw new Error(`${path} answered ${reply.status()}.`);
    return reply.json();
  }
  async function read(path) {
    const reply = await api.get(`${origin}${path}`, { headers: APP });
    if (reply.status() !== 200) throw new Error(`${path} answered ${reply.status()}.`);
    return reply.json();
  }
  return {
    accountId,
    entry,
    post,
    read,
    /** Invites; answers the link, on the server's own https origin. Never printed. */
    async invite({ email, name, role }) {
      const { link } = await post("/api/v1/invitations", { email, name, role, projects: [] });
      const url = new URL(link);
      return { link, openable: `${origin}${url.pathname}${url.hash}` };
    },
    async require(email, required) {
      const { id, version } = await entry(email);
      await post("/api/v1/accounts/two-step/require", { userId: id, required, version });
    },
    async resetTwoStep(email) {
      const { id } = await entry(email);
      await post("/api/v1/accounts/two-step/reset", { userId: id });
    },
    /** Issues a reset link; answers its address on the server's own origin and its secret. Never printed. */
    async issueResetLink(email) {
      const { id } = await entry(email);
      const { link } = await post("/api/v1/accounts/reset-link", { userId: id });
      const url = new URL(link);
      return { openable: `${origin}${url.pathname}${url.hash}`, secret: url.hash.slice(1) };
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with an administrator's API, then lets it go. */
async function asAdministrator(playwright, origin, who, act) {
  const api = await adminApi(playwright, origin, who);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/** Uses a reset link with `password`, from a request context with no cookie. */
async function useResetLink(playwright, origin, secret, password) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/reset-links/use`, { headers: { origin, ...APP }, data: { secret, password } });
    if (reply.status() !== 200) throw new Error(`Using the reset link through the API answered ${reply.status()}.`);
  } finally {
    await api.dispose();
  }
}

/** Makes a standard account on the first sign-in server through an invitation (two-step on when `twoStep`). */
async function newAccountOnFirst(playwright, origin, person) {
  return accountThroughApi(playwright, origin, { email: person.email, name: person.name, password: person.password, twoStep: person.twoStep });
}

/** Answers every `GET /api/v1/projects` with the fixed list, as projects.spec.mjs does. */
async function answerList(page) {
  await page.route(isPath("/api/v1/projects"), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ canCreate: true, projects: LIST }))
    : route.fallback()));
}

/** The projects page with the fixed list, for a browser signed in as SIGN_IN_ADMIN. */
async function openProjectsList(page, origin) {
  await answerList(page);
  await signInThroughApi(page.context(), origin, SIGN_IN_ADMIN);
  await page.goto(`${origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator(`a[href="/projects/${LIST[0].id}"]`)).toHaveText(LIST[0].name);
}

/** Signs in on the sign-in page with the password alone. */
async function signInOnPage(page, origin, who, installationName = SIGN_IN_ADMIN.installationName) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page, installationName)).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function openMyAccount(page) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  await expect(myAccount(page).getByTestId("two-step-section").getByTestId("two-step-chip")).toBeVisible();
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const session = (await context.cookies()).find((cookie) => SESSION_COOKIE.test(cookie.name));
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

// The second sign-in server's data, made once by the first test that needs it.
let secondData = null;

/** Makes Dana Detail (a standard account), the two projects and Dana's membership on the second server. */
async function ensureSecondData(playwright, origin) {
  secondData ??= (async () => {
    const link = await asAdministrator(playwright, origin, SECOND, (api) => api.invite({ email: DETAIL_PERSON.email, name: DETAIL_PERSON.name, role: "standard" }));
    const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
        headers: { origin, ...APP },
        data: { secret: new URL(link.link).hash.slice(1), name: DETAIL_PERSON.name, password: DETAIL_PERSON.password },
      });
      if (accept.status() !== 200) throw new Error(`Accepting through the API answered ${accept.status()}.`);
    } finally {
      await person.dispose();
    }
    const projects = await secondServerProjects(playwright, origin, PROJECT_NAMES);
    const detail = await asAdministrator(playwright, origin, SECOND, async (api) => {
      const found = await api.entry(DETAIL_PERSON.email);
      await api.post("/api/v1/project/members", { projectId: projects[0].id, memberId: found.id, role: "editor" });
      return found;
    });
    return { projects, detailId: detail.id };
  })();
  return secondData;
}

/** SECOND's browser session, then `path` on the second server. */
async function openAsSecond(page, origin, path) {
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(SECOND.name);
}

/** A key made for this run, never printed (a copy of settings.spec.mjs's generatedKey()). */
function generatedKey() {
  const random = randomBytes(30).toString("base64url");
  let key = "";
  for (let start = 0; start < 30; start += 3) key += `${random.slice(start, start + 3)}~`;
  return key.slice(0, 39);
}

/** Saves the Google Maps key (or removes it with null) as SECOND through the API, reading the group's version first. */
async function saveMapsKey(playwright, origin, key) {
  await asAdministrator(playwright, origin, SECOND, async (api) => {
    const settings = await api.read("/api/v1/settings");
    await api.post("/api/v1/settings/maps", { version: settings.maps.version, googleMapsKey: key });
  });
}

// ---------------------------------------------------------------------------------------------
// The states
// ---------------------------------------------------------------------------------------------

// setup.spec.mjs: the project's own server, fresh, so this is the first test of the run.
test("01 set-up page before set-up", async ({ page }, testInfo) => {
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  const ready = () => expect(page.getByRole("heading", { name: "Set up this installation" })).toBeVisible();
  await capture.state("01-setup", { ready });
});

// signin.spec.mjs: the sign-in page, and a refusal shown (one counted failure, under this file's own address).
test("02 and 03 sign-in page and its refusal", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto(`${first.origin}/`);
  await capture.state("02-sign-in", { ready: () => expect(signInHeading(page)).toBeVisible() });
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": OWN_ADDRESS });
  await page.getByLabel("Email").fill("nobody.here.capture@harbourside.example");
  await page.getByLabel("Password").fill("not any password at all");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE);
  await capture.state("03-sign-in-refused", { ready: () => expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE) });
});

// projects.spec.mjs: the list with two projects (answered as that file answers it), and the create form open.
test("04 and 05 projects list and create project form", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await capture.state("04-projects-list", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
      await expect(page.locator(`a[href="/projects/${LIST[1].id}"]`)).toHaveText(LIST[1].name);
    },
  });
  await page.getByRole("button", { name: "Create project" }).click();
  const field = page.getByLabel("Project name");
  await expect(field).toBeVisible();
  await capture.state("05-create-project", { ready: () => expect(field).toBeVisible() });
});

// project-page.spec.mjs: the project page's own frame under the header, here "Project not found".
test("06 project page", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}/projects/not-an-id`);
  const ready = async () => {
    await expect(page.getByRole("heading", { name: "Project not found", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to projects" })).toBeVisible();
  };
  await capture.state("06-project-page", { ready });
});

// project-data.spec.mjs and signin.spec.mjs: the prototype workspace at a project's address, whose record read is answered.
test("07 prototype workspace", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await answerPrototypeProject(page);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await capture.state("07-workspace", { ready: () => expect(page.locator(".studio-label")).toHaveText("Site Survey Design") });
});

// account-state.spec.mjs and signin.spec.mjs: the account menu open, its first item hovered (review E12).
test("08 account menu open", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await menuButton(page).click();
  await expect(accountGroup(page)).toBeVisible();
  await capture.state("08-account-menu", {
    ready: () => expect(accountGroup(page)).toBeVisible(),
    hover: () => accountGroup(page).locator("a, button").first().hover(),
  });
});

// pending-input.spec.mjs: the pending-changes notice offered at the page's opening (an entry stored for the account).
test("09 pending-changes notice", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  const { accountId } = await (await page.context().request.get(`${first.origin}/api/v1/session`, { headers: APP })).json();
  await page.evaluate(({ key, body }) => localStorage.setItem(key, body), {
    key: `site-survey-design:pending:${accountId}`,
    body: JSON.stringify({ v: 1, items: { name: { value: "Robin Example, edited", changedAt: Date.now() - 60_000 } } }),
  });
  await page.reload();
  const notice = page.getByTestId("pending-notice");
  await expect(notice).toBeVisible();
  await capture.state("09-pending-notice", { ready: () => expect(notice).toBeVisible() });
});

// pending-input.spec.mjs: an unsaved name typed in My account, then the menu's Sign out shows the warning.
test("10 sign-out warning", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await openMyAccount(page);
  await myAccount(page).getByLabel("Name", { exact: true }).fill("Robin Example, unsaved");
  await expect(myAccount(page).getByText("Not saved yet.")).toBeVisible();
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await expect(myAccount(page)).toHaveCount(0);
  await menuButton(page).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  const warning = page.getByRole("group", { name: "Sign out and remove your unsaved change?" });
  await expect(warning).toBeVisible();
  await capture.state("10-sign-out-warning", { ready: () => expect(warning).toBeVisible() });
});

// account.spec.mjs: My account open (two-step off).
test("11 my account", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await openMyAccount(page);
  await capture.state("11-my-account", { ready: () => expect(myAccount(page).getByTestId("two-step-chip")).toBeVisible() });
});

// two-step.spec.mjs: two-step set-up in My account, at its second step (the key and the code field).
test("12 two-step set-up in my account", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.setup);
  await answerList(page);
  await signInThroughApi(page.context(), first.origin, PEOPLE.setup);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(PEOPLE.setup.name);
  await openMyAccount(page);
  const panel = myAccount(page);
  await panel.getByRole("button", { name: "Turn on two-step verification" }).click();
  await expect(panel.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await panel.getByTestId("two-step-section").getByLabel("Password", { exact: true }).fill(PEOPLE.setup.password);
  await panel.getByRole("button", { name: "Continue" }).click();
  const heading = panel.getByRole("heading", { name: "Scan this code with your authenticator app" });
  await expect(heading).toBeVisible();
  await capture.state("12-two-step-setup", {
    ready: async () => {
      await expect(heading).toBeVisible();
      await expect(panel.getByTestId("two-step-qr")).toBeVisible();
    },
  });
});

// two-step-required.spec.mjs: an account an administrator requires two-step for, signing in.
test("13 two-step-required dialog", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.required);
  await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.require(PEOPLE.required.email, true));
  await signInOnPage(page, first.origin, PEOPLE.required);
  const dialog = page.getByRole("dialog", { name: "Set up two-step verification" });
  await expect(dialog).toBeVisible();
  await capture.state("13-two-step-required", { ready: () => expect(dialog).toBeVisible() });
});

// session-in-place.spec.mjs and signin.spec.mjs: after something was done in the app, a sign-out elsewhere shows the dialog over it.
test("14 session-ended dialog", async ({ page, playwright, context }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await menuButton(page).click();
  await expect(accountGroup(page)).toBeVisible();
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, first.origin);
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await capture.state("14-session-ended", { ready: () => expect(dialog).toBeVisible() });
});

// reset-page.spec.mjs: the notice shown once at the next sign-in after a reset link was used.
test("15 reset notice", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.reset);
  const { secret } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.reset.email));
  await useResetLink(playwright, first.origin, secret, NEW_PASSWORD);
  await signInOnPage(page, first.origin, { ...PEOPLE.reset, password: NEW_PASSWORD });
  // The sign-in offers two-step first; the notice shows on the page reached after Skip (two-step-required.spec.mjs).
  await page.getByRole("button", { name: "Skip for now" }).click();
  // The status region has no size of its own; the notice inside it does.
  const notice = page.getByRole("status").filter({ hasText: "Your password was reset by" }).locator(".reset-notice");
  await expect(notice).toBeVisible();
  await capture.state("15-reset-notice", { ready: () => expect(notice).toBeVisible() });
});

// administration.spec.mjs: Users (the second sign-in server, where SECOND is the administrator).
test("16 users", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await capture.state("16-users", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Users", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("table", { name: "People on this installation" })).toBeVisible();
    },
  });
});

// user-detail.spec.mjs and users-links.spec.mjs: a person's detail, with the reset-link panel after Issue.
test("17 user detail with its reset-link panel", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { detailId } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/users/${encodeURIComponent(detailId)}`);
  await expect(page.getByRole("heading", { name: DETAIL_PERSON.name, exact: true, level: 2 })).toBeVisible();
  const passwordSection = page.locator(".user-detail").getByRole("region", { name: "Password", exact: true });
  await passwordSection.getByRole("button", { name: "Issue a reset link", exact: true }).click();
  const link = passwordSection.getByRole("textbox", { name: "Reset link", exact: true });
  await expect(link).toBeVisible();
  await capture.state("17-user-detail-reset-link", { ready: () => expect(link).toBeVisible() });
});

// users-invite.spec.mjs: Users' "Invite a person" panel open.
test("18 invite panel", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await openInvitePanel(page);
  await capture.state("18-invite-panel", { ready: () => expect(page.getByRole("dialog", { name: "Invite a person" })).toBeVisible() });
});

// admin-projects.spec.mjs: Administration's Projects.
test("19 administration projects", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { projects } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/projects");
  await capture.state("19-admin-projects", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("link", { name: projects[0].name, exact: true })).toBeVisible();
    },
  });
});

// project-members.spec.mjs: a project's members (Dana Detail was added as an Editor).
test("20 project members", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { projects } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/projects/${projects[0].id}`);
  await capture.state("20-project-members", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Members", exact: true, level: 3 })).toBeVisible();
      await expect(page.getByRole("table", { name: "Project members" })).toBeVisible();
    },
  });
});

// settings.spec.mjs: Settings with no key saved. Activity is captured next, before the key is saved
// (a save adds rows to the log), then the Remove key dialog, which needs a saved key.
test("21 settings, 23 activity and 22 remove key dialog", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/settings");
  const maps = page.getByRole("heading", { name: "Maps", exact: true, level: 3 });
  await expect(maps).toBeVisible();
  await capture.state("21-settings", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true, level: 2 })).toBeVisible();
      await expect(maps).toBeVisible();
      await expect(page.locator(".settings-key-state")).toHaveText("No Google Maps key is saved.");
    },
  });

  // activity.spec.mjs: Activity, before anything that adds rows.
  await page.goto(`${second.origin}/administration/activity`);
  await capture.state("23-activity", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Activity", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("table", { name: "Activity on this installation, newest first" })).toBeVisible();
    },
  });

  // settings.spec.mjs: a key saved (never printed), the dialog opened, and the key removed again after the capture.
  try {
    await saveMapsKey(playwright, second.origin, generatedKey());
    await page.goto(`${second.origin}/administration/settings`);
    await expect(maps).toBeVisible();
    await page.getByRole("form", { name: "Maps", exact: true }).getByRole("button", { name: "Remove key", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Remove the Google Maps key?" });
    await expect(dialog).toBeVisible();
    await capture.state("22-remove-key", { ready: () => expect(dialog).toBeVisible() });
  } finally {
    await saveMapsKey(playwright, second.origin, null);
  }
});

// invitation.spec.mjs: the invitation page, opened from its link in a browser that is not signed in.
test("24 invitation page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.invite(INVITEE));
  await page.goto(openable);
  const ready = () => expect(page.getByRole("heading", { name: `Join ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  await ready();
  await capture.state("24-invitation", { ready });
});

// reset-page.spec.mjs: the reset-password page, opened from a new reset link.
test("25 reset-password page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.reset.email));
  await page.goto(openable);
  const ready = () => expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await ready();
  await capture.state("25-reset-password", { ready });
});

// recover.spec.mjs: the administrator recovery page, step one (no code entered).
test("26 administrator recovery page", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto(`${second.origin}/recover`);
  const ready = () => expect(page.getByRole("heading", { name: "Recover administrator access" })).toBeVisible();
  await ready();
  await capture.state("26-recover", { ready });
});

// two-step-required.spec.mjs: after a two-step reset, the next sign-in shows story 1.5's offer.
test("27 two-step offer after a sign-in", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.offer);
  await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.resetTwoStep(PEOPLE.offer.email));
  await signInOnPage(page, first.origin, PEOPLE.offer);
  const heading = page.getByRole("heading", { name: "Protect your account" });
  await expect(heading).toBeVisible();
  await capture.state("27-two-step-offer", { ready: () => expect(heading).toBeVisible() });
});

// second-step.spec.mjs: the sign-in page's second step, after the password of an account with two-step on.
test("28 second-step sign-in page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.second);
  await signInOnPage(page, first.origin, PEOPLE.second);
  const heading = page.getByRole("heading", { name: "Two-step verification" });
  await expect(heading).toBeVisible();
  await capture.state("28-second-step", { ready: () => expect(heading).toBeVisible() });
});
