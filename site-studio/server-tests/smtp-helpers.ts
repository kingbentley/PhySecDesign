import { env } from "cloudflare:workers";

// The tests' side of the throwaway mail server (smtp-stand-in.mjs; story 1.18, D-17): starts a listener of a
// test's own, says what it does at each step, and reads what it received. What it received holds made-up
// passwords, so a check on one compares booleans and never prints it.

export interface Rule {
  reply?: string;
  base64?: string;
  bytewise?: boolean;
  close?: boolean;
  reset?: boolean;
  hang?: boolean;
  hold?: boolean;
  more?: string;
}
export type Rules = Record<string, Rule>;
export interface Session {
  plain: string;
  secure: string;
  waiting: string | null;
  closed: boolean;
}
export interface Received {
  encrypted: boolean;
  signIn: { mechanism: string; user: string; password: string } | null;
  from: string;
  data: string;
}

/**
 * Every call but `release` is safe to repeat, so a lost connection, also one lost while the reply is read, is
 * tried once more. A second `release` is not: after a `more` rule it writes the text twice, and where the next
 * step is held too it could let that step go early. A second `listener` may leave a spare one, stopped at the end.
 */
export async function control<T>(path: string, body?: unknown): Promise<T> {
  const ask = async () => {
    const response = await fetch(`${env.SMTP_STAND_IN.control}/control/${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
    return { status: response.status, text: await response.text() };
  };
  const { status, text } = await (path === "release" ? ask() : ask().catch(ask));
  if (status !== 200) throw new Error(`The mail server's control answered ${status}.`);
  return JSON.parse(text) as T;
}

/** Starts a listener with what it does at each step; answers its port. */
export const listen = (form: "tls" | "starttls", rules: Rules = {}, certificate = "good") => control<number>("listener", { form, rules, certificate });
/** Replaces what a listener does at each step. */
export const setRules = (port: number, rules: Rules) => control("rules", { port, rules });
/** Sets what happens to a message for `recipient`, from `RCPT TO` on. */
export const behaviour = (recipient: string, rules: Rules) => control("behaviour", { recipient, rules });
export const release = (port: number) => control("release", { port });
export const sessionsOf = (port: number) => control<Session[]>(`sessions?port=${port}`);
export const receivedBy = (recipient: string) => control<Received[]>(`messages?recipient=${encodeURIComponent(recipient)}`);

export async function until(what: string, check: () => boolean | Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting until ${what}.`);
    await new Promise((next) => setTimeout(next, 10));
  }
}
