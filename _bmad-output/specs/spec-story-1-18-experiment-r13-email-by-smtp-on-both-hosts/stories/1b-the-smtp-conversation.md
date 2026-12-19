---
title: 'Story 1.18, spec 1b: The SMTP conversation'
type: 'feature'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches secrets and security: build with an Opus implementer. Owns criteria 7, 8 and 11.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> After build 1a.

## Intent

**Problem:** The server can send only through two HTTP services.

**Approach:** One file that holds one SMTP conversation over the runtime's socket, and a throwaway mail server with certificates for the tests. Nothing calls it yet. Builds to D-4, D-5, D-6, D-9 (what is kept of a reply), D-10, D-12, D-17, D-24.

## Boundaries & Constraints

**Always:**
- First task: the tests' own ground. `test-certificates.mjs` makes, for this run only and in a temporary folder, an authority, a certificate for `localhost` and `127.0.0.1`, one for another name, and one from a second authority. `vitest.config.mjs` sets `NODE_EXTRA_CA_CERTS` to the first authority before it loads the test plugin (so the plugin is imported after). The configuration loads once for each project, so the folder is kept in `process.env`, as the stand-in's port is, and deleted by the "server" project's teardown. The mail server starts in that project's `globalSetup`; tests learn its ports from bindings and set its behaviour by recipient through an HTTP control address, as `email-stand-in.mjs` does. Show both forms of encryption from the Worker's context **and** from the installation object, and that the Vite build accepts the socket module. If any fails, stop and report.
- `server/email/smtp.ts`: `sendBySmtp(details, message, outside)`. Details: host, port, encryption (`tls` or `starttls`), user, password. It is the only file naming `cloudflare:sockets`; `Outside` gains `connect` and a timer that can be cancelled, so a test can replace both.
- Connect with `secureTransport: "starttls"` and `allowHalfOpen: false` for both forms (D-5). `tls`: `startTls()` as soon as `opened` resolves. `starttls`: greeting, `EHLO`, the offer, `STARTTLS`, its 220, then `startTls()`. No `expectedServerHostname`: no host supports it, and the host connected to is checked.
- After STARTTLS's 220 the reply buffer must be empty, else `secure_failed`. After encryption starts, a new reader, an empty buffer and a new `EHLO`; only that second list of offers is used.
- `EHLO`'s name is D-12's `client.invalid`, both times. Build 4 checks that a real server accepts it.
- Sign-in: `PLAIN` with its initial reply if offered, else `LOGIN`, else `sign_in_not_offered`. User name and password as UTF-8, base64.
- Then `MAIL FROM`, `RCPT TO` (250 or 251), `DATA` (354), the message and its closing dot, and its 250. Nothing is sent ahead of a reply, and the reply buffer must be empty before each command and before the message: anything extra is `not_smtp`. Any other number from 400 to 599 is `refused` with it and the step (`sign_in` for the sign-in); any other number is `not_smtp`. `QUIT` is written without waiting and the socket closed without waiting; neither changes the result.
- Replies: several lines, `NNN-` then `NNN `; all with one number from 200 to 599; at most 8 KB for one reply; split over reads anywhere, also inside a character. Before the closing dot, anything else is `not_smtp`, its text not kept, and a connection closed after it opened is `connection_lost`. Words are kept only from a reply that came after encryption.
- The point of no return: a flag set **immediately before** the write that holds the closing dot. From then on 250 is `accepted`, a whole reply from 400 to 599 is `refused`, and everything else is `unconfirmed`: that write failing or never ending, another number, lines with different numbers, garbage, over 8 KB, silence, a closed connection, a time limit.
- A command holding a CR, LF or NUL is a fault, thrown before connecting.
- Time limits (D-10): 10 s for `opened`, 10 s for encryption, 30 s for each reply, writes included, 50 s for all, whichever ends first. Limits are timers, never comparisons of `now()`, which many tests freeze. Every timer is cleared and the socket closed on every path. `closed` promises are given a handler, so none is reported as unhandled.
- Answers: `accepted` (the number); `refused` (number, step, raw words, `later` for 4xx); `unconfirmed`; and `not_reached`, `connection_lost` and `timed_out` (step: `connect`, `secure`, `reply`, `whole`), all `later`; `secure_failed`, `no_secure`, `sign_in_not_offered`, `not_smtp`, never `later`. `later` is false for anything but a 4xx reply between sending the sign-in and its acceptance (D-11). It never throws for anything the server does. The runtime's error text is read for nothing: the step decides.
- A host with a colon (an IPv6 number) is passed to `connect` in the form it needs; show which.
- `tests/outgoing-requests.test.mjs`: `smtp.ts` alone names the socket module, once. In the test files that name `smtp`, every `host:` value is `localhost`, `127.0.0.x` or a name ending `.invalid` or `.test`.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Write the user name, password, sender, recipient or message before encryption is up.
- Log anything in this file; the caller logs the outcome.
- Add an option that skips a check.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Accepted (both forms) | a good certificate, `PLAIN`; then `LOGIN` only | the server received one signed-in message, byte for byte what `mime.ts` wrote |
| No STARTTLS offered; refused with 454 or 500 (7) | `starttls` | `no_secure`; the server saw `EHLO` and at most `STARTTLS` |
| Bytes before encryption | `220` and another line in one write | `secure_failed`; no sign-in |
| Offers differ | `AUTH` offered only before encryption | `sign_in_not_offered` |
| Wrong name, untrusted authority, plain server, closed during encryption (8) | both forms where they apply | `secure_failed`; no sign-in |
| Nothing listening, unknown name | both forms | `not_reached`, `later` |
| Silent (11) | at the connection's encryption, the greeting, and each later reply, with an injected timer; one real 10-second wait | `timed_out` with its step; after the closing dot `unconfirmed` |
| Slow throughout | every reply after 20 s, injected clock | `timed_out`, `whole`, at 50 s; after the dot `unconfirmed` |
| Refused | 421, 535, 550 at the sender, 550 at the recipient, 451 at `DATA`, 552 after the dot | `refused`, the number and step; `later` only for 4xx; words only after encryption (a 554 greeting by STARTTLS has none) |
| Odd replies | many lines; one byte at a time; 9 KB; an HTTP reply; binary | read whole, or `not_smtp` |
| Cut off | the connection reset at each step | before the dot `connection_lost`; not `later` while the sign-in is unanswered; nothing thrown or unhandled |
| After the dot | garbage; 9 KB; 252; `250-` then `550 `; a reset or a server that stops reading during that write; two replies at once to `DATA` | `unconfirmed`; the doubled reply `not_smtp`, and the message not handed over |
| CR, LF, NUL | in an address or the user name given directly | a fault; no connection |

## Code Map

New `server/email/smtp.ts`, `server-tests/smtp-stand-in.mjs`, `server-tests/test-certificates.mjs`, `server-tests/smtp.test.ts`; `server/email/sender.ts` (`Outside` only); `server-tests/vitest.config.mjs`; `tests/outgoing-requests.test.mjs`. Starting points: `experiments/r13-smtp/`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes against the throwaway server in the Workers runtime; no product code calls `sendBySmtp`. Each change to an earlier test is listed in the build record with its reason.
