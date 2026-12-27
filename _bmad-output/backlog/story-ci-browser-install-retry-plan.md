---
ticket: "story-ci-browser-install-retry"
title: 'CI: retry the browser install step when the runner has no Ubuntu package source'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The "Install the browser" step of the `browser-shard` job in `.github/workflows/test.yml` (`npx playwright install --with-deps <browser>`) sometimes fails within seconds, before any test runs: Playwright's `apt-get update` fetches only `packages.microsoft.com`, so `apt-get install` cannot find the font and library packages and exits 100. It happened on three AWS-hosted runners of the `ubuntu-26.04` image (jobs 148492081133 on 2026-12-09, 149529445564 and 149552004349 on 2026-12-10), where apt never read `/etc/apt/apt-mirrors.txt`, the source that normally points at a regional EC2 Ubuntu mirror; 37 other AWS-hosted and every Azure-hosted browser shard in the last 40 runs installed fine, and a rerun of each failed job passed. The project owner decided (2026-12-10) to make the step retry, in its own small pull request into `develop`.

**Approach:** Keep the step and its name; replace its one command with plain shell that, up to three times, runs `sudo apt-get update` and then the same Playwright install, stopping at the first success. A failed try prints one line saying which try failed, followed by one line listing the apt sources the runner has, so the next occurrence shows whether the missing source came back between tries; tries one and two are followed by a pause, and the step fails only when the third try fails. No third-party action; `runs-on`, the shard matrix, caching and which jobs run stay as they are. No other step in the workflow installs system packages or browsers.

</frozen-after-approval>

## Implementation Notes

- Cause, confirmed from the logs (read-only `gh`): on the three failed hosts the install's `apt-get update` printed only four `packages.microsoft.com` lines and no `Mirrorlist` or Ubuntu archive line at all, so the Ubuntu source was absent from apt's configuration, not unreachable (no `Err:` or `Ign:` lines). Passing AWS hosts print `Get:1 file:/etc/apt/apt-mirrors.txt Mirrorlist` and then `<region>.ec2.archive.ubuntu.com`; passing Azure hosts the same with `azure.archive.ubuntu.com`. All three failures were on the same image version (20261207.23.1, provisioner 20261207.648) as passing jobs.
- Whether the retry can help is not shown: if the host writes its mirror source a little late (a race with provisioning), a later `apt-get update` picks it up; if the host never gets it, all three tries fail and only a rerun (a new host) helps. The logs cannot tell these apart, so the pauses are generous for a race (20 s, then 40 s) and each failed try prints the sources it saw, which settles the question the next time it happens.
- Not done, by decision: no step that writes an Ubuntu source itself when it is missing. That would work on a host that never gets one, but it is a larger change than was asked for and would hard-code a mirror; it is a recommendation in the report if the diagnostic line shows the source never arrives.
- Built in the worktree `ci-shard-browser-jobs-2ab8d8`, branch `claude/ci-browser-install-retry-739d76`, cut from `origin/develop` at `eef1f08c91614aaa1409c01f7aa38da6bd0cd05f`. No Jira item was looked up or created for this fix; the pull request title needs a key if one is assigned.
- The job's `runs-on: ubuntu-latest` resolved to the `ubuntu-26.04` image (20261207.23.1) on every job read; the image facts above hold only while that label points there.
- The diagnostic grew from the one line the Intent names to two (review finding BH1): the source lines (`deb `, `URIs:`, `Enabled:`) and the contents of `/etc/apt/apt-mirrors.txt`, or `missing`. A pass on try 2 or 3 prints a notice and the same two lines (BH3). Pauses are 20 s after try 1 and 40 s after try 2, so the worst case adds two installs and 60 s.
- The step's `sudo apt-get update` repeats the one `playwright install --with-deps` runs itself; on a healthy runner try 1 refreshes the lists twice (a few seconds). Kept because the brief asks the step to refresh them on every try.
- Verified locally: the workflow parses (Python `yaml`; jobs, step names, `runs-on` and matrix unchanged); `bash -n` on the extracted step script; the script run under `bash -e` with stand-ins for `sudo`, `npx` and `sleep` passes on try 1 (exit 0), passes on try 3 after two failed installs (exit 0, two warning lines, one notice), fails after three failed installs (exit 1, three warning lines), and recovers from a failed `apt-get update` on try 2 (exit 0); the grep and mirror-list lines checked against a stand-in apt tree. Not verifiable here: the step on a real runner and the retry path on a runner with the fault. The pull request's own CI run shows only that the step still works on a healthy runner.

## Review Triage Log

One reviewer, the workflow's Blind Hunter (BH), on `opus` at medium effort.

- BH1 the sources line shows `URIs: mirror+file:/etc/apt/apt-mirrors.txt` on healthy and broken hosts alike, so it cannot tell a missing mirror list from a present one — medium, real; patched: the mirror list's contents (or `missing`) are printed too.
- BH2 the grep counts deb822 stanzas marked `Enabled: no` — low, real; patched by also printing `Enabled:` lines (one more alternative in the pattern).
- BH3 a pass after a failed try leaves no record of which try passed or the sources it saw — medium, real; patched: a `::notice::` line and the two diagnostic lines on a pass after try 1.
- BH4 the added `sudo apt-get update` is redundant on try 1 and is a new way for a try to fail — low; rejected: the brief asks for the refresh on every try; a failed refresh only moves on to the next try; cost recorded in these notes.
- BH5 the spec says nothing about how the change was checked — low, real; patched (these notes).
- BH6 the spec records no branch, base commit or Jira key — low, real; patched for branch and base; the Jira key is left to whoever opens the pull request (this session does not touch Jira).
- BH7 the fallback (writing an Ubuntu source when none exists) has nowhere to live after merge — low; rejected for this change: `deferred-work.md` is in scope only for an existing entry about this failure, and none exists; carried in the session report as a recommendation.
- BH8 the spec names the image `ubuntu-26.04` while the job says `ubuntu-latest` — low, real; patched (these notes).
- BH9 the step has no `timeout-minutes` of its own — low; rejected: a hanging install was already bounded only by the job's 45 minutes before this change, and the retry adds at most two installs and 60 s; a step timeout is a separate choice.
- BH10 the workflow comment states "start with no Ubuntu source" as fact and cites an untracked spec — low, real; patched: the comment now says the source was absent when the step ran and that late-or-never is unknown; the spec is committed with the change.
