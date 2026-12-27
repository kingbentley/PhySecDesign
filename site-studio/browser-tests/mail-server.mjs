// The browser tests' mail server (story 1.18, spec 6; D-17): the server tests' own (server-tests/smtp-stand-in.mjs),
// started on free ports of this machine by email-smtp.spec.mjs, the one file that sends through it. Its
// certificates are this run's, made as Playwright starts the servers (playwright.config.mjs). Kept out of any
// *.spec.mjs file, which Playwright would register as tests.
//
// What it received holds made-up passwords: a check on one compares booleans and never prints it.
import { createServer } from "node:net";
import start, { SMTP_PORTS_VARIABLE } from "../server-tests/smtp-stand-in.mjs";

/** Free ports, all different: every probe stays open until the last one has its port. */
async function freePorts(count) {
  const probes = await Promise.all(Array.from({ length: count }, () => new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, "127.0.0.1", () => resolve(probe));
  })));
  const ports = probes.map((probe) => probe.address().port);
  await Promise.all(probes.map((probe) => new Promise((resolve) => { probe.close(resolve); })));
  return ports;
}

/** Starts the mail server. Answers its two standing ports, its controls (smtp-stand-in.mjs says what each does), and `close()`. */
export async function startMailServer() {
  const [controls, tls, starttls] = await freePorts(3);
  process.env[SMTP_PORTS_VARIABLE] = [controls, tls, starttls].join(",");
  const close = await start();
  async function control(path, body) {
    const reply = await fetch(`http://127.0.0.1:${controls}/control/${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
    if (reply.status !== 200) throw new Error(`The mail server's control answered ${reply.status}.`);
    return reply.json();
  }
  return {
    tls,
    starttls,
    /** Starts one more listener with what it does at each step; answers its port. */
    listen: (form, rules = {}, certificate = "good") => control("listener", { form, rules, certificate }),
    setRules: (port, rules) => control("rules", { port, rules }),
    release: (port) => control("release", { port }),
    /** Every message taken for `recipient`, oldest first. */
    messagesTo: (recipient) => control(`messages?recipient=${encodeURIComponent(recipient)}`),
    /** Every connection a listener had, oldest first. */
    sessionsOf: (port) => control(`sessions?port=${port}`),
    close,
  };
}

/** The text of a received message's body, decoded. */
export function textOf(message) {
  const mail = Buffer.from(message.data, "base64").toString("utf8");
  return Buffer.from(mail.slice(mail.indexOf("\r\n\r\n") + 4).replaceAll("\r\n", ""), "base64").toString("utf8");
}
