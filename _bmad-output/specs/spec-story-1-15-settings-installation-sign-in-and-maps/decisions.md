# Story 1.15: decisions (ruled and frozen 2026-12-10)

**Decided (2026-12-10).** Every item is ruled as its option (a), as recommended. Nine are Kevin's own rulings (D-2, D-4, D-5, D-6, D-7, D-8, D-9, D-10, D-18): asked through the orchestrator whether he accepted the recommended option on all nine, with D-4's cost (an installation on a private network over plain `http:` cannot change to another `http:` address) and D-18's (the Maps notice is in the present tense before story 2.7) put to him, he answered "Yes" on 2026-12-10. The other ten (D-1, D-3, D-11 to D-17, D-19) are "Claude, accepted on Kevin's instruction, 2026-12-10": the orchestrator's rulings, not Kevin's item by item, and Kevin may overrule any. The eighteen limits at the end are accepted with the rulings. The spec was frozen on these rulings on 2026-12-10. Rejected options are kept for the record. "Whose" says who ruled: **Kevin's** for security, accounts and access, anything he ruled before, and visible wording; the orchestrator's (recorded as "Claude, accepted on Kevin's instruction, ‹date›") for the rest. Two items that touch security stay the orchestrator's, as in story 1.14: D-15 (how a test shows the rule, not the rule) and D-1 (where rows live; the secret's protection itself is D-9 and D-10, Kevin's). The spec review's accepted findings are applied (`review-spec.md`). Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `15bd21a` (`develop`, story 1.14 merged), read on 2026-12-10 (`brownfield.md`). Placeholders only: no password, key, code or token appears in this folder.

Sources quoted: `epics.md` "### Story 1.15" (632–664), standing rules 1–15 (131–147), the definition of done (149–151), choices CA-33 to CA-37 and CA-57 (5178, 5179, 5323–5326); PRD `prd.md` FR-67 (659), FR-68 (663), FR-70 (671–685, the Settings row and "Secrets entered in settings … are stored protected and are never shown again in full"), FR-71 (687); UX `ux-design-specification.md` 17.4 S-33 (553) and the Administration list (544); architecture `architecture.md` AD-12 (219–254, its refinements: "Links the installation sends use its recorded public address, never a request header"), AD-17 (256–262: "Secrets entered in settings … are encrypted with a key supplied to the installation at deployment and are shown only masked").

## All decisions at a glance

