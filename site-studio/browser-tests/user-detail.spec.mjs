import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, focusedOnAppear, watchFocusOnAppear } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// A user's detail (story 1.10, spec 6; D-1, D-5, D-10, D-15, D-17 to D-20; criteria 7, 11, 12 and 13,
// supporting 5; deferred rows A2, A7, B1 in part, B2) against the real built Worker, on each
// project's second sign-in server (`signInServers(project)[1]`), where real accounts may be made
// (story 1.7's D-11). Accounts, memberships and changes made "underneath" go through the routes from
// separate request contexts, as SECOND (or as the person, for their own rename); the browser keeps its
// own cookie. The last administrator's state is set by intercepting the Users read, never by demoting
// the shared server's other administrators (D-19). Requests are counted with `page.on("request")`.
// Each test makes its own accounts with emails no other spec uses. No test here makes a refused
// sign-in. Every password here is made up for the test; none is printed.
//
// Spec 7 (D-11, D-12, D-15, D-16, D-18, D-20; criteria 5 and 6 in part, supporting 10; deferred rows
// A7, B1) adds the Email and Sessions sections. A person signed in "elsewhere" is a second browser
// context of its own (`signedInElsewhere`), whose next action shows the session-ended dialog.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a user-detail tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const USERS_PATH = "/administration/users";
const RENAME_PATH = "/api/v1/accounts/name";
const DETAIL_PATH = "/api/v1/accounts/detail";
const CHECKING_ADMINISTRATOR = "Checking whether this is the only active administrator…";
const ADMINISTRATOR_UNCHECKED = "Whether this is the only active administrator could not be checked.";
const BAD_NAME = "Enter the person's name, 1 to 80 characters.";
const BAD_EMAIL = "Enter an email address, such as name@example.com, of at most 254 characters.";
const NOT_FOUND = "There is no such account on this installation.";
const DETAIL_FAILED = "This person's details could not be loaded. Check the connection and try again.";
const LAST_ADMINISTRATOR = "This is the only active administrator. Make another person an administrator first.";
const SELF_DEMOTION = "This is your account: you lose Administration as soon as you confirm.";
const RECORDS_KEEP_NAME = "Their name stays on everything they did.";
const ACCESS_CHANGED = "Not saved: access changed.";
const STALE = "Not saved: This person's account was changed since this page read it. Nothing was changed. Read it again.";
const NO_ANSWER = "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.";
const READ_FIRST = "Not sent: this person was read again first. Check what is shown, then try once more.";
const DEACTIVATE_PATH = "/api/v1/accounts/deactivate";
const EMAIL_PATH = "/api/v1/accounts/email";
const SIGN_OUT_PATH = "/api/v1/accounts/sign-out";
const ENDED_HEADING = "Your session has ended";
const EMAIL_CHANGED = "Email changed. Their sessions have ended.";
const EMAIL_UNCHANGED = "That is already their email. Nothing was sent.";
const EMAIL_TAKEN = "Not saved: Another account already uses that email. Nothing was changed.";
const EMAIL_INVITED = "Not saved: An invitation is waiting for that email. Cancel it in Users first. Nothing was changed.";
const SIGNED_OUT = "Signed out everywhere.";
const SELF_SIGNED_OUT = "This is your account: this browser is signed out too.";
const EMAIL_STEP = "Every session they have ends now, and from now on they sign in with the new email. Their access tokens keep working; revoke them under Access tokens.";
const ADMIN_PROJECTS = "Projects: All projects, as an administrator.";
const MEMBER_OF_NONE = "Member of: no project.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "userdetail");
const menuButton = (page) => page.locator(".account-trigger");
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const rowFor = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const detail = (page) => page.locator(".user-detail");
const detailHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 2 });
const backLink = (page) => page.getByRole("link", { name: "Back to Users", exact: true });
const summary = (page) => detail(page).locator(".user-detail-summary");
const statusLine = (page) => detail(page).locator(".user-detail-status");
const section = (page, name) => detail(page).getByRole("region", { name, exact: true });
const nameField = (page) => section(page, "Name").getByRole("textbox", { name: "Name", exact: true });
const saveName = (page) => section(page, "Name").getByRole("button", { name: "Save name", exact: true });
const changeRole = (page) => section(page, "Installation role").getByRole("button", { name: "Change role", exact: true });
const deactivateButton = (page) => section(page, "Account").getByRole("button", { name: "Deactivate", exact: true });
const reactivateButton = (page) => section(page, "Account").getByRole("button", { name: "Reactivate", exact: true });
const emailField = (page) => section(page, "Email").getByRole("textbox", { name: "Email", exact: true });
const changeEmail = (page) => section(page, "Email").getByRole("button", { name: "Change email", exact: true });
const signOutButton = (page) => section(page, "Sessions").getByRole("button", { name: "Sign out everywhere", exact: true });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
/** An inline confirmation step: the group named by its question heading. */
const step = (page, question) => detail(page).getByRole("group", { name: question, exact: true });
const usersReadMatcher = (url) => new URL(url).pathname === "/api/v1/accounts";
const renameMatcher = (url) => new URL(url).pathname === RENAME_PATH;
const detailReadMatcher = (url) => new URL(url).pathname === DETAIL_PATH;

/** Every request the page sends to /api/v1/accounts*, from now on, as "METHOD /path". */
function watchAccountRequests(page) {
  const seen = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/v1/accounts")) seen.push(`${request.method()} ${pathname}`);
  });
  return seen;
}

/** The JSON bodies the page posts to `path`, from now on. */
function watchPosts(page, path) {
  const bodies = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path) bodies.push(request.postDataJSON());
  });
  return bodies;
}

/**
 * `person` signed in in a browser context of its own, at the projects list: its page, and `close`.
 * Its next action after its sessions end shows the session-ended dialog.
 */
async function signedInElsewhere(browser, origin, person) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const elsewhere = await context.newPage();
  await signInThroughApi(context, origin, person);
  await elsewhere.goto(`${origin}/projects`);
  await expect(elsewhere.getByTestId("account-name")).toHaveText(person.name);
  return { page: elsewhere, close: () => context.close() };
}

/** Opens My account from the menu: a deliberate action that reads the account. */
async function openMyAccount(page) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
}

/** Signs in from the session-ended dialog with `email` and the test's password, and waits for it to close. */
async function signInFromDialog(page, email, name) {
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveText(name);
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/** An administrator's API as SECOND, from a request context of its own. */
async function administratorApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  const headers = { origin, ...APP };
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  async function change(path, email, extra = {}) {
    const { id, version } = await entry(email);
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, userId: id, version, ...extra } });
    expect(reply.status(), `${path} through the API`).toBe(200);
  }
  return {
    entry,
    setRole: (email, role) => change("/api/v1/accounts/role", email, { role }),
    deactivate: (email) => change("/api/v1/accounts/deactivate", email),
    rename: (email, name) => change(RENAME_PATH, email, { name }),
    /** Signs `email` out everywhere; the route takes no version. */
    async signOut(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}${SIGN_OUT_PATH}`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    async addMember(projectId, email, role) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/project/members`, { headers, data: { accountId, projectId, memberId: id, role } });
      expect(reply.status(), "adding a member through the API").toBe(200);
    },
    /** Invites without accepting. Answers the link, which is never printed. */
    async invite({ email, name, role }) {
      const reply = await api.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, projects: [] } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with SECOND's API, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await administratorApi(playwright, origin);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/**
 * Makes an account with `role` on `origin` through an invitation from SECOND, from separate request
 * contexts, so the test's browser holds no session for it. Answers `{ email, name, password, id }`.
 */
async function accountThroughApi(playwright, origin, { email, name, role }) {
  const link = await asSecond(playwright, origin, (api) => api.invite({ email, name, role }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await person.dispose();
  }
  const { id } = await asSecond(playwright, origin, (api) => api.entry(email));
  return { email, name, password: PASSWORD, id };
}

/** The person renames themselves through their own route (story 1.6), from a request context of their own. */
async function renameThemselves(playwright, origin, person, name) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, person);
    const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    const reply = await api.post(`${origin}/api/v1/account/name`, { headers: { origin, ...APP }, data: { accountId, name } });
    expect(reply.status(), "the person's own rename through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

const detailPath = (person) => `${USERS_PATH}/${encodeURIComponent(person.id)}`;

/** Signs the browser in through the API as `admin` and opens `path`. */
async function openAt(page, origin, admin, path) {
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
}

/** Opens `person`'s detail as `admin` and waits for it. */
async function openDetail(page, origin, admin, person) {
  await openAt(page, origin, admin, detailPath(person));
  await expect(detailHeading(page, person.name)).toBeVisible();
}

/** The menu's items as shown: whether "Administration" is there. The menu is closed again. */
async function menuOffersAdministration(page) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  const offered = (await administrationItem(page).count()) > 0;
  await page.keyboard.press("Escape");
  return offered;
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Open: a row's name opens the person's detail at its address, with the name as its heading, the chips and the memberships; Back to Users returns (D-1, D-5; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const label = testInfo.project.name;
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("opens", testInfo), name: "Ola Opens", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("opened", testInfo), name: "Pia Opened", role: "standard" });
  const [first, second] = await secondServerProjects(playwright, origin, [`Detail beta ${label}`, `Detail alpha ${label}`]);
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(first.id, person.email, "viewer");
    await api.addMember(second.id, person.email, "editor");
  });
  await openAt(page, origin, admin, USERS_PATH);
  await rowFor(page, person.email).getByRole("link", { name: person.name, exact: true }).click();
  await expect(page).toHaveURL(`${origin}${detailPath(person)}`);
  await expect(detailHeading(page, person.name)).toBeVisible();
  // At a detail, Users is the current section, not the current page (whole-story review, ruling 7).
  await expect(page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "true");
  await expect(page).toHaveTitle("Administration · Site Survey Design");
  await expect(summary(page)).toContainText("Standard user");
  await expect(summary(page)).toContainText("Active");
  await expect(summary(page)).toContainText(person.email);
  // The memberships, sorted by name, each with its role (D-5).
  const projects = detail(page).locator(".user-detail-projects");
  await expect(projects).toContainText("Projects:");
  await expect(projects.getByRole("listitem")).toHaveText([`Detail alpha ${label} — Editor`, `Detail beta ${label} — Viewer`]);
  await expect(section(page, "Name")).toBeVisible();
  await expect(section(page, "Installation role")).toBeVisible();
  await expect(section(page, "Account")).toBeVisible();
  await expect(nameField(page)).toHaveValue(person.name);
  await expect(deactivateButton(page)).toBeVisible();
  await expect(reactivateButton(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await backLink(page).click();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(usersTable(page)).toBeVisible();
  // An administrator's detail says All projects, as an administrator, and its memberships (story
  // 1.12, D-10, Kevin's): this fresh administrator has none.
  await page.goto(`${origin}${detailPath(admin)}`);
  await expect(detail(page).locator(".user-detail-projects").locator(":scope > p")).toHaveText([ADMIN_PROJECTS, MEMBER_OF_NONE]);
});

