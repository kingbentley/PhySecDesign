import { afterAll, describe, expect, it } from "vitest";
import { accountDetailReply, accountsReply } from "../shared/accounts";
import { describeEntry } from "../shared/activity";
import { APP_HEADER, APP_HEADER_VALUE, ROUTES, sessionReply } from "../shared/routes";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { EMAIL_LIMIT_NOTES_TABLE, EMAIL_REQUESTS_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import { PASSWORD_RESETS_TABLE, prepareResetLink } from "../server/installation/resetLinkStore";
import { SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { ADDRESS_FAILURES_TABLE, EMAIL_FAILURES_TABLE, MARKER_FAILURES_TABLE } from "../server/installation/signInStore";
import { messageArrived, messagesTo, releaseHeld, standInAnswers } from "./email-helpers";
import {
  asAdmin,
  asked,
  captureConsole,
  drained,
  entriesOf,
  finished,
  forgot,
  HOUR,
  inObject,
  issued,
  linkIn,
  madeEmail,
  madePassword,
  neverLogged,
  next,
  personOf,
  rows,
  SECOND,
  tested,
  versionOf,
  waiting,
  worldOf,
  type World,
} from "./forgot-helpers";
import { gateAccountOn, GATE_PASSWORD, get, ORIGIN, post, readSession, refusalOf, signIn, wholeReply, type Wrap } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// The "Forgot password" request (story 1.17, spec 5; D-5, D-6, D-11, D-12, D-15). Owns criteria 6, 12,
// 16, 19b and 21 with email-overtaken.test.ts (11b). Each row of the spec's matrix has a test whose name
// starts with the row's scenario. The request never reads the accounts, so its reply, its time and its
// writes are the same for every email; the job (email-job.test.ts) looks the email up.

captureConsole();

/** The medians the timing test measured, written once the console is the runner's again. */
let timing: { knownMedian: number; unknownMedian: number } | null = null;
afterAll(() => {
  if (timing) console.log(JSON.stringify({ event: "forgot_timing", ...timing }));
});

const requests = (world: World) => rows(world, `SELECT address, at FROM ${EMAIL_REQUESTS_TABLE} ORDER BY id`);
/** The filled columns of a waiting row, and what each holds but the typed email and the address. */
const shapeOf = (row: Record<string, SqlStorageValue>) =>
  Object.entries(row)
    .filter(([, value]) => value !== null)
    .map(([column, value]) => [column, column === "email" || column === "address" || column === "id" ? typeof value : value]);

/** `count` requests for `email`, or each for an email of its own with no account, ten from one address, from 10.0.`block`.0 on. */
async function flood(world: World, count: number, block: number, email?: string): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await asked(world, email ?? madeEmail("nobody", "elsewhere.test"), { address: `10.0.${block}.${Math.floor(index / 10)}` });
  }
}

