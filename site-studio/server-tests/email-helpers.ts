import { env } from "cloudflare:workers";
import { expect } from "vitest";

// The tests' side of the stand-in email service (email-stand-in.mjs; story 1.17, spec 2): sets its
// answer for a recipient and reads what it received. A received request holds the test's service key,
// so a check on one compares booleans and never prints it.

export interface StandInAnswer {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
  base64?: string;
  hang?: "reply" | "body";
  hold?: boolean;
}

export interface ReceivedMessage {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** The stand-in's address, as the configuration binds it for the Worker and the object. */
export function standInAddress(): string {
  const address = env.EMAIL_STAND_IN;
  if (!address) throw new Error("The server tests' EMAIL_STAND_IN binding is missing.");
  return address;
}

/** Setting an answer, reading messages and releasing replies are safe to repeat, so a lost connection is tried once more. */
async function control<T>(path: string, body?: unknown): Promise<T> {
  const ask = () => fetch(`${standInAddress()}/control/${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
  const response = await ask().catch(ask);
  if (response.status !== 200) throw new Error(`The stand-in's control answered ${response.status}.`);
  return (await response.json()) as T;
}

/** Sets how the stand-in answers every later message to `recipient`. */
export const standInAnswers = (recipient: string, answer: StandInAnswer): Promise<unknown> => control("answer", { recipient, answer });

/** Lets the replies held for `recipient` go. */
export const releaseHeld = (recipient: string): Promise<unknown> => control("release", { recipient });

/** The messages the stand-in received for `recipient`, oldest first. */
export const messagesTo = (recipient: string): Promise<ReceivedMessage[]> => control(`messages?recipient=${encodeURIComponent(recipient)}`);

/** The second stand-in: its address, and every path it was asked for. */
export const elsewhere = (): Promise<{ address: string; received: string[] }> => control("elsewhere");

/**
 * Expects that the service accepted a set-up's test message, which is what makes email work: the route
 * answers 200 for an unconfirmed one too. The reply is never printed. Never repeated: a send is not.
 */
export async function testMessageAccepted(response: Response): Promise<void> {
  const reply = response.status === 200 ? ((await response.json()) as { outcome?: unknown }) : null;
  expect(reply?.outcome === "accepted", "the service accepted the set-up's test message").toBe(true);
}

/** Waits until the stand-in has received a message for `recipient`. */
export async function messageArrived(recipient: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while ((await messagesTo(recipient)).length === 0) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for a message at the stand-in.");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
