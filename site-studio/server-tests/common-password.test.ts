import { runInDurableObject } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES, setupStateReply } from "../shared/routes";
import { characterCount, normalisePassword, PASSWORD_MAX, PASSWORD_MIN } from "../shared/setup";
import { commonPasswords, isTooEasyToGuess } from "../server/auth/commonPassword";
import listText from "../server/auth/common-passwords.txt?raw";
import { comparedPassword } from "../server/auth/comparedPassword";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { get, installationFor, post, seedAccount, SETUP_PATH, signedIn, type Installed } from "./signin-helpers";

// Common passwords are refused (story 12.2): the check itself, the committed list, and the two routes
// that set a first password, set-up and accepting an invitation. Every password here is made up for the
// test or is an entry of the public list.

// The real hash, counted: a refused password must never reach it.
vi.mock("../server/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../server/auth/password")>();
  return { ...actual, hashPassword: vi.fn(actual.hashPassword) };
});

const LINE = "This password is too easy to guess. Choose another.";
const NOTHING: ReadonlySet<string> = new Set();
const fullWidth = (text: string) => Array.from(text, (character) => String.fromCharCode(character.charCodeAt(0) + 0xfee0)).join("");
/** One entry of the list, as it is, in capitals, in mixed letters and in full-width letters. */
const SPELLINGS = ["passwordpassword", "PASSWORDPASSWORD", "PaSsWoRdpAsSwOrD", fullWidth("passwordpassword"), fullWidth("PasswordPassword")];

describe("the check (E02-REQ-01 to 05)", () => {
  it("refuses an entry of the list, whatever its letters' case or width", () => {
    for (const password of SPELLINGS) expect(isTooEasyToGuess(password), password).toBe(true);
  });

  it("refuses one repeated character, with the list empty", () => {
    for (const password of ["a".repeat(12), "AAAAaaaaAAAA", " ".repeat(12), "é".repeat(128), "é".normalize("NFD").repeat(12), "Σ".repeat(12), "Σσ".repeat(6), "Σς".repeat(6), "😀".repeat(12), "İ".repeat(12)]) {
      expect(isTooEasyToGuess(password, NOTHING), JSON.stringify(password)).toBe(true);
    }
  });

  it("refuses a simple run of digits or letters, up or down, around the end, with the list empty", () => {
    const long = Array.from({ length: 128 }, (_, index) => (index % 10).toString()).join("");
    for (const password of [
      "123456789012", "012345678901", "123456789123", "098765432109", "987654321987", "210987654321", "109876543210",
      "abcdefghijkl", "UVWXYZABCDEF", "lkjihgfedcba", "cbazyxwvutsr", fullWidth("123456789012"), long,
    ]) {
      expect(isTooEasyToGuess(password, NOTHING), password).toBe(true);
    }
  });

  it("does not refuse a password for a part of it (E02-REQ-05)", () => {
    for (const password of [
      "123456789012!", "1234567890ab", "abcabcabcabc", "qwertyuiopas", "121212121212", "135791357913", "aaaaaaaaaaab",
      "correct horse battery staple",
      // A turn within a run, two directions, letters into digits, and a skipped digit.
      "123456787654", "abcdefedcbab", "uvwxyz012345", "789023456789", "890123456780",
    ]) {
      expect(isTooEasyToGuess(password, NOTHING), password).toBe(false);
    }
    const list = new Set(["a made-up entry"]);
    expect(isTooEasyToGuess("A Made-Up Entry", list)).toBe(true);
    expect(isTooEasyToGuess("a made-up entry!", list)).toBe(false);
    expect(isTooEasyToGuess(" a made-up entry", list)).toBe(false);
  });

  it("does not refuse the passwords the other tests and the smoke scripts use, against the build's list", () => {
    for (const password of ["correct horse battery staple", "correct horse battery", "a brand new long password", "an invited person's long passphrase", "another password of the test's own"]) {
      expect(isTooEasyToGuess(password), password).toBe(false);
    }
  });
});

describe("the committed list (E02-REQ-06)", () => {
  it("holds at least 10,000 different entries, each as it is compared and of an allowed length, passwordpassword among them", () => {
    const lines = listText.split(/\r?\n/).slice(0, -1);
    expect(lines.length).toBeGreaterThanOrEqual(10_000);
    expect(new Set(lines).size).toBe(lines.length);
    expect(commonPasswords().size).toBe(lines.length);
    const wrong = lines.filter((entry) => comparedPassword(entry) !== entry || characterCount(entry) < PASSWORD_MIN || characterCount(entry) > PASSWORD_MAX || entry.includes("@"));
    // Their number only: entries are not printed.
    expect(wrong.length).toBe(0);
    // The shape of a person's name or user name: two runs of letters joined by one "." or "_".
    expect(lines.filter((entry) => /^\p{L}+[._]\p{L}+$/u.test(entry)).length).toBe(0);
    expect(commonPasswords().has("passwordpassword")).toBe(true);
  });
});

