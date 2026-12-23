---
type: story
title: "CI: retry the browser install step when the runner has no Ubuntu package source"
after: []
---

# CI: retry the browser install step when the runner has no Ubuntu package source

## Description

**Problem:** The "Install the browser" step of the `browser-shard` job in `.github/workflows/test.yml` (`npx playwright install --with-deps <browser>`) sometimes fails within seconds, before any test runs: Playwright's `apt-get update` fetches only `packages.microsoft.com`, so `apt-get install` cannot find the font and library packages and exits 100. It happened on three AWS-hosted runners of the `ubuntu-26.04` image (jobs 148492081133 on 2026-12-09, 149529445564 and 149552004349 on 2026-12-10), where apt never read `/etc/apt/apt-mirrors.txt`, the source that normally points at a regional EC2 Ubuntu mirror; 37 other AWS-hosted and every Azure-hosted browser shard in the last 40 runs installed fine, and a rerun of each failed job passed. The project owner decided (2026-12-10) to make the step retry, in its own small pull request into `develop`.

**Approach:** Keep the step and its name; replace its one command with plain shell that, up to three times, runs `sudo apt-get update` and then the same Playwright install, stopping at the first success. A failed try prints one line saying which try failed, followed by one line listing the apt sources the runner has, so the next occurrence shows whether the missing source came back between tries; tries one and two are followed by a pause, and the step fails only when the third try fails. No third-party action; `runs-on`, the shard matrix, caching and which jobs run stay as they are. No other step in the workflow installs system packages or browsers.

## Requirements

Verify: the change does what the approach above says. The version 6 record states no separate criteria; its Implementation Notes say what was checked.

## References

- plan — _bmad-output/backlog/story-ci-browser-install-retry-plan.md
