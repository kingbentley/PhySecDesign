import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { CODE_FIELD_MAX_LENGTH, normaliseCode } from "../shared/twoStep";
import {
  RECOVERY_CODES_FILE_NAME,
  TWO_STEP_MESSAGES,
  codesOutcome,
  confirmTwoStep,
  entryNameLine,
  freshRecoveryCodes,
  groupedKey,
  qrLabel,
  readTwoStepState,
  recoveryCodesFile,
  recoveryCodesLeftLine,
  refusalOutcome,
  startOutcome,
  startTwoStep,
  stateOutcome,
  turnOffOutcome,
  turnOffTwoStep,
} from "../src/account/twoStepClient.js";

// My account's and the offer's page rules (story 1.5, spec 7): the code normalising the page uses,
// the key's grouping, the entry's name, the recovery-codes file, and each reply mapped to what the
// page shows, with a stub fetcher in place of the server. The page modules import shared/, so they
// are tested here, as invitation-page-text.test.ts does. The flows run in
// browser-tests/two-step.spec.mjs. Every code and key here is made up for the test, never real.

const EMAIL = "sam.rivera@harbourside.example";
// Made-up values with the shapes the server answers.
const CODES = Array.from({ length: 10 }, (_, index) => `${"abcd".repeat(3)}${String(index).padStart(4, "0")}`.replace(/(.{4})(?=.)/gu, "$1-"));
const SETUP = {
  setupId: "0".repeat(32),
  secret: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  otpauthUri: "otpauth://totp/Harbourside:sam?secret=ABCD",
  installationName: "Harbourside",
  email: EMAIL,
};

describe("the page's code field rules", () => {
  it("ignores spaces and accepts exactly six digits, within the field's 12 characters (CAP-13)", () => {
    expect(normaliseCode("123 456")).toBe("123456");
    expect(normaliseCode(" 12 34 56 ")).toBe("123456");
    expect(normaliseCode("12345")).toBeNull();
    expect(normaliseCode("1234567")).toBeNull();
    expect(normaliseCode("12a456")).toBeNull();
    expect(CODE_FIELD_MAX_LENGTH).toBe(12);
  });
});

describe("the set-up's wording (D-6, D-7, D-21)", () => {
  it("groups the key in fours", () => {
    expect(groupedKey("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")).toBe("ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567");
    expect(groupedKey("ABCDEF")).toBe("ABCD EF");
  });

  it("names the entry as installation name and email, a colon in either becoming a space", () => {
    expect(entryNameLine("Harbourside Facilities", EMAIL)).toBe(
      `Choose a time-based key. The entry will be named Harbourside Facilities:${EMAIL}.`,
    );
    expect(entryNameLine("Site: North", "a:b@example.test")).toBe("Choose a time-based key. The entry will be named Site  North:a b@example.test.");
  });

  it("names the QR image and the count", () => {
    expect(qrLabel("Harbourside Facilities")).toBe("QR code to add Harbourside Facilities to your authenticator app");
    expect(recoveryCodesLeftLine(10)).toBe("Recovery codes left: 10 of 10");
    expect(recoveryCodesLeftLine(1)).toBe("Recovery codes left: 1 of 10");
    expect(recoveryCodesLeftLine(0)).toBe("No recovery codes left. Make a fresh set so you can still sign in if you lose your phone.");
  });

  it("reuses the refusal messages for the key states", () => {
    expect(TWO_STEP_MESSAGES.noKey).toBe(REFUSALS.deployment_key_missing.message);
    expect(TWO_STEP_MESSAGES.mismatch).toBe(REFUSALS.deployment_key_mismatch.message);
  });
});

