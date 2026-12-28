import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { USERS_PATH, inviteButton, invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, turnOnThroughApi } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// An administrator who loses the role with Administration open (SCRUM-274; story 1.10's D-17 and
// D-18): the page stays, says so once, holds every control that would be refused, keeps what was
// typed, and works again if the role is given back. Against the real built Worker on each project's
// second sign-in server. Every account is made through the routes from separate request contexts;
// a role change there is read by the page as its tab is hidden and shown. Replies are mocked only
// to draw what would need a long set-up (tokens, a mail server, older entries).

test.describe.configure({ timeout: 180_000 });
test.use({ hasTouch: true });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an administration tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const NOTICE = "You are no longer an administrator. Nothing on this page can be changed. You can still copy text from the fields.";
const REASON = "You are no longer an administrator.";
const STANDARD_ONLY = "Only an administrator can open Administration.";
const PARTIAL = "This list of projects may not be complete. The ones chosen here will be added.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "role-lost");
// One matcher for a path, so that `unroute` finds the one `route` was given.
const matchers = new Map();
const pathIs = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const refused = (code, message, status) => jsonReply({ error: { code, message } }, status);
const adminOnly = () => refused("administrator_only", "Only an administrator can do this.", 403);

/** The notice as it is seen: on the page or in a panel (the hidden line that describes the controls is not one). */
const notice = (scope) => scope.locator(".role-lost");

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read runs. No focus moves. */
async function reread(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

/**
 * Records, from now on, each time the notice is put into a live region: whether that region is in a
 * dialog, and whether another dialog was then over it (a screen reader is not told then).
 */
async function watchAnnounced(page) {
  await page.evaluate((phrase) => {
    window.__announced = [];
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (!node.textContent?.includes(phrase)) continue;
        const region = node.parentElement?.closest("[aria-live], [role=status], [role=alert]");
        if (!region) continue;
        const own = region.closest("[aria-modal=true]");
        const blocked = [...document.querySelectorAll("[aria-modal=true]")].some((dialog) => dialog !== own);
        window.__announced.push({ inDialog: Boolean(own), blocked });
      }
    }).observe(document.body, { childList: true, subtree: true });
  }, "no longer an administrator");
}

const announced = (page) => page.evaluate(() => window.__announced);
const ON_PAGE = { inDialog: false, blocked: false };
const IN_PANEL = { inDialog: true, blocked: false };

/** Lets the page draw and send whatever a reply just led to. */
const settle = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50)))));

/** Holds the page's POSTs to `path` until `release()`, which sends the request on and answers with the server's reply. */
async function holdSend(page, path) {
  let held;
  const arrived = new Promise((resolve) => { held = resolve; });
  await page.route(pathIs(path), (route) => (route.request().method() === "POST" ? held(route) : route.fallback()));
  return {
    async send() {
      const route = await arrived;
      const response = await route.fetch();
      return () => route.fulfill({ response });
    },
  };
}

/** Every request the page sends to change something (the session's own aside), from now on. */
function watchSends(page) {
  const seen = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== "GET" && pathname.startsWith("/api/v1/") && !pathname.startsWith(SESSION_PATH)) seen.push(`${request.method()} ${pathname}`);
  });
  return seen;
}

/** Every read of Administration's data the page starts, from now on. */
function watchReads(page) {
  const seen = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === "GET" && /^\/api\/v1\/(accounts|settings|activity|projects\/all|project\/members)/.test(pathname)) seen.push(pathname);
  });
  return seen;
}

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
  async function post(path, data) {
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, ...data } });
    expect(reply.status(), `${path} through the API`).toBe(200);
    return reply.json();
  }
  async function change(path, email, extra = {}) {
    const { id, version } = await entry(email);
    return post(path, { userId: id, version, ...extra });
  }
  return {
    entry,
    post,
    setRole: (email, role) => change("/api/v1/accounts/role", email, { role }),
    deactivate: (email) => change("/api/v1/accounts/deactivate", email),
    dispose: () => api.dispose(),
  };
}

async function asSecond(playwright, origin, act) {
  const api = await administratorApi(playwright, origin);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

async function accountThroughApi(playwright, origin, { email, name, role, twoStep = false }) {
  const { link } = await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email, name, role, projects: [] }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
    if (twoStep) await turnOnThroughApi(person, origin, PASSWORD);
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

const standard = (playwright, origin, label, testInfo, name) =>
  accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name, role: "standard" });

/** An administrator of the test's own, signed in in the browser at `path`. */
async function openAsAdministrator(page, playwright, testInfo, label, path = USERS_PATH) {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name: `Role ${label}`, role: "administrator" });
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
  return { ...admin, origin };
}

/** The administrator loses the role and the page reads it: the notice is under the heading. */
async function demote(page, playwright, admin) {
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await reread(page);
  await expect(page.getByTestId("account-name")).toBeVisible();
}

async function promote(page, playwright, admin) {
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
}

/** Checks that each of `controls` is in place, marked unavailable and described by the notice. */
async function expectHeld(...controls) {
  for (const control of controls) {
    await expect(control).toBeVisible();
    await expect(control).toHaveAttribute("aria-disabled", "true");
    await expect(control).toHaveAccessibleDescription(new RegExp("You are no longer an administrator"));
  }
}

/** Presses each held control, as a pointer and as a finger would; nothing is expected to follow. */
async function pressAll(...controls) {
  for (const control of controls) {
    await control.click({ force: true });
    await control.tap({ force: true });
  }
}

/** Chooses `value` in a select as its change reports it: Playwright waits for one marked unavailable to be enabled. */
async function choose(select, value) {
  await select.evaluate((element, wanted) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(element, wanted);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/** The text of `field` selected by the keys, as a person would copy it. */
async function selectedText(field) {
  await field.focus();
  await field.press("ControlOrMeta+a");
  // An email field answers no selection positions; the window's selection holds its text.
  return field.evaluate((input) => (input.selectionStart === null ? String(getSelection()) : input.value.slice(input.selectionStart, input.selectionEnd)));
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Users: the notice is announced once under the heading, Invite a person and Unused links' Cancel are held and send nothing, and both work again when the role is given back", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email: emailFor("waiting", testInfo), name: "Wes Waiting", role: "standard", projects: [] }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "users");
  const cancel = page.getByRole("button", { name: new RegExp(`Cancel.*${emailFor("waiting", testInfo).split("@")[0]}|Cancel.*Wes Waiting`) }).first();
  await expect(cancel).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await watchAnnounced(page);
  const sends = watchSends(page);
  await demote(page, playwright, admin);
  await expect(notice(page)).toContainText(NOTICE);
  await expect(notice(page).getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
  expect(await announced(page), "announced once, on the page").toEqual([ON_PAGE]);
  await expectHeld(inviteButton(page), cancel);
  await inviteButton(page).focus();
  await page.keyboard.press("Enter");
  await pressAll(inviteButton(page), cancel);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(sends, "nothing was sent").toEqual([]);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(inviteButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(cancel).not.toHaveAttribute("aria-disabled", "true");
  await inviteButton(page).click();
  await expect(invitePanel(page)).toBeVisible();
  // A later loss is told again.
  await page.keyboard.press("Escape");
  await demote(page, playwright, admin);
  await expect(notice(page)).toContainText(NOTICE);
  expect(await announced(page)).toEqual([ON_PAGE, ON_PAGE]);
});

test("Users, failed read: Try again is held while the role is lost and starts no read", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "usersfailed");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const reads = watchReads(page);
  await expectHeld(retry);
  await pressAll(retry);
  await expect(retry).toBeVisible();
  expect(reads, "no read that would be refused").toEqual([]);
});

test("Detail: typed name and email stay, read-only and selectable, with focus kept; every button is held, Enter and a press send nothing; role given back, the name saves", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("target", testInfo), name: "Tam Target", role: "standard", twoStep: true });
  const { id } = await asSecond(playwright, origin, (api) => api.entry(person.email));
  // An access token, drawn from a mocked entry: Revoke.
  const token = {
    id: "00000000-0000-4000-8000-0000000000f1", name: "Survey agent", kind: "read", reach: "all", projects: [], createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(), lastUsedAt: null, state: "active", reason: null, expiryLowered: false,
  };
  await page.route(pathIs("/api/v1/accounts/detail"), async (route) => {
    const reply = await route.fetch();
    const body = await reply.json();
    body.accessTokens = [token];
    await route.fulfill({ response: reply, json: body });
  });
  const admin = await openAsAdministrator(page, playwright, testInfo, "detail", `${USERS_PATH}/${id}`);
  await expect(page.getByRole("heading", { name: person.name, level: 2 })).toBeVisible();
  const section = page.locator(".user-detail");
  await section.getByRole("button", { name: "Issue a reset link" }).click();
  await expect(section.getByRole("button", { name: "Copy link" })).toBeVisible();
  const name = section.getByRole("textbox", { name: "Name" });
  const email = section.getByRole("textbox", { name: "Email" });
  await name.fill("Tam Typed Name");
  await email.fill(emailFor("typed", testInfo));
  await name.focus();
  await watchAnnounced(page);
  const sends = watchSends(page);
  await demote(page, playwright, admin);
  await expect(notice(page)).toContainText(NOTICE);
  await expect(name).toBeFocused();
  expect(await announced(page)).toEqual([ON_PAGE]);
  await expect(name).toHaveValue("Tam Typed Name");
  await expect(email).toHaveValue(emailFor("typed", testInfo));
  await expect(name).toHaveAttribute("readonly", "");
  await expect(email).toHaveAttribute("readonly", "");
  await expect(name).toBeEnabled();
  expect(await selectedText(name)).toBe("Tam Typed Name");
  // WebKit answers nothing for a selection inside an email field, so the selection is read in Chromium only.
  if (testInfo.project.name === "chromium") expect(await selectedText(email)).toBe(emailFor("typed", testInfo));
  await name.press("x");
  await expect(name).toHaveValue("Tam Typed Name");
  await name.press("Enter");
  await email.press("Enter");
  const button = (label) => section.getByRole("button", { name: label });
  const held = [
    button("Save name"), button("Change email"), button("Change role"), button("Sign out everywhere"), button(/^Revoke/),
    button("Issue a reset link"), section.locator(".user-detail-row").getByRole("button", { name: "Cancel", exact: true }), button("Reset two-step verification"), button("Require two-step verification"), button("Deactivate"),
  ];
  await expectHeld(...held);
  await pressAll(...held);
  await expect(section.locator(".user-detail-step")).toHaveCount(0);
  expect(sends, "nothing was sent").toEqual([]);
  // Copying needs no server.
  await expect(button("Copy link")).not.toHaveAttribute("aria-disabled", "true");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(name).not.toHaveAttribute("readonly", "");
  await expect(name).toHaveValue("Tam Typed Name");
  await expect(email).toHaveValue(emailFor("typed", testInfo));
  await button("Save name").click();
  await expect(section.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).name).toBe("Tam Typed Name");
  await expect(email).toHaveValue(emailFor("typed", testInfo));
});

