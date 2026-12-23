---
ticket: "1b"
title: 'Story 1.18, spec 1b: The SMTP conversation'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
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

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes against the throwaway server in the Workers runtime; no product code calls `sendBySmtp`. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 18 findings), Edge Case Hunter (E, 10), Verification Gap (V, 6, each shown by changing a copy). None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E2 | A surplus reply that arrives in a later read is taken for the next command's answer | low | True: only bytes already read can be checked. The server is authenticated by then, and sends such a thing only if broken; before encryption such bytes spoil the encryption's start instead. A read kept open would narrow the race, not end it | rejected; note in the build record |
| B2, E4 | A number alone (`250` and a line end) is not taken as a reply | medium | True: RFC 5321, section 4.2 allows it. The spec's reply form is `NNN `, and a test holds it | rejected here (the fix is in the spec); question 2 of the build record |
| B3, E1 | A refusal sent while our write is under way is lost if that write fails | low | The spec names the failing write `unconfirmed`. Our messages and commands are a few KB, so the write ends at once | rejected |
| B4 | A fault of our own after the point of no return is thrown, not `unconfirmed` | low | Nothing was found that throws there: every stream failure is turned into an answer | rejected |
| B5 | A port such as 70000 is `not_reached`, `later` | low | Build 2 refuses the port when it is saved | rejected; note for build 2 |
| B6 | An IPv6 number always ends as `secure_failed`, and the code did not say so | medium | Shown by a test | patch: comment. Question 1 of the build record |
| B7 | `name:465` as a host is put in brackets | low | Build 2 refuses a host with a port | rejected; note for build 2 |
| B8 | An address with `>` could add a parameter to a command | false | `mailbox` quotes such a part before the "@" and percent-encodes it in a domain; both addresses come from it | rejected |
| B9 | Nothing at `words` says that they can hold the password | low | True; build 3 cleans them | patch: comment |
| B10, E3 | A second `AUTH` line replaced the first | medium | True: a usable server would read as "sign-in not offered" | patch, with a test |
| B11 | A long reply sent byte by byte is read again from its start each time | low | At most 8 KB | rejected |
| B12 | The test server does not record raw bytes during the handshake | low | The two servers that never start encryption do record them, and show that nothing readable follows | rejected |
| B13, E10 | Another file could open a socket through `openSocket` or `REAL_OUTSIDE.connect` unseen | medium | True; D-24 allows one file | patch: an exact list of uses |
| B14, E9, V6 | The sweep over the tests' hosts misses `{ host }`, `"host":` and `.host =` | medium | V6 planted one; the sweep passed | patch |
| B15 | The tests' own waits are longer than Vitest's limits | low | 10 s against 5 s | patch |
| B16 | Every server test now needs `openssl` | low | D-17 as ruled; the run says what is missing | rejected |
| B17, E7 | `NODE_EXTRA_CA_CERTS` set by the developer is replaced for the run | low | The spec sets it; the tests connect to this machine only | rejected |
| B18 | A free port can be taken before it is used | low | Story 1.17's way, kept; a clash fails the run loudly | rejected |
| E5 | After a failure to make the certificates, a second load hid the cause | low | True | patch |
| E6 | A killed run leaves its folder behind | low | Throwaway keys of certificates valid for 2 days; the authorities' keys are gone by then | rejected |
| E8 | A preset list of ports is checked loosely | low | Only a deliberate preset meets it | rejected |
| V1 | 250 or 354 to `STARTTLS` was untested | medium | The check was deleted; all tests passed | patch |
| V2 | `SMTPUTF8` for the sender's address was untested | medium | The same | patch |
| V3 | Nothing showed that `sendBySmtp` passes the bracketed form | low | The same | patch |
| V4 | `QUIT` was asserted only after acceptance | low | The same | patch |
| V5 | 30 seconds for a whole reply could have been 30 for each read | medium | The same | patch |

## Build Record

Building on branch `claude/story-1-18-build-1b-c65908`, from `story/1.18` at `711fd80` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

### Shown before the work

- A temporary import of `cloudflare:sockets` reached from `server/index.ts` passed `npm run build`: the bundle keeps it as an outside import. `npm run smoke:selfhost` then started that bundle under the self-hosted runtime. The probe was removed again. What is left of the first task is the tests' own ground.

### Notes for the implementer

Carried over from build 1a:
- `sendBySmtp` calls `mimeMessage(message, { date, random })` itself, before it connects (it throws on a fault), with the clock it is given, and writes the result as UTF-8. The random part has letters, digits, `_` and `-` only.
- `fromAddress` and `to` are the envelope's addresses. `SMTPUTF8` goes on `MAIL FROM` when either holds other than ASCII characters and the last `EHLO` offered it; otherwise the address goes as it is (D-12).

How this session reads the points the spec leaves open:
- `sender.ts`'s `REAL_OUTSIDE` takes the real `connect` from `smtp.ts`, which alone names the module. `smtp.ts` writes no log.
- A 4xx or 5xx answer to `STARTTLS` is `no_secure`, whatever its number (D-4).
- The fault check covers everything given: host, user name, password, both addresses. The fault's text never holds the value.
- A refusal names its step with a fixed word; export the list of steps as a type, for build 3.
- Behaviour that comes before the recipient is known (greeting, encryption, `EHLO`, sign-in) cannot be set by recipient: ask the control address for a listener with that behaviour, and get its port.
- A bracketed IPv6 address given as a host is not bracketed twice. The rule on `host:` values stands as written; show the IPv6 form within it.
- The temporary folder with the certificates is also deleted when the process ends without the teardown (another project run alone, a failed setup). The authorities' keys are needed only while the certificates are made.