// Story 1.12, spec 4 (D-10, Kevin's; D-18; deferred entries 932 (row I5) and 1003 (row I7)): an administrator's memberships in
// the detail and the demotion step, each membership a link to its project's members page, and the
// focus effect's open-dialog guard. Every administrator here is a fresh account made by the test.

const membershipNames = (labels, testInfo) => labels.map((label) => `Kept ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`);
const projectsBlock = (page) => detail(page).locator(".user-detail-projects");
const membersAddress = (id) => `/administration/projects/${encodeURIComponent(id)}`;

test("Administrator with memberships: the detail says All projects, as an administrator, then Member of: with each project and role, each a link to its members page; the demotion step names what they keep; the Users cell stays All projects (story 1.12, D-10, D-18; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("keptviewer", testInfo), name: "Kai Viewer", role: "administrator" });
  const shown = await accountThroughApi(playwright, origin, { email: emailFor("keptadmin", testInfo), name: "Kit Kept", role: "administrator" });
  const [alphaName, betaName] = membershipNames(["alpha", "beta"], testInfo);
  const [beta, alpha] = await secondServerProjects(playwright, origin, [betaName, alphaName]);
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(alpha.id, shown.email, "editor");
    await api.addMember(beta.id, shown.email, "viewer");
  });
  const requests = watchAccountRequests(page);
  await openDetail(page, origin, admin, shown);
  await expect(projectsBlock(page).locator(":scope > p")).toHaveText([ADMIN_PROJECTS, "Member of:"]);
  await expect(projectsBlock(page).getByRole("listitem")).toHaveText([`${alphaName} — Editor`, `${betaName} — Viewer`]);
  await expect(projectsBlock(page).getByRole("link", { name: alphaName, exact: true })).toHaveAttribute("href", membersAddress(alpha.id));
  await expect(projectsBlock(page).getByRole("link", { name: betaName, exact: true })).toHaveAttribute("href", membersAddress(beta.id));
  await expectAccessible(page);
  // The demotion step: its text unchanged, then what they keep, from the detail read.
  await changeRole(page).click();
  const demote = step(page, "Make Kit Kept a standard user?");
  await expect(demote.locator("p").first()).toHaveText("They keep only the projects they are a member of, and invitations they sent stop working.");
  await expect(demote.locator("p").nth(1)).toHaveText(`They will keep: ${alphaName} (Editor), ${betaName} (Viewer).`);
  await expectAccessible(page);
  await demote.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(demote).toHaveCount(0);
  expect(requests.filter((request) => request.startsWith("POST")), "nothing sent").toEqual([]);
  // A membership opens its project's members page.
  await projectsBlock(page).getByRole("link", { name: alphaName, exact: true }).click();
  await expect(page).toHaveURL(`${origin}${membersAddress(alpha.id)}`);
  await expect(page.getByRole("heading", { name: alphaName, exact: true })).toBeVisible();
  // The Users table's Projects cell is unchanged (D-10).
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(rowFor(page, shown.email)).toContainText("All projects");
  await expect(rowFor(page, shown.email)).not.toContainText("Member of");
});

test("Administrator without memberships: Member of: no project., and the demotion step says they will see none until added (story 1.12, D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("noneviewer", testInfo), name: "Nia Viewer", role: "administrator" });
  const shown = await accountThroughApi(playwright, origin, { email: emailFor("noneadmin", testInfo), name: "Ned None", role: "administrator" });
  await openDetail(page, origin, admin, shown);
  await expect(projectsBlock(page).locator(":scope > p")).toHaveText([ADMIN_PROJECTS, MEMBER_OF_NONE]);
  await expect(projectsBlock(page).getByRole("link")).toHaveCount(0);
  await changeRole(page).click();
  const demote = step(page, "Make Ned None a standard user?");
  await expect(demote).toContainText("They keep only the projects they are a member of, and invitations they sent stop working.");
  await expect(demote.locator("p").nth(1)).toHaveText("They are not a member of any project, so they will see none until added.");
  await expectAccessible(page);
  await demote.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(changeRole(page)).toBeFocused();
});

test("Standard user: the memberships' text is unchanged and each project name is a link to its members page (story 1.12, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("linkviewer", testInfo), name: "Lin Viewer", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("linked", testInfo), name: "Lou Linked", role: "standard" });
  const [name] = membershipNames(["linked"], testInfo);
  const [project] = await secondServerProjects(playwright, origin, [name]);
  await asSecond(playwright, origin, (api) => api.addMember(project.id, person.email, "editor"));
  await openDetail(page, origin, admin, person);
  await expect(projectsBlock(page).locator(":scope > p")).toHaveText(["Projects:"]);
  await expect(projectsBlock(page).getByRole("listitem")).toHaveText([`${name} — Editor`]);
  const link = projectsBlock(page).getByRole("link", { name, exact: true });
  await expect(link).toHaveAttribute("href", membersAddress(project.id));
  await expectAccessible(page);
  await link.click();
  await expect(page).toHaveURL(`${origin}${membersAddress(project.id)}`);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
});

test("Guard: a change's reply arriving while My account is open moves no focus; the dialog keeps it (story 1.12, deferred entry 1003 (row I7))", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("guards", testInfo), name: "Gus Guards", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("guarded", testInfo), name: "Gil Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  // The rename's reply is fetched first, then held until My account is open, well inside the
  // client's limit for a change.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let answered = false;
  await page.route(renameMatcher, async (route) => {
    const response = await route.fetch();
    await held;
    answered = true;
    await route.fulfill({ response });
  });
  await nameField(page).fill("Gil After");
  await saveName(page).click();
  await openMyAccount(page);
  const myAccount = page.getByRole("dialog", { name: "My account" });
  await expect(myAccount).toBeVisible();
  const focusInDialog = () => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  await expect.poll(focusInDialog, { message: "focus in My account" }).toBe(true);
  release();
  await expect.poll(() => answered, { message: "the held reply answered" }).toBe(true);
  // The reply is drawn beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".user-detail-status")).toHaveText("Name saved.");
  expect(await focusInDialog(), "focus stays in My account").toBe(true);
  expect(await page.evaluate(() => document.activeElement?.classList.contains("user-detail-status") === true), "not on the status line").toBe(false);
  await page.unroute(renameMatcher);
  await page.keyboard.press("Escape");
  await expect(myAccount).toHaveCount(0);
  // The request was dropped: a later render of the detail (typing in Name) does not send focus to
  // the status line.
  await nameField(page).focus();
  await page.keyboard.type("!");
  await expect(nameField(page)).toHaveValue("Gil After!");
  await expect(nameField(page)).toBeFocused();
  await expect(page.locator(".user-detail-status")).not.toBeFocused();
  await expect(detailHeading(page, "Gil After")).toBeVisible();
});

test("Rename: Save name says \"Name saved.\" with focus on the status, the heading follows, and the table shows the new name (supporting criterion 5; D-10, D-15, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("renames", testInfo), name: "Ren Renames", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("renamed", testInfo), name: "Rob Before", role: "standard" });
  const requests = watchAccountRequests(page);
  await openDetail(page, origin, admin, person);
  await nameField(page).fill("Rob After");
  await watchFocusOnAppear(page, "status", "Name saved.");
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  expect(await focusedOnAppear(page, "Name saved."), "focus on the status as it appears").toBe(true);
  await expect(detailHeading(page, "Rob After")).toBeVisible();
  await expect(nameField(page)).toHaveValue("Rob After");
  expect(requests.filter((request) => request === `POST ${RENAME_PATH}`), "one rename").toHaveLength(1);
  await backLink(page).click();
  await expect(rowFor(page, person.email).getByRole("link", { name: "Rob After", exact: true })).toBeVisible();
});

test("Role: Change role asks first, focus on the step's heading; Cancel returns focus to Change role; confirming changes the role chip, both ways (supporting criterion 5; D-15; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("roles", testInfo), name: "Rho Roles", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("roled", testInfo), name: "Ray Roled", role: "standard" });
  await openDetail(page, origin, admin, person);
  const toAdministrator = "Make Ray Roled an administrator?";
  await watchFocusOnAppear(page, "heading", toAdministrator);
  await changeRole(page).click();
  const promote = step(page, toAdministrator);
  await expect(promote).toContainText("They will be able to open every project and manage every person.");
  expect(await focusedOnAppear(page, toAdministrator), "focus on the step's heading as it appears").toBe(true);
  await expect(promote).not.toContainText(SELF_DEMOTION);
  await expectAccessible(page);
  await promote.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(promote).toHaveCount(0);
  await expect(changeRole(page)).toBeFocused();
  await expect(summary(page)).toContainText("Standard user");
  const requests = watchAccountRequests(page);
  await changeRole(page).click();
  await step(page, toAdministrator).getByRole("button", { name: "Make administrator", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Role changed.");
  // The Users read runs again after a change of role, for the administrators' count (D-19).
  await expect.poll(() => requests.filter((request) => request === "GET /api/v1/accounts").length, { message: "the Users read again" }).toBe(1);
  await expect(summary(page)).toContainText("Administrator");
  await expect(summary(page)).not.toContainText("Standard user");
  await expect(step(page, toAdministrator)).toHaveCount(0);
  const toStandard = "Make Ray Roled a standard user?";
  await changeRole(page).click();
  const demote = step(page, toStandard);
  await expect(demote).toContainText("They keep only the projects they are a member of, and invitations they sent stop working.");
  await demote.getByRole("button", { name: "Make standard user", exact: true }).click();
  await expect(summary(page)).toContainText("Standard user");
  await expect(statusLine(page)).toHaveText("Role changed.");
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).role).toBe("standard");
});

test("Deactivate: the step says their records keep their name; confirming shows Deactivated and Reactivate, focus on the status (criterion 7; D-15; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("deactivates", testInfo), name: "Dax Deactivates", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("deactivated", testInfo), name: "Dot Deactivated", role: "standard" });
  await openDetail(page, origin, admin, person);
  const question = "Deactivate Dot Deactivated?";
  await watchFocusOnAppear(page, "heading", question);
  await deactivateButton(page).click();
  const confirm = step(page, question);
  await expect(confirm).toContainText(
    "They can no longer sign in, every session they have ends now, their access tokens are revoked for good, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later.",
  );
  await expect(confirm).toContainText(RECORDS_KEEP_NAME);
  expect(await focusedOnAppear(page, question), "focus on the step's heading as it appears").toBe(true);
  await expectAccessible(page);
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(deactivateButton(page)).toBeFocused();
  await deactivateButton(page).click();
  await watchFocusOnAppear(page, "status", "Deactivated.");
  await step(page, question).getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  expect(await focusedOnAppear(page, "Deactivated."), "focus on the status as it appears").toBe(true);
  await expect(summary(page)).toContainText("Deactivated");
  await expect(reactivateButton(page)).toBeVisible();
  await expect(deactivateButton(page)).toHaveCount(0);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).active).toBe(false);
});

