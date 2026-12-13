import { expect, test } from "@playwright/test";
import { expectSharedClasses } from "./shared-classes.mjs";

// The shared-class helper itself (story 1.21, spec 6; D-15): on small static markup it passes on
// conforming controls and fails, naming the element, for each kind it checks. `page.setContent`
// needs no server and no app data (the config's web servers start for the whole run all the same).
// Desktop Chromium only, as the helper is used.
test.skip(({ browserName }) => browserName !== "chromium", "the shared-class helper runs in desktop Chromium only (D-15)");

/** The failure message of the helper on the page as it is, without terminal colour codes; null when it passes. */
async function failure(page, options) {
  try {
    await expectSharedClasses(page, options);
    return null;
  } catch (error) {
    const message = String(error.message).replace(/\u001b\[[0-9;]*m/g, "");
    // only the helper's own assertion is a failure to report; a timeout or any other error is rethrown
    if (!message.includes("standing rule 17")) throw error;
    return message;
  }
}

/** The same on this markup, set as the page. */
async function failureOn(page, html, options) {
  await page.setContent(`<!doctype html><html><body>${html}</body></html>`);
  return failure(page, options);
}

/** Every control of every kind the helper checks, each with its shared class. */
const CONFORMING = `
  <button class="ui-button ui-button-primary">Save</button>
  <input class="ui-field-control" aria-label="Plain">
  <input class="ui-field-control" type="email" aria-label="Email">
  <input class="ui-field-control" type="password" aria-label="Password">
  <input class="ui-field-control" type="number" aria-label="Number">
  <select class="ui-field-control" aria-label="Pick"><option>One</option></select>
  <textarea class="ui-field-control" aria-label="Notes"></textarea>
  <input class="ui-choice" type="radio" aria-label="Radio">
  <input class="ui-choice" type="checkbox" aria-label="Check">
  <dialog open class="ui-dialog-backdrop" aria-label="Native">Native</dialog>
  <div role="dialog" class="ui-panel-raised" aria-label="Panel">Panel</div>`;

/** What the helper ignores: hidden elements, input types that are not text-like, a closed dialog. */
const IGNORED = `
  <button hidden class="hidden-button">Hidden attribute</button>
  <button style="display:none" class="none-button">Display none</button>
  <div style="display:none"><button class="inside-none">Inside a hidden box</button></div>
  <input class="no-class-hidden" type="text" hidden aria-label="Hidden text">
  <input class="submit-input" type="submit" value="Send">
  <input class="button-input" type="button" value="Press">
  <input class="hidden-input" type="hidden" value="x">
  <input class="range-input" type="range" aria-label="Range">
  <input class="file-input" type="file" aria-label="File">
  <input class="radio-hidden" type="radio" style="display:none" aria-label="Hidden radio">
  <dialog class="closed-dialog" aria-label="Closed">Closed</dialog>
  <div role="dialog" style="display:none" class="hidden-panel" aria-label="Hidden panel">Hidden</div>`;

test("passes on conforming markup, one control of every kind", async ({ page }) => {
  expect(await failureOn(page, CONFORMING)).toBeNull();
});

test("a hidden element, a type that is not text-like and a closed dialog are ignored, with no class on any", async ({ page }) => {
  expect(await failureOn(page, IGNORED)).toBeNull();
  expect(await failureOn(page, CONFORMING + IGNORED)).toBeNull();
});

test("a button without ui-button fails, naming the element", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<button class="save-draft">Save draft</button>`);
  expect(message).not.toBeNull();
  expect(message).toContain("button.save-draft");
  expect(message).toContain("Save draft");
  expect(message).toContain("lacks ui-button");
  // a button with no class at all is named too
  expect(await failureOn(page, "<button>Bare</button>")).toMatch(/button\.\(no class\).*Bare.*lacks ui-button/);
});

test("a text-like input without ui-field-control fails, naming the element: a typed one, and one with no type attribute", async ({ page }) => {
  for (const [markup, kind] of [
    ['<input class="email-field" type="email" aria-label="Email address">', "email-field"],
    ['<input class="search-field" type="search" aria-label="Search words">', "search-field"],
    ['<input class="bare-field" aria-label="No type">', "bare-field"],
  ]) {
    const message = await failureOn(page, CONFORMING + markup);
    expect(message, markup).not.toBeNull();
    expect(message).toContain(`input.${kind}`);
    expect(message).toContain("lacks ui-field-control");
  }
});

test("a select and a textarea without ui-field-control fail, naming the element", async ({ page }) => {
  const select = await failureOn(page, `${CONFORMING}<select class="plain-pick" aria-label="Which one"><option>A</option></select>`);
  expect(select).toContain("select.plain-pick");
  expect(select).toContain("Which one");
  expect(select).toContain("lacks ui-field-control");
  const area = await failureOn(page, `${CONFORMING}<textarea class="plain-area" aria-label="Free text"></textarea>`);
  expect(area).toContain("textarea.plain-area");
  expect(area).toContain("lacks ui-field-control");
});

test("a radio button or a checkbox without ui-choice fails, naming the element", async ({ page }) => {
  const radio = await failureOn(page, `${CONFORMING}<input class="role-radio" type="radio" aria-label="Administrator">`);
  expect(radio).toContain("input.role-radio");
  expect(radio).toContain("Administrator");
  expect(radio).toContain("lacks ui-choice");
  const check = await failureOn(page, `${CONFORMING}<input class="agree-box" type="checkbox" aria-label="I agree">`);
  expect(check).toContain("input.agree-box");
  expect(check).toContain("lacks ui-choice");
  // ui-field-control is not what a choice needs
  expect(await failureOn(page, '<input class="ui-field-control" type="checkbox" aria-label="Wrong class">')).toContain("lacks ui-choice");
});

test("an open native dialog without its class fails, naming the element; ui-panel-raised also satisfies it", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<dialog open class="plain-dialog" aria-label="Confirm removal">Confirm</dialog>`);
  expect(message).not.toBeNull();
  expect(message).toContain("dialog.plain-dialog");
  expect(message).toContain("Confirm removal");
  expect(message).toContain("lacks ui-dialog-backdrop or ui-panel-raised");
  expect(await failureOn(page, '<dialog open class="ui-panel-raised" aria-label="Raised">Raised</dialog>')).toBeNull();
  // the dialog opened by showModal() is open as well
  await page.setContent('<!doctype html><dialog class="modal-dialog" aria-label="Modal">Modal</dialog>');
  await page.locator("dialog").evaluate((element) => element.showModal());
  expect(await failure(page, { except: ["dialog"] })).toBeNull();
  expect(await failure(page)).toContain("dialog.modal-dialog");
});

