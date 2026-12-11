import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { USERS_PATH, inviteButton, invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// The page after a deactivation or a role change (story 1.9, spec 4; D-6, D-10; supports criterion
// 3; deferred rows A1 and A5) against the real built Worker, on each project's second sign-in server
// (`signInServers(project)[1]`), where real accounts may be made (story 1.7's D-11). Every
// deactivation and role change is made through the routes from a separate request context, as an
// administrator; the browser keeps its cookie. The tab is hidden and shown to run the page's
// visibility read (the re-read). A `window` marker set before the change shows that the page did not
// reload. Each test makes its own accounts through invitations, with emails no other spec uses; the
// browser is signed in through the API and opens /projects, which is never a landing (story 1.7's
// D-5), so the page stays on the list whatever projects other files made there. Tests whose sign-in
// is refused send their own address (test-addresses.mjs). Every password here is made up for the
// test; none is printed.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an account-state tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const ENDED_HEADING = "Your session has ended";
const SIGNIN_FAILED = "That email and password do not match.";
const ACCESS_CHANGED = "Your access does not allow this, or it has changed. Nothing was changed.";
const TYPED_NAME = "A name typed before the change";
const NOT_SAVED_ACCESS = "Not saved: access changed.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "accountstate");
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });
const menuButton = (page) => page.locator(".account-trigger");
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const createButton = (page) => page.getByRole("button", { name: "Create project" });
const createForm = (page) => page.getByRole("form", { name: "Create project" });
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", exact: true, level: 1 });
const matchers = new Map();
/** One matcher per path, so `page.unroute` removes what `page.route` added. */
const pathIs = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read runs. */
async function reread(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/**
 * Makes an account with `role` on `origin` through an invitation from SECOND, from separate request
 * contexts, so the test's browser holds no session for it. Answers `{ email, name, password }`.
 */
async function accountThroughApi(playwright, origin, { email, name, role }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role } });
    if (invite.status() !== 200) throw new Error(`Inviting through the API answered ${invite.status()}.`);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    if (accept.status() !== 200) throw new Error(`Accepting through the API answered ${accept.status()}.`);
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

/**
 * An administrator's changes through the routes (specs 1 and 2), from a request context of its own
 * signed in as `who` (SECOND unless given). Each change reads the account's entry and version first.
 */
async function administratorApi(playwright, origin, who = SECOND) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, who);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  async function change(path, email, extra = {}) {
    const { id, version } = await entry(email);
    const reply = await api.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { accountId, userId: id, version, ...extra } });
    expect(reply.status(), `${path} through the API`).toBe(200);
  }
  return {
    setRole: (email, role) => change("/api/v1/accounts/role", email, { role }),
    deactivate: (email) => change("/api/v1/accounts/deactivate", email),
    dispose: () => api.dispose(),
  };
}

/** Changes an account through the routes as SECOND, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await administratorApi(playwright, origin);
  try {
    await act(api);
  } finally {
    await api.dispose();
  }
}

/** Signs the browser in through the API as `person` and opens the projects list. */
async function openList(page, origin, person) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(person.name);
  await expect(projectsHeading(page)).toBeVisible();
}

async function openMyAccount(page) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
}

/** Checks the menu offers "Administration" exactly when `offered` (story 1.10, D-1). The menu is closed again. */
async function menuOffersAdministration(page, offered, message) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  // Retried inside the open menu, so a read still settling is waited for (pull request 21, round 1, finding 6).
  await expect(administrationItem(page), message).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
}

/** Lets the page's work in flight finish: no request for half a second. */
async function settlePage(page) {
  await page.waitForLoadState("networkidle");
}

