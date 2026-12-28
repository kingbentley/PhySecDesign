import { expect, test } from "@playwright/test";
import { answerInTurn, expectNoneSentByItself, madeButNotKnown, refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { currentCode, emailFor as emailForSpec, expectAccessible, nextCode, turnOnThroughApi } from "./two-step-helpers.mjs";

// What the pages of a signed-in person do when the server answers that a change may have been saved (story 12.1, story
// 3: E01-REQ-08, 09, 13; INV-2), against the real built Worker on each project's second sign-in server, where every
// Administration file makes its accounts. "Made": the server makes the change and only its reply is replaced, with the
// cookies it set withheld, as when the store stops between the two (`madeButNotKnown`). "Not made": the request never
// reaches it. An access token's case is in access-tokens.spec.mjs, which keeps no trace; every change's line is in
// server-tests/may-have-been-saved-text.test.ts. Every password here is made up for the test. A link, a key or a code is
// read into a variable and never printed.

test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a tester of lost answers' long passphrase";
const SESSION_PATH = "/api/v1/session";
const GENERAL = "The server stopped before it could answer, so this may have been saved. Check before you try again.";
const PERSON_LINE = "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.";
const MAY_BE_ON = "Two-step verification may be on, but its recovery codes cannot be shown. Sign in with your authenticator app, then make new codes in My account.";
const NOT_MADE = refusalFor("may_have_been_saved");

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "maybe");
const endedDialog = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });
const notice = (page) => page.getByTestId("may-be-on-notice");

/** Runs `act` with SECOND's API, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    const post = async (path, data) => {
      const reply = await api.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { accountId, ...data } });
      expect(reply.status(), `${path} through the API`).toBe(200);
      return reply.json();
    };
    const entry = async (email) => (await (await api.get(`${origin}/api/v1/accounts`, { headers: APP })).json()).accounts.find((account) => account.email === email);
    return await act({ post, entry });
  } finally {
    await api.dispose();
  }
}

/** A new account, made from contexts of its own; with `twoStep`, answers its key and the step of the code last used. */
async function newAccount(playwright, origin, testInfo, label, name, { role = "standard", twoStep = false } = {}) {
  const email = emailFor(label, testInfo);
  const { link } = await asSecond(playwright, origin, ({ post }) => post("/api/v1/invitations", { email, name, role, projects: [] }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let on = {};
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
    if (twoStep) on = await turnOnThroughApi(person, origin, PASSWORD, { confirmPreviousStep: true });
    await person.post(`${origin}/api/v1/session/sign-out`, { headers: { origin, ...APP }, data: {} });
  } finally {
    await person.dispose();
  }
  const { id } = await asSecond(playwright, origin, ({ entry }) => entry(email));
  return { email, name, password: PASSWORD, id, secret: on.secret, step: on.step };
}

/** Signs the browser in as `who` through the API and opens `path`. */
async function openAs(page, origin, who, path = "/projects") {
  await signInThroughApi(page.context(), origin, who);
  if (who.secret) {
    const { step, code } = await nextCode(who.secret, who.step);
    who.step = step;
    const second = await page.request.post(`${origin}/api/v1/session/second-step`, { headers: { origin, ...APP }, data: { method: "code", code } });
    expect(second.status(), "the second step through the API").toBe(200);
  }
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(who.name);
}

async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const dialog = page.getByRole("dialog", { name: "My account" });
  await expect(dialog.getByTestId("two-step-chip")).toBeVisible();
  return dialog;
}

/** Signs in in the session-ended dialog; with a key, with a code too. */
async function signInFromDialog(page, who) {
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(who.email);
  await dialog.getByLabel("Password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Sign in", exact: true }).click();
  if (who.secret) {
    const { code } = await nextCode(who.secret, who.step);
    await dialog.getByLabel("Code", { exact: true }).fill(code);
    await dialog.getByRole("button", { name: "Verify and sign in" }).click();
  }
  await expect(dialog).toHaveCount(0);
}

