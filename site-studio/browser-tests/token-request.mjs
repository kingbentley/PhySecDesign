// A request with an access token alone, as an agent sends it. Kept out of any *.spec.mjs file, which Playwright would
// register as tests.
import { once } from "node:events";
import { request } from "node:https";
import { text } from "node:stream/consumers";

const LIMIT_MS = 30_000;

/**
 * What the project list answers to `token`: its status, and its refusal's code or null. Sent by Node, not by
 * Playwright: a request of Playwright's that fails puts its headers in the step's error, which the HTML report keeps
 * even when the test catches that error (pull request 39, round 1). It has no cookies, and a failure is an error of
 * fixed words and the reply's status, without a cause, so that no text can hold the token.
 */
export async function askWithToken(origin, token) {
  let got = "no reply";
  try {
    const sent = request(`${origin}/api/v1/projects`, {
      headers: { authorization: `Bearer ${token}` },
      agent: false,
      rejectUnauthorized: false, // the test servers' own certificates, for this request only
      signal: AbortSignal.timeout(LIMIT_MS),
    });
    const answered = once(sent, "response");
    sent.on("error", () => {}); // one that comes after the reply began: reading the body fails then too
    sent.end();
    const [reply] = await answered;
    got = `status ${reply.statusCode}, its body not read as JSON`;
    return { status: reply.statusCode, code: JSON.parse(await text(reply)).error?.code ?? null };
  } catch {
    throw new Error(`The request with the token failed: ${got}.`);
  }
}
