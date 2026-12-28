import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { refusalFor } from "./answer-in-turn.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { emailFor as emailForSpec, expectAccessible, focusedOnAppear, turnOnThroughApi, watchFocusOnAppear } from "./two-step-helpers.mjs";

// A user's detail: Password and Two-step verification (story 1.11, spec 5; D-2, D-3, D-10 to D-13,
// D-15, D-19, D-20, D-28; criteria 1, 10, 12, supporting 8 and 20), and the Users table's two-step
// chip, against the real built Worker on each project's second sign-in server
// (`signInServers(project)[1]`), where real accounts may be made (story 1.7's D-11). Accounts and
// changes made "underneath" go through the routes from separate request contexts, as SECOND (or as
// the person, for their own two-step); the browser keeps its own cookie. No test here makes a refused
// sign-in. Every password here is made up for the test. A reset link is a secret (standing rule 14):
// it is read from the page or a reply into a variable, compared without printing it on failure, and
// never logged.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a detail security tester's long passphrase";
const NEW_PASSWORD = "a detail security tester's brand-new passphrase";
const SESSION_PATH = "/api/v1/session";
const USERS_PATH = "/administration/users";
const DETAIL_PATH = "/api/v1/accounts/detail";
const RESET_LINK_PATH = "/api/v1/accounts/reset-link";
const RESET_CANCEL_PATH = "/api/v1/accounts/reset-link/cancel";
const TWO_STEP_RESET_PATH = "/api/v1/accounts/two-step/reset";
const REQUIRE_PATH = "/api/v1/accounts/two-step/require";
const RESET_LINK_PATTERN = /^https?:\/\/[^/]+\/reset#[A-Za-z0-9_-]{43}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const ISSUE = "Issue a reset link";
const ISSUE_HINT = "The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens.";
const REACTIVATE_FIRST = "Reactivate this person to issue a reset link.";
const OWN_ACCOUNT = "This is your account: change your password or two-step verification in My account.";
const REQUIRED_LINE = "Required by an administrator.";
const ISSUED = "Reset link issued.";
const ISSUED_REPLACED = "Reset link issued. The earlier link no longer works.";
const RESET_DONE = "Two-step verification reset.";
const REQUIRED_DONE = "Two-step verification required.";
const REMOVED = "Requirement removed.";
const CANCELLED = "Cancelled. The link no longer works.";
const ACCESS_CHANGED = "Not saved: access changed.";
const STALE = "Not saved: This person's account was changed since this page read it. Nothing was changed. Read it again.";
const LINK_GONE = "Not saved: This link was already used, cancelled or replaced, or it expired. Nothing was changed.";
const RESET_DETAIL = "Their authenticator app and recovery codes stop working. They sign in with their password alone and are offered set-up again. Their sessions stay signed in.";
const RESET_DETAIL_REQUIRED = "Their authenticator app and recovery codes stop working. Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.";
const REQUIRE_DETAIL = "If they have not set it up, they must do so before anything else, from their next request.";
const REQUIRED_CHIP = "Required but not set up";
/** The header chip's visually hidden prefix: the section heading's own text. */
const HEADER_PREFIX = { prefix: "Two-step verification: " };
const NOT_SHOWN_AGAIN = "Its address cannot be shown again. If nobody has it, issue a new one, which stops this one.";
const MAY_BE_ISSUED = "The reset link may have been made, but it cannot be shown. Issue a new one.";
const MADE_NOT_RECEIVED = "A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one.";
const NO_ANSWER = "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.";
const READ_FIRST = "Not sent: this person was read again first. Check what is shown, then try once more.";
const RENAME_PATH = "/api/v1/accounts/name";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "detailsec");
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const rowFor = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const detail = (page) => page.locator(".user-detail");
const detailHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 2 });
const summary = (page) => detail(page).locator(".user-detail-summary");
/** The detail's own status line (the link panel has a copy status of its own). */
const statusLine = (page) => detail(page).locator(".user-detail-status");
const section = (page, name) => detail(page).getByRole("region", { name, exact: true });
const passwordSection = (page) => section(page, "Password");
const twoStepSection = (page) => section(page, "Two-step verification");
const issueButton = (page) => passwordSection(page).getByRole("button", { name: ISSUE, exact: true });
const linkField = (page) => passwordSection(page).getByRole("textbox", { name: "Reset link", exact: true });
const copyButton = (page) => passwordSection(page).getByRole("button", { name: "Copy link", exact: true });
const waitingLine = (page) => passwordSection(page).getByText(/^A reset link is waiting, expires /);
const cancelLinkButton = (page) => passwordSection(page).getByRole("button", { name: "Cancel", exact: true });
const resetButton = (page) => twoStepSection(page).getByRole("button", { name: "Reset two-step verification", exact: true });
const requireButton = (page) => twoStepSection(page).getByRole("button", { name: "Require two-step verification", exact: true });
const removeButton = (page) => twoStepSection(page).getByRole("button", { name: "Remove the requirement", exact: true });
/** The two-step chip in `scope`: its label always shown, its shape an icon (standing rule 3). */
const chipIn = (scope) => scope.locator(".users-twostep");
/** An inline confirmation step: the group named by its question heading. */
const step = (page, question) => detail(page).getByRole("group", { name: question, exact: true });
const backLink = (page) => page.getByRole("link", { name: "Back to Users", exact: true });
const nameField = (page) => section(page, "Name").getByRole("textbox", { name: "Name", exact: true });
const saveName = (page) => section(page, "Name").getByRole("button", { name: "Save name", exact: true });
const deactivateButton = (page) => section(page, "Account").getByRole("button", { name: "Deactivate", exact: true });
const reactivateButton = (page) => section(page, "Account").getByRole("button", { name: "Reactivate", exact: true });
// Each matcher is one function, so `page.unroute` (which compares the function) removes its route.
const resetLinkMatcher = (url) => new URL(url).pathname === RESET_LINK_PATH;
const detailReadMatcher = (url) => new URL(url).pathname === DETAIL_PATH;
const renameMatcher = (url) => new URL(url).pathname === RENAME_PATH;
const detailPath = (person) => `${USERS_PATH}/${encodeURIComponent(person.id)}`;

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
 * The chip shows `label` and exactly one icon of its own kind (`on`, `off` or `required`). With
 * `prefix` (the detail's header), the prefix is read before the label and visually hidden.
 */
async function expectChip(chip, label, kind, { prefix = null } = {}) {
  await expect(chip).toHaveText(`${prefix ?? ""}${label}`);
  if (prefix) await expect(chip.locator(".sr-only")).toHaveText(prefix);
  else await expect(chip.locator(".sr-only")).toHaveCount(0);
  await expect(chip).toHaveClass(new RegExp(`\\busers-twostep-${kind}\\b`));
  await expect(chip.locator("svg")).toHaveCount(1);
  await expect(chip.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(chip.locator("svg")).toHaveAttribute("data-shape", { on: "check", off: "circle", required: "warning" }[kind]);
}

/** A reset link's secret, from its fragment. Never printed. */
const secretOf = (link) => new URL(link).hash.slice(1);

/** What the reset read answers for `link` (its status and refusal code), from a request context with no cookie. */
async function readLink(playwright, origin, link) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/reset-links/read`, { headers: { origin, ...APP }, data: { secret: secretOf(link) } });
    const body = await reply.json();
    return { status: reply.status(), code: body?.error?.code ?? null };
  } finally {
    await api.dispose();
  }
}

/** Uses `link` with a new password, from a request context with no cookie. */
async function useLink(playwright, origin, link) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/reset-links/use`, { headers: { origin, ...APP }, data: { secret: secretOf(link), password: NEW_PASSWORD } });
    expect(reply.status(), "using the link through the API").toBe(200);
  } finally {
    await api.dispose();
  }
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
    async signOut(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    rename: (email, name) => change("/api/v1/accounts/name", email, { name }),
    require: (email, required) => change(REQUIRE_PATH, email, { required }),
    /** Issues a reset link for `email`. Answers the link, which is never printed. */
    async issueLink(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}${RESET_LINK_PATH}`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "issuing a reset link through the API").toBe(200);
      return (await reply.json()).link;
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
 * contexts, so the test's browser holds no session for it. With `twoStep`, the new person turns
 * two-step verification on from their own session. Answers `{ email, name, password, id }`.
 */
async function accountThroughApi(playwright, origin, { email, name, role, twoStep = false }) {
  const link = await asSecond(playwright, origin, (api) => api.invite({ email, name, role }));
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
  const { id } = await asSecond(playwright, origin, (api) => api.entry(email));
  return { email, name, password: PASSWORD, id };
}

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

/** The expiry as the page writes it (en-GB, the browser's own time zone, 24-hour time). */
function expiryInPage(page, expiresAt) {
  return page.evaluate((at) => {
    const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(at));
    const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
  }, expiresAt);
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Issue: Issue a reset link (with its hint) shows the link panel with focus on the link, Copy copies it, the expiry 24 hours on, and \"Reset link issued.\"; the person and Users are read again and the waiting line shows; the current password still signs in (criteria 1, 20; D-2, D-12, D-19; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const chromium = testInfo.project.name === "chromium";
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("issues", testInfo), name: "Ivo Issues", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("issued", testInfo), name: "Isa Issued", role: "standard" });
  if (chromium) await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  else {
    // Playwright grants clipboard permission in Chromium only: elsewhere copying is made to fail,
    // to show the line that says how to copy by hand (as invitation.spec.mjs does).
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")) } });
    });
  }
  await openDetail(page, origin, admin, person);
  await expect(issueButton(page)).toBeVisible();
  const hintId = await issueButton(page).getAttribute("aria-describedby");
  expect(hintId, "Issue is described by its hint").toBeTruthy();
  await expect(page.locator(`[id="${hintId}"]`)).toHaveText(ISSUE_HINT);
  await expect(waitingLine(page)).toHaveCount(0);
  const requests = watchAccountRequests(page);
  const replyPromise = page.waitForResponse((response) => new URL(response.url()).pathname === RESET_LINK_PATH);
  await watchFocusOnAppear(page, "field", "Reset link");
  const issuedAt = Date.now();
  await issueButton(page).click();
  const reply = await (await replyPromise).json();
  await expect(linkField(page)).toBeVisible();
  expect(await focusedOnAppear(page, "Reset link"), "focus on the link field as it appears").toBe(true);
  await expect(passwordSection(page).getByRole("heading", { name: "Reset link for Isa Issued", exact: true })).toBeVisible();
  const value = await linkField(page).inputValue();
  expect(RESET_LINK_PATTERN.test(value), "the field holds a reset link").toBe(true);
  expect(value === reply.link, "the field holds the link the server answered").toBe(true);
  await expect(linkField(page)).toHaveAttribute("readonly", "");
  // 24 hours from the issue (supporting criterion 20).
  const expiresIn = Date.parse(reply.expiresAt) - issuedAt;
  expect(Math.abs(expiresIn - DAY_MS), "expires 24 hours after the issue").toBeLessThan(5 * 60 * 1000);
  const expiry = await expiryInPage(page, reply.expiresAt);
  await expect(passwordSection(page)).toContainText(`Expires ${expiry}. Copy it now: it is not shown again.`);
  await expect(statusLine(page)).toHaveText(ISSUED);
  // The person and Users are read again after the issue, and the waiting line shows the new link.
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_LINK_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
  }, { message: "the person and Users read again after the issue" }).toBe(true);
  await expect(waitingLine(page)).toHaveText(`A reset link is waiting, expires ${expiry}.`);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  // Copy.
  await copyButton(page).click();
  const copyStatus = passwordSection(page).getByRole("status");
  if (chromium) {
    await expect(copyStatus).toHaveText("Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied === value, "the clipboard holds the link").toBe(true);
  } else {
    await expect(copyStatus).toHaveText("Select the link and copy it.");
    await expect(linkField(page)).toBeFocused();
    const selected = await linkField(page).evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length);
    expect(selected, "the link is selected").toBe(true);
  }
  // Focusing the field selects it.
  await issueButton(page).focus();
  await linkField(page).focus();
  expect(await linkField(page).evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "focus selects the link").toBe(true);
  // The link works: the reset read answers it, and the current password is unchanged (criterion 3).
  expect((await readLink(playwright, origin, value)).status, "the link reads").toBe(200);
  const signIn = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const answer = await signIn.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: person.email, password: PASSWORD } });
    expect(answer.status(), "the current password still signs in").toBe(200);
  } finally {
    await signIn.dispose();
  }
  // Leaving the page drops the link (D-12): Back to Users and the person's row again show no panel.
  // (The first link loads a new document; the second opens in the page, which mounts the person afresh.)
  await backLink(page).click();
  await rowFor(page, person.email).getByRole("link", { name: person.name, exact: true }).click();
  await expect(detailHeading(page, person.name)).toBeVisible();
  await expect(linkField(page)).toHaveCount(0);
  // Without its panel the line says that the address cannot be shown again (SCRUM-322).
  await expect(waitingLine(page)).toHaveText(`A reset link is waiting, expires ${expiry}. ${NOT_SHOWN_AGAIN}`);
});

test("Issue again: with a link shown, issuing again shows the new link and \"Reset link issued. The earlier link no longer works.\"; the earlier link answers the cancelled refusal (criterion 4; D-2, D-20)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("again", testInfo), name: "Aga Again", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("againtarget", testInfo), name: "Ari Again", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  const first = await linkField(page).inputValue();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  const posts = watchPosts(page, RESET_LINK_PATH);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED_REPLACED);
  const second = await linkField(page).inputValue();
  expect(RESET_LINK_PATTERN.test(second), "a new link").toBe(true);
  expect(second !== first, "the link shown is the new one").toBe(true);
  expect(posts, "one issue, no version (D-3)").toEqual([{ accountId: expect.any(String), userId: person.id }]);
  expect(await readLink(playwright, origin, first), "the earlier link is cancelled").toEqual({ status: 410, code: "reset_link_cancelled" });
  expect((await readLink(playwright, origin, second)).status, "the new link reads").toBe(200);
});

test("Cancel waiting: the waiting line's Cancel acts at once, says \"Cancelled. The link no longer works.\" with focus on the status, the waiting line and the panel go, and the link answers the cancelled refusal (D-10, D-19, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("cancels", testInfo), name: "Cas Cancels", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("cancelled", testInfo), name: "Cid Cancelled", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  const link = await linkField(page).inputValue();
  await expect(waitingLine(page)).toBeVisible();
  // Its Cancel is described by the waiting line, so it is told from a step's Cancel (whole-story
  // review, finding 18); the visible text stays "Cancel".
  await expect(cancelLinkButton(page)).toHaveAccessibleDescription(/^A reset link is waiting, expires /);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expectAccessible(page);
  const posts = watchPosts(page, RESET_CANCEL_PATH);
  const requests = watchAccountRequests(page);
  await watchFocusOnAppear(page, "status", CANCELLED);
  await cancelLinkButton(page).click();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  expect(await focusedOnAppear(page, CANCELLED), "focus on the status as it appears").toBe(true);
  await expect(waitingLine(page)).toHaveCount(0);
  await expect(linkField(page)).toHaveCount(0);
  expect(posts, "one cancel by the link id").toEqual([{ accountId: expect.any(String), linkId: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/) }]);
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
  }, { message: "the person and Users read again after the cancel" }).toBe(true);
  expect(await readLink(playwright, origin, link)).toEqual({ status: 410, code: "reset_link_cancelled" });
});

test("Gone on Cancel: a waiting link used meanwhile; Cancel says \"Not saved: …\" (link_gone) in Password, the person and Users are read again, and the waiting line goes (D-10, D-19)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("gone", testInfo), name: "Gil Gone", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("gonetarget", testInfo), name: "Gus Gone", role: "standard" });
  const link = await asSecond(playwright, origin, (api) => api.issueLink(person.email));
  await openDetail(page, origin, admin, person);
  await expect(waitingLine(page)).toBeVisible();
  await useLink(playwright, origin, link);
  const requests = watchAccountRequests(page);
  await cancelLinkButton(page).click();
  const line = passwordSection(page).getByRole("alert");
  await expect(line).toHaveText(LINK_GONE);
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${DETAIL_PATH}`, sent) > sent && requests.indexOf("GET /api/v1/accounts", sent) > sent;
  }, { message: "the person and Users read again after link_gone" }).toBe(true);
  await expect(waitingLine(page)).toHaveCount(0);
  await expect(line).toHaveText(LINK_GONE);
  expect(requests.filter((request) => request === `POST ${RESET_CANCEL_PATH}`), "sent once").toHaveLength(1);
});

