import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { REFUSALS } from "../shared/refusal";
import { RELEASE } from "../shared/release";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { rawObjectCall } from "./helpers";
import { until } from "./signin-helpers";
import { callObject } from "../server/objects/call";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { OPERATIONS, operationKind, type OperationKind } from "../server/objects/operations";
import { isStopFor, isVersionStop, versionStopReason } from "../server/objects/versionGuard";

// The rule of the object-call helper (story 12.1, story 1; AD-20): what is sent again and what is answered when the object
// stops or gives no answer. A stop is safe to repeat after only when its reason names this very caller's release; what
// follows any other failure depends on what the operation is (operations.ts).

function fakeNamespace(answer: (attempt: number) => Promise<Response>) {
  let calls = 0;
  const namespace = {
    get: () => ({
      fetch: async () => {
        calls += 1;
        return answer(calls);
      },
    }),
  } as unknown as DurableObjectNamespace;
  return { namespace, calls: () => calls };
}

const id = {} as DurableObjectId;
const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
const OTHER = "0.0.0-another-release";
const stop = (own: string, caller: string) => Object.assign(new Error(versionStopReason(own, caller)), { durableObjectReset: true });
/** A stop this call caused: the object ran another release and never accepted it. */
const ownStop = () => stop(OTHER, RELEASE);
/** A stop another release's call caused, while the object may have been serving this one. */
const otherStop = () => stop(RELEASE, OTHER);
const failure = () => new Error("something else");
const updatingReply = () => Response.json({ error: { code: "updating", message: "x" } }, { status: 503 });

type Sending = (() => Error) | (() => Response);
/** A namespace whose calls fail or answer as listed, in order. */
const inOrder = (...sendings: Sending[]) =>
  fakeNamespace(async (attempt) => {
    const next = sendings[attempt - 1];
    if (!next) throw new Error(`An unexpected call ${attempt}.`);
    const result = next();
    if (result instanceof Error) throw result;
    return result;
  });

const answered = () => Response.json({ value: "done" });
const DONE = { ok: true, value: "done" };
const UPDATING = { ok: false, status: 503, body: { error: { code: "updating", message: REFUSALS.updating.message } } };
const UNKNOWN = {
  ok: false,
  status: 500,
  cause: expect.any(String),
  body: { error: { code: "may_have_been_saved", message: "The server stopped before it could answer, so this may have been saved. Check before you try again." } },
};

describe("telling whose call a stop was for", () => {
  it("knows a stop by its reason's caller, compared whole", () => {
    const error = stop("0.0.1", "0.0.10");
    expect([isStopFor(error, "0.0.10"), isStopFor(error, "0.0.1"), isStopFor(error, "0.0")]).toEqual([true, false, false]);
    expect([isStopFor(stop("0.0.10", "0.0.1"), "0.0.1"), isStopFor(stop("0.0.10", "0.0.1"), "0.0.10")]).toEqual([true, false]);
    expect(isStopFor(bareReset(), RELEASE)).toBe(false);
    expect(isStopFor(error.message, "0.0.10"), "not an error").toBe(false);
    // The broader test treats every one as a possible stop.
    expect([isVersionStop(bareReset()), isVersionStop(error), isVersionStop(failure())]).toEqual([true, true, false]);
  });

  it("a real stop gives the caller that caused it and the call it was serving the same reason", async () => {
    const id = env.INSTALLATION.idFromName("call-retry-real-stop");
    let served = false;
    await runInDurableObject(env.INSTALLATION.get(id), (instance: ObjectBase) => {
      instance.ops.set("slow", {
        run: async () => {
          served = true;
          await new Promise((resolve) => setTimeout(resolve, 30_000));
        },
      });
    });
    const thrownBy = (call: Promise<Response>) => call.then(() => null, (error: unknown) => error);
    const accepted = thrownBy(rawObjectCall(env.INSTALLATION.get(id), "slow", RELEASE));
    await until(() => served, "the call to be served");
    const caused = await thrownBy(rawObjectCall(env.INSTALLATION.get(id), "setupState", OTHER));
    expect([isStopFor(caused, OTHER), isStopFor(caused, RELEASE)]).toEqual([true, false]);
    const ended = await accepted;
    expect([isVersionStop(ended), isStopFor(ended, OTHER), isStopFor(ended, RELEASE)]).toEqual([true, true, false]);
  });
});

