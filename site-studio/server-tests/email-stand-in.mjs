// The stand-in email service of the server tests (story 1.17, spec 2; D-18): a small HTTP server on
// 127.0.0.1, started once for the "server" project by vitest's `globalSetup` and stopped after it.
// Nothing here sends a message anywhere.
//
// - Any address but `/control/…` is the service: each request is kept in memory under its recipient
//   (Resend's `to`, Postmark's `To`) and gets the answer set for that recipient, or the service's usual
//   200. Test files run side by side, so each test uses a recipient of its own.
// - `POST /control/answer` `{ recipient, answer }` sets the answer, `GET /control/messages?recipient=`
//   reads the requests, `POST /control/release` `{ recipient }` lets held replies go, and
//   `GET /control/elsewhere` answers the second stand-in's address and every path it was asked for.
// - An answer: `status`, `headers`, `body` (text) or `base64`; `hang: "reply"` never answers, `hang:
//   "body"` sends the headers and the body but never ends it; `hold` waits for the release.
//
// The port is chosen in `vitest.config.mjs`, which binds `EMAIL_STAND_IN` before this runs.
// The requests hold test keys, made at run time: they stay in memory and are never printed.
import { createServer } from "node:http";

/** The environment variable that carries the port from the configuration to this file, inside one process. */
export const PORT_VARIABLE = "SITE_STUDIO_TEST_EMAIL_PORT";

async function textOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * The port in `PORT_VARIABLE`, chosen by the configuration or preset by whoever runs the tests: plain digits,
 * 1 to 65535, or an error. The server ignores an `EMAIL_STAND_IN` it does not accept and would send to the
 * real service, so a preset value in any other form must stop the run before a test starts.
 */
export function standInPort() {
  const value = process.env[PORT_VARIABLE] ?? "";
  if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65_535) throw new Error(`${PORT_VARIABLE} must be a port, 1 to 65535, in plain digits.`);
  return Number(value);
}

function listening(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server.address().port));
  });
}

export default async function setup() {
  const port = standInPort();
  /** By recipient: the requests received, the answer set, and the replies waiting for a release. */
  const received = new Map();
  const answers = new Map();
  const held = new Map();
  const elsewhere = [];

  const second = createServer((request, response) => {
    elsewhere.push(request.url);
    response.end("{}");
  });
  const secondPort = await listening(second, 0);

  function json(response, value) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(value));
  }

  async function control(request, response, url) {
    const recipient = url.searchParams.get("recipient");
    if (url.pathname === "/control/messages") return json(response, received.get(recipient) ?? []);
    if (url.pathname === "/control/elsewhere") return json(response, { address: `http://127.0.0.1:${secondPort}`, received: elsewhere });
    const body = JSON.parse(await textOf(request));
    if (url.pathname === "/control/answer") answers.set(body.recipient, body.answer);
    else if (url.pathname === "/control/release") for (const go of held.get(body.recipient)?.splice(0) ?? []) go();
    else throw new Error("No such control.");
    json(response, {});
  }

  async function service(request, response, url) {
    const body = JSON.parse(await textOf(request));
    const recipient = body.to?.[0] ?? body.To;
    received.set(recipient, [...(received.get(recipient) ?? []), { method: request.method, path: url.pathname + url.search, headers: request.headers, body }]);
    const answer = answers.get(recipient) ?? {};
    if (answer.hang === "reply") return;
    if (answer.hold) await new Promise((go) => held.set(recipient, [...(held.get(recipient) ?? []), go]));
    const usual = body.To === undefined ? { id: "stand-in" } : { ErrorCode: 0, Message: "OK" };
    const reply = answer.base64 !== undefined ? Buffer.from(answer.base64, "base64") : Buffer.from(answer.body ?? JSON.stringify(usual));
    response.writeHead(answer.status ?? 200, { "content-type": "application/json", ...answer.headers });
    if (answer.hang === "body") response.write(reply);
    else response.end(reply);
  }

  const first = createServer((request, response) => {
    // A sender that stops reading, or a stopped object, closes its connection: not a fault here.
    response.on("error", () => {});
    const url = new URL(request.url, "http://127.0.0.1");
    const run = url.pathname.startsWith("/control/") ? control : service;
    run(request, response, url).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  try {
    await listening(first, port);
  } catch (error) {
    // Setup has no teardown yet: a second stand-in left listening would keep the process alive.
    await new Promise((resolve) => second.close(resolve));
    throw error;
  }

  return async () => {
    for (const server of [first, second]) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}