test("Deactivated: a deactivated person's Password section has no Issue, only the reactivate line; Two-step verification keeps its controls (D-2, D-19; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("deact", testInfo), name: "Dee Deact", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("deacttarget", testInfo), name: "Dan Deact", role: "standard", twoStep: true });
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await openDetail(page, origin, admin, person);
  await expect(passwordSection(page)).toContainText(REACTIVATE_FIRST);
  await expect(issueButton(page)).toHaveCount(0);
  await expect(passwordSection(page).getByRole("button")).toHaveCount(0);
  await expectChip(chipIn(twoStepSection(page)), "On", "on");
  await expect(resetButton(page)).toBeVisible();
  await expect(requireButton(page)).toBeVisible();
  await expectAccessible(page);
});

test("Reset two-step: on an account with two-step on, Reset asks first (focus on the step's heading; Cancel returns focus); Confirm turns the chips Off and says \"Two-step verification reset.\" with focus on the status (supporting criterion 8; D-13, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("resets", testInfo), name: "Rex Resets", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("resettarget", testInfo), name: "Ria Reset", role: "standard", twoStep: true });
  await openDetail(page, origin, admin, person);
  await expectChip(chipIn(summary(page)), "On", "on", HEADER_PREFIX);
  await expectChip(chipIn(twoStepSection(page)), "On", "on");
  await expect(twoStepSection(page)).not.toContainText(REQUIRED_LINE);
  await expect(twoStepSection(page)).not.toContainText("Required for everyone in Settings.");
  const question = "Reset Ria Reset's two-step verification?";
  await watchFocusOnAppear(page, "heading", question);
  await resetButton(page).click();
  const confirm = step(page, question);
  await expect(confirm).toContainText(RESET_DETAIL);
  expect(await focusedOnAppear(page, question), "focus on the step's heading as it appears").toBe(true);
  await expectAccessible(page);
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(resetButton(page)).toBeFocused();
  const posts = watchPosts(page, TWO_STEP_RESET_PATH);
  await resetButton(page).click();
  await watchFocusOnAppear(page, "status", RESET_DONE);
  await step(page, question).getByRole("button", { name: "Reset two-step verification", exact: true }).click();
  await expect(statusLine(page)).toHaveText(RESET_DONE);
  expect(await focusedOnAppear(page, RESET_DONE), "focus on the status as it appears").toBe(true);
  await expectChip(chipIn(summary(page)), "Off", "off", HEADER_PREFIX);
  await expectChip(chipIn(twoStepSection(page)), "Off", "off");
  await expect(resetButton(page)).toHaveCount(0);
  expect(posts, "one reset, no version (D-3)").toEqual([{ accountId: expect.any(String), userId: person.id }]);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).twoStep, "two-step is off on the server").toBe(false);
});

