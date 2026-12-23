// The list of access tokens (story 1.19, builds 12 and 12b): My account and a user's detail draw the same one, and ask
// about a token alike, so both spec files check it here. Kept out of any *.spec.mjs file, which Playwright would
// register as tests.
import { expect } from "@playwright/test";
import { expectAccessible } from "./two-step-helpers.mjs";

/**
 * In `region`, the list's own scrolling region, on a phone's width: the Name column takes at most half of it and stays
 * in place, opaque and above the other cells, while `revoke`, a row's button, is reached; the button's focus ring is not
 * under it. A thin line in the theme's border colour stands on the column's inner edge and nowhere else between two
 * columns, before the list is scrolled and after, in both colour schemes the browser may ask for (the app has one theme),
 * with axe in each. `inRow` is a name in the list whose row is looked at beside the head.
 */
export async function expectNameStaysInPlace(region, revoke, inRow) {
  await region.scrollIntoViewIfNeeded();
  const measure = () => region.evaluate((element, wanted) => {
    const box = element.getBoundingClientRect();
    const line = [...element.querySelectorAll("tbody tr")].find((row) => row.firstElementChild.textContent === wanted);
    line.scrollIntoView({ block: "center", inline: "nearest" });
    // From the token's own value, "#rrggbb": an element put in the page to read it may disturb the scroll to come.
    const hex = getComputedStyle(document.documentElement).getPropertyValue("--color-border").trim();
    const themeBorder = `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
    const side = (cell, name) => { const style = getComputedStyle(cell); return `${style[`border${name}Width`]} ${style[`border${name}Style`]} ${style[`border${name}Color`]}`; };
    return [element.querySelector("thead tr"), line].map((row) => {
      const cell = row.firstElementChild;
      const { left, right, top, height, width } = cell.getBoundingClientRect();
      const drawn = document.elementFromPoint(right - 2, top + height / 2);
      const [, alpha = "1"] = /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(getComputedStyle(cell).backgroundColor) ?? [];
      return { start: Math.round(left - element.getBoundingClientRect().left), half: width <= box.width / 2, opaque: Number(alpha) === 1, above: drawn !== null && cell.contains(drawn),
        edge: side(cell, "Right") === `1px solid ${themeBorder}` && getComputedStyle(cell).borderLeftWidth === "0px",
        others: [...row.children].slice(1).every((other) => ["borderLeftWidth", "borderRightWidth"].every((width) => getComputedStyle(other)[width] === "0px")) };
    });
  }, inRow);
  const inPlace = { start: 1, half: true, opaque: true, above: true, edge: true, others: true }; // 1: the region's own border
  expect(await measure(), "the Name column before the list is scrolled").toEqual([inPlace, inPlace]);
  await revoke.focus();
  // WebKit scrolls shortly after `focus()`, not in it, so the position is read until it has.
  await expect.poll(() => region.evaluate((element) => element.scrollLeft), "the list scrolled to Revoke").toBeGreaterThan(0);
  expect(await measure(), "the Name column once the list is scrolled").toEqual([inPlace, inPlace]);
  const clear = await revoke.evaluate((button) => {
    const RING = 5; // the ring's width and its distance from the button, rounded up
    const box = button.getBoundingClientRect();
    return box.left - RING >= button.closest("tr").firstElementChild.getBoundingClientRect().right;
  });
  expect(clear, "Revoke and its focus ring are clear of the Name column").toBe(true);
  for (const colorScheme of ["dark", "light"]) { // light last: it is what the tests run with
    await region.page().emulateMedia({ colorScheme });
    await revoke.focus();
    expect(await measure(), `the Name column, ${colorScheme}`).toEqual([inPlace, inPlace]);
    await expectAccessible(region.page(), ".access-tokens-scroll");
  }
}

/**
 * With two tokens of one name as the first two rows of `region`, made at different times: each one's question (`question`,
 * the group drawn for `name`) says when that token was made, as its row does, before `text`, and is described by that line
 * where focus lands, since the questions themselves read the same; also when the other's is still open. The second one's question is open at the end.
 */
export async function expectCreatedLines(region, question, name, text) {
  const rows = region.locator("tbody tr");
  const dates = [];
  for (const index of [0, 1]) dates.push(await rows.nth(index).locator("td").nth(3).innerText());
  expect(dates[0], "made at different times").not.toBe(dates[1]);
  for (const index of [0, 1]) {
    expect(dates[index]).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/);
    await rows.nth(index).getByRole("button", { name: `Revoke ${name}`, exact: true }).click();
    await expect(question, "one question at a time").toHaveCount(1);
    await expect(question.locator("p")).toHaveText([`Created ${dates[index]}.`, text]);
    await expect(question.getByRole("heading"), "the question alone").toHaveText(`Revoke "${name}"?`);
    await expect(question.getByRole("heading")).toBeFocused();
    await expect(question.getByRole("heading"), "read with the question").toHaveAccessibleDescription(`Created ${dates[index]}.`);
  }
}