describe("the reply (criteria 6, 12, 16)", { timeout: 120_000 }, () => {
  it("Same status, headers, body and row (16): known, unknown, deactivated and invited only give identical replies and one row each with the same filled columns", async () => {
    const world = await worldOf("forgot-same");
    const tess = await personOf(world);
    const gil = await personOf(world, "Gil Gone");
    await asAdmin(world, ROUTES.accountDeactivate.path, { userId: gil.accountId, version: await versionOf(world, gil) });
    const invited = madeEmail("ivy");
    await asAdmin(world, ROUTES.invite.path, { email: invited, name: "Ivy Invited", role: "standard", projects: [] });
    const unknown = madeEmail("nobody", "elsewhere.test");
    const cases = { known: tess.email, unknown, deactivated: gil.email, "invited only": invited };
    const replies: Record<string, Awaited<ReturnType<typeof wholeReply>>> = {};
    let index = 0;
    for (const [what, email] of Object.entries(cases)) replies[what] = await wholeReply(await forgot(world, email, { address: `192.0.2.${(index += 1)}` }));
    expect(replies.known).toEqual({ status: 200, headers: expect.any(Array), body: "{}" });
    for (const [what, reply] of Object.entries(replies)) expect(reply, what).toEqual(replies.known);

    const stored = await waiting(world);
    expect(stored).toHaveLength(4);
    expect(stored.map((row) => row.email === Object.values(cases)[stored.indexOf(row)]), "each row holds its typed email").toEqual([true, true, true, true]);
    const shapes = stored.map(shapeOf);
    for (const shape of shapes) expect(shape).toEqual(shapes[0]);
    expect(Object.fromEntries(shapes[0]!)).toEqual({
      id: "number",
      kind: "reset",
      email: "string",
      address: "string",
      made_at: world.time.now,
      due_at: world.time.now + 2 * SECOND,
      attempts: 0,
      claimed: 0,
    });
    expect((await requests(world)).map((row) => row.address)).toEqual(["192.0.2.1", "192.0.2.2", "192.0.2.3", "192.0.2.4"]);
    expect(await entriesOf(world, "email_limit_reached")).toEqual([]);

    // The job alone looks the email up: the known one gets a message, no other mailbox anything.
    await drained(world);
    await finished(world);
    expect((await messagesTo(tess.email)).length).toBe(1);
    for (const email of [unknown, gil.email, invited]) expect(await messagesTo(email)).toEqual([]);
  });

  it("Median times (6): 20 known and 20 unknown, alternating, each on an address of its own, have medians within 100 ms, and the stand-in has received nothing when each reply arrives", async () => {
    // Measured from just before the request is handed to the Worker's handler to the end of reading its
    // body, with the runtime's clock, which moves on at each request to the object. Two warm-up pairs
    // are not counted. The object's clock is two hours ahead, so the job's wake-up lies hours away while
    // the requests run; afterwards the job is run by the test, so the rows are shown to be real.
    const world = await worldOf("forgot-times");
    const people: Awaited<ReturnType<typeof personOf>>[] = [];
    for (let count = 0; count < 22; count += 1) people.push(await personOf(world, `Kim Known${count}`));
    let address = 0;
    const timed = async (email: string): Promise<number> => {
      address += 1;
      const started = Date.now();
      const response = await forgot(world, email, { address: `198.51.100.${address}` });
      const body = await response.text();
      const elapsed = Date.now() - started;
      expect([response.status, body]).toEqual([200, "{}"]);
      expect((await messagesTo(email)).length, "the stand-in has received nothing when the reply arrives").toBe(0);
      return elapsed;
    };
    for (let count = 0; count < 2; count += 1) {
      await timed(people[20 + count]!.email);
      await timed(madeEmail("warm", "elsewhere.test"));
    }
    const known: number[] = [];
    const unknown: number[] = [];
    for (let round = 0; round < 20; round += 1) {
      const pair = [() => timed(people[round]!.email).then((time) => known.push(time)), () => timed(madeEmail(`nobody${round}`, "elsewhere.test")).then((time) => unknown.push(time))];
      for (const one of round % 2 === 0 ? pair : pair.reverse()) await one();
    }
    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      return (sorted[9]! + sorted[10]!) / 2;
    };
    const [knownMedian, unknownMedian] = [median(known), median(unknown)];
    timing = { knownMedian, unknownMedian };
    expect([known.length, unknown.length]).toEqual([20, 20]);
    expect(Math.abs(knownMedian - unknownMedian)).toBeLessThanOrEqual(100);
    expect((await waiting(world)).length).toBe(44);
    await drained(world);
    await finished(world);
    for (const person of people) expect((await messagesTo(person.email)).length).toBe(1);
  });

  it("Sent to the mailbox only (12): a known email typed in another case with spaces gets one message, to the stored email; the reply holds nothing", async () => {
    const world = await worldOf("forgot-mailbox");
    const tess = await personOf(world);
    const typed = `  ${tess.email.toUpperCase()} `;
    neverLogged.push(typed.trim());
    const response = await forgot(world, typed, { address: "192.0.2.30" });
    const reply = await wholeReply(response);
    expect([reply.status, reply.body]).toEqual([200, "{}"]);
    expect(JSON.stringify(reply.headers).toLowerCase().includes(tess.email), "a header holds the email").toBe(false);
    expect((await waiting(world)).map((row) => row.email === tess.email), "the row holds the email as accounts store it").toEqual([true]);
    await drained(world);
    const received = await messagesTo(tess.email);
    expect(received).toHaveLength(1);
    expect(JSON.stringify(received[0]!.body.to) === JSON.stringify([tess.email]), "the message goes to the stored email").toBe(true);
    expect(await messagesTo(typed.trim())).toEqual([]);
  });

  it("Forged host: a forged Host, X-Forwarded-Host and Forwarded on the request change nothing in the link the job sends", async () => {
    const world = await worldOf("forgot-forged");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await rows(world, `UPDATE ${SETTINGS_TABLE} SET public_address = 'https://stored.acme.test/' WHERE id = 1`);
    await asked(world, tess.email, { address: "192.0.2.31" });
    const forged = new Request(ORIGIN + ROUTES.passwordForgot.path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        [APP_HEADER]: APP_HEADER_VALUE,
        "cf-connecting-ip": "192.0.2.32",
        host: "forged.example",
        "x-forwarded-host": "forged.example",
        forwarded: "host=forged.example;proto=https",
      },
      body: JSON.stringify({ email: otto.email }),
    });
    const response = await handleRequest(forged, world.installed.env);
    expect([response.status, await response.text()]).toEqual([200, "{}"]);
    // The request's own address on a forged host, with that host as its origin, so the origin check passes.
    const ivy = await personOf(world, "Ivy Other");
    const FORGED_ORIGIN = "https://forged.example";
    const onForgedHost = new Request(FORGED_ORIGIN + ROUTES.passwordForgot.path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: FORGED_ORIGIN,
        [APP_HEADER]: APP_HEADER_VALUE,
        "cf-connecting-ip": "192.0.2.33",
        "x-forwarded-host": "forged.example",
        forwarded: "host=forged.example;proto=https",
      },
      body: JSON.stringify({ email: ivy.email }),
    });
    expect(new URL(onForgedHost.url).host).toBe("forged.example");
    const forgedHostResponse = await handleRequest(onForgedHost, world.installed.env);
    expect([forgedHostResponse.status, await forgedHostResponse.text()]).toEqual([200, "{}"]);
    await drained(world);
    const [plain] = await messagesTo(tess.email);
    const [viaForged] = await messagesTo(otto.email);
    const [viaForgedHost] = await messagesTo(ivy.email);
    expect([linkIn(plain).address, linkIn(viaForged).address, linkIn(viaForgedHost).address]).toEqual([
      "https://stored.acme.test",
      "https://stored.acme.test",
      "https://stored.acme.test",
    ]);
    for (const message of [viaForged, viaForgedHost]) expect(JSON.stringify(message!.body).includes("forged")).toBe(false);
  });
});

