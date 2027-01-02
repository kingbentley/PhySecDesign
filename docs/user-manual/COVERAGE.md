# What the manual covers

Written against `develop` at commit `2eb16e5` ("Mark story 1.18 done"), 21 December 2026. The application was built from that commit and run on this workstation with made-up data. Chapter numbers are the files in this folder.

## Finished stories

Every story marked `done` in `sprint-status.yaml` at that commit. Since 2026-12-23 a story's status is in the ticket tree, `_bmad-output/program-physecdesign/tickets/`.

| Story | What a reader can do | Chapter |
| --- | --- | --- |
| 1.1 Runs on Cloudflare with a portable core | Install on Cloudflare | 2 |
| 2.21 Your own server over HTTPS | Install with Docker from the source files, set up, look after it | 2, 3 |
| 1.2 Set-up | Create the first administrator | 3 |
| 1.3 Sign in and out | Sign in, sign out, wait after wrong passwords | 6 |
| 1.4 Invitations | Invite, accept, cancel | 4, 6 |
| 1.5 Two-step verification | Turn on, sign in with a code or recovery code, fresh codes, turn off | 6 |
| 1.6 My account and sessions | Change name and password, see devices, sign out elsewhere | 6 |
| 1.7 Projects: list and create | Create and open projects | 5, 7 |
| 1.8 Membership and access | Who can open a project; "Project not found" | 5, 7, 9 |
| 1.9 Installation roles, deactivation, last administrator | Change role, deactivate, reactivate | 4 |
| 1.10 Administration: Users | List, details, name, email, unused links | 4 |
| 1.11 Reset links and two-step control | Issue a reset link, reset or require two-step verification | 4, 6 |
| 1.12 Administration: projects and members | Add, change and remove members | 5 |
| 1.13 Recovery of the only administrator | The recovery command and page | 2 |
| 1.14 Activity log | Read, filter and export | 5 |
| 1.15 Settings | Installation, sign-in and maps settings | 5 |
| 2.7 Property lookup and map views | Find a property, choose a map, save the Google Maps key | 5, 7, 9, 10 |
| 1.16 Two-step verification for everyone | Require it; what people then see | 5, 6 |
| 1.17 Email and forgotten passwords | Resend and Postmark; email an invitation; Forgot password | 5, 6 |
| 1.18 Email through your own mail server | SMTP settings and their messages | 5 (2 for self-hosting) |
| 1.19 Personal access tokens | Turn on agent access; make and revoke a token | 10, a glossary entry only |
| 1.20 Theme tokens | Nothing to do: it changes how the program is built | None needed |
| 1.21 Shared classes and components | Nothing to do: it changes how the program is built | None needed |

Story 1.19 was finished after that commit, on 23 December 2026. No chapter gives its steps yet: they are in `site-studio/README.md`, under "Access tokens". Stories 2.1, 2.2 and 12.1 were also finished later. What stories 2.1 and 2.2 changed for a reader is in chapters 1 and 5 to 10 (see "Corrected after the walk" below). Story 12.2 (common passwords are refused) was finished on 27 December 2026: chapters 1, 2, 3 and 6 tell of it (see "Corrected after the walk" below). Story 2.3 (unsaved edits are kept) followed: see chapters 6, 7 and 9. Story 2.5 (conflicts are compared and chosen) is in chapters 6, 7, 9 and 10. The rest of Epic 2 and Epics 3 to 11 are not built. Some of what they bring is listed in "Coming later" in chapter 10.

## Screens

| Screen | Address | Chapter |
| --- | --- | --- |
| Set-up, set-up complete | `/setup` | 3 |
| Sign in, second step, recovery code, forgot password | `/` | 6 |
| Invitation | `/invite` | 6 |
| Reset link | `/reset` | 6 |
| Administrator recovery | `/recover` | 2 |
| Protect your account; required two-step set-up | After signing in | 6 |
| Projects | `/projects` | 5, 7 |
| Project not found | `/projects/…` | 7, 9 |
| My account; session ended | In a window over any page | 6 |
| Administration: Users, a person's details, Invite a person | `/administration/users` | 4 |
| Administration: Projects, a project's members | `/administration/projects` | 5 |
| Administration: Settings | `/administration/settings` | 5 |
| Administration: Activity | `/administration/activity` | 5 |
| Design workspace: Design, Equipment | `/projects/…` | 7 |
| Design workspace: Overview, Materials, Capacity, Export | `/projects/…` | 8 |

