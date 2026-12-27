import { ObjectBase } from "../server/objects/ObjectBase";

// The test-only store of the self-hosted check of background jobs (selfhost-jobs.mjs), on the base every store
// uses. It has two jobs: one that always fails and one that works. Each writes a line to the runtime's log and a
// row to its storage as it runs. No build of the app holds it.

interface Env {
  JOBS: DurableObjectNamespace;
}

export class JobsStore extends ObjectBase<Env> {
  protected readonly objectKind = "jobs-check";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS runs (kind TEXT NOT NULL, at INTEGER NOT NULL, start_id TEXT NOT NULL)");
    this.alarmHandlers.set("always_fails", async () => {
      this.ran("always_fails");
      await Promise.resolve();
      throw new Error("PLANTED-ERROR-TEXT");
    });
    this.alarmHandlers.set("works", () => {
      this.ran("works");
    });
  }

  private ran(kind: string): void {
    this.ctx.storage.sql.exec("INSERT INTO runs (kind, at, start_id) VALUES (?, ?, ?)", kind, Date.now(), this.startId);
    this.log("job_ran", { kind });
  }

  /** `POST /start` schedules both jobs and answers their times; `GET /runs` answers every run and what is scheduled. */
  override async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === "/start") {
      const fails = Date.now() + 2_000;
      const works = fails + 500;
      await this.schedule.schedule("always_fails", fails);
      await this.schedule.schedule("works", works);
      return Response.json({ fails, works });
    }
    return Response.json({ runs: this.ctx.storage.sql.exec("SELECT kind, at, start_id FROM runs ORDER BY rowid").toArray(), scheduled: this.schedule.entries() });
  }
}

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    if (new URL(request.url).pathname === "/ready") return new Response("ready");
    return env.JOBS.get(env.JOBS.idFromName("jobs")).fetch(request);
  },
};