test("Reset, required: on a required account with two-step on, the step says they must set it up again before anything else (D-13, D-20; review E8; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("resetreq", testInfo), name: "Rho Required", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("resetreqtarget", testInfo), name: "Ray Required", role: "standard", twoStep: true });
  await asSecond(playwright, origin, (api) => api.require(person.email, true));
  await openDetail(page, origin, admin, person);
  await expectChip(chipIn(twoStepSection(page)), "On", "on");
  await expect(twoStepSection(page)).toContainText(REQUIRED_LINE);
  await expect(removeButton(page)).toBeVisible();
  await resetButton(page).click();
  const confirm = step(page, "Reset Ray Required's two-step verification?");
  await expect(confirm).toContainText(RESET_DETAIL_REQUIRED);
  await expect(confirm).not.toContainText("Their sessions stay signed in.");
  await expectAccessible(page);
  await confirm.getByRole("button", { name: "Reset two-step verification", exact: true }).click();
  await expect(statusLine(page)).toHaveText(RESET_DONE);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
});

test("Require: on a person without two-step, Require asks first; Confirm says \"Two-step verification required.\" with focus on the status, the chip shows Required but not set up with \"Required by an administrator.\", and the Users table shows it (criteria 10, 12; D-15, D-19, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("requires", testInfo), name: "Rue Requires", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("requiretarget", testInfo), name: "Ren Required", role: "standard" });
  await openDetail(page, origin, admin, person);
  await expectChip(chipIn(twoStepSection(page)), "Off", "off");
  await expect(resetButton(page)).toHaveCount(0);
  const question = "Require two-step verification for Ren Required?";
  await watchFocusOnAppear(page, "heading", question);
  await requireButton(page).click();
  const confirm = step(page, question);
  await expect(confirm).toContainText(REQUIRE_DETAIL);
  expect(await focusedOnAppear(page, question), "focus on the step's heading as it appears").toBe(true);
  await expectAccessible(page);
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(requireButton(page)).toBeFocused();
  const posts = watchPosts(page, REQUIRE_PATH);
  await requireButton(page).click();
  await watchFocusOnAppear(page, "status", REQUIRED_DONE);
  await step(page, question).getByRole("button", { name: "Require", exact: true }).click();
  await expect(statusLine(page)).toHaveText(REQUIRED_DONE);
  expect(await focusedOnAppear(page, REQUIRED_DONE), "focus on the status as it appears").toBe(true);
  expect(posts, "one requirement with the version read (D-3)").toEqual([{ accountId: expect.any(String), userId: person.id, required: true, version: expect.any(Number) }]);
  await expectChip(chipIn(summary(page)), REQUIRED_CHIP, "required", HEADER_PREFIX);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
  await expect(twoStepSection(page)).toContainText(REQUIRED_LINE);
  await expect(twoStepSection(page)).not.toContainText("Required for everyone in Settings.");
  await expect(removeButton(page)).toBeVisible();
  await expect(requireButton(page)).toHaveCount(0);
  await expectAccessible(page);
  // The table (criterion 12).
  await page.goto(`${origin}${USERS_PATH}`);
  await expectChip(chipIn(rowFor(page, person.email)), REQUIRED_CHIP, "required");
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).twoStepRequired).toBe(true);
});

