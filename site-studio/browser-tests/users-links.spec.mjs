import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, focusedOnAppear, watchFocusOnAppear } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Unused links in Users (story 1.11, spec 6; D-9 to D-12, D-20; criteria 13 and 16, supporting 4;
// deferred rows R1, R4, R9, R10), against the real built Worker on each project's second sign-in
// server (`signInServers(project)[1]`), where real accounts may be made (story 1.7's D-11). Links and
// changes made "underneath" go through the routes from separate request contexts, as SECOND (or as an
// administrator of the test's own); the browser keeps its own cookie. The server is shared with the
// other spec files, so its list holds their links too: each test finds its own rows by email, and the
// empty and capped views answer the Users read with the test's own lists. No test here makes a
// refused sign-in. Every password here is made up for the test. A link is a secret (standing rule
// 14): it is read from a reply into a variable, compared without printing it on failure, and never
// logged.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an unused links tester's long passphrase";
const NEW_PASSWORD = "an unused links tester's brand-new passphrase";
const SESSION_PATH = "/api/v1/session";
const USERS_PATH = "/administration/users";
const USERS_READ_PATH = "/api/v1/accounts";
const RESET_LINK_PATH = "/api/v1/accounts/reset-link";
const RESET_CANCEL_PATH = "/api/v1/accounts/reset-link/cancel";
const INVITATION_CANCEL_PATH = "/api/v1/invitations/cancel";

const HEADING = "Unused links";
const CAPTION = "Invitations and reset links not yet used";
const COLUMNS = ["Link", "For", "Issued by", "Expires", "Actions"];
const NONE = "No unused links.";
const CANCELLED = "Cancelled. The link no longer works.";
const LINK_GONE = "Not saved: This link was already used, cancelled or replaced, or it expired. Nothing was changed.";
const ACCESS_CHANGED = "Not saved: access changed.";
const RESET_CAPPED = "Only the first 2,000 reset links, by expiry, are shown.";
const INVITATIONS_CAPPED = "Only the first 2,000 invitations, by email, are shown.";
const INVITATION_CANCELLED_TITLE = "This invitation was cancelled and is no longer valid.";
const RESET_CANCELLED_TITLE = "This reset link was cancelled and is no longer valid.";
const CANCELLED_DETAIL = "Ask an administrator for a new one.";
const EMAIL_INVITED = "Not saved: An invitation is waiting for that email. Cancel it in Users first. Nothing was changed.";
const EMAIL_CHANGED = "Email changed. Their sessions have ended.";
// The orchestrator's ruling of 2026-12-05 (not in wording.md).
const NO_ANSWER = "Not known whether this was saved: there was no answer from the server. Check the list before trying once more.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "userslinks");
const linksSection = (page) => page.getByRole("region", { name: HEADING, exact: true });
const linksTable = (page) => linksSection(page).getByRole("table", { name: CAPTION, exact: true });
const linkRows = (page) => linksTable(page).locator("tbody tr");
/** The Unused links rows for `email` (its For cell reads "‹name› (‹email›)"). */
const linkRowsFor = (page, email) => linkRows(page).filter({ hasText: `(${email})` });
const statusLine = (page) => linksSection(page).locator(".users-links-status");
const peopleTable = (page) => page.getByRole("table", { name: "People on this installation" });
const peopleRowFor = (page, email) => peopleTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const cancelFor = (page, kind, { name, email }) => linksSection(page).getByRole("button", { name: `Cancel the ${kind} for ${name} (${email})`, exact: true });
const usersReadMatcher = (url) => new URL(url).pathname === USERS_READ_PATH;
const ENDED_HEADING = "Your session has ended";
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const cancelMatcher = (url) => [RESET_CANCEL_PATH, INVITATION_CANCEL_PATH].includes(new URL(url).pathname);

/** Every request the page sends to the Users read and the two cancels, from now on, as "METHOD /path". */
function watchLinkRequests(page) {
  const seen = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === USERS_READ_PATH || pathname === RESET_CANCEL_PATH || pathname === INVITATION_CANCEL_PATH) seen.push(`${request.method()} ${pathname}`);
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

/** A link's secret, from its fragment. Never printed. */
const secretOf = (link) => new URL(link).hash.slice(1);

/** The link's path and fragment on the https:// origin (the link names the server's http:// one), as invitation.spec.mjs opens it. */
function openable(link, origin) {
  const address = new URL(link);
  return `${origin}${address.pathname}${address.hash}`;
}

/** What `path`'s read answers for `link` (its status and refusal code), from a request context with no cookie. */
async function readLink(playwright, origin, path, link) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { secret: secretOf(link) } });
    const body = await reply.json();
    return { status: reply.status(), code: body?.error?.code ?? null };
  } finally {
    await api.dispose();
  }
}
const readResetLink = (playwright, origin, link) => readLink(playwright, origin, "/api/v1/reset-links/read", link);
const readInvitation = (playwright, origin, link) => readLink(playwright, origin, "/api/v1/invitations/read", link);