/** From the session-ended dialog, the person's right password. */
async function signInFromDialog(page, person) {
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(person.email);
  await dialog.getByLabel("Password").fill(person.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Deactivated, acts: a deactivated person opening My account sees the session-ended dialog, and the right password is told it does not match (criterion 3; D-9, D-10; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("opens", testInfo), name: "Edie Opens", role: "standard" });
  await useOwnAddress(page, testInfo);
  await openList(page, origin, person);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await openMyAccount(page);
  await expect(endedDialog(page)).toBeVisible();
  await expectAccessible(page);
  await signInFromDialog(page, person);
  await expect(endedDialog(page).getByRole("alert")).toHaveText(SIGNIN_FAILED);
  await expect(endedDialog(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Deactivated, acts: a deactivated person saving a name sees the session-ended dialog (criterion 3; D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("saves", testInfo), name: "Eli Saves", role: "standard" });
  await openList(page, origin, person);
  await openMyAccount(page);
  const name = myAccount(page).getByLabel("Name", { exact: true });
  await expect(name).toHaveValue(person.name);
  await name.fill(TYPED_NAME);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expectAccessible(page);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Self-deactivated: an administrator who deactivates their own account sees the session-ended dialog on creating a project, and the sign-in is told it does not match (D-6, D-9, D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("self", testInfo), name: "Ada Self", role: "administrator" });
  await useOwnAddress(page, testInfo);
  await openList(page, origin, self);
  await createButton(page).click();
  await page.getByLabel("Project name").fill("Never made");
  // SECOND stays an active administrator, so the last-administrator rule does not refuse it.
  const api = await administratorApi(playwright, origin, self);
  try {
    await api.deactivate(self.email);
  } finally {
    await api.dispose();
  }
  await createForm(page).getByRole("button", { name: "Create", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expectAccessible(page);
  await signInFromDialog(page, self);
  await expect(endedDialog(page).getByRole("alert")).toHaveText(SIGNIN_FAILED);
});

test("Unchecked read: a deactivated person's save whose session read fails shows access_changed's own message, not not_signed_in's (D-10, review finding E14)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("unchecked", testInfo), name: "Una Unchecked", role: "standard" });
  await openList(page, origin, person);
  await openMyAccount(page);
  const name = myAccount(page).getByLabel("Name", { exact: true });
  await expect(name).toHaveValue(person.name);
  await name.fill(TYPED_NAME);
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  // Every session read fails from now on: the page cannot tell whether the session is live.
  let sessionReads = 0;
  await page.route(pathIs(SESSION_PATH), (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    sessionReads += 1;
    return route.abort("failed");
  });
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  const profile = myAccount(page).getByTestId("account-profile");
  await expect(profile.getByRole("alert")).toHaveText(ACCESS_CHANGED);
  expect(sessionReads, "the refusal brought a session read, which failed").toBeGreaterThan(0);
  await expect(endedDialog(page)).toHaveCount(0);
});

test("Demoted, re-read: the projects list drops Administration and Create project without a reload; on Users an open invite panel keeps its typed fields (D-10; D-17; deferred rows A1, A5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("demoted", testInfo), name: "Bea Demoted", role: "administrator" });
  await openList(page, origin, person);
  await expect(createButton(page)).toBeVisible();
  await menuOffersAdministration(page, true, "an administrator is offered Administration");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await expect(createButton(page)).toHaveCount(0);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  // Promoted again, both come back.
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  await reread(page);
  await expect(createButton(page)).toBeVisible();
  await menuOffersAdministration(page, true, "an administrator is offered Administration again");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // On Users, a panel with unsaved fields stays when the role drops (D-17 (a)).
  await openInvitePanel(page);
  await invitePanel(page).getByLabel("Email").fill("someone.typed@harbourside.example");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await expect(invitePanel(page)).toBeVisible();
  await expect(invitePanel(page).getByLabel("Email")).toHaveValue("someone.typed@harbourside.example");
  // The menu, behind the panel, is checked once the panel is closed.
  await page.keyboard.press("Escape");
  await expect(invitePanel(page)).toHaveCount(0);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, re-read, with the menu open and focus on Administration: the item goes and focus returns to the menu button, not the page (D-10; whole-story review, finding 3; story 1.10, D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("menufocus", testInfo), name: "Mo Menu Focus", role: "administrator" });
  await openList(page, origin, person);
  await menuButton(page).click();
  await administrationItem(page).focus();
  await expect(administrationItem(page)).toBeFocused();
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await expect(administrationItem(page)).toHaveCount(0);
  // The menu is still open, and focus did not fall to the page.
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, re-read, while the invite panel's code is loading: Users stays as it was opened (D-17's latch), so once the code has loaded the panel opens, with focus on Email (D-10; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("loading", testInfo), name: "Lo Loading", role: "administrator" });
  await openList(page, origin, person);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(inviteButton(page)).toBeVisible();
  // The panel's code is held until the role has dropped.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let asked = false;
  await page.route(/\/assets\/InvitePanel-[^/]*\.js$/, async (route) => { asked = true; await held; await route.continue(); });
  await inviteButton(page).click();
  await expect.poll(() => asked, { message: "the panel's code was asked for" }).toBe(true);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  release();
  await expect(invitePanel(page)).toBeVisible();
  await expect(invitePanel(page).getByLabel("Email")).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.unroute(/\/assets\/InvitePanel-[^/]*\.js$/);
});