test("Detail, open step and a deactivated person: the step's confirm is held and Cancel works; Reactivate and the failure lines' buttons are held", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await standard(playwright, origin, "stepped", testInfo, "Sid Stepped");
  const gone = await standard(playwright, origin, "gone", testInfo, "Gia Gone");
  const { id } = await asSecond(playwright, origin, (api) => api.entry(person.email));
  await asSecond(playwright, origin, async (api) => {
    const { version } = await api.entry(person.email);
    await api.post("/api/v1/accounts/two-step/require", { userId: id, version, required: true });
    await api.deactivate(gone.email);
  });
  const goneId = (await asSecond(playwright, origin, (api) => api.entry(gone.email))).id;
  const admin = await openAsAdministrator(page, playwright, testInfo, "step", `${USERS_PATH}/${id}`);
  const section = page.locator(".user-detail");
  // A rename refused as stale offers Read again.
  await page.route(pathIs("/api/v1/accounts/name"), (route) => route.fulfill(refused("user_changed", "This person was changed meanwhile.", 409)));
  await section.getByRole("textbox", { name: "Name" }).fill("Sid Renamed");
  await section.getByRole("button", { name: "Save name" }).click();
  const readAgain = section.getByRole("button", { name: "Read again" });
  await expect(readAgain).toBeVisible();
  const change = section.getByRole("button", { name: "Change role" });
  await change.click();
  const step = section.getByRole("group", { name: /Make Sid Stepped/ });
  await expect(step).toBeVisible();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const confirm = step.getByRole("button").first();
  const removeRequirement = section.getByRole("button", { name: "Remove the requirement" });
  await expectHeld(confirm, readAgain, removeRequirement);
  const sends = watchSends(page);
  const reads = watchReads(page);
  await pressAll(confirm, readAgain, removeRequirement);
  await expect(step).toBeVisible();
  expect(sends).toEqual([]);
  expect(reads).toEqual([]);
  await step.getByRole("button", { name: "Cancel" }).click();
  await expect(step).toHaveCount(0);
  await expect(change).toBeFocused();

  // Another person's address is a page load: the deactivated person's page is opened as an
  // administrator again, then the role is lost there.
  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await page.goto(`${origin}${USERS_PATH}/${goneId}`);
  const reactivate = section.getByRole("button", { name: "Reactivate" });
  await expect(reactivate).toBeVisible();
  await demote(page, playwright, admin);
  await expectHeld(reactivate);
  const after = watchSends(page);
  await pressAll(reactivate);
  expect(after).toEqual([]);
});

test("Detail, failed read: Try again is held and starts no read", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/accounts/detail"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "detailfailed", `${USERS_PATH}/00000000-0000-4000-8000-0000000000f2`);
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts/detail"));
  await demote(page, playwright, admin);
  await expectHeld(retry);
  const reads = watchReads(page);
  await pressAll(retry);
  expect(reads).toEqual([]);
});

test("Members: the choice made stays; Make, Remove, the open step's Remove and Add are held, the select and radios cannot be changed; role given back, Add works", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const member = await standard(playwright, origin, "member", testInfo, "Mia Member");
  const other = await standard(playwright, origin, "other", testInfo, "Oto Other");
  const [project] = await secondServerProjects(playwright, origin, [`Role lost members ${testInfo.project.name}`]);
  const [memberEntry, otherEntry] = await asSecond(playwright, origin, async (api) => [await api.entry(member.email), await api.entry(other.email)]);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: memberEntry.id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "members", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  const make = section.getByRole("button", { name: new RegExp(`^Make Editor.*${member.name}`) });
  const remove = section.getByRole("button", { name: new RegExp(`^Remove.*${member.name}`) });
  const person = section.getByRole("combobox");
  const editor = section.getByRole("radio", { name: "Editor" });
  const viewer = section.getByRole("radio", { name: "Viewer" });
  await person.selectOption(otherEntry.id);
  await editor.check();
  await remove.click();
  const step = section.getByRole("group", { name: /Remove Mia Member/ });
  await expect(step).toBeVisible();
  await person.focus();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await expect(person).toBeFocused();
  const confirm = step.getByRole("button", { name: "Remove", exact: true });
  const add = section.getByRole("button", { name: "Add", exact: false }).filter({ hasText: /^Add/ });
  await expectHeld(make, remove, confirm, add);
  const sends = watchSends(page);
  await pressAll(make, remove, confirm, add);
  await choose(person, "");
  await expect(person).toHaveValue(otherEntry.id);
  await expect(person).toHaveAttribute("aria-disabled", "true");
  await viewer.click({ force: true });
  await expect(editor).toBeChecked();
  await expect(viewer).not.toBeChecked();
  await editor.press("Enter");
  expect(sends, "nothing was sent").toEqual([]);
  await expectAccessible(page);
  await step.getByRole("button", { name: "Cancel" }).click();
  await expect(step).toHaveCount(0);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(person).toHaveValue(otherEntry.id);
  await expect(editor).toBeChecked();
  await add.click();
  await expect(section.getByRole("button", { name: new RegExp(`^Remove.*${other.name}`) })).toBeVisible();
});

test("Members, failed reads: each Try again is held and starts no read", async ({ page, playwright }, testInfo) => {
  const paths = ["/api/v1/project/members", "/api/v1/accounts"];
  for (const path of paths) await page.route(pathIs(path), (route) => route.abort("failed"));
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role lost failed ${testInfo.project.name}`]);
  await page.route(pathIs(`/api/v1/project`), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "membersfailed", `/administration/projects/${project.id}`);
  const retries = page.locator(".project-members").getByRole("button", { name: "Try again" });
  await expect(retries).toHaveCount(3);
  for (const path of [...paths, "/api/v1/project"]) await page.unroute(pathIs(path));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const reads = watchReads(page);
  for (const retry of await retries.all()) {
    await expectHeld(retry);
    await pressAll(retry);
  }
  await expect(retries).toHaveCount(3);
  expect(reads).toEqual([]);
});

test("Projects: with the Create project form open the typed name stays read-only and the form sends nothing; Create project is held; role given back, the project is made", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "projects", "/administration/projects");
  const section = page.locator(".administration-section");
  const create = section.getByRole("button", { name: "Create project" });
  await create.click();
  const form = section.locator(".projects-form");
  const name = form.getByRole("textbox", { name: "Project name" });
  const scope = form.getByRole("textbox").nth(1);
  const projectName = `Role lost made ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await name.fill(projectName);
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await expect(name).toHaveValue(projectName);
  await expect(name).toHaveAttribute("readonly", "");
  await expect(scope).toHaveAttribute("readonly", "");
  for (const field of [name, scope]) await expect(field).toHaveAccessibleDescription(new RegExp(REASON));
  expect(await selectedText(name)).toBe(projectName);
  const send = form.locator("button[type=submit]");
  await expectHeld(send);
  const sends = watchSends(page);
  await name.press("Enter");
  await pressAll(send);
  expect(sends).toEqual([]);
  await expect(name).toHaveValue(projectName);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(name).not.toHaveAttribute("readonly", "");
  await expect(name).not.toHaveAccessibleDescription(new RegExp(REASON));
  await expect(send).not.toHaveAttribute("aria-disabled", "true");
  await send.click();
  await expect(section.getByRole("link", { name: projectName })).toBeVisible();
  // With the form closed, its button is held.
  await demote(page, playwright, admin);
  await expectHeld(create);
  await pressAll(create);
  await expect(form).toHaveCount(0);
});

test("Projects, failed read: Try again is held and starts no read", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/projects/all"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "projectsfailed", "/administration/projects");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/projects/all"));
  await demote(page, playwright, admin);
  await expectHeld(retry);
  const reads = watchReads(page);
  await pressAll(retry);
  expect(reads).toEqual([]);
});

/** The settings read with a saved map key and email on, so that every control of Settings is drawn. */
async function mockSettings(page) {
  await page.route(pathIs("/api/v1/settings"), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const reply = await route.fetch();
    const body = await reply.json();
    const saved = { last4: "abcd", savedByName: "Sam Saver", savedAt: new Date().toISOString() };
    body.maps.googleMapsKey = saved;
    Object.assign(body.email, { service: "resend", sender: "surveys@example.test", key: saved, smtp: null, password: null });
    await route.fulfill({ response: reply, json: body });
  });
}

test("Settings: every group is held and its entries stay; a confirmation open as the role goes holds its confirm, and the notice is announced once as it closes", async ({ page, playwright }, testInfo) => {
  await mockSettings(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "settings", "/administration/settings");
  const section = page.locator(".settings");
  const name = section.getByRole("textbox", { name: "Installation name" });
  await name.fill("Typed installation name");
  const period = section.locator(".settings-inline input.settings-number").first();
  const unit = section.locator("select").first();
  const service = section.locator("select").nth(1);
  const checkbox = section.getByRole("checkbox").first();
  const radios = section.getByRole("radio");
  const checked = await checkbox.isChecked();
  const unitValue = await unit.inputValue();
  await section.getByRole("button", { name: "Remove key" }).click();
  const dialog = page.locator("dialog.settings-dialog");
  await expect(dialog).toBeVisible();
  await watchAnnounced(page);
  await demote(page, playwright, admin);
  const confirm = dialog.getByRole("button").first();
  await expectHeld(confirm);
  const sends = watchSends(page);
  await pressAll(confirm);
  await expect(dialog).toBeVisible();
  expect(await announced(page), "nothing is announced behind the dialog").toEqual([]);
  await dialog.getByRole("button").nth(1).click();
  await expect(dialog).toHaveCount(0);
  await expect(notice(page)).toContainText(NOTICE);
  await expect.poll(() => announced(page)).toEqual([ON_PAGE]);

  const saves = section.locator("button[type=submit]");
  await expect(saves).toHaveCount(5);
  const controls = [...await saves.all(), section.getByRole("button", { name: "Send a test message" }), section.getByRole("button", { name: "Remove key" })];
  await expectHeld(...controls);
  await pressAll(...controls);
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(name).toHaveValue("Typed installation name");
  await expect(name).toHaveAttribute("readonly", "");
  await expect(period).toHaveAttribute("readonly", "");
  expect(await selectedText(name)).toBe("Typed installation name");
  await name.press("Enter");
  await period.press("Enter");
  for (const field of await section.locator("input[type=text], input[type=url], input[type=password]").all()) {
    await expect(field).toHaveAttribute("readonly", "");
  }
  await checkbox.focus();
  await checkbox.press("Space");
  await checkbox.click({ force: true });
  expect(await checkbox.isChecked()).toBe(checked);
  await expect(checkbox).toBeFocused();
  await expect(checkbox).toHaveAttribute("aria-disabled", "true");
  const other = (await unit.locator("option").evaluateAll((options) => options.map((option) => option.value))).find((value) => value !== unitValue);
  await choose(unit, other);
  await expect(unit).toHaveValue(unitValue);
  await choose(service, "off");
  await expect(service).toHaveValue("resend");
  const unchecked = radios.and(page.locator(":not(:checked)")).first();
  await unchecked.click({ force: true });
  await expect(unchecked).not.toBeChecked();
  expect(sends, "nothing was sent").toEqual([]);
  // Copying needs no server.
  await expect(section.getByRole("button", { name: /^Copy/ }).first()).not.toHaveAttribute("aria-disabled", "true");
  await expectAccessible(page);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(name).toHaveValue("Typed installation name");
  await expect(name).not.toHaveAttribute("readonly", "");
  // A save of an untouched group: it works, and changes nothing on the shared server.
  await section.locator("form").nth(1).locator("button[type=submit]").click();
  await expect(section.getByText("Nothing changed.")).toBeVisible();
});

