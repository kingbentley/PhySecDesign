import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import {
  ACCOUNT_MESSAGES,
  accountOutcome,
  addressLine,
  changePassword,
  changeRefusal,
  checkName,
  checkPasswordFields,
  countryName,
  deviceLine,
  lastUsedLine,
  nameOutcome,
  passwordChangedLine,
  placeLine,
  readAccount,
  saveName,
  sessionsEndedOutcome,
  signOutOthers,
  signedOutOthersLine,
} from "../src/account/accountClient.js";
import { recoveryCodesLeftLine } from "../src/account/twoStepClient.js";
import { HIDDEN_NAME_MESSAGE } from "../shared/showableName";

// My account's page rules for the account itself (story 1.6, spec 6; D-4, D-5, D-7, D-8, D-17):
// the session list's device, place, address and count wording, the field checks, and each reply
// mapped to what the dialog shows, with a stub fetcher in place of the server, as
// two-step-page-text.test.ts does. The flows run in browser-tests/account.spec.mjs. Every password
// here is made up for the test.

const EMAIL = "sam.rivera@harbourside.example";
const ACCOUNT_ID = "a".repeat(32);
const SESSION = { current: true, device: "Chrome on Windows", lastUsedAt: "2026-11-27T10:00:00.000Z", address: "192.0.2.10", city: null, country: null };
const NEW_PASSWORD = "a made-up new passphrase";

