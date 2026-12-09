> **Failed first run, kept as evidence; otherwise the runner's output unchanged.** It failed only because run 3's repeat use was refused with `admin_recovery_replaced` (a Worker copy still holding the older code), which the runner then did not count as refused; the runner was corrected afterwards in commit 5417e0d (ruling of 2026-12-09).
# Administrator recovery on Cloudflare: run record

Story 1.13, spec 5 (criterion 14, D-14). Written by `deploy/acceptance/admin-recovery.mjs`. It holds no code, password, hash, key, set-up code, cookie or address.

- Date: 2026-12-09 (started 2026-12-09T11:40:19.782Z, finished 2026-12-09T11:41:47.253Z)
- Wrangler: 4.164.0
- Worker: site-studio-test-113a
- Result: FAIL (exit code 1)
- Account check: pass (accounts 1, test account present: yes)
- Worker absent before the deploy: yes (listing exit 1)
- Deploy: exit 0, timed out no, set-up code lines 1, deployment key lines 1, address reported yes, the Worker's workers.dev address yes
- Set-up: status 200, retries 1

## Runs

Seconds are counted from the recovery command's exit to the use's success reply; a use is posted once a second for at most 60 seconds, and a run passes when its use succeeds within 60 seconds of the exit.
Replies in the window: `admin_recovery_replaced`, `admin_recovery_not_issued`, `admin_recovery_code_wrong` and `admin_recovery_wait` are expected and noted; "no answer" and `signin_busy` are transport or load noise: they are listed as transient with their counts and do not fail a run, though the 60-second limit still holds; any other reply (any other "status n" included) is listed as unexpected and fails the run.
Second use: one more use of the same code must be refused. The spec's matrix names `admin_recovery_used`; as built (D-4) a used current code answers `admin_recovery_not_issued`, and `admin_recovery_used` goes only to the loser of two uses at once. Either counts as refused (ruled 2026-12-09); the reply actually seen is recorded. No reply is treated as transient for the second use.

| Run | Command exit | Seconds to success | Replies, in order | Transient replies | Unexpected replies | Pass | Second use | Second use refused | Command timed out | Code lines |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0 | 5.5 | admin_recovery_not_issued ×5, ok | none | none | pass | admin_recovery_not_issued | pass | no | 1 |
| 2 | 0 | 6.5 | admin_recovery_not_issued ×6, ok | none | none | pass | admin_recovery_not_issued | pass | no | 1 |
| 3 | 0 | 3.6 | admin_recovery_not_issued ×3, ok | none | none | pass | admin_recovery_replaced | FAIL | no | 1 |

- Sign-in with the newest password: status 200, second step asked: no, pass
- Worker deleted: yes (delete exit 0, confirmed gone: yes)