test("Deactivated detail, Reactivate: a deactivated person's detail has Reactivate and no Deactivate; Reactivate acts at once, the chip turns Active with the status text (supporting criterion 5; D-15, D-20)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("reactivates", testInfo), name: "Rex Reactivates", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("reactivated", testInfo), name: "Ria Reactivated", role: "standard" });
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await openDetail(page, origin, admin, person);
  await expect(summary(page)).toContainText("Deactivated");
  await expect(deactivateButton(page)).toHaveCount(0);
  await expect(reactivateButton(page)).toBeVisible();
  // Deactivated: rename and role stay (D-20).
  await expect(saveName(page)).toBeVisible();
  await expect(changeRole(page)).toBeVisible();
  await watchFocusOnAppear(page, "status", "Reactivated. They can sign in with their password.");
  await reactivateButton(page).click();
  await expect(statusLine(page)).toHaveText("Reactivated. They can sign in with their password.");
  expect(await focusedOnAppear(page, "Reactivated. They can sign in with their password."), "focus on the status as it appears").toBe(true);
  await expect(summary(page)).toContainText("Active");
  await expect(summary(page)).not.toContainText("Deactivated");
  await expect(deactivateButton(page)).toBeVisible();
  await expect(reactivateButton(page)).toHaveCount(0);
});