describe("the recovery-codes file (D-21)", () => {
  it("is the wording's text with LF line ends, the local time as story 1.4's expiry, and the codes as shown", () => {
    const text = recoveryCodesFile({
      installationName: "Harbourside Facilities",
      email: EMAIL,
      made: new Date("2026-11-28T22:00:00.000Z"),
      codes: CODES,
      timeZone: "UTC",
    });
    expect(RECOVERY_CODES_FILE_NAME).toBe("site-survey-design-recovery-codes.txt");
    expect(text).toBe(
      [
        "Site Survey Design recovery codes",
        "Installation: Harbourside Facilities",
        `Account: ${EMAIL}`,
        "Made: 28 November 2026, 22:00",
        "",
        "Each code works once.",
        "",
        ...CODES,
        "",
      ].join("\n"),
    );
    expect(text).not.toContain("\r");
  });

  it("states the time in the zone given and shows codes in four groups whatever their spelling", () => {
    const text = recoveryCodesFile({
      installationName: "H",
      email: EMAIL,
      made: new Date("2026-11-28T22:00:00.000Z"),
      codes: CODES.map((code) => code.replace(/-/gu, "").toUpperCase()),
      timeZone: "Europe/Paris",
    });
    expect(text).toContain("Made: 28 November 2026, 23:00\n");
    for (const code of CODES) expect(text).toContain(`\n${code}`);
  });
});

describe("the replies as the page shows them", () => {
  it("reads the state, and treats a reply that is not the declared one as could not be loaded", () => {
    const state = { enabled: true, recoveryCodesRemaining: 9, availability: "available", email: EMAIL };
    expect(stateOutcome(200, state)).toEqual({ kind: "state", state });
    expect(stateOutcome(200, { ...state, availability: "maybe" })).toEqual({ kind: "failed" });
    expect(stateOutcome(200, { ...state, recoveryCodesRemaining: 11 })).toEqual({ kind: "failed" });
    expect(stateOutcome(401, { error: { code: "not_signed_in", message: REFUSALS.not_signed_in.message } })).toEqual({ kind: "signedOut", message: REFUSALS.not_signed_in.message });
    // Story 1.9's D-10: a session ended by deactivation is the session's too, with its own message.
    expect(stateOutcome(403, { error: { code: "access_changed", message: REFUSALS.access_changed.message } })).toEqual({ kind: "signedOut", message: REFUSALS.access_changed.message });
    expect(stateOutcome(500, null)).toEqual({ kind: "failed" });
  });

  it("maps the start reply and its refusals", () => {
    expect(startOutcome(200, SETUP)).toEqual({ kind: "started", setup: SETUP });
    expect(startOutcome(200, { ...SETUP, setupId: "x" }).kind).toBe("refused");
    const wrong = { error: { code: "two_step_password_wrong", message: REFUSALS.two_step_password_wrong.message } };
    expect(startOutcome(403, wrong)).toEqual({ kind: "refused", message: "That password is not correct." });
    expect(startOutcome(409, { error: { code: "two_step_already_on", message: "" } })).toEqual({
      kind: "refused", message: REFUSALS.two_step_already_on.message,
    });
    expect(startOutcome(503, { error: { code: "deployment_key_missing", message: "" } }).kind).toBe("refused");
    expect(startOutcome(400, { error: { code: "invalid_input", message: "", field: "password" } })).toEqual({ kind: "field", field: "password" });
  });

  it("composes the wait and uses the sign-in page's busy and updating wording", () => {
    expect(refusalOutcome(429, { error: { code: "signin_wait", message: "", retryAfterSeconds: 60 } })).toEqual({
      kind: "refused", message: "Too many attempts. Wait 1 minute before trying again.",
    });
    expect(refusalOutcome(429, { error: { code: "signin_wait", message: "" } }, "90").message).toBe(
      "Too many attempts. Wait 1 minute 30 seconds before trying again.",
    );
    expect(refusalOutcome(503, { error: { code: "signin_busy", message: "" } }).message).toBe("Site Survey Design is busy. Try again in a moment.");
    expect(refusalOutcome(503, { error: { code: "updating", message: "" } }).message).toBe("Site Survey Design is updating. Try again in a moment.");
    expect(refusalOutcome(401, { error: { code: "not_signed_in", message: "" } })).toEqual({ kind: "signedOut", message: REFUSALS.not_signed_in.message });
    expect(refusalOutcome(403, { error: { code: "access_changed", message: "" } })).toEqual({ kind: "signedOut", message: REFUSALS.access_changed.message });
    // Another account's cookie (SCRUM-298): the message is shown and the page reads the session.
    expect(refusalOutcome(409, { error: { code: "account_changed", message: "" } })).toEqual({ kind: "accountChanged", message: REFUSALS.account_changed.message });
  });

  // SCRUM-294: a reply that arrived is never said to be a connection that failed.
  it("words a refusal it does not know, and a start of the wrong shape, as a server fault", () => {
    const fault = { kind: "refused", message: "Something went wrong on the server. Try again." };
    for (const status of [400, 404, 500, 502]) expect(refusalOutcome(status, null)).toEqual(fault);
    expect(startOutcome(502, null)).toEqual(fault);
    expect(startOutcome(200, { ...SETUP, setupId: "x" })).toEqual(fault);
    expect(startOutcome(200, null)).toEqual(fault);
    // For a change, only below 500: it was refused.
    const refused = { error: { code: "made_up_code", message: "" } };
    for (const outcome of [codesOutcome, turnOffOutcome]) expect(outcome(404, refused)).toEqual(fault);
  });

  it("says a change may have been made after a success of the wrong shape or an unknown server fault", () => {
    const saved = { kind: "noAnswer", message: REFUSALS.may_have_been_saved.message };
    for (const outcome of [codesOutcome, turnOffOutcome]) {
      for (const status of [500, 502, 599]) expect(outcome(status, null)).toEqual(saved);
      expect(outcome(503, { error: { code: "made_up_code", message: "" } })).toEqual(saved);
      expect(outcome(200, null)).toEqual(saved);
      expect(outcome(503, { error: { code: "updating", message: "" } }).kind).toBe("refused");
    }
    expect(turnOffOutcome(200, { enabled: true })).toEqual(saved);
    expect(codesOutcome(200, { recoveryCodes: CODES.slice(1) })).toEqual(saved);
  });

  it("maps confirm, fresh codes and turning off", () => {
    // Confirm's reply: the codes alone.
    expect(codesOutcome(200, { recoveryCodes: CODES })).toEqual({ kind: "codes", codes: CODES });
    // Fresh codes' reply (story 1.6, D-9): the codes and the checked account's email.
    expect(codesOutcome(200, { recoveryCodes: CODES, email: "dana@acme.test" })).toEqual({ kind: "codes", codes: CODES, email: "dana@acme.test" });
    expect(codesOutcome(200, { recoveryCodes: CODES, email: 7 }).kind).toBe("noAnswer");
    expect(codesOutcome(200, { recoveryCodes: CODES.slice(1), email: "dana@acme.test" }).kind).toBe("noAnswer");
    expect(codesOutcome(409, { error: { code: "two_step_setup_expired", message: "" } })).toEqual({
      kind: "expired", message: "This set-up has expired or was replaced. Start again.",
    });
    expect(codesOutcome(403, { error: { code: "two_step_code_wrong", message: "" } })).toEqual({
      kind: "refused", message: REFUSALS.two_step_code_wrong.message,
    });
    expect(codesOutcome(400, { error: { code: "invalid_input", message: "", field: "code" } })).toEqual({ kind: "field", field: "code" });
    expect(turnOffOutcome(200, { enabled: false })).toEqual({ kind: "off" });
    expect(turnOffOutcome(403, { error: { code: "two_step_password_wrong", message: "" } }).message).toBe("That password is not correct.");
  });
});