test("Remove: the requirement is removed at once, required and not set up → Off, required and set up → On, each with \"Requirement removed.\" and focus on the status (criterion 10; D-15, D-20)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("removes", testInfo), name: "Rom Removes", role: "administrator" });
  const unset = await accountThroughApi(playwright, origin, { email: emailFor("removeunset", testInfo), name: "Uno Unset", role: "standard" });
  const set = await accountThroughApi(playwright, origin, { email: emailFor("removeset", testInfo), name: "Sev Set", role: "standard", twoStep: true });
  await asSecond(playwright, origin, async (api) => {
    await api.require(unset.email, true);
    await api.require(set.email, true);
  });
  for (const [person, label, kind] of [[unset, "Off", "off"], [set, "On", "on"]]) {
    await openDetail(page, origin, admin, person);
    await expect(twoStepSection(page)).toContainText(REQUIRED_LINE);
    const posts = watchPosts(page, REQUIRE_PATH);
    await watchFocusOnAppear(page, "status", REMOVED);
    await removeButton(page).click();
    await expect(statusLine(page)).toHaveText(REMOVED);
    expect(await focusedOnAppear(page, REMOVED), "focus on the status as it appears").toBe(true);
    await expect(step(page, `Require two-step verification for ${person.name}?`)).toHaveCount(0);
    await expectChip(chipIn(twoStepSection(page)), label, kind);
    await expect(twoStepSection(page)).not.toContainText(REQUIRED_LINE);
    await expect(requireButton(page)).toBeVisible();
    expect(posts, "acts at once, with the version read").toEqual([{ accountId: expect.any(String), userId: person.id, required: false, version: expect.any(Number) }]);
  }
});