test("Demoted, re-read, with the Create project form open: the form closes with its typed name dropped, focus goes to the heading, and the list is read again without projects the person is not a member of (D-10; deferred row A5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("formopen", testInfo), name: "Flo Form Open", role: "administrator" });
  // Two, never one: a sign-in landing with exactly one project opens it (story 1.7's D-5), so an
  // administrator signing in on this server still lands on the list. (signin.spec.mjs's long-name
  // test no longer relies on this: it loads /projects itself.)
  const [project] = await secondServerProjects(playwright, origin, [`Not a member ${testInfo.project.name}`, `Not a member either ${testInfo.project.name}`]);
  const row = page.locator(`.projects-list a[href="/projects/${project.id}"]`);
  await openList(page, origin, person);
  // An administrator sees every project (story 1.8's D-2).
  await expect(row).toBeVisible();
  await createButton(page).click();
  await page.getByLabel("Project name").fill("Typed and dropped");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await expect(createForm(page)).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
  // A standard user sees only the projects they are a member of.
  await expect(row).toHaveCount(0);
  // Promoted again, the form opens empty, and the project is listed again.
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  await reread(page);
  await expect(row).toBeVisible();
  await createButton(page).click();
  await expect(page.getByLabel("Project name")).toHaveValue("");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, sends: an invite sent from the open panel after a demotion says Not saved: access changed., keeps every field, is sent once, and the session read takes Administration from the menu (D-10; D-17; criteria 12, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("actsfirst", testInfo), name: "Bo Acts First", role: "administrator" });
  await openList(page, origin, person);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const invitee = emailFor("invitee", testInfo);
  await panel.getByLabel("Email").fill(invitee);
  await panel.getByLabel("Name", { exact: true }).fill("Ivy Invitee");
  await panel.getByRole("radio", { name: "Administrator" }).check();
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  const sessionReads = [];
  page.on("request", (request) => { if (request.method() === "GET" && new URL(request.url()).pathname === SESSION_PATH) sessionReads.push(request.url()); });
  const invites = [];
  page.on("request", (request) => { if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/invitations") invites.push(request.url()); });
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await expect(panel.getByRole("alert")).toHaveText(NOT_SAVED_ACCESS);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Email")).toHaveValue(invitee);
  await expect(panel.getByLabel("Name", { exact: true })).toHaveValue("Ivy Invitee");
  await expect(panel.getByRole("radio", { name: "Administrator" })).toBeChecked();
  await settlePage(page);
  expect(invites.length, "one invite request, nothing sent again").toBe(1);
  // The menu, behind the panel, is checked once the panel is closed.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, acts first: a create sent from the open Create project form after a demotion is refused, the session is read, and the form and Create project go (D-10; deferred row A5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("createfirst", testInfo), name: "Cy Creates First", role: "administrator" });
  await openList(page, origin, person);
  await createButton(page).click();
  await page.getByLabel("Project name").fill("Never made");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await createForm(page).getByRole("button", { name: "Create", exact: true }).click();
  await expect(createForm(page)).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, acts first, panel closed before the reply: an invite refused administrator_only after the panel closed still brings the session read, and Administration goes from the menu (D-10; pull request 20, review round 1, finding 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("closedfirst", testInfo), name: "Cleo Closed First", role: "administrator" });
  await openList(page, origin, person);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  await panel.getByLabel("Email").fill(emailFor("closedinvitee", testInfo));
  await panel.getByLabel("Name", { exact: true }).fill("Cal Closed Invitee");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  // The invite's reply is held until the panel has closed.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let asked = false;
  await page.route(pathIs("/api/v1/invitations"), async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    asked = true;
    await held;
    await route.continue();
  });
  // Sent and closed from the keyboard, so both browsers act the same (WebKit does not focus a
  // clicked button).
  await panel.getByLabel("Name", { exact: true }).press("Enter");
  await expect.poll(() => asked, { message: "the invite was sent" }).toBe(true);
  await page.keyboard.press("Escape");
  await expect(invitePanel(page)).toHaveCount(0);
  await expect(inviteButton(page)).toBeFocused();
  const sessionReads = [];
  page.on("request", (request) => { if (request.method() === "GET" && new URL(request.url()).pathname === SESSION_PATH) sessionReads.push(request.url()); });
  const refused = page.waitForResponse((response) => pathIs("/api/v1/invitations")(response.url()) && response.request().method() === "POST");
  release();
  expect((await refused).status(), "the invite was refused").toBe(403);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  await expect(invitePanel(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.unroute(pathIs("/api/v1/invitations"));
});