The design workspace is the proof of concept. It is reachable by everyone who can open a project, so the manual covers it as it behaves today.

## Not verified, or not reachable

**Cloudflare: nothing in chapter 2 was run there.** Signing in to Cloudflare, the deploy command, its messages, the deployment key and set-up code lines, using your own address, and the recovery command are written from `site-studio/README.md`, `scripts/deploy-cloudflare.mjs` and `scripts/recover-administrator.mjs`. The recovery **page** was used, with a code made by the same code as the command.

**Your own server (1 January 2027, story 2.21).** The steps of chapters 2 and 3 were followed on a fresh copy of the source files, on Linux x64 with Docker 29.10.2 and Compose 5.8.1, with made-up names and a certificate from an authority made for the walk: the settings file and key, the certificate files, `up`, the refusal for a missing file, the set-up code and a new one after `docker compose restart app`, an old and a wrong code, set-up and sign-in in Chromium, copying the data and bringing it back into empty volumes, renewing the certificate files, a change of the host name, the private mail server's setting, `down` and `up`.

**The review of part 4 (1 January 2027).** The changed commands of chapter 2 were typed as an ordinary user with Docker rights, each block pasted whole into a terminal: the copy with the images removed first, its check, a copy command that fails, bringing the copy back onto a fresh copy of the source files with no volumes, the change of the host name with `COMPOSE_PROJECT_NAME` first forgotten, a second installation from a copied folder with that line left in and then removed (other ports), and removing both. The images were built by `docker compose` from a ready-made application. Not walked: a real `sudo` (its lines were run by the system's administrator), an address of its own for each installation.

Not walked:

- The build itself as `docker compose up -d` runs it. The walk's images were built beforehand from a ready-made application, as the walking machine could not reach npm; `docker compose up -d --build` for a newer version was not run as written.
- **Renewal from Let's Encrypt.** On 1 January 2027 a public server got a certificate from Let's Encrypt and kept it in new containers, but no renewal was seen. Renewal was tested only with a private authority, by an automated check (`npm run smoke:selfhost-certificates`), and the lines of chapter 2 for your own authority were not followed by hand.
- `sudo` as a person other than the system's administrator, and `nano` (the walk edited the files with other tools).
- A real mail server on a private network (the automated check uses a stand-in). IPv6 and arm64 hardware were not walked; the automated checks ran on both on 1 January 2027.
- There is no way back in for a locked-out only administrator, and no backup feature.

**Email: no real service or mail server was used.** Resend was walked against a local stand-in that accepts every message. Postmark uses the same form and was not sent through. For a mail server, the form, its checks, and the messages for a server that is not reached, is not a mail server or has no secure connection were seen. No mail server accepted a message. The other messages come from `src/admin/settingsClient.js`.

**Corrected after the walk.** On 26 December 2026 the text of chapters 1 and 5 to 10 was changed, from the source, for projects that are saved on the installation. It was not followed again on a fresh installation. The pictures are still those of 21 December: some show **Undo** and **Redo**, "Saved locally" or a sample design, which a project no longer has. The scripts in `tools/` that take the pictures still walk the earlier pages. Saved versions and sharing for review are not available in a project, so the reviewer's page was not reached.

On 31 December 2026 chapters 5, 7 and 9 were changed for story 2.27 (only a project's Editors are told who made a change; a Viewer reads "someone else"). The sentences were checked against the source and the story's tests. None of it was walked through by hand, and no new pictures were taken.

On 31 December 2026 chapters 1, 5, 6, 7 and 9 were changed for story 2.4 (seeing others' changes, what happens to an item someone is working on, who changed it, and when the page is not up to date). The sentences and quoted texts were checked against the source and the story's tests. None of it was walked through by hand, and no new pictures were taken.

On 29 December 2026 chapters 6, 7 and 9 were changed, from the source and the story's records, for story 2.3 (unsaved edits on leaving, without a connection, when access changes and when another account signs in; names of buildings and floors; kept edits) and for the two-step offer's **Try again**. None of it was walked through in a browser, and no new pictures were taken.

On 1 January 2027 chapters 1, 2, 3, 9 and 10 were changed for story 2.21, and the picture of the set-up page was taken again on a fresh local installation (see "Your own server" below for what was walked).

On 27 December 2026 chapters 1, 2, 3 and 6 were changed, from the source and the browser tests, for the refusal of a password that is easy to guess, and the picture of the set-up page (`setup.png`) was taken again on a fresh local installation.

On 1 January 2027 chapters 6, 7, 9 and 10 were changed for story 2.5 (a clash reads **Conflict**, is compared and chosen; **Put back** makes conflicts). The sentences and quoted texts were checked against the source and the story's tests. None of it was walked through by hand, and no new pictures were taken.

On 2 January 2027 chapters 5 to 9 were changed for story 2.6 (floors are loaded when first opened; a floor or building is deleted; unsaved work on a deleted floor is added again). The quoted texts were checked against the source. The steps and their outcomes are those of the story's browser tests in Chromium (`delete-floor`, `project-deleted-floor`, `project-floors`, `project-floor-again`), and were not followed by hand. The picture of the list of buildings and floors was taken again; the other pictures are older.

On 2 January 2027 chapters 5, 7, 9 and 10 were changed for story 2.7 (search, choosing a map, missing pictures, the Google Maps key). The quoted texts were checked against the source. The steps and their outcomes are those of the story's browser tests in Chromium (`map-views`, `property-search`, `google-maps`), and were not followed by hand. No new pictures were taken: the tools that take them need the public map services over the internet.

**Also not verified:**

- **Google Maps with a real key: never tried against Google itself.** There is no key, and the tests use a stand-in for Google's script. So nobody has seen: that the saved key loads the map; that a key restricted to the public address is accepted from the app's own frame; what Google does for a refused, unpaid or exhausted key, and that it always says so to the page; where its overlay lays the drawing, and how it looks when zoomed; its zoom and fitting at the closest levels; touch; Safari's engine; and how long the kind of marker that the app uses goes on working. Google's own pages and screens for making, restricting and deleting a key were not seen either.
- The address search with a real address, and the real map pictures of OpenStreetMap and USGS: no test asks a public service. The messages and the steps are those of the browser tests, with stand-ins.
- Expired links, password-protected or oversized files, and the "too large" messages.
- Scanning the square code with a real phone. Codes were calculated from the key.
- Real phones, and browsers other than Chromium. A phone-sized window with touch was used.
- Messages about a busy or updating server, a wrong or missing deployment key, and data from another version. They come from `shared/refusal.ts` and the pages' own message files.
- The time limits themselves (such as 7 days for an invitation or 30 days for a session). They come from the source and the screens.

## Things in the product that may confuse a reader

Seen while writing. The manual works around them, and nothing in the product was changed.

- The set-up page says an administrator manages "backups and updates". Neither exists yet.
- The sign-in page tells reviewers to open their review link. Such links cannot be made on a server.
- Set-up does not offer two-step verification to the first administrator, although every invited person is offered it.
- On a phone, **Properties** opens over the map as soon as a drawing tool is chosen.
- Two printed commands in the deploy output leave out `npx`, so they do not run as shown.
- A grey (disabled) button gives no reason, for example **Two-point alignment** while the drawing is locked.

## Review

Three independent reviewers followed the manual against a fresh local installation each. All ran on Claude Opus 5.6 at extra high effort.

| Reviewer | Followed | Findings |
| --- | --- | --- |
| First-time installer | Chapters 1 to 3, two-step verification, public address, recovery page, self-hosted start; Cloudflare commands compared with the scripts | 15 |
| Administrator | Chapters 4 and 5 | 13 |
| Everyday user, phone-sized window with touch | Chapters 6 to 8 | 20 |

All findings were applied. The corrected text was not reviewed a second time by an independent reader.