describe("the address limit (criteria 19b, 21)", { timeout: 120_000 }, () => {
  it("Eleventh from one address (19b): the same reply, no 11th row and one entry; a 12th adds none; allowed again once the first is an hour old", async () => {
    const world = await worldOf("forgot-eleventh");
    const ADDRESS = "192.0.2.40";
    const first = world.time.now;
    const replies = [];
    for (let count = 0; count < 12; count += 1) {
      replies.push(await wholeReply(await forgot(world, madeEmail(`nobody${count}`, "elsewhere.test"), { address: ADDRESS })));
      world.time.now += SECOND;
    }
    for (const reply of replies) expect(reply).toEqual(replies[0]);
    expect([(await waiting(world)).length, (await requests(world)).length]).toEqual([10, 10]);
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actor: { kind: "network" }, networkAddress: ADDRESS, subject: null, detail: { limit: "address" } });
    expect(describeEntry(entries[0]!, (iso) => iso)).toEqual({ who: ADDRESS, what: "Message limit reached", detail: '10 "Forgot password" requests an hour from this network address.' });
    world.time.now = first + HOUR + 1;
    await asked(world, madeEmail("later", "elsewhere.test"), { address: ADDRESS });
    expect((await waiting(world)).length).toBe(11);
    expect((await requests(world)).filter((row) => row.address === ADDRESS).length).toBe(10);
  });

  it("Eleventh from one address, an hour later: the address is named again an hour and 1 ms after its note", async () => {
    const world = await worldOf("forgot-renamed");
    const ADDRESS = "192.0.2.41";
    const overLimit = async () => {
      for (let count = 0; count < 11; count += 1) await asked(world, madeEmail("n", "elsewhere.test"), { address: ADDRESS });
    };
    await overLimit();
    const addressEntries = async () => (await entriesOf(world, "email_limit_reached")).map((entry) => [entry.detail, entry.networkAddress]);
    expect(await addressEntries()).toEqual([[{ limit: "address" }, ADDRESS]]);
    // All 11 were made at one time, the note with them.
    world.time.now += HOUR + 1;
    await overLimit();
    expect(await addressEntries()).toEqual([
      [{ limit: "address" }, ADDRESS],
      [{ limit: "address" }, ADDRESS],
    ]);
  });

  it("Many addresses, an hour later: after 20 noted addresses and the one more entry, a new address an hour on gets its own entry, not a second one more", async () => {
    const world = await worldOf("forgot-many-reopen");
    const overLimit = async (address: string) => {
      for (let count = 0; count < 11; count += 1) await forgot(world, madeEmail("n", "elsewhere.test"), { address }).then((response) => response.text());
    };
    for (let index = 1; index <= 21; index += 1) await overLimit(`203.0.113.${index}`);
    const limits = async () => (await entriesOf(world, "email_limit_reached")).map((entry) => (entry.detail as { limit: string }).limit);
    expect(await limits()).toEqual([...Array.from({ length: 20 }, () => "address"), "more_addresses"]);
    world.time.now += HOUR + 1;
    await overLimit("203.0.113.22");
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries.slice(21).map((entry) => [entry.detail, entry.networkAddress])).toEqual([[{ limit: "address" }, "203.0.113.22"]]);
  });

  it("Unknown address: 15 requests with none are none refused by address, and the account's 3 holds", async () => {
    const world = await worldOf("forgot-unknown-address");
    const tess = await personOf(world);
    for (let count = 0; count < 15; count += 1) {
      await asked(world, tess.email);
      expect((await waiting(world)).length, `request ${count + 1} is written`).toBe(1);
      await next(world);
    }
    await finished(world);
    expect((await messagesTo(tess.email)).length).toBe(3);
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries.map((entry) => entry.detail)).toEqual([{ limit: "account" }]);
  });

  it("Many addresses (21): 25 addresses over the limit give 20 entries and one more, and no others that hour", async () => {
    const world = await worldOf("forgot-many");
    const addresses = Array.from({ length: 25 }, (_, index) => `203.0.113.${index + 1}`);
    for (const address of addresses) {
      for (let count = 0; count < 11; count += 1) await forgot(world, madeEmail("n", "elsewhere.test"), { address }).then((response) => response.text());
    }
    // Over again from each: still no further entry.
    for (const address of addresses) await asked(world, madeEmail("again", "elsewhere.test"), { address });
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries.map((entry) => [entry.detail, entry.networkAddress])).toEqual([
      ...addresses.slice(0, 20).map((address) => [{ limit: "address" }, address]),
      [{ limit: "more_addresses" }, addresses[20]],
    ]);
    expect(describeEntry(entries[20]!, (iso) => iso).detail).toBe('More network addresses reached the "Forgot password" limit.');
    // 250 of them were admitted at one time: the cap of 200 new requests in 2 seconds stops the rest (D-29).
    expect((await waiting(world)).length).toBe(200);
  });

  it("201st in 2 seconds: the reply is the same and the request is counted for its address, with no waiting row; 2 seconds after the 200 one is written again, though all 200 still wait", async () => {
    const world = await worldOf("forgot-201st");
    await flood(world, 200, 1);
    world.time.now += 2 * SECOND - 1;
    const typed = madeEmail("nobody", "elsewhere.test");
    const written = async () => (await waiting(world)).some((row) => row.email === typed);
    await asked(world, typed, { address: "192.0.2.51" });
    expect([(await waiting(world)).length, await written()]).toEqual([200, false]);
    expect((await requests(world)).slice(200).map((row) => row.address)).toEqual(["192.0.2.51"]);
    world.time.now += 1;
    await asked(world, typed, { address: "192.0.2.51" });
    expect([(await waiting(world)).length, await written()]).toEqual([201, true]);
  });

  it("201st after the clock was set back: the requests dated ahead do not count, so they stop nobody", async () => {
    const world = await worldOf("forgot-201st-clock");
    await flood(world, 200, 1);
    world.time.now -= HOUR / 2;
    await asked(world, madeEmail("nobody", "elsewhere.test"), { address: "192.0.2.52" });
    expect((await waiting(world)).length).toBe(201);
  });

  // The whole-story review's finding 1 (D-29). Someone with an account of their own asks for an email X, fills
  // the cap, then asks for their own: whether their own message comes must not depend on X having an account.
  it("The cap tells nothing of an email (16): with X's message being sent and 199 more requests, the asker's own is stored the same for a known and an unknown X", async () => {
    const ownStored: Record<string, boolean> = {};
    for (const what of ["known", "unknown"]) {
      const world = await worldOf(`forgot-oracle-${what}`);
      const asker = await personOf(world, "Ash Asker");
      const x = what === "known" ? (await personOf(world, "Xia Known")).email : madeEmail("xia", "elsewhere.test");
      await standInAnswers(x, { hold: true });
      await asked(world, x, { address: "192.0.2.61" });
      const running = next(world);
      if (what === "known") await messageArrived(x);
      else await running;
      await flood(world, 199, 2);
      await asked(world, asker.email, { address: "192.0.2.62" });
      ownStored[what] = (await waiting(world)).some((row) => row.email === asker.email);
      await releaseHeld(x);
      await running;
    }
    expect(ownStored).toEqual({ known: true, unknown: true });
  });

  it("The cap tells nothing of an email (16): an accepted message that answers 199 newer requests for X frees no place, so the asker's own is stored the same for a known and an unknown X", async () => {
    const ownStored: Record<string, boolean> = {};
    for (const what of ["known", "unknown"]) {
      const world = await worldOf(`forgot-oracle-answered-${what}`);
      const asker = await personOf(world, "Ash Asker");
      const x = what === "known" ? (await personOf(world, "Xia Known")).email : madeEmail("xia", "elsewhere.test");
      await asked(world, x, { address: "192.0.2.61" });
      world.time.now += 1_900;
      await flood(world, 199, 2, x);
      await next(world);
      expect((await messagesTo(x)).length).toBe(what === "known" ? 1 : 0);
      await asked(world, madeEmail("nobody", "elsewhere.test"), { address: "192.0.2.63" });
      await asked(world, asker.email, { address: "192.0.2.62" });
      ownStored[what] = (await waiting(world)).some((row) => row.email === asker.email);
    }
    expect(ownStored).toEqual({ known: false, unknown: false });
  });
});