test("Demoted with link shown: a panel showing a just-made link closes on the demotion's re-read with focus on Users' Invite a person, as the demotion cancelled the invitation; the link then no longer works (D-10 as changed by pull request 20, review round 1, finding 2; D-8; D-17; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("linkshown", testInfo), name: "Lu Link Shown", role: "administrator" });
  await openList(page, origin, person);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  await panel.getByLabel("Email").fill(emailFor("linked", testInfo));
  await panel.getByLabel("Name", { exact: true }).fill("Lin Linked");
  await panel.getByRole("button", { name: "Create invitation" }).click();
  const link = panel.getByLabel("Invitation link for Lin Linked");
  await expect(link).toBeVisible();
  const made = await link.inputValue();
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  await reread(page);
  await expect(invitePanel(page)).toHaveCount(0);
  await expect(inviteButton(page)).toBeFocused();
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // The demotion cancelled the invitation (D-8 as extended on 2026-12-03), so its page says so (story
  // 1.11, D-8: invitation_cancelled's text). The link names the server's http:// origin; its path and
  // fragment are opened on the https:// origin, as invitation.spec.mjs does.
  const address = new URL(made);
  await page.goto(`${origin}${address.pathname}${address.hash}`);
  await expect(page.getByRole("heading", { name: "This invitation was cancelled and is no longer valid." })).toBeVisible();
  await expectAccessible(page);
});

test("Promoted: a standard user's page gains Administration and Create project on a re-read, without a reload (D-10; deferred rows A1, A5; story 1.10, D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("promoted", testInfo), name: "Sol Promoted", role: "standard" });
  await openList(page, origin, person);
  await expect(createButton(page)).toHaveCount(0);
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  await reread(page);
  await expect(createButton(page)).toBeVisible();
  await menuOffersAdministration(page, true, "an administrator is offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("My account chosen, then the invite panel opened while My account's code is loading: once loaded, My account does not open beside the panel (story 1.10, whole-story review, ruling 8)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("beside", testInfo), name: "Bes Beside", role: "administrator" });
  await openList(page, origin, person);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(inviteButton(page)).toBeVisible();
  // My account's code is held until the invite panel is open.
  const chunk = /\/assets\/MyAccount-[^/]*\.js$/;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let asked = false;
  let chunkUrl = null;
  await page.route(chunk, async (route) => { asked = true; chunkUrl = route.request().url(); await held; await route.continue(); });
  await openMyAccount(page);
  await expect.poll(() => asked, { message: "My account's code was asked for" }).toBe(true);
  // From the keyboard, so the menu is not dismissed (a press outside it would cancel the load).
  await inviteButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(invitePanel(page)).toBeVisible();
  release();
  // The same module the menu asked for, imported here: once it has been evaluated, the menu's import
  // has resolved too; two frames later React has drawn whatever it was going to.
  await page.evaluate(async (url) => {
    await import(url);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, chunkUrl);
  await expect(myAccount(page)).toHaveCount(0);
  await expect(invitePanel(page)).toBeVisible();
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(1);
  await page.unroute(chunk);
});
