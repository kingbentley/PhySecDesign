import type { z } from "zod";
import type { Actor } from "../../shared/actor";
import { TEST_ROUTES_ON, type TestRoutes } from "../../shared/testRoutes";
import type { Env } from "../env";
import type { Admitted } from "../installation/gate";
import { callObject, type ObjectCallResult } from "../objects/call";
import { installation, type HandlerResult, type RequestContext } from "./handlers";

// The handlers of the access gate's test-only routes (story 1.8, D-6), merged into the router's
// table only in the test build (`TEST_HANDLERS` is null in a production build, which drops this
// code). The read and the person-only one pass the router's gate input unchanged to the installation object's
// `admit` operation and answer from what the gate admitted, never from the body. The draft change has an operation
// of its own, `testChange` (story 1.19, build 8), which gets the checked input too. The three that
// the router refuses (unclassified, reviewer link, update secret) call `admit` too, so a test sees
// from the object's calls that their handler never ran.

type TestHandlers = {
  [K in keyof TestRoutes]: (
    input: z.infer<TestRoutes[K]["input"]>,
    env: Env,
    context: RequestContext,
  ) => Promise<HandlerResult<z.infer<TestRoutes[K]["reply"]>>>;
};

/** The gate's decision for the router's gate input; read-only, so retried once after a bare reset. */
function admit(env: Env, context: RequestContext): Promise<ObjectCallResult<Admitted>> {
  const { namespace, id } = installation(env);
  return callObject<Admitted>(namespace, id, "admit", { gate: context.gate }, { idempotent: true });
}

function testHandlers(): TestHandlers {
  return {
    async testProjectRead(_input, env, context) {
      const admitted = await admit(env, context);
      if (!admitted.ok) return admitted;
      const { actor, role, membership } = admitted.value;
      return { ok: true, value: { actor, role, membership } };
    },
    // The body's optional `actor` is ignored: the object records and answers the gate's actor
    // (criterion 17).
    // It writes, so it is never sent again after a bare reset: an agent repeats its own request, with its identifier.
    async testProjectChange(input, env, context) {
      const { namespace, id } = installation(env);
      return callObject<{ actor: Actor }>(namespace, id, "testChange", { gate: context.gate, input });
    },
    async testPersonOnly(_input, env, context) {
      const admitted = await admit(env, context);
      if (!admitted.ok) return admitted;
      return { ok: true, value: { actor: admitted.value.actor } };
    },
    async testUnclassified(_input, env, context) {
      const admitted = await admit(env, context);
      if (!admitted.ok) return admitted;
      return { ok: true, value: {} };
    },
    async testReviewerLink(_input, env, context) {
      const admitted = await admit(env, context);
      if (!admitted.ok) return admitted;
      return { ok: true, value: {} };
    },
    async testUpdateSecret(_input, env, context) {
      const admitted = await admit(env, context);
      if (!admitted.ok) return admitted;
      return { ok: true, value: {} };
    },
  };
}

/** The test routes' handlers, by route id, or null when the test routes are off. */
export const TEST_HANDLERS: TestHandlers | null = TEST_ROUTES_ON ? testHandlers() : null;
