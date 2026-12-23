# Story 1.18: deferred intake (frozen 2026-12-18)

`deferred-work.md` and `accepted-limits.md` at `9fff12e` were searched for "1.18", "R13", "SMTP" and "next deployed run". Line numbers are those files'. At the freeze, lines 1 to 6 below were written to `deferred-work.md` under "Deferred from: story 1.18 spec (2026-12-18)". Line 7 waits for build 4 and line 8 until the story is done.

## Rows that name story 1.18

| Row | Item | Verdict |
|---|---|---|
| DW 1260, 1506 | The SMTP password goes to story 1.18 | **Taken**: build 2 (D-7, D-8, D-13) |
| DW 1510–1513 | SMTP is a second sender with its own fields, its 10 and 30 seconds (CA-42) and a private-network setting; its errors follow 1.17's D-3 | **Taken**: builds 1 to 3 and 5 (D-3 to D-5, D-9, D-10, D-16) |
| DW 1551–1555 | A stored service an older build does not know makes the whole settings read fail | **Taken**: build 2 (D-14). It protects versions from this one on; limit 10 says what it cannot |
| DW 1585–1590 | A browser may offer to save Settings' secrets | **Taken**: build 7 (D-18), which looks in real browsers first |
| DW 1612–1617 | Self-hosted sending has no standing check | **Taken**: build 5 (D-20); then story 2.24, as the row says |
| DW 1640–1644 | The service key's rule repeats the map key's; write the shared part once when a third secret comes | **Taken**: build 7. Build 2 adds the password's rule beside them |
| DW 1645–1649 | The invite panel keeps its own outcomes and 25 seconds | **Taken**: build 7 (D-10's wait, one list) |
| DW 543–549 | Whether the clock read after a password hash in the installation object differs from the request's time; to be measured on the next deployed run | **Taken** (D-1, D-21), if the run gets its go-ahead: build 4 (D-21). Else handed to the first Epic 10 run |
| DW 785–790 | Story 1.8's test routes answer 404 on a real deployed installation | **Taken** (D-1, D-21), if the run gets its go-ahead: build 4 (D-21). Else handed to the first Epic 10 run |
| DW 361–371 | The exit code of a failed `wrangler secret put` | **Nothing to take**: closed by story 1.6's spec 9 |
| AL 341, 395 | The same two deployed-run questions | As DW 543 and 785 |
| AL 500 | 1.17's limit 1: only Resend and Postmark | **Taken**: builds 2, 3, 6 |
| AL 524 | 1.17's limit 27: self-hosted sending not checked by CI | **Taken**: build 5 |

If the gate fails, or the run is not made after all, build 4b takes DW 1551, 1585 and 1612 (for the HTTP services) and build 8 closes the SMTP rows with the result; DW 1640 and 1645 then wait for a third secret or sender.

## Open rows near this story, not taken

| Row | Item | Verdict |
|---|---|---|
| DW 1556–1567 | The counts and links trust the machine's clock | **Not taken**: story 2.26. This story's time limits measure from the same clock but only within one send |
| DW 1591–1597 | A failed browser test's trace holds generated keys | **Not taken**: story 10.1. The generated SMTP password joins them; it reaches only the local test server |
| DW 1651–1655 | On Settings a read started before a Reload can overwrite what it showed | **Not taken**: no owner, and not about email's service |
| DW 1514–1530 | Tokens, the key file, the visitor's address | **Not taken**: stories 1.19, 2.21 to 2.23 |

## Dated lines

1. Architecture, for the orchestrator after a pass (no build edits it): AD-16's list gains outgoing TCP sockets (D-24), AD-18 gains the SMTP implementation, and R13's row its result. After a failure: AD-18 and R13's row record it.
2. Story 2.21: "The image must let an operator fill in story 1.18's commented network block of `config.capnp` (one address, one certificate file) without rebuilding it, and set `HOST_KIND`. A bundled web server must wait at least 60 seconds for a reply."
3. Story 2.24: "`server-tests/selfhost-email.mjs` (story 1.18) becomes one of the self-hosted suite's named cases."
4. Story 1.19: "No new route in story 1.18; `settingsEmail` now also carries an SMTP password and stays refused to every token."
5. Epic 8: "`email_smtp` and the password's ciphertext are part of the installation's backup."
6. Epic 9: "A send by SMTP may take 50 seconds (story 1.18, D-10), so an update that waits for the job waits longer than story 1.17 assumed."
7. If D-1's run is not made: DW 543 and 785 go to the first Epic 10 run.
8. `accepted-limits.md`, when the story is done: the limits of `decisions.md`; its rows 500 and 524 closed or reworded.
