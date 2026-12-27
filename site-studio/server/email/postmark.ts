import type { EmailMessage, ServiceRequest } from "./sender";

/**
 * Postmark's request for a message (story 1.17, D-1): its fixed address, the key in its one header, plain
 * text. Link tracking is off in every message, so a reset link is never rewritten through the service (D-17).
 */
export function postmarkRequest(key: string, message: EmailMessage): ServiceRequest {
  return {
    url: "https://api.postmarkapp.com/email",
    headers: { "x-postmark-server-token": key },
    body: { From: message.from, To: message.to, Subject: message.subject, TextBody: message.text, TrackLinks: "None" },
  };
}
