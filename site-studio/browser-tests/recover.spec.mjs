import { randomBytes, randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { adminRecoveryForTests, signInServers } from "./playwright.config.mjs";
import { addressFor, useOwnAddress } from "./test-addresses.mjs";
import { SECOND, setUpSecondServer } from "./project-test-helpers.mjs";
import { expectAccessible, signInWithPassword, turnOnThroughApi } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";
import { TOO_EASY, expectRefusedByEnter, expectTooEasyShown, watchDescriptionOnFocus } from "./common-password-helpers.mjs";

// The recovery page (story 1.13, spec 4; D-9, D-10, D-13; wording.md) at /recover, on the second
// sign-in server of each project (set up as the other files that use it set it up, with SECOND as its
// administrator, who is left untouched), which playwright.config.mjs gives this run's administrator recovery
// secret (its JSON: the hash of a code made as the recovery command makes one). One real recovery
// per project: the run's administrator, made here through an invitation with two-step verification
// on, recovered through the page. Every refusal, the no-answer cases and `updating` are mocked
// (`page.route`); origin, counts and expiry are the server tests' (standing rule 15).
//
// The run's code exists only in the test process's environment. Nothing here prints a code, a
// password or a secret; mocked tests use a made-up code generated at run time, never sent to a server.

// Serial: the real recovery uses the run's code once, and the server holds one installation.
test.describe.configure({ mode: "serial", timeout: 120_000 });

const APP = { "x-site-survey-design": "1" };
const READ_PATH = "/api/v1/admin-recovery/read";
const USE_PATH = "/api/v1/admin-recovery/use";

const TITLE = "Recover administrator access · Site Survey Design";
const HEADING = "Recover administrator access";
const LEAD = "Enter the administrator recovery code printed by the recovery command.";
const LABEL = "Administrator recovery code";
const HINT = "24 letters and digits. Dashes and spaces do not matter.";
const EMPTY = "Enter the administrator recovery code.";
const SHAPE = "Enter all 24 letters and digits of the administrator recovery code.";
const DONE_HEADING = "Password changed";
const DONE = "Your password was changed, two-step verification was turned off, every session of this account has ended and its access tokens were revoked. Sign in with your new password.";
const NO_ANSWER_READ = "The installation did not answer. Check your connection and try again.";
const NO_ANSWER_USE = "The installation did not answer, so your password may or may not have been changed. Try signing in with the new password; if that fails, run the recovery command again for a new code.";
const MAY_HAVE_CHANGED = "Your password may already have been changed with this code. Try signing in with the new password.";
const SIGNED_IN_ELSEWHERE = (name) => `This browser is still signed in as ${name}. Sign out of that account first, then sign in with your new password.`;
const UPDATING = "Site Survey Design is updating, try again shortly.";
const BUSY = "Site Survey Design is busy. Try again shortly.";
const PASSWORD_SERVER = "Use 12 to 128 characters, not the same as your email.";
const WAIT_90 = "Too many attempts with an administrator recovery code. Wait 1 minute 30 seconds before trying again, or run the recovery command again for a new code.";

// wording.md's refusal messages (shared/refusal.ts), shown on the code field.
const CODE_REFUSALS = {
  admin_recovery_not_issued: [409, "No administrator recovery code is live for this installation: none was issued, or the last one was used or has expired. Run the recovery command for a new one; if you have just run it, wait a minute and try again."],
  admin_recovery_clock: [409, "This administrator recovery code has expired, or was made on a computer whose clock is wrong. Run the recovery command again for a new one; if this happens again, check that computer's clock."],
  admin_recovery_replaced: [409, "This installation is still taking up a new administrator recovery code. Try again in a minute."],
  admin_recovery_code_wrong: [403, "That administrator recovery code is not correct. Check it and try again. If you have just run the recovery command, wait a minute and use only the newest code."],
  admin_recovery_used: [410, "This administrator recovery code has already been used. Run the recovery command again for a new one."],
  admin_recovery_expired: [410, "This administrator recovery code has expired. Run the recovery command again for a new one."],
  admin_recovery_account_unusable: [409, "This administrator recovery code names an account that is not an active administrator of this installation. Run the recovery command again with an administrator's email address."],
};

const ACCOUNT = { name: "Morgan Mocked", email: "morgan.mocked@harbourside.example", installationName: SECOND.installationName };

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const heading = (page) => page.getByRole("heading", { name: HEADING });
const codeField = (page) => page.getByLabel(LABEL, { exact: true });
const continueButton = (page) => page.getByRole("button", { name: /^(Continue|Checking…)$/ });
const setButton = (page) => page.getByRole("button", { name: /^(Set password|Setting…)$/ });
const newPassword = (page) => page.getByLabel("New password", { exact: true });
const newPasswordAgain = (page) => page.getByLabel("New password again", { exact: true });
const general = (page) => page.getByTestId("recover-general");
const accountLead = (page) => page.getByTestId("recover-account");
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` });

/** A made-up code of the command's shape, generated at run time; never one the server holds. */
function madeUpCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 24; index += 1) code += alphabet[randomInt(alphabet.length)];
  return code;
}
/** The code as the command prints it: six groups of four joined by dashes. */
const grouped = (code) => code.match(/.{4}/g).join("-");
/** A password made at run time, long enough for the rules. */
const madePassword = () => `recovery ${randomBytes(12).toString("base64url")}`;

/** A refusal's reply. */
function refusalReply(code, { status, field, headers = {} } = {}) {
  const [known, message] = CODE_REFUSALS[code] ?? [];
  return { status: status ?? known, contentType: "application/json", headers, body: JSON.stringify({ error: { code, message: message ?? "x", ...(field ? { field } : {}) } }) };
}
const accountReply = (expiresAt) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ ...ACCOUNT, expiresAt: new Date(expiresAt).toISOString() }) });
const doneReply = { status: 200, contentType: "application/json", body: "{}" };

/** Answers the route at `path` with each reply of `replies` in turn (the last one repeats); counts the requests and keeps their bodies. */
async function mock(page, path, replies) {
  const seen = [];
  await page.route((url) => url.pathname === path, async (route) => {
    seen.push(route.request().postDataJSON());
    const reply = replies[Math.min(seen.length - 1, replies.length - 1)];
    if (reply === "abort") return route.abort("failed");
    if (typeof reply === "function") return reply(route);
    return route.fulfill(reply);
  });
  return seen;
}

/**
 * Installed before the page's scripts: wraps `fetch` so that, once the body of a reply to `path` has
 * been read, `window.__repliesHandled` is raised in the next task. Everything the page does with a
 * read reply runs in microtasks before that task, so a test that waits for the count has seen the
 * page handle the reply (whole-story review #12: no fixed wait).
 */
function countHandledReplies(path) {
  window.__repliesHandled = 0;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await original(input, init);
    if (new URL(String(input instanceof Request ? input.url : input), location.href).pathname !== path) return response;
    const text = response.text.bind(response);
    response.text = async () => {
      try {
        return await text();
      } finally {
        setTimeout(() => { window.__repliesHandled += 1; }, 0);
      }
    };
    return response;
  };
}

/** The step two lead for `account`, its expiry worded in the browser as the page words it (en-GB, the browser's time zone). */
async function leadFor(page, account, expiresAt) {
  const until = await page.evaluate((at) => {
    const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(at));
    const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
  }, expiresAt);
  expect(until).toMatch(/^([1-9]|[12][0-9]|3[01]) [A-Z][a-z]+ 20[0-9]{2}, [0-2][0-9]:[0-5][0-9]$/);
  return `This code resets the password and two-step verification of ${account.name} (${account.email}) on ${account.installationName}, and revokes the account's access tokens. It works until ${until}.`;
}