/** Uses a reset link with a new password, from a request context with no cookie ("another tab"). */
async function useResetLink(playwright, origin, link) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/reset-links/use`, { headers: { origin, ...APP }, data: { secret: secretOf(link), password: NEW_PASSWORD } });
    expect(reply.status(), "using the link through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** An administrator's API as `who` (SECOND unless given), from a request context of its own. */
async function administratorApi(playwright, origin, who = SECOND) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, who);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  const headers = { origin, ...APP };
  async function read() {
    const reply = await api.get(`${origin}${USERS_READ_PATH}`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    return reply.json();
  }
  async function entry(email) {
    const found = (await read()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  async function change(path, email, extra = {}) {
    const { id, version } = await entry(email);
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, userId: id, version, ...extra } });
    expect(reply.status(), `${path} through the API`).toBe(200);
  }
  return {
    read,
    entry,
    setRole: (email, role) => change("/api/v1/accounts/role", email, { role }),
    deactivate: (email) => change("/api/v1/accounts/deactivate", email),
    /** An email change through the route; answers its status and refusal code. */
    async changeEmail(email, newEmail) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/email`, { headers, data: { accountId, userId: id, version, email: newEmail } });
      const body = await reply.json();
      return { status: reply.status(), code: body?.error?.code ?? null };
    },
    /** Issues a reset link for `email`. Answers `{ link, linkId, expiresAt }`; the link is never printed. */
    async issueLink(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}${RESET_LINK_PATH}`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "issuing a reset link through the API").toBe(200);
      const { link, linkId, expiresAt } = await reply.json();
      return { link, linkId, expiresAt };
    },
    /** Invites without accepting. Answers the link, which is never printed. */
    async invite({ email, name, role = "standard" }) {
      const reply = await api.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, projects: [] } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with `who`'s administrator API (SECOND unless given), from a request context used once. */
async function asAdministrator(playwright, origin, act, who = SECOND) {
  const api = await administratorApi(playwright, origin, who);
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
  const link = await asAdministrator(playwright, origin, (api) => api.invite({ email, name, role }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: secretOf(link), name, password: PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await person.dispose();
  }
  const { id } = await asAdministrator(playwright, origin, (api) => api.entry(email));
  return { email, name, password: PASSWORD, id };
}

/** Signs the browser in through the API as `admin` and opens Users, waiting for the Unused links section. */
async function openUsers(page, origin, admin) {
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
  await expect(linksSection(page).getByRole("heading", { name: HEADING, exact: true, level: 3 })).toBeVisible();
}

/** The expiry as the page writes it (en-GB, the browser's own time zone, 24-hour time). */
function expiryInPage(page, expiresAt) {
  return page.evaluate((at) => {
    const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(at));
    const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
  }, expiresAt);
}

/** A row's cells as text: Link, For, Issued by, Expires. */
async function rowCells(row) {
  return [
    await row.locator("th").innerText(),
    ...(await row.locator("td").allInnerTexts()).slice(0, 3),
  ].map((text) => text.trim());
}

/** Makes an administrator for the test, a person with a reset link from SECOND, and an invitation from SECOND. */
async function adminWithTwoLinks(playwright, origin, testInfo, label) {
  const admin = await accountThroughApi(playwright, origin, { email: emailFor(`${label}admin`, testInfo), name: `Ari ${label}`, role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor(`${label}reset`, testInfo), name: `Rae ${label}`, role: "standard" });
  const invitee = { email: emailFor(`${label}invitee`, testInfo), name: `Ivy ${label}` };
  const made = await asAdministrator(playwright, origin, async (api) => {
    const reset = await api.issueLink(person.email);
    const invitation = await api.invite(invitee);
    const { invitations } = await api.read();
    const listed = invitations.find((entry) => entry.email === invitee.email);
    return { reset, invitation, invitationExpiresAt: listed.expiresAt };
  });
  return { admin, person, invitee, ...made };
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("List: one invitation and one reset link (made through the routes) are two rows with kind, name and email, issuer and expiry, sorted with every other row by expiry; no link is shown, each has its own Cancel; issuing twice leaves one reset row (criterion 13; supporting 4; R9, R10; D-11, D-12; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, invitee, reset, invitation, invitationExpiresAt } = await adminWithTwoLinks(playwright, origin, testInfo, "list");
  // A second issue replaces the first (D-2): one reset row for the person (supporting criterion 4).
  const second = await asAdministrator(playwright, origin, (api) => api.issueLink(person.email));
  const readPromise = page.waitForResponse((response) => usersReadMatcher(response.url()) && response.request().method() === "GET");
  await openUsers(page, origin, admin);
  const read = await (await readPromise).json();

  await expect(linksSection(page).getByText(CAPTION, { exact: true })).toBeVisible();
  const headers = await linksTable(page).locator("thead th").allInnerTexts();
  expect(headers.map((text) => text.trim())).toEqual(COLUMNS);
  // The actions column's header is visually hidden.
  await expect(linksTable(page).locator("thead th").last().locator(".sr-only")).toHaveText("Actions");

  const resetRows = linkRowsFor(page, person.email);
  await expect(resetRows).toHaveCount(1);
  expect(await rowCells(resetRows)).toEqual(["Password reset", `${person.name} (${person.email})`, SECOND.name, await expiryInPage(page, second.expiresAt)]);
  const inviteRows = linkRowsFor(page, invitee.email);
  await expect(inviteRows).toHaveCount(1);
  expect(await rowCells(inviteRows)).toEqual(["Invitation", `${invitee.name} (${invitee.email})`, SECOND.name, await expiryInPage(page, invitationExpiresAt)]);
  // Each row has its own Cancel, named for its link and person.
  await expect(cancelFor(page, "password reset", person)).toBeVisible();
  await expect(cancelFor(page, "invitation", invitee)).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expect(resetRows.getByRole("button")).toHaveCount(1);
  // No link is shown again (D-12): no field, no link text, no secret anywhere in the section.
  await expect(linksSection(page).getByRole("textbox")).toHaveCount(0);
  const sectionText = await linksSection(page).innerText();
  expect(/\/(reset|invite)#/.test(sectionText), "no link in the section").toBe(false);
  expect([reset.link, second.link, invitation].some((link) => sectionText.includes(secretOf(link))), "no secret in the section").toBe(false);
  // The first issue's link was replaced: it is not listed, and the read gives one reset link for the person.
  expect(read.resetLinks.filter((entry) => entry.email === person.email).length).toBe(1);

  // Every row, the other spec files' included, in the order of the read's lists merged by expiry
  // (invitations first at the same instant, then by link id).
  const merged = [
    ...read.invitations.map((entry) => ({ kind: 0, linkId: entry.linkId, forText: `${entry.name} (${entry.email})`, expiresAt: entry.expiresAt })),
    ...read.resetLinks.map((entry) => ({ kind: 1, linkId: entry.linkId, forText: `${entry.name} (${entry.email})`, expiresAt: entry.expiresAt })),
  ].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt) || a.kind - b.kind || (a.linkId < b.linkId ? -1 : a.linkId > b.linkId ? 1 : 0));
  const shownFor = (await linkRows(page).locator("td:nth-of-type(1)").allInnerTexts()).map((text) => text.trim());
  expect(shownFor).toEqual(merged.map((entry) => entry.forText));
  // The Invited row in the people table is unchanged (story 1.10).
  await expect(peopleRowFor(page, invitee.email)).toHaveCount(1);
  await expectAccessible(page);
});

test("Same name (SCRUM-322): two people with one name have Cancel buttons with different names, and each cancels its own link", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin } = await adminWithTwoLinks(playwright, origin, testInfo, "samename");
  const [first, second] = ["samename-one", "samename-two"].map((label) => ({ name: "Alex Alike", email: emailFor(label, testInfo) }));
  await asAdministrator(playwright, origin, async (api) => { for (const who of [first, second]) await api.invite(who); });
  await openUsers(page, origin, admin);
  for (const who of [first, second]) await expect(cancelFor(page, "invitation", who)).toHaveCount(1);
  await linkRowsFor(page, second.email).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("same-name.png") });
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await linkRowsFor(page, second.email).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("same-name-phone.png") });
  await page.setViewportSize(size);
  await cancelFor(page, "invitation", second).click();
  await expect(linkRowsFor(page, second.email)).toHaveCount(0);
  await expect(cancelFor(page, "invitation", first)).toBeVisible();
});

test("Same account (SCRUM-322): an administrator's link and an emailed one for one person have Cancel buttons that also say who issued each and when it expires; the issued one's cancels it", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("twoforoneadmin", testInfo), name: "Tova Admin", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("twoforone", testInfo), name: "Toby Twolinks", role: "standard" });
  const issued = await asAdministrator(playwright, origin, (api) => api.issueLink(person.email));
  // The emailed link is put in the read's answer by the test, as the server lists one (story 1.17).
  const emailedExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await page.route(usersReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const emailed = { linkId: "E".repeat(22), userId: person.id, name: person.name, email: person.email, issuedBy: null, expiresAt: emailedExpiry };
    await route.fulfill({ response, json: { ...body, resetLinks: [...body.resetLinks, emailed] } });
  });
  await openUsers(page, origin, admin);
  await expect(linkRowsFor(page, person.email)).toHaveCount(2);
  const who = `Cancel the password reset for ${person.name} (${person.email})`;
  const issuedName = `${who}, issued by ${SECOND.name}, expires ${await expiryInPage(page, issued.expiresAt)}`;
  const emailedName = `${who}, asked for with Forgot password, expires ${await expiryInPage(page, emailedExpiry)}`;
  await expect(linksSection(page).getByRole("button", { name: emailedName, exact: true })).toBeVisible();
  const posts = watchPosts(page, RESET_CANCEL_PATH);
  await linksSection(page).getByRole("button", { name: issuedName, exact: true }).click();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  expect(posts.map((post) => post.linkId)).toEqual([issued.linkId]);
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
  await page.unroute(usersReadMatcher);
});

test("Cancel invitation: Cancel sends the invitation's link id once, says it is cancelled with focus on the status, reads Users again; its row and its Invited row go; its page shows invitation_cancelled's text (criteria 13, 16; D-10, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, invitee, invitation } = await adminWithTwoLinks(playwright, origin, testInfo, "cancelinv");
  const accountId = (await asAdministrator(playwright, origin, (api) => api.entry(admin.email))).id;
  await openUsers(page, origin, admin);
  const { linkId } = (await asAdministrator(playwright, origin, (api) => api.read())).invitations.find((entry) => entry.email === invitee.email);
  await expect(peopleRowFor(page, invitee.email)).toHaveCount(1);
  const requests = watchLinkRequests(page);
  const posts = watchPosts(page, INVITATION_CANCEL_PATH);
  await watchFocusOnAppear(page, "status", CANCELLED);
  // Acts at once (D-20): no confirmation step.
  await cancelFor(page, "invitation", invitee).click();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  expect(await focusedOnAppear(page, CANCELLED), "focus on the status as it appears").toBe(true);
  await expect(statusLine(page)).toBeFocused();
  await expect(linkRowsFor(page, invitee.email)).toHaveCount(0);
  await expect(peopleRowFor(page, invitee.email)).toHaveCount(0);
  // Sent once, by link id, never by email (D-10).
  expect(posts).toEqual([{ accountId, linkId }]);
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${INVITATION_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${USERS_READ_PATH}`, sent) > sent;
  }, { message: "Users read again after the cancel" }).toBe(true);
  expect(requests.filter((entry) => entry.startsWith("POST")).length, "one cancel sent").toBe(1);
  await expectAccessible(page);
  expect(await readInvitation(playwright, origin, invitation), "the invitation answers the cancelled refusal").toEqual({ status: 410, code: "invitation_cancelled" });
  // Its page says it was cancelled (criterion 16).
  await page.goto(openable(invitation, origin));
  await expect(page.getByRole("heading", { name: INVITATION_CANCELLED_TITLE })).toBeVisible();
  await expect(page.getByText(CANCELLED_DETAIL, { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("Cancel reset: Cancel sends the reset link's link id once, says it is cancelled with focus on the status; its row goes; its page shows reset_link_cancelled's text (criteria 13, 16; D-10; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, invitee, reset } = await adminWithTwoLinks(playwright, origin, testInfo, "cancelreset");
  const accountId = (await asAdministrator(playwright, origin, (api) => api.entry(admin.email))).id;
  await openUsers(page, origin, admin);
  const requests = watchLinkRequests(page);
  const posts = watchPosts(page, RESET_CANCEL_PATH);
  // The cancel is held until every Cancel is seen disabled; a second press then sends nothing.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(cancelMatcher, async (route) => {
    await held;
    await route.continue();
  });
  await watchFocusOnAppear(page, "status", CANCELLED);
  // The empty status line is hidden visually, never with display:none, so what is put in it is
  // announced (whole-story review, finding 8).
  await expect(statusLine(page)).toBeEmpty();
  expect(await statusLine(page).evaluate((element) => getComputedStyle(element).display), "the empty status line is rendered").not.toBe("none");
  // Pressed from the keyboard, so it has focus in WebKit too (which does not focus a clicked button).
  await cancelFor(page, "password reset", person).focus();
  await page.keyboard.press("Enter");
  // Held with aria-disabled, not disabled, so the pressed button keeps focus (finding 8).
  await expect(linksSection(page).locator('.users-links-cancel:not([aria-disabled="true"])')).toHaveCount(0);
  await expect(linksSection(page).locator(".users-links-cancel:disabled")).toHaveCount(0);
  await expect(cancelFor(page, "password reset", person)).toBeFocused();
  await cancelFor(page, "invitation", invitee).click({ force: true }).catch(() => {});
  release();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  await page.unroute(cancelMatcher);
  // Pressable again once the read after it has settled.
  await expect(cancelFor(page, "invitation", invitee)).not.toHaveAttribute("aria-disabled", "true");
  expect(await focusedOnAppear(page, CANCELLED), "focus on the status as it appears").toBe(true);
  await expect(linkRowsFor(page, person.email)).toHaveCount(0);
  // The other link stays.
  await expect(linkRowsFor(page, invitee.email)).toHaveCount(1);
  expect(posts).toEqual([{ accountId, linkId: reset.linkId }]);
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${USERS_READ_PATH}`, sent) > sent;
  }, { message: "Users read again after the cancel" }).toBe(true);
  expect(requests.filter((entry) => entry.startsWith("POST")).length, "one cancel sent, the second press ignored").toBe(1);
  expect(await readResetLink(playwright, origin, reset.link), "the link answers the cancelled refusal").toEqual({ status: 410, code: "reset_link_cancelled" });
  await page.goto(openable(reset.link, origin));
  await expect(page.getByRole("heading", { name: RESET_CANCELLED_TITLE })).toBeVisible();
  await expect(page.getByText(CANCELLED_DETAIL, { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("Gone: a reset link used in another tab before Cancel says \"Not saved: ‹link_gone›\" with focus on it, and the list is read again, without the row (D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, reset } = await adminWithTwoLinks(playwright, origin, testInfo, "gone");
  await openUsers(page, origin, admin);
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
  await useResetLink(playwright, origin, reset.link);
  const requests = watchLinkRequests(page);
  await watchFocusOnAppear(page, "status", LINK_GONE);
  await cancelFor(page, "password reset", person).click();
  await expect(statusLine(page)).toHaveText(LINK_GONE);
  expect(await focusedOnAppear(page, LINK_GONE), "focus on the line as it appears").toBe(true);
  await expect(linkRowsFor(page, person.email)).toHaveCount(0);
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${USERS_READ_PATH}`, sent) > sent;
  }, { message: "Users read again after link_gone" }).toBe(true);
  // The line stays after the read.
  await expect(statusLine(page)).toHaveText(LINK_GONE);
  await expectAccessible(page);
});

