// Shared by the files that turn email on (email.spec.mjs and email-smtp.spec.mjs; story 1.18, spec 6) and by
// settings.spec.mjs: Settings' Email group on the page, the look for a typed secret in all the page holds, and what
// a secret's field is (story 1.18, spec 7). Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";

/** "‹day› ‹month name› ‹year›, ‹HH›:‹mm›", story 1.10's date and time. */
export const DATE_TIME = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
export const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
export const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// One matcher per path, so `page.unroute(isPath(path))` removes the route `page.route(isPath(path))` added.
const matchers = new Map();
export const isPath = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};

export const settingsHeading = (page) => page.getByRole("heading", { name: "Settings", exact: true, level: 2 });
export const group = (page) => page.getByRole("form", { name: "Email", exact: true });
export const groupHeading = (page) => page.getByRole("heading", { name: "Email", exact: true, level: 3 });
export const statusOf = (page) => group(page).locator(".settings-status");
export const serviceField = (page) => group(page).getByLabel("Email service", { exact: true });
export const senderField = (page) => group(page).getByLabel("Sender address", { exact: true });
export const saveButton = (page) => group(page).getByRole("button", { name: /^(Save|Saving…)$/ });
export const testButton = (page) => group(page).getByRole("button", { name: /^(Send a test message|Sending…)$/ });
export const line = (page, text) => group(page).getByText(text, { exact: true });
export const offDialog = (page) => page.getByRole("dialog", { name: "Turn off email?" });
export const reloadIn = (page) => group(page).getByRole("button", { name: "Reload", exact: true });

/** Whether `text` holds a part of `key` of 5 characters or more. A boolean only, so a failure prints nothing of the key. */
export function holdsKeyPart(text, key) {
  for (let start = 0; start + 5 <= key.length; start += 1) {
    if (text.includes(key.slice(start, start + 5))) return true;
  }
  return false;
}

/** The page's whole DOM, every field's value, and every browser storage it can read, as one text (settings.spec.mjs's copy). */
export async function pageAndStorage(page) {
  return page.evaluate(async () => {
    const parts = [document.documentElement.outerHTML, document.body.innerText];
    for (const field of document.querySelectorAll("input, textarea, select")) parts.push(field.value ?? "");
    for (const storage of [localStorage, sessionStorage]) {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        parts.push(key, storage.getItem(key) ?? "");
      }
    }
    parts.push(document.cookie);
    if (indexedDB.databases) {
      for (const { name } of await indexedDB.databases()) {
        if (!name) continue;
        const db = await new Promise((resolve, reject) => {
          const opening = indexedDB.open(name);
          opening.onsuccess = () => resolve(opening.result);
          opening.onerror = () => reject(opening.error);
        });
        for (const store of db.objectStoreNames) {
          const records = await new Promise((resolve) => {
            const reading = db.transaction(store, "readonly").objectStore(store).getAll();
            reading.onsuccess = () => resolve(reading.result);
            reading.onerror = () => resolve([]);
          });
          parts.push(JSON.stringify(records));
        }
        db.close();
      }
    }
    if (window.caches) {
      for (const cacheName of await caches.keys()) parts.push(cacheName);
    }
    return parts.join("\n");
  });
}

/** Whether this browser masks a text field (`-webkit-text-security`), the one test the page and its stylesheet make (story 1.18, spec 7). */
export const masksText = (page) => page.evaluate(() => CSS.supports("-webkit-text-security", "disc"));

/**
 * A secret's field of Settings (the two keys and the mail server's password; story 1.18, spec 7; D-18): where the
 * browser masks text, a text field of the class `settings-secret` with no autocomplete, drawn as discs; elsewhere a
 * password field. Either way spelling help, capitals and corrections are off. Answers whether it was the masked kind.
 */
export async function expectSecretField(page, field) {
  const masked = await masksText(page);
  await expect(field).toHaveAttribute("type", masked ? "text" : "password");
  await expect(field).toHaveAttribute("autocomplete", masked ? "off" : "new-password");
  await expect(field).toHaveAttribute("spellcheck", "false");
  await expect(field).toHaveAttribute("autocapitalize", "off");
  await expect(field).toHaveAttribute("autocorrect", "off");
  if (masked) {
    await expect(field).toHaveClass(/(^|\s)ui-field-control(\s|$)/);
    await expect(field).toHaveClass(/(^|\s)settings-secret(\s|$)/);
    expect(await field.evaluate((element) => getComputedStyle(element).getPropertyValue("-webkit-text-security")), "the field is drawn masked").toBe("disc");
  } else {
    await expect(field).not.toHaveClass(/settings-secret/);
  }
  return masked;
}