test("Settings: Reload and a failed read's Try again are held and start no read", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/settings/sign-in"), (route) => route.fulfill(refused("settings_changed", "These settings were changed meanwhile.", 409)));
  const admin = await openAsAdministrator(page, playwright, testInfo, "settingsreload", "/administration/settings");
  const signIn = page.locator(".settings form").nth(1);
  await signIn.locator("button[type=submit]").click();
  const reload = signIn.getByRole("button", { name: "Reload" });
  await expect(reload).toBeVisible();
  await demote(page, playwright, admin);
  await expectHeld(reload);
  const reads = watchReads(page);
  await pressAll(reload);
  expect(reads).toEqual([]);

  await promote(page, playwright, admin);
  await page.route(pathIs("/api/v1/settings"), (route) => route.abort("failed"));
  await page.reload();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/settings"));
  await demote(page, playwright, admin);
  await expectHeld(retry);
  const after = watchReads(page);
  await pressAll(retry);
  expect(after).toEqual([]);
});

/** One page of the log with an older page after it, so that Show older entries is drawn. */
async function mockActivity(page) {
  const at = new Date(Date.now() - 1000).toISOString();
  const entry = {
    id: 1, at, lastAt: at, kind: "name_changed", actor: { kind: "account", id: "mock-actor", name: "Mocked Actor", email: "mocked.actor@harbourside.example", via: null },
    subject: null, project: null, networkAddress: null, count: 1, detail: { from: "Old name", to: "New name" }, accounts: [],
  };
  await page.route(pathIs("/api/v1/activity"), (route) => route.fulfill(jsonReply({ entries: [entry], next: `${Date.parse(at)}.1` })));
}

test("Activity: Apply, Clear, Show older entries and Export CSV are held, the filters keep their values and cannot be changed, and no read starts", async ({ page, playwright }, testInfo) => {
  await mockActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "activity", "/administration/activity");
  const section = page.locator(".activity");
  const from = section.getByLabel("From");
  const agents = section.getByRole("checkbox");
  const kind = section.locator("select").nth(1);
  await expect(section.getByRole("button", { name: "Show older entries" })).toBeVisible();
  await from.fill("2026-01-05");
  await agents.check();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const button = (label) => section.getByRole("button", { name: label });
  const held = [button("Apply filters"), button("Clear filters"), button("Show older entries"), button("Export CSV")];
  await expectHeld(...held);
  const reads = watchReads(page);
  await pressAll(...held);
  await expect(from).toHaveAttribute("readonly", "");
  await from.press("Enter");
  await agents.click({ force: true });
  await expect(agents).toBeChecked();
  const options = await kind.locator("option").evaluateAll((list) => list.map((option) => option.value));
  await choose(kind, options[1]);
  await expect(kind).toHaveValue("");
  await expect(from).toHaveValue("2026-01-05");
  expect(reads, "no read that would be refused").toEqual([]);
  await expectAccessible(page);

  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(from).toHaveValue("2026-01-05");
  await expect(agents).toBeChecked();
  await button("Apply filters").click();
  await expect.poll(() => reads.length).toBeGreaterThan(0);
});

test("Activity, failed read: Try again is held and starts no read", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/activity"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "activityfailed", "/administration/activity");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/activity"));
  await demote(page, playwright, admin);
  await expectHeld(retry);
  const reads = watchReads(page);
  await pressAll(retry);
  expect(reads).toEqual([]);
});

// The page does not yet know of the demotion: a read is refused `administrator_only` first.
test("Not yet known, Activity: the refused read keeps the entered filters, the session read brings the notice, and the log is read again when the role is given back", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "lateactivity", "/administration/activity");
  const section = page.locator(".activity");
  await section.getByLabel("From").fill("2026-01-05");
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await section.getByRole("button", { name: "Apply filters" }).click();
  await expect(notice(page)).toBeVisible();
  await expect(section.getByLabel("From")).toHaveValue("2026-01-05");
  await expect(section.getByText("Only an administrator can do this.")).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
  const reads = watchReads(page);
  await promote(page, playwright, admin);
  await expect(section.getByText("Only an administrator can do this.")).toHaveCount(0);
  await expect(section.getByLabel("From")).toHaveValue("2026-01-05");
  await settle(page);
  expect(reads, "one read").toEqual(["/api/v1/activity"]);
});

test("Not yet known, Settings: a refused Reload keeps what was typed and the session read brings the notice", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/settings/sign-in"), (route) => route.fulfill(refused("settings_changed", "These settings were changed meanwhile.", 409)));
  const admin = await openAsAdministrator(page, playwright, testInfo, "latesettings", "/administration/settings");
  const name = page.getByRole("textbox", { name: "Installation name" });
  await name.fill("Typed installation name");
  const signIn = page.locator(".settings form").nth(1);
  await signIn.locator("button[type=submit]").click();
  await expect(signIn.getByRole("button", { name: "Reload" })).toBeVisible();
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await signIn.getByRole("button", { name: "Reload" }).click();
  await expect(notice(page)).toBeVisible();
  await expect(name).toHaveValue("Typed installation name");
  await expect(page.locator(".settings").getByText(STANDARD_ONLY)).toHaveCount(0);
});

test("Not yet known, Projects: a refused read keeps the typed name in the open form", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/projects/all"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "lateprojects", "/administration/projects");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/projects/all"));
  await page.getByRole("button", { name: "Create project" }).click();
  const name = page.getByRole("textbox", { name: "Project name" });
  await name.fill("Typed project name");
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await retry.click();
  await expect(notice(page)).toBeVisible();
  await expect(name).toHaveValue("Typed project name");
});

test("Not yet known, Members: a refused read keeps the choice made in the add form", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const member = await standard(playwright, origin, "latemember", testInfo, "Lea Member");
  const other = await standard(playwright, origin, "lateother", testInfo, "Leo Other");
  const [project] = await secondServerProjects(playwright, origin, [`Role lost late ${testInfo.project.name}`]);
  const [memberEntry, otherEntry] = await asSecond(playwright, origin, async (api) => [await api.entry(member.email), await api.entry(other.email)]);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: memberEntry.id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "latemembers", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  await section.getByRole("combobox").selectOption(otherEntry.id);
  await page.route(pathIs("/api/v1/project/members/role"), (route) => route.fulfill(refused("membership_changed", "This membership was changed meanwhile.", 409)));
  await section.getByRole("button", { name: new RegExp(`^Make Editor.*${member.name}`) }).click();
  const readAgain = section.getByRole("button", { name: "Read again" });
  await expect(readAgain).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await readAgain.click();
  await expect(notice(page)).toBeVisible();
  await expect(section.getByRole("combobox")).toHaveValue(otherEntry.id);
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
  // Nothing was read again: the line about the stale list and its button stay, held.
  await expect(section.getByText(/^Not saved: /)).toBeVisible();
  await expectHeld(readAgain);
  const reads = watchReads(page);
  await promote(page, playwright, admin);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/project/members").length).toBe(1);
  await expect(section.getByRole("combobox")).toHaveValue(otherEntry.id);
});

test("Invite panel: it stays open with its fields, says so inside, once; Send is held; on closing it the page's notice is not announced again", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role lost invite ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "invite");
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const email = panel.getByRole("textbox", { name: "Email" });
  const name = panel.getByRole("textbox", { name: "Name" });
  await email.fill("typed.invitee@example.test");
  await name.fill("Typed Invitee");
  const administratorRadio = panel.getByRole("radio", { name: "Administrator" });
  await panel.getByRole("radio", { name: "Administrator" }).check();
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await name.focus();
  await watchAnnounced(page);
  await demote(page, playwright, admin);
  await expect(notice(panel)).toContainText(NOTICE);
  await expect(name).toBeFocused();
  await expect.poll(() => announced(page)).toEqual([IN_PANEL]);
  const send = panel.getByRole("button", { name: "Create invitation" });
  await expectHeld(send);
  await expect(send).toHaveAccessibleDescription(REASON);
  const sends = watchSends(page);
  await email.press("Enter");
  await pressAll(send);
  await expect(email).toHaveAttribute("readonly", "");
  await expect(name).toHaveAttribute("readonly", "");
  if (testInfo.project.name === "chromium") expect(await selectedText(email)).toBe("typed.invitee@example.test");
  await panel.getByRole("radio", { name: "Standard user" }).click({ force: true });
  await expect(administratorRadio).toBeChecked();
  await editor.click({ force: true });
  await expect(editor).not.toBeChecked();
  expect(sends).toEqual([]);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: "[role=dialog]" });
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(notice(page)).toContainText(NOTICE);
  await expectHeld(inviteButton(page));
  expect(await announced(page), "announced once").toEqual([IN_PANEL]);
});

test("Invite panel opened after the loss was told: its notice is not announced again; role back, the projects are read again", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role back invite ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "invitelate");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => /\/assets\/InvitePanel-[^/]*\.js$/.test(url.pathname), async (route) => {
    await held;
    await route.continue();
  });
  await inviteButton(page).click();
  await watchAnnounced(page);
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  release();
  await expect(invitePanel(page)).toBeVisible();
  await expect(notice(invitePanel(page))).toContainText(NOTICE);
  expect(await announced(page)).toEqual([ON_PAGE]);
  const projects = invitePanel(page).getByRole("radiogroup", { name: project.name });
  await expect(invitePanel(page).getByText("There are no projects yet.")).toBeVisible();
  await expect(projects).toHaveCount(0);
  await promote(page, playwright, admin);
  await expect(projects).toBeVisible();
});

test("Invite panel open as the role goes and returns: the choice and the typed text stay", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role back kept ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "invitekept");
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const email = panel.getByRole("textbox", { name: "Email" });
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await email.fill("kept.invitee@example.test");
  await editor.check();
  await demote(page, playwright, admin);
  await expect(notice(panel)).toBeVisible();
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/projects");
  await promote(page, playwright, admin);
  await read;
  await settle(page);
  await expect(editor).toBeChecked();
  await expect(email).toHaveValue("kept.invitee@example.test");
});

