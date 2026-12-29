import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";

// Gaps of story 1.3 row 24 (SCRUM-290): the sign-in page and the account menu at 200% zoom and with text at twice its
// size, the size of Sign out in the menu, and the sign-in page's lines for a busy server and a failed request. At 200%
// zoom a desktop window of 1280 by 720 has 640 by 360 CSS pixels; WCAG 1.4.10 asks for a width of 320. The text is
// doubled by setting every element's font size, as a text-only zoom does, which Playwright cannot turn on.

test.describe.configure({ timeout: 90_000 });

const SIGN_IN_PATH = "/api/v1/session/sign-in";
const BUSY = "Site Survey Design is busy. Try again in a moment.";
const UNREACHABLE = "The server could not be reached. Check the connection and try again.";
const SIZES = [
  { name: "200% zoom", width: 640, height: 360 },
  { name: "320 pixels wide", width: 320, height: 256 },
];

const servers = (testInfo) => signInServers(testInfo.project.name);
const email = (page) => page.getByLabel("Email");
const password = (page) => page.getByLabel("Password", { exact: true });
const signInButton = (page) => page.getByRole("button", { name: "Sign in", exact: true });
const signInControls = (page) => [email(page), password(page), signInButton(page)];

async function openSignIn(page, testInfo) {
  await page.goto(`${servers(testInfo)[1].origin}/`);
  await expect(signInButton(page)).toBeVisible();
}

async function openAccountMenu(page, testInfo) {
  const { origin } = servers(testInfo)[1];
  await signInThroughApi(page.context(), origin, SECOND);
  // Not a landing, so the list stays whatever projects the server holds.
  await page.goto(`${origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  await page.locator(".account-trigger").click();
  await expect(page.locator(".account-panel")).toBeVisible();
}

const menuControls = (page) => {
  const panel = page.locator(".account-panel");
  return [panel.getByRole("link", { name: "Projects" }), panel.getByRole("link", { name: "Administration" }), panel.getByRole("button", { name: "My account" }), panel.getByRole("button", { name: "Sign out" })];
};

async function doubleTextSize(page) {
  await page.evaluate(() => {
    const sizes = [...document.querySelectorAll("body, body *")].map((element) => [element, parseFloat(getComputedStyle(element).fontSize)]);
    for (const [element, size] of sizes) element.style.setProperty("font-size", `${size * 2}px`, "important");
  });
}

/** No sideways scroll, no text cut off inside `within`, and each control can be scrolled to and pressed. */
async function expectAllThere(page, within, controls) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "sideways scroll").toBeLessThanOrEqual(0);
  // Polled, as a change of size or of font is laid out after the call that made it.
  const cut = () => page.evaluate((selector) => [...document.querySelector(selector).querySelectorAll("h1, h2, p, label, button, a")]
    // The drawn box, so that links and labels, which have no client width while inline, count too.
    .filter((element) => element.getBoundingClientRect().width > 0)
    .filter((element) => {
      const box = element.getBoundingClientRect();
      // Letters reach a little below a line box of 1.2: only a quarter of the font size or more is a line that does not fit.
      const lower = element.scrollHeight - element.clientHeight > parseFloat(getComputedStyle(element).fontSize) / 4;
      // An inline box has no client or scroll size of its own to compare.
      const clipped = element.clientWidth > 0 && (element.scrollWidth > element.clientWidth + 1 || lower);
      return clipped
        || box.left < -1 || box.right > document.documentElement.clientWidth + 1;
    })
    .map((element) => element.textContent), within);
  await expect.poll(cut, { message: "text cut off" }).toEqual([]);
  for (const control of controls) {
    await control.scrollIntoViewIfNeeded();
    const reached = await control.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      return x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight && element.contains(document.elementFromPoint(x, y));
    });
    expect(reached, `${await control.evaluate((element) => element.textContent || element.id)} can be reached`).toBe(true);
  }
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, servers(testInfo)[1]);
});

for (const size of SIZES) {
  test(`the sign-in page at ${size.name}: nothing cut off, no sideways scroll, every control reachable`, async ({ page }, testInfo) => {
    await page.setViewportSize(size);
    await openSignIn(page, testInfo);
    await expectAllThere(page, ".signin-page", signInControls(page));
  });

  test(`the account menu at ${size.name}: nothing cut off, no sideways scroll, every control reachable`, async ({ page }, testInfo) => {
    await page.setViewportSize(size);
    await openAccountMenu(page, testInfo);
    await expectAllThere(page, ".account-panel", menuControls(page));
  });
}

test("the sign-in page with text at twice its size: nothing cut off and every control reachable", async ({ page }, testInfo) => {
  await openSignIn(page, testInfo);
  await doubleTextSize(page);
  await expectAllThere(page, ".signin-page", signInControls(page));
});

test("the account menu with text at twice its size: nothing cut off and every control reachable", async ({ page }, testInfo) => {
  await openAccountMenu(page, testInfo);
  await doubleTextSize(page);
  await expectAllThere(page, ".account-panel", menuControls(page));
});

test("Sign out in the menu is as wide as the other items, its text whole, and a full-sized target", async ({ page }, testInfo) => {
  await openAccountMenu(page, testInfo);
  const panel = page.locator(".account-panel");
  const signOut = panel.getByRole("button", { name: "Sign out" });
  const box = await signOut.boundingBox();
  const other = await panel.getByRole("button", { name: "My account" }).boundingBox();
  expect(box.width).toBeCloseTo(other.width, 0);
  expect(box.width, "the menu's width less its padding").toBeGreaterThanOrEqual(240);
  expect(box.height).toBeGreaterThanOrEqual(testInfo.project.name === "webkit-iphone" ? 44 : 32);
  expect(await signOut.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

for (const [when, answer, words] of [
  ["the server is busy", (route) => route.fulfill({
    status: REFUSALS.signin_busy.status, contentType: "application/json", headers: { "retry-after": "5" },
    body: JSON.stringify({ error: { code: "signin_busy", message: REFUSALS.signin_busy.message } }),
  }), BUSY],
  ["the request fails on the network", (route) => route.abort("connectionreset"), UNREACHABLE],
]) {
  test(`signing in when ${when}: the page says so, takes focus there and keeps the email`, async ({ page }, testInfo) => {
    await openSignIn(page, testInfo);
    await page.route((url) => url.pathname === SIGN_IN_PATH, answer);
    await email(page).fill(SECOND.email);
    await password(page).fill(SECOND.password);
    await signInButton(page).click();
    const alert = page.getByRole("alert").filter({ hasText: words });
    await expect(alert).toHaveText(words);
    await expect(alert).toBeFocused();
    await expect(email(page)).toHaveValue(SECOND.email);
    // The password is dropped after every send (story 1.5, D-3), so it is typed again.
    await expect(password(page)).toHaveValue("");
    await expect(signInButton(page)).toBeEnabled();
  });
}
