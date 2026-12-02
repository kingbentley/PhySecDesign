import { isGatedClass, PAGE_BINDING_FIELD, ROUTE_CLASSES } from "../../shared/routes";
import type { ServedRoute } from "../../shared/testRoutes";
import { refusalResponse } from "../http";
import type { GateInput } from "../installation/gate";

// The access gate's Worker half (story 1.8, D-2, D-3, D-7), called by the router after it has found
// the declaration and checked the method. It holds no state between requests. The object half
// (server/installation/gate.ts) decides every gated request inside the operation that serves it.

/**
 * The class check, before the origin rule and the input (D-7's order). Answers the refusal to send,
 * or null to go on:
 * - a declaration whose class is missing or not one of the seven: `internal_error`, with one log line
 *   naming the route (never a request value), and its handler is not run (D-7; an unknown string
 *   never falls through as public);
 * - a reviewer-link route: `not_available`, until stories 4.10 and 4.11 add the link checks (D-3);
 * - an update-secret route: `not_found`, until Epic 9 adds the secret check (D-3).
 */
export function classRefusal(route: ServedRoute): Response | null {
  const routeClass: unknown = route.class;
  if (!(ROUTE_CLASSES as readonly unknown[]).includes(routeClass)) {
    console.error(JSON.stringify({ event: "route_without_class", route: route.id }));
    return refusalResponse("internal_error");
  }
  if (routeClass === "reviewerLink") return refusalResponse("not_available");
  if (routeClass === "updateSecret") return refusalResponse("not_found");
  return null;
}

/**
 * The gate input for a gated route (D-2), or null for any other: the route's id as the router found
 * it, the session-prefixed cookies, and the checked input's values of the declared project field and
 * page binding, each null when the route declares none. A handler passes it unchanged to its object
 * call and never builds one, so a handler cannot name a weaker route.
 */
export function gateFor(route: Pick<ServedRoute, "id" | "class" | "projectField" | "bindsAccount">, cookies: Record<string, string>, input: unknown): GateInput | null {
  if (!isGatedClass(route.class)) return null;
  const fields: object = typeof input === "object" && input !== null ? input : {};
  const valueOf = (key: string | undefined): string | null => {
    // Only the input's own data property is read, through its descriptor: never one it inherits, and
    // never an accessor, whose getter is not invoked (PR 19 review rounds 1 and 2). The key is the
    // route's declared field name, never request data.
    if (key === undefined) return null;
    const value: unknown = Object.getOwnPropertyDescriptor(fields, key)?.value;
    return typeof value === "string" ? value : null;
  };
  return {
    route: route.id,
    cookies,
    project: valueOf(route.projectField),
    account: route.bindsAccount === true ? valueOf(PAGE_BINDING_FIELD) : null,
  };
}
