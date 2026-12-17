import type { EmailMessage, ServiceRequest } from "./sender";

/** Resend's request for a message (story 1.17, D-1): its fixed address, the key in its one header, plain text. */
export function resendRequest(key: string, message: EmailMessage): ServiceRequest {
  return {
    url: "https://api.resend.com/emails",
    headers: { authorization: `Bearer ${key}` },
    body: { from: message.from, to: [message.to], subject: message.subject, text: message.text },
  };
}