test("Self demotion: on one's own detail, with another administrator, the step adds the self sentence; after confirming the menu loses Administration and the page stays (B1 in part; D-15, D-17, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("selfdemotes", testInfo), name: "Sam Self", role: "administrator" });
  await openDetail(page, origin, self, self);
  await markDocument(page);
  // Deactivating oneself warns too (not confirmed here).
  await deactivateButton(page).click();
  const deactivate = step(page, "Deactivate Sam Self?");
  await expect(deactivate).toContainText("This is your account: you are signed out at once and cannot sign in until another administrator reactivates you.");
  await expect(deactivate).toContainText("You can no longer sign in, every session you have ends now, your access tokens are revoked for good, and invitations you sent stop working. Your name stays on everything you did.");
  await deactivate.getByRole("button", { name: "Cancel", exact: true }).click();
  const question = "Make Sam Self a standard user?";
  await changeRole(page).click();
  const demote = step(page, question);
  await expect(demote).toContainText(SELF_DEMOTION);
  await expect(demote).toContainText("You keep only the projects you are a member of, and invitations you sent stop working.");
  await expect(demote).toContainText("You are not a member of any project, so you will see none until added.");
  await expectAccessible(page);
  await demote.getByRole("button", { name: "Make standard user", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Role changed.");
  await expect(summary(page)).toContainText("Standard user");
  await expect.poll(() => menuOffersAdministration(page), { message: "the menu lost Administration" }).toBe(false);
  await expect(detailHeading(page, self.name)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // No longer an administrator, so what would be refused is held (SCRUM-274).
  await expect(page.locator(".role-lost")).toContainText("You are no longer an administrator.");
  await expect(deactivateButton(page)).toHaveAttribute("aria-disabled", "true");
});

test("Last administrator: with the Users read answering activeAdministrators 1, the administrator's role control and Deactivate are disabled with the reason; unintercepted, enabled (criterion 11; D-19; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("lastadmin", testInfo), name: "Lia Last", role: "administrator" });
  await page.route(usersReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    expect(body.activeAdministrators, "the real server has more than one").toBeGreaterThan(1);
    await route.fulfill({ response, json: { ...body, activeAdministrators: 1 } });
  });
  await openDetail(page, origin, admin, admin);
  for (const control of [changeRole(page), deactivateButton(page)]) {
    await expect(control).toHaveAttribute("aria-disabled", "true");
    const described = await control.getAttribute("aria-describedby");
    expect(described, "described by its reason").toBeTruthy();
    // Until the Users read is back, the reason says that the page is checking.
    const reason = () => page.evaluate((ids) => ids.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "), described);
    await expect.poll(reason).toContain(LAST_ADMINISTRATOR);
  }
  await expect(section(page, "Installation role")).toContainText(LAST_ADMINISTRATOR);
  await expect(section(page, "Account")).toContainText(LAST_ADMINISTRATOR);
  // Each stays focusable, and pressing it does nothing: no step appears, nothing is sent. (Playwright
  // will not click an aria-disabled control, so each is pressed from the keyboard.)
  const requests = watchAccountRequests(page);
  for (const control of [changeRole(page), deactivateButton(page)]) {
    await control.focus();
    await expect(control).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(step(page, "Make Lia Last a standard user?")).toHaveCount(0);
  await expect(step(page, "Deactivate Lia Last?")).toHaveCount(0);
  await expectAccessible(page);
  expect(requests.filter((request) => request.startsWith("POST")), "nothing sent").toEqual([]);
  // Change email and Sign out everywhere are not disabled for the last administrator (D-19 names
  // only the role control and Deactivate): each still asks first (not confirmed here).
  await expect(changeEmail(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(signOutButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await emailField(page).fill(emailFor("lastadminnew", testInfo));
  await changeEmail(page).click();
  const emailStep = step(page, "Change Lia Last's email?");
  await expect(emailStep).toBeVisible();
  await emailStep.getByRole("button", { name: "Cancel", exact: true }).click();
  await signOutButton(page).click();
  const signOutStep = step(page, "Sign Lia Last out everywhere?");
  await expect(signOutStep).toBeVisible();
  await signOutStep.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.unroute(usersReadMatcher);
  await page.reload();
  await expect(detailHeading(page, admin.name)).toBeVisible();
  await expect(changeRole(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(deactivateButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(detail(page).getByText(LAST_ADMINISTRATOR)).toHaveCount(0);
  await changeRole(page).click();
  await expect(step(page, "Make Lia Last a standard user?")).toBeVisible();
});

test("Last administrator, after a change: when the Users read that follows a deactivation answers activeAdministrators 1 for an administrator shown, its controls turn disabled without a reload (D-19)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("countafter", testInfo), name: "Cal Count", role: "administrator" });
  const other = await accountThroughApi(playwright, origin, { email: emailFor("countother", testInfo), name: "Oto Other", role: "administrator" });
  // The first Users read is the real one; every later one answers a count of 1.
  let reads = 0;
  await page.route(usersReadMatcher, async (route) => {
    reads += 1;
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: reads === 1 ? body : { ...body, activeAdministrators: 1 } });
  });
  await openDetail(page, origin, admin, other);
  await expect(deactivateButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await deactivateButton(page).click();
  await step(page, "Deactivate Oto Other?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  await expect.poll(() => reads, { message: "the Users read again" }).toBe(2);
  // Oto is now deactivated, so not the last administrator; reactivated, Oto is an active
  // administrator and the count of 1 disables both controls. Pressed once the read after Deactivate has finished.
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await reactivateButton(page).click();
  await expect(statusLine(page)).toHaveText("Reactivated. They can sign in with their password.");
  await expect(changeRole(page)).toHaveAttribute("aria-disabled", "true");
  await expect(deactivateButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(section(page, "Account")).toContainText(LAST_ADMINISTRATOR);
});

test("One Users read after a deactivation: with the person read again answering before it, Users is not asked for a second time (story 1.19, pull request 39 round 2; D-19)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("onereadadmin", testInfo), name: "Una Once", role: "administrator" });
  const other = await accountThroughApi(playwright, origin, { email: emailFor("onereadother", testInfo), name: "Obi Other", role: "administrator" });
  // The first Users read is the real one, every later one answers a count of 1. The second, asked for
  // by the deactivation, is held until the person read after it is shown: until then the page's entry
  // still says active, which is what deferred row R14 reads Users again for.
  let reads = 0;
  let releaseUsers;
  const usersHeld = new Promise((resolve) => { releaseUsers = resolve; });
  await page.route(usersReadMatcher, async (route) => {
    reads += 1;
    const mine = reads;
    if (mine === 2) await usersHeld;
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: mine === 1 ? body : { ...body, activeAdministrators: 1 } });
  });
  const firstUsers = page.waitForResponse((response) => usersReadMatcher(response.url()));
  await openDetail(page, origin, admin, other);
  await (await firstUsers).finished();
  const requests = watchAccountRequests(page);
  await deactivateButton(page).click();
  const personRead = page.waitForResponse((response) => detailReadMatcher(response.url()));
  await step(page, "Deactivate Obi Other?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  await personRead;
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  const heldUsers = page.waitForResponse((response) => usersReadMatcher(response.url()));
  releaseUsers();
  await (await heldUsers).finished();
  // Reactivated, Obi is an active administrator again: the controls turn disabled once the Users read
  // that follows is applied, so by then every read the deactivation could cause has been sent.
  await reactivateButton(page).click();
  await expect(statusLine(page)).toHaveText("Reactivated. They can sign in with their password.");
  await expect(deactivateButton(page)).toHaveAttribute("aria-disabled", "true");
  expect(requests, "one Users read after each change").toEqual([
    `POST ${DEACTIVATE_PATH}`, "GET /api/v1/accounts", `GET ${DETAIL_PATH}`, "POST /api/v1/accounts/reactivate", "GET /api/v1/accounts",
  ]);
});

test("R14 after a change made here: with the person's role changed elsewhere before the read after a deactivation answers, Users is read once more (story 1.19, pull request 39 round 2; D-19)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("askagainadmin", testInfo), name: "Ana Again", role: "administrator" });
  const other = await accountThroughApi(playwright, origin, { email: emailFor("askagainother", testInfo), name: "Ott Again", role: "administrator" });
  const firstUsers = page.waitForResponse((response) => usersReadMatcher(response.url()));
  await openDetail(page, origin, admin, other);
  await (await firstUsers).finished();
  let releasePerson;
  const personHeld = new Promise((resolve) => { releasePerson = resolve; });
  await page.route(detailReadMatcher, async (route) => {
    await personHeld;
    await route.continue();
  });
  const requests = watchAccountRequests(page);
  const usersReads = () => requests.filter((request) => request === "GET /api/v1/accounts").length;
  await deactivateButton(page).click();
  const usersRead = page.waitForResponse((response) => usersReadMatcher(response.url()));
  await step(page, "Deactivate Ott Again?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  await (await usersRead).finished();
  expect(usersReads(), "the read the deactivation asked for").toBe(1);
  // The Users read that just answered cannot know of this later change.
  await asSecond(playwright, origin, (api) => api.setRole(other.email, "standard"));
  releasePerson();
  await expect(summary(page)).toContainText("Standard user");
  await expect.poll(usersReads, { message: "Users read once more" }).toBe(2);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("R14: a person made administrator elsewhere, read in place while the Users read still says standard with activeAdministrators 1, has the Users read run again, so their controls are enabled (story 1.11, spec 5, deferred row R14; D-19)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("r14admin", testInfo), name: "Ada R-Fourteen", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("r14person", testInfo), name: "Per Promoted", role: "standard" });
  // The first Users read answers a count of 1 (as if the page's read were older than the promotion);
  // every later one is the real server's. The second is held, to see the controls while it is under
  // way: the older count is not applied to a person it disagrees with.
  let reads = 0;
  let releaseUsers;
  const usersHeld = new Promise((resolve) => { releaseUsers = resolve; });
  await page.route(usersReadMatcher, async (route) => {
    reads += 1;
    const mine = reads;
    if (mine === 2) await usersHeld;
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: mine === 1 ? { ...body, activeAdministrators: 1 } : body });
  });
  await openDetail(page, origin, admin, person);
  await expect.poll(() => reads, { message: "the page's first Users read" }).toBe(1);
  await expect(summary(page)).toContainText("Standard user");
  // Promoted elsewhere, and renamed, so the page's next save is stale and Read again reads them.
  await asSecond(playwright, origin, async (api) => {
    await api.setRole(person.email, "administrator");
    await api.rename(person.email, "Per Promoted-Renamed");
  });
  const requests = watchAccountRequests(page);
  await nameField(page).fill("Per Typed");
  await saveName(page).click();
  await section(page, "Name").getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Per Promoted-Renamed")).toBeVisible();
  await expect(summary(page)).toContainText("Administrator");
  // The installed person's role differs from the Users read's entry: Users is read again.
  await expect.poll(() => {
    const read = requests.lastIndexOf(`GET ${DETAIL_PATH}`);
    return read >= 0 && requests.indexOf("GET /api/v1/accounts", read) > read;
  }, { message: "the Users read again after the person was read" }).toBe(true);
  await expect.poll(() => reads, { message: "a second Users read" }).toBe(2);
  // While it is held: enabled, no reason shown.
  await expect(changeRole(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(deactivateButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(detail(page).getByText(LAST_ADMINISTRATOR)).toHaveCount(0);
  releaseUsers();
  await page.waitForLoadState("networkidle");
  await expect(changeRole(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(deactivateButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(detail(page).getByText(LAST_ADMINISTRATOR)).toHaveCount(0);
  // A Users read still under way at the end is not answered after the page closes.
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("R13: a sign out everywhere refused by the server (account_not_found, intercepted) shows its \"Not saved: …\" line under Sessions with focus on it, sent once (story 1.11, spec 5, deferred row R13; D-17, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("r13admin", testInfo), name: "Ada R-Thirteen", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("r13person", testInfo), name: "Ros Refused", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route((url) => new URL(url).pathname === SIGN_OUT_PATH, (route) => route.fulfill({
    status: 404, contentType: "application/json", json: { error: { code: "account_not_found", message: NOT_FOUND } },
  }));
  const posts = watchPosts(page, SIGN_OUT_PATH);
  await signOutButton(page).click();
  await step(page, "Sign Ros Refused out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  const line = section(page, "Sessions").getByRole("alert");
  await expect(line).toHaveText(`Not saved: ${NOT_FOUND}`);
  await expect(line).toBeFocused();
  await expect(statusLine(page)).toHaveText("");
  await page.waitForLoadState("networkidle");
  expect(posts, "sent once, not again").toHaveLength(1);
});

test("R12, landed: a rename that reaches the server with its reply lost shows the no-answer line until the read after it answers with the new version; then the line is cleared and the new name shown (story 1.11, spec 5, deferred row R12 as ruled; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("r12landed", testInfo), name: "Lan Landed", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("r12landedtarget", testInfo), name: "Lea Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  // The rename reaches the server, then its reply is dropped; the read after it is held until the
  // line has been seen.
  await page.route(renameMatcher, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  let releaseRead;
  const readHeld = new Promise((resolve) => { releaseRead = resolve; });
  await page.route(detailReadMatcher, async (route) => {
    await readHeld;
    await route.continue();
  });
  await nameField(page).fill("Lea After");
  await saveName(page).click();
  const nameSection = section(page, "Name");
  await expect(nameSection.getByRole("alert")).toHaveText(NO_ANSWER);
  releaseRead();
  await expect(detailHeading(page, "Lea After")).toBeVisible();
  await expect(nameSection.getByRole("alert")).toHaveCount(0);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(nameField(page)).toHaveValue("Lea After");
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).name).toBe("Lea After");
});

test("R12, landed, focus: an email change that reaches the server with its reply lost shows the no-answer line with focus; once the read answers with the new version the line is cleared and focus moves to Email, as Read again moves it (story 1.11, spec 5, deferred row R12 as ruled; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("r12focus", testInfo), name: "Foc Focus", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("r12focustarget", testInfo), name: "Fay Focus", role: "standard" });
  const newEmail = emailFor("r12focusnew", testInfo);
  await openDetail(page, origin, admin, person);
  await page.route((url) => new URL(url).pathname === EMAIL_PATH, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  let releaseRead;
  const readHeld = new Promise((resolve) => { releaseRead = resolve; });
  await page.route(detailReadMatcher, async (route) => {
    await readHeld;
    await route.continue();
  });
  await emailField(page).fill(newEmail);
  await changeEmail(page).click();
  await step(page, "Change Fay Focus's email?").getByRole("button", { name: "Change email", exact: true }).click();
  const line = section(page, "Email").getByRole("alert");
  await expect(line).toHaveText(NO_ANSWER);
  await expect(line).toBeFocused();
  releaseRead();
  await expect(summary(page)).toContainText(newEmail);
  await expect(section(page, "Email").getByRole("alert")).toHaveCount(0);
  await expect(emailField(page)).toBeFocused();
});

test("R12, not landed: a rename that never reaches the server keeps the no-answer line after the read answers with the same version (story 1.11, spec 5, deferred row R12 as ruled; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("r12lost", testInfo), name: "Los Lost", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("r12losttarget", testInfo), name: "Lia Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(renameMatcher, (route) => route.abort("connectionreset"));
  const requests = watchAccountRequests(page);
  await nameField(page).fill("Lia After");
  await saveName(page).click();
  const line = section(page, "Name").getByRole("alert");
  await expect(line).toHaveText(NO_ANSWER);
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveText(NO_ANSWER);
  await expect(detailHeading(page, "Lia Before")).toBeVisible();
});

test("Demoted mid-edit: B types a name, is demoted through the routes, presses Save name: \"Not saved: access changed.\", the name kept, exactly one rename request, and the menu loses Administration (criteria 12, 13; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const b = await accountThroughApi(playwright, origin, { email: emailFor("midedit", testInfo), name: "Bea Mid-Edit", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("midedittarget", testInfo), name: "Tad Target", role: "standard" });
  await openDetail(page, origin, b, person);
  await nameField(page).fill("Tad Typed");
  await asSecond(playwright, origin, (api) => api.setRole(b.email, "standard"));
  const requests = watchAccountRequests(page);
  await saveName(page).click();
  await expect(section(page, "Name").getByRole("alert")).toHaveText(ACCESS_CHANGED);
  await expect(nameField(page)).toHaveValue("Tad Typed");
  await expect.poll(() => menuOffersAdministration(page), { message: "the menu lost Administration" }).toBe(false);
  await page.waitForLoadState("networkidle");
  expect(requests.filter((request) => request === `POST ${RENAME_PATH}`), "exactly one rename request").toHaveLength(1);
  await expect(nameField(page)).toHaveValue("Tad Typed");
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).name).toBe(person.name);
});

test("Stale: the person renamed themselves after the read; Save name says \"Not saved: …\" with Read again, the typed name kept; Read again reads the person and a second Save saves (D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("stale", testInfo), name: "Sol Stale", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("staletarget", testInfo), name: "Ned Named", role: "standard" });
  await openDetail(page, origin, admin, person);
  await renameThemselves(playwright, origin, person, "Ned Self-Named");
  await nameField(page).fill("Ned Admin-Named");
  const requests = watchAccountRequests(page);
  await saveName(page).click();
  const nameSection = section(page, "Name");
  await expect(nameSection.getByRole("alert")).toHaveText(STALE);
  await expect(nameField(page)).toHaveValue("Ned Admin-Named");
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Ned Self-Named")).toBeVisible();
  await expect(nameField(page)).toHaveValue("Ned Admin-Named");
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  await expect(detailHeading(page, "Ned Admin-Named")).toBeVisible();
  const relevant = requests.filter((request) => request === `POST ${RENAME_PATH}` || request === `GET ${DETAIL_PATH}`);
  expect(relevant, "save once, read again, save once: the refusal was not retried").toEqual([`POST ${RENAME_PATH}`, `GET ${DETAIL_PATH}`, `POST ${RENAME_PATH}`]);
});

test("No answer: a rename whose answer hangs up shows the no-answer line, the detail is read again before a second send, and the typed name stays (D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("noanswer", testInfo), name: "Noa No-Answer", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("noanswertarget", testInfo), name: "Nia Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(renameMatcher, (route) => route.abort("connectionreset"));
  const requests = watchAccountRequests(page);
  await nameField(page).fill("Nia After");
  await saveName(page).click();
  await expect(section(page, "Name").getByRole("alert")).toHaveText(NO_ANSWER);
  await expect(nameField(page)).toHaveValue("Nia After");
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  // Pressed only once that read has finished: a press while it is under way is held back (aria-busy).
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(renameMatcher);
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  const firstRename = requests.indexOf(`POST ${RENAME_PATH}`);
  const secondRename = requests.indexOf(`POST ${RENAME_PATH}`, firstRename + 1);
  const reread = requests.indexOf(`GET ${DETAIL_PATH}`, firstRename + 1);
  expect(firstRename, "the first rename").toBeGreaterThanOrEqual(0);
  expect(reread, "a detail read after the first rename").toBeGreaterThan(firstRename);
  expect(secondRename, "the second rename after the read").toBeGreaterThan(reread);
});

test("Unknown id: /administration/users/nobody shows account_not_found's message and Back to Users (D-1, D-2; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("unknown", testInfo), name: "Uma Unknown", role: "administrator" });
  await openAt(page, origin, admin, `${USERS_PATH}/nobody`);
  await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible();
  await expect(backLink(page)).toHaveAttribute("href", USERS_PATH);
  await expect(section(page, "Name")).toHaveCount(0);
  await expect(page).toHaveURL(`${origin}${USERS_PATH}/nobody`);
  await expectAccessible(page);
});

test("Read fails: an aborted detail read shows its failure line with Try again, which reads again and shows the person (D-2, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("detailfails", testInfo), name: "Fen Fails", role: "administrator" });
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  await openAt(page, origin, admin, detailPath(admin));
  const failure = page.getByRole("alert").filter({ hasText: DETAIL_FAILED });
  await expect(failure).toHaveText(`${DETAIL_FAILED}Try again`);
  await page.unroute(detailReadMatcher);
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(detailHeading(page, admin.name)).toBeVisible();
  await expect(detailHeading(page, admin.name)).toBeFocused();
});