describe("what each kind of operation does after a failure", () => {
  const OF_KIND = { read: "setupState", repeatable: "endSession", change: "createProject", step: "setupAttempt", identified: "changeItems" } as const;
  type Kind = keyof typeof OF_KIND;
  const ALL = Object.keys(OF_KIND) as Kind[];

  /** The sendings, what is answered, for these kinds. As many calls are made as sendings are listed. */
  const cases: [string, Sending[], Kind[], unknown][] = [
    ["refused, then answered", [updatingReply, answered], ALL, DONE],
    ["stopped by this call, then answered", [ownStop, answered], ALL, DONE],
    ["refused twice", [updatingReply, updatingReply], ALL, UPDATING],
    ["stopped by this call, then refused", [ownStop, updatingReply], ALL, UPDATING],
    ["stopped by this call twice", [ownStop, ownStop], ALL, UPDATING],
    // Not known, whether or not a reason is given.
    ...[otherStop, bareReset].flatMap((unknown): [string, Sending[], Kind[], unknown][] => {
      const by = unknown === otherStop ? "by another's call" : "with no reason";
      return [
        [`stopped ${by}`, [unknown], ["change"], UNKNOWN],
        [`stopped ${by}`, [unknown], ["step"], UPDATING],
        [`stopped ${by}, then answered`, [unknown, answered], ["read", "repeatable", "identified"], DONE],
        [`stopped ${by} twice`, [unknown, unknown], ["read", "identified"], UPDATING],
        [`stopped ${by} twice`, [unknown, unknown], ["repeatable"], UNKNOWN],
        [`stopped ${by}, then refused`, [unknown, updatingReply], ["read", "identified"], UPDATING],
        [`stopped ${by}, then refused`, [unknown, updatingReply], ["repeatable"], UNKNOWN],
        // The first sending was refused, so only the second may have been saved.
        [`refused, then stopped ${by}`, [updatingReply, unknown], ["change", "repeatable"], UNKNOWN],
        [`refused, then stopped ${by}`, [updatingReply, unknown], ["read", "step", "identified"], UPDATING],
        [`stopped by this call, then ${by}`, [ownStop, unknown], ["change", "repeatable"], UNKNOWN],
      ];
    }),
    ["failed without an answer", [failure], ["change", "repeatable"], UNKNOWN],
    ["refused, then failed without an answer", [updatingReply, failure], ["change", "repeatable"], UNKNOWN],
    ["answered with no known refusal", [() => Response.json({ error: { code: "no_such_code" } }, { status: 503 })], ["change", "repeatable"], UNKNOWN],
    ["answered with half a reply", [() => new Response('{"value":')], ["change", "repeatable"], UNKNOWN],
    // The second refusal is about the object, and says nothing of the first sending.
    ["stopped, then the data's format refused", [bareReset, () => Response.json({ error: { code: "update_not_completed", message: "x" } }, { status: 503 })], ["repeatable"], UNKNOWN],
    // One about the change itself is the object's answer to it, and is passed on.
    [
      "stopped, then refused for what was asked",
      [bareReset, () => Response.json({ error: { code: "not_found", message: "x" } }, { status: 404 })],
      ["repeatable"],
      { ok: false, status: 404, body: { error: { code: "not_found", message: "x" } } },
    ],
  ];
  for (const [title, sendings, kinds, expected] of cases) {
    it(`${title} (${kinds.join(", ")})`, async () => {
      for (const kind of kinds) {
        expect(operationKind(OF_KIND[kind]), kind).toBe(kind);
        const fake = inOrder(...sendings);
        expect(await callObject(fake.namespace, id, OF_KIND[kind], {}), kind).toEqual(expected);
        expect(fake.calls(), `${kind}: calls`).toBe(sendings.length);
      }
    });
  }

  it("a failure that is no stop reaches the caller of a read, a step and an identified change, after one call", async () => {
    for (const kind of ["read", "step", "identified"] as const) {
      const fake = inOrder(failure);
      await expect(callObject(fake.namespace, id, OF_KIND[kind], {}), kind).rejects.toThrow("something else");
      expect(fake.calls(), kind).toBe(1);
    }
  });

  it("the end of an attempt whose password was wrong is a step", async () => {
    for (const unknown of [otherStop, bareReset]) {
      const fake = inOrder(unknown);
      expect(await callObject(fake.namespace, id, "changePassword", {}, { wrongPassword: true })).toEqual(UPDATING);
      expect(fake.calls()).toBe(1);
    }
    const right = inOrder(bareReset);
    expect(await callObject(right.namespace, id, "changePassword", {}, { wrongPassword: false })).toEqual(UNKNOWN);
  });
});