test("Stale require: the person was changed under the page; Require's Confirm says \"Not saved: …\" (user_changed) with Read again, which reads the person; the chip kept (D-3, D-15; story 1.10's D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("stalereq", testInfo), name: "Sta Stale", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("stalereqtarget", testInfo), name: "Sto Before", role: "standard" });
  await openDetail(page, origin, admin, person);
  await asSecond(playwright, origin, (api) => api.rename(person.email, "Sto After"));
  await requireButton(page).click();
  await step(page, "Require two-step verification for Sto Before?").getByRole("button", { name: "Require", exact: true }).click();
  const line = twoStepSection(page).getByRole("alert");
  await expect(line).toHaveText(STALE);
  await expect(line).toBeFocused();
  await expectChip(chipIn(twoStepSection(page)), "Off", "off");
  await twoStepSection(page).getByRole("button", { name: "Read again", exact: true }).click();
  await expect(detailHeading(page, "Sto After")).toBeVisible();
  await expect(twoStepSection(page).getByRole("alert")).toHaveCount(0);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).twoStepRequired, "nothing changed").toBe(false);
});

test("Role removed: the administrator is demoted while Require's step is open; Confirm says \"Not saved: access changed.\" (story 1.10's D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("demoted", testInfo), name: "Dem Demoted", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("demotedtarget", testInfo), name: "Dot Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await requireButton(page).click();
  const confirm = step(page, "Require two-step verification for Dot Target?");
  await expect(confirm).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const posts = watchPosts(page, REQUIRE_PATH);
  await confirm.getByRole("button", { name: "Require", exact: true }).click();
  await expect(twoStepSection(page).getByRole("alert")).toHaveText(ACCESS_CHANGED);
  await page.waitForLoadState("networkidle");
  expect(posts, "sent once, not again").toHaveLength(1);
  expect((await asSecond(playwright, origin, (api) => api.entry(person.email))).twoStepRequired).toBe(false);
});