test("My account open as the role goes: nothing is announced behind it, and the notice once as it closes", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "myaccount");
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const dialog = page.getByRole("dialog", { name: "My account" });
  await expect(dialog).toBeVisible();
  await watchAnnounced(page);
  await demote(page, playwright, admin);
  // The page's own notice is drawn once no dialog is over it; the session read has happened by now.
  await expect(page.locator(".administration-main [hidden]").filter({ hasText: "no longer an administrator" })).toHaveCount(1);
  expect(await announced(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(notice(page)).toContainText(NOTICE);
  await expect.poll(() => announced(page)).toEqual([ON_PAGE]);
});

test("A dialog closing over the page while the role is lost starts no read, and what was typed stays", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await standard(playwright, origin, "closedtarget", testInfo, "Cleo Target");
  const { id } = await asSecond(playwright, origin, (api) => api.entry(person.email));
  const admin = await openAsAdministrator(page, playwright, testInfo, "closed", `${USERS_PATH}/${id}`);
  const name = page.locator(".user-detail").getByRole("textbox", { name: "Name" });
  await name.fill("Cleo Typed");
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  // The session ends under the page; signing in again as the same account closes the dialog.
  await asSecond(playwright, origin, async (api) => api.post("/api/v1/accounts/sign-out", { userId: (await api.entry(admin.email)).id }));
  await reread(page);
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  const reads = watchReads(page);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  const sessionRead = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH && response.request().method() === "GET");
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await sessionRead;
  await expect(dialog).toHaveCount(0);
  await settle(page);
  expect(reads, "no read that would be refused").toEqual([]);
  await expect(name).toHaveValue("Cleo Typed");
  await expect(notice(page)).toBeVisible();

  // Role back: what the dialog's closing would have read is read, each once.
  await promote(page, playwright, admin);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/accounts/detail").length).toBe(1);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/accounts").length).toBe(1);
  await settle(page);
  expect(reads.sort(), "each read once").toEqual(["/api/v1/accounts", "/api/v1/accounts/detail"]);
  await expect(name).toHaveValue("Cleo Typed");
});

// What was skipped while the role was lost is read once it is given back (SCRUM-274).
test("Role back: a cancelled unused link whose follow-up read was skipped is read again", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email: emailFor("unused", testInfo), name: "Una Unused", role: "standard", projects: [] }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "skipped");
  const cancel = page.getByRole("button", { name: /Cancel.*Una Unused/ });
  const held = await holdSend(page, "/api/v1/invitations/cancel");
  await cancel.click();
  const answer = await held.send();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await answer();
  await expect(page.getByText("Cancelled. The link no longer works.")).toBeVisible();
  await expect(cancel).toHaveCount(1);
  await promote(page, playwright, admin);
  await expect(cancel).toHaveCount(0);
});

test("Role back: a members change answered while the role was lost shows in the table", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const member = await standard(playwright, origin, "backmember", testInfo, "Bea Member");
  const [project] = await secondServerProjects(playwright, origin, [`Role back members ${testInfo.project.name}`]);
  const { id } = await asSecond(playwright, origin, (api) => api.entry(member.email));
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "backmembers", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  const makeEditor = section.getByRole("button", { name: /^Make Editor.*Bea Member/ });
  const held = await holdSend(page, "/api/v1/project/members/role");
  await makeEditor.click();
  const answer = await held.send();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await answer();
  await expect(section.getByText("Bea Member is now an Editor.", { exact: false })).toBeVisible();
  // The old row is not left under the line: the part says why it cannot be read.
  await expect(makeEditor).toHaveCount(0);
  await expect(section.getByText("Only an administrator can do this.")).toBeVisible();
  await promote(page, playwright, admin);
  await expect(section.getByRole("button", { name: /^Make Viewer.*Bea Member/ })).toBeVisible();
});

test("Members whose reads were held for set-up, the role lost under the dialog: the standard user's text, not Loading; role back, they are read", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Role lost setup ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "parked");
  const paths = ["/api/v1/project", "/api/v1/project/members", "/api/v1/accounts"];
  const held = [];
  for (const path of paths) await page.route(pathIs(path), (route) => { held.push(route); });
  await page.goto(`${origin}/administration/projects/${project.id}`);
  await expect.poll(() => held.length).toBeGreaterThanOrEqual(3);
  const requireTwoStep = (required) => asSecond(playwright, origin, async (api) => {
    const { id, version } = await api.entry(admin.email);
    await api.post("/api/v1/accounts/two-step/require", { userId: id, version, required });
  });
  await requireTwoStep(true);
  await Promise.all(held.map((route) => route.continue()));
  for (const path of paths) await page.unroute(pathIs(path));
  await expect(page.getByRole("dialog", { name: "Set up two-step verification" })).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await requireTwoStep(false);
  await reread(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const section = page.locator(".project-members");
  await expect(section.getByText(STANDARD_ONLY)).toBeVisible();
  await expect(section.getByText(/^Loading/)).toHaveCount(0);
  await expect(notice(page)).toHaveCount(0);
  await promote(page, playwright, admin);
  await expect(section.getByRole("heading", { name: project.name })).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
});

for (const known of [false, true]) {
  test(`Projects: a project made as the role is lost is shown from the reply (${known ? "the page knows" : "the page does not yet know"})`, async ({ page, playwright }, testInfo) => {
    const admin = await openAsAdministrator(page, playwright, testInfo, `made${known}`, "/administration/projects");
    const section = page.locator(".administration-section");
    await section.getByRole("button", { name: "Create project" }).click();
    const projectName = `Made ${known} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
    await section.getByRole("textbox", { name: "Project name" }).fill(projectName);
    const held = await holdSend(page, "/api/v1/projects");
    await section.locator("button[type=submit]").click();
    const answer = await held.send();
    if (known) {
      await demote(page, playwright, admin);
      await expect(notice(page)).toBeVisible();
    } else await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
    await answer();
    await expect(section.getByRole("link", { name: projectName })).toBeVisible();
    await expect(notice(page)).toBeVisible();
  });
}

test("Members, not yet known: after no answer and a refused read, the line does not say the members were read again", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const member = await standard(playwright, origin, "noanswermember", testInfo, "Nia Member");
  const other = await standard(playwright, origin, "noanswerother", testInfo, "Noa Other");
  const [project] = await secondServerProjects(playwright, origin, [`Role lost no answer ${testInfo.project.name}`]);
  const [memberEntry, otherEntry] = await asSecond(playwright, origin, async (api) => [await api.entry(member.email), await api.entry(other.email)]);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: memberEntry.id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "noanswer", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  await section.getByRole("combobox").selectOption(otherEntry.id);
  await page.route(pathIs("/api/v1/project/members/role"), (route) => route.abort("connectionreset"));
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await section.getByRole("button", { name: /^Make Editor.*Nia Member/ }).click();
  await expect(notice(page)).toBeVisible();
  await expect(section.getByText("Read the members again before trying once more.", { exact: false })).toBeVisible();
  await expect(section.getByText("The members were read again", { exact: false })).toHaveCount(0);
});

test("Members, not yet known: a people list that failed is tried with a person chosen: the page is kept, and read again when the role returns", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const member = await standard(playwright, origin, "partmember", testInfo, "Pia Member");
  const other = await standard(playwright, origin, "partother", testInfo, "Per Other");
  const [project] = await secondServerProjects(playwright, origin, [`Role lost part ${testInfo.project.name}`]);
  const [memberEntry, otherEntry] = await asSecond(playwright, origin, async (api) => [await api.entry(member.email), await api.entry(other.email)]);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: memberEntry.id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "part", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  await section.getByRole("combobox").selectOption(otherEntry.id);
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  await section.getByRole("button", { name: /^Make Editor.*Pia Member/ }).click();
  const retry = section.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await retry.click();
  await expect(notice(page)).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
  await expect(section.getByRole("button", { name: /^Make Viewer.*Pia Member/ })).toBeVisible();
  await expect(section.getByText(/^Loading/)).toHaveCount(0);
  await promote(page, playwright, admin);
  await expect(section.getByRole("combobox")).toHaveValue(otherEntry.id);
});

test("A section replaced by the standard user's text says it once: no notice beside it", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "twice", "/administration/activity");
  const section = page.locator(".activity");
  await expect(section.getByRole("button", { name: "Apply filters" })).toBeVisible();
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  const session = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH);
  await section.getByRole("button", { name: "Apply filters" }).click();
  await session;
  await expect(section.getByText(STANDARD_ONLY)).toBeVisible();
  await page.locator(".account-trigger").click();
  await expect(page.locator(".account-panel").getByRole("link", { name: "Administration" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await settle(page);
  await expect(notice(page)).toHaveCount(0);
});

test("Held selects, checkboxes, radios and read-only fields look held", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "look", "/administration/activity");
  const section = page.locator(".activity");
  const look = (locator) => locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.backgroundColor} ${style.borderTopStyle} ${style.opacity}`;
  });
  const controls = [section.getByLabel("From"), section.locator("select").first(), section.getByRole("checkbox")];
  const before = [];
  for (const control of controls) before.push(await look(control));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  for (const [index, control] of controls.entries()) expect(await look(control), `control ${index}`).not.toBe(before[index]);
  await expectAccessible(page);
});

test("The notice is put in only after the dialog that closed with the same session read has had time to go", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await openAsAdministrator(page, playwright, testInfo, "sameread", "/administration/projects");
  const requireTwoStep = (required) => asSecond(playwright, origin, async (api) => {
    const { id, version } = await api.entry(admin.email);
    await api.post("/api/v1/accounts/two-step/require", { userId: id, version, required });
  });
  await requireTwoStep(true);
  await reread(page);
  await expect(page.getByRole("dialog", { name: "Set up two-step verification" })).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await requireTwoStep(false);
  await page.evaluate(() => {
    window.__times = {};
    new MutationObserver(() => {
      if (!window.__times.closed && !document.querySelector("[aria-modal=true]")) window.__times.closed = performance.now();
      if (!window.__times.told && document.querySelector(".role-lost-region .role-lost")) window.__times.told = performance.now();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await reread(page);
  await expect(notice(page)).toBeVisible();
  const times = await page.evaluate(() => window.__times);
  expect(times.told - times.closed).toBeGreaterThanOrEqual(90);
});

// The controls not checked above (SCRUM-274).
test("Settings with an SMTP server and Agent access: the server's fields and the access choice are held", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/settings"), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const reply = await route.fetch();
    const body = await reply.json();
    const saved = { savedByName: "Sam Saver", savedAt: new Date().toISOString() };
    Object.assign(body.email, { service: "smtp", sender: "surveys@example.test", key: null, smtp: { host: "mail.example.test", encryption: "tls", port: 465, user: "surveys" }, password: saved });
    await route.fulfill({ response: reply, json: body });
  });
  const admin = await openAsAdministrator(page, playwright, testInfo, "smtp", "/administration/settings");
  const section = page.locator(".settings");
  const mail = section.locator("form").nth(2);
  const serverBox = mail.locator("input[type=text]").first();
  const encryption = mail.locator("select").nth(1);
  const port = mail.getByLabel("Port");
  const user = mail.getByLabel("User name");
  const access = section.locator("form").last().getByRole("radio");
  await expect(serverBox).toHaveValue("mail.example.test");
  await expect(port).toBeVisible();
  const value = await encryption.inputValue();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  for (const field of [serverBox, port, user]) {
    await expect(field).toHaveAttribute("readonly", "");
    await expect(field).toHaveAccessibleDescription(new RegExp(REASON));
  }
  await expectHeld(encryption, access.first(), access.nth(1));
  await choose(encryption, value === "tls" ? "starttls" : "tls");
  await expect(encryption).toHaveValue(value);
  const checkedIndex = (await access.first().isChecked()) ? 0 : 1;
  await access.nth(1 - checkedIndex).click({ force: true });
  await expect(access.nth(checkedIndex)).toBeChecked();
});