test("No answer, then the read fails: the no-answer line stays, and the next press reads the person instead of sending; after that read answers, the line says it was read first, and a press sends (D-18; whole-story review, ruling 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("noanswerread", testInfo), name: "Nol No-Read", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("noanswerreadtarget", testInfo), name: "Ned Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(renameMatcher, (route) => route.abort("connectionreset"));
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  const requests = watchAccountRequests(page);
  await nameField(page).fill("Ned After");
  await saveName(page).click();
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  await expect(section(page, "Name").getByRole("alert")).toHaveText(NO_ANSWER);
  // Pressed only once the automatic read has failed and finished: a press while it is under way is
  // held back (pull request 21, round 1, finding 7).
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(renameMatcher);
  // This press reads, and sends nothing.
  const before = requests.length;
  await saveName(page).click();
  await expect.poll(() => requests.slice(before).includes(`GET ${DETAIL_PATH}`), { message: "the press read the person" }).toBe(true);
  await page.waitForLoadState("networkidle");
  expect(requests.slice(before), "no rename sent while the person is unread").not.toContain(`POST ${RENAME_PATH}`);
  await expect(nameField(page)).toHaveValue("Ned After");
  await page.unroute(detailReadMatcher);
  await saveName(page).click();
  await expect.poll(() => requests.slice(before).includes(`GET ${DETAIL_PATH}`) && requests.filter((r) => r === `GET ${DETAIL_PATH}`).length >= 3, { message: "a read that answers" }).toBe(true);
  // That press sent nothing either, and says so (whole-story review, ruling 1).
  await expect(section(page, "Name").getByRole("alert")).toHaveText(READ_FIRST);
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  expect(requests.filter((request) => request === `POST ${RENAME_PATH}`), "the first rename and the last").toHaveLength(2);
});

test("No answer, then the read fails, then a step: Deactivate's Confirm reads the person first, keeps the step open and says so, sending nothing; a second Confirm sends exactly one (whole-story review, ruling 1; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("stepread", testInfo), name: "Ste Step-Read", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("stepreadtarget", testInfo), name: "Sta Step", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(renameMatcher, (route) => route.abort("connectionreset"));
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  const requests = watchAccountRequests(page);
  await nameField(page).fill("Sta Renamed");
  await saveName(page).click();
  await expect(section(page, "Name").getByRole("alert")).toHaveText(NO_ANSWER);
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  // The automatic read has failed and finished: the person is still unread.
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(renameMatcher);
  await page.unroute(detailReadMatcher);
  const posts = watchPosts(page, DEACTIVATE_PATH);
  await deactivateButton(page).click();
  const confirm = step(page, "Deactivate Sta Step?");
  await expect(confirm).toBeVisible();
  const before = requests.length;
  await confirm.getByRole("button", { name: "Deactivate", exact: true }).click();
  const line = section(page, "Account").getByRole("alert");
  await expect(line).toHaveText(READ_FIRST);
  await expect(confirm).toBeVisible();
  expect(requests.slice(before), "the Confirm read the person").toContain(`GET ${DETAIL_PATH}`);
  await page.waitForLoadState("networkidle");
  expect(posts, "no deactivation sent while the person was unread").toHaveLength(0);
  await confirm.getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  await page.waitForLoadState("networkidle");
  expect(posts, "exactly one deactivation").toHaveLength(1);
});

test("Email: with the person signed in elsewhere, Change email asks first (focus on the step's heading; Cancel returns focus), confirming says the email changed with focus on the status, the detail and Users are read again, and the other browser's next action shows the session-ended dialog, where the new email signs in (criterion 6 in part; D-11, D-12, D-15, D-18; axe)", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("emails", testInfo), name: "Ema Emails", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("emailed", testInfo), name: "Eve Emailed", role: "standard" });
  const newEmail = emailFor("emailednew", testInfo);
  const elsewhere = await signedInElsewhere(browser, origin, person);
  try {
    await openDetail(page, origin, admin, person);
    await expect(emailField(page)).toHaveValue(person.email);
    await expect(section(page, "Sessions")).toBeVisible();
    await emailField(page).fill(newEmail);
    const question = "Change Eve Emailed's email?";
    await watchFocusOnAppear(page, "heading", question);
    await changeEmail(page).click();
    const confirm = step(page, question);
    await expect(confirm).toContainText(EMAIL_STEP);
    await expect(confirm).not.toContainText(SELF_SIGNED_OUT);
    expect(await focusedOnAppear(page, question), "focus on the step's heading as it appears").toBe(true);
    await expectAccessible(page);
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(changeEmail(page)).toBeFocused();
    await expect(emailField(page)).toHaveValue(newEmail);
    const posts = watchPosts(page, EMAIL_PATH);
    const requests = watchAccountRequests(page);
    await changeEmail(page).click();
    await watchFocusOnAppear(page, "status", EMAIL_CHANGED);
    await step(page, question).getByRole("button", { name: "Change email", exact: true }).click();
    await expect(statusLine(page)).toHaveText(EMAIL_CHANGED);
    expect(await focusedOnAppear(page, EMAIL_CHANGED), "focus on the status as it appears").toBe(true);
    await expect(summary(page)).toContainText(newEmail);
    // One change, carrying the version read (D-12); then the detail and the Users read again.
    expect(posts, "one email change").toHaveLength(1);
    expect(posts[0].email).toBe(newEmail);
    expect(typeof posts[0].version, "the version read").toBe("number");
    await expect.poll(() => {
      const sent = requests.indexOf(`POST ${EMAIL_PATH}`);
      return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
    }, { message: "the detail and the Users read again after the change" }).toBe(true);
    expect((await asSecond(playwright, origin, (api) => api.entry(newEmail))).id).toBe(person.id);
    // The other browser's session has ended: its next action shows the dialog; the new email signs in.
    await openMyAccount(elsewhere.page);
    await expect(endedDialog(elsewhere.page)).toBeVisible();
    await signInFromDialog(elsewhere.page, newEmail, person.name);
  } finally {
    await elsewhere.close();
  }
});

test("Email taken, Email invited: another account's email and a waiting invitation's email are each refused on the Email field with \"Not saved: …\", the entry kept, each sent once and not retried (supporting criterion 10; D-11, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("taken", testInfo), name: "Tak Taken", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("takentarget", testInfo), name: "Tia Target", role: "standard" });
  const holder = await accountThroughApi(playwright, origin, { email: emailFor("takenholder", testInfo), name: "Hal Holder", role: "standard" });
  const invited = emailFor("takeninvited", testInfo);
  await asSecond(playwright, origin, (api) => api.invite({ email: invited, name: "Ina Invited", role: "standard" }));
  await openDetail(page, origin, admin, person);
  const posts = watchPosts(page, EMAIL_PATH);
  const question = "Change Tia Target's email?";
  const emailSection = section(page, "Email");
  for (const [typed, line] of [[holder.email, EMAIL_TAKEN], [invited, EMAIL_INVITED]]) {
    await emailField(page).fill(typed);
    await changeEmail(page).click();
    await step(page, question).getByRole("button", { name: "Change email", exact: true }).click();
    const alert = emailSection.getByRole("alert");
    await expect(alert).toHaveText(line);
    await expect(alert).toBeFocused();
    await expect(emailField(page)).toHaveValue(typed);
    // On the field: marked invalid and described by the line.
    await expect(emailField(page)).toHaveAttribute("aria-invalid", "true");
    const described = await emailField(page).getAttribute("aria-describedby");
    const description = await page.evaluate((ids) => ids.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "), described ?? "");
    expect(description).toContain(line);
  }
  // Edited, the field is no longer marked invalid; the line stays until the next press.
  await emailField(page).fill(emailFor("takenedited", testInfo));
  await expect(emailField(page)).not.toHaveAttribute("aria-invalid", "true");
  await expect(emailSection.getByRole("alert")).toHaveText(EMAIL_INVITED);
  await page.waitForLoadState("networkidle");
  expect(posts.map((body) => body.email), "each sent once, not retried").toEqual([holder.email, invited]);
  await expect(summary(page)).toContainText(person.email);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).id).toBe(person.id);
});

test("Email unchanged: the same email in another case and with spaces says \"That is already their email. Nothing was sent.\" with no step and no request; put back while the step is open, confirming sends nothing either (D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("unchanged", testInfo), name: "Una Unchanged", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("unchangedtarget", testInfo), name: "Uri Same", role: "standard" });
  await openDetail(page, origin, admin, person);
  const requests = watchAccountRequests(page);
  await emailField(page).fill(`  ${person.email.toUpperCase()} `);
  await changeEmail(page).click();
  // A status, not an alert (SCRUM-308): the region is there before its text, so that it is announced.
  await expect(section(page, "Email").getByRole("status")).toHaveText(EMAIL_UNCHANGED);
  await expect(section(page, "Email").getByRole("alert")).toHaveCount(0);
  await expect(step(page, "Change Uri Same's email?")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(requests.filter((request) => request.startsWith("POST")), "nothing sent").toEqual([]);
  await emailField(page).fill(emailFor("unchangedother", testInfo));
  await changeEmail(page).click();
  const confirm = step(page, "Change Uri Same's email?");
  await expect(confirm).toBeVisible();
  await emailField(page).fill(person.email);
  await confirm.getByRole("button", { name: "Change email", exact: true }).click();
  const notice = section(page, "Email").getByRole("status");
  await expect(notice).toHaveText(EMAIL_UNCHANGED);
  await expect(notice).toBeFocused();
  await page.waitForLoadState("networkidle");
  expect(requests.filter((request) => request.startsWith("POST")), "still nothing sent").toEqual([]);
});

