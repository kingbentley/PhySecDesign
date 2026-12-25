import { randomHex, sha256Hex } from "./session";

// One-time tickets (SCRUM-279). A counted attempt answers the Worker a ticket of 32 random bytes, 64
// lower-case hex digits, which the operation that completes the attempt must present. The installation
// object stores only the SHA-256 of its text, as it does a session token's, in the `ticket` column of
// each ticket table (the column keeps its name, so no table changes shape). Hashing is asynchronous, so
// it is done before the synchronous step that stores or consumes the ticket.

const TICKET_BYTES = 32;

/** A new ticket: the value for the caller, and the hash to store. */
export async function newTicket(): Promise<{ ticket: string; ticketHash: string }> {
  const ticket = randomHex(TICKET_BYTES);
  return { ticket, ticketHash: await hashTicket(ticket) };
}

/** What a ticket table stores for a ticket: its SHA-256 as 64 hex digits. */
export function hashTicket(ticket: string): Promise<string> {
  return sha256Hex(ticket);
}