/** Every row of every table of the installation object, as one text in small letters. */
function everythingStored(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const names = state.storage.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\'").toArray();
    return JSON.stringify(names.map(({ name }) => state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray())).toLowerCase();
  });
}

const rows = (installed: Installed, table: string) =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n);

/** The refusal of a password too easy to guess: its code, the fixed line and the field, and nothing else. */
async function expectTooEasy(response: Response, label: string): Promise<void> {
  expect(response.status, label).toBe(400);
  expect(await response.json(), label).toEqual({ error: { code: "password_too_common", message: LINE, field: "password" } });
}

async function expectRefusal(response: Response, code: keyof typeof REFUSALS, label: string): Promise<void> {
  expect(response.status, label).toBe(REFUSALS[code].status);
  expect(((await response.json()) as { error: { code: string } }).error.code, label).toBe(code);
}

const ADMIN = { email: "dana@acme.test", name: "Dana Admin" };
const USUAL = "a usual made-up passphrase";

function setUp(installed: Installed, password: string, overrides: Record<string, unknown> = {}, address = "192.0.2.10") {
  return post(installed.env, SETUP_PATH, { code: installed.setupCode, installationName: "Acme Security", ...ADMIN, password, ...overrides }, { address });
}

beforeEach(() => vi.mocked(hashPassword).mockClear());

describe("set-up", { timeout: 60_000 }, () => {
  it("refuses a common password more often than a code may be wrong, counting and hashing nothing; the same code then completes set-up (E02-REQ-08)", async () => {
    const installed = installationFor("common:setup");
    for (const password of [...SPELLINGS, "123456789012", "aaaaaaaaaaaa", "lkjihgfedcba"]) await expectTooEasy(await setUp(installed, password), password);
    expect(installed.calls.get("setupAttempt")).toBeUndefined();
    expect(installed.calls.get("createFirstAdministrator")).toBeUndefined();
    expect(hashPassword).not.toHaveBeenCalled();
    expect(await rows(installed, USERS_TABLE)).toBe(0);
    const done = await setUp(installed, USUAL);
    expect(done.status, await done.clone().text()).toBe(200);
  });

  it("says nothing of the code: a wrong code and a wait in force are both told of the password, and neither is counted", async () => {
    const installed = installationFor("common:setup-code");
    for (let attempt = 0; attempt < 7; attempt += 1) await expectTooEasy(await setUp(installed, "passwordpassword", { code: "not-the-code-at-all" }), `wrong code ${attempt}`);
    for (let attempt = 0; attempt < 5; attempt += 1) await expectRefusal(await setUp(installed, USUAL, { code: "not-the-code-at-all" }), "setup_code_wrong", `counted ${attempt}`);
    await expectRefusal(await setUp(installed, USUAL), "setup_wait", "the wait");
    await expectTooEasy(await setUp(installed, "passwordpassword"), "during the wait");
  });

  it("keeps the earlier refusals: a password of 11 characters or equal to the email is refused as before, and one of 12 is accepted (E02-REQ-07)", async () => {
    const installed = installationFor("common:setup-length");
    for (const [password, overrides] of [["zq7!mv2#kt9", {}], ["aaaaaaaaaaa", {}], ["DANA@acme.test", {}]] as const) {
      const response = await setUp(installed, password, overrides);
      expect(response.status, password).toBe(400);
      expect(((await response.json()) as { error: object }).error, password).toMatchObject({ code: "invalid_input", field: "password" });
    }
    const done = await setUp(installed, "zq7!mv2#kt9p");
    expect(done.status, await done.clone().text()).toBe(200);
  });

  it("tells a completed set-up so instead (E02-REQ-13)", async () => {
    const installed = installationFor("common:setup-closed");
    expect((await setUp(installed, USUAL)).status).toBe(200);
    vi.mocked(hashPassword).mockClear();
    await expectRefusal(await setUp(installed, "passwordpassword"), "setup_closed", "completed");
    expect(hashPassword).not.toHaveBeenCalled();
    const state = await get(installed.env, ROUTES.setupState.path);
    expect(setupStateReply.parse(await state.json()).state).toBe("closed");
  });
});

