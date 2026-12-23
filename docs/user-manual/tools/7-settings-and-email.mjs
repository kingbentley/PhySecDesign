import { button, open, run, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "alex");
  await page.goto(`${run.origin}/administration/settings`); await page.getByLabel("Installation name").waitFor(); await page.waitForTimeout(400); await shot(page, "settings", { full: true });
  const [first, signin, email, maps] = [0, 1, 2, 3].map((index) => page.locator("form.settings-group").nth(index));
  for (const [index, form] of [first, signin, email, maps].entries()) await shot(page, `settings-${["installation", "sign-in", "email", "maps"][index]}`, { of: form });
  // An address the page refuses, then the installation's own https address.
  await page.getByLabel("Public address").fill("http://survey.example.com/app"); await first.getByRole("button", { name: /Save/ }).click(); await page.waitForTimeout(400); await say(page, "settings-address-refused");
  await page.getByLabel("Public address").fill(run.origin); await first.getByRole("button", { name: /Save/ }).click(); await page.waitForTimeout(700); await say(page, "settings-address-saved");
  await first.getByRole("button", { name: /Save/ }).click(); await page.waitForTimeout(500); await say(page, "settings-nothing-changed");
  await page.getByLabel("Invitations last").fill("0"); await signin.getByRole("button", { name: /Save/ }).click(); await page.waitForTimeout(300); await say(page, "settings-bounds"); await page.getByLabel("Invitations last").fill("7");
  await page.getByLabel("Standard users may create projects").check(); await signin.getByRole("button", { name: /Save/ }).click(); await page.waitForTimeout(600); await say(page, "settings-creation-on");
  const service = page.getByLabel("Email service");
  await service.selectOption({ label: "SMTP server" }); await page.waitForTimeout(300); await shot(page, "settings-email-smtp", { of: email });
  await email.getByRole("button", { name: "Save", exact: true }).click(); await page.waitForTimeout(400); await say(page, "settings-smtp-empty");
  await service.selectOption({ label: "Resend" }); await page.getByLabel("Service key").fill("not-a-real-key-for-this-manual"); await page.getByLabel("Sender address").fill("survey@example.com");
  await shot(page, "settings-email-filled", { of: email }); await email.getByRole("button", { name: "Save", exact: true }).click(); await page.waitForTimeout(900); await shot(page, "settings-email-saved", { of: email });
  await button(page, "Send a test message").click(); await page.waitForTimeout(1500); await shot(page, "settings-email-working", { of: email });
  await page.getByLabel("Google Maps key").last().fill("not-a-real-key-for-this-manual"); await maps.getByRole("button", { name: /Save key/ }).click(); await page.waitForTimeout(800); await say(page, "settings-maps-saved");
  await maps.getByRole("button", { name: "Remove key" }).click(); await page.waitForTimeout(300); await say(page, "settings-maps-remove"); await page.getByRole("dialog").getByRole("button", { name: "Remove key" }).click(); await page.waitForTimeout(600);
  await service.selectOption({ label: "Off" }); await email.getByRole("button", { name: "Save", exact: true }).click(); await page.waitForTimeout(400); await say(page, "settings-email-off"); await button(page, "Keep it").click();
  await page.goto(`${run.origin}/administration/users`); await button(page, "Invite a person").click(); await page.getByLabel("Email", { exact: true }).fill("dana.okafor@example.com"); await page.getByLabel("Name", { exact: true }).fill("Dana Okafor"); await page.getByRole("radio", { name: "Standard user" }).check(); await button(page, "Create invitation").click();
  await button(page, "Email it").click(); await page.waitForTimeout(1200); await shot(page, "invite-emailed");
});