/** The next GET of `path` the page sends from now on. */
const nextRead = (page, path) => page.waitForRequest((request) => request.method() === "GET" && new URL(request.url()).pathname === path);

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Create project, made: the page says that it may have been created, reads the list again, which shows it once, and sends nothing until asked (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "create", "Cora Create", { role: "administrator" });
  await openAs(page, origin, admin);
  const name = `Lost answer ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  const sent = await answerInTurn(page, "/api/v1/projects", [madeButNotKnown()]);
  await page.getByRole("button", { name: "Create project" }).click();
  const form = page.getByRole("form", { name: "Create project" });
  await form.getByLabel("Project name", { exact: true }).fill(name);
  const read = nextRead(page, "/api/v1/projects");
  await form.getByRole("button", { name: "Create", exact: true }).click();
  await expect(form.getByRole("alert")).toHaveText("The project may have been created. Check the list before trying again.");
  await read;
  await expect(page.getByRole("link", { name })).toHaveCount(1);
  await expectNoneSentByItself(page, sent, 1);
  await expect(page.getByRole("link", { name })).toHaveCount(1);
});

test("My account, name: not made, what was typed stays, unsaved; made, the name is the server's and no longer unsaved (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "name", "Nia Name");
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const profile = dialog.getByTestId("account-profile");
  const field = profile.getByLabel("Name", { exact: true });
  const unsaved = profile.getByTestId("account-name-unsaved");
  const sent = await answerInTurn(page, "/api/v1/account/name", [NOT_MADE, madeButNotKnown()]);

  await field.fill("Nia Renamed");
  let read = nextRead(page, "/api/v1/account");
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect(profile.getByRole("alert")).toHaveText(GENERAL);
  await expect(profile.getByRole("alert")).toBeFocused();
  await read;
  await expect(profile.getByRole("button", { name: "Save name" })).toBeVisible();
  await expect(unsaved).toBeVisible();
  await expect(field).toHaveValue("Nia Renamed");
  await expect(page.getByTestId("account-name")).toHaveText("Nia Name");
  await expectNoneSentByItself(page, sent, 1);
  await expectAccessible(page, '[data-testid="account-profile"]');

  // Typed with a space the server takes away: found saved all the same.
  await field.fill("Nia Renamed ");
  read = nextRead(page, "/api/v1/account");
  await profile.getByRole("button", { name: "Save name" }).click();
  await read;
  await expect(profile.getByRole("alert")).toHaveText(GENERAL);
  await expect(field).toHaveValue("Nia Renamed");
  await expect(profile.getByRole("button", { name: "Discard change" })).toHaveCount(0);
  await expect(page.getByTestId("account-name"), "the menu's name").toHaveText("Nia Renamed");
  await expectNoneSentByItself(page, sent, 2);
});

test("My account, name: while the account cannot be read again, the field does not say that the name is not saved; opened again with a read, the name is the server's and no longer unsaved (INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "nameunread", "Uma Unread");
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const profile = dialog.getByTestId("account-profile");
  await answerInTurn(page, "/api/v1/account/name", [madeButNotKnown()]);
  const accountRead = (url) => url.pathname === "/api/v1/account";
  await page.route(accountRead, (route) => route.abort("connectionreset"));
  await profile.getByLabel("Name", { exact: true }).fill("Uma Changed");
  await expect(profile.getByTestId("account-name-unsaved")).toBeVisible();
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect(profile.getByRole("alert")).toHaveText(GENERAL);
  await expect(profile.getByRole("button", { name: "Save name" })).not.toHaveAttribute("aria-disabled", "true");
  await expect(profile.getByTestId("account-name-unsaved")).toHaveCount(0);
  await expect(profile.getByRole("button", { name: "Discard change" })).toBeVisible();

  await page.unroute(accountRead);
  await dialog.getByRole("button", { name: "Close" }).click();
  await openMyAccount(page);
  await expect(profile.getByLabel("Name", { exact: true })).toHaveValue("Uma Changed");
  await expect(profile.getByRole("button", { name: "Discard change" })).toHaveCount(0);
  await expect(profile.getByTestId("account-name-unsaved")).toHaveCount(0);
  await expect(page.getByTestId("account-name"), "the menu's name").toHaveText("Uma Changed");
});

/** My account with a name saved without its reply, or not saved, and the account read right after it answered by `read`. */
async function nameNotKnown(page, playwright, testInfo, { label, typed, answer, read }) {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, label, "Una Name");
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const profile = dialog.getByTestId("account-profile");
  await answerInTurn(page, "/api/v1/account/name", [answer]);
  await answerInTurn(page, "/api/v1/account/sessions/sign-out-others", [NOT_MADE]);
  const accountRead = (url) => url.pathname === "/api/v1/account";
  await profile.getByLabel("Name", { exact: true }).fill(typed);
  // Another session, so that "Sign out everywhere else" shows: another section's change, whose read is a later one.
  const other = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try { await signInThroughApi({ request: other }, origin, account); } finally { await other.dispose(); }
  await dialog.getByRole("button", { name: "Close" }).click();
  await openMyAccount(page);
  await page.route(accountRead, read);
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect(profile.getByRole("alert")).toHaveText(GENERAL);
  await expect(profile.getByTestId("account-name-unsaved")).toHaveCount(0);
  return { dialog, profile, unroute: () => page.unroute(accountRead) };
}

test("My account, name: not saved, and the read right after it failed; a later read of another section finds that, and the field says that the name is not saved (E01-REQ-08)", async ({ page, playwright }, testInfo) => {
  const { dialog, profile, unroute } = await nameNotKnown(page, playwright, testInfo, {
    label: "namelater", typed: "Una Later", answer: NOT_MADE, read: (route) => route.abort("connectionreset"),
  });
  await expect(profile.getByRole("button", { name: "Save name" })).not.toHaveAttribute("aria-disabled", "true");
  await expect(profile.getByTestId("account-name-unsaved")).toHaveCount(0);
  await unroute();
  await dialog.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(profile.getByTestId("account-name-unsaved")).toBeVisible();
  await expect(profile.getByLabel("Name", { exact: true })).toHaveValue("Una Later");
});

test("My account, name: not saved, and another section's read takes the place of the one right after it, which is still out; the field says that the name is not saved (E01-REQ-08)", async ({ page, playwright }, testInfo) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let reads = 0;
  const { dialog, profile, unroute } = await nameNotKnown(page, playwright, testInfo, {
    label: "nameovertaken", typed: "Una Overtaken", answer: NOT_MADE,
    read: async (route) => {
      reads += 1;
      if (reads === 1) await held;
      await route.continue().catch(() => {});
    },
  });
  await expect.poll(() => reads).toBe(1);
  await dialog.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(profile.getByTestId("account-name-unsaved")).toBeVisible();
  expect(reads, "the later read answered, the first still out").toBe(2);
  release();
  await expect(profile.getByRole("button", { name: "Save name" })).not.toHaveAttribute("aria-disabled", "true");
  await expect(profile.getByTestId("account-name-unsaved")).toBeVisible();
  await unroute();
});

test("My account, name: typed with a space at its end, saved without its reply and first found by a later read, it is no longer unsaved (E01-REQ-08)", async ({ page, playwright }, testInfo) => {
  const { dialog, profile, unroute } = await nameNotKnown(page, playwright, testInfo, {
    label: "namespace", typed: "Una Spaced ", answer: madeButNotKnown(), read: (route) => route.abort("connectionreset"),
  });
  await expect(profile.getByRole("button", { name: "Save name" })).not.toHaveAttribute("aria-disabled", "true");
  await unroute();
  await dialog.getByRole("button", { name: "Close" }).click();
  await openMyAccount(page);
  await expect(profile.getByLabel("Name", { exact: true })).toHaveValue("Una Spaced");
  await expect(profile.getByRole("button", { name: "Discard change" })).toHaveCount(0);
  await expect(page.getByTestId("account-name"), "the menu's name").toHaveText("Una Spaced");
});

test("My account, name: a space typed at the end while another section's read is out stays when that read answers", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "spacetyped", "Una Typed");
  const other = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try { await signInThroughApi({ request: other }, origin, account); } finally { await other.dispose(); }
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const field = dialog.getByTestId("account-profile").getByLabel("Name", { exact: true });
  await answerInTurn(page, "/api/v1/account/sessions/sign-out-others", [NOT_MADE]);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === "/api/v1/account", async (route) => { await held; await route.continue(); });
  await dialog.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(dialog.getByTestId("account-sessions-section").getByRole("alert")).toHaveText(GENERAL);
  await field.press("End");
  await field.pressSequentially(" ");
  // A third session, begun while the read is out: its row shows that this read is drawn.
  const rows = dialog.locator(".account-session");
  await expect(rows).toHaveCount(2);
  const third = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try { await signInThroughApi({ request: third }, origin, account); } finally { await third.dispose(); }
  release();
  await expect(rows).toHaveCount(3);
  await expect(field).toHaveValue("Una Typed ");
});

test("My account, Sign out everywhere else: not made, the list still shows the other session; made, this session's new cookie is lost with the reply, so the person is asked to sign in, and the list is then the server's (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "signout", "Sol Signout");
  const other = await playwright.request.newContext({ ignoreHTTPSErrors: true, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0" });
  try {
    await signInThroughApi({ request: other }, origin, account);
    await openAs(page, origin, account);
    const dialog = await openMyAccount(page);
    const section = dialog.getByTestId("account-sessions-section");
    const rows = section.locator(".account-session");
    await expect(rows).toHaveCount(2);
    const others = rows.filter({ hasText: "Firefox on Linux" });
    await expect(others).toHaveCount(1);
    const sent = await answerInTurn(page, "/api/v1/account/sessions/sign-out-others", [NOT_MADE, madeButNotKnown()]);
    const read = nextRead(page, "/api/v1/account");
    await section.getByRole("button", { name: "Sign out everywhere else" }).click();
    await expect(section.getByRole("alert")).toHaveText(GENERAL);
    await read;
    await expectNoneSentByItself(page, sent, 1);
    await expect(rows).toHaveCount(2);

    await section.getByRole("button", { name: "Sign out everywhere else" }).click();
    await expect(endedDialog(page)).toBeVisible();
    await signInFromDialog(page, account);
    await expect(section.getByRole("alert")).toHaveText(GENERAL);
    await expect(others, "the other session is gone from the list").toHaveCount(0);
    await expect(rows.filter({ hasText: "This device" })).toHaveCount(1);
    const gone = await other.get(`${origin}${SESSION_PATH}`, { headers: APP });
    expect((await gone.json()).signedIn, "the other session has ended").toBe(false);
    await expectNoneSentByItself(page, sent, 2);
  } finally {
    await other.dispose();
  }
});

test("My account, two-step verification: turning it off, not made and then made, says that it may have been saved and shows it as the server holds it; starting to turn it on says so, and can be started again (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "turnoff", "Tia Turnoff", { twoStep: true });
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const section = dialog.getByTestId("two-step-section");
  const chip = section.getByTestId("two-step-chip");
  const line = section.getByRole("status").filter({ hasText: GENERAL });
  const off = await answerInTurn(page, "/api/v1/account/two-step/turn-off", [NOT_MADE, madeButNotKnown()]);
  for (const [count, shown] of [[1, "on"], [2, "off"]]) {
    await section.getByRole("button", { name: "Turn off two-step verification" }).click();
    await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
    const read = nextRead(page, "/api/v1/account/two-step");
    await section.getByRole("button", { name: "Turn off", exact: true }).click();
    await read;
    await expect(line).toBeVisible();
    await expect(chip).toHaveAttribute("data-state", shown);
    await expectNoneSentByItself(page, off, count);
  }
  await expectAccessible(page, '[data-testid="two-step-section"]');

  const start = await answerInTurn(page, "/api/v1/account/two-step/start", [madeButNotKnown()]);
  await section.getByRole("button", { name: "Turn on two-step verification" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByRole("button", { name: "Continue" }).click();
  await expect(section.getByRole("alert")).toHaveText(GENERAL);
  await expect(section.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await expectNoneSentByItself(page, start, 1);
  await section.getByRole("button", { name: "Continue" }).click();
  await expect(section.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
});

test("My account, turning two-step verification on: not made, it is shown off with the general line; made, it is shown on, its codes cannot be shown, and new ones can be made; fresh codes that may have been made say so too (E01-REQ-08, 09, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "turnon", "Tom Turnon");
  await openAs(page, origin, account);
  const dialog = await openMyAccount(page);
  const section = dialog.getByTestId("two-step-section");
  const chip = section.getByTestId("two-step-chip");
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [NOT_MADE, madeButNotKnown()]);
  const turnOn = async () => {
    await section.getByRole("button", { name: "Turn on two-step verification" }).click();
    await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await section.getByRole("button", { name: "Continue" }).click();
    const key = await section.getByTestId("two-step-key").textContent();
    const used = currentCode(key);
    await section.getByLabel("Code from the app").fill(used.code);
    const read = nextRead(page, SESSION_PATH);
    await section.getByRole("button", { name: "Turn on", exact: true }).click();
    await read;
    return { key, step: used.step };
  };
  await turnOn();
  await expect(section.getByRole("status").filter({ hasText: GENERAL })).toBeVisible();
  await expect(chip).toHaveAttribute("data-state", "off");
  await expect(section.getByText(MAY_BE_ON)).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);

  const on = await turnOn();
  await expect(section.getByRole("status").filter({ hasText: MAY_BE_ON })).toBeVisible();
  await expect(chip).toHaveAttribute("data-state", "on");
  await expect(section.getByTestId("two-step-codes")).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 2);
  await expectAccessible(page, '[data-testid="two-step-section"]');

  const fresh = await answerInTurn(page, "/api/v1/account/two-step/recovery-codes", [madeButNotKnown()]);
  await section.getByRole("button", { name: "Make fresh recovery codes" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  const first = await nextCode(on.key, on.step);
  await section.getByLabel("Code from the app").fill(first.code);
  await section.getByRole("button", { name: "Make fresh codes" }).click();
  await expect(section.getByRole("alert")).toHaveText("New recovery codes may have been made, but they cannot be shown. The old ones may no longer work. Make new ones.");
  await expect(section.getByTestId("two-step-codes")).toHaveCount(0);
  await expectNoneSentByItself(page, fresh, 1);
  await section.getByLabel("Code from the app").fill((await nextCode(on.key, first.step)).code);
  await section.getByRole("button", { name: "Make fresh codes" }).click();
  await expect(section.getByTestId("two-step-codes").getByRole("listitem")).toHaveCount(10);
});

/** Opens the page confined to the set-up-only dialog and goes to its code step with a current code typed. */
async function toCodeStep(page, playwright, origin, testInfo, label, name) {
  const account = await newAccount(playwright, origin, testInfo, label, name);
  await asSecond(playwright, origin, async ({ post, entry }) => {
    const { id, version } = await entry(account.email);
    await post("/api/v1/accounts/two-step/require", { userId: id, required: true, version });
  });
  await openAs(page, origin, account);
  const dialog = setupDialog(page);
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  account.secret = await dialog.getByTestId("two-step-key").textContent();
  const used = currentCode(account.secret);
  account.step = used.step;
  await dialog.getByLabel("Code from the app").fill(used.code);
  return account;
}

test("Required set-up, made: the session's new cookie is lost with the reply, so the person is asked to sign in, told that two-step verification may be on and its codes cannot be shown; the page says it still after the sign-in, until Dismiss (E01-REQ-08, 09, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown()]);
  const account = await toCodeStep(page, playwright, origin, testInfo, "required", "Rae Required");
  const read = nextRead(page, SESSION_PATH);
  await setupDialog(page).getByRole("button", { name: "Turn on", exact: true }).click();
  await read;
  await expect(endedDialog(page)).toBeVisible();
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(endedDialog(page).getByText(MAY_BE_ON)).toBeVisible();
  await expectAccessible(page, '[data-testid="session-ended"]');
  await expectNoneSentByItself(page, sent, 1);
  await signInFromDialog(page, account);
  await expect(notice(page)).toContainText(MAY_BE_ON);
  await expectAccessible(page);
  await notice(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator(".account-trigger")).toBeFocused();
  const section = (await openMyAccount(page)).getByTestId("two-step-section");
  await expect(section.getByTestId("two-step-chip")).toHaveAttribute("data-state", "on");
  await expect(section.getByRole("button", { name: "Make fresh recovery codes" })).toBeVisible();
  expect(sent.count(), "never sent again").toBe(1);
});

test("Required set-up, made, the session still good: the dialog closes and the page says that two-step verification may be on and its codes cannot be shown (E01-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown({ cookies: true })]);
  await toCodeStep(page, playwright, origin, testInfo, "requiredkept", "Ria Kept");
  await setupDialog(page).getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(notice(page)).toContainText(MAY_BE_ON);
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(endedDialog(page)).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
});

test("Required set-up, not made: the session read still requires it, so the dialog stays with the general line, and the same code step turns it on (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [NOT_MADE]);
  const account = await toCodeStep(page, playwright, origin, testInfo, "requirednot", "Rob Notmade");
  const dialog = setupDialog(page);
  await dialog.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(GENERAL);
  await expect(dialog.getByRole("alert")).toBeFocused();
  await expect(page.getByText(MAY_BE_ON)).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
  await expect(dialog.getByRole("alert")).toHaveText(GENERAL);
  await dialog.getByLabel("Code from the app").fill(currentCode(account.secret).code);
  await dialog.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(dialog.getByTestId("two-step-codes")).toBeVisible();
  await dialog.getByRole("button", { name: "I have saved my codes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(notice(page)).toHaveCount(0);
});

test("Required set-up, made, while the session cannot be read: the dialog says that it may be on; once a read finds the session ended, the sign-in says so too (E01-REQ-08, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown()]);
  await toCodeStep(page, playwright, origin, testInfo, "requiredunread", "Roy Unread");
  const reads = (url) => url.pathname === SESSION_PATH || url.pathname === "/api/v1/account/two-step";
  await page.route(reads, (route) => route.abort("connectionreset"));
  await setupDialog(page).getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(setupDialog(page).getByRole("alert")).toHaveText(MAY_BE_ON);
  await page.unroute(reads);
  await expectNoneSentByItself(page, sent, 1); // it shows the tab again, which reads the session
  await expect(endedDialog(page).getByText(MAY_BE_ON)).toBeVisible();
});

/** Signs in on the full sign-in page, with `code` at the second step when one is given. */
async function signInOnPage(page, who, code = null) {
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  if (code === null) return;
  await page.getByLabel("Code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
}

for (const [when, label] of [["the sign-in page shows", "gone"], ["the next person is signed in", "next"]]) {
  test(`Required set-up, its reply coming when its person has signed out and ${when}: the next person is told nothing of it (E01-REQ-13)`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    // With two-step verification on, so that nothing the page reads would take a wrong line away.
    const next = await newAccount(playwright, origin, testInfo, `${label}b`, "Ned Next", { twoStep: true });
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await answerInTurn(page, "/api/v1/account/two-step/confirm", [async (route) => { await held; await route.fulfill(NOT_MADE); }]);
    await toCodeStep(page, playwright, origin, testInfo, `${label}a`, "Ava Gone");
    // Made before the code is sent: the page waits 15 seconds for its reply.
    const { code } = await nextCode(next.secret, next.step);
    const confirmed = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/account/two-step/confirm");
    await setupDialog(page).getByRole("button", { name: "Turn on", exact: true }).click();
    await setupDialog(page).getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` })).toBeVisible();
    const states = [];
    const reply = async () => {
      page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/account/two-step") states.push(request.method()); });
      release();
      await (await confirmed).finished();
      await page.waitForTimeout(500);
    };
    if (label === "gone") {
      // With no read of the session after it, which would find it signed out and drop the line by itself.
      const reads = (url) => url.pathname === SESSION_PATH;
      await page.route(reads, (route) => route.abort("connectionreset"));
      await reply();
      await page.unroute(reads);
    }
    await signInOnPage(page, next, code);
    await expect(page.getByTestId("account-name")).toHaveText("Ned Next");
    if (label === "next") await reply();
    await page.waitForTimeout(500);
    await expect(page.getByText(MAY_BE_ON)).toHaveCount(0);
    expect(states, "the next person's two-step verification is not read for it").toEqual([]);
  });
}