test("Activity: Person and To are held, and older entries' Try again too", async ({ page, playwright }, testInfo) => {
  const at = new Date(Date.now() - 1000).toISOString();
  const entry = {
    id: 1, at, lastAt: at, kind: "name_changed", actor: { kind: "account", id: "mock-actor", name: "Mocked Actor", email: "mocked.actor@harbourside.example", via: null },
    subject: null, project: null, networkAddress: null, count: 1, detail: { from: "Old name", to: "New name" }, accounts: [],
  };
  await page.route(pathIs("/api/v1/activity"), (route) => (new URL(route.request().url()).searchParams.has("before")
    ? route.abort("failed") : route.fulfill(jsonReply({ entries: [entry], next: `${Date.parse(at)}.1` }))));
  const admin = await openAsAdministrator(page, playwright, testInfo, "older", "/administration/activity");
  const section = page.locator(".activity");
  await section.getByRole("button", { name: "Show older entries" }).click();
  const retry = section.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await demote(page, playwright, admin);
  const person = section.locator("select").first();
  const to = section.getByLabel("To", { exact: true });
  await expectHeld(retry, person);
  await expect(to).toHaveAttribute("readonly", "");
  const reads = watchReads(page);
  await pressAll(retry);
  const options = await person.locator("option").evaluateAll((list) => list.map((option) => option.value));
  await choose(person, options[1]);
  await expect(person).toHaveValue("");
  expect(reads).toEqual([]);
});

test("Detail: the Try again of an administrator count that failed is held", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const target = await accountThroughApi(playwright, origin, { email: emailFor("counted", testInfo), name: "Cal Counted", role: "administrator" });
  const { id } = await asSecond(playwright, origin, (api) => api.entry(target.email));
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "count", `${USERS_PATH}/${id}`);
  const retry = page.locator(".user-detail").getByRole("button", { name: "Try again" }).first();
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await demote(page, playwright, admin);
  await expectHeld(retry);
  const reads = watchReads(page);
  await pressAll(retry);
  expect(reads).toEqual([]);
});

// Branches kept for what was entered (SCRUM-274).
test("Projects, a refused read with the form open and no table yet: the failure line stays, and the table is read when the role returns", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/projects/all"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "refusedback", "/administration/projects");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/projects/all"));
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Typed project name");
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await retry.click();
  await expect(page.getByText("Only an administrator can do this.")).toBeVisible();
  await expect(notice(page)).toBeVisible();
  const reads = watchReads(page);
  await promote(page, playwright, admin);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Project name" })).toHaveValue("Typed project name");
  await settle(page);
  expect(reads, "one read").toEqual(["/api/v1/projects/all"]);
});

for (const during of ["Show older entries", "an export"]) {
  test(`Activity, refused during ${during} with filters entered: the section and the filters stay`, async ({ page, playwright }, testInfo) => {
    await mockActivity(page);
    const admin = await openAsAdministrator(page, playwright, testInfo, `during${during.length}`, "/administration/activity");
    const section = page.locator(".activity");
    await expect(section.getByRole("button", { name: "Show older entries" })).toBeVisible();
    await section.getByLabel("From").fill("2026-01-05");
    await page.unroute(pathIs("/api/v1/activity"));
    await page.route(pathIs("/api/v1/activity"), (route) => route.fulfill(adminOnly()));
    await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
    await section.getByRole("button", { name: during === "an export" ? "Export CSV" : during }).click();
    await expect(notice(page)).toBeVisible();
    await expect(section.getByLabel("From")).toHaveValue("2026-01-05");
    await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
    await expect(section.getByRole("table")).toBeVisible();
  });
}

test("Settings, a read refused after a dialog closes keeps what was entered", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await openAsAdministrator(page, playwright, testInfo, "settingsmerge", "/administration/settings");
  const name = page.getByRole("textbox", { name: "Installation name" });
  await name.fill("Typed installation name");
  await asSecond(playwright, origin, async (api) => api.post("/api/v1/accounts/sign-out", { userId: (await api.entry(admin.email)).id }));
  await reread(page);
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await page.route(pathIs("/api/v1/settings"), (route) => route.fulfill(adminOnly()));
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/settings");
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await read;
  await settle(page);
  await expect(name).toHaveValue("Typed installation name");
  await expect(page.locator(".settings").getByText(STANDARD_ONLY)).toHaveCount(0);
});

/** Holds the page's first request to `path` until `answer(reply)`; later ones go through. */
async function holdFirstRead(page, path) {
  let arrived;
  const route = new Promise((resolve) => { arrived = resolve; });
  let taken = false;
  await page.route(pathIs(path), (each) => {
    if (taken) return each.fallback();
    taken = true;
    arrived(each);
    return undefined;
  });
  return { answer: async (reply) => (await route).fulfill(reply), arrived: () => route };
}

test("Role back: Activity opened as the role goes, the people are read again", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await openAsAdministrator(page, playwright, testInfo, "peopleback");
  const held = [];
  for (const path of ["/api/v1/activity", "/api/v1/accounts"]) await page.route(pathIs(path), (route) => { held.push(route); });
  await page.goto(`${origin}/administration/activity`);
  await expect.poll(() => held.length).toBeGreaterThanOrEqual(2);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await Promise.all(held.map((route) => route.continue()));
  for (const path of ["/api/v1/activity", "/api/v1/accounts"]) await page.unroute(pathIs(path));
  const section = page.locator(".activity");
  await expect(section.getByText(STANDARD_ONLY)).toBeVisible();
  await promote(page, playwright, admin);
  const person = section.locator("select").first();
  await expect.poll(() => person.locator("option").count()).toBeGreaterThan(1);
  await expect(section.getByText("People could not be loaded", { exact: false })).toHaveCount(0);
});

/** One entry a page, and always an older one: `ids` differ by the cursor, so rows can be told apart. */
async function mockOlderActivity(page) {
  const at = new Date(Date.now() - 1000).toISOString();
  await page.route(pathIs("/api/v1/activity"), (route) => {
    const older = new URL(route.request().url()).searchParams.has("before");
    const entry = {
      id: older ? 1 : 2, at, lastAt: at, kind: "name_changed", actor: { kind: "account", id: "mock-actor", name: "Mocked Actor", email: "mocked.actor@harbourside.example", via: null },
      subject: null, project: null, networkAddress: null, count: 1, detail: { from: "Old name", to: "New name" }, accounts: [],
    };
    return route.fulfill(jsonReply({ entries: [entry], next: `${Date.parse(at)}.1` }));
  });
}

test("Role back: a loaded Activity log is not read again; the older rows and the focus stay", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "keptrows", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await older.click();
  await expect(section.locator("tbody tr")).toHaveCount(2);
  await older.focus();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const reads = watchReads(page);
  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await settle(page);
  expect(reads, "nothing to read").toEqual([]);
  await expect(section.locator("tbody tr")).toHaveCount(2);
  await expect(older).toBeFocused();
});

test("Role back: a dialog closed while the role was lost has the loaded Activity log read in place", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "inplace", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await expect(older).toBeVisible();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const requireTwoStep = (required) => asSecond(playwright, origin, async (api) => {
    const { id, version } = await api.entry(admin.email);
    await api.post("/api/v1/accounts/two-step/require", { userId: id, version, required });
  });
  await requireTwoStep(true);
  await reread(page);
  const dialog = page.getByRole("dialog", { name: "Set up two-step verification" });
  await expect(dialog).toBeVisible();
  await requireTwoStep(false);
  await reread(page);
  await expect(dialog).toHaveCount(0);
  await older.focus();
  const reads = watchReads(page);
  await page.evaluate(() => {
    window.__tableGone = false;
    new MutationObserver(() => { if (!document.querySelector(".activity table")) window.__tableGone = true; }).observe(document.body, { childList: true, subtree: true });
  });
  await promote(page, playwright, admin);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/activity").length).toBe(1);
  await settle(page);
  expect(await page.evaluate(() => window.__tableGone), "the table stayed").toBe(false);
  await expect(older).toBeFocused();
});

test("Role back: Activity's older read refused late does not replace the section", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "lateolder", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await expect(older).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/activity");
  await older.click();
  await held.arrived();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  const refusal = page.waitForResponse((response) => new URL(response.url()).searchParams.has("before"));
  await held.answer(adminOnly());
  await refusal;
  await settle(page);
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
  await expect(section.getByRole("button", { name: "Try again" })).not.toHaveAttribute("aria-disabled", "true");
});

test("Role back: a Settings Reload refused late does not replace the section", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/settings/sign-in"), (route) => route.fulfill(refused("settings_changed", "These settings were changed meanwhile.", 409)));
  const admin = await openAsAdministrator(page, playwright, testInfo, "latereload", "/administration/settings");
  const signIn = page.locator(".settings form").nth(1);
  await signIn.locator("button[type=submit]").click();
  const reload = signIn.getByRole("button", { name: "Reload" });
  await expect(reload).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/settings");
  await reload.click();
  await held.arrived();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const reread = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/settings");
  await promote(page, playwright, admin);
  await reread;
  const session = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH);
  await held.answer(adminOnly());
  await session;
  await settle(page);
  await expect(page.locator(".settings").getByText(STANDARD_ONLY)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Installation name" })).toBeVisible();
});

test("Projects: a field's refusal that comes while the role is lost keeps the reason, and stays described when the role returns", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "fielderror", "/administration/projects");
  const section = page.locator(".administration-section");
  await section.getByRole("button", { name: "Create project" }).click();
  const name = section.getByRole("textbox", { name: "Project name" });
  await name.fill("Refused name");
  const held = await holdFirstRead(page, "/api/v1/projects");
  await section.locator("button[type=submit]").click();
  await held.arrived();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await held.answer(jsonReply({ error: { code: "invalid_input", message: "That name cannot be used.", field: "name" } }, 400));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(/That name cannot be used\..*You are no longer an administrator|You are no longer an administrator.*That name cannot be used\./);
  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await expect(name).toHaveAccessibleDescription(/That name cannot be used\./);
  await expect(name).not.toHaveAccessibleDescription(new RegExp(REASON));
});

