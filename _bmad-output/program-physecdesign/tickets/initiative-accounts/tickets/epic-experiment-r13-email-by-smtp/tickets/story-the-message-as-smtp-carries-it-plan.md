---
ticket: "1a"
title: 'Story 1.18, spec 1a: The message as SMTP carries it'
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

> **Touches no secret, access rule or network: a Sonnet implementer may build it (D-23). Owns no criterion; supports 18.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**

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

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; story 1.17's email tests pass unchanged. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-18 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 6), Verification Gap (V, 4). M1 and M2 are the building session's own. None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| M1 | A plain name or subject holding `=?` is written as it is, so a reader decodes it | medium | `=?UTF-8?B?SGk=?=` read back as "Hi"; the matrix says "read back as written" | patch, before the review: written as encoded words |
| M2 | `WORD_MAX` was declared and never used | low | One use in the file, its declaration | patch: removed |
| B1, E3 | The text's line breaks went into the base64 as bare LF | medium | `messages.ts` joins with LF; RFC 2045, section 6.8 asks for CRLF before encoding | patch: every line break is written as CRLF. See the first note of the build record |
| B2, E1, V4 | A date outside JavaScript's range wrote "undefined, NaN"; the refusal was untested | low | 1e300 is finite, its `Date` is not a time | patch, with tests for NaN, Infinity and 1e300 |
| E2 | A year under 1900 or over 9999 writes an invalid `Date` | low | The caller gives the present time | rejected |
| B3, E5 | The random part could begin, end or double a dot | low | "..a." passed | patch: no dot is accepted. Its length is the caller's and is not limited |
| B4 | `Message-ID`'s domain may end with a dot or be non-ASCII | low | `shared/setup.ts` refuses an address ending with a dot. A non-ASCII domain needs `SMTPUTF8` for `From` already | rejected; the fallback's test is V3 |
| B5 | Addresses are trusted, and the file did not say so | low | `mailbox` makes both addresses of every message; `From`, `To` and the faults are the spec's | patch: one comment. No second check |
| B6 | An address over 998 characters makes a line over the limit | low | An address has at most 254 characters; only percent-encoding or quoting a deliberately odd one gets there, and no server takes that address | rejected |
| B7 | A long non-ASCII subject starts on its header's second line | maybe-false, low | Valid by RFC 5322. No software that fails on it was shown; a real mailbox would settle it | rejected; note for build 4 |
| B8 | Folding counts characters, not bytes | low | Only a raw non-ASCII address differs, and it cannot be folded | rejected |
| B9 | The result is a string; nothing said it must be encoded as UTF-8, or tells when `SMTPUTF8` is needed | low | True; build 1b has the addresses and D-12's rule | patch: one comment; note for build 1b |
| B10 | `from` repeats `fromName` and `fromAddress` | low | The spec asks for them beside `from`; one function in `messages.ts` makes all three | rejected |
| B11 | The test's reader hid a repeated header | low | A `Map` kept the last one | patch: it fails on a repeat |
| B12 | Three comments or titles did not match the code | low | True | patch |
| B13 | Untested: lone surrogate, extra spaces, 72 and 73 characters, a text over 32 KB, an exact raw header | low | True | patch: tests added |
| E4 | A lone surrogate in an address becomes U+FFFD | low | Such an address names no mailbox; the HTTP services get the same | rejected |
| E6 | Story 1.17's tests were changed | false | The spec allows listed changes; they are listed below | rejected |
| V1 | An encoded sender name inside double quotes would pass the tests | medium | The reviewer's changed copy passed all tests | patch: exact raw `From` |
| V2 | Headers were checked at 78, not 76, and no long address | low | Two changed copies passed | patch |
| V3 | The clean-up of `Message-ID`'s domain was untested | low | Three changed copies passed | patch: three exact values |

## Build Record

Built 2026-12-18 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-18-build-1a-1573e8`, from `story/1.18` at `89932ed` (the review's diff starts there, not at the frontmatter's `baseline_commit`). Implementation and review fixes by one subagent on `sonnet` (Sonnet 5.5, as it reported; D-23); the removal of `WORD_MAX` (M2) by the building session. The reviewers reported Opus 5.5; no subagent could see its effort level. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **For a ruling: line breaks.** The matrix asks for "the same text after decoding". The decoded text is the same but for its line breaks, which are CRLF, as RFC 2045 asks for; the tests compare on that reading. Taking it back is one line in `bodyOf` and the tests' `crlf`.
- **Tests first:** `mime.test.ts` did not load, `mime.ts` being absent (no single test could fail yet). For M1, 1 of 43 failed, "Hi" for `=?UTF-8?B?SGk=?=`. For the review's fixes, 11 of 57 failed, 3 of them through faults in the new tests themselves, then put right.
- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,329 passed; `npm run test:server` 98 files, 1,808 passed; `npm run build` passed. No browser test was run: nothing on a page changes.
- **The writer:** `mimeMessage(message, { date, random })` answers a string. The spec gives no signature, so this one is the build's choice.
- **Also a fault, beyond the spec:** a date that is no time, and a random part with other than letters, digits, `_` and `-`.
- **Two headers D-12 does not name,** `Content-Type` and `Content-Transfer-Encoding`, without which base64 text cannot be read.
- **Line lengths:** header lines and text at most 76 characters, except an address too long to fit, which stands whole on its own line.
- **An empty sender name** gives `From: <address>` alone.
- **Earlier tests changed,** both in `email-send.test.ts`, none weakened: the `MESSAGE` literal and the three whole-message comparisons of "Names (D-17)" gained `fromName` and `fromAddress`, which the type now requires. The expected request bodies are unchanged, as are `resend.ts` and `postmark.ts`.
- **For build 1b:** encode the string as UTF-8 before writing it; work out from the two addresses whether `SMTPUTF8` is needed; make the random part without dots. The bare addresses for `MAIL FROM` and `RCPT TO` are `fromAddress` and `to`.
- **For build 4:** no real mail program has read this output. A subject with other than ASCII characters, long enough to start on its second line (B7), would be worth having in the run.

## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

Checked by reading the report and the product code of `d0e77ef` line by line (`mime.ts`, `messages.ts`, `sender.ts`); the tests were read by their list, not line by line. The session's checks were not run again (the merged tree equals the tested tree).

- The build: accepted. Nothing calls `mimeMessage` yet, and what goes to Resend and Postmark is unchanged.
- CRLF line breaks in the text: ruled as built. RFC 2045 requires them for text in base64, and "the same text after decoding" is read as the same words and lines. This is a point of the mail standard, not of visible wording, so it is ruled here; the product owner was told and can overrule it.
- The review's fixes and rejections: accepted as the log gives them. The fixes were not reviewed a second time.
- Leftover notes 1 and 2 (UTF-8 encoding, `SMTPUTF8` from the two addresses, a random part without dots, the writer's signature): go to build 1b's brief. Note 3 (a long accented subject in the real run): goes to build 4's brief. Note 4 (`Content-Type` and `Content-Transfer-Encoding` beside D-12's list): accepted, base64 text cannot be read without them.
- Not verified: no real mail program, server or independent parser has read the output; build 1b's throwaway server and build 4's real run are the first to.