/** Signs in an account whose two-step verification was reset and takes the offer to its code step, a code typed. */
async function toOfferCodeStep(page, playwright, origin, testInfo, label, name) {
  const account = await newAccount(playwright, origin, testInfo, label, name, { twoStep: true });
  await asSecond(playwright, origin, ({ post }) => post("/api/v1/accounts/two-step/reset", { userId: account.id }));
  await page.goto(`${origin}/`);
  await signInOnPage(page, account);
  const offer = page.getByTestId("two-step-offer");
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  const used = currentCode(await offer.getByTestId("two-step-key").textContent());
  await offer.getByLabel("Code from the app").fill(used.code);
  return { account, offer };
}

test("The offer after a sign-in, required meanwhile and made: the session's new cookie is lost with the reply, and the sign-in asked for says that two-step verification may be on (E01-REQ-08, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown()]);
  const { account, offer } = await toOfferCodeStep(page, playwright, origin, testInfo, "offerowed", "Oda Owed");
  await asSecond(playwright, origin, async ({ post, entry }) => {
    const { id, version } = await entry(account.email);
    await post("/api/v1/accounts/two-step/require", { userId: id, required: true, version });
  });
  await offer.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(endedDialog(page).getByText(MAY_BE_ON)).toBeVisible();
  await expect(offer).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
});

