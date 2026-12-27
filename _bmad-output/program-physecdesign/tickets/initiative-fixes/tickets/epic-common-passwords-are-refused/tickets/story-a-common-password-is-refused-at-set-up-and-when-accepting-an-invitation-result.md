---
title: "A common password is refused at set-up and when accepting an invitation"
ticket: 1
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "ae250b36950a8c73d9a66eb217d39485939e2e44"
---

# A common password is refused at set-up and when accepting an invitation: result

Paths are under `site-studio/`. Jira: SCRUM-431.

## What was built

- `server/auth/commonPassword.ts`: `isTooEasyToGuess` refuses a password of the list, one repeated character or a simple run. `server/auth/comparedPassword.ts`: the form compared (NFKC, then small letters one code point at a time).
- `server/auth/common-passwords.txt`: the list, made by `scripts/make-common-passwords.mjs`, kept with LF line ends (`.gitattributes`).
- `shared/refusal.ts`: `password_too_common`, status 400, "This password is too easy to guess. Choose another."
- `server/api/handlers.ts`: set-up asks before the attempt with the code is counted; accepting an invitation asks beside the comparison with the email. `passwordTooCommon(field)` answers the refusal.
- Set-up and invitation pages: the line at the password field, announced through `AnnouncedLine` (`src/ui/Field.jsx`); every field read-only while sending; focus moved after the line is drawn. Set-up's hint reworded.
- Set-up: a request with no reply in 30 seconds, a success that cannot be read, or a 5xx with no code the page knows, is told as "Your password may have been set" with sign-in.
- Set-up remembers a request that may have completed it, a dropped connection included, across later refusals. "Set-up is already complete" then adds "An earlier request of yours may have completed set-up. If it did, sign in with the email and password you sent then." and its link reads "Sign in".
- `THIRD_PARTY_NOTICES.md`, AD-12 and `cloudflare-limits.md`.

## The list

- Source: SecLists, release 2026.2, commit `145f1f45ba7bc5fd6b3966d3a79bf95654deb20e`, `Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt`, MIT. Git blob `e5e73232c8f4f53edfe9c0fd699f415da8a336e3`, SHA-256 `424a3e03a17df0a2bc2b3ca749d81b04e79d59cb7aeec8876a5a3f308d0caf51`.
- The fallback was not needed and is not in the list.