describe("when it is refused (criterion 13) and what it never touches", { timeout: 120_000 }, () => {
  it("Refused when not working (13): off, saved and never tested, the key not ready, or the saved service key damaged, the same refusal for every email and nothing counted", async () => {
    const off = await worldOf("forgot-off", "off");
    const saved = await worldOf("forgot-saved", "saved");
    const keyless = await worldOf("forgot-keyless");
    // The deployment key is the right one and the saved service key alone no longer decrypts (D-12, D-31).
    const damaged = await worldOf("forgot-damaged");
    const [row] = await rows(damaged, `SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'email_service_key'`);
    const ciphertext = String(row!.ciphertext);
    const at = ciphertext.lastIndexOf(".") + 5;
    await rows(damaged, `UPDATE ${SETTINGS_SECRETS_TABLE} SET ciphertext = ? WHERE name = 'email_service_key'`, ciphertext.slice(0, at) + (ciphertext[at] === "A" ? "B" : "A") + ciphertext.slice(at + 1));
    const cases: [string, World, Env][] = [
      ["off", off, off.installed.env],
      ["saved, not tested", saved, saved.installed.env],
      ["no deployment key", keyless, { ...keyless.installed.env, DEPLOYMENT_KEY: undefined } as Env],
      ["another deployment key", keyless, { ...keyless.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env],
      ["a saved service key that does not decrypt", damaged, damaged.installed.env],
    ];
    for (const [what, world, target] of cases) {
      const tess = await personOf(world);
      const unknown = madeEmail("nobody", "elsewhere.test");
      const replies = [];
      for (const email of [tess.email, unknown]) {
        const response = await post(target, ROUTES.passwordForgot.path, { email }, { address: "192.0.2.60" });
        replies.push({ status: response.status, error: await refusalOf(response.clone(), [email]), headers: (await wholeReply(response)).headers });
      }
      expect(replies[0], what).toEqual({ status: 409, error: { code: "password_reset_email_off", message: "Ask an administrator for a reset link." }, headers: expect.any(Array) });
      expect(replies[1], what).toEqual(replies[0]);
      expect([await requests(world), await waiting(world), await entriesOf(world, "email_limit_reached")], what).toEqual([[], [], []]);
      // An administrator is told that the key could not be read, as the job and the test message tell them (D-12, D-31).
      const failure = await inObject(world, (instance) => instance.email.group().lastFailure?.failure ?? null);
      expect(failure, what).toEqual(world === keyless || world === damaged ? { outcome: "not_prepared" } : null);
    }
  });

  it("Group saved and tested again while the request reads the key: refused, nothing counted, and the new group's marks untouched", async () => {
    const world = await worldOf("forgot-group-changed");
    let [read, changed] = [false, false];
    await inObject(world, ({ email }) => {
      const original = email.readDetails.bind(email);
      email.readDetails = async (key) => {
        email.readDetails = original;
        const details = await original(key);
        read = true;
        while (!changed) await new Promise((resolve) => setTimeout(resolve, 10));
        return details;
      };
    });
    const typed = madeEmail("nobody", "elsewhere.test");
    const asking = forgot(world, typed, { address: "192.0.2.66" });
    await expect.poll(() => read, { timeout: 10_000, interval: 10 }).toBe(true);
    await asAdmin(world, ROUTES.settingsEmail.path, { version: 2, service: "resend", sender: "plans@acme.test" });
    await tested(world, 3);
    changed = true;
    const response = await asking;
    expect([response.status, (await refusalOf(response, [typed])).code]).toEqual([409, "password_reset_email_off"]);
    expect([await requests(world), await waiting(world)]).toEqual([[], []]);
    const group = await inObject(world, (instance) => instance.email.group());
    expect([group.version, group.working, group.lastFailure]).toEqual([3, true, null]);
  });

  it("Not repeated: a bare reset after the request was stored is answered as a change that may have been saved, after one call, with one request counted and one row", async () => {
    let done = false;
    const resetOnce: Wrap = async (name, _init, send) => {
      const response = await send();
      if (name !== "askPasswordReset" || done) return response;
      done = true;
      await response.arrayBuffer();
      throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
    };
    const world = await worldOf("forgot-bare-reset", "working", resetOnce);
    const typed = madeEmail("nobody", "elsewhere.test");
    const response = await forgot(world, typed, { address: "192.0.2.65" });
    expect([response.status, (await refusalOf(response, [typed])).code]).toEqual([500, "may_have_been_saved"]);
    expect([world.installed.calls.get("askPasswordReset"), (await requests(world)).length, (await waiting(world)).length]).toEqual([1, 1, 1]);
  });

  it("Sign-in counts: 10 requests for one email raise and clear no count, and leave sign-in without a wait", async () => {
    const world = await worldOf("forgot-counts");
    const tess = await gateAccountOn(world.installed, { email: madeEmail("tess"), name: "Tess Standard" });
    for (let count = 0; count < 3; count += 1) expect((await signIn(world.installed.env, tess.email, madePassword(), { address: "192.0.2.70" })).status).toBe(401);
    const counts = async () => JSON.stringify(await Promise.all([EMAIL_FAILURES_TABLE, MARKER_FAILURES_TABLE, ADDRESS_FAILURES_TABLE].map((table) => rows(world, `SELECT * FROM ${table}`))));
    const before = await counts();
    for (let count = 0; count < 10; count += 1) await asked(world, tess.email, { address: "192.0.2.71" });
    expect((await counts()) === before, "the sign-in counts are as they were").toBe(true);
    expect((await signIn(world.installed.env, tess.email, GATE_PASSWORD, { address: "192.0.2.72" })).status).toBe(200);
  });

  it("Origin, header, a malformed email, a long one: each refused before anything is counted", async () => {
    const world = await worldOf("forgot-refused");
    const email = madeEmail("tess");
    const cases: [string, unknown, Parameters<typeof forgot>[2], { status: number; code: string; field?: string }][] = [
      ["no origin", email, { origin: null }, { status: 403, code: "origin_refused" }],
      ["another origin", email, { origin: "https://elsewhere.example" }, { status: 403, code: "origin_refused" }],
      ["no header", email, { header: null }, { status: 403, code: "origin_refused" }],
      ["empty", "", {}, { status: 400, code: "invalid_input", field: "email" }],
      ["spaces only", "   ", {}, { status: 400, code: "invalid_input", field: "email" }],
      ["a number", 42, {}, { status: 400, code: "invalid_input", field: "email" }],
      ["too long", `${"a".repeat(243)}@acme.test.x`, {}, { status: 400, code: "invalid_input", field: "email" }],
    ];
    for (const [what, value, options, expected] of cases) {
      const response = await forgot(world, value, { address: "192.0.2.80", ...options });
      const error = await refusalOf(response.clone(), typeof value === "string" && value.trim() ? [value] : []);
      expect({ status: response.status, code: error.code, field: error.field }, what).toEqual({ field: undefined, ...expected });
    }
    const missing = await post(world.installed.env, ROUTES.passwordForgot.path, {}, { address: "192.0.2.80" });
    expect([missing.status, (await refusalOf(missing, [])).field]).toEqual([400, "email"]);
    expect([await requests(world), await waiting(world), await rows(world, `SELECT * FROM ${EMAIL_LIMIT_NOTES_TABLE}`)]).toEqual([[], [], []]);
    expect(await inObject(world, (instance) => instance["schedule"].entries())).toEqual([]);
  });

  it("No read of the accounts: the request's operation runs no statement that names the users table", async () => {
    const world = await worldOf("forgot-no-read");
    const tess = await personOf(world);
    const statements: string[] = [];
    let original: SqlStorage["exec"] | null = null;
    await inObject(world, (_instance, state) => {
      const sql = state.storage.sql;
      const saved = sql.exec;
      original = saved;
      (sql as { exec: unknown }).exec = (query: string, ...bindings: SqlStorageValue[]) => {
        statements.push(query);
        return saved.call(sql, query, ...bindings);
      };
    });
    try {
      await asked(world, tess.email, { address: "192.0.2.90" });
      await asked(world, madeEmail("nobody", "elsewhere.test"), { address: "192.0.2.90" });
    } finally {
      await inObject(world, (_instance, state) => {
        if (original) state.storage.sql.exec = original;
      });
    }
    expect(statements.length, "the operation's statements were seen").toBeGreaterThan(0);
    expect(statements.filter((query) => /\busers\b/i.test(query))).toEqual([]);
    expect(statements.some((query) => query.includes(EMAIL_WAITING_TABLE))).toBe(true);
  });
});

describe("what a signed-out visitor learns (D-11)", { timeout: 120_000 }, () => {
  it("The signed-out session reply says whether a reset can be sent by email: off, saved and never tested, working; the signed-in reply is unchanged", async () => {
    const answers: unknown[] = [];
    for (const state of ["off", "saved", "working"] as const) {
      const world = await worldOf(`forgot-session-${state}`, state);
      const response = await readSession(world.installed.env);
      const body = await response.json();
      expect(sessionReply.safeParse(body).success, state).toBe(true);
      answers.push(body);
      const signedInReply = (await (await readSession(world.installed.env, { cookies: world.admin.cookies })).json()) as Record<string, unknown>;
      expect(Object.keys(signedInReply).sort(), state).toEqual(["accountId", "installationName", "name", "role", "signedIn", "twoStepSetupRequired"]);
    }
    expect(answers).toEqual([false, false, true].map((passwordResetByEmail) => ({ signedIn: false, installationName: "Acme Security", passwordResetByEmail })));
  });
});

describe("the user detail's link (D-28)", { timeout: 120_000 }, () => {
  const detailOf = async (world: World, userId: string) => {
    const response = await get(world.installed.env, `${ROUTES.accountDetail.path}?userId=${encodeURIComponent(userId)}`, { cookies: world.admin.cookies });
    expect(response.status).toBe(200);
    return accountDetailReply.parse(await response.json()).resetLink;
  };
  const emailedAt = async (world: World, accountId: string, at: number) => {
    const link = await prepareResetLink();
    await inObject(world, (instance) => instance.resetLinks.issueByEmail(accountId, at, link));
    return link.linkId;
  };

  it("An administrator's live link is shown before an emailed one, whether the emailed one expires before it or after; an emailed one alone has no issuer", async () => {
    const world = await worldOf("forgot-detail");
    for (const [what, at] of [["expires before", Date.now()], ["expires after", Date.now() + 23.5 * HOUR]] as const) {
      const tess = await personOf(world);
      await issued(world, tess);
      const [adminLink] = await rows(world, `SELECT link_id, expires_at FROM ${PASSWORD_RESETS_TABLE} WHERE account_id = ? AND source = 'issued'`, tess.accountId);
      const emailed = await emailedAt(world, tess.accountId, at);
      const [emailedRow] = await rows(world, `SELECT expires_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, emailed);
      expect(Number(emailedRow!.expires_at) > Number(adminLink!.expires_at), what).toBe(what === "expires after");
      expect(await detailOf(world, tess.accountId), what).toEqual({ linkId: adminLink!.link_id, expiresAt: new Date(Number(adminLink!.expires_at)).toISOString(), issuedBy: "Ann Admin" });
      const listed = accountsReply.parse(await (await get(world.installed.env, ROUTES.accounts.path, { cookies: world.admin.cookies })).json()).resetLinks;
      expect(listed.filter((link) => link.userId === tess.accountId).map((link) => link.issuedBy).sort(), what).toEqual(["Ann Admin", null].sort());
    }
    const otto = await personOf(world, "Otto Other");
    const alone = await emailedAt(world, otto.accountId, Date.now());
    expect(await detailOf(world, otto.accountId)).toEqual({ linkId: alone, expiresAt: expect.any(String), issuedBy: null });
  });
});