type Sent = { url: string; init: RequestInit };

function stub(status: number, body: unknown) {
  const sent: Sent[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fetcher, sent };
}

const unreachable = (async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
const never = ((_url: string, init: RequestInit) =>
  new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch;

describe("the client's requests", () => {
  it("reads the state with GET and sends each action as JSON to its route with the app's header", async () => {
    const read = stub(200, { enabled: false, recoveryCodesRemaining: 0, availability: "available", email: EMAIL });
    expect((await readTwoStepState(read.fetcher)).kind).toBe("state");
    expect(read.sent[0]!.url).toBe("/api/v1/account/two-step");
    expect(read.sent[0]!.init.method ?? "GET").toBe("GET");
    // Each action's route, the call, the reply it gets, and the JSON body it must send (pull request
    // 13, review round 1: the body and its media type are checked, not only the method and header).
    const calls: [string, (fetcher: typeof fetch) => Promise<unknown>, unknown, unknown][] = [
      ["/api/v1/account/two-step/start", (fetcher) => startTwoStep({ accountId: "acc-1", password: "a password" }, fetcher), SETUP, { accountId: "acc-1", password: "a password" }],
      ["/api/v1/account/two-step/confirm", (fetcher) => confirmTwoStep({ accountId: "acc-1", setupId: SETUP.setupId, code: "123456" }, fetcher), { recoveryCodes: CODES }, { accountId: "acc-1", setupId: SETUP.setupId, code: "123456" }],
      ["/api/v1/account/two-step/turn-off", (fetcher) => turnOffTwoStep({ accountId: "acc-1", password: "a password" }, fetcher), { enabled: false }, { accountId: "acc-1", password: "a password" }],
      ["/api/v1/account/two-step/recovery-codes", (fetcher) => freshRecoveryCodes({ accountId: "acc-1", password: "a password", code: "123456" }, fetcher), { recoveryCodes: CODES }, { accountId: "acc-1", password: "a password", code: "123456" }],
    ];
    for (const [url, call, body, payload] of calls) {
      const { fetcher, sent } = stub(200, body);
      await call(fetcher);
      expect(sent).toHaveLength(1);
      expect(sent[0]!.url).toBe(url);
      expect(sent[0]!.init.method).toBe("POST");
      const headers = sent[0]!.init.headers as Record<string, string>;
      expect(headers["x-site-survey-design"]).toBe("1");
      expect(headers["content-type"]).toBe("application/json");
      expect(typeof sent[0]!.init.body).toBe("string");
      expect(JSON.parse(sent[0]!.init.body as string)).toEqual(payload);
    }
  });

  it("treats no answer and a timeout as could not be loaded, or the network message", async () => {
    expect(await readTwoStepState(unreachable)).toEqual({ kind: "failed" });
    expect(await readTwoStepState(never, { timeoutMs: 20 })).toEqual({ kind: "failed" });
    const network = "The server could not be reached. Check the connection and try again.";
    expect(((await startTwoStep({ password: "p" }, unreachable)) as { message: string }).message).toBe(network);
    expect(((await confirmTwoStep({ setupId: SETUP.setupId, code: "123456" }, never, { timeoutMs: 20 })) as { message: string }).message).toBe(network);
  });
});

// The confirm may have been done when its reply says little (story 1.16, D-19: a set-up that was owed
// gives the session a new cookie), so only the replies that leave that open carry `noAnswer: true`,
// and the page reads the session once more.
describe("what the confirm's outcome says about whether it was answered", () => {
  const network = "The server could not be reached. Check the connection and try again.";
  const confirm = (fetcher: typeof fetch, timeoutMs = 1000) =>
    confirmTwoStep({ setupId: SETUP.setupId, code: "123456" }, fetcher, { timeoutMs }) as Promise<Record<string, unknown>>;
  const raw = (status: number, text: string) => (async () => new Response(text, { status })) as unknown as typeof fetch;
  const refusal = (code: string) => JSON.stringify({ error: { code, message: "" } });
  const mayBeOn = { kind: "noAnswer", message: TWO_STEP_MESSAGES.mayBeOn, noAnswer: true };

  it("carries no noAnswer for the codes", async () => {
    const outcome = await confirm(stub(200, { recoveryCodes: CODES }).fetcher);
    expect(outcome.kind).toBe("codes");
    expect("noAnswer" in outcome).toBe(false);
  });

  it("carries noAnswer for a success without the codes, and for one whose body is not JSON", async () => {
    for (const fetcher of [stub(200, { enabled: true }).fetcher, raw(200, "<html>"), raw(200, "")]) {
      const outcome = await confirm(fetcher);
      expect(outcome).toEqual(mayBeOn);
    }
  });

  it("carries noAnswer for a success whose body could not be read to its end", async () => {
    const cutOff = (async () => ({
      status: 200,
      headers: new Headers(),
      text: async () => { throw new TypeError("reset"); },
    })) as unknown as typeof fetch;
    expect(await confirm(cutOff)).toEqual(mayBeOn);
  });

  it("carries noAnswer for a 5xx with no body code, and for internal_error under any status", async () => {
    for (const status of [500, 502, 504]) {
      expect(await confirm(raw(status, ""))).toEqual(mayBeOn);
      expect(await confirm(raw(status, "not json"))).toEqual(mayBeOn);
      expect(await confirm(raw(status, refusal("made_up_code")))).toEqual(mayBeOn);
    }
    const internal = await confirm(raw(500, refusal("internal_error")));
    expect(internal.kind).toBe("refused");
    expect(internal.noAnswer).toBe(true);
    expect((await confirm(raw(400, refusal("internal_error")))).noAnswer).toBe(true);
  });

  it("carries noAnswer for a lost reply and a time-out", async () => {
    expect(await confirm(unreachable)).toEqual({ kind: "refused", message: network, noAnswer: true });
    expect(await confirm(never, 20)).toEqual({ kind: "refused", message: network, noAnswer: true });
  });

  it("carries no noAnswer for a plain refusal, whatever its status", async () => {
    const plain: [number, string][] = [
      [403, "two_step_code_wrong"],
      [409, "two_step_setup_expired"],
      [401, "not_signed_in"],
      [429, "signin_wait"],
    ];
    for (const [status, code] of plain) {
      const outcome = await confirm(raw(status, refusal(code)));
      expect(outcome.kind).not.toBe("codes");
      expect("noAnswer" in outcome).toBe(false);
    }
    const invalid = await confirm(raw(400, JSON.stringify({ error: { code: "invalid_input", message: "", field: "code" } })));
    expect(invalid).toEqual({ kind: "field", field: "code" });
  });

  it("carries no noAnswer for a refusal with a known code and a 5xx status, such as a busy or updating reply", async () => {
    for (const [status, code] of [[503, "signin_busy"], [503, "updating"], [500, "two_step_code_wrong"]] as [number, string][]) {
      const outcome = await confirm(raw(status, refusal(code)));
      expect(outcome.kind).toBe("refused");
      expect("noAnswer" in outcome).toBe(false);
    }
  });

  it("keeps the outcome's kind and message when it adds noAnswer", async () => {
    const outcome = await confirm(raw(500, refusal("internal_error")));
    expect(outcome.kind).toBe("refused");
    expect(outcome.message).toBe("Something went wrong on the server. Try again.");
  });

  it("words fresh codes' and turning off's unsaid replies as each does may_have_been_saved (SCRUM-294)", async () => {
    const input = { accountId: "acc-1", password: "a password", code: "123456" };
    for (const fetcher of [raw(502, ""), raw(200, "<html>")]) {
      expect(await freshRecoveryCodes(input, fetcher)).toEqual({ kind: "noAnswer", message: TWO_STEP_MESSAGES.mayHaveFreshCodes, noAnswer: true });
      expect(await turnOffTwoStep(input, fetcher)).toEqual({ kind: "noAnswer", message: REFUSALS.may_have_been_saved.message, noAnswer: true });
    }
    // Lost, timed out or internal_error: fresh codes say the same, their kind kept; turning off keeps its message.
    const mayHave = { kind: "refused", message: TWO_STEP_MESSAGES.mayHaveFreshCodes, noAnswer: true };
    expect(await freshRecoveryCodes(input, unreachable)).toEqual(mayHave);
    expect(await freshRecoveryCodes(input, never, { timeoutMs: 20 })).toEqual(mayHave);
    expect(await freshRecoveryCodes(input, raw(500, refusal("internal_error")))).toEqual(mayHave);
    expect(await turnOffTwoStep(input, unreachable)).toEqual({ kind: "refused", message: network, noAnswer: true });
  });

  it("says fresh codes' and turning off's outcome is not known only when the change may have been made (SCRUM-294)", async () => {
    const input = { accountId: "acc-1", password: "a password", code: "123456" };
    for (const change of [freshRecoveryCodes, turnOffTwoStep]) {
      const unknown = [raw(200, "<html>"), raw(502, ""), raw(500, refusal("may_have_been_saved")), raw(500, refusal("internal_error")), unreachable];
      for (const fetcher of unknown) expect((await change(input, fetcher)) as Record<string, unknown>).toMatchObject({ noAnswer: true });
      expect((await change(input, never, { timeoutMs: 20 })) as Record<string, unknown>).toMatchObject({ noAnswer: true });
      for (const fetcher of [raw(403, refusal("account_password_wrong")), raw(503, refusal("updating")), raw(401, refusal("not_signed_in")), raw(404, refusal("made_up_code"))]) {
        expect("noAnswer" in (await change(input, fetcher))).toBe(false);
      }
    }
  });
});
