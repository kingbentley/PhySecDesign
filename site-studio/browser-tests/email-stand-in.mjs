// The browser tests' stand-in email service (story 1.17, spec 7; D-18): a small HTTP server on 127.0.0.1,
// on the port playwright.config.mjs fixes for each project's second sign-in server (`emailStandInPort`),
// started and stopped by email.spec.mjs, the one file that uses an HTTP service. That server is given this
// address as `EMAIL_STAND_IN` (serve.mjs), so it sends every message here and nowhere else. Kept out of
// any *.spec.mjs file, which Playwright would register as tests.
//
// - Every request is the service: it is kept in memory under its recipient (Resend's `to`, Postmark's
//   `To`) and gets the answer a test chose for that recipient, or the service's usual 200.
// - An answer: `status`, `body` (text); `hang: true` never answers (the connection is closed by `close`);
//   `hold: true` waits for `release(recipient)`.
// - A test reads what arrived with `messagesTo(recipient)`. The requests hold the test's generated key in
//   their headers: they stay in this process's memory and are never printed or written.
import { createServer } from "node:http";

async function textOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/** Starts the stand-in on 127.0.0.1:`port`. Answers its controls; `close()` stops it and drops every connection. */
export async function startEmailStandIn(port) {
  /** By recipient: the requests received, the answer set, and the replies waiting for a release. */
  const received = new Map();
  const answers = new Map();
  const held = new Map();

  async function service(request, response) {
    let body = null;
    try {
      body = JSON.parse(await textOf(request));
    } catch {
      body = null;
    }
    const recipient = body?.to?.[0] ?? body?.To ?? null;
    received.set(recipient, [...(received.get(recipient) ?? []), { method: request.method, path: request.url, headers: request.headers, body }]);
    const answer = answers.get(recipient) ?? {};
    if (answer.hang) return;
    if (answer.hold) await new Promise((go) => held.set(recipient, [...(held.get(recipient) ?? []), go]));
    const usual = body?.To === undefined ? { id: "stand-in" } : { ErrorCode: 0, Message: "OK" };
    response.writeHead(answer.status ?? 200, { "content-type": "application/json" });
    response.end(answer.body ?? JSON.stringify(usual));
  }

  const server = createServer((request, response) => {
    // A sender that gave up, or a stopped server, closes its connection: not a fault here.
    response.on("error", () => {});
    service(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  return {
    /** The answer to every later message to `recipient`. */
    answer(recipient, answer) {
      answers.set(recipient, answer);
    },
    /** Every request received for `recipient`, oldest first: `{ method, path, headers, body }`. */
    messagesTo(recipient) {
      return [...(received.get(recipient) ?? [])];
    },
    /** Lets the held replies to `recipient` go. */
    release(recipient) {
      for (const go of held.get(recipient)?.splice(0) ?? []) go();
    },
    /** Stops the stand-in: held replies are let go, and every connection, a hanging one included, is closed. */
    async close() {
      for (const recipient of held.keys()) this.release(recipient);
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
