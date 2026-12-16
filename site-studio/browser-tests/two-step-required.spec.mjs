import { expect, test } from "@playwright/test";
import { expectBackdropColours } from "./backdrop-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer } from "./project-test-helpers.mjs";
import {
  currentCode,
  emailFor as emailForSpec,
  expectAccessible,
  nextCode,
  turnOnThroughApi,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// The set-up-only dialog and the two-step offer (story 1.11, spec 7; D-6, D-14, D-16, D-17, D-18;
// criteria 8, 11 and 19; deferred row R19 in part), against the real built Worker. Real accounts on
// the second sign-in server of each project, made through invitations; the administrator requires
// two-step verification, removes the requirement, resets it and issues reset links through the
// routes, from request contexts of its own. Codes come from the key the page shows or the set-up's
// start reply (two-step-helpers.mjs). Nothing here prints a password, a key, a code, a recovery code
// or a link.

// Serial, as each server holds one installation; most tests run several deliberately slow hashes.
test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a set-up tester's long first passphrase";
const NEW_PASSWORD = "a set-up tester's long brand-new passphrase";
const SESSION_PATH = "/api/v1/session";
const START_PATH = "/api/v1/account/two-step/start";

// wording.md (spec 7) and the refusals it reuses.
const DIALOG = "Set up two-step verification";
const LEAD = "An administrator requires two-step verification for your account. Set it up to continue. Anything you were doing stays on this page.";
const SETUP_REQUIRED = "Set up two-step verification to continue. An administrator requires it for your account.";
const TURN_OFF_REFUSED = "An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed.";
const REQUIRED_LINE = "Required by an administrator.";
const EXPIRED = "This set-up has expired or was replaced. Start again.";
const ACCESS_CHANGED = "Your access does not allow this, or it has changed. Nothing was changed.";
const OFFER = "Protect your account";
const ENDED_HEADING = "Your session has ended";
const WARNING_HEADING = "Sign out and remove your unsaved change?";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "required");
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` });
const setupDialog = (page) => page.getByRole("dialog", { name: DIALOG });
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", level: 1 });
// projectsClient.js's texts: a standard user's empty list, and the list's load failure.
const STANDARD_EMPTY = "You have not been added to a project yet. Ask an administrator.";
const PROJECTS_LOAD_FAILED = "The projects could not be loaded. Check the connection and try again.";
const notice = (page) => page.getByRole("status").filter({ hasText: "Your password was reset by" });

/** The administrator's API, from a request context of its own (SECOND). */
async function administratorApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const headers = { origin, ...APP };
  const signIn = await api.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: SECOND.email, password: SECOND.password } });
  expect(signIn.status(), "the administrator's sign-in through the API").toBe(200);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    expect(found, "the account is listed").toBeTruthy();
    return found;
  }
  return {
    entry,
    async invite(email, name, role, projects = undefined) {
      const reply = await api.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, ...(projects ? { projects } : {}) } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    /** Creates a project; answers its id. */
    async createProject(name) {
      const reply = await api.post(`${origin}/api/v1/projects`, { headers, data: { accountId, name } });
      expect(reply.status(), "creating a project through the API").toBe(200);
      return (await reply.json()).project.id;
    },
    async require(email, required) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/two-step/require`, { headers, data: { accountId, userId: id, required, version } });
      expect(reply.status(), "the requirement through the API").toBe(200);
    },
    async resetTwoStep(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/two-step/reset`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "the two-step reset through the API").toBe(200);
    },
    /** Issues a reset link for `email` and uses it with NEW_PASSWORD from a context with no cookie. */
    async resetPassword(email) {
      const { id } = await entry(email);
      const issued = await api.post(`${origin}/api/v1/accounts/reset-link`, { headers, data: { accountId, userId: id } });
      expect(issued.status(), "issuing a reset link through the API").toBe(200);
      const { link } = await issued.json();
      const other = await playwright.request.newContext({ ignoreHTTPSErrors: true });
      try {
        const used = await other.post(`${origin}/api/v1/reset-links/use`, { headers, data: { secret: new URL(link).hash.slice(1), password: NEW_PASSWORD } });
        expect(used.status(), "using the reset link through the API").toBe(200);
      } finally {
        await other.dispose();
      }
    },
    dispose: () => api.dispose(),
  };
}

/**
 * Makes an account through an invitation with `role`, from contexts of its own, so the test's browser
 * holds nothing of it; with `twoStep`, turns two-step verification on through the API. Answers
 * `{ email, name, password }` and, with `twoStep`, `secret` and `step`.
 */
async function newAccount(playwright, origin, testInfo, label, name, { role = "standard", twoStep = false, projects = undefined } = {}) {
  const email = emailFor(label, testInfo);
  const admin = await administratorApi(playwright, origin);
  let link;
  try { link = await admin.invite(email, name, role, projects); } finally { await admin.dispose(); }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
    if (!twoStep) return { email, name, password: PASSWORD };
    const on = await turnOnThroughApi(person, origin, PASSWORD);
    return { email, name, password: PASSWORD, secret: on.secret, step: on.step };
  } finally {
    await person.dispose();
  }
}

/** As the administrator: `change(admin)`, then the context goes. */
async function asAdministrator(playwright, origin, change) {
  const admin = await administratorApi(playwright, origin);
  try { return await change(admin); } finally { await admin.dispose(); }
}

/** Signs out from the account menu and waits for the sign-in page. */
async function signOutFromMenu(page) {
  await page.locator(".account-trigger").click();
  await page.locator(".account-signout").click();
  await expect(signInHeading(page)).toBeVisible();
}

/** Signs in on the sign-in page with the password alone; answers the sign-in reply's body. */
async function signInOnPage(page, origin, email, password) {
  if (!(await signInHeading(page).isVisible())) await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return (await reply).json();
}

/**
 * Signs the page's browser in through the API (the page's request shares its cookies): the password,
 * then, for an account with two-step on, a code of a later time step than its last.
 */
async function signInThroughApi(page, origin, account) {
  const headers = { origin, ...APP };
  const first = await page.request.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: account.email, password: account.password } });
  expect(first.status(), "signing in through the API").toBe(200);
  if ((await first.json()).secondStep !== true) return;
  const { step, code } = await nextCode(account.secret, account.step);
  account.step = step;
  const second = await page.request.post(`${origin}/api/v1/session/second-step`, { headers, data: { method: "code", code } });
  expect(second.status(), "the second step through the API").toBe(200);
}

/**
 * Completes the set-up in the dialog: the password, the code from the key shown, then the recovery
 * codes and "I have saved my codes". With `axe`, checks each step. Answers nothing.
 */
async function completeSetup(page, password, { axe = false } = {}) {
  const dialog = setupDialog(page);
  await expect(dialog.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  if (axe) await expectAccessible(page, '[data-testid="two-step-required"]');
  await dialog.getByLabel("Password", { exact: true }).fill(password);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  if (axe) await expectAccessible(page, '[data-testid="two-step-required"]');
  const key = await dialog.getByTestId("two-step-key").textContent();
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await expect(dialog.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  if (axe) await expectAccessible(page, '[data-testid="two-step-required"]');
  await dialog.getByRole("button", { name: "I have saved my codes" }).click();
}

/** Tab and Shift+Tab, `count` times each, never leave the dialog. */
async function expectFocusTrapped(page, count = 12) {
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let index = 0; index < count; index += 1) {
      await page.keyboard.press(key);
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="two-step-required"]')));
      expect(inside, `${key} keeps focus in the dialog`).toBe(true);
    }
  }
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** The window regains focus (another tab or window was in front). */
async function focusWindow(page) {
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const myAccount = page.getByRole("dialog", { name: "My account" });
  await expect(myAccount.getByTestId("two-step-section").getByTestId("two-step-chip")).toBeVisible();
  return myAccount;
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, servers(testInfo)[1]);
});

test("Required at sign-in, Set up (criterion 11): signing in lands on the dialog over the projects page with nothing else reachable; the steps completed in it close it, focus goes to the page's heading, the next request works and Users shows the chip On (axe on each step)", async ({ page, playwright, browser }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "atsignin", "Ari Atsignin");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));

  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog.getByText(LEAD, { exact: true })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  await expectBackdropColours(page, dialog);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: "dialog.two-step-modal-backdrop" });
  // The projects page is beneath, hidden from assistive technology while the dialog is open.
  await expect(page.locator("#root h1")).toHaveText("Projects");
  // Nothing else is reachable: the page beneath is inert, Tab stays inside, Escape leaves it open.
  await expect(page.locator("#root")).toHaveAttribute("inert", "");
  await expectFocusTrapped(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Sign out" })).toBeVisible();

  await completeSetup(page, PASSWORD, { axe: true });
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
  await expect(page.locator("#root")).not.toHaveAttribute("inert", "");
  // The list beneath is read again once set-up is done: it shows, not the load failure of the read
  // the confined session was refused (whole-story review, finding 1).
  await expect(page.getByText(STANDARD_EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByText(PROJECTS_LOAD_FAILED, { exact: true })).toHaveCount(0);
  // The next request works.
  const read = await page.request.get(`${server.origin}/api/v1/projects`, { headers: APP });
  expect(read.status(), "the projects read after set-up").toBe(200);

  // Users shows the account's chip On, in the administrator's own browser.
  const context = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: server.origin });
  try {
    const admin = await context.newPage();
    const signIn = await admin.request.post(`${server.origin}/api/v1/session/sign-in`, { headers: { origin: server.origin, ...APP }, data: { email: SECOND.email, password: SECOND.password } });
    expect(signIn.status()).toBe(200);
    await admin.goto(`${server.origin}/administration/users`);
    const row = admin.getByRole("row").filter({ hasText: account.email });
    await expect(row.locator(".users-twostep")).toHaveText("On");
  } finally {
    await context.close();
  }
});

test("Required while open, Over My account, Sign out: a request refused while Create project holds typed text opens the dialog, and set-up keeps the text and lets the create through; a refusal while My account is open closes it (axe), and the dialog's Sign out warns of the unsaved name, then signs out", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "whileopen", "Wyn Whileopen", { role: "administrator" });
  await signInThroughApi(page, server.origin, account);
  await page.goto(`${server.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  await page.getByRole("button", { name: "Create project" }).click();
  const field = page.getByLabel("Project name");
  await field.fill("Typed before the requirement");

  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  // The refused request is not sent again; its own line says why.
  // (Beneath the dialog, so hidden from assistive technology meanwhile.)
  await expect(page.locator('#root [role="alert"]').filter({ hasText: SETUP_REQUIRED })).toBeAttached();
  await completeSetup(page, PASSWORD);
  await expect(dialog).toHaveCount(0);
  await expect(field).toHaveValue("Typed before the requirement");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Project created.")).toBeVisible();

  // Over My account: a name typed and not saved, then the requirement again (after a reset), then
  // Save name, refused.
  const myAccount = await openMyAccount(page);
  await myAccount.getByLabel("Name", { exact: true }).fill("A name typed and not yet saved");
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));
  await myAccount.getByRole("button", { name: "Save name" }).click();
  await expect(dialog).toBeVisible();
  await expect(myAccount).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  await expectAccessible(page);

  // Sign out: story 1.6's warning first, as the unsaved name is still held.
  await dialog.getByRole("button", { name: "Sign out" }).click();
  await expect(dialog.getByRole("heading", { name: WARNING_HEADING })).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const session = await (await page.request.get(`${server.origin}${SESSION_PATH}`, { headers: APP })).json();
  expect(session.signedIn).toBe(false);
});