/**
 * Installed before the page's scripts: a minimal React DevTools hook that keeps each committed root,
 * so a test can look through the page's committed component state for a value (the code after Done).
 * It relies on React's private fiber shape (`memoizedState`, `next`, `queue.lastRenderedState`), as of
 * the React in package.json; each use is paired with a check that it finds the code while step two
 * holds it, so a changed shape fails rather than passing for the wrong reason.
 */
function installRootWatch() {
  const roots = new Set();
  window.__recoverRoots = roots;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers: new Map(),
    supportsFiber: true,
    inject(renderer) { const id = this.renderers.size + 1; this.renderers.set(id, renderer); return id; },
    onScheduleFiberRoot() {},
    onCommitFiberRoot(_id, root) { roots.add(root); },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    checkDCE() {},
  };
}

/** True when any committed component state or prop of the page holds `values` (any of them, as a substring). */
async function stateHolds(page, values) {
  return page.evaluate((wanted) => {
    const seen = new WeakSet();
    const holds = (value, depth) => {
      if (typeof value === "string") return wanted.some((text) => value.includes(text));
      if (!value || typeof value !== "object" || depth > 6 || seen.has(value)) return false;
      if (value.nodeType !== undefined || value === window) return false;
      seen.add(value);
      if (Array.isArray(value)) return value.some((item) => holds(item, depth + 1));
      return Object.keys(value).some((key) => key !== "_owner" && key !== "stateNode" && key !== "return" && key !== "alternate" && holds(value[key], depth + 1));
    };
    for (const root of window.__recoverRoots ?? []) {
      const stack = [root.current];
      while (stack.length) {
        const fiber = stack.pop();
        if (!fiber) continue;
        for (let hook = fiber.memoizedState; hook && typeof hook === "object"; hook = hook.next) {
          if (holds(hook.memoizedState, 0) || holds(hook.baseState, 0) || holds(hook.queue?.lastRenderedState, 0)) return true;
          if (!("next" in hook)) break;
        }
        if (holds(fiber.memoizedProps, 0)) return true;
        stack.push(fiber.child, fiber.sibling);
      }
    }
    return false;
  }, values);
}