test("The page's line that codes cannot be shown goes once fresh codes were made in My account (E01-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown({ cookies: true })]);
  const account = await toCodeStep(page, playwright, origin, testInfo, "settledcodes", "Cal Codes");
  await setupDialog(page).getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(notice(page)).toContainText(MAY_BE_ON);
  const dialog = await openMyAccount(page);
  const section = dialog.getByTestId("two-step-section");
  await section.getByRole("button", { name: "Make fresh recovery codes" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByLabel("Code from the app").fill((await nextCode(account.secret, account.step)).code);
  await section.getByRole("button", { name: "Make fresh codes" }).click();
  await expect(section.getByTestId("two-step-codes")).toBeVisible();
  await section.getByRole("button", { name: "I have saved my codes" }).click();
  await expect(section.getByTestId("two-step-chip")).toHaveAttribute("data-state", "on");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(notice(page)).toHaveCount(0);
});

for (const how of ["turned off there", "found off there"]) {
  test(`The page's line that two-step verification may be on goes once it is ${how}, in My account (E01-REQ-13)`, async ({ page, playwright }, testInfo) => {
    const { origin } = server(testInfo);
    await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown()]);
    const { account, offer } = await toOfferCodeStep(page, playwright, origin, testInfo, how === "found off there" ? "foundoff" : "turnedoff", "Otis Off");
    await offer.getByRole("button", { name: "Turn on", exact: true }).click();
    await expect(notice(page)).toContainText(MAY_BE_ON);
    if (how === "found off there") await asSecond(playwright, origin, ({ post }) => post("/api/v1/accounts/two-step/reset", { userId: account.id }));
    const dialog = await openMyAccount(page);
    const section = dialog.getByTestId("two-step-section");
    if (how === "turned off there") {
      await expect(section.getByTestId("two-step-chip")).toHaveAttribute("data-state", "on");
      await section.getByRole("button", { name: "Turn off two-step verification" }).click();
      await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
      await section.getByRole("button", { name: "Turn off", exact: true }).click();
    }
    await expect(section.getByTestId("two-step-chip")).toHaveAttribute("data-state", "off");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(notice(page)).toHaveCount(0);
  });
}