test("A dialog closing with the same session read that gives the role back: each read once", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await standard(playwright, origin, "oncetarget", testInfo, "Ona Target");
  const { id } = await asSecond(playwright, origin, (api) => api.entry(person.email));
  const admin = await openAsAdministrator(page, playwright, testInfo, "once", `${USERS_PATH}/${id}`);
  // Something typed, so that the ended session draws its dialog over the page.
  await page.locator(".user-detail").getByRole("textbox", { name: "Name" }).fill("Ona Typed");
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await asSecond(playwright, origin, async (api) => {
    await api.post("/api/v1/accounts/sign-out", { userId: (await api.entry(admin.email)).id });
  });
  await reread(page);
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  const reads = watchReads(page);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/accounts/detail").length).toBeGreaterThan(0);
  await settle(page);
  expect(reads.sort(), "each read once").toEqual(["/api/v1/accounts", "/api/v1/accounts/detail"]);
});

const requireTwoStepOf = (playwright, admin) => (required) => asSecond(playwright, admin.origin, async (api) => {
  const { id, version } = await api.entry(admin.email);
  await api.post("/api/v1/accounts/two-step/require", { userId: id, version, required });
});

/** A dialog closes over the page: the set-up one opens and goes. */
async function dialogWhileLost(page, playwright, admin) {
  const requireTwoStep = requireTwoStepOf(playwright, admin);
  await requireTwoStep(true);
  await reread(page);
  const dialog = page.getByRole("dialog", { name: "Set up two-step verification" });
  await expect(dialog).toBeVisible();
  await requireTwoStep(false);
  await reread(page);
  await expect(dialog).toHaveCount(0);
}

test("Role back: the invite panel's projects read again fails, so the standard user's list is not left as the whole one", async ({ page, playwright }, testInfo) => {
  await secondServerProjects(playwright, server(testInfo).origin, [`Role back unread ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "unread");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => /\/assets\/InvitePanel-[^/]*\.js$/.test(url.pathname), async (route) => {
    await held;
    await route.continue();
  });
  await inviteButton(page).click();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  release();
  const panel = invitePanel(page);
  await expect(panel.getByText("There are no projects yet.")).toBeVisible();
  await page.route(pathIs("/api/v1/projects"), (route) => route.abort("failed"));
  await promote(page, playwright, admin);
  await expect(panel.getByText("Projects could not be loaded", { exact: false })).toBeVisible();
  await expect(panel.getByText("There are no projects yet.")).toHaveCount(0);
});

test("Role back: an older Activity read refused late says so and keeps focus on its Try again", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "olderwords", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await expect(older).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/activity");
  await older.focus();
  await page.keyboard.press("Enter");
  await held.arrived();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await promote(page, playwright, admin);
  await expect(notice(page)).toHaveCount(0);
  await held.answer(adminOnly());
  await expect(section.getByRole("alert")).toBeVisible();
  await expect(section.getByRole("button", { name: "Try again" })).toBeFocused();
});

test("Role back: a members read sent before the refused one does not bring the old row back", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Role back stale ${testInfo.project.name}`]);
  const person = await standard(playwright, origin, "stalemember", testInfo, "Bel Member");
  const { id } = await asSecond(playwright, origin, (api) => api.entry(person.email));
  await asSecond(playwright, origin, (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: id, role: "viewer" }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "stale", `/administration/projects/${project.id}`);
  const section = page.locator(".project-members");
  const makeEditor = section.getByRole("button", { name: /^Make Editor.*Bel Member/ });
  await expect(makeEditor).toBeVisible();
  let arrived;
  const stale = new Promise((resolve) => { arrived = resolve; });
  let taken = false;
  await page.route(pathIs("/api/v1/project/members"), async (route) => {
    if (taken) return route.fallback();
    taken = true;
    const response = await route.fetch();
    arrived(() => route.fulfill({ response }));
    return undefined;
  });
  // A dialog closes: the members are read in place, and that read stays out.
  await dialogWhileLost(page, playwright, admin);
  const answerStale = await stale;
  const held = await holdSend(page, "/api/v1/project/members/role");
  await makeEditor.click();
  const answer = await held.send();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await answer();
  await expect(section.getByText("Bel Member is now an Editor.", { exact: false })).toBeVisible();
  await expect(makeEditor).toHaveCount(0);
  const late = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/members" && response.request().method() === "GET");
  await answerStale();
  await late;
  await settle(page);
  await expect(makeEditor).toHaveCount(0);
});

test("Role back: a read in place refused after a second return is made again", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "twicelost", "/administration/activity");
  const section = page.locator(".activity");
  await expect(section.locator("tbody tr")).toHaveCount(1);
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await dialogWhileLost(page, playwright, admin);
  const held = await holdFirstRead(page, "/api/v1/activity");
  await promote(page, playwright, admin);
  await held.arrived();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  const reads = watchReads(page);
  await promote(page, playwright, admin);
  await expect.poll(() => reads.filter((path) => path === "/api/v1/activity").length).toBe(1);
  await held.answer(adminOnly());
  await settle(page);
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
  await expect(section.getByRole("table")).toBeVisible();
});

test("Role back: a read in place keeps focus from a failed older page's Try again", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "olderfocus", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await expect(older).toBeVisible();
  const fail = (url) => url.pathname === "/api/v1/activity" && url.searchParams.has("before");
  await page.route(fail, (route) => route.abort("failed"));
  await older.click();
  const retry = section.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute(fail);
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await dialogWhileLost(page, playwright, admin);
  await retry.focus();
  await promote(page, playwright, admin);
  await expect(retry).toHaveCount(0);
  await expect(older).toBeFocused();
});

test("Role back: the focused Try again of a refused Activity log gives focus to what replaces it", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "logfocus", "/administration/activity");
  const section = page.locator(".activity");
  await expect(section.locator("table")).toBeVisible();
  await section.locator("select").nth(1).selectOption({ index: 1 });
  await asSecond(playwright, admin.origin, (api) => api.setRole(admin.email, "standard"));
  await section.getByRole("button", { name: "Apply filters" }).click();
  await expect(notice(page)).toBeVisible();
  const retry = section.getByRole("button", { name: "Try again" });
  await retry.focus();
  await promote(page, playwright, admin);
  await expect(retry).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest(".activity")))).toBe(true);
});

for (const [what, path, route, heading] of [
  ["Projects", "/administration/projects", "/api/v1/projects/all", (page) => page.locator(".administration-section h2")],
  ["Settings", "/administration/settings", "/api/v1/settings", (page) => page.getByRole("heading", { name: "Settings", level: 2 })],
  ["Users", USERS_PATH, "/api/v1/accounts", (page) => page.getByRole("heading", { name: "Users", level: 2 })],
  ["a person's page", `${USERS_PATH}/`, "/api/v1/accounts/detail", (page) => page.locator(".user-detail h2")],
]) {
  test(`Role back: the focused Try again of ${what} gives focus to the heading`, async ({ page, playwright }, testInfo) => {
    const label = `focus${what.replace(/\W/g, "").toLowerCase()}`;
    let address = path;
    if (path.endsWith("/")) {
      const { origin } = server(testInfo);
      const person = await standard(playwright, origin, "focustarget", testInfo, "Fay Target");
      address += (await asSecond(playwright, origin, (api) => api.entry(person.email))).id;
    }
    await page.route(pathIs(route), (each) => each.abort("failed"));
    const admin = await openAsAdministrator(page, playwright, testInfo, label, address);
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await page.unroute(pathIs(route));
    await demote(page, playwright, admin);
    await expect(notice(page)).toBeVisible();
    await retry.focus();
    await promote(page, playwright, admin);
    await expect(retry).toHaveCount(0);
    await expect(heading(page)).toBeFocused();
  });
}

test("Role back: the focused Try again of an administrator count gives focus to its control", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const target = await accountThroughApi(playwright, origin, { email: emailFor("focuscounted", testInfo), name: "Cas Counted", role: "administrator" });
  const { id } = await asSecond(playwright, origin, (api) => api.entry(target.email));
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "focuscount", `${USERS_PATH}/${id}`);
  const retry = page.locator(".user-detail").getByRole("button", { name: "Try again" }).first();
  await expect(retry).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await retry.focus();
  await promote(page, playwright, admin);
  await expect(retry).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change role" })).toBeFocused();
});