test("Empty: with no unused links the section says \"No unused links.\" and shows no table (D-11; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("emptyadmin", testInfo), name: "Edie Empty", role: "administrator" });
  // The shared server holds other files' links: the read is answered with its lists emptied.
  await page.route(usersReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, invitations: [], resetLinks: [], invitationsTruncated: false, resetLinksTruncated: false } });
  });
  await openUsers(page, origin, admin);
  await expect(linksSection(page).getByText(NONE, { exact: true })).toBeVisible();
  await expect(linksSection(page).getByRole("table")).toHaveCount(0);
  await expect(linksSection(page).getByText(RESET_CAPPED, { exact: true })).toHaveCount(0);
  await expect(linksSection(page).getByText(INVITATIONS_CAPPED, { exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("Capped: each list's truncation line shows under the section when its flag is set (D-11)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("cappedadmin", testInfo), name: "Cal Capped", role: "administrator" });
  let flags = { invitationsTruncated: true, resetLinksTruncated: true };
  await page.route(usersReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, ...flags } });
  });
  await openUsers(page, origin, admin);
  await expect(linksSection(page).getByText(RESET_CAPPED, { exact: true })).toBeVisible();
  await expect(linksSection(page).getByText(INVITATIONS_CAPPED, { exact: true })).toBeVisible();
  flags = { invitationsTruncated: false, resetLinksTruncated: true };
  await page.reload();
  await expect(linksSection(page).getByText(RESET_CAPPED, { exact: true })).toBeVisible();
  await expect(linksSection(page).getByText(INVITATIONS_CAPPED, { exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("Role removed: demoted before Cancel, the press says \"Not saved: access changed.\" and cancels nothing (D-17, D-18 of story 1.10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, reset } = await adminWithTwoLinks(playwright, origin, testInfo, "demoted");
  await openUsers(page, origin, admin);
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
  await asAdministrator(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = [];
  page.on("request", (request) => { if (request.method() === "GET" && new URL(request.url()).pathname === SESSION_PATH) sessionReads.push(request.url()); });
  await watchFocusOnAppear(page, "status", ACCESS_CHANGED);
  await cancelFor(page, "password reset", person).click();
  await expect(statusLine(page)).toHaveText(ACCESS_CHANGED);
  expect(await focusedOnAppear(page, ACCESS_CHANGED), "focus on the line as it appears").toBe(true);
  // The refusal reads the session, which takes Administration out of the menu (story 1.10's D-18).
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(administrationItem(page), "a standard user is not offered Administration").toHaveCount(0);
  await page.keyboard.press("Escape");
  // Nothing was cancelled: the link still reads.
  expect((await readResetLink(playwright, origin, reset.link)).status, "the link still reads").toBe(200);
  // The rows already read stay (story 1.10's latch, D-17).
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
});

test("No answer: a Cancel with no answer says so with focus on it, sends nothing again and reads Users again; the row still there, the line stays (story 1.10's D-18; the orchestrator's ruling of 2026-12-05)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person } = await adminWithTwoLinks(playwright, origin, testInfo, "noanswer");
  await openUsers(page, origin, admin);
  await page.route(cancelMatcher, (route) => route.abort("connectionreset"));
  const requests = watchLinkRequests(page);
  await cancelFor(page, "password reset", person).click();
  await expect(statusLine(page)).toHaveText(NO_ANSWER);
  await expect(statusLine(page)).toBeFocused();
  await expect.poll(() => {
    const sent = requests.indexOf(`POST ${RESET_CANCEL_PATH}`);
    return sent >= 0 && requests.indexOf(`GET ${USERS_READ_PATH}`, sent) > sent;
  }, { message: "Users read again after no answer" }).toBe(true);
  expect(requests.filter((entry) => entry.startsWith("POST")).length, "sent once, never again").toBe(1);
  // Nothing landed: the row is still there, and so is the line.
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
  await expect(statusLine(page)).toHaveText(NO_ANSWER);
});

test("No answer, landed: a Cancel whose answer is lost after it landed clears the line once the read again shows the row gone (the orchestrator's ruling of 2026-12-05)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, reset } = await adminWithTwoLinks(playwright, origin, testInfo, "landed");
  await openUsers(page, origin, admin);
  // The cancel reaches the server; its answer is then thrown away.
  let landed = false;
  await page.route(cancelMatcher, async (route) => {
    await route.fetch();
    landed = true;
    await route.abort("connectionreset");
  });
  const read = page.waitForResponse((response) => usersReadMatcher(response.url()) && response.request().method() === "GET");
  await cancelFor(page, "password reset", person).click();
  await read;
  expect(landed, "the cancel reached the server").toBe(true);
  await expect(linkRowsFor(page, person.email)).toHaveCount(0);
  await expect(statusLine(page)).toHaveText("");
  // The line had focus: focus went to the Users heading before it emptied (pull request 23, review
  // round 1).
  await expect(page.getByRole("heading", { name: "Users", level: 2 })).toBeFocused();
  expect(await readResetLink(playwright, origin, reset.link), "the link answers the cancelled refusal").toEqual({ status: 410, code: "reset_link_cancelled" });
});

test("Cancel under the invite panel: a Cancel whose reply comes while Invite a person's panel is open leaves focus in the panel (pull request 23, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person } = await adminWithTwoLinks(playwright, origin, testInfo, "underpanel");
  await openUsers(page, origin, admin);
  // The cancel's reply is held until the panel is open.
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  await page.route(cancelMatcher, async (route) => {
    const reply = await route.fetch();
    await released;
    await route.fulfill({ response: reply });
  });
  await cancelFor(page, "password reset", person).click();
  await page.getByRole("button", { name: "Invite a person", exact: true }).click();
  const panel = page.locator(".invite-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Email")).toBeFocused();
  const read = page.waitForResponse((response) => usersReadMatcher(response.url()) && response.request().method() === "GET");
  release();
  await read;
  await expect(statusLine(page)).toHaveText(CANCELLED);
  await expect(linkRowsFor(page, person.email)).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(panel.getByLabel("Email")).toBeFocused();
  await page.unroute(cancelMatcher);
});

