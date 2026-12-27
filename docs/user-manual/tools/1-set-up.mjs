import { PASSWORD, PEOPLE, button, open, run, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
const { alex } = PEOPLE;
const page = await open(browser, "alex", { fresh: true });
const phone = await open(browser, "none", { fresh: true, phone: true });

await phone.goto(run.origin); await phone.getByLabel("Set-up code").waitFor();
await shot(phone, "setup-phone");
await page.goto(run.origin); await page.getByLabel("Set-up code").waitFor();
await shot(page, "setup", { full: true });
await button(page, "Create administrator and finish").click(); await say(page, "setup-empty-errors");
const fill = async (code) => {
  await page.getByLabel("Set-up code").fill(code);
  await page.getByLabel("Name of this installation").fill("Harbourside Facilities");
  await page.getByLabel("Your name").fill(alex.name);
  await page.getByLabel("Email", { exact: true }).fill(alex.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again").fill(PASSWORD);
};
await fill("WRONGWRONGWRONGWRONGWRONG"); await button(page, "Create administrator and finish").click();
await page.getByText("That set-up code is not correct").first().waitFor(); await shot(page, "setup-wrong-code", { full: true });
await fill(run.setupCode); await button(page, "Create administrator and finish").click();
await page.getByRole("heading", { name: "Set-up is complete" }).waitFor(); await shot(page, "setup-complete");
await page.goto(`${run.origin}/setup`); await page.getByRole("heading").first().waitFor(); await say(page, "setup-closed");

});