| D | Question | Ruled (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | Where the new settings live | Two new tables, `installation_settings` (one row: three values and a version per group) and `settings_secrets` (one row per secret); the name and address stay in `settings`; no row means the defaults | Claude (ruled (a), 2026-12-10) | standing rule 8, AD-17 |
| D-2 | Routes, the store and the order of checks | One administrator-only GET `settings` and three administrator-only saves, one per group; one `SettingsStore` owns the tables, built before the sign-in store; each save checks the version, then the rules, then whether anything changed | **Kevin's** (Kevin, 2026-12-10, (a)), access | standing rules 1, 2, AD-22 |
| D-3 | The Installation group | Name with set-up's rule (1–80 characters, CA-04) and the public address; both saved together with the group's version | Claude (ruled (a), 2026-12-10) | criteria 3, 4 |
| D-4 | What a public address may be | Normalised to its origin; `https:` required for a new address except on a loopback host; the stored address may be sent back unchanged; changing it changes nothing but the links made afterwards | **Kevin's** (Kevin, 2026-12-10, (a)), Security | CA-57, AD-12 |
| D-5 | The session period and when it applies | Whole minutes from 15 to 43,200, entered as a whole number and a unit; passed to every live-session check, so it applies at each session's next request; a lengthened period never revives a session already ended | **Kevin's** (Kevin, 2026-12-10, (a)), accounts and access | CA-33, CA-34; story 1.6's D-2 |
| D-6 | The invitation life | Whole days 1–30, read when an invitation is issued and stored as its expiry, so earlier invitations keep theirs | **Kevin's** (Kevin, 2026-12-10, (a)), accounts and access | CA-33, CA-34 |
| D-7 | Who may create a project, and where that is decided | `projectCreate` becomes person only; the gate refuses a standard account `administrator_only` while the setting is off, in the deciding step; `canCreate` answers the same rule | **Kevin's** (Kevin, 2026-12-10, (a)), access | criteria 5, 8; story 1.8's D-3 |
| D-8 | A standard user's project | The creator gets an Editor membership in the creating step, through an insert that writes no entry of its own; member changes stay administrator only; turning the setting off changes no project or membership | **Kevin's** (Kevin, 2026-12-10, (a)), access | criteria 8, 13; CA-36 |
| D-9 | Map keys: which, how stored, how changed | One key, Google Maps; trimmed, then 20–200 visible ASCII characters without spaces; encrypted through `KeyGuard` with its own associated data, a key refusal raised only after the gate admits and the version matches; Replace and Remove | **Kevin's** (Kevin, 2026-12-10, (a)), Security | criterion 9; FR-70; story 1.5's D-15, D-22 |
| D-10 | Showing a saved secret | Its last 4 characters stored beside the ciphertext and shown as "ending in ‹4›"; no route ever answers the key | **Kevin's** (Kevin, 2026-12-10, (a)), Security | criteria 10, 16; CA-35 |
| D-11 | Activity entries | One entry per changed setting: `setting_changed` (earlier and new value) and `setting_secret_changed` (saved, replaced or removed, nothing of the key); an eighth Kind group, Settings; Administrative change mark; `project_created`'s mark follows the creator's role | Claude (ruled (a), 2026-12-10) | criterion 11; story 1.14's D-1, D-2, D-6, D-7 |
| D-12 | Two administrators saving the same group | Each group carries a version; a save on an old version is refused `settings_changed`, "not saved:"; Reload replaces only that group's fields and version; a save with no answer reads "not known whether saved" | Claude (ruled (a), 2026-12-10) | standing rules 1, 11 |
| D-13 | A value out of bounds | The page checks the shared bounds before sending and shows the bounds; the server refuses the same `invalid_input` with the field | Claude (ruled (a), 2026-12-10) | criterion 12 |
| D-14 | The Settings page | `/administration/settings`, third in the left-hand list (Users, Projects, Settings, Activity); three groups, each its own form, Save and status line | Claude (ruled (a), 2026-12-10) | UX S-33, criteria 1, 2 |
| D-15 | Showing no secret is logged | `activity-secrets.test.ts` saves, replaces, removes and saves again a map key, and searches both log tables for every key, ciphertext and last 4 characters; `settings_secrets` is classified secret-bearing | Claude (ruled (a), 2026-12-10), Security | criterion 11; story 1.14's D-15 |
| D-16 | Restore and backup | Settings are installation records off the revision restore path: a restore leaves them unchanged (statement; story 4.2 tests it); backups are Epic 8's | Claude (ruled (a), 2026-12-10) | criterion 18; standing rule 9 |
| D-17 | Hand-offs | Dated lines at the freeze for stories 1.16, 1.17, 1.19, 2.7, 4.2, 9.13 and Epic 8 | Claude (ruled (a), 2026-12-10) | — |
| D-18 | The visible text | `wording.md` as written (Claude's text) | **Kevin's** (Kevin, 2026-12-10, (a)), wording | standing rule 11 |
| D-19 | Tests, and no deployed spec | Server tests for rules, browser tests for flows in both projects with axe, each browser test putting every setting back; every criterion is checkable locally, so no Cloudflare spec | Claude (ruled (a), 2026-12-10) | standing rule 15, definition of done |

Kevin's: D-2, D-4, D-5, D-6, D-7, D-8, D-9, D-10, D-18 (nine). The orchestrator's: ten (D-1, D-3, D-11 to D-17, D-19).

## Decisions

1. **D-1 Where the new settings live** (Orchestrator; AD-17, standing rule 8).
   - (a) **Ruled.** Two new tables in the installation object, created if absent under data format 1, beside `settings` (whose columns do not change, so no installation is re-created):
     - `installation_settings` (`id = 1`): `installation_version`, `sign_in_version`, `maps_version` (each starting at 1, raised by 1 on every save that changes its group), `session_idle_minutes`, `invitation_days`, `standard_users_create` (0 or 1). No row means every default: 1,440 minutes (story 1.6's CA-18), 7 days (CA-09), creation off (FR-68), versions 1. The first save writes the row.
     - `settings_secrets` (`name` primary key, one of `shared/settings.ts`'s secret names; `ciphertext` (`KeyGuard`'s `v1.…`), `last4`, `saved_at`, `saved_by`, `saved_by_name`). A removed secret's row is deleted.
     - The name and the address stay in `settings` (`installation_name`, `public_address`), changed by `UPDATE … WHERE id = 1`.
     - Pros: no change of record shape; the defaults equal today's constants, so every existing test and installation behaves as before; a secret table is one place story 9.13's token and story 1.17's email key join; the secret is out of `settings`, which the secrets test lists as secret-free.
     - Cons: settings in three tables; the reader joins them.
   - (b) Add columns to `settings`. Pros: one row. Cons: a changed record shape re-creates development and test installations (standing rule 8); a secret column in a table the secrets test treats as secret-free (DW 1194).
   - (c) A key-value table for everything. Pros: no schema change per setting later. Cons: untyped values; bounds checked only in code; versions per group awkward.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

2. **D-2 Routes, the store and the order of checks** (**Kevin's**; access; standing rules 1, 2; AD-22).
   - (a) **Ruled.** `shared/routes.ts` gains four routes, all `administratorOnly`:
     - `settings`: GET `/api/v1/settings`, no input; answers each group's values and version, and for each secret `null` or `{ last4, savedAt, savedByName }`; writes nothing; retried once after a bare reset.
     - `settingsInstallation`, `settingsSignIn`, `settingsMaps`: POST `/api/v1/settings/installation`, `/sign-in`, `/maps`; `bindsAccount`, `countsAsUse: true`; input carries the group's `version` and its values (D-3, D-5, D-6, D-9); answer the group as now stored and the list of what changed (the page's status line). Never retried after a bare reset.
     - One module, `server/installation/settingsStore.ts`, owns `installation_settings` and `settings_secrets` and the `settings` row's two columns after set-up: `read()`, `idleMinutes()`, `invitationDays()`, `standardUsersCreate()` (each synchronous, for callers inside their own step), the three saves and the key's removal (each called inside `gatedWithoutProject`'s step). Every other store reads values through it. It reads only its own tables and `settings`, so it is built right after the set-up store and before the sign-in store; the sign-in store and the gate receive it at construction (spec 3), the invitation and project stores too.
     - Sessions stay the sign-in store's: the Sign-in save's step calls a public, synchronous `SignInStore.endIdleSessions(cutoff)` (D-5) from the operation in `Installation.ts`; `SettingsStore` writes no session row.
     - Each save checks, in this order and inside the gate's step: the version (`settings_changed`), then the group's rules beyond the route schema (D-4's strict address rule; a key refusal captured in `prepare`, D-9), then whether anything changed (no change: `changes: []`, no version raise, no entry). So a stale save that changes nothing is still `settings_changed`, and a removal with none saved on the current version is a no-op.
     - Rules shared by the page and the server in `shared/settings.ts` (standing rule 6): bounds, defaults, the unit conversion, the input and reply schemas, the setting identifiers and the words for values.
     - Pros: one save per group, as criterion 2 asks; the access rule is the route's class; one writer.
     - Cons: four routes.
   - (b) One save route for every group with optional parts. Cons: a partial save's version is ambiguous; criterion 2 "each group saves on its own" is weaker.
   - **Ruling:** Kevin, 2026-12-10: (a).

3. **D-3 The Installation group** (Orchestrator; criteria 3, 4).
   - (a) **Ruled.** Holds the installation name (set-up's `installationNameField`: trimmed, 1–80 characters, CA-04) and the public address (D-4). Saved together with the group's version. The name shows wherever it already does on the next read (the sign-in page heading and frame, the invitation and reset pages, the administrator recovery page, a new authenticator entry and recovery codes file). The public address recorded at set-up (story 1.2, `handlers.ts` 471) is the starting value. No-op detection compares the parsed values (a name padded with spaces equals the stored name; an address equal after D-4's normalisation equals the stored one). Authenticator entries and recovery codes files already made keep the old name (limit 2).
   - (b) Name only, address read-only. Cons: against criterion 4 ("changeable here").
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

4. **D-4 What a public address may be** (**Kevin's**; Security; CA-57).
   - (a) **Ruled.**
     - Normalised before any rule: trimmed, parsed with `URL`, and taken as `url.origin` when the text has no path other than one trailing `/` and no query, fragment, user or password; so upper-case letters, a default port (`:443`, `:80`), one trailing `/` and an international host name (stored in its punycode form) are accepted and stored as the origin. At most 2,048 characters.
     - The route's input schema is set-up's loose rule after normalisation (an origin, `http:` or `https:`), so the router never refuses the stored address. The strict rule is applied in the save's step only when the normalised value differs from the stored one: `https:`, or `http:` for a loopback host (`localhost`, a name ending `.localhost`, `127.0.0.1`, `[::1]`) so local and test installations work; otherwise `invalid_input` on `publicAddress`. The page applies the same comparison. So a name change on an installation set up over `http:` is not blocked, and the page marks such an address (`wording.md`).
     - Changing it changes only the links made afterwards: invitations and reset links already copied keep theirs (limit 1); the session cookie's identifier is unchanged (story 1.3's V-11); the origin rule keeps using the request's own origin (`router.ts` 104–111). No reachability check (limit 16).
     - Pros: link secrets never travel in clear outside a loopback test; closes the "http:// link" follow-up for an administrator who corrects it (I3).
     - Cons: stricter than set-up's own rule (which records whatever origin it was opened on, `http:` included); an installation set up over plain `http:` on a non-loopback name must be corrected here before links are safe, and cannot be "corrected" to another `http:` address.
   - (b) Set-up's rule unchanged (`http:` or `https:`). Pros: one rule. Cons: an administrator can set an address that sends link secrets in clear.
   - (c) `https:` only, loopback included. Cons: breaks local and test installations, which run on `http://localhost`.
   - **Ruling:** Kevin, 2026-12-10: (a), with its cost put to him: a private-network installation on plain `http:` cannot change to another `http:` address.

5. **D-5 The session period and when it applies** (**Kevin's**; accounts and access; CA-33, CA-34; story 1.6's D-2).
   - (a) **Ruled.**
     - Stored as whole minutes, 15 to 43,200 (30 days). The page enters it as a whole number and a unit (minutes, hours or days); the server receives minutes. A stored value is shown in the largest unit that divides it exactly (90 minutes shows as "90 minutes", 1,440 as "1 day").
     - `liveSessionBindings(now, idleMs)` takes the period as a required argument (no default), read from `SettingsStore.idleMinutes()` in the caller's step, so every live-session check (the gate, the session read, the session list, sign-out-others, deactivation, the prune, and `accountAdminStore.ts`' live-session count) uses the period stored at that moment and none can stay on the constant by omission. A shortened period ends, at its next request, every session unused for longer (CA-34); the page's session-ended dialog keeps pending input (FR-67).
     - A lengthened period revives nothing: the save's step calls `SignInStore.endIdleSessions(decideAt − old period)`, which deletes every session with `last_used_at` at or before that cutoff (exactly those `liveSessionCondition`'s `last_used_at > now − period` already counted as ended), with their details, as the prune's own deletion does. The deletion is not batched (limit 17).
     - The 30-day limit from sign-in (CA-47) is unchanged; a period of 30 days lets a session reach it.
     - A deactivated session's kept `until` uses the period at deactivation (limit 6).
     - Pros: CA-34 holds through the one existing condition; no stored per-session expiry to rewrite; no surprise revival.
     - Cons: every session check reads one more row (it already reads `sessions` and `users` in the same step); a 15-minute period signs out a person who only reads (limit 4).
   - (b) Store a per-session idle end and rewrite all live sessions on save. Cons: more writes; two sources of truth.
   - (c) Apply to new sessions only. Cons: against CA-34 (ruled 2026-11-19) and FR-70's Check ("sees it take effect").
   - **Ruling:** Kevin, 2026-12-10: (a).

6. **D-6 The invitation life** (**Kevin's**; accounts and access: how long a link secret stays usable; CA-33, CA-34).
   - (a) **Ruled.** Whole days, 1 to 30, entered as a number of days. `createInvitation` reads `SettingsStore.invitationDays()` in its step and stores `expires_at = decideAt + days × 86,400,000`; invitations issued earlier keep their stored expiry. `INVITATION_TTL_MS` stays as the default.
   - (b) Hours as well as days. Cons: CA-33 states days.
   - **Ruling:** Kevin, 2026-12-10: (a).

7. **D-7 Who may create a project, and where that is decided** (**Kevin's**; access; story 1.8's D-3 and criterion 2).
   - (a) **Ruled.** `projectCreate`'s class becomes `personOnly` (as standing rule 2 and AD-22 list it; still `bindsAccount`, `countsAsUse`), keeping story 1.8's promise. `Gate.decide` gains one rule for that route alone, read in the deciding step: a standard account while `standard_users_create` is 0 is refused `administrator_only` ("Only an administrator can do this.", true while the setting is off). The projects list's `canCreate` answers the same rule through one shared function, so the button and the refusal never disagree. Tokens stay refused (person only; story 1.19).
     - Pros: the access rule stays in the gate (story 1.8's criterion 2); no new refusal; a setting turned off refuses the next create.
     - Cons: one route-specific rule inside the gate.
   - (b) The store checks the setting after the gate admits any person. Cons: an access check in a store, rejected by story 1.8's D-3 option (c).
   - (c) A new refusal `project_creation_off`. Pros: a precise message. Cons: new text; reveals nothing more useful than (a).
   - **Ruling:** Kevin, 2026-12-10: (a).

8. **D-8 A standard user's project** (**Kevin's**; access; criteria 8, 13; CA-36).
   - (a) **Ruled.** In `createProject`'s step, when the creator is a standard account, a `project_members` row written by a dedicated `MembershipStore.addCreator(projectId, actor, at)` that writes no activity entry and makes none of `addMember`'s checks (the project's own `project_created` entry names it, D-11): role `editor`, version 1, `added_by` the creator, `added_by_name` the creator's name, `added_via` null, `added_at` the deciding time. An administrator's creation adds no row (as now: administrators open every project as Editor, FR-68). Adding, changing and removing members stay administrator-only routes, so the creator cannot add members (refused `administrator_only`). Turning the setting off changes no project and no membership (CA-36); the creator stays Editor until an administrator changes it. An administrator who creates a project and is later demoted has no row for it and loses it, as today (limit 18).
   - (b) No membership row; the creator is treated as Editor by `created_by`. Cons: a second source of access the gate must read.
   - **Ruling:** Kevin, 2026-12-10: (a).

9. **D-9 Map keys: which, how stored, how changed** (**Kevin's**; Security; FR-70, AD-17; story 1.5's D-15, D-22).
   - (a) **Ruled.**
     - One secret, `google_maps_key` (the only provider in the prototype that needs a key: `src/App.jsx`; OpenStreetMap and USGS need none). Others are added by the story that adds their provider.
     - A key is 20 to 200 visible ASCII characters with no spaces (Google keys are 39); anything else is `invalid_input` on the field, with the bounds shown.
     - The key is trimmed on both sides (page and server) before the rule, so a pasted trailing space or line break is not a refusal.
     - Saving: the maps save's `prepare` runs the encryption inside the two-step store's `keyAttempt` pattern (`twoStepStore.ts` 310), so a key refusal is captured, not thrown: `KeyGuard.encrypt(deploymentKey, key, "settings:google_maps_key")` beside the gate's `identify`, writing nothing. `work`, after the gate admits and the version check passes (D-2's order), throws a captured refusal, else calls `commit()` and has `SettingsStore` write the row. So a signed-out caller is `not_signed_in`, a standard user `administrator_only`, a stale save `settings_changed`, whatever the deployment key. No deployment key and nothing stored is `deployment_key_missing`; a fingerprint stored and no key or another key, `deployment_key_mismatch` (story 1.5's words). The key is never logged, answered or stored in clear.
     - KeyGuard's once-only fault line can still be written by an unadmitted caller's `prepare` (its `classify` logs); it carries no key material (story 1.5's D-18) and is accepted (limit 9).
     - Replace: Save with a new key over a saved one. Remove: a separate action that deletes the row; it needs no deployment key.
     - The first save pins the deployment key's fingerprint (story 1.5's guard); removing the key does not unpin it (limit 9).
     - The key is not used anywhere in this story; story 2.7 decrypts it to deliver it (limit 7).
     - Pros: the existing guard, refusals and associated-data pattern; no new crypto.
     - Cons: one provider only (limit 15).
   - (b) A list of provider keys with free names. Cons: no provider other than Google uses one; free names reach the log.
   - **Ruling:** Kevin, 2026-12-10: (a).

10. **D-10 Showing a saved secret** (**Kevin's**; Security; CA-35).
    - (a) **Ruled.** The save stores the key's last 4 characters in `last4` beside the ciphertext. The read answers `{ last4, savedAt, savedByName }`; the page shows "Saved key ending in ‹last4›" with who saved it and when. No route answers the key or its ciphertext.
      - Pros: the page shows the key's state without the deployment key, so Settings still loads after a key mismatch (it reports the mismatch only when a save is refused); no decryption on every read.
      - Cons: 4 of the key's characters are stored in clear (limit 8); for a 39-character Google key that leaves 35 unknown, and Google keys must also be restricted by referrer (the Maps notice says so).
    - (b) Decrypt on each read to take the last 4. Cons: the read needs the deployment key and fails on a mismatch; more work per read.
    - **Ruling:** Kevin, 2026-12-10: (a).

11. **D-11 Activity entries** (Orchestrator; criterion 11; story 1.14's D-1, D-2, D-6, D-7).
    - (a) **Ruled.**
      - Two kinds in `shared/activity.ts`, in a new eighth group "Settings" (the Kind filter's last choice): `setting_changed` (detail: `setting` (one of `installation_name`, `public_address`, `session_idle_minutes`, `invitation_days`, `standard_users_create`), `from`, `to`, typed by the setting; a name bounded as `installationNameField`; an address by set-up's loose rule (an origin, `http:` or `https:`, at most 2,048 characters), never the strict one, so correcting a stored `http:` address can be logged) and `setting_secret_changed` (detail: `setting: "google_maps_key"`, `change`: `saved`, `replaced` or `removed`; nothing of the key, not its last 4).
      - One entry per changed setting, all written in the save's step at the deciding time, the gate's actor acting, marked `viaAdministration` (Administrative change). A save that changes nothing writes none. A refused save writes none.
      - Story 1.14's D-1 rule "no request text reaches the log except a name or email already stored" is extended to a setting's value as stored by the same step.
      - Activity's lead gains settings (`wording.md`, "Activity").
      - `project_created`: the mark follows the creator's role (an administrator's creation stays marked, a standard user's is not), and its detail gains `creatorMadeEditor: true` for a standard creator (D-8), worded in `wording.md`.
      - Pros: criterion 11 read literally ("each change … earlier and new value"); each entry words simply; the filter isolates settings.
      - Cons: a group save of three values is three entries.
    - (b) One entry per group save listing every change. Pros: fewer entries. Cons: a variable-length detail; harder to read in a table cell.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

12. **D-12 Two administrators saving the same group** (Orchestrator; standing rules 1, 11).
    - (a) **Ruled.** Each save carries the version its page read; a different stored version is refused `settings_changed` (409, new in `shared/refusal.ts`), writing nothing, checked first (D-2's order); the page shows "Not saved: …" (standing rule 11), keeps the entered values and offers Reload. Reload reads the settings and replaces that group's fields and version only, so another group's unsaved edits keep their own version and are still checked. A save to one group does not change another group's version. A save that gets no answer may have been made (saves are never retried): the page says it is not known whether it was saved and offers Reload, rather than "Not saved", so a second Save is not refused as someone else's change.
    - (b) Last write wins. Cons: against standing rule 1.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

13. **D-13 A value out of bounds** (Orchestrator; criterion 12; CA-33).
    - (a) **Ruled.** The page checks each field against `shared/settings.ts` before sending and shows the field's bounds sentence beside it (`wording.md`); nothing is sent. The server checks the same schema and refuses `invalid_input` naming the field, never repeating the value (AD-22); the page shows the same bounds sentence for that field.
    - (b) Server check only. Cons: a round trip for every slip; the bounds shown only after sending.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

14. **D-14 The Settings page** (Orchestrator; UX S-33; criteria 1, 2).
    - (a) **Ruled.** `/administration/settings`, the third item of the left-hand list (Users, Projects, Settings, Activity: UX 17.4's order without the sections not yet built). Headings Installation, Sign-in, Maps, each a form with its own Save and a status line that names each change ("Session period changed from 1 day to 8 hours.") or says nothing changed. The Maps group shows the saved key's state, a key field (`type="password"`, `autocomplete="new-password"`, so a browser neither fills a sign-in password into it nor offers to keep it as the site's password), Save key, Remove key and the CA-37 notice. The key never enters pending input or any browser storage, and the field is emptied once a save is sent. Loading, a failed read with Try again, the standard user's text (story 1.10's), the session-ended dialog and `account_changed` as the other sections handle them.
    - (b) One Save for the whole page. Cons: against criterion 2.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

15. **D-15 Showing no secret is logged** (Orchestrator; Security; criterion 11; story 1.14's D-15).
    - (a) **Ruled.** `server-tests/activity-secrets.test.ts` gains a flow: save a map key, replace it, remove it, save another. It then searches every stored column of both log tables for every key, every ciphertext and every key's last 4 characters. Test keys are generated with `~` in their last 5 characters (outside the base64url and UUID alphabets), so a chance match with other log text cannot occur. `settings_secrets.ciphertext` and `last4` are classified secret-bearing; `installation_settings` joins the secret-free tables. The test prints no secret on failure.
    - (b) Rely on the strict detail schemas alone. Cons: a schema shows what may be written, not what was; story 1.14 chose the search.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

16. **D-16 Restore and backup** (Orchestrator; criterion 18; standing rule 9).
    - (a) **Ruled.** Settings are installation records: no operation of the installation object is on a revision restore path, so a restore leaves them unchanged. No revision restore exists; criterion 18 is met by statement and handed to story 4.2 as a test (D-17). Backups of settings, the secret still encrypted, are Epic 8's. Until story 4.2, criterion 18's evidence is deferred (limit 12): it is not counted as proved.
    - (b) Put settings on the restore path. Cons: a restore would undo an administrator's later settings; against the installation-record reading of standing rule 9.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

17. **D-17 Hand-offs** (Orchestrator).
    - (a) **Ruled.** At the freeze, dated lines in `deferred-work.md` (`deferred-intake.md`, "Dated lines"): story 1.19 (the four settings routes refuse every token; administrator-only), story 2.7 (reads the key through `SettingsStore`, decrypting with the deployment key), story 4.2 (its restore leaves settings unchanged), Epic 8 (settings and the secret's ciphertext in backups), story 9.13 (the GitHub token as a `settings_secrets` row), story 1.16 (its value joins `installation_settings` and the Sign-in group's version), story 1.17 (the Email group; emailed links use the stored public address); and an update on AL 1.4 row 1, whose "7 days" is now the configured life (intake I22).
    - (b) No dated lines. Cons: the hand-offs live only in this folder, where the later stories' sessions do not look.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

18. **D-18 The visible text** (**Kevin's**; wording).
    - (a) **Ruled.** Every visible text in `wording.md`, as written (Claude's text, not yet seen by Kevin). Two points to look at: the Maps notice states the browser exposure in the present tense, which is true from story 2.7, when the key is delivered (CA-37 asks for the notice now); and durations read "1 day" rather than "24 hours" for the default.
    - (b) Kevin writes or edits the text before the build. Cons: none beyond time; open to him in any case.
    - **Ruling:** Kevin, 2026-12-10: (a). `wording.md` was sent to him and accepted as drafted, with the present-tense Maps notice.

19. **D-19 Tests, and no deployed spec** (Orchestrator; standing rule 15; definition of done).
    - (a) **Ruled.** Server tests for every rule and edge (bounds, versions, entries, the period at the next request, the invitation's expiry, the gate rule, encryption and refusals); unit tests for `shared/settings.ts` and `describeEntry`; browser tests, in desktop Chromium and WebKit iPhone, made by real actions: the Settings page's three groups, a changed name on the sign-in page, a standard user creating a project, a refusal on each form, axe on the Settings page. No criterion names a deployed installation, another browser or a device, so there is no Cloudflare spec.
      - The browser servers are shared by every file of a project (`browser-tests/playwright.config.mjs` 30–39, one worker): each test that changes a setting puts every setting back through the API in `afterEach` (re-reading the version first), and each such file ends with a check that the defaults and the set-up name and address are back. Settings are never changed on the sign-in servers.
    - (b) A deployed run of the settings flow on Cloudflare. Cons: no criterion asks for it; it needs Kevin's account.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-10: (a).

## Limits

Accepted with the rulings, 2026-12-10.

| # | Limit | Decision | What fixes it |
|---|---|---|---|
| 1 | Invitation and reset links already copied keep the public address they were built with | D-4 | Nothing later: by design (a link is a copied text) |
| 2 | Authenticator entries and recovery codes files made before a rename keep the old name | D-3 | Nothing later: by design (they are on the person's device) |
| 3 | A page left open shows the old installation name until its next session read | D-3 | Nothing later: post-proof-of-concept limit |
| 4 | A short period signs out a person who reads without acting: use is counted only by deliberate actions (story 1.6's D-1; AL 1.6 row 1) | D-5 | Nothing later: post-proof-of-concept limit (pending input is kept) |
| 5 | The period is not paused during an update, and an upload does not count as use | D-5 | Stories 9.3 and 2.9 |
| 6 | A session ended by deactivation keeps the `until` computed with the period at deactivation | D-5 | Nothing later: post-proof-of-concept limit |
| 7 | A saved map key is used nowhere yet; the Maps notice describes story 2.7's behaviour | D-9, D-18 | Story 2.7 |
| 8 | A saved secret's last 4 characters are stored in clear | D-10 | Nothing later: by design (CA-35) |
| 9 | After a lost or changed deployment key, a saved map key cannot be decrypted; its last 4 still show, and saving a new one needs the matching key. The first save pins the key's fingerprint, and removing the key does not unpin it. An unadmitted caller can trigger KeyGuard's once-only fault line (no key material) | D-9 | Nothing later: post-proof-of-concept limit (story 1.5's) |
| 10 | The settings routes are untested with tokens | D-17 | Story 1.19 |
| 11 | Settings are in no backup until Epic 8 | D-16 | Epic 8 |
| 12 | A revision restore's effect on settings is shown only when story 4.2 builds one: criterion 18's evidence is deferred, not proved | D-16 | Story 4.2 |
| 13 | Project creation by standard users has no rate limit (AL 1.7 row 7 widened) | D-7 | Nothing later: post-proof-of-concept limit |
| 14 | Set-up behind an HTTPS proxy can still record an `http://` address; Settings marks it and accepts only an `https:` replacement | D-4 | Stories 2.21 and 2.22 |
| 15 | One map key, Google's | D-9 | Nothing later: a story that adds a keyed provider adds its secret |
| 16 | A public address is not checked for reachability; a wrong one makes every later link unusable until corrected | D-4 | Nothing later: post-proof-of-concept limit |
| 17 | Lengthening the period deletes every already-ended session in the save's one step, unbatched | D-5 | Nothing later: post-proof-of-concept limit (one installation's sessions are few) |
| 18 | An administrator's own creation has no membership row, so after a demotion they lose that project | D-8 | Nothing later: by design (FR-68: administrators open every project) |
