---
title: 'Story 1.18, spec 1a: The message as SMTP carries it'
type: 'feature'
created: '2026-12-18'
status: 'draft'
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

> **Touches no secret, access rule or network: a Sonnet implementer may build it if the product owner agrees (D-23). Owns no criterion; supports 18.**
> **Draft: not ready for `bmad-build` until the decisions it builds to are ruled.**
> Does not start before D-1 is answered (with D-1 (c) it is not built).

## Intent

**Problem:** The messages exist only in the form the two HTTP services take.

**Approach:** One function that writes a message as mail text. Nothing calls it yet. Builds to D-12.

## Boundaries & Constraints

**Always:**
- `EmailMessage` gains the sender's name and bare address beside `from`, made by `messages.ts` from the same cleaning and `mailbox`. What is sent to Resend and Postmark does not change by a byte.
- `server/email/mime.ts`: D-12's headers and base64 text. The date and the random part of `Message-ID` are given to it. Header lines are folded at 76 characters; an encoded word never splits a character.
- A header value holding a line break or a NUL is a fault, thrown: no accepted input can make one (`messages.ts` cleans, `shared/setup.ts` refuses), and the check stays in case one day it can.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change a message's words.
- Add HTML or a dependency.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| The text | a line of one dot, 2,000 characters in one line, emoji, right-to-left text, a link | the same text after decoding; no line over 78 characters |
| Names | quotes, a comma, only non-ASCII, 80 characters, none left after cleaning | one valid `From` and `Subject`, read back as written |
| Addresses | a quoted part before the "@"; a non-ASCII one | one address in `From` and `To` |
| CR, LF, NUL | each, in a name, subject and address given directly | a fault; nothing returned |
| HTTP services | each of the four messages | the request bodies as before |

## Code Map

New `server/email/mime.ts`, `server-tests/mime.test.ts`; `server/email/messages.ts`, `server/email/sender.ts` (the type).

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; story 1.17's email tests pass unchanged. Each change to an earlier test is listed in the build record with its reason.