test("Landing after set-up: a confined account in exactly one project, signed in at /, reaches that project once set-up is done, as a landing does (whole-story review, finding 1)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const projectId = await asAdministrator(playwright, server.origin, (admin) => admin.createProject(`Landing ${testInfo.project.name}`));
  const account = await newAccount(playwright, server.origin, testInfo, "landing", "Lan Landing", { projects: [{ projectId, role: "editor" }] });
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));

  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await completeSetup(page, PASSWORD);
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname, { message: "the landing goes to the only project" }).toBe(`/projects/${projectId}`);
});

test("Over the invite panel: a refusal while Invite a person is open closes the panel as the set-up-only dialog opens; once set-up is done, focus goes to the page's heading and the panel stays closed (whole-story review, finding 3; D-17)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "overinvite", "Ove Overinvite", { role: "administrator" });
  await signInThroughApi(page, server.origin, account);
  await page.goto(`${server.origin}/administration/users`);
  await page.getByRole("button", { name: "Invite a person" }).click();
  const panel = page.getByRole("dialog", { name: "Invite a person" });
  await expect(panel.getByLabel("Email")).toBeFocused();
  await panel.getByLabel("Email").fill(emailFor("overinvitee", testInfo));
  await panel.getByLabel("Name", { exact: true }).fill("Ivy Invitee");

  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await panel.getByRole("button", { name: "Create invitation" }).click();
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  // The panel element itself, not by role: under the modal dialog it would be hidden from the
  // accessibility tree even if still open.
  const panelElement = page.locator(".invite-panel");
  await expect(panelElement).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  await completeSetup(page, PASSWORD);
  await expect(dialog).toHaveCount(0);
  await expect(panelElement).toHaveCount(0);
  await expect(page.locator("#root h1")).toBeFocused();
});