describe("accepting an invitation", { timeout: 60_000 }, () => {
  const INVITEE = "robin.new@acme.test";
  let adminHash: PasswordHash;
  beforeAll(async () => {
    adminHash = await hashPassword(normalisePassword(USUAL));
  });

  /** An installation whose administrator has invited `email`; the link's secret. */
  async function invited(name: string, email = INVITEE) {
    const installed = installationFor(`common:${name}`);
    const adminId = await seedAccount(installed.stub, { email: ADMIN.email, hash: adminHash });
    const cookies = await signedIn(installed.env, ADMIN.email, USUAL);
    const response = await post(installed.env, ROUTES.invite.path, { accountId: adminId, email, name: "Robin New", role: "standard" }, { cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    const { link } = (await response.json()) as { link: string };
    vi.mocked(hashPassword).mockClear();
    return { installed, secret: link.slice(link.indexOf("#") + 1) };
  }

  const accept = (installed: Installed, secret: string, password: string) =>
    post(installed.env, ROUTES.acceptInvite.path, { secret, name: "Robin New", password });

  it("refuses a common password, making no account, session or hash and leaving the invitation usable; another password then joins (E02-REQ-09)", async () => {
    const { installed, secret } = await invited("accept");
    const sessions = await rows(installed, SESSIONS_TABLE);
    for (const password of [...SPELLINGS, "123456789012", "zzzzzzzzzzzz"]) {
      const response = await accept(installed, secret, password);
      expect(response.headers.getSetCookie(), password).toEqual([]);
      await expectTooEasy(response, password);
    }
    expect(hashPassword).not.toHaveBeenCalled();
    expect(installed.calls.get("acceptInvitation")).toBeUndefined();
    expect(await rows(installed, USERS_TABLE)).toBe(1);
    expect(await rows(installed, SESSIONS_TABLE)).toBe(sessions);
    expect((await post(installed.env, ROUTES.invitationRead.path, { secret })).status).toBe(200);
    const joined = await accept(installed, secret, USUAL);
    expect(joined.status, await joined.clone().text()).toBe(200);
    expect(await rows(installed, USERS_TABLE)).toBe(2);
  });

  it("keeps the earlier refusals: 11 characters or the email are refused as before, and 12 characters join (E02-REQ-07)", async () => {
    const { installed, secret } = await invited("accept-length");
    for (const password of ["zq7!mv2#kt9", INVITEE.toUpperCase()]) {
      const response = await accept(installed, secret, password);
      expect(((await response.json()) as { error: object }).error, password).toMatchObject({ code: "invalid_input", field: "password" });
    }
    const joined = await accept(installed, secret, "zq7!mv2#kt9p");
    expect(joined.status, await joined.clone().text()).toBe(200);
  });

  it("tells a link that no longer works instead: used, expired, cancelled or unknown (E02-REQ-13)", async () => {
    const used = await invited("accept-used");
    expect((await accept(used.installed, used.secret, USUAL)).status).toBe(200);
    await expectRefusal(await accept(used.installed, used.secret, "passwordpassword"), "invitation_unusable", "used");

    for (const [name, column, code] of [["expired", "expires_at", "invitation_unusable"], ["cancelled", "cancelled_at", "invitation_cancelled"]] as const) {
      const { installed, secret } = await invited(`accept-${name}`);
      await runInDurableObject(installed.stub, (_instance, state) => {
        state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET ${column} = ?`, Date.now() - 1000);
      });
      await expectRefusal(await accept(installed, secret, "passwordpassword"), code, name);
    }
    await expectRefusal(await accept(used.installed, "A".repeat(43), "passwordpassword"), "invitation_unusable", "unknown");
  });

  it("repeats no part of a refused password in a reply, a log line or anything stored, and asks no outside service (INV-1, INV-2)", async () => {
    // A run of 20 letters from q: it appears nowhere else.
    const refused = "qrstuvwxyzabcdefghij";
    const lines: string[] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...parts) => void lines.push(parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")));
    }
    const { installed, secret } = await invited("secrets");
    const fresh = installationFor("common:secrets-setup");
    const outside = vi.spyOn(globalThis, "fetch");
    try {
      for (const password of [refused, refused.toUpperCase()]) {
        for (const response of [await setUp(fresh, password), await accept(installed, secret, password)]) {
          const whole = JSON.stringify([[...response.headers], await response.clone().text()]).toLowerCase();
          expect(whole.includes(refused)).toBe(false);
          await expectTooEasy(response, "refused");
        }
      }
      expect(outside).not.toHaveBeenCalled();
      expect(lines.join("\n").toLowerCase().includes(refused)).toBe(false);
      expect((await everythingStored(installed)).includes(refused)).toBe(false);
      expect((await everythingStored(fresh)).includes(refused)).toBe(false);
      // The search does find what is stored.
      expect((await everythingStored(installed)).includes(INVITEE)).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
