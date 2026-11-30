---
title: 'Codacy findings: vite and build-time advisories, local dev server, noise (SCRUM-245)'
type: 'bugfix'
created: '2026-11-29'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Codacy reported 58 security findings (Jira SCRUM-239 to SCRUM-244, triage on SCRUM-245). One is real: `vite` 6.4.2 and the `launch-editor` copy bundled in it carry seven advisories that matter because the dev server bound to `0.0.0.0`, so anyone on the same network could reach it while `npm run dev` ran. Eight more advisories sit in build-time packages. About half of the rest are false alarms in folders that are not the product.

**Approach:** Pin `vite` to 6.4.6 (the fix inside major 6) and refresh the lock file, with no major bump and no `--force`. Bind the dev server to `127.0.0.1` by default, with LAN access only by an explicit `--host` and the opt-in documented. Deny `.dev.vars*` and `.local/` to the dev server. Make the asset content-type lookup ignore inherited property names. Exclude `experiments/`, `site-studio/qa/` and `_bmad-output/` from Codacy with a repository-level `.codacy.yaml`. Rulings (Claude, accepted on Kevin's instruction, 2026-11-29): bind to 127.0.0.1 with an explicit opt-in; false alarms are not "fixed" in code; experiment scripts are left alone.

</frozen-after-approval>

## Implementation Notes

Route: `bmad-build`, one-shot (this install has no `bmad-quick-dev`).

### What changed

- `site-studio/package.json`: `vite` 6.4.2 → 6.4.6. `vite` and `@vitejs/plugin-react` moved from `dependencies` to `devDependencies`. Why that is safe: only `vite.config.mjs` imports either. Nothing installs with `--omit=dev`, `--production` or `npm prune` (searched the repository, experiments aside). CI runs a plain `npm ci`. There is no Dockerfile. The build already needs `@cloudflare/vite-plugin`, which was a dev dependency. The self-hosted path runs the built `dist/` under `workerd`. 6.4.6 is the newest 6.x, and `npm audit` puts the advisories at `<=6.4.3`.
- `site-studio/package-lock.json`: `npm install`, then `npm audit fix` (not `--force`). Changed versions: vite 6.4.2→6.4.6, postcss 8.5.16→8.5.34, nanoid 3.3.15→3.3.20, source-map-js 1.2.1→1.3.0, browserslist 4.28.5→4.29.6, baseline-browser-mapping 2.10.42→2.11.41, update-browserslist-db 1.2.3→1.4.0, caniuse-lite, electron-to-chromium, node-releases (data). No major bump, nothing added or removed. The rest of the lock diff is the `dev: true` flag on vite's and the React plugin's own trees.
- `site-studio/vite.config.mjs`: `server.host` changed from `"0.0.0.0"` to `"127.0.0.1"`, with a comment on the opt-in (`npm run dev -- --host`, or `--host <address>`). `vite preview` inherits it. `server.fs.deny` gains `**/.dev.vars*` and `**/.local/**` and keeps its five entries. Nothing depended on `0.0.0.0`. The browser-test servers are `wrangler dev` on fixed ports. `README.md`, `site-studio/README.md` and `.claude/launch.json` already pass `--host 127.0.0.1`. `scripts/` and `deploy/` never start vite. The review API middleware does not read the host.
- `site-studio/server/assets.ts`: one line. `CONTENT_TYPES[extension]` is now read only when `Object.hasOwn(CONTENT_TYPES, extension)`. Before the change, a self-hosted request for `/assets/file.constructor` that the disk service answered as `application/octet-stream` was sent with the header `content-type: function Object() { [native code] }`. The new test showed this failing before the fix. Every listed extension behaves as before.
- `site-studio/server-tests/api.test.ts`: a new test beside the asset test. It checks that `constructor`, `__proto__`, `toString`, `hasOwnProperty` and `valueOf` keep `application/octet-stream`, and that `app.CSS` still gets `text/css`.
- `.codacy.yaml` (new, repository root): `exclude_paths` set to `experiments/**`, `site-studio/qa/**` and `_bmad-output/**`. Tests stay analysed. What was checked, on docs.codacy.com (pages `repositories-configure/codacy-configuration-file/` and `repositories-configure/ignoring-files/`, read 2026-11-29):
  - The file may be named `.codacy.yml` or `.codacy.yaml` and goes at the repository root.
  - It must start with `---`.
  - `exclude_paths` is a top-level list using Java glob syntax, and `dir/**` covers everything in the folder.
  - Codacy reads the file from the default branch. A pull request's new settings count for that pull request's analysis.
  - While the file exists, ignored files set in Codacy's own settings no longer apply. If any were set there, they must be copied into this file. That was not checked: the Codacy CLI has no read command for them.
  - `codacy-analysis validate-configuration` is not installed here, so the file was not validated by a tool.

### npm audit (site-studio)

| | critical | high | moderate | low | total |
|---|---|---|---|---|---|
| Before (lock at `9461019`) | 0 | 5 | 1 | 0 | 6 |
| After | 0 | 0 | 0 | 0 | 0 |

Before: vite `<=6.4.3` (7 advisories: 4 in `launch-editor`, 3 in vite), postcss, nanoid, browserslist, source-map-js (high), baseline-browser-mapping (moderate). After: `found 0 vulnerabilities`. `npm ls` after: vite 6.4.6 (deduped under `@cloudflare/vite-plugin`, `@vitejs/plugin-react` and vitest), postcss 8.5.34, nanoid 3.3.20, source-map-js 1.3.0, browserslist 4.29.6, baseline-browser-mapping 2.11.41.

`experiments/r7-vite-plugin/` pins `vite` 6.4.2 in its `package.json` and lock file. It was left alone by ruling, and the Codacy exclusion covers it.

### Codacy findings, expected effect (file and line from `codacy finding`, 2026-11-29)

These clear on the default branch only after the merge into `main`, and only after Codacy's next analysis there.

| Jira | Total | Cleared by the lock file | Cleared by the exclusion | Left |
|---|---|---|---|---|
| SCRUM-239 Command Injection | 4 | – | 3 (`experiments/r11…`) | 1: `server/api/router.ts:25` |
| SCRUM-240 Cryptography | 26 | – | 19 (6 `experiments/`, 13 `site-studio/qa/backups/`) | 7: `src/App.jsx` 446, 454, 455, 494, 523, 524 (timing-safe compare rule); `src/projectModel.js:46` (weak random) |
| SCRUM-241 HTTP | 6 | – | 3 (2 `experiments/`, 1 `site-studio/qa/`) | 3: `src/reviewClient.js:47`, `src/designReport.js:47`, `deploy/selfhost/smoke.mjs:63` |
| SCRUM-242 Input Validation | 2 | – | 2 (`experiments/r11…/run.py`) | 0 |
| SCRUM-243 Insecure Modules | 18 | 15 (vite 3, launch-editor 4, postcss 2, nanoid 2, browserslist 2, source-map-js 1, baseline-browser-mapping 1) | – | 3: `server/assets.ts:84` (hardened here), `server-tests/helpers.ts:11`, `shared/refusal.ts:38` |
| SCRUM-244 Insecure Storage | 2 | – | 2 (`_bmad-output/…/sprint-status.yaml`, `site-studio/qa/pdf-fixture/…`) | 0 |
| **Total** | **58** | **15** | **29** | **14** |

The 14 left over are for Kevin to mark in Codacy. The triage judged them false alarms or low value:
- the `App.jsx` comparisons are UI state, not secrets;
- `projectModel.js` generates local IDs, not secrets;
- the three fetch calls go to the app's own origin, or to the smoke test's own server;
- `router.ts` and the two object-injection lines look up fixed tables.

`assets.ts:84` is now guarded against inherited names. Codacy's ESLint rule `security/detect-object-injection` flags any `object[variable]`, so it may still report the line and Kevin may need to mark it too.

### Checks (worktree, Windows workstation, 2026-11-29)

- `npm ci`: passed. Before it, the worktree had no `node_modules`.
- `npm run typecheck`: passed.
- `npm test`: 422 passed of 422.
- `npm run test:server`: 757 passed of 757 (46 files). The new asset test failed before the one-line fix and passed after it.
- `npm run build`: passed.
- `npm run test:sites`: 4 passed of 4.
- `npm run smoke:selfhost`: passed.
- Dev server, `npm run dev -- --port 5199 --strictPort`: vite printed only `Local: http://127.0.0.1:5199/`, with no Network line. The one listening socket was `127.0.0.1:5199`. A request to 127.0.0.1 got HTTP 200. A connection to the machine's LAN address on that port was refused.
- Dev server with `--host 127.0.0.2`, a loopback address, so nothing was opened to the network: vite listened on `127.0.0.2:5199`. This shows the command-line `--host` overrides the config.
- After the review's patches, these were run again and passed: `test:server` (757 of 757), `build`, `test:sites` and `typecheck`. A second dev-server run served `/` and `/src/main.jsx` with 200. Throwaway dummy files were created, requested and deleted: `.local/probe.txt`, `.wrangler/probe/probe.txt`, `deploy/selfhost/.smoke-probe.capnp` and `deploy/cloudflare/.dev.vars.probe`. Each got 403, both by path and through `/@fs/`. No real `.dev.vars` file was opened.
- Browser: one spec only, `signin.spec.mjs` on the `chromium` project, with Playwright's output outside the repository. 21 passed of 21. The whole browser suite and WebKit were not run.

Not run or not verified:
- the whole browser suite;
- `codacy-analysis validate-configuration`;
- Codacy's own reanalysis, which happens on the default branch after the merge;
- whether Codacy's settings hold ignored files that this file would replace.

## Review Triage Log

Review layer: Blind Hunter, on Opus (`opus`) at the session's effort. The diff was 4.6 kB with the lock file left out; 12 findings.

- Not excluding `design-references/`, `design-mockups/`: false. Codacy reports no finding there, and the exclusion list was set by the orchestrator.
- The settings-page ignore list stops applying: maybe-false. It cannot be read with the allowed CLI commands; recorded above for Kevin.
- `fs.deny` misses `.wrangler/` (local Durable Object storage) and `deploy/selfhost/.smoke-*.capnp` (throwaway set-up code): medium. Patched: both added.
- The host comment does not name the review API: low. Patched: one comment line.
- `allowedHosts` unexplained under the new default: low. Patched: one comment line.
- The READMEs still pass `--host 127.0.0.1`: false. It is redundant but harmless and correct; READMEs are outside this change's files.
- `127.0.0.1` is IPv4 only: false as a regression. `0.0.0.0` was IPv4 only too, and the docs and `.claude/launch.json` already use 127.0.0.1.
- No test pins the dev-server config: low, rejected. It would need a new test file outside the scope, and the listening check was run by hand.
- `THIRD_PARTY_NOTICES.md` still lists vite and plugin-react, and leaves out `qrcode-generator` and `zod`: real, older than this change. Deferred.
- The lock change and the reason for vite were not shown: false. They are in this record, and `npm ls` shows 6.4.6.
- Use a `Map` or null-prototype table instead of `Object.hasOwn`: low, rejected. The brief chose `Object.hasOwn`, and the table has one reader.
- The new test could pass without reaching the fallback: low. Patched: it now checks status 200 and the body.