test("Deactivated email: a deactivated person's detail has Email and no Sessions; the step is the deactivated one, and confirming says \"Email changed.\" (D-15, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("deactemail", testInfo), name: "Dea Emails", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("deactemailtarget", testInfo), name: "Dov Dormant", role: "standard" });
  const newEmail = emailFor("deactemailnew", testInfo);
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await openDetail(page, origin, admin, person);
  await expect(summary(page)).toContainText("Deactivated");
  await expect(section(page, "Email")).toBeVisible();
  await expect(section(page, "Sessions")).toHaveCount(0);
  await expect(detail(page).getByRole("button", { name: "Sign out everywhere" })).toHaveCount(0);
  await emailField(page).fill(newEmail);
  const question = "Change Dov Dormant's email?";
  await changeEmail(page).click();
  const confirm = step(page, question);
  await expect(confirm).toContainText("When they are reactivated they sign in with the new email.");
  await expect(confirm).not.toContainText("Every session");
  await expect(confirm, "nor of tokens").not.toContainText("access tokens");
  await expectAccessible(page);
  await confirm.getByRole("button", { name: "Change email", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Email changed.");
  await expect(summary(page)).toContainText(newEmail);
  const stored = await asSecond(playwright, origin, (api) => api.entry(newEmail));
  expect(stored.active).toBe(false);
});

test("Sign out: with the person signed in elsewhere, Sign out everywhere asks first (focus on the step's heading; Cancel returns focus), confirming says \"Signed out everywhere.\" with focus on the status, sends no version, and the other browser's next action shows the session-ended dialog (criterion 5; D-15, D-16; axe)", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("signsout", testInfo), name: "Sig Signs-Out", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("signedout", testInfo), name: "Sol Signed-Out", role: "standard" });
  const elsewhere = await signedInElsewhere(browser, origin, person);
  try {
    await openDetail(page, origin, admin, person);
    const question = "Sign Sol Signed-Out out everywhere?";
    await watchFocusOnAppear(page, "heading", question);
    await signOutButton(page).click();
    const confirm = step(page, question);
    await expect(confirm).toContainText("Every session they have ends now. Their password and two-step verification are unchanged. Their access tokens keep working; revoke them under Access tokens.");
    await expect(confirm).not.toContainText(SELF_SIGNED_OUT);
    expect(await focusedOnAppear(page, question), "focus on the step's heading as it appears").toBe(true);
    await expectAccessible(page);
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(signOutButton(page)).toBeFocused();
    const posts = watchPosts(page, SIGN_OUT_PATH);
    const requests = watchAccountRequests(page);
    await signOutButton(page).click();
    await watchFocusOnAppear(page, "status", SIGNED_OUT);
    await step(page, question).getByRole("button", { name: "Sign out everywhere", exact: true }).click();
    await expect(statusLine(page)).toHaveText(SIGNED_OUT);
    expect(await focusedOnAppear(page, SIGNED_OUT), "focus on the status as it appears").toBe(true);
    expect(posts, "one sign out everywhere").toHaveLength(1);
    expect(posts[0], "no version (D-16)").toEqual({ accountId: expect.any(String), userId: person.id });
    await expect.poll(() => {
      const sent = requests.indexOf(`POST ${SIGN_OUT_PATH}`);
      return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
    }, { message: "the detail and the Users read again after the change" }).toBe(true);
    await expect(summary(page)).toContainText("Active");
    await openMyAccount(elsewhere.page);
    await expect(endedDialog(elsewhere.page)).toBeVisible();
  } finally {
    await elsewhere.close();
  }
});

test("Hidden characters: a name with one is not sent; the Name field's line says to remove it until the name is edited (SCRUM-287; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("hidden", testInfo), name: "Hid Name-Checker", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("hiddentarget", testInfo), name: "Hana Hidden", role: "standard" });
  await openDetail(page, origin, admin, person);
  const sent = watchPosts(page, RENAME_PATH);
  await nameField(page).fill("Hana\u200BHidden");
  await saveName(page).click();
  const line = section(page, "Name").getByRole("alert");
  await expect(line).toHaveText("Remove the hidden characters from this name.");
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).toHaveAccessibleDescription("Remove the hidden characters from this name.");
  await expectAccessible(page);
  await nameField(page).fill("Hana Shown");
  await expect(nameField(page)).not.toHaveAttribute("aria-invalid", "true");
  expect(sent).toHaveLength(0);
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
});

test("Self: on one's own detail both steps add the self sentence; confirming Sign out everywhere shows the session-ended dialog; signed in again, confirming an email change shows it again and the new email signs in (B1; D-15, D-18; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("selfemail", testInfo), name: "Sel Self", role: "administrator" });
  const newEmail = emailFor("selfemailnew", testInfo);
  await openDetail(page, origin, self, self);
  await markDocument(page);
  // One's own detail speaks of you (SCRUM-296, SCRUM-308). The status is in the page before it says anything.
  const emailStatus = section(page, "Email").getByRole("status");
  await expect(emailStatus).toHaveText("");
  await emailField(page).fill(self.email.toUpperCase());
  await changeEmail(page).click();
  await expect(emailStatus).toHaveText("That is already your email. Nothing was sent.");
  await emailField(page).fill(newEmail);
  await changeEmail(page).click();
  const emailStep = step(page, "Change Sel Self's email?");
  await expect(emailStep).toContainText("Every session you have ends now, and from now on you sign in with the new email. Your access tokens keep working; revoke them under Access tokens.");
  await expect(emailStep).toContainText(SELF_SIGNED_OUT);
  await expectAccessible(page);
  await emailStep.getByRole("button", { name: "Cancel", exact: true }).click();
  await signOutButton(page).click();
  const signOutStep = step(page, "Sign Sel Self out everywhere?");
  await expect(signOutStep).toContainText(SELF_SIGNED_OUT);
  await expect(signOutStep).toContainText("Every session you have ends now. Your password and two-step verification are unchanged. Your access tokens keep working; revoke them under Access tokens.");
  await expectAccessible(page);
  await signOutStep.getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await signInFromDialog(page, self.email, self.name);
  await expect(detailHeading(page, self.name)).toBeVisible();
  await emailField(page).fill(newEmail);
  await changeEmail(page).click();
  await step(page, "Change Sel Self's email?").getByRole("button", { name: "Change email", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expect(page.locator(".user-detail-status")).toHaveText("Email changed. Your sessions have ended.");
  await signInFromDialog(page, newEmail, self.name);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Self deactivation: deactivating one's own account shows the session-ended dialog, reading neither Users nor the person after the change (whole-story review, ruling 3; D-15)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("selfdeact", testInfo), name: "Sed Self-Deactivates", role: "administrator" });
  await openDetail(page, origin, self, self);
  // SECOND is another active administrator, so Deactivate is enabled (D-19).
  await expect(deactivateButton(page)).not.toHaveAttribute("aria-disabled", "true");
  const requests = watchAccountRequests(page);
  await deactivateButton(page).click();
  await step(page, "Deactivate Sed Self-Deactivates?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  const sent = requests.indexOf(`POST ${DEACTIVATE_PATH}`);
  expect(sent, "the deactivation").toBeGreaterThanOrEqual(0);
  expect(requests.slice(sent + 1), "no read on the ended session").toEqual([]);
  await expect(endedDialog(page)).toHaveCount(1);
  expect((await asSecond(playwright, origin, (api) => api.entry(self.email))).active).toBe(false);
});

for (const kind of ["signOut", "deactivate"]) {
  const what = kind === "signOut" ? "sign out everywhere" : "deactivation";
  test(`No answer on oneself, ${what}: a change that landed with its answer lost brings one session-ended dialog, and neither Users nor the person is read after it (whole-story review, rulings 3 and 6b; D-18)`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    const self = await accountThroughApi(playwright, origin, { email: emailFor(`selfnoanswer${kind.toLowerCase()}`, testInfo), name: "Sno Self", role: "administrator" });
    await openDetail(page, origin, self, self);
    const path = kind === "signOut" ? SIGN_OUT_PATH : DEACTIVATE_PATH;
    const matcher = (url) => new URL(url).pathname === path;
    // The change reaches the server and lands; its answer is lost on the way back.
    await page.route(matcher, async (route) => {
      await route.fetch();
      await route.abort("connectionreset");
    });
    const requests = watchAccountRequests(page);
    if (kind === "signOut") {
      await signOutButton(page).click();
      await step(page, "Sign Sno Self out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
    } else {
      await deactivateButton(page).click();
      await step(page, "Deactivate Sno Self?").getByRole("button", { name: "Deactivate", exact: true }).click();
    }
    await expect(endedDialog(page)).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.unroute(matcher);
    const sent = requests.indexOf(`POST ${path}`);
    expect(sent, "the change").toBeGreaterThanOrEqual(0);
    expect(requests.slice(sent + 1), "no Users or detail read on the ended session").toEqual([]);
    await expect(endedDialog(page)).toHaveCount(1);
  });
}

test("No answer on another person, sign out everywhere: the line goes to the Sessions section with focus on it, and the person and Users are read again (whole-story review, ruling 6c; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("othernoanswer", testInfo), name: "Ono Other", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("othernoanswertarget", testInfo), name: "Ota Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route((url) => new URL(url).pathname === SIGN_OUT_PATH, (route) => route.abort("connectionreset"));
  const requests = watchAccountRequests(page);
  await signOutButton(page).click();
  await step(page, "Sign Ota Target out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  const line = section(page, "Sessions").getByRole("alert");
  await expect(line).toHaveText(NO_ANSWER);
  await expect(line).toBeFocused();
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${SIGN_OUT_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
  }, { message: "the person and Users read again after no answer" }).toBe(true);
  // The read has finished, and focus is still on the line. (Whether the line should then go is open:
  // deferred-work.md, review finding 10.)
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toBeFocused();
});

test("No answer on another person, email change: the line goes to the Email section with focus on it, the typed email kept, and the person and Users are read again (whole-story review, ruling 6c; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("emailnoanswer", testInfo), name: "Eno Email", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("emailnoanswertarget", testInfo), name: "Eta Target", role: "standard" });
  const typed = emailFor("emailnoanswernew", testInfo);
  await openDetail(page, origin, admin, person);
  await page.route((url) => new URL(url).pathname === EMAIL_PATH, (route) => route.abort("connectionreset"));
  const requests = watchAccountRequests(page);
  await emailField(page).fill(typed);
  await changeEmail(page).click();
  await step(page, "Change Eta Target's email?").getByRole("button", { name: "Change email", exact: true }).click();
  const line = section(page, "Email").getByRole("alert");
  await expect(line).toHaveText(NO_ANSWER);
  await expect(line).toBeFocused();
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${EMAIL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
  }, { message: "the person and Users read again after no answer" }).toBe(true);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toBeFocused();
  await expect(emailField(page)).toHaveValue(typed);
});

