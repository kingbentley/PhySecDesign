import { env, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker, { Clock } from "../deploy/probe/clock";
import { hashPassword } from "../server/auth/password";
import { INSTALLATION_NAME, type Env } from "../server/env";

// The clock probe (story 1.18, D-21; deploy/probe/clock.ts), which no host configuration of the tests
// binds: its object is made on the state of an object they have. The hash is replaced by one that ends later
// by a known time, so that the answer shows what was measured.

vi.mock("../server/auth/password", async (importOriginal) => ({ ...(await importOriginal<object>()), hashPassword: vi.fn() }));
const HASH_MS = 312;

type ProbeEnv = Parameters<typeof worker.fetch>[1];

function ask(method: string, path: string): Promise<Response> {
  const { INSTALLATION } = env as unknown as Env;
  return runInDurableObject(INSTALLATION.get(INSTALLATION.idFromName(INSTALLATION_NAME)), (_instance, state) => {
    const probe = {} as ProbeEnv;
    const clock = new Clock(state as never, probe);
    probe.CLOCK = { idFromName: (name: string) => name, get: () => clock } as unknown as ProbeEnv["CLOCK"];
    return worker.fetch(new Request(`https://probe.test${path}`, { method }), probe);
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(hashPassword).mockReset();
});

describe("the clock probe (D-21)", () => {
  it("answers the time between a reading before the hash and one after it ended, and nothing else", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.mocked(hashPassword).mockImplementation(async () => {
      await Promise.resolve();
      vi.setSystemTime(Date.now() + HASH_MS);
      return {} as Awaited<ReturnType<typeof hashPassword>>;
    });
    const answer = await ask("GET", "/clock");
    expect(answer.status).toBe(200);
    expect(await answer.json()).toStrictEqual({ differenceMs: HASH_MS });
    expect(hashPassword).toHaveBeenCalledTimes(1);
  });

  it("answers 404 to any other path or method, and hashes nothing", async () => {
    for (const [method, path] of [["GET", "/"], ["GET", "/clock/x"], ["GET", "/ready"], ["POST", "/clock"]] as const) {
      expect((await ask(method, path)).status, `${method} ${path}`).toBe(404);
    }
    expect(hashPassword).not.toHaveBeenCalled();
  });
});