Rules for this build: user names, passwords and recipients are made up at run time; nothing made so is printed, also not by a failing check (compare booleans). Connect to nothing but this machine (`no-such.invalid` may be looked up). No Wrangler or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Run the new tests and see them fail before writing the code, and report how they failed.

### Built 2026-12-18 and 19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`, which reported Opus 5.5; the three reviewers, asked for on `opus` at medium effort, reported the same. None saw a named effort level; the implementer and one reviewer saw the number 4. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first:** against a stub, 37 tests failed before that run was cut short at 110 seconds, nearly all on the outcome. For the review's one change of behaviour (a second `AUTH` line) the test failed first. For each new test of code already right, the implementer broke the line, saw the test fail and put it back.
- **Checks** in `site-studio/`, run by the building session on the final code: `npm run typecheck` clean; `npm test` 1,334 passed; `npm run test:server` 99 files, 1,959 passed; `npm run build` passed. A search of both test logs found no made-up user name, password, recipient, sign-in command or key. The runtime's lines give the reasons `NotValidForName` and `UnknownIssuer`. No certificate folder was left.
- **Not shown:** anything on Cloudflare, on Linux or with a real mail server. No browser test was run: nothing on a page changes.
- **Earlier tests changed:** `email-send.test.ts`, whose hand-made `Outside` takes `connect` and the clock from `REAL_OUTSIDE`, since the type gained members, no assertion changed; `outgoing-requests.test.mjs`, where the socket module may be named by `smtp.ts`, once, as the spec says.
- **Steps of a refusal:** `greeting`, `hello`, `sign_in`, `sender`, `recipient`, `data`, `message` (`SMTP_STEPS`). `words` has one line for each reply line, without the numbers.
- **The sweep's rule, wider by one character:** a name ending `.invalid` or `.test` may hold a colon, so that the bracketed form can be tested through `sendBySmtp`.

**For a ruling:**
1. **IPv6 numbers as a host.** The runtime connects only to the bracketed form, then refuses to check a certificate against it ("invalid dns name"), so every send ends as `secure_failed`; nothing is sent. The spec's reason for leaving out `expectedServerHostname`, that no host supports it, does not hold for the local runtime: the implementer saw `::1` accepted with it, and wrong names and the untrusted authority still refused. Unknown on Cloudflare. Either build 2 refuses IPv6 numbers (recommended), or the option is used for them alone after build 4 has tried it.
2. **A reply of a number alone** is valid by RFC 5321 and is read here as `not_smtp`, or `unconfirmed` after the closing dot, as the spec's form says. Recommended: accept it, a small change in `replyIn` and its test.

**Limits found:**
- A connection whose encryption never finishes stays open at the server, however it is closed; the send still answers in time. How long was not measured beyond 3 seconds.
- After `unconfirmed` because the server stopped reading, the message may still arrive once it reads again.
- A surplus reply that arrives late is not seen (B1).

**For later builds:** build 2 refuses a port outside 1 to 65535, a host with a port, and, if so ruled, an IPv6 number. Build 3 cleans `words`, which can echo the password, before showing them, and never logs them.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Checked by reading the report, `smtp.ts` and the change to `sender.ts` line by line, and the test configuration and the certificate helper; `smtp.test.ts` and `smtp-stand-in.mjs` were not read. The session's checks were not run again (the merged tree equals the tested tree).

- The build: accepted. Nothing before encryption but the fixed greeting and the request to encrypt; the server's words are kept only when they came encrypted; a lost connection or a time limit during sign-in is not tried again; after the hand-over only a whole reply counts.
- Question 1 (an IPv6 number as the mail server): put to the product owner with the recommendation that build 2 refuses it; it is about what an administrator may enter and what they are told.
- Question 2 (a reply that is a number alone, such as `250`): ruled, accept it, as RFC 5321 section 4.2 allows. A point of the mail standard, not of security or wording, so it is ruled here; the product owner was told and can overrule it. Build 3 makes the change in `replyIn` with its test; this amends the frozen reply form of this build spec for that one case.
- The review's fixes and rejections: accepted as the log gives them. The fixes were not reviewed a second time.
- Leftover note 1: to build 2's brief. Notes 2 and 3: to build 3's brief. Note 4: to build 4's brief. Notes 5 and 7 (a connection left open at the server; `openssl` needed for the server tests, to be said in the README): to build 5's brief. Note 6 (after "not confirmed" the message may still arrive): a limit, to be recorded with the story's limits at the whole-story review.
- My own note, for the whole-story review: with a user name and a password near their 256-character limits, the `AUTH PLAIN` line passes the 512 bytes RFC 5321 gives a command line; servers commonly accept more, not shown.
- Not verified: Linux and CI; the self-hosted smoke run after the review's fixes; and everything only the real run on Cloudflare can show (encryption as a second step on port 465, a wrong certificate refused there, a provider accepting the sign-in, a message arriving).