test("Stale email change, Read again: the person renamed themselves after the read; Change email is refused \"Not saved: …\" with Read again, which reads the person keeping the typed email, focus on Email; then the change is made (whole-story review, ruling 6d; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("staleemail", testInfo), name: "Ste Stale-Email", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("staleemailtarget", testInfo), name: "Sem Before", role: "standard" });
  const typed = emailFor("staleemailnew", testInfo);
  await openDetail(page, origin, admin, person);
  await renameThemselves(playwright, origin, person, "Sem Self-Named");
  await emailField(page).fill(typed);
  await changeEmail(page).click();
  await step(page, "Change Sem Before's email?").getByRole("button", { name: "Change email", exact: true }).click();
  const emailSection = section(page, "Email");
  await expect(emailSection.getByRole("alert")).toHaveText(STALE);
  await expect(emailField(page)).toHaveValue(typed);
  await emailSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Sem Self-Named")).toBeVisible();
  await expect(emailField(page)).toHaveValue(typed);
  await expect(emailField(page)).toBeFocused();
  await expect(emailSection.getByRole("alert")).toHaveCount(0);
  await changeEmail(page).click();
  await step(page, "Change Sem Self-Named's email?").getByRole("button", { name: "Change email", exact: true }).click();
  await expect(statusLine(page)).toHaveText(EMAIL_CHANGED);
  await expect(summary(page)).toContainText(typed);
});

test("Refused name: an empty or too long name is not sent; the Name field, marked invalid, focused and described by its line until edited, says why (whole-story review, ruling 9; D-18; SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("badname", testInfo), name: "Bad Name-Checker", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("badnametarget", testInfo), name: "Bea Named", role: "standard" });
  await openDetail(page, origin, admin, person);
  const requests = watchAccountRequests(page);
  await nameField(page).fill("x".repeat(81));
  await saveName(page).click();
  await expect(section(page, "Name").getByRole("alert")).toHaveText(BAD_NAME);
  await expect(nameField(page)).toBeFocused();
  await nameField(page).fill("   ");
  await saveName(page).click();
  const line = section(page, "Name").getByRole("alert");
  await expect(line).toHaveText(BAD_NAME);
  await expect(nameField(page)).toBeFocused();
  const message = await line.textContent();
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  const described = await nameField(page).getAttribute("aria-describedby");
  const description = await page.evaluate((ids) => ids.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "), described ?? "");
  expect(description).toContain(message);
  await nameField(page).fill("Bea Renamed");
  await expect(nameField(page)).not.toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).not.toHaveAttribute("aria-describedby", /.+/);
  await page.waitForLoadState("networkidle");
  expect(requests.filter((request) => request.startsWith("POST")), "nothing sent").toEqual([]);
});

