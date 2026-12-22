# What the manual covers

Written against `develop` at commit `2eb16e5` ("Mark story 1.18 done"), 21 December 2026. The application was built from that commit and run on this workstation with made-up data. Chapter numbers are the files in this folder.

## Finished stories

Every story marked `done` in `sprint-status.yaml` at that commit.

| Story | What a reader can do | Chapter |
| --- | --- | --- |
| 1.1 Runs on Cloudflare with a portable core | Install on Cloudflare; start a self-hosted server | 2 |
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
| 1.16 Two-step verification for everyone | Require it; what people then see | 5, 6 |
| 1.17 Email and forgotten passwords | Resend and Postmark; email an invitation; Forgot password | 5, 6 |
| 1.18 Email through your own mail server | SMTP settings and their messages | 5 (2 for self-hosting) |
| 1.20 Theme tokens | Nothing to do: it changes how the program is built | None needed |
| 1.21 Shared classes and components | Nothing to do: it changes how the program is built | None needed |

Story 1.19 (personal access tokens) and Epics 2 to 11 are not finished on `develop`. They appear only in "Coming later" in chapter 10.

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
| Design workspace: Overview, Revisions, Materials, Capacity, Review, Export | `/projects/…` | 8 |

The design workspace is the proof of concept. It is reachable by everyone who can open a project, so the manual covers it as it behaves today.

## Not verified, or not reachable

**Cloudflare: nothing in chapter 2 was run there.** Signing in to Cloudflare, the deploy command, its messages, the deployment key and set-up code lines, using your own address, and the recovery command are written from `site-studio/README.md`, `scripts/deploy-cloudflare.mjs` and `scripts/recover-administrator.mjs`. The recovery **page** was used, with a code made by the same code as the command.

**Self-hosted: set-up cannot be completed.** The server was started with the command in the README. Its set-up page refused with "Set-up is not available yet: no set-up code has been issued for this installation. Deploy again to get one." `deploy/selfhost/config.capnp` passes no `SETUP_CODE`, and only the Cloudflare command issues one. There is also no recovery command for self-hosted servers. The manual says so and does not describe a workaround.

**Email: no real service or mail server was used.** Resend was walked against a local stand-in that accepts every message. Postmark uses the same form and was not sent through. For a mail server, the form, its checks, and the messages for a server that is not reached, is not a mail server or has no secure connection were seen. No mail server accepted a message. The other messages come from `src/admin/settingsClient.js`.

**Share & review does not work.** **Start review** failed with "Failed to fetch" on the local run. The server's own refusal is "Review links are not available on this server yet. They work only in the local development server." The manual tells people not to use it. Because of this, the reviewer's page was not reached.

**Also not verified:**

- Google Maps with a real key. The dialog that asks for a key was seen.
- The address search with a real address, because it sends the address to a public service. Coordinates, and the refusal of a short address, were tried. Its other messages come from the source.
- Expired links, password-protected or oversized files, the limit of 20 revisions, and the "too large" messages.
- Scanning the square code with a real phone. Codes were calculated from the key.
- Real phones, and browsers other than Chromium. A phone-sized window with touch was used.
- Messages about a busy or updating server, a wrong or missing deployment key, and data from another version. They come from `shared/refusal.ts` and the pages' own message files.
- The time limits themselves (such as 7 days for an invitation or 30 days for a session). They come from the source and the screens.

## Things in the product that may confuse a reader

Seen while writing. The manual works around them, and nothing in the product was changed.

- The self-hosted configuration has no way to give a set-up code (above).
- A person's design is erased from the browser when somebody else signs in there, and the program does not warn them. The manual does.
- A **Viewer** can change a design just as an **Editor** can.
- The set-up page says an administrator manages "backups and updates". Neither exists yet.
- The sign-in page tells reviewers to open their review link. Such links cannot be made on a server.
- The **Maps** group in Settings saves a Google Maps key that the map does not use yet.
- Set-up does not offer two-step verification to the first administrator, although every invited person is offered it.
- The name at the top of a project is the design's name, not the project's.
- Messages such as "Project backup exported with saved revisions." and "This is not a supported PhySec project file." appear for a few seconds, blurred behind the open window.
- The save status is hidden in windows 1250 pixels wide or less.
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
