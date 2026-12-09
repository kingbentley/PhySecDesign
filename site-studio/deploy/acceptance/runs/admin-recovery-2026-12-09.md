# Administrator recovery on Cloudflare: run record

Story 1.13, spec 5 (criterion 14, D-14). Written by `deploy/acceptance/admin-recovery.mjs`. It holds no code, password, hash, key, set-up code, cookie or address.

- Date: 2026-12-09 (started 2026-12-09T12:10:02.258Z, finished 2026-12-09T12:11:24.343Z)
- Wrangler: 4.164.0
- Worker: site-studio-test-113b
- Result: PASS (exit code 0)
- Account check: pass (accounts 1, test account present: yes)
- Worker absent before the deploy: yes (listing exit 1)
- Deploy: exit 0, timed out no, set-up code lines 1, deployment key lines 1, address reported yes, the Worker's workers.dev address yes
- Set-up: status 200, retries 1

## Runs

Seconds are counted from the recovery command's exit to the use's success reply; a use is posted once a second for at most 60 seconds, and a run passes when its use succeeds within 60 seconds of the exit.
Replies in the window: `admin_recovery_replaced`, `admin_recovery_not_issued`, `admin_recovery_code_wrong` and `admin_recovery_wait` are expected and noted; "no answer" and `signin_busy` are transport or load noise: they are listed as transient with their counts and do not fail a run, though the 60-second limit still holds; any other reply (any other "status n" included) is listed as unexpected and fails the run.
Second use: one more use of the same code must be refused. The spec's matrix names `admin_recovery_used`; as built (D-4) a used current code answers `admin_recovery_not_issued`, and `admin_recovery_used` goes only to the loser of two uses at once. Either counts as refused (ruled 2026-12-09). `admin_recovery_not_issued` comes from a Worker copy holding the current code, or from a copy still holding no code at all, as copies can while the first code spreads (run 1).
`admin_recovery_replaced` on the second use comes from a Worker copy still holding an older code: the installation refuses that code as replaced before the entered code is compared. It shows the code was not accepted, but not that a copy holding the current code refused it. It counts as refused (ruled 2026-12-09), and the use is then posted again once a second, at most 10 more times, until a copy answers `admin_recovery_not_issued` or `admin_recovery_used`. "Settled" says whether the last reply was one of those two. In runs 2 and 3 that means a copy holding the current code refused the use; in run 1 a settled `admin_recovery_not_issued` may also come from a copy still holding no code, so it shows no more than `admin_recovery_replaced` does. Every reply is recorded in order; any success, and any other reply ("no answer" included: no reply is transient for the second use), fails the run.

| Run | Command exit | Seconds to success | Replies, in order | Transient replies | Unexpected replies | Pass | Second use, replies in order | Second use settled | Second use refused | Command timed out | Code lines |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0 | 1.5 | admin_recovery_not_issued, ok | none | none | pass | admin_recovery_not_issued | yes | pass | no | 1 |
| 2 | 0 | 1.6 | admin_recovery_not_issued, ok | none | none | pass | admin_recovery_not_issued | yes | pass | no | 1 |
| 3 | 0 | 3.5 | admin_recovery_not_issued ×3, ok | none | none | pass | admin_recovery_not_issued | yes | pass | no | 1 |

- Second uses settled: 3 of 3 tried (a second use refused only by copies holding an older code still counts as refused)
- Sign-in with the newest password: status 200, second step asked: no, pass
- Worker deleted: yes (delete exit 0, confirmed gone: yes)