for (const [part, route, heading] of [
  ["project", "/api/v1/project", (section) => section.getByRole("heading", { level: 2 })],
  ["members", "/api/v1/project/members", (section) => section.getByRole("heading", { name: "Members", level: 3 })],
  ["people", "/api/v1/accounts", (section) => section.getByRole("heading", { name: "Add a member" })],
]) {
  test(`Role back: the focused Try again of a failed ${part} read gives focus to its heading`, async ({ page, playwright }, testInfo) => {
    const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role back ${part} focus ${testInfo.project.name}`]);
    await page.route(pathIs(route), (each) => each.abort("failed"));
    const admin = await openAsAdministrator(page, playwright, testInfo, `part${part}`, `/administration/projects/${project.id}`);
    const section = page.locator(".project-members");
    const retry = section.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await page.unroute(pathIs(route));
    await demote(page, playwright, admin);
    await expect(notice(page)).toBeVisible();
    await retry.focus();
    await promote(page, playwright, admin);
    await expect(retry).toHaveCount(0);
    await expect(heading(section)).toBeFocused();
  });
}

for (const answer of ["refused late", "answered"]) {
  test(`Activity: an older read ${answer} after focus moved to a filter leaves it there`, async ({ page, playwright }, testInfo) => {
    await mockOlderActivity(page);
    const admin = await openAsAdministrator(page, playwright, testInfo, `moved${answer.length}`, "/administration/activity");
    const section = page.locator(".activity");
    const older = section.getByRole("button", { name: "Show older entries" });
    await expect(older).toBeVisible();
    const held = await holdFirstRead(page, "/api/v1/activity");
    await older.click();
    await held.arrived();
    if (answer === "refused late") {
      await demote(page, playwright, admin);
      await expect(notice(page)).toBeVisible();
      await promote(page, playwright, admin);
      await expect(notice(page)).toHaveCount(0);
    }
    const from = section.getByLabel("From");
    await from.focus();
    if (answer === "refused late") {
      await held.answer(adminOnly());
      await expect(section.getByRole("alert")).toBeVisible();
    } else {
      await (await held.arrived()).fallback();
      await expect(section.locator("tbody tr")).toHaveCount(2);
    }
    await settle(page);
    await expect(from).toBeFocused();
  });
}

test("Role back: the line of a cancel that got no answer stays when the focused Try again is taken as pressed", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email: emailFor("keptline", testInfo), name: "Una Kept", role: "standard", projects: [] }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "keptusers");
  const cancel = page.getByRole("button", { name: /Cancel.*Una Kept/ });
  await expect(cancel).toBeVisible();
  await page.route(pathIs("/api/v1/invitations/cancel"), (route) => route.abort("failed"));
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  await cancel.click();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await promote(page, playwright, admin);
  await expect(cancel).toBeVisible();
  await settle(page);
  await expect(page.locator("main [role=status]").filter({ hasText: "No answer" })).toHaveCount(1);
});

test("Role back: \"Project created.\" stays when the focused Try again is taken as pressed", async ({ page, playwright }, testInfo) => {
  await page.route(pathIs("/api/v1/projects/all"), (route) => route.abort("failed"));
  const admin = await openAsAdministrator(page, playwright, testInfo, "keptcreated", "/administration/projects");
  const section = page.locator(".administration-section");
  const retry = section.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await section.getByRole("button", { name: "Create project" }).click();
  await section.getByRole("textbox", { name: "Project name" }).fill(`Kept line ${testInfo.project.name} ${testInfo.repeatEachIndex}`);
  await section.locator("button[type=submit]").click();
  await expect(section.getByText("Project created.")).toBeVisible();
  await page.unroute(pathIs("/api/v1/projects/all"));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await retry.focus();
  await promote(page, playwright, admin);
  await expect(retry).toHaveCount(0);
  await expect(section.getByRole("table")).toBeVisible();
  await settle(page);
  await expect(section.getByText("Project created.")).toBeVisible();
});

test("Role back: Show older entries is held while the read in place is out", async ({ page, playwright }, testInfo) => {
  await mockOlderActivity(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "heldolder", "/administration/activity");
  const section = page.locator(".activity");
  const older = section.getByRole("button", { name: "Show older entries" });
  await expect(older).toBeVisible();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await dialogWhileLost(page, playwright, admin);
  const held = await holdFirstRead(page, "/api/v1/activity");
  await promote(page, playwright, admin);
  await held.arrived();
  await expect(notice(page)).toHaveCount(0);
  await expect(older).toHaveAttribute("aria-disabled", "true");
  await older.focus();
  const reads = watchReads(page);
  await page.keyboard.press("Enter");
  await settle(page);
  expect(reads).toEqual([]);
  await (await held.arrived()).fallback();
  await expect(older).not.toHaveAttribute("aria-disabled", "true");
  await expect(older).toBeFocused();
});

test("Role back: the line of a cancel that got no answer goes when the read shows the link gone", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email: emailFor("goneline", testInfo), name: "Una Gone", role: "standard", projects: [] }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "goneusers");
  const cancel = page.getByRole("button", { name: /Cancel.*Una Gone/ });
  await expect(cancel).toBeVisible();
  // The cancel lands and its reply is lost.
  await page.route(pathIs("/api/v1/invitations/cancel"), async (route) => {
    await route.fetch();
    await route.abort("failed");
  });
  await page.route(pathIs("/api/v1/accounts"), (route) => route.abort("failed"));
  await cancel.click();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await page.unroute(pathIs("/api/v1/accounts"));
  await promote(page, playwright, admin);
  await expect(page.getByRole("heading", { name: "Users", level: 2 })).toBeFocused();
  await expect(cancel).toHaveCount(0);
  await expect(page.locator("main [role=status]").filter({ hasText: "no answer" })).toHaveCount(0);
});

test("Role back: a focused no-answer line whose link has gone since gives focus to the Users heading", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations", { email: emailFor("laterline", testInfo), name: "Una Later", role: "standard", projects: [] }));
  const admin = await openAsAdministrator(page, playwright, testInfo, "laterusers");
  const cancel = page.getByRole("button", { name: /Cancel.*Una Later/ });
  await expect(cancel).toBeVisible();
  // The cancel does not reach the server: the read after it still lists the link.
  let linkId;
  await page.route(pathIs("/api/v1/invitations/cancel"), (route) => {
    linkId = route.request().postDataJSON().linkId;
    return route.abort("failed");
  });
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/accounts");
  await cancel.click();
  await read;
  await settle(page);
  const line = page.locator("main [role=status]").filter({ hasText: "no answer" });
  await expect(line).toBeFocused();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await asSecond(playwright, origin, (api) => api.post("/api/v1/invitations/cancel", { linkId }));
  await promote(page, playwright, admin);
  await expect(cancel).toHaveCount(0);
  await expect(line).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Users", level: 2 })).toBeFocused();
});

/** Holds the panel's code until the answered function is called, so that the panel opens after what comes first. */
async function holdPanelCode(page) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => /\/assets\/InvitePanel-[^/]*\.js$/.test(url.pathname), async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

/** Sends the panel's invitation and answers with the projects it named. */
async function sendInvitation(page, panel, label, testInfo) {
  await panel.getByRole("textbox", { name: "Email" }).fill(emailFor(label, testInfo));
  await panel.getByRole("textbox", { name: "Name" }).fill("Ivy Invited");
  const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/invitations" && request.method() === "POST");
  await panel.getByRole("button", { name: "Create invitation" }).click();
  return (await sent).postDataJSON().projects;
}

test("Role back: a project chosen while the read again is out is kept and sent when that read fails", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Role back chosen ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "chosenown");
  // A member's project is on the list the person has as a standard user too.
  await asSecond(playwright, origin, async (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: (await api.entry(admin.email)).id, role: "viewer" }));
  const release = await holdPanelCode(page);
  await inviteButton(page).click();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  release();
  const panel = invitePanel(page);
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await expect(editor).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/projects");
  await promote(page, playwright, admin);
  const read = await held.arrived();
  await editor.check();
  await read.abort("failed");
  await expect(panel.getByText(PARTIAL)).toBeVisible();
  await expect(panel.getByText("Projects could not be loaded", { exact: false })).toHaveCount(0);
  await expect(editor).toBeChecked();
  expect(await sendInvitation(page, panel, "chosenowninvitee", testInfo)).toEqual([{ projectId: project.id, role: "editor" }]);
});

test("Role back: a list read while the role is lost does not take a choice made before", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Role back before ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "chosenbefore");
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await editor.check();
  // A send whose refusal, a chosen project gone, has the list read again once the role is lost.
  await panel.getByRole("textbox", { name: "Email" }).fill(emailFor("beforeinvitee", testInfo));
  await panel.getByRole("textbox", { name: "Name" }).fill("Ivy Invited");
  const send = await holdFirstRead(page, "/api/v1/invitations");
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await send.arrived();
  await demote(page, playwright, admin);
  await expect(notice(panel)).toBeVisible();
  const again = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/projects");
  await send.answer(refused("project_not_found", "That project was not found.", 404));
  await again;
  await settle(page);
  await expect(editor).toBeChecked();
  await page.route(pathIs("/api/v1/projects"), (route) => route.abort("failed"));
  const failed = page.waitForEvent("requestfailed");
  await promote(page, playwright, admin);
  await failed;
  await settle(page);
  await expect(editor).toBeChecked();
  await page.unroute(pathIs("/api/v1/invitations"));
  expect(await sendInvitation(page, panel, "beforeinvitee", testInfo)).toEqual([{ projectId: project.id, role: "editor" }]);
});

/**
 * Lets a test hold one of the page's own GETs and answer it, from the page, as React has drawn the
 * role's return and before its effects run: a MutationObserver is told between the two.
 */
async function holdInPage(page) {
  await page.addInitScript(() => {
    const send = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
      if (window.__fail === pathname) return Promise.reject(new TypeError("failed"));
      if (window.__hold !== pathname || (init?.method ?? "GET") !== "GET") return send(input, init);
      window.__hold = null;
      return new Promise((resolve) => {
        const reply = (status, body) => resolve({
          ok: status === 200, status, headers: new Headers(),
          json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)),
        });
        window.__refuse = () => reply(403, { error: { code: "administrator_only", message: "Only an administrator can do this." } });
        window.__answer = (body) => reply(200, body);
      });
    };
  });
}

/** From now, the held read is refused as the notice goes, and `thenFail`'s later reads fail. */
const refuseAsTheRoleReturns = (page, thenFail = null) => page.evaluate((path) => {
  new MutationObserver((_records, observer) => {
    if (document.querySelector(".role-lost")) return;
    observer.disconnect();
    window.__fail = path;
    window.__refused = true;
    window.__refuse();
  }).observe(document.body, { childList: true, subtree: true });
}, thenFail);

test("Role back: a members refusal answered before the return's reads start does not leave the standard user's text", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Role back moment ${testInfo.project.name}`]);
  await holdInPage(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "moment", "/administration");
  await page.addInitScript(() => { window.__hold = "/api/v1/project/members"; });
  await page.goto(`${origin}/administration/projects/${project.id}`);
  await page.waitForFunction(() => Boolean(window.__refuse));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await refuseAsTheRoleReturns(page);
  await promote(page, playwright, admin);
  await page.waitForFunction(() => window.__refused);
  const section = page.locator(".project-members");
  await expect(section.getByRole("heading", { name: project.name })).toBeVisible();
  await expect(section.getByRole("combobox")).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
});

test("Role back: a Settings refusal answered before the return's read starts does not stay when that read fails", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await holdInPage(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "settingsmoment", "/administration/settings");
  const section = page.locator(".settings");
  await expect(section.getByRole("textbox", { name: "Installation name" })).toBeVisible();
  // A dialog closes: the settings are read again, and that read stays out.
  await page.evaluate(() => { window.__hold = "/api/v1/settings"; });
  await dialogWhileLost(page, playwright, { ...admin, origin });
  await page.waitForFunction(() => Boolean(window.__refuse));
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await refuseAsTheRoleReturns(page, "/api/v1/settings");
  await promote(page, playwright, admin);
  await page.waitForFunction(() => window.__refused);
  await settle(page);
  await expect(section.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY)).toHaveCount(0);
});