test("Email then: an email change to an invited address is refused until the invitation is cancelled in Unused links; then the person's detail changes the email (deferred row R1; D-21)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, invitee } = await adminWithTwoLinks(playwright, origin, testInfo, "emailthen");
  // Before: refused with the new wording.
  expect(await asAdministrator(playwright, origin, (api) => api.changeEmail(person.email, invitee.email))).toEqual({ status: 409, code: "account_email_invited" });
  await openUsers(page, origin, admin);
  await cancelFor(page, "invitation", invitee).click();
  await expect(statusLine(page)).toHaveText(CANCELLED);
  // The person's detail (story 1.10) now changes the email to that address.
  await peopleRowFor(page, person.email).getByRole("link", { name: person.name, exact: true }).click();
  const detail = page.locator(".user-detail");
  await expect(detail.getByRole("heading", { name: person.name, exact: true, level: 2 })).toBeVisible();
  const emailSection = detail.getByRole("region", { name: "Email", exact: true });
  await emailSection.getByRole("textbox", { name: "Email", exact: true }).fill(invitee.email);
  await emailSection.getByRole("button", { name: "Change email", exact: true }).click();
  await detail.getByRole("group", { name: `Change ${person.name}'s email?`, exact: true }).getByRole("button", { name: "Change email", exact: true }).click();
  await expect(detail.locator(".user-detail-status")).toHaveText(EMAIL_CHANGED);
  await expect(page.getByText(EMAIL_INVITED, { exact: true })).toHaveCount(0);
  expect((await asAdministrator(playwright, origin, (api) => api.entry(invitee.email))).id).toBe(person.id);
});