test("Offer (criterion 8): after a two-step reset the next sign-in shows story 1.5's offer first; Skip reaches the projects page; the sign-in after that offers nothing (axe on the offer)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "offer", "Ola Offer", { twoStep: true });
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));

  const body = await signInOnPage(page, server.origin, account.email, PASSWORD);
  expect(body.offerTwoStep).toBe(true);
  const heading = page.getByRole("heading", { name: OFFER });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page.getByRole("button", { name: "Set up two-step verification" })).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: "dialog.two-step-modal-backdrop" });
  await expectAccessible(page);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(heading).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/projects");

  // Signed out and in again: no offer.
  await signOutFromMenu(page);
  const stateReads = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/account/two-step") stateReads.push(request.method()); });
  const again = await signInOnPage(page, server.origin, account.email, PASSWORD);
  expect(again.offerTwoStep).toBeUndefined();
  await expect(projectsHeading(page)).toBeVisible();
  // An offer would follow a read of the two-step state and the dialog's code: give both time to come
  // (a check that nothing appears has to wait), then neither the read nor the offer is there.
  await page.waitForTimeout(3000);
  expect(stateReads, "no two-step state read for an offer").toEqual([]);
  await expect(page.getByTestId("two-step-offer")).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
});

test("Offer, required: a two-step reset of a required account shows the set-up-only dialog at the next sign-in, never the offer", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "offerreq", "Oren Offerreq", { twoStep: true });
  await asAdministrator(playwright, server.origin, async (admin) => {
    await admin.require(account.email, true);
    await admin.resetTwoStep(account.email);
  });
  // The server answers no offer for a required account (whole-story review, finding 16).
  const body = await signInOnPage(page, server.origin, account.email, PASSWORD);
  expect(body.offerTwoStep).toBeUndefined();
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: OFFER })).toHaveCount(0);
});