test("Role back: a projects read sent before the loss cannot take the project made meanwhile out of the table", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "madekept", "/administration/projects");
  const section = page.locator(".administration-section");
  await expect(section.getByRole("table").or(section.getByText("There are no projects", { exact: false }))).toBeVisible();
  // A dialog closes: the table is read again. That read is made now, and answered later.
  let arrived;
  const stale = new Promise((resolve) => { arrived = resolve; });
  let taken = false;
  await page.route(pathIs("/api/v1/projects/all"), async (route) => {
    if (taken) return route.fallback();
    taken = true;
    const response = await route.fetch();
    arrived(() => route.fulfill({ response }));
    return undefined;
  });
  await dialogWhileLost(page, playwright, admin);
  const answerStale = await stale;
  await section.getByRole("button", { name: "Create project" }).click();
  const projectName = `Made kept ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await section.getByRole("textbox", { name: "Project name" }).fill(projectName);
  const held = await holdSend(page, "/api/v1/projects");
  await section.locator("button[type=submit]").click();
  const answer = await held.send();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await answer();
  await expect(section.getByRole("link", { name: projectName })).toBeVisible();
  const late = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/projects/all");
  await answerStale();
  await late;
  await settle(page);
  await expect(section.getByRole("link", { name: projectName })).toBeVisible();
});

/** A project the administrator is a member of, so that it is on their list as a standard user too; and the panel opened by `open`. */
async function memberProject(page, playwright, testInfo, label) {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Role back ${label} ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, label);
  await asSecond(playwright, origin, async (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: (await api.entry(admin.email)).id, role: "viewer" }));
  return { project, admin };
}

/** The panel, opened as the role goes: its list is the person's own. */
async function openPanelAsRoleGoes(page, playwright, admin) {
  const release = await holdPanelCode(page);
  await inviteButton(page).click();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  release();
  return invitePanel(page);
}

test("Role back: a chosen project that a cut list leaves out stays, keeps focus and is sent", async ({ page, playwright }, testInfo) => {
  const { project, admin } = await memberProject(page, playwright, testInfo, "cutlist");
  const panel = await openPanelAsRoleGoes(page, playwright, admin);
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await expect(editor).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/projects");
  await promote(page, playwright, admin);
  const read = await held.arrived();
  await editor.check();
  await editor.focus();
  const response = await read.fetch();
  const body = await response.json();
  await read.fulfill({ response, json: { ...body, projects: body.projects.filter((each) => each.id !== project.id), projectsTruncated: true } });
  await expect(panel.getByText("Only the first", { exact: false })).toBeVisible();
  await expect(editor).toBeChecked();
  await expect(editor).toBeFocused();
  expect(await sendInvitation(page, panel, "cutlistinvitee", testInfo)).toEqual([{ projectId: project.id, role: "editor" }]);
});

test("Role back: a failed read keeps the rows of the standard user's list, and focus on one with nothing chosen", async ({ page, playwright }, testInfo) => {
  const { project, admin } = await memberProject(page, playwright, testInfo, "unchosen");
  const panel = await openPanelAsRoleGoes(page, playwright, admin);
  const row = panel.getByRole("radiogroup", { name: project.name });
  await expect(row).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/projects");
  await promote(page, playwright, admin);
  const read = await held.arrived();
  await row.getByRole("radio", { name: "Editor" }).check();
  await row.getByRole("radio", { name: "Not added" }).check();
  await row.getByRole("radio", { name: "Not added" }).focus();
  await read.abort("failed");
  await expect(panel.getByText(PARTIAL)).toBeVisible();
  await expect(row.getByRole("radio", { name: "Not added" })).toBeFocused();
});

for (const member of [true, false]) {
  test(`Role back: a list read before the page knew of the loss is not taken as the whole one (${member ? "with a project" : "empty"})`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    const [project] = await secondServerProjects(playwright, origin, [`Role back early ${member} ${testInfo.project.name}`]);
    const admin = await openAsAdministrator(page, playwright, testInfo, `early${member}`);
    if (member) await asSecond(playwright, origin, async (api) => api.post("/api/v1/project/members", { projectId: project.id, memberId: (await api.entry(admin.email)).id, role: "viewer" }));
    // The role is gone on the server; the page has not heard.
    await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
    await openInvitePanel(page);
    const panel = invitePanel(page);
    const shown = member ? panel.getByRole("radiogroup", { name: project.name }) : panel.getByText("There are no projects yet.");
    await expect(shown).toBeVisible();
    await reread(page);
    await expect(notice(panel)).toBeVisible();
    await page.route(pathIs("/api/v1/projects"), (route) => route.abort("failed"));
    await promote(page, playwright, admin);
    if (member) {
      await expect(panel.getByText(PARTIAL)).toBeVisible();
      await expect(shown).toBeVisible();
    } else {
      await expect(panel.getByText("Projects could not be loaded", { exact: false })).toBeVisible();
      await expect(shown).toHaveCount(0);
    }
  });
}

for (const answer of ["a list", "a refusal"]) {
  test(`Role back: the table's first read, answered with ${answer} after the project made as the role is lost, keeps that project`, async ({ page, playwright }, testInfo) => {
    const [other] = await secondServerProjects(playwright, server(testInfo).origin, [`Already there ${answer} ${testInfo.project.name}`]);
    let arrived;
    const first = new Promise((resolve) => { arrived = resolve; });
    let taken = false;
    await page.route(pathIs("/api/v1/projects/all"), async (route) => {
      if (taken) return route.fallback();
      taken = true;
      const response = await route.fetch();
      arrived(() => route.fulfill(answer === "a list" ? { response } : adminOnly()));
      return undefined;
    });
    const admin = await openAsAdministrator(page, playwright, testInfo, `first${answer.length}`, "/administration/projects");
    const answerFirst = await first;
    const section = page.locator(".administration-section");
    await section.getByRole("button", { name: "Create project" }).click();
    const projectName = `Made first ${answer} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
    await section.getByRole("textbox", { name: "Project name" }).fill(projectName);
    const held = await holdSend(page, "/api/v1/projects");
    await section.locator("button[type=submit]").click();
    const create = await held.send();
    await demote(page, playwright, admin);
    await expect(notice(page)).toBeVisible();
    await create();
    await expect(section.getByRole("link", { name: projectName })).toBeVisible();
    const late = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/projects/all");
    await answerFirst();
    await late;
    await settle(page);
    await expect(section.getByRole("link", { name: projectName })).toBeVisible();
    if (answer === "a list") {
      await expect(section.getByRole("link", { name: other.name })).toBeVisible();
      await expect(section.getByText("Projects could not be loaded", { exact: false })).toHaveCount(0);
    }
  });
}

test("Role back: after a chosen project was gone, a cut list read with the role held does not keep it", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Gone from cut ${testInfo.project.name}`]);
  await openAsAdministrator(page, playwright, testInfo, "gonecut");
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const row = panel.getByRole("radiogroup", { name: project.name });
  await row.getByRole("radio", { name: "Editor" }).check();
  await page.route(pathIs("/api/v1/invitations"), (route) => route.fulfill(refused("project_not_found", "That project was not found.", 404)));
  await page.route(pathIs("/api/v1/projects"), async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, projects: body.projects.filter((each) => each.id !== project.id), projectsTruncated: true } });
  });
  expect(await sendInvitation(page, panel, "goneinvitee", testInfo)).toEqual([{ projectId: project.id, role: "editor" }]);
  await expect(panel.getByText("Only the first", { exact: false })).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("Role back: a projects read answered between the return's drawing and its reads is not taken as the whole list", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Own in the moment ${testInfo.project.name}`]);
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const list = await (await api.get(`${origin}/api/v1/projects`, { headers: APP })).json();
  await api.dispose();
  list.projects = list.projects.filter((each) => each.id === project.id);
  await holdInPage(page);
  const admin = await openAsAdministrator(page, playwright, testInfo, "ownmoment");
  await page.evaluate(() => { window.__hold = "/api/v1/projects"; });
  await openInvitePanel(page);
  await page.waitForFunction(() => Boolean(window.__answer));
  await demote(page, playwright, admin);
  const panel = invitePanel(page);
  await expect(notice(panel)).toBeVisible();
  await page.evaluate((body) => {
    new MutationObserver((_records, observer) => {
      if (document.querySelector(".role-lost")) return;
      observer.disconnect();
      window.__fail = "/api/v1/projects";
      window.__answer(body);
    }).observe(document.body, { childList: true, subtree: true });
  }, list);
  await promote(page, playwright, admin);
  await expect(panel.getByRole("radiogroup", { name: project.name })).toBeVisible();
  await expect(panel.getByText(PARTIAL)).toBeVisible();
});

test("Role back: a focused row that a cut list leaves out gives its focus to the projects section", async ({ page, playwright }, testInfo) => {
  const { project, admin } = await memberProject(page, playwright, testInfo, "cutfocus");
  const panel = await openPanelAsRoleGoes(page, playwright, admin);
  const row = panel.getByRole("radiogroup", { name: project.name });
  await expect(row).toBeVisible();
  const held = await holdFirstRead(page, "/api/v1/projects");
  await promote(page, playwright, admin);
  const read = await held.arrived();
  await row.getByRole("radio", { name: "Not added" }).focus();
  const response = await read.fetch();
  const body = await response.json();
  await read.fulfill({ response, json: { ...body, projects: body.projects.filter((each) => each.id !== project.id), projectsTruncated: true } });
  await expect(row).toHaveCount(0);
  await expect(panel.locator(".invite-projects")).toBeFocused();
});

test("Role back: with no read out when the project is made as the role is lost, a failed read on return says so", async ({ page, playwright }, testInfo) => {
  const admin = await openAsAdministrator(page, playwright, testInfo, "failedafter", "/administration/projects");
  const section = page.locator(".administration-section");
  await expect(section.getByRole("table").or(section.getByText("There are no projects", { exact: false }))).toBeVisible();
  await section.getByRole("button", { name: "Create project" }).click();
  const projectName = `Made then failed ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await section.getByRole("textbox", { name: "Project name" }).fill(projectName);
  const held = await holdSend(page, "/api/v1/projects");
  await section.locator("button[type=submit]").click();
  const answer = await held.send();
  await demote(page, playwright, admin);
  await expect(notice(page)).toBeVisible();
  await answer();
  await expect(section.getByRole("link", { name: projectName })).toBeVisible();
  await page.route(pathIs("/api/v1/projects/all"), (route) => route.abort("failed"));
  await promote(page, playwright, admin);
  await expect(section.getByText("Projects could not be loaded", { exact: false })).toBeVisible();
  await expect(section.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("Invite panel: a failed read that keeps the list leaves no note to move focus at a later loss", async ({ page, playwright }, testInfo) => {
  const [project] = await secondServerProjects(playwright, server(testInfo).origin, [`Stale note ${testInfo.project.name}`]);
  const admin = await openAsAdministrator(page, playwright, testInfo, "stalenote");
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const editor = panel.getByRole("radiogroup", { name: project.name }).getByRole("radio", { name: "Editor" });
  await editor.check();
  await panel.getByRole("textbox", { name: "Email" }).fill(emailFor("stalenoteinvitee", testInfo));
  await panel.getByRole("textbox", { name: "Name" }).fill("Ivy Invited");
  await page.route(pathIs("/api/v1/invitations"), (route) => route.fulfill(refused("project_not_found", "That project was not found.", 404)));
  const held = await holdFirstRead(page, "/api/v1/projects");
  await panel.getByRole("button", { name: "Create invitation" }).click();
  const read = await held.arrived();
  await editor.focus();
  const failed = page.waitForEvent("requestfailed");
  await read.abort("failed");
  await failed;
  await settle(page);
  await page.evaluate(() => document.activeElement.blur());
  await demote(page, playwright, admin);
  await expect(notice(panel)).toBeVisible();
  await settle(page);
  expect(await page.evaluate(() => document.activeElement === document.body), "focus stays where it was").toBe(true);
});