/** A fetcher answering one reply; it records the request it was given. */
function stubFetcher(status: number, body: unknown, seen: { url?: string; init?: RequestInit } = {}) {
  return async (url: string, init: RequestInit) => {
    seen.url = url;
    seen.init = init;
    return new Response(body === undefined ? "not json" : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}
const noHeaders = async () => ({ "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" });

describe("the session list's wording (D-4, wording.md)", () => {
  it("shows the device label, or Unknown device when none is recorded", () => {
    expect(deviceLine("Firefox on Linux")).toBe("Firefox on Linux");
    expect(deviceLine(null)).toBe("Unknown device");
    expect(deviceLine("")).toBe("Unknown device");
  });

  it("shows the last use in story 1.4's expiry format, and Last used now for the current session within the last minute", () => {
    const at = "2026-11-27T10:00:00.000Z";
    const now = Date.parse(at);
    expect(lastUsedLine(at, { current: false, now: now + 1000, timeZone: "UTC" })).toBe("Last used 27 November 2026, 10:00");
    expect(lastUsedLine(at, { current: true, now: now + 59_999, timeZone: "UTC" })).toBe("Last used now");
    expect(lastUsedLine(at, { current: true, now: now + 60_000, timeZone: "UTC" })).toBe("Last used 27 November 2026, 10:00");
    // A time after the browser's clock (a clock behind the server's) is not "now" (pull request 14,
    // review round 1): the formatted time is shown.
    expect(lastUsedLine(at, { current: true, now, timeZone: "UTC" })).toBe("Last used now");
    expect(lastUsedLine(at, { current: true, now: now - 1, timeZone: "UTC" })).toBe("Last used 27 November 2026, 10:00");
    expect(lastUsedLine(at, { current: true, now: now - 60 * 60_000, timeZone: "UTC" })).toBe("Last used 27 November 2026, 10:00");
  });

  it("names a country in English, and gives the code without throwing for XX, T1 and an invalid code (finding 29)", () => {
    expect(countryName("GB")).toBe("United Kingdom");
    expect(() => countryName("XX")).not.toThrow();
    expect(countryName("XX")).toBe("XX");
    expect(() => countryName("T1")).not.toThrow();
    expect(countryName("T1")).toBe("T1");
    expect(() => countryName("!!")).not.toThrow();
    expect(countryName("!!")).toBe("!!");
    expect(countryName(null)).toBe("");
  });

  it("shows the city and the country's name, the country alone, and nothing for a city without a country", () => {
    expect(placeLine({ city: "Leeds", country: "GB" })).toBe("Leeds, United Kingdom");
    expect(placeLine({ city: null, country: "GB" })).toBe("United Kingdom");
    expect(placeLine({ city: "Leeds", country: null })).toBe("");
    expect(placeLine({ city: null, country: null })).toBe("");
  });

  it("shows the address, Address not known for a null address, and the place after a middle dot", () => {
    expect(addressLine({ address: "192.0.2.10", city: null, country: null })).toBe("Address 192.0.2.10");
    expect(addressLine({ address: null, city: null, country: null })).toBe("Address not known");
    expect(addressLine({ address: "2001:db8::1", city: "Leeds", country: "GB" })).toBe("Address 2001:db8::1 · Leeds, United Kingdom");
    expect(addressLine({ address: null, city: null, country: "GB" })).toBe("Address not known · United Kingdom");
    expect(addressLine({ address: "192.0.2.10", city: "Leeds", country: null })).toBe("Address 192.0.2.10");
  });

  it("counts the sessions ended, with 0 and 1 worded on their own", () => {
    expect(passwordChangedLine(0)).toBe("Password changed.");
    expect(passwordChangedLine(1)).toBe("Password changed. You were signed out of 1 other session.");
    expect(passwordChangedLine(3)).toBe("Password changed. You were signed out of 3 other sessions.");
    expect(signedOutOthersLine(0)).toBe("No other session was signed in.");
    expect(signedOutOthersLine(1)).toBe("Signed out of 1 other session.");
    expect(signedOutOthersLine(2)).toBe("Signed out of 2 other sessions.");
  });

  it("says, with no recovery codes left under a mismatched key, that a fresh set can be made once the key matches (deferred from story 1.5)", () => {
    expect(recoveryCodesLeftLine(0, "key_mismatch")).toBe("No recovery codes left. You can make a fresh set once the deployment key matches again.");
    expect(recoveryCodesLeftLine(0, "available")).toBe("No recovery codes left. Make a fresh set so you can still sign in if you lose your phone.");
    expect(recoveryCodesLeftLine(0, "no_key")).toBe("No recovery codes left. Make a fresh set so you can still sign in if you lose your phone.");
    expect(recoveryCodesLeftLine(3, "key_mismatch")).toBe("Recovery codes left: 3 of 10");
  });

  it("words the rest of the dialog as wording.md", () => {
    expect(ACCOUNT_MESSAGES.loadFailed).toBe("My account could not be loaded. Check the connection and try again.");
    expect(ACCOUNT_MESSAGES.onlyThisDevice).toBe("You are signed in only on this device.");
    expect(ACCOUNT_MESSAGES.passwordNoAnswer).toBe("The change may have been made. If your current password no longer works, sign in with the new one.");
    expect(ACCOUNT_MESSAGES.nameField).toBe("Enter your name, 1 to 80 characters.");
  });
});

describe("the field checks", () => {
  it("accepts a name of 1 to 80 characters after trimming and refuses an empty or longer one", () => {
    expect(checkName("Sam Rivera")).toBe("");
    expect(checkName("x".repeat(80))).toBe("");
    expect(checkName("")).toBe(ACCOUNT_MESSAGES.nameField);
    expect(checkName("   ")).toBe(ACCOUNT_MESSAGES.nameField);
    expect(checkName("x".repeat(81))).toBe(ACCOUNT_MESSAGES.nameField);
  });

  it("says of a name with a hidden character to remove it (SCRUM-287)", () => {
    expect(checkName("Sam\u200BRivera")).toBe(HIDDEN_NAME_MESSAGE);
  });

  it("names every fault of the password form at once: no current password, a short or email new password, a mismatch", () => {
    expect(checkPasswordFields({ currentPassword: "x", newPassword: NEW_PASSWORD, newPasswordAgain: NEW_PASSWORD }, EMAIL)).toEqual({});
    expect(checkPasswordFields({ currentPassword: "", newPassword: "short", newPasswordAgain: "other" }, EMAIL)).toEqual({
      currentPassword: "Enter your current password.",
      newPassword: "Use 12 to 128 characters.",
      newPasswordAgain: "The two passwords do not match.",
    });
    expect(checkPasswordFields({ currentPassword: "x", newPassword: EMAIL, newPasswordAgain: EMAIL }, EMAIL)).toEqual({
      newPassword: "The password must not be the same as your email.",
    });
    // Spaces around the new password do not get round the rule (SCRUM-312).
    expect(checkPasswordFields({ currentPassword: "x", newPassword: ` ${EMAIL}  `, newPasswordAgain: ` ${EMAIL}  ` }, EMAIL)).toEqual({
      newPassword: "The password must not be the same as your email.",
    });
  });
});

describe("the replies mapped to what the dialog shows", () => {
  it("maps the account read, and fails closed on any other shape", () => {
    const body = { accountId: ACCOUNT_ID, name: "Sam", email: EMAIL, sessions: [SESSION] };
    expect(accountOutcome(200, body)).toEqual({ kind: "account", account: body });
    expect(accountOutcome(200, { ...body, sessions: [{ ...SESSION, current: "yes" }] })).toEqual({ kind: "failed" });
    expect(accountOutcome(200, { ...body, accountId: 1 })).toEqual({ kind: "failed" });
    expect(accountOutcome(200, null)).toEqual({ kind: "failed" });
    expect(accountOutcome(401, { error: { code: "not_signed_in" } })).toEqual({ kind: "signedOut", message: REFUSALS.not_signed_in.message });
    // Story 1.9's D-10: a session ended by deactivation is the session's too, with its own message.
    expect(accountOutcome(403, { error: { code: "access_changed" } })).toEqual({ kind: "signedOut", message: REFUSALS.access_changed.message });
    expect(accountOutcome(500, null)).toEqual({ kind: "failed" });
  });

  it("maps the refusals of a change: the wrong account, the wrong password by its field, a field, a wait, not signed in", () => {
    expect(changeRefusal(409, { error: { code: "account_changed" } })).toEqual({ kind: "accountChanged", message: REFUSALS.account_changed.message });
    expect(changeRefusal(403, { error: { code: "account_password_wrong" } })).toEqual({ kind: "field", field: "currentPassword", message: "That password is not correct." });
    expect(changeRefusal(400, { error: { code: "invalid_input", field: "newPassword" } })).toEqual({ kind: "field", field: "newPassword" });
    expect(changeRefusal(400, { error: { code: "invalid_input", field: "other" } }).kind).toBe("refused");
    expect(changeRefusal(429, { error: { code: "signin_wait", retryAfterSeconds: 60 } })).toEqual({ kind: "refused", message: "Too many attempts. Wait 1 minute before trying again." });
    expect(changeRefusal(503, { error: { code: "signin_busy" } })).toEqual({ kind: "refused", message: "Site Survey Design is busy. Try again in a moment." });
    expect(changeRefusal(401, { error: { code: "not_signed_in" } })).toEqual({ kind: "signedOut", message: REFUSALS.not_signed_in.message });
    expect(changeRefusal(403, { error: { code: "access_changed" } })).toEqual({ kind: "signedOut", message: REFUSALS.access_changed.message });
    // The wait from the Retry-After header when the refusal carries no seconds of its own.
    expect(changeRefusal(429, { error: { code: "signin_wait" } }, "120")).toEqual({ kind: "refused", message: "Too many attempts. Wait 2 minutes before trying again." });
    expect(changeRefusal(503, { error: { code: "updating" } })).toEqual({ kind: "refused", message: "Site Survey Design is updating. Try again in a moment." });
    // Another known code gives its own message; an unknown one, or none, the network message.
    expect(changeRefusal(403, { error: { code: "origin_refused" } })).toEqual({ kind: "refused", message: REFUSALS.origin_refused.message });
    expect(changeRefusal(500, { error: { code: "made_up_code" } })).toEqual({ kind: "refused", message: "The server could not be reached. Check the connection and try again." });
    expect(changeRefusal(500, null)).toEqual({ kind: "refused", message: "The server could not be reached. Check the connection and try again." });
  });

  it("keeps only the declared fields of each session", () => {
    const body = { accountId: ACCOUNT_ID, name: "Sam", email: EMAIL, sessions: [{ ...SESSION, tokenHash: "x" }] };
    expect(accountOutcome(200, body)).toEqual({ kind: "account", account: { ...body, sessions: [SESSION] } });
  });

  it("maps the successes, and a reply of another shape to the generic refusal", () => {
    expect(nameOutcome(200, { name: "Sam" })).toEqual({ kind: "saved", name: "Sam" });
    expect(nameOutcome(200, {}).kind).toBe("refused");
    expect(sessionsEndedOutcome(200, { sessionsEnded: 2 })).toEqual({ kind: "done", sessionsEnded: 2 });
    expect(sessionsEndedOutcome(200, { sessionsEnded: -1 }).kind).toBe("refused");
  });
});

describe("the requests", () => {
  it("reads the account from GET /api/v1/account", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const body = { accountId: ACCOUNT_ID, name: "Sam", email: EMAIL, sessions: [] };
    expect(await readAccount(stubFetcher(200, body, seen) as typeof fetch)).toEqual({ kind: "account", account: body });
    expect(seen.url).toBe("/api/v1/account");
    // A GET, whether the method is given or left to the default (review round 1).
    expect(seen.init?.method ?? "GET").toBe("GET");
    expect(await readAccount((async () => { throw new Error("offline"); }) as typeof fetch)).toEqual({ kind: "failed" });
  });

  it("sends each change with the page's accountId to its route (D-8)", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    await saveName({ accountId: ACCOUNT_ID, name: "Sam" }, stubFetcher(200, { name: "Sam" }, seen) as typeof fetch, { loadHeaders: noHeaders });
    expect(seen.url).toBe("/api/v1/account/name");
    expect(JSON.parse(String(seen.init?.body))).toEqual({ accountId: ACCOUNT_ID, name: "Sam" });
    await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, stubFetcher(200, { sessionsEnded: 1 }, seen) as typeof fetch, { loadHeaders: noHeaders });
    expect(seen.url).toBe("/api/v1/account/password");
    expect(JSON.parse(String(seen.init?.body)).accountId).toBe(ACCOUNT_ID);
    await signOutOthers({ accountId: ACCOUNT_ID }, stubFetcher(200, { sessionsEnded: 1 }, seen) as typeof fetch, { loadHeaders: noHeaders });
    expect(seen.url).toBe("/api/v1/account/sessions/sign-out-others");
    expect(JSON.parse(String(seen.init?.body))).toEqual({ accountId: ACCOUNT_ID });
  });

  it("puts the refusal of a new password too easy to guess on New password, with the fixed line (story 12.2)", async () => {
    const refusedAs = stubFetcher(400, { error: { code: "password_too_common", message: "x", field: "newPassword" } }) as typeof fetch;
    expect(await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, refusedAs, { loadHeaders: noHeaders }))
      .toEqual({ kind: "field", field: "newPassword", message: "This password is too easy to guess. Choose another." });
  });

  it("answers a 5xx with no code it knows, or a success it cannot read, as 'may have been made' (story 12.2)", async () => {
    const answering = (status: number, body: string) => (async () => new Response(body, { status })) as unknown as typeof fetch;
    const changed = (status: number, body: string) =>
      changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, answering(status, body), { loadHeaders: noHeaders });
    for (const [status, body] of [
      [502, "<html>Bad gateway</html>"],
      [503, "{}"],
      [504, '{"error":{"code":"gateway_timeout"}}'],
      [500, '{"error":{"code":"toString"}}'],
      [200, "not json"],
      [200, "{}"],
    ] as const) {
      expect(await changed(status, body), `${status} ${body}`).toEqual({ kind: "noAnswer", message: ACCOUNT_MESSAGES.passwordNoAnswer });
    }
    // A readable code the page knows, and any 4xx, are refusals: nothing was saved.
    for (const [status, body] of [[500, '{"error":{"code":"internal_error"}}'], [403, "<html>no</html>"]] as const) {
      expect((await changed(status, body)).kind, `${status} ${body}`).toBe("refused");
    }
  });

  it("answers a password change with no answer as 'may have been made', never the generic refusal (finding 27)", async () => {
    const never = (() => new Promise(() => {})) as unknown as typeof fetch;
    expect(await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, never, { timeoutMs: 20, loadHeaders: noHeaders }))
      .toEqual({ kind: "noAnswer", message: ACCOUNT_MESSAGES.passwordNoAnswer });
    // A reply whose body cannot be read to its end counts as no answer too.
    const cutOff = (async () => new Response(new ReadableStream({ start(controller) { controller.error(new Error("reset")); } }), { status: 200 })) as unknown as typeof fetch;
    expect(await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, cutOff, { loadHeaders: noHeaders }))
      .toEqual({ kind: "noAnswer", message: ACCOUNT_MESSAGES.passwordNoAnswer });
    // So does the server's own "may have been saved" (story 12.1, E01-REQ-12); an update changed nothing.
    const saved = stubFetcher(500, { error: { code: "may_have_been_saved", message: "x" } }) as typeof fetch;
    expect(await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, saved, { loadHeaders: noHeaders }))
      .toEqual({ kind: "noAnswer", message: ACCOUNT_MESSAGES.passwordNoAnswer });
    const updating = stubFetcher(503, { error: { code: "updating", message: "x" } }) as typeof fetch;
    expect((await changePassword({ accountId: ACCOUNT_ID, currentPassword: "x", newPassword: NEW_PASSWORD }, updating, { loadHeaders: noHeaders })).kind).toBe("refused");
    // The name and the sign-out of others give the network refusal for no answer.
    const network = { kind: "refused", message: "The server could not be reached. Check the connection and try again." };
    expect(await saveName({ accountId: ACCOUNT_ID, name: "Sam" }, never, { timeoutMs: 20, loadHeaders: noHeaders })).toEqual(network);
    expect(await signOutOthers({ accountId: ACCOUNT_ID }, never, { timeoutMs: 20, loadHeaders: noHeaders })).toEqual(network);
    // The account read's own time limit.
    expect(await readAccount(never, { timeoutMs: 20 })).toEqual({ kind: "failed" });
  });
});

// Story 1.11, spec 7 (D-17): the account read fetches outside `postJson`, so it raises the
// set-up-only event once for a `two_step_setup_required` refusal; its outcome is unchanged.
describe("the set-up-only event (story 1.11, spec 7)", () => {
  it("raises it once when the account read is refused two_step_setup_required, and not for other replies", async () => {
    const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
    const target = new EventTarget();
    let raised = 0;
    target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
    const scope = globalThis as { window?: EventTarget };
    const before = scope.window;
    scope.window = target;
    try {
      const body = { error: { code: "two_step_setup_required", message: REFUSALS.two_step_setup_required.message } };
      const refused = (async () => new Response(JSON.stringify(body), { status: 403 })) as typeof fetch;
      expect(await readAccount(refused)).toEqual({ kind: "failed" });
      expect(raised).toBe(1);
      const other = (async () => new Response(JSON.stringify({ error: { code: "not_signed_in" } }), { status: 401 })) as typeof fetch;
      await readAccount(other);
      expect(raised).toBe(1);
    } finally {
      if (before === undefined) delete scope.window;
      else scope.window = before;
    }
  });
});
