import { ACCESS_TOKEN_PREFIX } from "../../shared/accessTokens";
import { isGatedClass, PAGE_BINDING_FIELD, ROUTE_CLASSES } from "../../shared/routes";
import type { ServedRoute } from "../../shared/testRoutes";
import { accessTokenHash, isAccessTokenShaped } from "../auth/accessToken";
import { COOKIE_PREFIX, IDENTIFIER_PATTERN } from "../auth/session";
import type { Env } from "../env";
import { refusalBodyResponse, refusalResponse } from "../http";
import type { GateInput } from "../installation/gate";
import { callObject } from "../objects/call";
import { clientAddressKey } from "./clientAddress";
import { installation } from "./handlers";

// The access gate's Worker half (story 1.8, D-2, D-3, D-7), called by the router after it has found
// the declaration and checked the method. It holds no state between requests. The object half
// (server/installation/gate.ts) decides every gated request inside the operation that serves it.
//
// It also tells a session's request from an access token's (story 1.19, D-6, D-8), and has the object decide
// the second kind a first time before anything else is done with it. The token is hashed here and goes no
// further; neither it, its hash nor the header is logged.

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

/** The `Bearer` scheme in any letter case, alone or before a space, a tab or a comma (two headers arrive joined by one). */
const BEARER = /^bearer(?![^ \t,])[ \t]*/i;

/** Whether `name` is a session cookie's, of any installation; not a marker's or a pending sign-in's. */
function isSessionCookieName(name: string): boolean {
  return name.startsWith(COOKIE_PREFIX) && IDENTIFIER_PATTERN.test(name.slice(COOKIE_PREFIX.length));
}

/** Whether a `Cookie` header has a cookie named as a session's, whatever its value and however many there are. */
function hasSessionCookie(header: string | null): boolean {
  return (header ?? "").split(";").some((part) => part.includes("=") && isSessionCookieName(part.slice(0, part.indexOf("=")).trim()));
}

/**
 * What a request to a gated route presents (D-8): null for a session's, with or without a cookie; the value of its
 * `Authorization: Bearer` for an access token's, shaped as one or not; or the refusal of both at once. Beside a
 * session cookie only a value that starts as ours is a token, so that a sign-in proxy's own header changes
 * nothing, and no made-up header takes a session's request out of the origin rule.
 * One of the two reads of the `Cookie` header there are (tests/cookie-header.test.mjs).
 */
export function presentedToken(request: Request): string | Response | null {
  const header = request.headers.get("authorization") ?? "";
  if (!BEARER.test(header)) return null;
  const value = header.replace(BEARER, "");
  if (!hasSessionCookie(request.headers.get("cookie"))) return value;
  return value.startsWith(ACCESS_TOKEN_PREFIX) ? refusalResponse("session_and_token") : null;
}

/**
 * Asks the object's first decision on a token's request to a gated route (D-6), with the request's address key, under
 * which a token not accepted is counted (build 7). Answers the token's hash once it is admitted, else the refusal to
 * send, as the object gave it, a limit's with its wait. The call counts the request and writes the last use, so it is
 * never sent again after a bare reset.
 */
export async function admitToken(env: Env, request: Request, routeId: string, value: string): Promise<string | Response> {
  const hash = isAccessTokenShaped(value) ? await accessTokenHash(value) : null;
  const { namespace, id } = installation(env);
  const decided = await callObject<{ admitted?: unknown } | null>(namespace, id, "admitToken", { token: hash, route: routeId, address: clientAddressKey(request, env) });
  if (!decided.ok) return refusalBodyResponse(decided.body);
  // Nothing but its admission lets a request go on.
  if (hash === null || decided.value?.admitted !== true) return refusalResponse("internal_error");
  return hash;
}

/**
 * The gate input for a gated route (D-2), or null for any other: the route's id as the router found
 * it, the session-prefixed cookies, and the checked input's values of the declared project field and
 * page binding, each null when the route declares none; for an access token's request also the token's
 * hash (story 1.19, D-6), its cookies then being none. A handler passes it unchanged to its object
 * call and never builds one, so a handler cannot name a weaker route.
 */
export function gateFor(
  route: Pick<ServedRoute, "id" | "class" | "projectField" | "bindsAccount">,
  cookies: Record<string, string>,
  input: unknown,
  tokenHash: string | null = null,
): GateInput | null {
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
    ...(tokenHash === null ? {} : { token: tokenHash }),
  };
}
