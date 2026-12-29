import { describe, expect, it } from "vitest";
import { operationIdField } from "../shared/accessTokens";
import { BUILDINGS_MAX, FLOORS_MAX, itemChange } from "../shared/projectItems";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { CHANGE_MESSAGES, CHANGE_URL, changeOutcome, operationIdFor, serverClock, SHARED_NAME_RULES } from "../src/projects/projectChanges.js";
import { readProjectFor } from "../src/projects/projectsClient.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { SAVED, UNSAVED } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { namesPage, seeded, SERVER_TIME, settled, uuid } from "./names-helpers";

// The changes of a shared project's buildings and floors as they are sent (story 2.1; src/projects/projectChanges.js):
// what goes, what each reply means, the server's clock kept beside a wrong one and the rules for names. They are saved by
// the queue (version 6 story 2.3, story 8).

const MINUTE = 60_000;
const nameOf = (value: string) => ({ value, source: "member", ref: "account-1" });
const refused = (code: RefusalCode, more = {}) => ({ status: REFUSALS[code].status, body: refusalBody(code, more) });
const PROJECT = uuid();

/** A page on "Building A" with "Ground floor" and "Level 1". */
function opened() {
  const at = seeded();
  return { ...at, page: namesPage(at.store) };
}
type World = ReturnType<typeof opened>;
const namesIn = ({ store }: World) => store.read().floors.map(({ name }) => name.value);

describe("what is sent", () => {
  it("is the route's input: the page's account, an identifier dated by the server and one change under new identifiers or from the version held", async () => {
    expect(CHANGE_URL).toBe(ROUTES.projectChange.path);
    const { page, building, ground } = opened();
    page.addBuilding("Annexe");
    await settled();
    await page.save(0);
    page.addFloor(building, "Level 2");
    await settled();
    await page.save(1);
    for (const [n, [item, id, name]] of ([["building", building, "Main block"], ["building", building, "East block"], ["floor", ground, "Lobby"]] as const).entries()) {
      page.rename(item, id, name);
      await settled();
      await page.save(2 + n);
    }
    expect(page.sent.map(({ change: { action, item, version, name } }) => [action, item, version, name])).toEqual([
      ["add", "building", undefined, "Annexe"],
      ["add", "floor", undefined, "Level 2"],
      ["rename", "building", 1, "Main block"],
      ["rename", "building", 2, "East block"],
      ["rename", "floor", 1, "Lobby"],
    ]);
    for (const { body } of page.sent) {
      expect(ROUTES.projectChange.input.safeParse(body).success).toBe(true);
      expect(itemChange.safeParse(body.changes[0]).success).toBe(true);
      expect(body).toMatchObject({ projectId: page.contents.id, accountId: "account-1" });
      expect(body.operationId.startsWith("2026-12-28T12:00:0")).toBe(true);
    }
    expect(new Set(page.sent.map(({ body }) => body.operationId)).size).toBe(5);
  });

  it("a rename to the name it has sends nothing", async () => {
    const { page, ground } = opened();
    page.rename("floor", ground, "Ground floor");
    await settled();
    expect(page.sent).toEqual([]);
  });
});

describe("what a reply means", () => {
  it("a refusal before the store looked stops the queue, and nothing is said to be saved or refused of the name", async () => {
    for (const [code, line] of [["not_signed_in", REASONS.signedOut], ["account_changed", REASONS.otherAccount], ["two_step_setup_required", REASONS.twoStep], ["access_changed", REASONS.access], ["project_not_found", REASONS.access]] as const) {
      const { page, building } = opened();
      page.addFloor(building, "Level 2");
      await settled();
      await page.refuse(0, code);
      expect([page.reasons(), page.sent.length], code).toEqual([[line], 1]);
    }
  });

  it("the store's own refusal keeps the name with its reason", async () => {
    for (const [code, line] of [["item_changed", REASONS.changed], ["operation_expired", ""]] as const) {
      const { page, ground } = opened();
      page.rename("floor", ground, "Lobby");
      await settled();
      await page.refuse(0, code, code === "item_changed" ? { current: [] } : {});
      // One too old is looked for in the project, which says whether an earlier sending arrived.
      if (line) expect([page.reasons(), page.sent.length]).toEqual([[line], 1]);
      else expect([page.reasons(), page.readings.length]).toEqual([[REASONS.unanswered], 1]);
    }
  });

  it("no answer, a 5xx, an unknown code or another reply than the declared one: it may have been saved", () => {
    const unanswered = { kind: "unanswered" };
    for (const reply of [NO_ANSWER, refused("internal_error"), { status: 502, body: null }, { status: 200, body: null, bodyUnreadable: true }]) expect(changeOutcome(reply as never)).toEqual(reply === NO_ANSWER ? { ...unanswered, noAnswer: true } : unanswered);
    // An answer, but none that this build can read.
    for (const reply of [{ status: 200, body: {} }, { status: 200, body: null }, { status: 400, body: { error: { code: "made_up" } } }]) expect(changeOutcome(reply as never)).toEqual({ ...unanswered, isUnreadable: true });
    expect(changeOutcome(refused("updating") as never)).toEqual({ kind: "unanswered", reason: REFUSALS.updating.message, again: "updating" });
  });
});

