import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { openWithoutServer, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";

// SCRUM-286: every page and asset refuses to be framed and carries `nosniff`, which makes a browser refuse a
// script, a worker or a stylesheet sent with a wrong type. So the app must still load with all it uses, and no
// page of any site, its own included, may hold it in a frame.

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ context, request }, testInfo) => {
  await stayLocal(context);
  await completeSetupThroughApi(request, signInServers(testInfo.project.name)[0]);
});

test("The app loads with its scripts, styles, PDF worker, WebAssembly and fonts under the headers", async ({ page }, testInfo) => {
  const { origin } = signInServers(testInfo.project.name)[0];
  const replies = [];
  const complaints = [];
  page.on("response", (response) => { if (response.url().startsWith(origin) && !new URL(response.url()).pathname.startsWith("/api/")) replies.push(response); });
  page.on("console", (message) => { if (/MIME|nosniff|Content.Security.Policy|X-Frame-Options/i.test(message.text())) complaints.push(message.text()); });
  page.on("pageerror", (error) => complaints.push(error.message));

  await page.goto(`${origin}/`);
  await expect(page.getByLabel("Email")).toBeVisible();
  await openWithoutServer(page, origin);
  await expect(page.locator(".app")).toBeVisible();
  // A drawing in PDF: PDF.js runs in a module worker, whose file is an `.mjs`.
  const open = page.getByRole("button", { name: "Import site plan" });
  if (!(await open.isVisible())) await page.getByRole("button", { name: "Project & layers" }).click();
  await open.click();
  const plans = await page.request.get(`${origin}/assets/demo-campus-plans.pdf`);
  await page.locator('input[type=file][accept*="application/pdf"]').setInputFiles({ name: "plans.pdf", mimeType: "application/pdf", buffer: await plans.body() });
  await expect(page.locator(".pdf-thumbnail img").first()).toBeVisible({ timeout: 60_000 });
  // What PDF.js loads only for some drawings: its decoders and its fonts.
  expect(await page.evaluate(async () => {
    const compiled = await WebAssembly.compileStreaming(fetch("/pdfjs/wasm/openjpeg.wasm"));
    const font = await new FontFace("Under the headers", "url(/pdfjs/standard_fonts/LiberationSans-Bold.ttf)").load();
    return [compiled instanceof WebAssembly.Module, font.status];
  })).toEqual([true, "loaded"]);

  const paths = replies.map((response) => new URL(response.url()).pathname);
  for (const kind of [/^\/$/, /\.js$/, /\.css$/, /pdf\.worker.*\.mjs$/, /\.wasm$/, /\.ttf$/]) expect(paths.some((path) => kind.test(path)), `${kind} was loaded`).toBe(true);
  for (const response of replies) {
    const headers = response.headers();
    expect({ status: response.status(), nosniff: headers["x-content-type-options"], frame: headers["x-frame-options"], policy: headers["content-security-policy"] }, response.url())
      .toEqual({ status: 200, nosniff: "nosniff", frame: "DENY", policy: "frame-ancestors 'none'" });
  }
  expect(complaints).toEqual([]);
});

test("No page can hold the app in a frame, not even one of its own site", async ({ page }, testInfo) => {
  const { origin } = signInServers(testInfo.project.name)[0];
  await page.goto(`${origin}/`);
  await expect(page.locator("#root")).toBeAttached();
  const asked = page.waitForRequest(`${origin}/signin?framed`);
  await page.evaluate(() => new Promise((resolve) => {
    const frame = document.createElement("iframe");
    // A refused page also ends in a load event, or an error, in either browser.
    frame.onload = frame.onerror = resolve;
    frame.src = "/signin?framed";
    document.body.append(frame);
  }));
  await asked;
  const frame = await (await page.locator("iframe").elementHandle()).contentFrame();
  expect(await frame.locator("#root").count()).toBe(0);
});
