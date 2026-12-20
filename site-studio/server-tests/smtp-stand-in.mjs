// The throwaway mail server of the server tests (story 1.18, build 1b; D-17): on this machine only, started
// once for the "server" project by vitest's `globalSetup` and stopped after it. It sends nothing anywhere.
//
// - Two listeners are always there, with the good certificate: one that expects encryption from the start
//   and one that offers STARTTLS. Their ports and the control address's are in the binding `SMTP_STAND_IN`.
// - `POST /control/behaviour` `{ recipient, rules }` sets what happens to a message for that recipient, from
//   `RCPT TO` on. What comes before the recipient is known belongs to a listener: `POST /control/listener`
//   `{ form, certificate, address, rules }` starts one more and answers its port (null when this machine
//   does not have that address). `POST /control/rules` `{ port, rules }` replaces a listener's rules, from its
//   next step on.
// - `rules` is by step: greeting, ehlo (before encryption), starttls, secure (encryption), secured
//   (encryption is up, and nothing was read or written over it yet: for `close` and `reset`), ehloSecure,
//   auth, user (AUTH LOGIN alone), password (AUTH LOGIN, and AUTH PLAIN with its answer on a line of its own),
//   mail, rcpt, data, body (the message's first bytes), message. A command line over SMTP's 512 bytes is refused.
//   A rule: `reply` (text) or `base64` in place of the usual answer, `bytewise` to write it one byte at a
//   time, `close` or `reset` the connection (after the reply, if one is given), `hang` (never answers; at
//   `body` it stops reading until the release), `hold` (answers after `POST /control/release` `{ port }`),
//   `more` (text written after that release, following `reply`; then nothing more). The step "*" holds for
//   every step of the conversation without a rule of its own (not secure, secured or body).
// - `GET /control/messages?recipient=` reads the messages taken; `GET /control/sessions?port=` each
//   connection: what it sent before and after encryption, the step it waits at, and whether it is closed.
//
// What is kept holds made-up passwords: it stays in memory and is never printed.
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { createSecureContext, TLSSocket } from "node:tls";
import { certificate, CERTIFICATE_NAMES, deleteCertificates } from "./test-certificates.mjs";

/** The environment variable that carries the three ports from the configuration to this file, inside one process. */
export const SMTP_PORTS_VARIABLE = "SITE_STUDIO_TEST_SMTP_PORTS";

/** The three ports the configuration chose. */
export function smtpPorts() {
  const [control, tls, starttls] = (process.env[SMTP_PORTS_VARIABLE] ?? "").split(",").map(Number);
  if (![control, tls, starttls].every((port) => Number.isInteger(port) && port > 0 && port < 65_536)) throw new Error(`${SMTP_PORTS_VARIABLE} must be three ports.`);
  return { control, tls, starttls };
}

