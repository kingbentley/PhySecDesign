import { PASSWORD, PEOPLE, button, open, run, save, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const { sam, jo, lee } = PEOPLE;
  const page = await open(browser, "alex");
  await page.goto(`${run.origin}/projects`); await button(page, "Create project").click(); await shot(page, "project-create");
  await button(page, "Create").click(); await page.waitForTimeout(300); await say(page, "project-create-empty");
  for (const [index, name] of ["Riverside Depot", "Harbour Office"].entries()) {
    if (index) await button(page, "Create project").first().click();
    await page.getByLabel("Project name").fill(name); await page.locator("form.projects-form button[type=submit]").click();
    await page.getByRole("link", { name }).waitFor();
  }
  await shot(page, "projects-list");

  await page.goto(`${run.origin}/administration/users`); await button(page, "Invite a person").waitFor(); await say(page, "users-first");
  await button(page, "Invite a person").click(); await page.getByLabel("Email", { exact: true }).waitFor(); await page.waitForTimeout(500); await shot(page, "invite-form");
  await button(page, "Create invitation").click(); await page.waitForTimeout(300); await say(page, "invite-empty");
  const links = {};
  const invite = async (person, role, projectRole) => {
    await page.getByLabel("Email", { exact: true }).fill(person.email); await page.getByLabel("Name", { exact: true }).fill(person.name);
    await page.getByRole("radio", { name: role, exact: true }).check();
    if (projectRole) await page.getByRole("radiogroup", { name: "Riverside Depot" }).getByRole("radio", { name: projectRole }).check();
    if (person === sam) await shot(page, "invite-filled");
    await button(page, "Create invitation").click(); await page.locator("#invite-link").waitFor();
    links[person.email] = await page.locator("#invite-link").inputValue();
  };
  await invite(sam, "Standard user", "Editor"); await shot(page, "invite-link");
  await button(page, "Invite another person").click(); await invite(jo, "Standard user", null);
  await button(page, "Invite another person").click(); await invite(lee, "Administrator", null);
  await say(page, "invite-admin"); await button(page, "Close").click(); await page.waitForTimeout(400); await shot(page, "users-unused-links", { full: true });
  // The local runtime calls itself http; people would use the installation's https address.
  for (const email of Object.keys(links)) links[email] = links[email].replace(/^http:/, "https:");
  save({ links });

});