test("Notice and offer (D-6): a password reset and then a two-step reset; the sign-in shows the offer first and the notice only on the page reached after Skip", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "noticeoffer", "Nia Noticeoffer", { twoStep: true });
  await asAdministrator(playwright, server.origin, async (admin) => {
    await admin.resetPassword(account.email);
    await admin.resetTwoStep(account.email);
  });
  const body = await signInOnPage(page, server.origin, account.email, NEW_PASSWORD);
  expect(body.offerTwoStep).toBe(true);
  expect(typeof body.passwordReset?.by).toBe("string");
  await expect(page.getByRole("heading", { name: OFFER })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(projectsHeading(page)).toBeVisible();
  await expect(notice(page)).toContainText(`Your password was reset by ${SECOND.name} on `);
});

test("Dialogs not loaded (D-6): when the two-step dialogs' code fails to load, and fails again on the retry, a sign-in due an offer shows none, reaches the projects page and shows the reset notice (whole-story review, finding 5)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "noload", "Nol Noload", { twoStep: true });
  await asAdministrator(playwright, server.origin, async (admin) => {
    await admin.resetPassword(account.email);
    await admin.resetTwoStep(account.email);
  });
  // The dialogs' chunk, and its retry (the same address with a query), never load.
  const chunkLoads = [];
  await page.route(/\/assets\/TwoStepRequiredDialog-[^/?]*\.js(\?.*)?$/, (route) => {
    chunkLoads.push(new URL(route.request().url()).search);
    return route.abort("connectionrefused");
  });
  const body = await signInOnPage(page, server.origin, account.email, NEW_PASSWORD);
  expect(body.offerTwoStep).toBe(true);
  await expect(projectsHeading(page)).toBeVisible();
  await expect(notice(page)).toContainText(`Your password was reset by ${SECOND.name} on `);
  expect(chunkLoads.length, "the load and its one retry").toBe(2);
  await expect(page.getByTestId("two-step-offer")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: OFFER })).toHaveCount(0);
});