describe("a save whose reply was lost", () => {
  it("is sent again as the very same request, and the next has a new identifier", async () => {
    const world = opened();
    const { page, building } = world;
    page.addFloor(building, "Level 2");
    await settled();
    await page.lose(0, false);
    await page.pass();
    expect(page.sent[1]!.body).toEqual(page.sent[0]!.body);
    await page.save(1);
    page.addFloor(building, "Level 3");
    await settled();
    expect(page.sent[2]!.body.operationId).not.toBe(page.sent[0]!.body.operationId);
  });

  it("with another name typed since: the first request again, then a rename of what it made, never a second addition", async () => {
    for (const second of ["saved", "item_name_taken", "lost"] as const) {
      const world = opened();
      const { page, building } = world;
      const id = page.addFloor(building, "Level 2");
      await settled();
      await page.lose(0);
      page.rename("floor", id, "Lobby");
      await settled();
      await page.pass();
      await page.save(1);
      expect(page.sent[1]!.body).toEqual(page.sent[0]!.body);
      if (second === "lost") await page.lose(2, false);
      else if (second === "saved") await page.save(2);
      else await page.refuse(2, second, { current: [] });
      page.rename("floor", id, "Reception");
      await settled();
      await page.pass();
      await page.save(page.sent.length - 1);
      // One without an answer goes first, and the name typed since after it.
      if (second === "lost") await page.save(page.sent.length - 1);
      expect(page.sent.filter(({ change }) => change.action === "add").map(({ body }) => body.operationId), second).toEqual(Array(2).fill(page.sent[0]!.body.operationId));
      expect(namesIn(world), second).toEqual(["Ground floor", "Level 1", "Reception"]);
    }
  });

  it("no answer again: still kept", async () => {
    const { page, building } = opened();
    page.addFloor(building, "Level 2");
    await settled();
    for (let n = 0; n < 2; n += 1) {
      await page.lose(n, false);
      await page.pass();
      expect(page.header()).toEqual([UNSAVED, 1]);
    }
    await page.save(2);
    expect([page.header(), new Set(page.sent.map(({ body }) => body.operationId)).size]).toEqual([[SAVED, 0], 1]);
  });

  it("sent again and refused before the store looked: possibly saved, never as not saved", async () => {
    for (const code of ["not_signed_in", "two_step_setup_required", "account_changed", "project_not_found", "origin_refused", "https_required"] as const) {
      const { page, ground } = opened();
      page.rename("floor", ground, "Lobby");
      await settled();
      await page.lose(0);
      await page.pass();
      await page.refuse(1, code);
      expect(page.reasons().join(), code).toContain("may have been saved");
      expect(page.reasons().join(), code).not.toContain("not saved:");
    }
  });
});

describe("someone else's name", () => {
  it("is not written over: a rename that had not arrived is refused from the version held, and their name stays", async () => {
    const world = opened();
    const { page, ground, store } = world;
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.lose(0, false);
    page.colleague("floor", ground, "Atrium");
    await page.pass();
    await page.save(1);
    expect([page.reasons(), namesIn(world)[0], page.named(ground), store.read().floors[0]!.version]).toEqual([[REASONS.changed], "Atrium", "Lobby", 2]);
  });

  it("is shown before it can be replaced: an addition found renamed shows their name, and the form that opened before refuses once", async () => {
    const world = opened();
    const { page, building } = world;
    const id = page.addFloor(building, "AAA");
    await settled();
    await page.lose(0);
    page.colleague("floor", id, "Theirs");
    page.clock.now += 25 * 60 * MINUTE;
    await page.pass();
    await page.read();
    const early = { kind: "floor" as const, id, buildingId: building, opened: "AAA" };
    expect([page.named(id), page.form(early, "Mine")]).toEqual(["Theirs", "someone else changed this."]);
    // Their name in other letters is another spelling, which would be written over theirs: only theirs itself is not.
    expect([page.form(early, "THEIRS"), page.form(early, "theirs"), page.form(early, "Theirs")]).toEqual(["someone else changed this.", "someone else changed this.", ""]);
    expect(page.sent).toHaveLength(1);
  });
});