test("Deactivated sender: an invitation from an administrator since deactivated (story 1.9's cancellation) is not listed, and its page shows invitation_cancelled's text (criterion 16; deferred row R4; D-9; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("senderviewer", testInfo), name: "Vi Viewer", role: "administrator" });
  const sender = await accountThroughApi(playwright, origin, { email: emailFor("sender", testInfo), name: "Sid Sender", role: "administrator" });
  const invitee = { email: emailFor("senderinvitee", testInfo), name: "Ina Sent" };
  const invitation = await asAdministrator(playwright, origin, (api) => api.invite(invitee), sender);
  await asAdministrator(playwright, origin, (api) => api.deactivate(sender.email));
  expect(await readInvitation(playwright, origin, invitation), "the invitation answers the cancelled refusal").toEqual({ status: 410, code: "invitation_cancelled" });
  await openUsers(page, origin, admin);
  await expect(linkRowsFor(page, invitee.email)).toHaveCount(0);
  await page.goto(openable(invitation, origin));
  await expect(page.getByRole("heading", { name: INVITATION_CANCELLED_TITLE })).toBeVisible();
  await expect(page.getByText(CANCELLED_DETAIL, { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("Session ended: a Cancel after the administrator was deactivated shows the session-ended dialog and cancels nothing (story 1.6; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const { admin, person, reset } = await adminWithTwoLinks(playwright, origin, testInfo, "ended");
  await openUsers(page, origin, admin);
  await expect(linkRowsFor(page, person.email)).toHaveCount(1);
  await asAdministrator(playwright, origin, (api) => api.deactivate(admin.email));
  await cancelFor(page, "password reset", person).click();
  await expect(endedDialog(page)).toBeVisible();
  expect((await readResetLink(playwright, origin, reset.link)).status, "the link still reads").toBe(200);
  await expectAccessible(page);
});

// Story 1.17, spec 9 (D-28's page part): an emailed reset link, which the person can ask for while an
// administrator's Issue is under way, never shows that the Issue was done. The Issue's request is lost
// before it reaches the server, and the read after it is answered by the test with a waiting link that has
// no issuer (an emailed one), as the server answers it from build 5; the no-answer line stays.
test("Emailed link while an Issue's reply is lost (D-28): the read after no answer shows a waiting link with no issuer; the no-answer line stays, as the Issue is not shown done", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("emailedadmin", testInfo), name: "Ema Admin", role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor("emailedperson", testInfo), name: "Emo Person", role: "standard" });
  const DETAIL_PATH = "/api/v1/accounts/detail";
  const DETAIL_NO_ANSWER = "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.";
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${USERS_PATH}/${encodeURIComponent(person.id)}`);
  await expect(page.getByRole("heading", { name: person.name, exact: true, level: 2 })).toBeVisible();
  const passwordSection = page.locator(".user-detail").getByRole("region", { name: "Password", exact: true });
  const waiting = passwordSection.getByText(/^A reset link is waiting, expires /);
  await expect(waiting).toHaveCount(0);

  const issueMatcher = (url) => new URL(url).pathname === RESET_LINK_PATH;
  const detailMatcher = (url) => new URL(url).pathname === DETAIL_PATH;
  const issues = watchPosts(page, RESET_LINK_PATH);
  let emailedServed = false;
  // The Issue never reaches the server.
  await page.route(issueMatcher, (route) => route.abort("connectionreset"));
  // The read after it finds an emailed link waiting: no issuer.
  await page.route(detailMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await route.fulfill({ response, json: { ...body, resetLink: { linkId: "E".repeat(22), expiresAt, issuedBy: null } } });
    emailedServed = true;
  });
  await passwordSection.getByRole("button", { name: "Issue a reset link", exact: true }).click();
  const line = passwordSection.getByRole("alert");
  await expect(line).toHaveText(DETAIL_NO_ANSWER);
  await expect.poll(() => emailedServed, { message: "the read after no answer was answered with an emailed link" }).toBe(true);
  await expect(waiting).toBeVisible();
  await expect(page.locator(".user-detail")).not.toHaveAttribute("aria-busy", "true");
  await page.waitForTimeout(300);
  await expect(line).toHaveText(DETAIL_NO_ANSWER);
  // An emailed link's waiting line says why its address cannot be shown (SCRUM-322).
  await expect(waiting).toContainText("It was asked for with Forgot password, so its address cannot be shown here. If the email did not reach them, issue a new one, which stops this one.");
  expect(issues, "one Issue sent").toHaveLength(1);
  await page.unroute(issueMatcher);
  await page.unroute(detailMatcher);
});