test("The page's line that two-step verification may be on stays when the reply to an earlier turn-off comes after it (E01-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "lateoff", "Lou Late", { twoStep: true });
  await openAs(page, origin, account);
  const section = (await openMyAccount(page)).getByTestId("two-step-section");
  // Turned off on the server at once; the page hears of it at the end.
  let made;
  const off = new Promise((resolve) => { made = resolve; });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await answerInTurn(page, "/api/v1/account/two-step/turn-off", [async (route) => {
    const response = await route.fetch();
    made(response.status());
    await held;
    await route.fulfill({ response });
  }]);
  await section.getByRole("button", { name: "Turn off two-step verification" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/account/two-step/turn-off");
  await section.getByRole("button", { name: "Turn off", exact: true }).click();
  expect(await off, "turned off on the server").toBe(200);

  // Meanwhile the session ends, and the offer after the sign-in turns it on, its reply lost.
  await answerInTurn(page, "/api/v1/account/two-step/confirm", [madeButNotKnown()]);
  const other = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    // On again elsewhere, then reset by an administrator, so that the next sign-in offers it, and signed out everywhere.
    await signInThroughApi({ request: other }, origin, account);
    await turnOnThroughApi(other, origin, PASSWORD);
  } finally {
    await other.dispose();
  }
  await asSecond(playwright, origin, async ({ post }) => {
    await post("/api/v1/accounts/two-step/reset", { userId: account.id });
    await post("/api/v1/accounts/sign-out", { userId: account.id });
  });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(endedDialog(page)).toBeVisible();
  await signInFromDialog(page, { email: account.email });
  const offer = page.getByTestId("two-step-offer");
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  await offer.getByLabel("Code from the app").fill(currentCode(await offer.getByTestId("two-step-key").textContent()).code);
  await offer.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(notice(page)).toContainText(MAY_BE_ON);

  release();
  await answered;
  await expect(section.getByTestId("two-step-chip"), "the late reply is taken in and the state read again").toHaveAttribute("data-state", "on");
  await expect(notice(page)).toContainText(MAY_BE_ON);
});

