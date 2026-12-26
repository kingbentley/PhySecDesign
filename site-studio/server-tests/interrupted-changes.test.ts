import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { RELEASE } from "../shared/release";
import { ROUTES } from "../shared/routes";
import { normalisePassword } from "../shared/setup";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { stepAt, totpAt } from "../server/auth/totp";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { EMAIL_FAILURES_TABLE, PENDING_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { RECOVERY_CODES_TABLE, TWO_STEP_SETUPS_TABLE, TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import { isStopFor } from "../server/objects/versionGuard";
import { rawObjectCall } from "./helpers";
import {
  awayFromStepEnd,
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  get,
  insertMembership,
  jarFrom,
  ORIGIN,
  post,
  projectCreatedBy,
  seedAccount,
  signIn,
  startedByRoutes,
  turnedOnByRoutes,
  until,
  type GateBrowser,
  type Wrap,
} from "./signin-helpers";

// Two releases call one installation, and the stop that follows meets a change (story 12.1, story 1; E01-REQ-01 to 05).
// Each change goes once through its own route on this build, with the real installation object, and the test repeats
// nothing. The object itself is stopped, by its own rule. Only the moment is arranged, so that it is not left to chance:
//
// - before the save: the change's operation is held as it starts, and a call from another release stops the object;
// - after the save: the same, once the operation has saved and before it answers;
// - refused once: the object still runs the earlier release when the change arrives, so the change's own call stops it;
// - refused twice: the same, less than 30 seconds after the object's last stop, so that it refuses and does not stop;
// - refused, then after the save: refused so once, then sent again and stopped once it has saved.
//
// An interruption counts when the object did stop (or refuse) for it. What was saved is read from the activity log, which
// has one entry for each time a change was made, and from the change's own rows.
//
// Seven changes are met many times at each moment. Nine more, whose own test files lose no reply, are met once each after
// the save.

const OTHER_RELEASE = `${RELEASE}0`;
const NEW_PASSWORD = "a brand new long password";

type Moment = "before the save" | "after the save" | "refused once" | "refused twice" | "refused, then after the save";
const RUNS: Record<Moment, number> = {
  "before the save": 10,
  "after the save": 10,
  "refused once": 2,
  "refused twice": 2,
  "refused, then after the save": 2,
};
/** What is true at each moment: the reply's code ("ok" for a success), how often the change was made, and the calls sent. */
const TRUE_REPLY: Record<Moment, { code: string; made: number; calls: number }> = {
  "before the save": { code: "may_have_been_saved", made: 0, calls: 1 },
  "after the save": { code: "may_have_been_saved", made: 1, calls: 1 },
  "refused once": { code: "ok", made: 1, calls: 2 },
  "refused twice": { code: "updating", made: 0, calls: 2 },
  "refused, then after the save": { code: "may_have_been_saved", made: 1, calls: 2 },
};

interface World {
  admin: GateBrowser;
  /** Stops the object while `operation` is called by `send`, at `moment`; answers the reply and what was seen. */
  interrupted(operation: string, moment: Moment, send: () => Promise<Response>): Promise<{ code: string; calls: number; stopped: boolean; reply: Response }>;
  inObject<T>(work: (sql: SqlStorage, instance: Installation) => T): Promise<T>;
}

async function worldOf(name: string): Promise<World> {
  /** What to arrange as each sending of `operation` arrives, in order. */
  let arriving: { operation: string; arrange: (() => Promise<void>)[] } = { operation: "", arrange: [] };
  const wrap: Wrap = async (operation, _init, send) => {
    if (arriving.operation === operation) await arriving.arrange.shift()?.();
    return send();
  };
  const admin = await gateAdministrator(`interrupted:${name}`, wrap);
  const { id } = admin.installed.stub;
  // A stub is broken by a stop, so each use takes a fresh one.
  Object.defineProperty(admin.installed, "stub", { get: () => env.INSTALLATION.get(id) });
  const inObject = <T>(work: (sql: SqlStorage, instance: Installation) => T) =>
    runInDurableObject(admin.installed.stub, (instance: Installation, state) => work(state.storage.sql, instance));
  const lastStop = (at: number | null) => inObject((sql) => void sql.exec("UPDATE _meta SET last_stop_at = ? WHERE id = 1", at));

  async function interrupted(operation: string, moment: Moment, send: () => Promise<Response>) {
    await lastStop(null);
    const seen = { reached: false };
    /** The object runs another release, and stopped at `stoppedAt`. */
    const otherRelease = (stoppedAt: number | null) => async () => {
      await lastStop(stoppedAt);
      await inObject((_sql, instance) => void Object.assign(instance, { release: OTHER_RELEASE }));
    };
    /** The object, on this release, holds the operation as it starts or, when it `saves`, once it has saved. */
    const held = (saves: boolean) => async () => {
      await lastStop(null);
      await inObject((_sql, instance) => {
        Object.assign(instance, { release: RELEASE });
        const op = instance.ops.get(operation)!;
        instance.ops.set(operation, {
          run: async (input) => {
            try {
              return saves ? await op.run(input) : null;
            } finally {
              seen.reached = true;
              // Longer than any run: the stop ends it.
              await new Promise((resolve) => setTimeout(resolve, 60_000));
            }
          },
        });
      });
    };
    const arrangements: Record<Moment, (() => Promise<void>)[]> = {
      "before the save": [held(false)],
      "after the save": [held(true)],
      "refused once": [otherRelease(null)],
      "refused twice": [otherRelease(Date.now())],
      "refused, then after the save": [otherRelease(Date.now()), held(true)],
    };
    arriving = { operation, arrange: arrangements[moment] };
    const startId = await inObject((_sql, instance) => instance.startId);
    admin.installed.calls.clear();
    const sent = send();
    if (moment !== "refused once" && moment !== "refused twice") {
      await until(() => seen.reached, `${operation} to be held`);
      const error = await rawObjectCall(admin.installed.stub, "status", OTHER_RELEASE).then(
        () => null,
        (thrown: unknown) => thrown,
      );
      // The same stop reaches both callers. It names the other release, so only that one knows it was not accepted.
      expect([isStopFor(error, OTHER_RELEASE), isStopFor(error, RELEASE)]).toEqual([true, false]);
    }
    const reply = await sent;
    const calls = admin.installed.calls.get(operation) ?? 0;
    const restarted = (await inObject((_sql, instance) => instance.startId)) !== startId;
    // Refused without a stop, the object still runs the other release: put it back.
    await inObject((_sql, instance) => void Object.assign(instance, { release: RELEASE }));
    const code = reply.status === 200 ? "ok" : ((await reply.clone().json()) as { error: { code: string } }).error.code;
    return { code, calls, stopped: restarted === (moment !== "refused twice"), reply };
  }
  return { admin, interrupted, inObject };
}

/** How many times the activity log says a change of `kind` was made. */
const entries = (world: World, kind: string) => world.inObject((sql) => Number(sql.exec("SELECT COUNT(*) AS n FROM activity_log WHERE kind = ?", kind).one().n));
const countOf = (world: World, table: string, where: string, ...values: SqlStorageValue[]) =>
  world.inObject((sql) => Number(sql.exec(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...values).one().n));

let hash: PasswordHash;
beforeAll(async () => {
  hash = await hashPassword(normalisePassword(GATE_PASSWORD));
});

interface Change {
  title: string;
  operation: string;
  /** The activity log's kind for it. */
  kind: string;
  /** Makes ready what run `n` changes; answers the request to send and the rows that show the change. */
  ready(world: World, n: number): Promise<{ send: () => Promise<Response>; rows: () => Promise<number> }>;
}

/** A standard account of run `n`'s own, never signed in. */
async function person(world: World, n: number): Promise<{ id: string; email: string }> {
  const email = `person-${n}@acme.test`;
  return { id: await seedAccount(world.admin.installed.stub, { email, name: "Pat Person", hash }), email };
}

async function projectOf(world: World): Promise<string> {
  const id = await world.inObject((sql) => sql.exec<{ id: string }>(`SELECT id FROM ${PROJECTS_TABLE} LIMIT 1`).toArray()[0]?.id);
  return id ?? projectCreatedBy(world.admin);
}

async function secretOf(world: World, path: string, body: object): Promise<string> {
  const response = await post(world.admin.installed.env, path, { accountId: world.admin.accountId, ...body }, { cookies: world.admin.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

const asAdmin = (world: World, path: string, body: object) => () =>
  post(world.admin.installed.env, path, { accountId: world.admin.accountId, ...body }, { cookies: world.admin.cookies });

const CHANGES: Change[] = [
  {
    title: "creating a project",
    operation: "createProject",
    kind: "project_created",
    ready: async (world, n) => ({
      send: asAdmin(world, ROUTES.projectCreate.path, { name: `Project ${n}`, scopeName: "Initial design" }),
      rows: () => countOf(world, PROJECTS_TABLE, "name = ?", `Project ${n}`),
    }),
  },
  {
    title: "inviting a person",
    operation: "createInvitation",
    kind: "invitation_issued",
    ready: async (world, n) => ({
      send: asAdmin(world, ROUTES.invite.path, { email: `invited-${n}@acme.test`, name: "Robin New", role: "standard" }),
      rows: () => countOf(world, INVITATIONS_TABLE, "email = ?", `invited-${n}@acme.test`),
    }),
  },
  {
    title: "adding a member",
    operation: "addProjectMember",
    kind: "member_added",
    ready: async (world, n) => {
      const [projectId, { id }] = [await projectOf(world), await person(world, n)];
      return {
        send: asAdmin(world, ROUTES.projectMemberAdd.path, { projectId, memberId: id, role: "editor" }),
        rows: () => countOf(world, PROJECT_MEMBERS_TABLE, "account_id = ? AND role = 'editor' AND version = 1", id),
      };
    },
  },
  {
    title: "changing a role",
    operation: "changeProjectMemberRole",
    kind: "member_role_changed",
    ready: async (world, n) => {
      const [projectId, { id }] = [await projectOf(world), await person(world, n)];
      await insertMembership(world.admin.installed, { projectId, accountId: id, role: "viewer" });
      return {
        send: asAdmin(world, ROUTES.projectMemberRole.path, { projectId, memberId: id, role: "editor", version: 1 }),
        rows: () => countOf(world, PROJECT_MEMBERS_TABLE, "account_id = ? AND role = 'editor' AND version = 2", id),
      };
    },
  },
  {
    title: "resetting a password",
    operation: "useResetLink",
    kind: "password_reset",
    ready: async (world, n) => {
      const { id } = await person(world, n);
      const secret = await secretOf(world, ROUTES.accountResetLink.path, { userId: id });
      return {
        send: () => post(world.admin.installed.env, ROUTES.resetLinkUse.path, { secret, password: NEW_PASSWORD }),
        rows: async () => {
          const used = await countOf(world, PASSWORD_RESETS_TABLE, "account_id = ? AND used_at IS NOT NULL", id);
          expect(await countOf(world, USERS_TABLE, "id = ? AND password_hash <> ?", id, hash.hash)).toBe(used);
          return used;
        },
      };
    },
  },
  {
    title: "signing in",
    operation: "completeSignIn",
    kind: "signed_in",
    ready: async (world, n) => {
      const { id, email } = await person(world, n);
      return {
        send: () => signIn(world.admin.installed.env, email, GATE_PASSWORD),
        rows: () => countOf(world, SESSIONS_TABLE, "user_id = ?", id),
      };
    },
  },
  {
    title: "accepting an invitation",
    operation: "acceptInvitation",
    kind: "invitation_accepted",
    ready: async (world, n) => {
      const email = `accepting-${n}@acme.test`;
      const secret = await secretOf(world, ROUTES.invite.path, { email, name: "Robin New", role: "standard" });
      return {
        send: () => post(world.admin.installed.env, ROUTES.acceptInvite.path, { secret, name: "Robin New", password: NEW_PASSWORD }),
        rows: () => countOf(world, USERS_TABLE, "email = ?", email),
      };
    },
  },
];

describe("a stop between two releases", { timeout: 300_000 }, () => {
  for (const { title, operation, kind, ready } of CHANGES) {
    it(`meets ${title}: made at most once, exactly once when saved before the stop, and each reply is true`, async () => {
      const world = await worldOf(operation);
      const counted: Record<string, number> = {};
      let n = 0;
      for (const [moment, runs] of Object.entries(RUNS) as [Moment, number][]) {
        for (let run = 0; run < runs; run += 1) {
          n += 1;
          const { send, rows } = await ready(world, n);
          const before = await entries(world, kind);
          const { code, calls, stopped, reply } = await world.interrupted(operation, moment, send);
          const made = (await entries(world, kind)) - before;
          expect({ code, made, calls }, `${title}, ${moment}, run ${run + 1}`).toEqual(TRUE_REPLY[moment]);
          expect(await rows(), `${title}, ${moment}: its rows`).toBe(made);
          if (code !== "ok") expect(reply.headers.getSetCookie(), "a cookie with no sign-in told").toEqual([]);
          if (stopped) counted[moment] = (counted[moment] ?? 0) + 1;
        }
      }
      expect(counted, "every run was interrupted").toEqual(RUNS);
      expect(counted["before the save"]! + counted["after the save"]!).toBeGreaterThanOrEqual(20);
      console.log(JSON.stringify({ evidence: "E01-REQ-01 to 04", change: title, interruptions: counted }));
    });
  }
});

describe("a stop after the save, for nine more changes (E01-REQ-02)", { timeout: 300_000 }, () => {
  /** What a run needs: the request, the activity log's kind and entries for one such change, and its own rows. */
  interface Once {
    send: () => Promise<Response>;
    /** Null for a change the log does not list. */
    entry: [kind: string, times: number] | null;
    /** Fails unless the change's own rows show it made, once. */
    made: () => Promise<void>;
  }
  const byAdmin = (world: World, path: string, body: object, cookies = world.admin.cookies) => () => post(world.admin.installed.env, path, body, { cookies });
  const turnedOn = (world: World) => turnedOnByRoutes(world.admin.installed.env, world.admin.cookies, GATE_PASSWORD);
  const codeHashes = (world: World) =>
    world.inObject((sql) => sql.exec<{ code_hash: string }>(`SELECT code_hash FROM ${RECOVERY_CODES_TABLE}`).toArray().map((row) => row.code_hash));
  /** A group's save from its first version, which goes up by one each time the group is saved. */
  const save = (group: "installation" | "signIn" | "maps" | "agentAccess", path: string, values: object, entry: Once["entry"]) => async (world: World): Promise<Once> => ({
    send: asAdmin(world, path, { version: 1, ...values }),
    entry,
    made: async () => {
      const read = await get(world.admin.installed.env, ROUTES.settings.path, { cookies: world.admin.cookies });
      expect(((await read.json()) as Record<string, { version: number }>)[group]!.version).toBe(2);
    },
  });

  const ONCE: Record<string, (world: World) => Promise<Once>> = {
    secondStep: async (world) => {
      const on = await turnedOn(world);
      // From another browser, so that the administrator's own session stays.
      const pending = await signIn(world.admin.installed.env, world.admin.email, GATE_PASSWORD);
      expect(pending.status).toBe(200);
      const code = await on.codes.next();
      const before = await countOf(world, SESSIONS_TABLE, "1 = 1");
      return {
        send: byAdmin(world, ROUTES.secondStep.path, { method: "code", code }, jarFrom(pending)),
        entry: ["signed_in", 1],
        made: async () => {
          expect(await countOf(world, SESSIONS_TABLE, "1 = 1")).toBe(before + 1);
          expect(await countOf(world, PENDING_TABLE, "1 = 1"), "the pending sign-in is used").toBe(0);
        },
      };
    },
    startTwoStep: async (world) => ({
      send: byAdmin(world, ROUTES.twoStepStart.path, { accountId: world.admin.accountId, password: GATE_PASSWORD }),
      entry: null,
      made: async () => expect(await countOf(world, TWO_STEP_SETUPS_TABLE, "account_id = ?", world.admin.accountId)).toBe(1),
    }),
    confirmTwoStep: async (world) => {
      const started = await startedByRoutes(world.admin.installed.env, world.admin.cookies, GATE_PASSWORD);
      await awayFromStepEnd();
      const code = await totpAt(started.secret, stepAt(Date.now()));
      return {
        send: byAdmin(world, ROUTES.twoStepConfirm.path, { accountId: world.admin.accountId, setupId: started.setupId, code }),
        entry: ["two_step_on", 1],
        made: async () => {
          expect(await countOf(world, TWO_STEP_TABLE, "account_id = ?", world.admin.accountId)).toBe(1);
          expect(await codeHashes(world)).toHaveLength(10);
        },
      };
    },
    turnOffTwoStep: async (world) => {
      const on = await turnedOn(world);
      return {
        send: byAdmin(world, ROUTES.twoStepTurnOff.path, { accountId: world.admin.accountId, password: GATE_PASSWORD }, on.cookies),
        entry: ["two_step_off", 1],
        made: async () => expect([await countOf(world, TWO_STEP_TABLE, "1 = 1"), await codeHashes(world)]).toEqual([0, []]),
      };
    },
    renewRecoveryCodes: async (world) => {
      const on = await turnedOn(world);
      const old = await codeHashes(world);
      const code = await on.codes.next();
      return {
        send: byAdmin(world, ROUTES.twoStepRecoveryCodes.path, { accountId: world.admin.accountId, password: GATE_PASSWORD, code }, on.cookies),
        entry: ["recovery_codes_renewed", 1],
        made: async () => {
          const now = await codeHashes(world);
          expect([now.length, now.filter((codeHash) => old.includes(codeHash))]).toEqual([10, []]);
        },
      };
    },
    settingsInstallation: save("installation", ROUTES.settingsInstallation.path, { installationName: "Acme Surveys", publicAddress: ORIGIN }, ["setting_changed", 1]),
    settingsSignIn: save("signIn", ROUTES.settingsSignIn.path, { sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true }, ["setting_changed", 3]),
    settingsMaps: save("maps", ROUTES.settingsMaps.path, { googleMapsKey: `made-up-${crypto.randomUUID()}` }, ["setting_secret_changed", 1]),
    settingsAgentAccess: save("agentAccess", ROUTES.settingsAgentAccess.path, { enabled: true, maxDays: 30 }, ["setting_changed", 2]),
  };

  for (const [operation, ready] of Object.entries(ONCE)) {
    it(`${operation}: may have been saved, one call, and made once`, async () => {
      const world = await worldOf(`once-${operation}`);
      const { send, entry, made } = await ready(world);
      const before = entry === null ? 0 : await entries(world, entry[0]);
      const { code, calls, stopped, reply } = await world.interrupted(operation, "after the save", send);
      expect({ code, calls, stopped }).toEqual({ code: "may_have_been_saved", calls: 1, stopped: true });
      expect(reply.headers.getSetCookie()).toEqual([]);
      if (entry !== null) expect((await entries(world, entry[0])) - before).toBe(entry[1]);
      await made();
    });
  }
});

describe("a stop at a step that cannot make the change (E01-REQ-05)", { timeout: 120_000 }, () => {
  it("counting a sign-in's attempt: updating, counted once, not sent again, no session", async () => {
    const world = await worldOf("step-count");
    const { id, email } = await person(world, 1);
    const { code, calls } = await world.interrupted("signInAttempt", "after the save", () => signIn(world.admin.installed.env, email, GATE_PASSWORD));
    expect({ code, calls }).toEqual({ code: "updating", calls: 1 });
    expect(world.admin.installed.calls.get("completeSignIn")).toBeUndefined();
    expect(await world.inObject((sql) => sql.exec(`SELECT failures FROM ${EMAIL_FAILURES_TABLE}`).toArray())).toEqual([{ failures: 1 }]);
    expect(await countOf(world, SESSIONS_TABLE, "user_id = ?", id)).toBe(0);
  });

  it("ending an attempt whose password was wrong: updating, counted once, not sent again, the password as it was", async () => {
    const world = await worldOf("step-wrong");
    const sam = await gateAccountOn(world.admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const { code, calls } = await world.interrupted("changePassword", "after the save", () =>
      post(world.admin.installed.env, ROUTES.accountPassword.path, { accountId: sam.accountId, currentPassword: "not the password at all", newPassword: NEW_PASSWORD }, { cookies: sam.cookies }),
    );
    expect({ code, calls }).toEqual({ code: "updating", calls: 1 });
    expect(await world.inObject((sql) => sql.exec(`SELECT failures FROM ${EMAIL_FAILURES_TABLE}`).toArray())).toEqual([{ failures: 1 }]);
    expect((await signIn(world.admin.installed.env, sam.email, GATE_PASSWORD)).status).toBe(200);
  });
});