describe("whose reading it is (E01-REQ-61; E04-REQ-08)", () => {
  const session = (accountId: string) => async () => ({ kind: "signedIn", name: "A", accountId, role: "standard", installationName: null }) as never;
  const found = (accountId: string) => ({ kind: "found", project: { id: PROJECT, accountId } }) as never;
  const notFound = { kind: "notFound", message: "" } as never;
  const none = async () => Promise.reject(new Error("The session was read."));

  it("a reading names its account, and a deactivation's refusal too: another's is no reading, and no session is read", async () => {
    const read = (outcome: unknown) => async () => outcome as never;
    expect(await readProjectFor(PROJECT, "account-1", { read: read(found("account-1")), session: none })).toEqual(found("account-1"));
    expect(await readProjectFor(PROJECT, "account-1", { read: read(found("account-2")), session: none })).toEqual({ kind: "failed", otherAccount: true });
    const deactivated = (accountId: string) => ({ kind: "signedOut", message: "", deactivated: true, accountId });
    expect(await readProjectFor(PROJECT, "account-1", { read: read(deactivated("account-1")), session: none })).toEqual(deactivated("account-1"));
    expect(await readProjectFor(PROJECT, "account-1", { read: read(deactivated("account-2")), session: none })).toEqual({ kind: "failed", otherAccount: true });
    expect(await readProjectFor(PROJECT, "account-1", { read: read({ kind: "failed" }), session: none })).toEqual({ kind: "failed" });
  });

  it("\"not found\" names nobody, so the session is read after it: another account's, an ended one's or one that cannot be read is no reading", async () => {
    const order: string[] = [];
    const read = async () => (order.push("project"), notFound);
    const then = (answer: () => Promise<never>) => async () => (order.push("session"), answer());
    expect(await readProjectFor(PROJECT, "account-1", { read, session: then(session("account-1")) })).toEqual(notFound);
    expect(await readProjectFor(PROJECT, "account-1", { read, session: then(session("account-2")) })).toEqual({ kind: "failed", otherAccount: true });
    expect(await readProjectFor(PROJECT, "account-1", { read, session: then(async () => ({ kind: "unknown" }) as never) })).toEqual({ kind: "failed" });
    expect(await readProjectFor(PROJECT, "account-1", { read, session: then(async () => ({ kind: "signedOut", installationName: null }) as never) })).toMatchObject({ kind: "signedOut" });
    expect(order).toEqual(Array.from({ length: 4 }, () => ["project", "session"]).flat());
  });
});

describe("a save without an answer whose identifier is too old to be sent again", () => {
  /** Loses the first save, and lets so long pass that it may not be sent again. */
  async function expired(isMade: boolean, first: (world: World) => string) {
    const world = opened();
    const id = first(world);
    await settled();
    await world.page.lose(0, isMade);
    world.page.clock.now += 25 * 60 * MINUTE;
    await world.page.pass();
    await world.page.read();
    return { ...world, id };
  }

  it("it had been saved: found, and another name is its rename; never a second item", async () => {
    const world = await expired(true, ({ page, building }) => page.addFloor(building, "Level 2"));
    world.page.rename("floor", world.id, "Level 3");
    await settled();
    await world.page.save(1);
    expect([namesIn(world), world.page.sent.length]).toEqual([["Ground floor", "Level 1", "Level 3"], 2]);
  });

  it("it had not been saved: saved now, once, under a new identifier", async () => {
    const world = await expired(false, ({ page, building }) => page.addFloor(building, "Level 2"));
    await world.page.save(1);
    expect([namesIn(world), world.page.sent.length]).toEqual([["Ground floor", "Level 1", "Level 2"], 2]);
    expect(world.page.sent[1]!.body.operationId).not.toBe(world.page.sent[0]!.body.operationId);
  });
});