test("Turn off required (supporting 19): My account says the requirement and shows two_step_required by the Turn off form; the chip is named for assistive technology (axe on the section)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "turnoff", "Tam Turnoff", { twoStep: true });
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await signInThroughApi(page, server.origin, account);
  await page.goto(`${server.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  const myAccount = await openMyAccount(page);
  const section = myAccount.getByTestId("two-step-section");
  await expect(section.getByText(REQUIRED_LINE, { exact: true })).toBeVisible();
  await expect(section.getByTestId("two-step-chip")).toHaveText("On");
  // Named for assistive technology by the visually hidden text just before it.
  await expect(section.locator(".two-step-chip-line")).toHaveText("Two-step verification: On");
  await expectAccessible(page, '[data-testid="two-step-section"]');
  await section.getByRole("button", { name: "Turn off two-step verification" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByRole("button", { name: "Turn off", exact: true }).click();
  await expect(section.getByRole("alert")).toHaveText(TURN_OFF_REFUSED);
  await expect(section.getByRole("heading", { name: "Turn off two-step verification" })).toBeVisible();
  await expectAccessible(page, '[data-testid="two-step-section"]');
});

test("Unchecked read (deferred R19): two-step set-up refused access_changed while the session read cannot be checked shows access_changed's own message", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "unchecked", "Uli Unchecked");
  await signInThroughApi(page, server.origin, account);
  await page.goto(`${server.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  const myAccount = await openMyAccount(page);
  const section = myAccount.getByTestId("two-step-section");
  await section.getByRole("button", { name: "Turn on two-step verification" }).click();
  await page.route(`${server.origin}${START_PATH}`, (route) => route.fulfill({
    status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: "access_changed", message: ACCESS_CHANGED } }),
  }));
  await page.route(`${server.origin}${SESSION_PATH}`, (route) => route.abort());
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByRole("button", { name: "Continue" }).click();
  await expect(section.getByRole("alert")).toHaveText(ACCESS_CHANGED);
  await expect(page.getByRole("dialog", { name: ENDED_HEADING })).toHaveCount(0);
});

test("Elsewhere, Removed: set-up completed in another tab closes the dialog when the window regains focus; so does the requirement removed by an administrator, on the page becoming visible", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const first = await newAccount(playwright, server.origin, testInfo, "elsewhere", "Eli Elsewhere");
  const second = await newAccount(playwright, server.origin, testInfo, "removed", "Rae Removed");
  await asAdministrator(playwright, server.origin, async (admin) => {
    await admin.require(first.email, true);
    await admin.require(second.email, true);
  });

  await signInOnPage(page, server.origin, first.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  // Another tab of the same browser (it shares the session's cookie) sets it up.
  const other = await page.context().newPage();
  try {
    await other.goto(`${server.origin}/projects`);
    await expect(setupDialog(other)).toBeVisible();
    await completeSetup(other, PASSWORD);
    await expect(setupDialog(other)).toHaveCount(0);
  } finally {
    await other.close();
  }
  await expect(dialog).toBeVisible();
  await focusWindow(page);
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();

  await signOutFromMenu(page);
  await signInOnPage(page, server.origin, second.email, PASSWORD);
  await expect(dialog).toBeVisible();
  await setVisibility(page, "hidden");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(second.email, false));
  await setVisibility(page, "visible");
  await expect(dialog).toHaveCount(0);
});

