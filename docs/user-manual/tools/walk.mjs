// Shared helpers for the manual's screenshot scripts: open the running app, write down what each
// screen says, and take pictures with every secret hidden.
import { createRequire } from "node:module";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, "..", "..", "..", "site-studio");
export const IMAGES = join(HERE, "..", "images");
const require = createRequire(join(SITE, "package.json"));
export const { chromium, devices } = require("@playwright/test");
export { currentCode, nextCode } from "../../../site-studio/browser-tests/two-step-helpers.mjs";

// The run file is written by whoever starts the local server; it holds only throwaway values.
export const RUN_FILE = process.env.MANUAL_RUN_FILE;
if (!RUN_FILE) throw new Error("Set MANUAL_RUN_FILE to the run file of a local test installation (see tools/README.md).");
export const run = JSON.parse(readFileSync(RUN_FILE, "utf8"));
export const save = (values) => { Object.assign(run, values); writeFileSync(RUN_FILE, JSON.stringify(run, null, 1)); };
const LOG = process.env.MANUAL_LOG ?? `${RUN_FILE}.log`;
const STATES = `${RUN_FILE}.states`;
mkdirSync(STATES, { recursive: true });
mkdirSync(IMAGES, { recursive: true });

export const PASSWORD = "correct horse survey lamp";
export const PEOPLE = {
  alex: { name: "Alex Morgan", email: "alex.morgan@example.com" },
  sam: { name: "Sam Patel", email: "sam.patel@example.com" },
  jo: { name: "Jo Rivera", email: "jo.rivera@example.com" },
  lee: { name: "Lee Chen", email: "lee.chen@example.com" },
};

const DESKTOP = { userAgent: devices["Desktop Chrome"].userAgent, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const PHONE = { userAgent: devices["iPhone 15"].userAgent, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

export async function open(browser, who, { phone = false, fresh = false } = {}) {
  const file = join(STATES, `${who}.json`);
  const context = await browser.newContext({
    ...(phone ? PHONE : DESKTOP), ignoreHTTPSErrors: true, locale: "en-GB",
    ...(!fresh && existsSync(file) ? { storageState: file } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.keep = () => context.storageState({ path: file });
  return page;
}

export const launch = () => chromium.launch({ args: ["--ignore-certificate-errors"] });

/** Hides links with a secret, the QR code, the set-up key, recovery codes and typed codes. */
async function hideSecrets(page) {
  await page.evaluate(() => {
    for (const input of document.querySelectorAll("input")) {
      if (/^https?:.*#/.test(input.value)) input.value = `https://survey.example.com${new URL(input.value).pathname}#(hidden in this manual)`;
      if (/^https?:\/\/127\.0\.0\.1/.test(input.value)) input.value = "https://survey.example.com";
      if (/code/i.test(input.id + (input.labels?.[0]?.textContent ?? "")) && input.value) input.value = "••••••";
    }
    document.querySelectorAll('[data-testid="two-step-codes"] li').forEach((li) => {
      const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) walker.currentNode.textContent = walker.currentNode.textContent.replace(/[a-z0-9]/gi, "•");
    });
    for (const qr of document.querySelectorAll('svg[role="img"][aria-label^="QR code"]')) {
      const part = (name, attributes) => {
        const element = document.createElementNS("http://www.w3.org/2000/svg", name);
        for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
        return element;
      };
      const words = part("text", { x: "50%", y: "50%", "text-anchor": "middle", "font-size": qr.viewBox.baseVal.width / 11, fill: "#17231f" });
      words.textContent = "QR code hidden";
      qr.replaceChildren(part("rect", { width: "100%", height: "100%", fill: "#e6ecea" }), words);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      // The local runtime reports this machine's own address and rough location: show examples instead.
      const node = walker.currentNode;
      if (/127\.0\.0\.1/.test(node.textContent)) node.textContent = node.textContent.replace(/https?:\/\/127\.0\.0\.1[:\d]*/g, "https://survey.example.com").replace(/127\.0\.0\.1 · [^\n]+/g, "203.0.113.24 · Exampleton, Exampleland").replace(/127\.0\.0\.1/g, "203.0.113.24");
      if (/^[A-Z2-7]{24,}$/.test(node.textContent.replace(/\s/g, ""))) node.textContent = "•••• •••• •••• •••• •••• •••• •••• ••••";
    }
  });
  // The last check before a picture is taken: no link token and no local address may be on the screen.
  const left = await page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll("input")].filter((input) => input.type !== "password").map((input) => input.value)].filter((text) => /#[\w-]{20,}|127\.0\.0\.1/.test(text)).length);
  if (left) throw new Error("Something secret or local is still on the screen: no picture was taken.");
}

export async function say(page, label) {
  const text = await page.evaluate(() => ([...document.querySelectorAll('[role="dialog"], dialog[open]')].at(-1) ?? document.body).innerText);
  appendFileSync(LOG, `\n===== ${label} [${new URL(page.url()).pathname}] ${await page.title()}\n${text.replace(/\n{2,}/g, "\n")}\n`);
}

/** Writes down the screen, then takes `images/<name>.png`. `of` limits it to one element. */
export async function shot(page, name, { full = false, of = null, pad = 0 } = {}) {
  await page.waitForTimeout(250);
  await say(page, name);
  await hideSecrets(page);
  await page.evaluate(() => document.activeElement?.blur?.());
  const path = join(IMAGES, `${name}.png`);
  // A window over the page fills the picture; the greyed page behind it is left out.
  const dialog = page.locator('[role="dialog"]:visible, dialog[open]').last();
  if (!of && !full && await dialog.count() && page.viewportSize().width > 600) {
    const box = await dialog.boundingBox();
    const size = page.viewportSize();
    const x = Math.max(0, box.x - 12), y = Math.max(0, box.y - 12);
    await page.screenshot({ path, clip: { x, y, width: Math.min(size.width - x, box.width + 24), height: Math.min(size.height - y, box.height + 24) } });
    return;
  }
  if (!of) { await page.screenshot({ path, fullPage: full }); return; }
  const target = typeof of === "string" ? page.locator(of).first() : of;
  await target.scrollIntoViewIfNeeded();
  if (!pad) { await target.screenshot({ path }); return; }
  const box = await target.boundingBox();
  const size = page.viewportSize();
  const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
  await page.screenshot({ path, clip: { x, y, width: Math.min(size.width - x, box.width + 2 * pad), height: Math.min(size.height - y, box.height + 2 * pad) } });
}

/** Runs one script: on a failure every open screen is written down, and the browser is always closed. */
export async function walk(steps) {
  const browser = await launch();
  try { await steps(browser); console.log("ok"); } catch (error) {
    for (const context of browser.contexts()) for (const page of context.pages()) await say(page, "FAILED HERE").catch(() => {});
    console.error(String(error.message).split("\n").slice(0, 4).join("\n"), String(error.stack).match(/\d-[a-z-]+\.mjs:\d+/)?.[0] ?? "");
    process.exitCode = 1;
  } finally { await browser.close(); }
}

export const button = (scope, name, exact = true) => scope.getByRole("button", { name, exact });

export async function signIn(page, person, password = PASSWORD) {
  await page.goto(run.origin);
  await page.getByLabel("Email", { exact: true }).fill(person.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button(page, "Sign in").click();
}
