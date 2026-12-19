import { DurableObject } from "cloudflare:workers";
import { hashPassword } from "../../server/auth/password";

// The clock probe's Worker (story 1.18, D-21; the question is story 1.6's): does the clock read after a
// password hash inside a Durable Object differ from the one read before it? `GET /clock` answers the
// difference and nothing else. The password is made here for each call, is never kept, and its hash is
// dropped. Deployed beside the real SMTP run's installation and deleted with it
// (deploy/acceptance/smtp.mjs); the same script serves it under the self-hosted runtime.

interface Env {
  CLOCK: DurableObjectNamespace<Clock>;
}

export class Clock extends DurableObject<Env> {
  /** Milliseconds between the two readings. Nothing is waited for between them but the hash. */
  async measure(): Promise<number> {
    const password = crypto.randomUUID();
    const before = Date.now();
    await hashPassword(password);
    return Date.now() - before;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET" || new URL(request.url).pathname !== "/clock") return new Response("not found", { status: 404 });
    const clock = env.CLOCK.get(env.CLOCK.idFromName("clock"));
    return Response.json({ differenceMs: await clock.measure() });
  },
};