test("Codes kept: once the dialog's own set-up shows the recovery codes, a session read on focus or on the page becoming visible, which answers set-up no longer required, leaves the dialog and its codes on screen until I have saved my codes is pressed (pull request 23, review round 1)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "codeskept", "Cody Codeskept");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));

  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  const key = await dialog.getByTestId("two-step-key").textContent();
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  const codes = dialog.getByTestId("two-step-codes");
  await expect(codes).toBeVisible();

  // The window regains focus: the read answers that set-up is no longer required.
  const focusRead = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH);
  await focusWindow(page);
  const focused = await (await focusRead).json();
  expect(focused.twoStepSetupRequired, "the focus read no longer requires set-up").not.toBe(true);
  await page.waitForTimeout(500);
  await expect(dialog).toBeVisible();
  await expect(codes).toBeVisible();

  // So does the page becoming visible again.
  await setVisibility(page, "hidden");
  const visibleRead = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH);
  await setVisibility(page, "visible");
  await visibleRead;
  await page.waitForTimeout(500);
  await expect(dialog).toBeVisible();
  await expect(codes).toBeVisible();
  // The page beneath stays inert under the dialog.
  await expect(page.locator("#root")).toHaveAttribute("inert", "");

  await dialog.getByRole("button", { name: "I have saved my codes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
  await expect(page.getByText(STANDARD_EMPTY, { exact: true })).toBeVisible();
});

// Before: retired as the confirm is sent. During: retired as its reply settles (account.spec.mjs's two
// orders for the password change).
for (const order of ["before", "during"]) {
  test(`New token (story 1.16, D-19), a read sent ${order} the confirm: the confirm that completes owed set-up sets a new session cookie; a session read sent ${order} it and answered afterwards on the old cookie is ignored, the recovery codes stay on screen, and the page goes on signed in`, async ({ page, playwright }, testInfo) => {
    const server = servers(testInfo)[1];
    const account = await newAccount(playwright, server.origin, testInfo, order === "before" ? "newtoken" : "newtokenduring", "Nia Newtoken");
    await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
    const sessionCookie = async () => (await page.context().cookies()).find((cookie) => /^__Host-ssd-[0-9a-f]{32}$/.test(cookie.name));

    await signInOnPage(page, server.origin, account.email, PASSWORD);
    const dialog = setupDialog(page);
    await expect(dialog.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
    await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await dialog.getByRole("button", { name: "Continue" }).click();
    const key = await dialog.getByTestId("two-step-key").textContent();
    await dialog.getByLabel("Code from the app").fill(currentCode(key).code);

    // The window regains focus: its session read is held at the network.
    const old = await sessionCookie();
    expect(Boolean(old), "a session cookie").toBe(true);
    let heldRoute;
    let readHeld;
    const held = new Promise((resolve) => { readHeld = resolve; });
    await page.route((url) => url.pathname === SESSION_PATH, async (route) => {
      if (heldRoute) return route.continue();
      heldRoute = route;
      readHeld();
    });
    // The confirm, held at the network until released: a read started meanwhile carries the old cookie.
    let confirmSent;
    let releaseConfirm;
    const sent = new Promise((resolve) => { confirmSent = resolve; });
    const released = new Promise((resolve) => { releaseConfirm = resolve; });
    await page.route((url) => url.pathname === "/api/v1/account/two-step/confirm", async (route) => {
      confirmSent();
      await released;
      await route.continue();
    });
    const turnOn = dialog.getByRole("button", { name: "Turn on" });
    if (order === "during") {
      await turnOn.click();
      await sent;
    }
    await focusWindow(page);
    await held;
    if (order === "before") await turnOn.click();
    releaseConfirm();
    const codes = dialog.getByTestId("two-step-codes");
    await expect(codes).toBeVisible();
    const rotated = await sessionCookie();
    expect(Boolean(rotated) && rotated.value !== old.value, "the confirm set a new session cookie").toBe(true);

    // The held read is answered as the server answers the old cookie (signed out, clearing nothing),
    // from a context of its own, as account.spec.mjs does for the password change.
    const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const late = await api.get(`${server.origin}${SESSION_PATH}`, { headers: { cookie: `${old.name}=${old.value}` } });
      const answered = page.waitForResponse((response) => response.request() === heldRoute.request());
      await heldRoute.fulfill({ status: late.status(), headers: late.headers(), body: await late.body() });
      expect((await (await answered).json()).signedIn, "the old cookie is signed out").toBe(false);
    } finally {
      await api.dispose();
    }
    await page.waitForTimeout(500);
    await expect(page.getByRole("heading", { name: ENDED_HEADING })).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(codes).toBeVisible();
    expect((await sessionCookie())?.value === rotated.value, "the new cookie survived the held read").toBe(true);

    // The codes saved, the page goes on under the new cookie.
    await dialog.getByRole("button", { name: "I have saved my codes" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(projectsHeading(page)).toBeFocused();
    await expect(page.getByText(STANDARD_EMPTY, { exact: true })).toBeVisible();
  });
}

test("Reset mid-set-up: a set-up whose row is replaced while the dialog is at step 2 (as another tab's start or a reset does) is refused two_step_setup_expired and restarts at step 1 with its text", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "midsetup", "Mia Midsetup");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await dialog.getByTestId("two-step-key").textContent();
  // Another set-up started for the same session replaces this one's row.
  const replaced = await page.request.post(`${server.origin}${START_PATH}`, { headers: { origin: server.origin, ...APP }, data: { password: PASSWORD } });
  expect(replaced.status(), "another set-up's start").toBe(200);
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await expect(dialog.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveText(EXPIRED);
  await expect(dialog).toBeVisible();
});

test("In place: a confined tab whose session ends signs in from the session-ended dialog, which takes precedence, and the set-up-only dialog opens after it", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "inplace", "Ivo Inplace");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  // Something done on the page, so an ended session asks to sign in again in place.
  await dialog.getByLabel("Password", { exact: true }).fill("typed and not sent");

  await setVisibility(page, "hidden");
  await asAdministrator(playwright, server.origin, (admin) => admin.resetPassword(account.email));
  await setVisibility(page, "visible");
  const ended = page.getByRole("dialog", { name: ENDED_HEADING });
  await expect(ended).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await ended.getByLabel("Email").fill(account.email);
  await ended.getByLabel("Password").fill(NEW_PASSWORD);
  await ended.getByRole("button", { name: "Sign in" }).click();
  await expect(ended).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  // The notice waits for the page reached after set-up (D-6).
  await expect(notice(page)).toHaveCount(0);
});

