# The activity export on Cloudflare: run record

Story 1.14, spec 6 (criterion 17, D-17). Written by `deploy/acceptance/activity-export.mjs`. It holds no password, set-up code, deployment key, cookie or address.

- Date: 2026-12-10 (started 2026-12-10T14:53:44.926Z, finished 2026-12-10T14:56:31.930Z)
- Commit: b9a0a74002d70ce6482f4c0bb90a914268087bfc (local changes in site-studio/, run records aside: no)
- Wrangler: 4.164.0
- Worker: site-studio-test-114
- Result: PASS (exit code 0)

## Export

- Rows exported: 100,003 (the log's size just before the export: 100,003, before the seed: 2; the rows must equal the size, which must be at least 100,000 and at least the size before the seed plus 100,000)
- Export time: 12.5 s (limit 15 minutes), downloaded yes, timed out no, header yes: pass
- Seed time: 19.2 s for 100 of 100 calls of 1,000 (100,000 entries): pass

## Steps

- Account check: pass (accounts 1, test account present: yes)
- Worker absent before the deploy: yes (listing exit 1)
- Deploy (built with SITE_STUDIO_ACTIVITY_SEED=1): exit 0, timed out no, set-up code lines 1, deployment key lines 1, the Worker's workers.dev address yes
- Set-up: status 200, retries 1
- Sign-in through the API: status 200, signed in yes
- Worker deleted: yes (delete exit 0, confirmed gone: yes)
- Rebuilt without SITE_STUDIO_ACTIVITY_SEED: yes (exit 0, timed out no, seed route in dist/worker/: no)