test("Self: on one's own detail Password shows the My account line and no Issue; with two-step off there is no Require and no Reset; with it on, Reset is the My account line and Require is offered (D-15, D-28; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("self", testInfo), name: "Sue Self", role: "administrator" });
  await openDetail(page, origin, self, self);
  await expect(passwordSection(page)).toContainText(OWN_ACCOUNT);
  await expect(issueButton(page)).toHaveCount(0);
  await expectChip(chipIn(twoStepSection(page)), "Off", "off");
  await expect(requireButton(page)).toHaveCount(0);
  await expect(resetButton(page)).toHaveCount(0);
  await expectAccessible(page);
  // Two-step on, from this browser's own session (My account's routes).
  await turnOnThroughApi(page.context().request, origin, PASSWORD);
  await page.reload();
  await expect(detailHeading(page, self.name)).toBeVisible();
  await expectChip(chipIn(twoStepSection(page)), "On", "on");
  await expect(resetButton(page)).toHaveCount(0);
  await expect(twoStepSection(page)).toContainText(OWN_ACCOUNT);
  await expect(requireButton(page)).toBeVisible();
  await expect(passwordSection(page)).toContainText(OWN_ACCOUNT);
  await expectAccessible(page);
});

test("Users chips: the table's two-step cell is a chip with its label and shape: On (filled check), Off (empty circle), Required but not set up (warning triangle); an Invited row Off (criterion 12; D-19; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("chips", testInfo), name: "Chi Chips", role: "administrator" });
  const on = await accountThroughApi(playwright, origin, { email: emailFor("chipon", testInfo), name: "Ona On", role: "standard", twoStep: true });
  const off = await accountThroughApi(playwright, origin, { email: emailFor("chipoff", testInfo), name: "Ofa Off", role: "standard" });
  const required = await accountThroughApi(playwright, origin, { email: emailFor("chipreq", testInfo), name: "Req Required", role: "standard" });
  const requiredOn = await accountThroughApi(playwright, origin, { email: emailFor("chipreqon", testInfo), name: "Rqo Required-On", role: "standard", twoStep: true });
  const invited = emailFor("chipinvited", testInfo);
  await asSecond(playwright, origin, async (api) => {
    await api.require(required.email, true);
    await api.require(requiredOn.email, true);
    await api.invite({ email: invited, name: "Inv Invited", role: "standard" });
  });
  await openAt(page, origin, admin, USERS_PATH);
  await expectChip(chipIn(rowFor(page, on.email)), "On", "on");
  await expectChip(chipIn(rowFor(page, off.email)), "Off", "off");
  await expectChip(chipIn(rowFor(page, required.email)), REQUIRED_CHIP, "required");
  // Required and set up shows On; only its detail says it is required (D-19; limit 11).
  await expectChip(chipIn(rowFor(page, requiredOn.email)), "On", "on");
  await expectChip(chipIn(rowFor(page, invited)), "Off", "off");
  await expectAccessible(page);
});

test("No answer on Issue: an issue whose answer hangs up shows the no-answer line in Password; once the person is read, the next press reads first and says so, sending nothing; the press after that issues (story 1.10's D-18 for the new changes)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("noanswerissue", testInfo), name: "Nai No-Answer", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("noanswerissuetarget", testInfo), name: "Nat Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(resetLinkMatcher, (route) => route.abort("connectionreset"));
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  const posts = watchPosts(page, RESET_LINK_PATH);
  const requests = watchAccountRequests(page);
  await issueButton(page).click();
  const line = passwordSection(page).getByRole("alert");
  await expect(line).toHaveText(NO_ANSWER);
  await expect.poll(() => requests.includes(`GET ${DETAIL_PATH}`) && requests.includes("GET /api/v1/accounts"), { message: "the person and Users read again" }).toBe(true);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveText(NO_ANSWER);
  await page.unroute(resetLinkMatcher);
  await page.unroute(detailReadMatcher);
  await issueButton(page).click();
  await expect(line).toHaveText(READ_FIRST);
  await page.waitForLoadState("networkidle");
  expect(posts, "the press read the person and sent nothing").toHaveLength(1);
  await expect(linkField(page)).toHaveCount(0);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  expect(posts, "the first issue and the last").toHaveLength(2);
});

