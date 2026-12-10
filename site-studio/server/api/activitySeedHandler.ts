import type { z } from "zod";
import { ACTIVITY_SEED_ON, type ACTIVITY_SEED_ROUTE } from "../../shared/activitySeed";
import type { Env } from "../env";
import { callObject } from "../objects/call";
import { installation, type HandlerResult, type RequestContext } from "./handlers";

// The acceptance seed route's handler (story 1.14, spec 6, D-17), merged into the router's table only
// in an acceptance build (`ACTIVITY_SEED_HANDLERS` is null in every other build, which drops this
// code). It passes the router's gate input unchanged to the installation object's `activitySeed`
// operation, which the gate decides (administrator only, the page bound to the session's account) in
// one step with the appends. A write: never retried after a bare reset (a retry could append twice).

type SeedRoute = NonNullable<typeof ACTIVITY_SEED_ROUTE>;
type SeedInput = z.infer<SeedRoute["input"]>;
type SeedReply = z.infer<SeedRoute["reply"]>;

type ActivitySeedHandlers = {
  activitySeed: (input: SeedInput, env: Env, context: RequestContext) => Promise<HandlerResult<SeedReply>>;
};

function activitySeedHandlers(): ActivitySeedHandlers {
  return {
    async activitySeed(input, env, context) {
      const { namespace, id } = installation(env);
      const seeded = await callObject<SeedReply>(namespace, id, "activitySeed", { gate: context.gate, count: input.count, start: input.start });
      if (!seeded.ok) return seeded;
      return { ok: true, value: { appended: seeded.value.appended } };
    },
  };
}

/** The seed route's handler, by route id, or null when the seed is off. */
export const ACTIVITY_SEED_HANDLERS: ActivitySeedHandlers | null = ACTIVITY_SEED_ON ? activitySeedHandlers() : null;