// Review round 1 (spec 7): paths the first tests did not drive.

test("Offer, Set up: the offer's own set-up, completed in it, closes it with focus on the page's heading, and two-step verification is on", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "offersetup", "Omar Offersetup", { twoStep: true });
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const offer = page.getByRole("dialog", { name: OFFER });
  await expect(offer.getByRole("heading", { name: OFFER })).toBeFocused();
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await expect(offer.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  await expect(offer.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  await expectAccessible(page, '[data-testid="two-step-offer"]');
  const key = await offer.getByTestId("two-step-key").textContent();
  await offer.getByLabel("Code from the app").fill(currentCode(key).code);
  await offer.getByRole("button", { name: "Turn on" }).click();
  await expect(offer.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect(offer).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
  const entry = await asAdministrator(playwright, server.origin, (admin) => admin.entry(account.email));
  expect(entry.twoStep).toBe(true);
});

test("Offer, no key: when the two-step state read says set-up is not available, the sign-in offers nothing and the page is reached", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "offernokey", "Noor Offernokey", { twoStep: true });
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));
  await page.route(`${server.origin}/api/v1/account/two-step`, (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ enabled: false, recoveryCodesRemaining: 0, availability: "no_key", email: account.email, required: false }),
  }));
  const stateRead = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/account/two-step");
  const body = await signInOnPage(page, server.origin, account.email, PASSWORD);
  expect(body.offerTwoStep).toBe(true);
  await stateRead;
  await expect(projectsHeading(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: OFFER })).toHaveCount(0);
});

test("Already on: set-up finished elsewhere while the dialog is open; the dialog's next step is refused two_step_already_on and the dialog closes, with no focus or visibility change", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "alreadyon", "Ada Alreadyon");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  // The same browser's session turns it on (as another tab would), without this page noticing.
  await turnOnThroughApi(page.request, server.origin, PASSWORD);
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
});

