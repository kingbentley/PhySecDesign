import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_ANSWER, postJson } from "../src/admin/postJson.js";

const URL = "/api/v1/invitations/read";
const BODY = JSON.stringify({ secret: "A".repeat(43) });
const HEADERS = { "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" };
const loadHeaders = async () => HEADERS;

test("a JSON POST sends same-origin credentials and preserves the reply status and retry hint", async (t) => {
  const fetcher = t.mock.fn(async () => new Response('{"error":{"code":"signin_busy"}}', {
    status: 503, headers: { "retry-after": "5" },
  }));
  assert.deepEqual(await postJson(fetcher, URL, BODY, { timeoutMs: 1000, loadHeaders }), {
    status: 503, body: { error: { code: "signin_busy" } }, retryAfter: "5",
  });
  assert.equal(fetcher.mock.callCount(), 1);
  const [url, { method, body, headers, credentials, cache }] = fetcher.mock.calls[0].arguments;
  assert.deepEqual({ url, method, body, headers, credentials, cache }, {
    url: URL, method: "POST", body: BODY, headers: HEADERS, credentials: "same-origin", cache: "no-store",
  });
});

test("a non-JSON reply preserves its HTTP status so callers can distinguish it from no answer", async () => {
  const fetcher = async () => new Response("<h1>Bad gateway</h1>", { status: 502 });
  assert.deepEqual(await postJson(fetcher, URL, BODY, { timeoutMs: 1000, loadHeaders }), {
    status: 502, body: null, retryAfter: null,
  });
});

test("the deadline also aborts a request whose headers arrived but whose body stalled", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const reading = Promise.withResolvers();
  const pendingBody = Promise.withResolvers();
  let signal;
  const fetcher = async (_url, init) => {
    signal = init.signal;
    // `postJson` reads the body as text, then parses it (review round 3).
    return {
      status: 200,
      text() {
        reading.resolve();
        return pendingBody.promise;
      },
    };
  };
  const result = postJson(fetcher, URL, BODY, { timeoutMs: 20, loadHeaders });
  await reading.promise;
  assert.equal(signal.aborted, false);

  t.mock.timers.tick(20);

  assert.equal(await result, NO_ANSWER);
  assert.equal(signal.aborted, true);
  pendingBody.resolve('{"inviterName":"Late reply"}');
});

test("a body cut off before its end is marked unreadable, unlike one that is read and not JSON (review round 3)", async () => {
  const cut = async () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"na'));
      controller.error(new TypeError("connection reset"));
    },
  }), { status: 200 });
  assert.deepEqual(await postJson(cut, URL, BODY, { timeoutMs: 1000, loadHeaders }), {
    status: 200, body: null, bodyUnreadable: true, retryAfter: null,
  });
});

// Story 1.11, spec 7 (D-17): a refusal `two_step_setup_required` raises the page's event once, after
// the reply is parsed; the reply itself is returned unchanged, so no caller's outcome changes.
test("a two_step_setup_required refusal raises the set-up-only event once and is returned as it came", async () => {
  const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
  const target = new EventTarget();
  let raised = 0;
  target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
  globalThis.window = target;
  try {
    const body = { error: { code: "two_step_setup_required", message: "Set up two-step verification to continue." } };
    const refused = async () => new Response(JSON.stringify(body), { status: 403 });
    assert.deepEqual(await postJson(refused, URL, BODY, { timeoutMs: 1000, loadHeaders }), { status: 403, body, retryAfter: null });
    assert.equal(raised, 1);
    const other = async () => new Response('{"error":{"code":"not_signed_in"}}', { status: 401 });
    await postJson(other, URL, BODY, { timeoutMs: 1000, loadHeaders });
    const ok = async () => new Response('{"name":"Robin"}', { status: 200 });
    await postJson(ok, URL, BODY, { timeoutMs: 1000, loadHeaders });
    assert.equal(raised, 1);
  } finally {
    delete globalThis.window;
  }
});