test("Read again after the session-ended dialog: signed in again as the same account, the detail reads the person again, so a rename made meanwhile shows and Save name saves (whole-story review, ruling 6a; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("selfreread", testInfo), name: "Sre Before", role: "administrator" });
  await openDetail(page, origin, self, self);
  await markDocument(page);
  await signOutButton(page).click();
  await step(page, "Sign Sre Before out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  // Renamed by another administrator while the dialog is up: the version the page holds is now old.
  await asSecond(playwright, origin, (api) => api.rename(self.email, "Sre Renamed"));
  const requests = watchAccountRequests(page);
  await signInFromDialog(page, self.email, "Sre Renamed");
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  await expect(detailHeading(page, "Sre Renamed")).toBeVisible();
  await expect(summary(page)).toContainText(self.email);
  await nameField(page).fill("Sre Final");
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("No answer on a deactivation that landed, the read failing, then Sign out everywhere: Confirm reads the person first, finds them deactivated, closes the step and shows the line under Account with focus there; nothing more is sent (whole-story review, ruling 1; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("landedread", testInfo), name: "Lan Landed", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("landedreadtarget", testInfo), name: "Lra Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  const deactivateMatcher = (url) => new URL(url).pathname === DEACTIVATE_PATH;
  // The deactivation lands; its answer is lost, and the read after it fails.
  await page.route(deactivateMatcher, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  const requests = watchAccountRequests(page);
  await deactivateButton(page).click();
  await step(page, "Deactivate Lra Target?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(section(page, "Account").getByRole("alert")).toHaveText(NO_ANSWER);
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`), { message: "the detail is read again" }).toBe(true);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(deactivateMatcher);
  await page.unroute(detailReadMatcher);
  // Still shown as active: the read failed. Sign out everywhere is offered.
  const posts = watchPosts(page, SIGN_OUT_PATH);
  await signOutButton(page).click();
  const confirm = step(page, "Sign Lra Target out everywhere?");
  await confirm.getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  const line = section(page, "Account").getByRole("alert");
  await expect(line).toHaveText(READ_FIRST);
  await expect(line).toBeFocused();
  await expect(confirm).toHaveCount(0);
  await expect(section(page, "Sessions")).toHaveCount(0);
  await expect(summary(page)).toContainText("Deactivated");
  expect(posts, "no sign out everywhere sent").toHaveLength(0);
});

test("Read again refreshes an untouched field: another administrator renames the person; a stale email change's Read again shows the new name in Name and keeps the typed email, so Save name sends the new name, not the old (pull request 21, round 1, finding 1; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("refresh", testInfo), name: "Ref Refresh", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("refreshtarget", testInfo), name: "Rut Before", role: "standard" });
  const typed = emailFor("refreshnew", testInfo);
  await openDetail(page, origin, admin, person);
  await asSecond(playwright, origin, (api) => api.rename(person.email, "Rut Renamed Elsewhere"));
  await emailField(page).fill(typed);
  await changeEmail(page).click();
  await step(page, "Change Rut Before's email?").getByRole("button", { name: "Change email", exact: true }).click();
  const emailSection = section(page, "Email");
  await expect(emailSection.getByRole("alert")).toHaveText(STALE);
  await emailSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Rut Renamed Elsewhere")).toBeVisible();
  // Name was not touched: it shows the name read. Email holds an unsaved edit: it is kept.
  await expect(nameField(page)).toHaveValue("Rut Renamed Elsewhere");
  await expect(emailField(page)).toHaveValue(typed);
  const renames = watchPosts(page, RENAME_PATH);
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  expect(renames.map((body) => body.name), "the name read is sent, not the old one").toEqual(["Rut Renamed Elsewhere"]);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).name).toBe("Rut Renamed Elsewhere");
});

test("A step that no longer fits closes on a read: a Deactivate step stays open through Read again while the person is only renamed, and closes when Read again finds them deactivated; the typed name kept, nothing sent (pull request 21, round 1, finding 2; D-15, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("stepfits", testInfo), name: "Sfi Step-Fits", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("stepfitstarget", testInfo), name: "Sft Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  const nameSection = section(page, "Name");
  // A stale rename leaves Read again on Name.
  await asSecond(playwright, origin, (api) => api.rename(person.email, "Sft Once"));
  await nameField(page).fill("Sft Typed");
  await saveName(page).click();
  await expect(nameSection.getByRole("alert")).toHaveText(STALE);
  await deactivateButton(page).click();
  await expect(step(page, "Deactivate Sft Before?")).toBeVisible();
  const posts = watchPosts(page, DEACTIVATE_PATH);
  // Still fits: the read finds the person renamed, still active.
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Sft Once")).toBeVisible();
  await expect(step(page, "Deactivate Sft Once?")).toBeVisible();
  // Stale again, and deactivated elsewhere: the read closes the step.
  await asSecond(playwright, origin, (api) => api.rename(person.email, "Sft Twice"));
  await saveName(page).click();
  await expect(nameSection.getByRole("alert")).toHaveText(STALE);
  await expect(step(page, "Deactivate Sft Once?")).toBeVisible();
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(summary(page)).toContainText("Deactivated");
  await expect(detail(page).getByRole("group")).toHaveCount(0);
  await expect(reactivateButton(page)).toBeVisible();
  await expect(nameField(page)).toHaveValue("Sft Typed");
  await expect(nameField(page)).toBeFocused();
  expect(posts, "no deactivation sent").toHaveLength(0);
});

test("A role step closes on a read that finds the role changed, so it cannot ask for the reverse (pull request 21, round 1, finding 2; D-15, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("rolefits", testInfo), name: "Rfi Role-Fits", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("rolefitstarget", testInfo), name: "Rft Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  const nameSection = section(page, "Name");
  await asSecond(playwright, origin, (api) => api.rename(person.email, "Rft Renamed"));
  await nameField(page).fill("Rft Typed");
  await saveName(page).click();
  await expect(nameSection.getByRole("alert")).toHaveText(STALE);
  await changeRole(page).click();
  await expect(step(page, "Make Rft Before an administrator?")).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  const roleChanges = watchPosts(page, "/api/v1/accounts/role");
  await nameSection.getByRole("button", { name: "Read again", exact: true }).click();
  await expect(summary(page)).toContainText("Administrator");
  await expect(detail(page).getByRole("group")).toHaveCount(0);
  expect(roleChanges, "no role change sent").toHaveLength(0);
});

test("Edited while saving: a name typed while Save name's answer is on its way is kept; an untouched field takes the server's trimmed name (pull request 21, round 1, finding 3; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("pending", testInfo), name: "Pen Pending", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("pendingtarget", testInfo), name: "Pet Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(renameMatcher, async (route) => {
    await held;
    await route.continue();
  });
  const renames = watchPosts(page, RENAME_PATH);
  await nameField(page).fill("Pet Saved");
  await saveName(page).click();
  await expect.poll(() => renames.length, { message: "the rename was sent" }).toBe(1);
  await nameField(page).fill("Pet Still Typing");
  release();
  await expect(statusLine(page)).toHaveText("Name saved.");
  await expect(detailHeading(page, "Pet Saved")).toBeVisible();
  await expect(nameField(page)).toHaveValue("Pet Still Typing");
  await page.unroute(renameMatcher);
  // Untouched while saving: the field takes the name as the server stored it.
  await nameField(page).fill("  Pet Spaced  ");
  await saveName(page).click();
  await expect(detailHeading(page, "Pet Spaced")).toBeVisible();
  await expect(nameField(page)).toHaveValue("Pet Spaced");
});

test("A read overtaken by a change: the read after the session-ended dialog answers after Save name's reply, and is dropped, so the older name and version do not come back and the next Save saves (pull request 21, round 2, finding 1; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("overtaken", testInfo), name: "Ovt Before", role: "administrator" });
  await openDetail(page, origin, self, self);
  await signOutButton(page).click();
  await step(page, "Sign Ovt Before out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  // The read after the dialog reaches the server before the rename; its reply is held until after the rename's.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let fetched;
  const readServed = new Promise((resolve) => { fetched = resolve; });
  let first = true;
  await page.route(detailReadMatcher, async (route) => {
    if (!first) return route.continue();
    first = false;
    const response = await route.fetch();
    fetched();
    await held;
    await route.fulfill({ response });
  });
  await signInFromDialog(page, self.email, "Ovt Before");
  await readServed;
  await nameField(page).fill("Ovt Saved");
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  await expect(detailHeading(page, "Ovt Saved")).toBeVisible();
  const readFinished = page.waitForEvent("requestfinished", (request) => detailReadMatcher(request.url()));
  release();
  await readFinished;
  // Let the page take in the held reply before looking.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.unroute(detailReadMatcher);
  await expect(detailHeading(page, "Ovt Saved")).toBeVisible();
  await expect(nameField(page)).toHaveValue("Ovt Saved");
  // The version held is the rename's: the next Save is not refused as stale.
  await nameField(page).fill("Ovt Again");
  await saveName(page).click();
  await expect(detailHeading(page, "Ovt Again")).toBeVisible();
  await expect(section(page, "Name").getByRole("alert")).toHaveCount(0);
});

test("A read overtaken by a change still passes on a sign-out: the read after the session-ended dialog, answered as not signed in after Save name's reply, brings the dialog back (pull request 21, round 3; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("overtakenout", testInfo), name: "Ovo Before", role: "administrator" });
  await openDetail(page, origin, self, self);
  await signOutButton(page).click();
  await step(page, "Sign Ovo Before out everywhere?").getByRole("button", { name: "Sign out everywhere", exact: true }).click();
  await expect(endedDialog(page)).toBeVisible();
  // The read after the dialog is held before it reaches the server, until after the rename's reply.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const readStarted = new Promise((resolve) => { arrived = resolve; });
  let first = true;
  await page.route(detailReadMatcher, async (route) => {
    if (!first) return route.continue();
    first = false;
    arrived();
    await held;
    await route.continue();
  });
  await signInFromDialog(page, self.email, "Ovo Before");
  await readStarted;
  // A rename of one's own account reads the session again: wait for that read, so the sign-out
  // below can only be found by the held read.
  // The session reads started from the Save on; the rename's is sent before its status shows.
  const sessionReads = new Map();
  const isSessionRead = (request) => new URL(request.url()).pathname === SESSION_PATH;
  page.on("request", (request) => { if (isSessionRead(request)) sessionReads.set(request, false); });
  const settled = (request) => { if (sessionReads.has(request)) sessionReads.set(request, true); };
  page.on("requestfinished", settled);
  page.on("requestfailed", settled);
  await nameField(page).fill("Ovo Saved");
  await saveName(page).click();
  await expect(statusLine(page)).toHaveText("Name saved.");
  await expect.poll(() => sessionReads.size > 0 && [...sessionReads.values()].every(Boolean), { message: "the session reads since the Save have answered" }).toBe(true);
  await expect(endedDialog(page)).toHaveCount(0);
  await asSecond(playwright, origin, (api) => api.signOut(self.email));
  const heldReply = page.waitForResponse((response) => detailReadMatcher(response.url()));
  release();
  expect((await heldReply).status(), "the held read is refused as not signed in").toBe(401);
  await expect(endedDialog(page)).toBeVisible();
  await page.unroute(detailReadMatcher);
});

test("Unusable email: an empty or ill-formed email opens no step and sends nothing, the field marked invalid and focused; emptied while the step is open, confirming sends nothing either (SCRUM-308; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("bademail", testInfo), name: "Edd Admin", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("bademailtarget", testInfo), name: "Eve Mail", role: "standard" });
  await openDetail(page, origin, admin, person);
  const requests = watchAccountRequests(page);
  const line = section(page, "Email").getByRole("alert");
  const confirm = step(page, "Change Eve Mail's email?");
  for (const typed of ["", "no-at-sign"]) {
    await emailField(page).fill(typed);
    await changeEmail(page).click();
    await expect(line).toHaveText(BAD_EMAIL);
    await expect(emailField(page)).toBeFocused();
    await expect(emailField(page)).toHaveAttribute("aria-invalid", "true");
    await expect(emailField(page)).toHaveAttribute("aria-describedby", (await line.getAttribute("id")) ?? "none");
    await expect(confirm).toHaveCount(0);
  }
  await expectAccessible(page);
  await emailField(page).fill(emailFor("bademailnew", testInfo));
  await changeEmail(page).click();
  await expect(confirm).toBeVisible();
  await emailField(page).fill("");
  await confirm.getByRole("button", { name: "Change email", exact: true }).click();
  await expect(line).toHaveText(BAD_EMAIL);
  await expect(emailField(page)).toBeFocused();
  await expect(confirm).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(requests.filter((request) => request.startsWith("POST")), "nothing sent").toEqual([]);
});

/** Holds every Users read until `release(how)`, `how` being "continue" or "abort". */
async function holdUsersRead(page) {
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  const settled = [];
  const handler = (route) => {
    const done = released.then((how) => (how === "abort" ? route.abort("failed") : route.continue()));
    settled.push(done);
    return done;
  };
  await page.route(usersReadMatcher, handler);
  // Lets every held read go, then stops holding; the removal waits, so none is handled twice.
  return async (how = "continue") => {
    await expect.poll(() => settled.length, { message: "a Users read is held" }).toBeGreaterThan(0);
    release(how);
    await Promise.all(settled);
    await page.unroute(usersReadMatcher, handler);
  };
}

const describedText = async (page, control) => page.evaluate(
  (ids) => (ids ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "),
  await control.getAttribute("aria-describedby"),
);

test("Last administrator not known: while the Users read is out an administrator's Change role and Deactivate are disabled, saying it is being checked; after a failure they say it could not be, with Try again that keeps focus on the control (SCRUM-308; D-19; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("uncounted", testInfo), name: "Cas Count", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("uncountedtarget", testInfo), name: "Una Count", role: "administrator" });
  let release = await holdUsersRead(page);
  await openDetail(page, origin, admin, person);
  const controls = [changeRole(page), deactivateButton(page)];
  const tryAgainIn = (name) => section(page, name).getByRole("button", { name: "Try again", exact: true });
  const expectHeld = async (reason) => {
    for (const control of controls) {
      await expect(control).toHaveAttribute("aria-disabled", "true");
      expect(await describedText(page, control)).toContain(reason);
    }
  };
  await expectHeld(CHECKING_ADMINISTRATOR);
  await changeRole(page).focus();
  await page.keyboard.press("Enter");
  await expect(step(page, "Make Una Count a standard user?")).toHaveCount(0);
  await expectAccessible(page);
  await release("abort");
  await expectHeld(ADMINISTRATOR_UNCHECKED);
  await expectAccessible(page);

  // From each section: focus goes to that section's control, and stays there however the read ends.
  for (const [name, control] of [["Installation role", changeRole(page)], ["Account", deactivateButton(page)]]) {
    release = await holdUsersRead(page);
    await tryAgainIn(name).click();
    await expectHeld(CHECKING_ADMINISTRATOR);
    await expect(control).toBeFocused();
    await expect(tryAgainIn(name)).toHaveCount(0);
    await release("abort");
    await expectHeld(ADMINISTRATOR_UNCHECKED);
    await expect(control).toBeFocused();
  }
  await tryAgainIn("Account").click();
  for (const control of controls) await expect(control).not.toHaveAttribute("aria-disabled", "true");
  await expect(deactivateButton(page)).toBeFocused();
  await expect(detail(page).getByText(ADMINISTRATOR_UNCHECKED)).toHaveCount(0);
  await changeRole(page).click();
  await expect(step(page, "Make Una Count a standard user?")).toBeVisible();
});

test("Last administrator not known does not touch anyone else: a standard user's Change role and Deactivate work while the Users read is out and after it failed (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("uncountedstd", testInfo), name: "Sid Admin", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("uncountedstdt", testInfo), name: "Sia Standard", role: "standard" });
  const release = await holdUsersRead(page);
  await openDetail(page, origin, admin, person);
  for (const outcome of [null, "abort"]) {
    if (outcome) await release(outcome);
    await page.waitForLoadState(outcome ? "networkidle" : "load");
    for (const control of [changeRole(page), deactivateButton(page)]) await expect(control).not.toHaveAttribute("aria-disabled", "true");
    await expect(detail(page).getByText(/only active administrator/)).toHaveCount(0);
  }
});

test("Loading and Try again on a person: Loading this person… holds focus after Try again, then the new Try again or their heading takes it (SCRUM-308; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("loading", testInfo), name: "Lon Loading", role: "administrator" });
  const loading = page.getByText("Loading this person…", { exact: true });
  const tryAgain = page.getByRole("alert").filter({ hasText: DETAIL_FAILED }).getByRole("button", { name: "Try again" });
  const hold = async () => {
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    await page.route(detailReadMatcher, async (route) => {
      if (await released === "abort") await route.abort("failed");
      else await route.continue();
    }, { times: 1 });
    return release;
  };
  let release = await hold();
  await openAt(page, origin, admin, detailPath(admin));
  await expect(loading).toBeVisible();
  await expect(loading).not.toBeFocused();
  await expectAccessible(page);
  release("abort");
  for (const outcome of ["abort", "continue"]) {
    await expect(tryAgain).toBeVisible();
    release = await hold();
    await tryAgain.click();
    await expect(loading).toBeFocused();
    release(outcome);
    if (outcome === "abort") await expect(tryAgain).toBeFocused();
  }
  await expect(detailHeading(page, admin.name)).toBeFocused();
});

const refusal = (status, code, message) => ({ status, contentType: "application/json", body: JSON.stringify({ error: { code, message } }) });

test("Try again ending in the unknown person: focus goes to Back to Users; focus moved elsewhere during the read stays (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("retrygone", testInfo), name: "Gil Gone", role: "administrator" });
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  await openAt(page, origin, admin, detailPath(admin));
  const failure = page.getByRole("alert").filter({ hasText: DETAIL_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(detailReadMatcher);
  for (const moved of [false, true]) {
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    await page.route(detailReadMatcher, async (route) => {
      await released;
      await route.fulfill(refusal(404, "account_not_found", NOT_FOUND));
    }, { times: 1 });
    if (moved) {
      await page.route(detailReadMatcher, (route) => route.abort("failed"), { times: 1 });
      // Registered last, so it is used first: the page is loaded afresh into the failure.
      await page.reload();
      await expect(failure).toBeVisible();
    }
    await failure.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("Loading this person…", { exact: true })).toBeFocused();
    if (moved) await menuButton(page).focus();
    release();
    await expect(page.getByText(NOT_FOUND)).toBeVisible();
    await expect(moved ? menuButton(page) : backLink(page)).toBeFocused();
  }
});

test("Opened in the page, the person's read answers administrator_only: the standard user's text takes focus (SCRUM-308; D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("onlyadmin", testInfo), name: "Ora Only", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("onlytarget", testInfo), name: "Ott Target", role: "standard" });
  await openAt(page, origin, admin, USERS_PATH);
  await expect(usersTable(page)).toBeVisible();
  await page.route(detailReadMatcher, (route) => route.fulfill(refusal(403, "administrator_only", "x")));
  await rowFor(page, person.email).getByRole("link", { name: person.name }).click();
  await expect(detail(page)).toContainText("Only an administrator can open Administration.");
  await expect(detail(page)).toBeFocused();
});