test("Required and off in My account (D-18): the chip says Required but not set up with Users' warning shape, named for assistive technology, beside the requirement line (axe)", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "chip", "Cy Chip");
  await signInThroughApi(page, server.origin, account);
  // The state as a required account not yet set up reads it (the page itself is not confined here:
  // a confined page closes My account, so the read is answered as such a state).
  await page.route(`${server.origin}/api/v1/account/two-step`, (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ enabled: false, recoveryCodesRemaining: 0, availability: "available", email: account.email, required: true }),
  }));
  await page.goto(`${server.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  const myAccount = await openMyAccount(page);
  const section = myAccount.getByTestId("two-step-section");
  const chip = section.getByTestId("two-step-chip");
  await expect(chip).toHaveText("Required but not set up");
  await expect(chip).toHaveAttribute("data-state", "required");
  await expect(chip.locator('[data-shape="warning"]')).toHaveCount(1);
  await expect(section.locator(".two-step-chip-line")).toHaveText("Two-step verification: Required but not set up");
  await expect(section.getByText(REQUIRED_LINE, { exact: true })).toBeVisible();
  await expectAccessible(page, '[data-testid="two-step-section"]');
});

// ---------------------------------------------------------------------------------------------
// Story 1.21, spec 4 (D-16; criterion 20): the offer's and the set-up-only dialog's trap, focus
// brought back and focus on opening, added before their shell moves into the shared ModalDialog.
// Passing on the unchanged tree.

test("Story 1.21 spec 4: the offer, Tab from the last item goes to the first and Shift+Tab from the first to the last, Escape leaves it open, and with focus blurred to the body Tab goes to the first item and Shift+Tab to the last", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "d16offer", "Ona Offertrap", { twoStep: true });
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const offer = page.getByTestId("two-step-offer");
  await expect(offer).toBeVisible();
  await expect(page.getByRole("heading", { name: OFFER })).toBeFocused();
  const first = offer.getByRole("button", { name: "Set up two-step verification" });
  const last = offer.getByRole("button", { name: "Skip for now" });
  // Tab from the last item wraps to the first, Shift+Tab from the first to the last.
  await last.focus();
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  // Escape leaves it open, with focus where it was.
  await page.keyboard.press("Escape");
  await expect(offer).toBeVisible();
  await expect(last).toBeFocused();
  // Focus on the body (the page beneath is inert): Tab brings it to the first item, Shift+Tab to the last.
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body").toBe(true);
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body again").toBe(true);
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  await last.click();
  await expect(offer).toHaveCount(0);
});

test("Story 1.21 spec 4: the set-up-only dialog, with focus blurred to the body Tab goes to the first item and Shift+Tab to the last", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "d16required", "Rex Requiredtrap");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await signInOnPage(page, server.origin, account.email, PASSWORD);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  // Step 1 of the set-up: the password is the first item, the dialog's own Sign out the last.
  const first = dialog.getByLabel("Password", { exact: true });
  const last = dialog.getByRole("button", { name: "Sign out" });
  await expect(first).toBeVisible();
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body").toBe(true);
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body again").toBe(true);
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
});

test("Story 1.21 spec 4: the set-up-only dialog opening over My account and over the invite panel puts focus on its heading", async ({ page, playwright }, testInfo) => {
  const server = servers(testInfo)[1];
  const account = await newAccount(playwright, server.origin, testInfo, "d16heading", "Hana Headingfocus", { role: "administrator" });
  await signInThroughApi(page, server.origin, account);
  await page.goto(`${server.origin}/administration/users`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  const dialog = setupDialog(page);

  // Over My account: the refused Save name opens it, My account closes, focus goes to its heading.
  const myAccount = await openMyAccount(page);
  await myAccount.getByLabel("Name", { exact: true }).fill("A name typed and not yet saved");
  await asAdministrator(playwright, server.origin, (admin) => admin.require(account.email, true));
  await myAccount.getByRole("button", { name: "Save name" }).click();
  await expect(dialog).toBeVisible();
  await expect(myAccount).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  await completeSetup(page, PASSWORD);
  await expect(dialog).toHaveCount(0);

  // Over the invite panel: the refused Create invitation opens it, the panel closes, focus goes to its heading.
  await page.getByRole("button", { name: "Invite a person" }).click();
  const panel = page.getByRole("dialog", { name: "Invite a person" });
  await expect(panel.getByLabel("Email")).toBeFocused();
  await panel.getByLabel("Email").fill(emailFor("d16headinginvitee", testInfo));
  await panel.getByLabel("Name", { exact: true }).fill("Ines Invitee");
  await asAdministrator(playwright, server.origin, (admin) => admin.resetTwoStep(account.email));
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await expect(dialog).toBeVisible();
  await expect(page.locator(".invite-panel")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
});