test("a visible [role=dialog] without its class fails, naming the element; a hidden one does not", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<div role="dialog" class="plain-panel" aria-label="Invite a person">Invite</div>`);
  expect(message).not.toBeNull();
  expect(message).toContain("div.plain-panel");
  expect(message).toContain("Invite a person");
  expect(message).toContain("lacks ui-dialog-backdrop or ui-panel-raised");
  expect(await failureOn(page, '<div role="dialog" style="display:none" class="plain-panel" aria-label="Hidden">Hidden</div>')).toBeNull();
});

test("every offender is listed, not only the first", async ({ page }) => {
  const message = await failureOn(page, '<button class="one">One</button><select class="two" aria-label="Two"></select><input class="three" type="radio" aria-label="Three">');
  expect(message).toContain("button.one");
  expect(message).toContain("select.two");
  expect(message).toContain("input.three");
});

test("within limits the check to inside, and including, that element", async ({ page }) => {
  const outside = '<button class="outside-button">Outside</button><input class="outside-field" aria-label="Outside field">';
  const scope = (inner) => `<section class="scope">${inner}</section>`;
  // an offender outside the scope is not looked at
  expect(await failureOn(page, outside + scope('<button class="ui-button">Inside</button>'), { within: ".scope" })).toBeNull();
  // the same markup without within fails on the outside ones
  expect(await failureOn(page, outside + scope('<button class="ui-button">Inside</button>'))).toContain("button.outside-button");
  // an offender inside the scope is found, and the outside one is not named
  const inside = await failureOn(page, outside + scope('<button class="inside-button">Inside</button>'), { within: ".scope" });
  expect(inside).toContain("button.inside-button");
  expect(inside).not.toContain("outside-button");
  // a deeply nested one too
  expect(await failureOn(page, scope('<div><div><select class="deep" aria-label="Deep"></select></div></div>'), { within: ".scope" })).toContain("select.deep");
  // the root itself is checked: here the scope is a button without ui-button
  const root = await failureOn(page, '<button class="scope">Root</button><button class="other">Other</button>', { within: ".scope" });
  expect(root).toContain("button.scope");
  expect(root).not.toContain("button.other");
  // and a dialog panel that is the root is checked as a panel
  expect(await failureOn(page, '<div role="dialog" class="scope" aria-label="Root panel">x</div>', { within: ".scope" })).toContain("div.scope");
  expect(await failureOn(page, '<div role="dialog" class="scope ui-panel-raised" aria-label="Root panel">x</div>', { within: ".scope" })).toBeNull();
});

test("except skips the elements that match a listed selector, and only those", async ({ page }) => {
  const legacy = '<button class="legacy-button">Legacy</button><dialog open class="legacy-dialog" aria-label="Legacy dialog">x</dialog>';
  expect(await failureOn(page, CONFORMING + legacy, { except: [".legacy-button", ".legacy-dialog"] })).toBeNull();
  expect(await failureOn(page, CONFORMING + legacy, { except: [".legacy-button"] })).toContain("dialog.legacy-dialog");
  const other = await failureOn(page, `${CONFORMING}${legacy}<button class="not-listed">Not listed</button>`, { except: [".legacy-button", ".legacy-dialog"] });
  expect(other).toContain("button.not-listed");
  expect(other).not.toContain("legacy");
  // within and except together
  expect(await failureOn(page, '<div class="scope"><button class="legacy-button">Legacy</button></div>', { within: ".scope", except: [".legacy-button"] })).toBeNull();
});