/** What a stream sends, taken by the line; `all` collects everything it sent. */
class Incoming {
  #stream;
  #held = "";
  #ended = false;
  #wake = () => {};
  #take = (chunk) => {
    const text = chunk.toString("latin1");
    this.#collect(text);
    this.#held += text;
    this.#wake();
  };
  #collect;

  constructor(stream, collect) {
    this.#stream = stream;
    this.#collect = collect;
    stream.on("data", this.#take);
    stream.on("close", () => this.#end());
    stream.on("end", () => this.#end());
  }

  #end() {
    this.#ended = true;
    this.#wake();
  }

  /** Waits for `end` and takes the text up to it, without it. Null when the stream ends first. */
  async until(end) {
    for (let from = 0; ; ) {
      const at = this.#held.indexOf(end, from);
      if (at >= 0) {
        const taken = this.#held.slice(0, at);
        this.#held = this.#held.slice(at + end.length);
        return taken;
      }
      if (this.#ended) return null;
      from = Math.max(0, this.#held.length - end.length);
      await new Promise((wake) => (this.#wake = wake));
    }
  }

  /** Waits for the next bytes without taking them. */
  async some() {
    while (this.#held === "" && !this.#ended) await new Promise((wake) => (this.#wake = wake));
  }

  /** Leaves the stream to someone else. */
  detach() {
    this.#stream.off("data", this.#take);
  }

  /** Stops reading, and answers the function that goes on, dropping what comes. */
  stopReading() {
    this.detach();
    this.#stream.pause();
    return () => this.#stream.resume();
  }
}

const unstuffed = (text) => text.replace(/(^|\r\n)\.\./g, "$1.");

export default async function setup() {
  const ports = smtpPorts();
  const contexts = Object.fromEntries(CERTIFICATE_NAMES.map((name) => [name, createSecureContext(certificate(name))]));
  const servers = [];
  const connections = new Set();
  /** By recipient: its rules and its messages; by port: its connections. */
  const behaviours = new Map();
  const messages = new Map();
  const sessions = new Map();
  /** By port: each listener, for its rules. */
  const listeners = new Map();

  async function serve(listener, raw) {
    const session = { plain: "", secure: "", waiting: null, closed: false, release: () => {} };
    sessions.get(listener.port).push(session);
    connections.add(raw);
    raw.setNoDelay(true);
    raw.on("error", () => {});
    raw.on("close", () => {
      session.closed = true;
      connections.delete(raw);
    });

    let stream = raw;
    let incoming = new Incoming(raw, (text) => (session.plain += text));
    let recipient = null;
    let encrypted = false;
    let signIn = null;

    /** Answers one step. False when the conversation ends there. */
    async function answer(step, usual) {
      const rules = { ...listener.rules, ...(recipient === null ? {} : behaviours.get(recipient)) };
      const rule = rules[step] ?? (["body", "secure", "secured"].includes(step) ? {} : rules["*"]) ?? {};
      if (rule.hang) {
        session.waiting = step;
        return false;
      }
      if (rule.hold) {
        await new Promise((release) => {
          session.release = release;
          session.waiting = step;
        });
        session.waiting = null;
      }
      const reply = rule.base64 !== undefined ? Buffer.from(rule.base64, "base64") : Buffer.from(rule.reply ?? (rule.reset || rule.close ? "" : usual));
      if (rule.bytewise) {
        for (const byte of reply) {
          stream.write(Buffer.from([byte]));
          await new Promise((next) => setImmediate(next));
        }
      } else if (reply.length > 0) {
        stream.write(reply);
      }
      if (rule.more !== undefined) {
        session.release = () => {
          stream.write(rule.more);
          session.waiting = `${step}, more written`;
        };
        session.waiting = step;
        return false;
      }
      if (rule.reset) raw.resetAndDestroy();
      if (rule.close) stream.end();
      return !rule.reset && !rule.close;
    }

    /** Starts encryption. False when it did not come about. */
    async function secure() {
      const rule = listener.rules.secure;
      if (rule) {
        if (rule.reset || rule.close) await incoming.some();
        await answer("secure", "");
        return false;
      }
      incoming.detach();
      const wrapped = new TLSSocket(raw, { isServer: true, secureContext: contexts[listener.certificate] });
      wrapped.on("error", () => {});
      const ready = await new Promise((resolve) => {
        wrapped.once("secure", () => resolve(true));
        raw.once("close", () => resolve(false));
      });
      if (!ready) return false;
      stream = wrapped;
      encrypted = true;
      incoming = new Incoming(wrapped, (text) => (session.secure += text));
      return answer("secured", "");
    }

    /** One line of a sign-in's answers, in base64. Null when the connection ended. */
    const asked = async (step, usual) => ((await answer(step, usual)) ? incoming.until("\r\n") : null);
    const decoded = (text) => Buffer.from(text, "base64").toString("utf8");

    if (listener.form === "tls" && !(await secure())) return;
    if (!(await answer("greeting", "220 mail.test ESMTP\r\n"))) return;
    for (;;) {
      const line = await incoming.until("\r\n");
      if (line === null) return;
      const verb = line.split(" ")[0].toUpperCase();
      let going = true;
      if (line.length + 2 > 512) {
        going = await answer("other", "500 line too long\r\n");
      } else if (verb === "EHLO") {
        const offers = ["250-mail.test", ...(encrypted || listener.form === "tls" ? [] : ["250-STARTTLS"]), "250-SMTPUTF8", "250 AUTH PLAIN LOGIN"];
        going = await answer(encrypted ? "ehloSecure" : "ehlo", offers.map((offer) => `${offer}\r\n`).join(""));
      } else if (verb === "STARTTLS" && !encrypted) {
        const refused = listener.rules.starttls?.reply !== undefined && !listener.rules.starttls.reply.startsWith("220");
        going = await answer("starttls", "220 go ahead\r\n");
        if (going && !refused) going = await secure();
      } else if (verb === "AUTH" && line.toUpperCase().startsWith("AUTH PLAIN ")) {
        const [, user, password] = decoded(line.slice(11)).split("\0");
        signIn = { mechanism: "PLAIN", user, password };
        going = await answer("auth", "235 signed in\r\n");
      } else if (verb === "AUTH" && line.toUpperCase() === "AUTH PLAIN") {
        // The answer on a line of its own (RFC 4954, section 4).
        const response = await asked("auth", "334 \r\n");
        if (response === null) return;
        const [, user, password] = decoded(response).split("\0");
        signIn = { mechanism: "PLAIN", user, password };
        going = await answer("password", "235 signed in\r\n");
      } else if (verb === "AUTH") {
        const user = await asked("auth", "334 VXNlcm5hbWU6\r\n");
        const password = user === null ? null : await asked("user", "334 UGFzc3dvcmQ6\r\n");
        if (password === null) return;
        signIn = { mechanism: "LOGIN", user: decoded(user), password: decoded(password) };
        going = await answer("password", "235 signed in\r\n");
      } else if (verb === "MAIL") {
        session.from = Buffer.from(line, "latin1").toString("utf8");
        going = await answer("mail", "250 ok\r\n");
      } else if (verb === "RCPT") {
        recipient = /<(.*)>/.exec(Buffer.from(line, "latin1").toString("utf8"))?.[1] ?? "";
        going = await answer("rcpt", "250 ok\r\n");
      } else if (verb === "DATA") {
        going = await answer("data", "354 end with a dot\r\n");
        if (!going) return;
        await incoming.some();
        const { body } = { ...listener.rules, ...behaviours.get(recipient) };
        if (body) {
          if (body.hang) session.release = incoming.stopReading();
          await answer("body", "");
          return;
        }
        const text = await incoming.until("\r\n.\r\n");
        if (text === null) return;
        const taken = { port: listener.port, encrypted, signIn, from: session.from, data: Buffer.from(unstuffed(`${text}\r\n`), "latin1").toString("base64") };
        messages.set(recipient, [...(messages.get(recipient) ?? []), taken]);
        going = await answer("message", "250 queued\r\n");
      } else if (verb === "QUIT") {
        stream.end("221 bye\r\n");
        return;
      } else {
        going = await answer("other", "500 unknown\r\n");
      }
      if (!going) return;
    }
  }

  function listen(server, port, address) {
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, address, () => resolve(server.address().port));
    });
  }

  async function startListener({ form, certificate: name = "good", address = "127.0.0.1", rules = {} }, port = 0) {
    const listener = { form, certificate: name, rules, port: 0 };
    const server = createServer((raw) => void serve(listener, raw));
    listener.port = await listen(server, port, address);
    sessions.set(listener.port, []);
    listeners.set(listener.port, listener);
    servers.push(server);
    return listener.port;
  }

  async function control(request, url) {
    const port = Number(url.searchParams.get("port"));
    if (url.pathname === "/control/messages") return messages.get(url.searchParams.get("recipient")) ?? [];
    if (url.pathname === "/control/sessions") return sessions.get(port) ?? [];
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (url.pathname === "/control/listener") {
      return startListener(body).catch((error) => {
        if (error.code === "EADDRNOTAVAIL" || error.code === "EAFNOSUPPORT") return null;
        throw error;
      });
    }
    if (url.pathname === "/control/rules") listeners.get(body.port).rules = body.rules;
    else if (url.pathname === "/control/behaviour") behaviours.set(body.recipient, body.rules);
    else if (url.pathname === "/control/release") for (const session of sessions.get(body.port) ?? []) session.release();
    else throw new Error("No such control.");
    return {};
  }

  const controls = createHttpServer((request, response) => {
    control(request, new URL(request.url, "http://127.0.0.1")).then(
      (value) => response.end(JSON.stringify(value)),
      () => {
        response.writeHead(500);
        response.end();
      },
    );
  });

  async function stop() {
    // Every listener stops accepting first, so that no connection comes after the sweep and keeps one open.
    const closing = [controls, ...servers].filter((server) => server.listening).map((server) => new Promise((resolve) => server.close(resolve)));
    for (const connection of connections) connection.destroy();
    controls.closeAllConnections();
    await Promise.all(closing);
    deleteCertificates();
  }

  try {
    await listen(controls, ports.control, "127.0.0.1");
    await startListener({ form: "tls" }, ports.tls);
    await startListener({ form: "starttls" }, ports.starttls);
  } catch (error) {
    // Setup has no teardown yet: a listener left would keep the process alive.
    await stop();
    throw error;
  }
  return stop;
}