test("The invitation page's offer, with no session read by the page since the account was made: a set-up that is answered shows its recovery codes (E01-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { link } = await asSecond(playwright, origin, ({ post }) => post("/api/v1/invitations", { email: emailFor("accepted", testInfo), name: "Ina Accepted", role: "standard", projects: [] }));
  await page.goto(`${origin}/invite${new URL(link).hash}`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await page.getByRole("button", { name: "Set up two-step verification" }).click();
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Code from the app").fill(currentCode(await page.getByTestId("two-step-key").textContent()).code);
  await page.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(page.getByTestId("two-step-codes").getByRole("listitem")).toHaveCount(10);
});

test("The offer after a sign-in: not made, it stays with the general line; made, it closes and the page says that two-step verification may be on and its codes cannot be shown (E01-REQ-08, 09, 13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await newAccount(playwright, origin, testInfo, "offer", "Olga Offer", { twoStep: true });
  await asSecond(playwright, origin, ({ post }) => post("/api/v1/accounts/two-step/reset", { userId: account.id }));
  const sent = await answerInTurn(page, "/api/v1/account/two-step/confirm", [NOT_MADE, madeButNotKnown()]);
  await page.goto(`${origin}/`);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const offer = page.getByTestId("two-step-offer");
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  const key = await offer.getByTestId("two-step-key").textContent();
  const turnOn = async () => {
    await offer.getByLabel("Code from the app").fill(currentCode(key).code);
    await offer.getByRole("button", { name: "Turn on", exact: true }).click();
  };
  await turnOn();
  await expect(offer.getByRole("alert")).toHaveText(GENERAL);
  await expectNoneSentByItself(page, sent, 1);
  await turnOn();
  await expect(offer).toHaveCount(0);
  await expect(notice(page)).toContainText(MAY_BE_ON);
  await expectNoneSentByItself(page, sent, 2);
});