The list was made again on 2026-12-27, after the reviews of the whole story (see "The findings of the later reviews" in the second part's result file). It now stops at line 755,994 of the source: what follows is the source's last, least frequent group, cut off in the middle. It also leaves out the shape of a person's name or user name. The first list had the first 20,000 entries that qualified (last entry on line 797,085).

| Lines | Number |
| --- | --- |
| Read | 755,994 |
| Not valid UTF-8 | 0 |
| Under 12 characters | 740,317 |
| Over 128 characters | 0 |
| Already taken | 142 |
| With "@" | 25 |
| A web address | 6 |
| A payment card number | 31 |
| Two runs of letters joined by "." or "_" | 71 |
| Taken | 15,402 |

- The last entry taken is on line 755,989.
- `passwordpassword` came from the source. `correct horse battery staple` is not in the list.
- Server build (`dist/worker/index.js`): 901,863 bytes before story 12.2, 1,136,750 with the present list and both parts (+234,887). Gzipped (`gzip -9`): 205,839 before, 328,921 now (+123,082). The list file is 216,226 bytes. With the first list the build was 1,208,464 bytes.
- The first check, which makes the list ready: about 2 to 4 ms under Node on the workstation for the present list. Not measured on Cloudflare.
- Fixed test passwords run against the check: two in `server-tests/signin-routes.test.ts`, sent to set-up, were one character repeated and were changed. `correct horse battery staple` and the other passphrases are not refused.

## Verification

| Ticket row | Check | Result |
| --- | --- | --- |
| E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-13; INV-1; INV-2 (server) | `server-tests/common-password.test.ts` | Pass |
| E02-REQ-06 (the list) | the same file | Pass |
| E02-REQ-06 (the script) | `tests/make-common-passwords.test.mjs` | Pass |
| E02-REQ-14, E02-REQ-15, E02-REQ-16, E02-REQ-17; no answer, then a refusal | `browser-tests/setup.spec.mjs`, `invitation.spec.mjs`; `server-tests/setup-client.test.ts`, `tests/invitation-client.test.mjs` | Pass, both browser projects |
| E02-REQ-19 | Read `THIRD_PARTY_NOTICES.md` | Source, commit, licence, copyright line |
| INV-2, the list in no browser file; set-up self-hosted | `npm run smoke:selfhost` (`deploy/selfhost/smoke.mjs`) | Pass |

Faults put in and seen to fail: the handlers' checks off; the live region off, hidden while empty; focus moved before the line was drawn; the fields not read-only.

## Decisions

Claude, accepted on the product owner's instruction.

- Ruling: ".com" anywhere in an entry reads as a web address, other endings only where no letter follows - an address is often joined to more - a few harmless entries are left out with them.
- Ruling: the source is read up to line 755,994, not until a count is reached - its last, least frequent group, cut off in the middle, adds little where attempts are limited, and many entries there look like private people's names - fewer passwords are refused (15,402 instead of 20,000).
- Ruling: two runs of letters joined by one "." or "_" are left out - the shape of a person's name or user name - a few harmless entries go with them.
- Ruling: a card number may be grouped with spaces or dashes - grouping does not make it less of one - none of note.
- Ruling: the script would fill from the fallback only up to 10,000, and adds `passwordpassword` on top if the source lacks it - both unused with this source.
- Ruling: the list is imported as text (`?raw`) and made a set at its first use - a build needs no generated code.
- Ruling: the built files are checked by the self-hosted smoke test - CI builds after the unit tests, so a unit test there would see no build.
- Ruling: only this refusal is announced; the other password lines are as before.
- Ruling: every field of both forms is read-only while sending, and set-up has a 30 second limit - an answer must not be shown beside something that was not sent - a very slow server is told as "may have been set".
- The notice carries the MIT permission text in the usual words and the copyright line as the epic gives it; the licence file of SecLists itself was not fetched.

## Review

All reviewers were started on `opus` at high effort; each reported Opus 5.6 and could not see its effort setting.

1. The build's review (two passes, one reviewer): the failing sign-in test, a misplaced comment, two out-of-date comments. Fixed.
2. A separate `bmad-code-review` (seven subagents): 4 medium and 6 low. All fixed.
3. Of the fixes: 4 low and 2 notes. Fixed.
4. Of those fixes: 4 low. Fixed, but for the dropped connection at set-up, fixed after the next review.
5. A further review of `ae250b3..5ff93e6` by a fresh Opus 5.6 agent: 3 low and 1 test gap. All fixed, `AnnouncedLine` added to the shared parts in `site-studio/AGENTS.md` among them. Reviewed by the sixth.
6. A second review of part 1 (`06485a7`), by a fresh Opus 5.6 agent: 4 low, all settled. (a) The browser test looked for the absence of the "An earlier request of yours" line before the heading was drawn, so it could not fail: moved after it, with the link's text checked. (b) A 5xx whose code the page does not know was told as "could not be completed": it now counts as "may have been set", as a 5xx with no readable code does. (c) The deferred entry of the earlier review named two faults and one was fixed. Fixed: set-up remembers a request that got no answer, a dropped connection included, and a later "already complete" says so. Accepted: the message for a dropped connection itself stays without a sign-in link, because it asks the person to try again and the next try says it (`accepted-limits.md`, story 12.2 row 1; the orchestrator's ruling). (d) The manual's row for "Set-up is already complete" now says that the reader's own earlier request may have completed it. The fixes of this item (`777017d`) were in the range of the second part's build review, which found no fault in them.

## Not verified

- No screen reader and no real phone. A line may be heard twice when focus also moves to the field.
- Nothing was deployed: Cloudflare's size and start-up limits are as the epic records them.

## The build on Windows

`npm run build` fails at times with "remove ...\esbuild-...: The process cannot access the file because it is being used by another process". Not fixed.

- Cause: esbuild (`node_modules/esbuild/lib/main.js`) passes an input over 1 MiB to its service through a file in the temporary folder, and removing that file fails when something else on the computer holds it. What holds it was not found. Vite's `vite:esbuild-transpile` step takes that path for every chunk over 1 MiB.
- It is mostly the client's step, not the server bundle's. The client's chunk is 2,730,770 bytes before that step, and every file left behind that was looked at (14, before the later trials) had that size. Every failure seen on 2026-12-27 came after the server bundle had been built. The client's chunk does not hold the list, so this part is older than story 12.2.
- The server bundle went over 1 MiB with the list and takes the same path; no failure of it was seen.
- Tried: a build target of "esnext" for the server bundle alone. It takes away only the server's step, lowers nothing differently (esbuild gave the same code for "es2024" and "esnext"), and leaves the failure that was seen. It was not kept.
- Tried without committing anything. How often it fails varies: many builds in a row passed, then 7 of 8 and, in another run, 4 of 5 failed. In that time, retrying the step was not enough (1 build in 6 failed after 19 retries), and with the temporary folder of the build set to `node_modules/.tmp` no build failed (14 of 14, set from the shell or from a trial configuration). See `deferred-work.md`, "story 12.2, the build on Windows".

## For the second story

See `deferred-work.md`, "story 12.2, first part".