describe("the server's clock (E01-REQ-35)", () => {
  /** A clock with the computer's two clocks in the test's hands. */
  const clockAt = (date: number) => {
    const at = { date, elapsed: 5_000 };
    return { at, clock: serverClock(SERVER_TIME, { date: () => at.date, elapsed: () => at.elapsed }) };
  };

  it("runs on from the server's time whatever the computer's date is", () => {
    for (const wrong of [-2 * 24 * 60 * MINUTE, 60 * MINUTE, 0]) {
      const { at, clock } = clockAt(Date.parse(SERVER_TIME) + wrong);
      at.date += 10 * MINUTE;
      at.elapsed += 10 * MINUTE;
      expect(clock.now()).toBe(Date.parse(SERVER_TIME) + 10 * MINUTE);
    }
  });

  it("the date set right while the page is open, or the computer asleep: the server is asked, and without an answer the later is taken", async () => {
    for (const [dateBy, elapsedBy] of [[-60 * MINUTE, MINUTE], [3 * 24 * 60 * MINUTE, MINUTE]] as const) {
      const { at, clock } = clockAt(Date.parse(SERVER_TIME) + 60 * MINUTE);
      at.date += dateBy;
      at.elapsed += elapsedBy;
      expect(clock.now()).toBeNull();
      expect(clock.guess()).toBe(Date.parse(SERVER_TIME) + Math.max(dateBy, elapsedBy));
    }
    for (const [readTime, expected] of [[null, "2026-12-28T13:00:00"], ["2026-12-30T08:00:00.000Z", "2026-12-30T08:00:00"]] as const) {
      // The computer's date is set an hour ahead while the page is open.
      const { at, clock } = clockAt(Date.parse(SERVER_TIME));
      const world = seeded();
      const page = namesPage(world.store, { serverClock: clock });
      at.date += 60 * MINUTE;
      page.clock.read = async () => (readTime ? { kind: "found", project: { serverTime: readTime } } : { kind: "failed" });
      page.rename("floor", world.ground, "Lobby");
      await settled();
      expect(page.sent[0]!.body.operationId.slice(0, 19)).toBe(expected);
    }
  });

  it("the server is asked and the session has ended: the request goes by the best time there is, is refused, and the page is told", async () => {
    const { at, clock } = clockAt(Date.parse(SERVER_TIME));
    const world = seeded();
    const page = namesPage(world.store, { serverClock: clock });
    at.date += 60 * MINUTE;
    page.clock.read = async () => ({ kind: "signedOut", message: "Sign in to do this." });
    page.addFloor(world.building, "Level 2");
    await settled();
    expect(page.sent[0]!.body.operationId.slice(0, 19)).toBe("2026-12-28T13:00:00");
    await page.refuse(0, "not_signed_in");
    expect([page.reasons(), page.signedOut, page.sent.length]).toEqual([[REASONS.signedOut], [REFUSALS.not_signed_in.message], 1]);
  });

  it("an identifier has the shared form", () => {
    expect(operationIdField.safeParse(operationIdFor(Date.parse(SERVER_TIME) + 999)).success).toBe(true);
  });
});

describe("the most a project holds", () => {
  it("is what the workspace opens: the greatest number of each opens, one more does not", () => {
    const contents = (buildings: number, floors: number) => {
      const listed = Array.from({ length: buildings }, () => ({ id: uuid(), version: 1, name: nameOf("B") }));
      return { id: PROJECT, name: "Full", items: [], buildings: listed, floors: Array.from({ length: floors }, () => ({ id: uuid(), version: 1, name: nameOf("F"), buildingId: listed[0]!.id })) };
    };
    expect(sharedProjectModel(contents(BUILDINGS_MAX, FLOORS_MAX)).floors).toHaveLength(FLOORS_MAX);
    expect(() => sharedProjectModel(contents(BUILDINGS_MAX + 1, 1))).toThrow();
    expect(() => sharedProjectModel(contents(1, FLOORS_MAX + 1))).toThrow();
  });
});

describe("a name in the form", () => {
  it("is cleaned, measured and compared by the server's rules, each reason after 'not saved:'", () => {
    const { clean, form, refused: said } = SHARED_NAME_RULES as unknown as { clean(name: string): string; refused(reason: string): string; form(editor: object, name: string, project: object, mayHold: () => unknown[]): string };
    const project = { buildings: [{ id: "b", name: "A" }], floors: [{ id: "f", buildingId: "b", name: "Level 2" }] };
    const problem = (name: string) => form({ kind: "floor", id: "f", buildingId: "b", opened: "Level 2" }, name, project, () => []);
    expect(clean(" Level \t 2 ")).toBe("Level 2");
    expect([problem("Level 2"), problem(""), problem("\u200b"), problem("x".repeat(80)), problem("x".repeat(81)), problem("\u{1F3E2}".repeat(80))]).toEqual(["", CHANGE_MESSAGES.empty, CHANGE_MESSAGES.empty, "", CHANGE_MESSAGES.tooLong, ""]);
    const { hidden } = CHANGE_MESSAGES;
    expect(hidden).toBe("Remove the hidden characters from this name.");
    expect([problem("Level\u00002"), problem("Level \ud800"), problem("\u0007"), problem("\u0007".repeat(81))]).toEqual([hidden, hidden, CHANGE_MESSAGES.empty, CHANGE_MESSAGES.tooLong]);
    const added = (name: string) => form({ kind: "floor", buildingId: "b" }, name, project, () => []);
    expect([added("LEVEL\u200b 2"), added("Level 3")]).toEqual([CHANGE_MESSAGES.floorTaken, ""]);
    expect(said(CHANGE_MESSAGES.tooLong)).toBe("not saved: Use 80 characters or fewer.");
  });
});