const detail = (page) => page.locator(".user-detail");
const detailSection = (page, name) => detail(page).getByRole("region", { name, exact: true });
const summary = (page) => detail(page).locator(".user-detail-summary");

test("A person's role: not made, the line stays and the role is unchanged; made, the person is shown with the new role and the line goes (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "roleadmin", "Ada Role", { role: "administrator" });
  const person = await newAccount(playwright, origin, testInfo, "role", "Pat Role");
  await openAs(page, origin, admin, `/administration/users/${person.id}`);
  const sent = await answerInTurn(page, "/api/v1/accounts/role", [NOT_MADE, madeButNotKnown()]);
  const change = async () => {
    await detailSection(page, "Installation role").getByRole("button", { name: "Change role" }).click();
    const read = nextRead(page, "/api/v1/accounts/detail");
    await detail(page).getByRole("button", { name: "Make administrator", exact: true }).click();
    await read;
    await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  };
  await change();
  await expect(detailSection(page, "Installation role").getByRole("alert")).toHaveText(PERSON_LINE);
  await expect(detailSection(page, "Installation role").getByRole("alert")).toBeFocused();
  await expect(summary(page)).toContainText("Standard user");
  await expectNoneSentByItself(page, sent, 1);
  await change();
  await expect(summary(page)).toContainText("Administrator");
  await expect(detailSection(page, "Installation role").getByRole("alert")).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 2);
});

test("Requiring two-step verification of a person: not made, the line stays; made, the person is shown as required and the line goes (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "requireadmin", "Ann Require", { role: "administrator" });
  const person = await newAccount(playwright, origin, testInfo, "require", "Per Require");
  await openAs(page, origin, admin, `/administration/users/${person.id}`);
  const section = detailSection(page, "Two-step verification");
  const sent = await answerInTurn(page, "/api/v1/accounts/two-step/require", [NOT_MADE, madeButNotKnown()]);
  const require = async () => {
    await section.getByRole("button", { name: "Require two-step verification" }).click();
    const read = nextRead(page, "/api/v1/accounts/detail");
    await section.getByRole("button", { name: "Require", exact: true }).click();
    await read;
    await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  };
  await require();
  await expect(section.getByRole("alert")).toHaveText(PERSON_LINE);
  await expect(section.getByText("Required by an administrator.")).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
  await require();
  await expect(section.getByText("Required by an administrator.")).toBeVisible();
  await expect(section.getByRole("alert")).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 2);
});

test("One's own account, signed out everywhere: made, this browser's session has ended too, and the person is asked to sign in (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "self", "Sue Self", { role: "administrator" });
  await openAs(page, origin, admin, `/administration/users/${admin.id}`);
  const sent = await answerInTurn(page, "/api/v1/accounts/sign-out", [madeButNotKnown()]);
  await detailSection(page, "Sessions").getByRole("button", { name: "Sign out everywhere" }).click();
  await detail(page).getByRole("group", { name: "Sign Sue Self out everywhere?" }).getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expectNoneSentByItself(page, sent, 1);
  await signInFromDialog(page, admin);
  await expect(page.getByRole("heading", { name: "Sue Self", level: 2 })).toBeVisible();
  expect(sent.count(), "never sent again").toBe(1);
});

test("A reset link, made: once a read finds it waiting, the page says that its address never came and to issue a new one; issued again, the new link is shown (E01-REQ-13, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "resetadmin", "Abe Reset", { role: "administrator" });
  const person = await newAccount(playwright, origin, testInfo, "reset", "Pia Reset");
  await openAs(page, origin, admin, `/administration/users/${person.id}`);
  const section = detailSection(page, "Password");
  const sent = await answerInTurn(page, "/api/v1/accounts/reset-link", [madeButNotKnown()]);
  await section.getByRole("button", { name: "Issue a reset link" }).click();
  await expect(section.getByText(/^A reset link is waiting, expires /)).toBeVisible();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  // The read found the link: it was made, and its address never came (SCRUM-322).
  await expect(section.getByRole("alert")).toHaveText("A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one.");
  await expect(section.getByLabel("Reset link", { exact: true })).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
  await expect(section.getByRole("alert")).toHaveCount(1);
  await expectAccessible(page);
  await section.getByRole("button", { name: "Issue a reset link" }).click();
  await expect(section.getByLabel("Reset link", { exact: true })).toBeVisible();
  await expect(section.getByRole("alert")).toHaveCount(0);
  await expect(detail(page).locator(".user-detail-status")).toHaveText("Reset link issued. The earlier link no longer works.");
});