/** The code is in neither the address nor the browser's storage. */
async function expectCodeNowhere(page, code) {
  for (const form of [code, grouped(code), code.toLowerCase()]) expect(page.url().includes(form), "the code is not in the address").toBe(false);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, history.state]));
  for (const form of [code, grouped(code)]) expect(stored.includes(form), "the code is not in storage").toBe(false);
}

async function openRecover(page, testInfo) {
  await useOwnAddress(page, testInfo);
  await page.goto(`${server(testInfo).origin}/recover`);
  await expect(heading(page)).toBeVisible();
}

async function enterCode(page, code) {
  await codeField(page).fill(code);
  await continueButton(page).click();
}

async function setPassword(page, password) {
  await newPassword(page).fill(password);
  await newPasswordAgain(page).fill(password);
  await setButton(page).click();
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test.describe("one real recovery (D-13)", () => {
  test("Recovery: an administrator with two-step verification on is recovered through /recover; Afterwards and Old session", async ({ page, playwright }, testInfo) => {
    const { email, code, expiresAt } = adminRecoveryForTests(testInfo.project.name);
    if (Date.now() >= expiresAt) throw new Error("code expired: run longer than its life");
    if (testInfo.repeatEachIndex > 0 || testInfo.retry > 0) throw new Error("the run has one administrator recovery code, used once: this test cannot be repeated within a run (D-13)");
    const { origin } = server(testInfo);
    const name = "Recovery Administrator";
    const oldPassword = madePassword();
    const password = madePassword();

    // The run's administrator, made through an invitation as an administrator, with two-step on. Its
    // context keeps the session it was given, for "Old session".
    const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    let link;
    try {
      const signIn = await admin.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: SECOND.email, password: SECOND.password } });
      expect(signIn.status(), "the fixture administrator's sign-in").toBe(200);
      const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
      const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "administrator" } });
      expect(invite.status(), "inviting the run's administrator").toBe(200);
      ({ link } = await invite.json());
    } finally {
      await admin.dispose();
    }
    const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: oldPassword } });
      expect(accept.status(), "accepting the invitation").toBe(200);
      await turnOnThroughApi(person, origin, oldPassword);
      expect((await (await person.get(`${origin}/api/v1/session`, { headers: APP })).json()).signedIn, "the old session is live before").toBe(true);

      await page.addInitScript(installRootWatch);
      await openRecover(page, testInfo);
      await expect(page).toHaveTitle(TITLE);
      await expect(heading(page)).toBeFocused();
      await expect(page.getByText(LEAD, { exact: true })).toBeVisible();
      await expect(page.getByText(HINT, { exact: true })).toBeVisible();
      await expect(codeField(page)).toHaveAttribute("autocomplete", "off");
      await expect(codeField(page)).toHaveAttribute("spellcheck", "false");
      if (testInfo.project.name === "chromium") await expectSharedClasses(page);
      await expectAccessible(page);

      // The code as printed, with its dashes.
      await enterCode(page, grouped(code));
      await expect(accountLead(page)).toHaveText(await leadFor(page, { name, email, installationName: SECOND.installationName }, expiresAt));
      await expect(heading(page)).toBeFocused();
      await expectCodeNowhere(page, code);
      expect(await stateHolds(page, [code, grouped(code)]), "step two holds the code").toBe(true);
      await expectAccessible(page);

      // Story 12.2: a password too easy to guess is refused, everything kept, announced, and the code stays usable.
      await newPassword(page).fill("PASSWORDPASSWORD");
      await newPasswordAgain(page).fill("PASSWORDPASSWORD");
      const typed = [["New password", "PASSWORDPASSWORD"], ["New password again", "PASSWORDPASSWORD"]];
      await expectRefusedByEnter(page, { field: newPassword(page), path: USE_PATH, typed });
      await expect(general(page)).toHaveText("");
      if (testInfo.project.name === "chromium") await expectSharedClasses(page);
      await expectAccessible(page);
      await newPassword(page).press("End");
      await newPassword(page).press("Backspace");
      await expect(page.getByText(TOO_EASY)).toHaveCount(0);
      await newPassword(page).fill("123456789012");
      await newPasswordAgain(page).fill("123456789012");
      const described = await watchDescriptionOnFocus(newPassword(page));
      await setButton(page).click();
      await expectTooEasyShown(page, newPassword(page), [["New password", "123456789012"], ["New password again", "123456789012"]]);
      expect(await described(), "the line is drawn when the focus arrives").toContain(TOO_EASY);
      expect((await (await person.get(`${origin}/api/v1/session`, { headers: APP })).json()).signedIn, "the old session is still live").toBe(true);

      const session = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
      await setPassword(page, password);
      await expect(page.getByRole("heading", { name: DONE_HEADING })).toBeFocused();
      await expect(page.getByTestId("recover-done")).toHaveText(DONE);
      await session;
      // This browser holds no other session, so no sign-out line.
      await expect(page.getByTestId("recover-signed-in")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
      await expectCodeNowhere(page, code);
      expect(await stateHolds(page, [code, grouped(code)]), "the code is cleared on Done").toBe(false);
      await expectAccessible(page);

      // Old session (criterion 5): the session made before is gone.
      const read = await (await person.get(`${origin}/api/v1/session`, { headers: APP })).json();
      expect(read.signedIn, "the old session reads as signed out").toBe(false);
      const account = await person.get(`${origin}/api/v1/account`, { headers: APP });
      expect(account.status()).toBe(401);
      expect((await account.json()).error?.code).toBe("not_signed_in");
    } finally {
      await person.dispose();
    }

    // Afterwards (criterion 4): the old password is refused; the new one alone signs in, with no
    // second step, and two-step set-up is offered.
    const refused = await signInWithPassword(playwright, origin, { email, password: oldPassword }, { address: addressFor(testInfo) });
    expect(refused.status, "the old password is refused").toBe(401);
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(signInHeading(page)).toBeVisible();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const body = await (await reply).json();
    expect(body.secondStep, "no second step").toBeUndefined();
    expect(body.offerTwoStep).toBe(true);
    await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();

    // The server's own administrator (the other files' fixture) is untouched.
    const fixture = await signInWithPassword(playwright, origin, { email: SECOND.email, password: SECOND.password });
    expect(fixture.status).toBe(200);
  });
});