test("No answer on Issue, landed: an issue whose answer is lost after it landed clears the no-answer line once the read again shows a new waiting link; so does a lost Cancel once the read shows the link gone (whole-story review, finding 15)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("landedissue", testInfo), name: "Lan Landed", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("landedissuetarget", testInfo), name: "Lex Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  // The issue reaches the server, then its answer is lost.
  await page.route(resetLinkMatcher, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  const line = passwordSection(page).getByRole("alert");
  await issueButton(page).click();
  // The read after no answer finds the link waiting: it was made, and the line says that its address
  // never came (SCRUM-322).
  await expect(waitingLine(page)).toBeVisible();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveText(MADE_NOT_RECEIVED);
  // That line says to issue a new one: the waiting line does not repeat it.
  await expect(waitingLine(page)).toHaveText(/\. Its address cannot be shown again\.$/);
  await page.unroute(resetLinkMatcher);
  await expect(linkField(page)).toHaveCount(0);

  // A Cancel that lands and loses its answer: the read shows no waiting link, and the line goes.
  const cancelMatcher = (url) => new URL(url).pathname === RESET_CANCEL_PATH;
  await page.route(cancelMatcher, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await cancelLinkButton(page).click();
  await expect(waitingLine(page)).toHaveCount(0);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveCount(0);
  await page.unroute(cancelMatcher);
});

test("Made, not received, then replaced: after a lost reply the line that the link was made goes once a read finds another link in its place (SCRUM-322)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("madegone", testInfo), name: "Mo Made", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("madegonetarget", testInfo), name: "Mia Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(resetLinkMatcher, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  const line = passwordSection(page).getByRole("alert");
  await issueButton(page).click();
  await expect(line).toHaveText(MADE_NOT_RECEIVED);
  await expect(waitingLine(page)).toHaveText(/\. Its address cannot be shown again\.$/);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expectAccessible(page);
  // Another is issued elsewhere, and the administrator's own session ends: the read after signing in
  // again finds the other link.
  await asSecond(playwright, origin, async (api) => {
    await api.issueLink(person.email);
    await api.signOut(admin.email);
  });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const ended = page.getByRole("dialog", { name: "Your session has ended" });
  await ended.getByLabel("Email").fill(admin.email);
  await ended.getByLabel("Password").fill(PASSWORD);
  await ended.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(ended).toHaveCount(0);
  await expect(line).toHaveCount(0);
  await expect(waitingLine(page)).toContainText(NOT_SHOWN_AGAIN);
});

test("Made, but not by this person, or not found: a lost reply whose read finds another administrator's link, or one answered may_have_been_saved with no new link, never says that a link waits under your name (SCRUM-322)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("otherissuer", testInfo), name: "Oli Own", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("otherissuertarget", testInfo), name: "Ori Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  const line = passwordSection(page).getByRole("alert");
  // Never reaches the server, which says it may have been saved: the read finds no link.
  await page.route(resetLinkMatcher, (route) => route.fulfill(refusalFor("may_have_been_saved")));
  await issueButton(page).click();
  await expect(line).toHaveText(MAY_BE_ISSUED);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveText(MAY_BE_ISSUED);
  await expect(waitingLine(page)).toHaveCount(0);
  await page.unroute(resetLinkMatcher);
  // Ours is lost on the way, and another administrator issues one before the read.
  await page.reload();
  await expect(detailHeading(page, person.name)).toBeVisible();
  await page.route(resetLinkMatcher, async (route) => {
    await asSecond(playwright, origin, (api) => api.issueLink(person.email));
    await route.abort("connectionreset");
  });
  await issueButton(page).click();
  await expect(waitingLine(page)).toContainText("If nobody has it, issue a new one");
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(line).toHaveCount(0);
});

test("Self, emailed link: one's own detail with a link asked for with Forgot password never says to issue a new one (SCRUM-322; D-28)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("selfemailed", testInfo), name: "Sel Emailed", role: "administrator" });
  // The read's reply with an emailed link put in: sending one needs email set up.
  await page.route(detailReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.resetLink = { linkId: "E".repeat(22), expiresAt: new Date(Date.now() + 3600e3).toISOString(), issuedBy: null };
    await route.fulfill({ response, json: body });
  });
  await openDetail(page, origin, self, self);
  await expect(waitingLine(page)).toHaveText(/\. It was asked for with Forgot password, so its address cannot be shown here\.$/);
  await expect(passwordSection(page)).not.toContainText(/issue a new one/i);
});

test("A Require step closes on a read that finds the person required: after a rename with no answer, Require's Confirm reads first, the step closes and the line shows under Two-step verification with focus there; nothing is sent (D-15; story 1.10's D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("stepcloses", testInfo), name: "Ste Closes", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("stepclosestarget", testInfo), name: "Sky Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await page.route(renameMatcher, (route) => route.abort("connectionreset"));
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  await nameField(page).fill("Sky Renamed");
  await saveName(page).click();
  await expect(section(page, "Name").getByRole("alert")).toHaveText(NO_ANSWER);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(renameMatcher);
  await page.unroute(detailReadMatcher);
  await requireButton(page).click();
  const confirm = step(page, "Require two-step verification for Sky Target?");
  await expect(confirm).toBeVisible();
  await asSecond(playwright, origin, (api) => api.require(person.email, true));
  const posts = watchPosts(page, REQUIRE_PATH);
  await confirm.getByRole("button", { name: "Require", exact: true }).click();
  const line = twoStepSection(page).getByRole("alert");
  await expect(line).toHaveText(READ_FIRST);
  await expect(line).toBeFocused();
  await expect(confirm).toHaveCount(0);
  await expect(removeButton(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(posts, "nothing sent").toHaveLength(0);
});

test("The panel goes with its link: after Issue, deactivating the person (which cancels their links) and reactivating them shows no panel and no waiting line (D-12, D-22)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("panelgoes", testInfo), name: "Pan Goes", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("panelgoestarget", testInfo), name: "Pip Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await deactivateButton(page).click();
  await step(page, "Deactivate Pip Target?").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Deactivated.");
  await expect(passwordSection(page)).toContainText(REACTIVATE_FIRST);
  // The person is read again after Deactivate; a press meanwhile is held back.
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await reactivateButton(page).click();
  await expect(statusLine(page)).toHaveText("Reactivated. They can sign in with their password.");
  await expect(issueButton(page)).toBeVisible();
  await expect(linkField(page)).toHaveCount(0);
  // No waiting line for the link the deactivation cancelled, without a reload (whole-story review,
  // finding 2).
  await expect(waitingLine(page)).toHaveCount(0);
  await expect(cancelLinkButton(page)).toHaveCount(0);
  await page.reload();
  await expect(detailHeading(page, person.name)).toBeVisible();
  await expect(waitingLine(page)).toHaveCount(0);
});