test("An invitation, made: the panel says that its link cannot be shown and to make a new one, what was typed stays and Users is read again; sent again, the new link is shown and one invitation is waiting (E01-REQ-13, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "inviteadmin", "Amy Invite", { role: "administrator" });
  const email = emailFor("invited", testInfo);
  await openAs(page, origin, admin, "/administration/users");
  const sent = await answerInTurn(page, "/api/v1/invitations", [madeButNotKnown()]);
  await page.getByRole("button", { name: "Invite a person" }).click();
  const panel = page.getByRole("dialog", { name: "Invite a person" });
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("Name", { exact: true }).fill("Ivy Invited");
  const read = nextRead(page, "/api/v1/accounts");
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await expect(panel.getByRole("alert")).toHaveText("The invitation may have been made, but its link cannot be shown. Make a new one.");
  await expect(panel.getByRole("alert")).toBeFocused();
  await read;
  await expect(panel.getByLabel("Email")).toHaveValue(email);
  await expect(panel.getByLabel("Name", { exact: true })).toHaveValue("Ivy Invited");
  const waiting = page.locator(".users-links-table tbody tr").filter({ hasText: email });
  await expect(waiting).toHaveCount(1);
  await expectNoneSentByItself(page, sent, 1);
  await expectAccessible(page, ".invite-panel");
  // Another person invited meanwhile: their row shows that the list read after the second sending is drawn.
  const later = emailFor("invitedlater", testInfo);
  await asSecond(playwright, origin, ({ post }) => post("/api/v1/invitations", { email: later, name: "Lil Later", role: "standard", projects: [] }));
  const marker = page.locator(".users-links-table tbody tr").filter({ hasText: later });
  await expect(marker).toHaveCount(0);
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await expect(panel.getByLabel("Invitation link for Ivy Invited")).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(marker).toHaveCount(1);
  await expect(waiting).toHaveCount(1);
});

test("Unused links: a Cancel not made keeps the row and the line; one made, the row is gone and the line clears (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "linksadmin", "Lea Links", { role: "administrator" });
  const email = emailFor("links", testInfo);
  await asSecond(playwright, origin, ({ post }) => post("/api/v1/invitations", { email, name: "Lon Linked", role: "standard", projects: [] }));
  await openAs(page, origin, admin, "/administration/users");
  const sent = await answerInTurn(page, "/api/v1/invitations/cancel", [NOT_MADE, madeButNotKnown()]);
  const row = page.locator(".users-links-table tbody tr").filter({ hasText: email });
  const line = page.locator(".users-links-status");
  const cancel = row.getByRole("button", { name: `Cancel the invitation for Lon Linked (${email})`, exact: true });
  const read = nextRead(page, "/api/v1/accounts");
  await cancel.click();
  await expect(line).toHaveText("Not known whether this was saved: there was no answer from the server. Check the list before trying once more.");
  await expect(line).toBeFocused();
  await read;
  await expect(cancel).not.toHaveAttribute("aria-disabled", "true");
  await expect(row).toHaveCount(1);
  await expectNoneSentByItself(page, sent, 1);
  await expect(line).not.toHaveText("");
  await cancel.click();
  await expect(row).toHaveCount(0);
  await expect(line).toHaveText("");
  await expectNoneSentByItself(page, sent, 2);
});

test("A project member's role: not made, the line stays and the role is unchanged; made, it is shown as made (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "memberadmin", "Moe Members", { role: "administrator" });
  const member = await newAccount(playwright, origin, testInfo, "member", "Mia Member");
  const [project] = await secondServerProjects(playwright, origin, [`Lost member ${testInfo.project.name} ${testInfo.repeatEachIndex}`]);
  await asSecond(playwright, origin, ({ post }) => post("/api/v1/project/members", { projectId: project.id, memberId: member.id, role: "editor" }));
  await openAs(page, origin, admin, `/administration/projects/${project.id}`);
  const sent = await answerInTurn(page, "/api/v1/project/members/role", [NOT_MADE, madeButNotKnown()]);
  const status = page.locator(".project-members-status");
  const make = page.getByRole("button", { name: `Make Viewer: ${member.name} (${member.email})`, exact: true });
  let read = nextRead(page, "/api/v1/project/members");
  await make.click();
  await read;
  await expect(status).toHaveText("Not known whether this was saved: there was no answer from the server. The members were read again: check them before trying once more.");
  await expect(make).not.toHaveAttribute("aria-disabled", "true");
  await expectNoneSentByItself(page, sent, 1);
  read = nextRead(page, "/api/v1/project/members");
  await make.click();
  await read;
  await expect(status).toHaveText("Mia Member is now a Viewer.");
  await expect(page.getByRole("button", { name: `Make Editor: ${member.name} (${member.email})`, exact: true })).toBeVisible();
  await expectNoneSentByItself(page, sent, 2);
});

test("Settings: a save that may have been made says that it is not known, with Reload, which shows what the server holds (E01-REQ-08, 09)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await newAccount(playwright, origin, testInfo, "settingsadmin", "Sid Settings", { role: "administrator" });
  await openAs(page, origin, admin, "/administration/settings");
  const group = page.getByRole("form", { name: "Installation", exact: true });
  const field = group.getByLabel("Installation name", { exact: true });
  const stored = await field.inputValue();
  // Not made, so the installation's name, which every file on this server reads, is never changed.
  const sent = await answerInTurn(page, "/api/v1/settings/installation", [NOT_MADE]);
  await field.fill("Another Installation");
  await group.getByRole("button", { name: "Save", exact: true }).click();
  await expect(group.locator(".settings-status")).toContainText("Not known whether this was saved: there was no answer. Reload to check before saving again.");
  await expectNoneSentByItself(page, sent, 1);
  await group.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(field).toHaveValue(stored);
  expect(sent.count(), "never sent again").toBe(1);
});