test.describe("mocked replies", () => {
  test("Empty: Continue with nothing, or only dashes and spaces, sends no request; Different code and Reload start again empty", async ({ page }, testInfo) => {
    const reads = await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await openRecover(page, testInfo);
    for (const value of ["", " - -  -"]) {
      await codeField(page).fill(value);
      await continueButton(page).click();
      await expect(page.locator("#recover-code-error")).toHaveText(EMPTY);
      await expect(codeField(page)).toBeFocused();
      await expect(codeField(page)).toHaveAttribute("aria-describedby", "recover-code-error recover-code-hint");
      await expect(codeField(page)).toHaveAttribute("aria-invalid", "true");
    }
    expect(reads.length, "no read on an empty field").toBe(0);

    // Different code: step two, Use a different code: step one, the field empty.
    const code = madeUpCode();
    await enterCode(page, ` ${grouped(code).toLowerCase()} `);
    await expect(accountLead(page)).toBeVisible();
    expect(reads.length).toBe(1);
    expect(reads[0], "the code as typed, in the body").toEqual({ code: ` ${grouped(code).toLowerCase()} ` });
    await page.getByRole("button", { name: "Use a different code" }).click();
    await expect(heading(page)).toBeFocused();
    await expect(codeField(page)).toHaveValue("");
    await expect(page.locator("#recover-code-error")).toHaveCount(0);

    // Reload on step two: step one, nothing kept.
    await enterCode(page, code);
    await expect(accountLead(page)).toBeVisible();
    await page.reload();
    await expect(heading(page)).toBeVisible();
    await expect(codeField(page)).toHaveValue("");
    await expect(accountLead(page)).toHaveCount(0);
    await expectCodeNowhere(page, code);
  });

  test("Double submit: Continue twice and Set password twice send one request each, held while sending", async ({ page }, testInfo) => {
    let releaseRead;
    const readHeld = new Promise((resolve) => { releaseRead = resolve; });
    let releaseUse;
    const useHeld = new Promise((resolve) => { releaseUse = resolve; });
    const reads = await mock(page, READ_PATH, [async (route) => { await readHeld; await route.fulfill(accountReply(Date.now() + 3_600_000)); }]);
    const uses = await mock(page, USE_PATH, [async (route) => { await useHeld; await route.fulfill(doneReply); }]);
    await openRecover(page, testInfo);
    await codeField(page).fill(madeUpCode());
    await continueButton(page).click();
    await expect(page.getByRole("button", { name: "Checking…" })).toHaveAttribute("aria-disabled", "true");
    // The field is held too, so step two shows the account of the code it will send.
    await expect(codeField(page)).toHaveAttribute("readonly", "");
    // Forced: Playwright would wait for a button marked aria-disabled; the page's own guard is what is tested.
    await continueButton(page).click({ force: true });
    await page.keyboard.press("Enter");
    releaseRead();
    await expect(accountLead(page)).toBeVisible();
    expect(reads.length, "one read").toBe(1);

    const password = madePassword();
    await setPassword(page, password);
    await expect(page.getByRole("button", { name: "Setting…" })).toHaveAttribute("aria-disabled", "true");
    await setButton(page).click({ force: true });
    await page.keyboard.press("Enter");
    releaseUse();
    await expect(page.getByRole("heading", { name: DONE_HEADING })).toBeVisible();
    expect(uses.length, "one use").toBe(1);
  });

  test("Held password: while Set password is sending, both password fields are read-only and keep focus, typing changes nothing, and the password sent is the one typed (pull request 25, review round 1)", async ({ page }, testInfo) => {
    let releaseUse;
    const useHeld = new Promise((resolve) => { releaseUse = resolve; });
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    const uses = await mock(page, USE_PATH, [async (route) => { await useHeld; await route.fulfill(doneReply); }]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    const password = madePassword();
    await newPassword(page).fill(password);
    await newPasswordAgain(page).fill(password);
    // Sent with Enter from the second field, so focus is in a field while the request is held.
    await newPasswordAgain(page).press("Enter");
    await expect(page.getByRole("button", { name: "Setting…" })).toHaveAttribute("aria-disabled", "true");
    await expect(newPassword(page)).toHaveAttribute("readonly", "");
    await expect(newPasswordAgain(page)).toHaveAttribute("readonly", "");
    await expect(newPasswordAgain(page)).toBeFocused();
    await page.keyboard.type("more");
    // Typed only: in WebKit, Backspace in a read-only field goes back in history.
    await newPassword(page).focus();
    await page.keyboard.type("more");
    // Compared in the page, so a failure prints no password.
    expect(await newPassword(page).evaluate((element, typed) => element.value === typed, password), "the first field is unchanged").toBe(true);
    expect(await newPasswordAgain(page).evaluate((element, typed) => element.value === typed, password), "the second field is unchanged").toBe(true);
    releaseUse();
    await expect(page.getByRole("heading", { name: DONE_HEADING })).toBeVisible();
    expect(uses.length, "one use").toBe(1);
    expect(uses[0].password === password, "the password sent is the one typed").toBe(true);
  });

  test("Held password, then a refused password: the fields are editable again once the reply is in", async ({ page }, testInfo) => {
    let releaseUse;
    const useHeld = new Promise((resolve) => { releaseUse = resolve; });
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, [async (route) => { await useHeld; await route.fulfill(refusalReply("invalid_input", { status: 400, field: "password" })); }]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(newPassword(page)).toHaveAttribute("readonly", "");
    releaseUse();
    await expect(newPassword(page)).toBeFocused();
    await expect(newPassword(page)).not.toHaveAttribute("readonly");
    await expect(newPasswordAgain(page)).not.toHaveAttribute("readonly");
    await newPassword(page).fill(madePassword());
  });

  test("Use a different code while Set password is sending: the late reply is dropped, and step one stays", async ({ page }, testInfo) => {
    let releaseUse;
    const useHeld = new Promise((resolve) => { releaseUse = resolve; });
    let replied;
    const answered = new Promise((resolve) => { replied = resolve; });
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, [async (route) => { await useHeld; await route.fulfill(doneReply); replied(); }]);
    await page.addInitScript(countHandledReplies, USE_PATH);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(page.getByRole("button", { name: "Setting…" })).toBeVisible();
    await page.getByRole("button", { name: "Use a different code" }).click();
    await expect(heading(page)).toBeFocused();
    releaseUse();
    await answered;
    // The page has read the late reply and done all it will with it; then, after one more frame and
    // task for any render it scheduled, check nothing moved.
    await page.waitForFunction(() => window.__repliesHandled === 1);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
    await expect(page.getByRole("heading", { name: DONE_HEADING })).toHaveCount(0);
    await expect(codeField(page)).toHaveValue("");
    await expect(general(page)).toHaveText("");
  });

  test("Chunk retry: the recovery page's code or the link pages' stylesheet failing once to load is asked for again, and the page shows, styled", async ({ page }, testInfo) => {
    const { origin } = server(testInfo);
    await useOwnAddress(page, testInfo);
    for (const pattern of [/\/assets\/RecoverPage-[^/]*\.js$/, /\/assets\/invitation-[^/]*\.css$/]) {
      // Routing turns the browser's cache off, so each load asks the server for the chunk.
      let failed = 0;
      const chunk = (url) => pattern.test(new URL(url).pathname);
      await page.route(chunk, (route) => {
        if (failed > 0) return route.fallback();
        failed += 1;
        return route.abort("failed");
      });
      await page.goto(`${origin}/recover`);
      await expect(heading(page), String(pattern)).toBeVisible();
      expect(failed, `the first request for ${pattern} failed`).toBe(1);
      await expect(page.getByText("The recovery page could not be loaded")).toHaveCount(0);
      await expect(continueButton(page), `${pattern}: styled`).toHaveCSS("background-color", "rgb(0, 126, 115)");
      await page.unroute(chunk);
    }
  });

  test("Each refusal: every code refusal of wording.md shows on the code field, which is focused", async ({ page }, testInfo) => {
    const codes = Object.keys(CODE_REFUSALS);
    const replies = [...codes.map((code) => refusalReply(code)), refusalReply("invalid_input", { status: 400, field: "code" })];
    const expected = [...codes.map((code) => CODE_REFUSALS[code][1]), SHAPE];
    await mock(page, READ_PATH, replies);
    await openRecover(page, testInfo);
    await codeField(page).fill(madeUpCode());
    for (const message of expected) {
      await continueButton(page).click();
      await expect(page.locator("#recover-code-error")).toHaveText(message);
      await expect(codeField(page)).toBeFocused();
      await expect(codeField(page)).toHaveAttribute("aria-describedby", "recover-code-error recover-code-hint");
      await expect(heading(page)).toBeVisible();
    }
    await expectAccessible(page);
  });

  test("Wait: a 429 with seconds gives the wait line with its time", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [refusalReply("admin_recovery_wait", { status: 429, headers: { "retry-after": "90" } })]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(page.locator("#recover-code-error")).toHaveText(WAIT_90);
    await expect(codeField(page)).toBeFocused();
  });

  test("Password refusal stays on step two with the field's message; a code refusal in step two returns to step one with its message and the password cleared", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    const uses = await mock(page, USE_PATH, [refusalReply("invalid_input", { status: 400, field: "password" }), refusalReply("admin_recovery_expired")]);
    await openRecover(page, testInfo);
    const code = madeUpCode();
    await enterCode(page, code);
    await expect(accountLead(page)).toBeVisible();
    const password = madePassword();
    await setPassword(page, password);
    await expect(page.locator("#recover-password-error")).toHaveText(PASSWORD_SERVER);
    await expect(newPassword(page)).toBeFocused();
    await expect(accountLead(page)).toBeVisible();

    await setButton(page).click();
    await expect(page.locator("#recover-code-error")).toHaveText(CODE_REFUSALS.admin_recovery_expired[1]);
    await expect(codeField(page)).toBeFocused();
    await expect(accountLead(page)).toHaveCount(0);
    expect(uses.length).toBe(2);
    // Back to step two: the password fields start empty.
    await continueButton(page).click();
    await expect(accountLead(page)).toBeVisible();
    await expect(newPassword(page)).toHaveValue("");
    await expect(newPasswordAgain(page)).toHaveValue("");
  });

  test("No answer: on the read, and on the use; then 'used' says the password may already have been changed and stays on step two", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, ["abort", accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, ["abort", refusalReply("admin_recovery_used")]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(general(page)).toHaveText(NO_ANSWER_READ);
    await expect(general(page)).toBeFocused();
    await expect(codeField(page)).toBeVisible();

    await continueButton(page).click();
    await expect(accountLead(page)).toBeVisible();
    await expect(general(page)).toHaveCount(1);
    await expect(general(page)).toHaveText("");
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
    await expect(general(page)).toBeFocused();
    await expect(accountLead(page)).toBeVisible();

    await setButton(page).click();
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(general(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
    await expect(accountLead(page)).toBeVisible();
    await expect(page.locator("#recover-code-error")).toHaveCount(0);
  });

  test("May have been changed: a use answered so says it and to try the new password; sent again and used by then, the may-have-changed line with a way to sign in; one request each (story 12.1, E01-REQ-12)", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    const sent = await answerInTurn(page, USE_PATH, [refusalFor("may_have_been_saved"), refusalFor("admin_recovery_not_issued")]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
    await expect(general(page)).toBeFocused();
    await expectNoneSentByItself(page, sent, 1);
    await setButton(page).click();
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(general(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
    await expect(accountLead(page)).toBeVisible();
    await expectNoneSentByItself(page, sent, 2);
    await expectAccessible(page);
  });

  test("No answer, then 'not issued' (the server's answer to a used code, D-4): the may-have-changed line, on step two (ruling of 2026-12-08)", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, ["abort", refusalReply("admin_recovery_not_issued")]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
    await setButton(page).click();
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(general(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
    await expect(accountLead(page)).toBeVisible();
    await expect(page.locator("#recover-code-error")).toHaveCount(0);
  });

  test("No answer, then busy, updating and a refused password in between, then 'not issued' or 'replaced': still the may-have-changed line, on step two (whole-story review #6)", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, [
      "abort",
      refusalReply("signin_busy", { status: 503 }),
      refusalReply("updating", { status: 503 }),
      refusalReply("invalid_input", { status: 400, field: "password" }),
      refusalReply("admin_recovery_not_issued"),
      refusalReply("admin_recovery_replaced"),
    ]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
    await setButton(page).click();
    await expect(general(page)).toHaveText(BUSY);
    await setButton(page).click();
    await expect(general(page)).toHaveText(UPDATING);
    await setButton(page).click();
    await expect(page.locator("#recover-password-error")).toHaveText(PASSWORD_SERVER);
    await setPassword(page, madePassword());
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(accountLead(page)).toBeVisible();
    await setButton(page).click();
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(general(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
    await expect(accountLead(page)).toBeVisible();
    await expect(page.locator("#recover-code-error")).toHaveCount(0);
  });

  test("No answer, then a password too easy to guess, then 'not issued': still the may-have-changed line, not that the code never worked (story 12.2)", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    const uses = await mock(page, USE_PATH, ["abort", refusalReply("password_too_common", { status: 400, field: "password" }), refusalReply("admin_recovery_not_issued", { status: 409 })]);
    await openRecover(page, testInfo);
    await enterCode(page, grouped(madeUpCode()));
    await setPassword(page, madePassword());
    await expect(general(page)).toContainText(NO_ANSWER_USE);
    await setPassword(page, "PASSWORDPASSWORD");
    await expectTooEasyShown(page, newPassword(page), [["New password", "PASSWORDPASSWORD"], ["New password again", "PASSWORDPASSWORD"]]);
    await setPassword(page, madePassword());
    await expect(general(page)).toContainText(MAY_HAVE_CHANGED);
    await expect(newPassword(page)).toBeVisible();
    await expect(codeField(page)).toHaveCount(0);
    expect(uses).toHaveLength(3);
  });

  test("'Not issued' after a no answer was settled by a refusal of the code, or with no no answer at all, keeps its own line and returns to step one", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, ["abort", refusalReply("admin_recovery_expired"), refusalReply("admin_recovery_not_issued")]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
    await setButton(page).click();
    await expect(page.locator("#recover-code-error")).toHaveText(CODE_REFUSALS.admin_recovery_expired[1]);
    await continueButton(page).click();
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(page.locator("#recover-code-error")).toHaveText(CODE_REFUSALS.admin_recovery_not_issued[1]);
    await expect(codeField(page)).toBeFocused();
    await expect(accountLead(page)).toHaveCount(0);
  });

  test("Updating on the read and on the use, and HTTPS (as the reset page maps it: no answer)", async ({ page }, testInfo) => {
    await mock(page, READ_PATH, [refusalReply("updating", { status: 503 }), refusalReply("https_required", { status: 403 }), accountReply(Date.now() + 3_600_000)]);
    await mock(page, USE_PATH, [refusalReply("updating", { status: 503 }), refusalReply("https_required", { status: 403 })]);
    await openRecover(page, testInfo);
    await enterCode(page, madeUpCode());
    await expect(general(page)).toHaveText(UPDATING);
    await continueButton(page).click();
    await expect(general(page)).toHaveText(NO_ANSWER_READ);
    await continueButton(page).click();
    await expect(accountLead(page)).toBeVisible();
    await setPassword(page, madePassword());
    await expect(general(page)).toHaveText(UPDATING);
    await setButton(page).click();
    await expect(general(page)).toHaveText(NO_ANSWER_USE);
  });

  test("Another account here: Done adds the sign-out line; the code is cleared on Done and never in the address", async ({ page }, testInfo) => {
    const { origin } = server(testInfo);
    await page.addInitScript(installRootWatch);
    // This browser signed in as the server's own administrator (the page's own context, so its cookie).
    const signIn = await page.request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: SECOND.email, password: SECOND.password } });
    expect(signIn.status()).toBe(200);
    const expiresAt = Date.now() + 3_600_000;
    const reads = await mock(page, READ_PATH, [accountReply(expiresAt)]);
    const uses = await mock(page, USE_PATH, [doneReply]);
    await openRecover(page, testInfo);
    const code = madeUpCode();
    await enterCode(page, grouped(code));
    await expect(accountLead(page)).toHaveText(await leadFor(page, ACCOUNT, expiresAt));
    // The look through the page's state finds the code while step two holds it, so its "false" after
    // Done means something.
    expect(await stateHolds(page, [code, grouped(code)]), "step two holds the code").toBe(true);
    const password = madePassword();
    await setPassword(page, password);
    await expect(page.getByRole("heading", { name: DONE_HEADING })).toBeFocused();
    await expect(page.getByTestId("recover-signed-in")).toHaveText(SIGNED_IN_ELSEWHERE(SECOND.name));
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    expect(uses).toEqual([{ code: grouped(code), password }]);
    expect(reads).toEqual([{ code: grouped(code) }]);
    await expectCodeNowhere(page, code);
    expect(await stateHolds(page, [code, grouped(code)]), "the code is cleared on Done").toBe(false);
    await expectAccessible(page);
    // The fixture administrator's session stays (no route here ended it).
    expect((await (await page.request.get(`${origin}/api/v1/session`, { headers: APP })).json()).signedIn).toBe(true);
  });
});