describe("every operation is declared", () => {
  it("each operation of both objects, and nothing else", async () => {
    const names = async (stub: DurableObjectStub) => runInDurableObject(stub as never, (instance: ObjectBase) => [...instance.ops.keys()]);
    const served = [
      ...(await names(env.INSTALLATION.get(env.INSTALLATION.idFromName("call-retry-declared")))),
      ...(await names(env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("call-retry-declared")))),
    ];
    // The acceptance seed's operation exists only in an acceptance build.
    expect([...served, "activitySeed"].sort()).toEqual(Object.keys(OPERATIONS).sort());
  });

  // The declarations by what they are, written out, so that changing one is a decision seen in a review.
  it("each that is not a plain change or read, by name", () => {
    const named = (kind: OperationKind) => Object.keys(OPERATIONS).filter((name) => operationKind(name) === kind).sort();
    expect(named("repeatable")).toEqual(["endSession", "recordProjectActivity", "recordUse"]);
    expect(named("step")).toEqual(["accountCheck", "adminRecoveryAttempt", "admitToken", "discardPending", "setupAttempt", "signInAttempt"]);
    expect(named("sending")).toEqual(["emailInvitation", "settingsEmailTest"]);
    expect(named("identified")).toEqual(["changeItems"]);
    expect(named("read")).toEqual([
      "accessTokens", "accountDetail", "accountProfile", "accountSessions", "activityRead", "adminRecoveryInfo", "admit", "deploymentKeyState",
      "invitationInfo", "listAccounts", "listAllProjects", "listProjects", "mapsGoogleKey", "projectMembers", "projectRecord", "readNews", "readProject", "resetLinkInfo",
      "sessionInfo", "settingsRead", "setupState", "status", "twoStepState",
    ]);
  });

  it("each use of callObject in the server names a declared operation, and one that sends says what a stop answers", () => {
    const texts = import.meta.glob("../server/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    let uses = 0;
    let sendings = 0;
    for (const [path, text] of Object.entries(texts)) {
      // Each use, up to the next one.
      const parts = text.split(/\bcallObject(?=[<(])/).slice(1);
      for (const part of parts) {
        if (path.endsWith("objects/call.ts")) continue;
        uses += 1;
        const operation = /^[^"]*?\(\s*[\w.]+,\s*[\w.]+,\s*"(\w+)"/.exec(part)?.[1];
        expect(operation, `${path}: callObject${part.slice(0, 80)}`).toBeDefined();
        if (operationKind(operation!) !== "sending") continue;
        sendings += 1;
        expect(part, operation).toContain("stopped: {");
      }
    }
    expect(uses).toBeGreaterThan(70);
    expect(sendings).toBe(2);
  });

  it("one that is not declared is not sent", async () => {
    const fake = inOrder(answered);
    await expect(callObject(fake.namespace, id, "eraseEverything", {})).rejects.toThrow("not declared");
    expect(fake.calls()).toBe(0);
  });
});

// SCRUM-286: the second sending follows after a short wait, so that whatever stopped the first has a moment to end.
describe("the wait before the second sending", () => {
  async function eventsOf(operation: string, ...sendings: Sending[]) {
    const events: string[] = [];
    const fake = inOrder(...sendings.map((sending) => (() => (events.push("sent"), sending())) as Sending));
    const pause = async () => void events.push("waited");
    await callObject(fake.namespace, id, operation, {}, { pause }).catch(() => events.push("threw"));
    return events;
  }

  it("comes between the two sendings, and only there", async () => {
    expect(await eventsOf("setupState", updatingReply, answered)).toEqual(["sent", "waited", "sent"]);
    expect(await eventsOf("setupState", ownStop, answered)).toEqual(["sent", "waited", "sent"]);
    expect(await eventsOf("setupState", bareReset, answered)).toEqual(["sent", "waited", "sent"]);
    expect(await eventsOf("endSession", otherStop, answered)).toEqual(["sent", "waited", "sent"]);
    // Twice refused: no wait after the last.
    expect(await eventsOf("setupState", updatingReply, updatingReply)).toEqual(["sent", "waited", "sent"]);
  });

  it("is awaited: the second sending does not go before the wait has ended", async () => {
    let end!: () => void;
    const paused = new Promise<void>((resolve) => (end = resolve));
    let waiting = false;
    const fake = inOrder(updatingReply, answered);
    const call = callObject(fake.namespace, id, "setupState", {}, { pause: () => ((waiting = true), paused) });
    await until(() => waiting, "the wait to begin");
    // A moment in which a sending that did not wait would go.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fake.calls()).toBe(1);
    end();
    expect(await call).toEqual(DONE);
    expect(fake.calls()).toBe(2);
  });

  it("is not made where the call is not sent again", async () => {
    expect(await eventsOf("setupState", answered)).toEqual(["sent"]);
    expect(await eventsOf("createProject", otherStop)).toEqual(["sent"]);
    expect(await eventsOf("setupAttempt", bareReset)).toEqual(["sent"]);
    expect(await eventsOf("setupState", failure)).toEqual(["sent", "threw"]);
  });

  it("is about a tenth of a second, with a little chance added", async () => {
    const timer = vi.spyOn(globalThis, "setTimeout");
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0).mockReturnValueOnce(0.999);
    try {
      for (let call = 0; call < 2; call += 1) await callObject(inOrder(updatingReply, answered).namespace, id, "setupState");
      expect(timer.mock.calls.map(([, ms]) => Math.floor(ms!))).toEqual([100, 149]);
    } finally {
      random.mockRestore();
      timer.mockRestore();
    }
  });
});

// A call that sends a message (story 1.17, spec 2; D-4): the object may have written and sent before it
// stopped, so a stop is answered with the value the caller gave and the call is never sent again.
describe("a call that sends (the stopped option)", () => {
  const stopped = { outcome: "unconfirmed" };

  it("answers the caller's value after a stop, shown or bare, and calls once", async () => {
    for (const stop of [ownStop, otherStop, bareReset]) {
      const fake = fakeNamespace(async () => {
        throw stop();
      });
      expect(await callObject(fake.namespace, id, "settingsEmailTest", {}, { stopped })).toEqual({ ok: true, value: stopped });
      expect(fake.calls()).toBe(1);
    }
  });

  it("is still repeated after an updating refusal, since nothing ran, and a stop then is answered too", async () => {
    const updating = updatingReply;
    const once = fakeNamespace(async (attempt) => (attempt === 1 ? updating() : Response.json({ value: { outcome: "accepted" } })));
    expect(await callObject(once.namespace, id, "settingsEmailTest", {}, { stopped })).toEqual({ ok: true, value: { outcome: "accepted" } });
    expect(once.calls()).toBe(2);
    const twice = fakeNamespace(async () => updating());
    expect(await callObject(twice.namespace, id, "settingsEmailTest", {}, { stopped })).toMatchObject({ ok: false, status: 503, body: { error: { code: "updating" } } });
    expect(twice.calls()).toBe(2);
    const thenStopped = fakeNamespace(async (attempt) => {
      if (attempt === 1) return updating();
      throw otherStop();
    });
    expect(await callObject(thenStopped.namespace, id, "settingsEmailTest", {}, { stopped })).toEqual({ ok: true, value: stopped });
    expect(thenStopped.calls()).toBe(2);
  });

  it("passes a refusal through, and throws any other error, after one call", async () => {
    const refused = fakeNamespace(async () => Response.json({ error: { code: "email_off", message: "x" } }, { status: 409 }));
    expect(await callObject(refused.namespace, id, "settingsEmailTest", {}, { stopped })).toMatchObject({ ok: false, status: 409, body: { error: { code: "email_off" } } });
    expect(refused.calls()).toBe(1);
    const broken = fakeNamespace(async () => {
      throw new Error("something else");
    });
    await expect(callObject(broken.namespace, id, "settingsEmailTest", {}, { stopped })).rejects.toThrow("something else");
    expect(broken.calls()).toBe(1);
  });
});

describe("the read routes", () => {
  it("send their object call again after a bare reset, because they only read", async () => {
    for (const [path, value] of [
      ["/api/v1/setup/state", { state: "open" }],
      ["/api/v1/status", { dataFormat: 1, createdAt: "2026-11-20T12:00:00.000Z" }],
    ] as const) {
      const fake = fakeNamespace(async (attempt) => {
        if (attempt === 1) throw bareReset();
        return Response.json({ value });
      });
      const target = { ...env, INSTALLATION: { ...fake.namespace, idFromName: () => id } } as unknown as Env;
      const response = await handleRequest(new Request("https://survey.acme.test" + path), target);
      expect(response.status, path).toBe(200);
      expect(fake.calls(), path).toBe(2);
    }
  });
});