test("Promoted: after Issue, making the person an administrator (which cancels their own links, D-22 extended on the orchestrator's ruling of 2026-12-06) shows no panel and no waiting line, and the link answers the cancelled refusal (whole-story review, finding 12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("promotes", testInfo), name: "Pro Motes", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("promoted", testInfo), name: "Pia Promoted", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  const link = await linkField(page).inputValue();
  await expect(waitingLine(page)).toBeVisible();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await section(page, "Installation role").getByRole("button", { name: "Change role", exact: true }).click();
  await step(page, "Make Pia Promoted an administrator?").getByRole("button", { name: "Make administrator", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Role changed.");
  await expect(linkField(page)).toHaveCount(0);
  await expect(waitingLine(page)).toHaveCount(0);
  expect(await readLink(playwright, origin, link)).toEqual({ status: 410, code: "reset_link_cancelled" });
});

test("Email changed, read failed: after Issue, an email change (which cancels the person's reset links, D-21) takes the panel and the waiting line away at once, even when the read after it fails (pull request 23, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("emailcancels", testInfo), name: "Ema Cancels", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("emailcancelstarget", testInfo), name: "Eli Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  const link = await linkField(page).inputValue();
  await expect(waitingLine(page)).toBeVisible();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  await section(page, "Email").getByRole("textbox", { name: "Email", exact: true }).fill(emailFor("emailcancelsnew", testInfo));
  await section(page, "Email").getByRole("button", { name: "Change email", exact: true }).click();
  await step(page, "Change Eli Target's email?").getByRole("button", { name: "Change email", exact: true }).click();
  await expect(statusLine(page)).toHaveText("Email changed. Their sessions have ended.");
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(linkField(page)).toHaveCount(0);
  await expect(waitingLine(page)).toHaveCount(0);
  await page.unroute(detailReadMatcher);
  expect(await readLink(playwright, origin, link)).toEqual({ status: 410, code: "reset_link_cancelled" });
});

test("Cancelled, read failed: the waiting line's Cancel, confirmed by the server, takes the waiting line away even when the read after it fails (pull request 23, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("cancelreadfails", testInfo), name: "Cal Fails", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("cancelreadfailstarget", testInfo), name: "Coe Target", role: "standard" });
  await openDetail(page, origin, admin, person);
  await issueButton(page).click();
  await expect(statusLine(page)).toHaveText(ISSUED);
  await expect(waitingLine(page)).toBeVisible();
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await page.route(detailReadMatcher, (route) => route.abort("failed"));
  await cancelLinkButton(page).click();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  await expect(detail(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(waitingLine(page)).toHaveCount(0);
  await expect(cancelLinkButton(page)).toHaveCount(0);
  await page.unroute(detailReadMatcher);
});

test("Story 1.21 spec 4, copy: Copy link with no clipboard API says how to copy by hand and selects the link in the same click, and pressing it twice renders the status once, never emptied between", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("noclipboard", testInfo), name: "Nico Noclipboard", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("noclipboardtarget", testInfo), name: "Nia Clipboard", role: "standard" });
  // Before any page script runs: the browser has no clipboard API (as users-invite.spec.mjs's last test).
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { value: undefined, configurable: true });
  });
  await openDetail(page, origin, admin, person);
  expect(await page.evaluate(() => navigator.clipboard), "no clipboard API").toBeUndefined();
  await issueButton(page).click();
  await expect(linkField(page)).toBeVisible();
  const status = passwordSection(page).getByRole("status");
  const COPY_FAILED = "Select the link and copy it.";
  await copyButton(page).click();
  await expect(status).toHaveText(COPY_FAILED);
  await expect(linkField(page)).toBeFocused();
  expect(await linkField(page).evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "the link is selected").toBe(true);
  // The second press: the status line is never seen empty, so the line is not announced a second time.
  await status.evaluate((element) => {
    window.__statusTexts = [];
    new MutationObserver(() => window.__statusTexts.push(element.textContent)).observe(element, { childList: true, characterData: true, subtree: true });
  });
  await copyButton(page).click();
  await expect(linkField(page)).toBeFocused();
  expect(await linkField(page).evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "the link is selected again").toBe(true);
  await expect(status).toHaveText(COPY_FAILED);
  expect(await page.evaluate(() => window.__statusTexts), "no emptied status between the two presses").not.toContain("");
});
