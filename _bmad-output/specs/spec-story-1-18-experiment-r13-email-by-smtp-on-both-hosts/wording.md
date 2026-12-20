# Story 1.18: wording (frozen 2026-12-18; D-19 ruled (a) by the product owner)

Every new line. Lines of story 1.17's `wording.md` not named here are unchanged. ‹…› is a filled-in value. A builder adds no other text; anything missing is raised.

## Settings, Email group (builds 2 and 6)

| Where | Text |
|---|---|
| Email service, new choice | SMTP server |
| Host label; hint | Mail server; The server's name as its certificate gives it, such as mail.example.com. |
| Host not valid | Enter the mail server's name or address, with no port or path. |
| Encryption label; choices | Encryption; From the start (usually port 465), STARTTLS (usually port 587) |
| Port label | Port |
| Port not valid | Enter a port from 1 to 65535. |
| User name label | User name |
| User name not valid | Enter the user name for the mail server, of at most 256 characters. |
| Password label; hint | Password; It is stored encrypted and never shown again. |
| Password state (D-7 (a)) | A password is saved, saved by ‹name› on ‹date and time›. |
| Password hint when one is saved and may be kept | Leave this empty to keep the saved password. |
| Password not valid | Enter a password of 8 to 256 characters. |
| Password equal to the user name (the product owner's ruling, 2026-12-19; build 3 refuses it, build 6 shows this) | The password cannot be the same as the user name. |
| Password needed (first save, or another server, port or user name) | Enter the password for this server and user name. |
| Sender hint, for SMTP | The address messages come from. Your mail server must allow this user to send from it. |
| Either deployment key refusal, for SMTP, after "Not saved: " or "Not sent: " | this installation's deployment key is missing or does not match, so the password cannot be protected or read. Ask the person who deployed it. |
| Notice, for SMTP | Whoever runs this mail server can read the messages it carries, reset links included. Use one your organisation trusts. |
| Host note, self-hosted | A mail server on a private network, or with a certificate from your organisation's own authority, needs a deployment setting. It cannot be turned on here. Ask the person who runs this server. |
| Host note, Cloudflare | This installation runs on Cloudflare, so it cannot reach a mail server on a private network or use port 25. |
| Host not known (D-15) | both notes |
| State: working, for SMTP | Email is working. The mail server last accepted a message on ‹date and time›. |
| State: stopped by a refused sign-in (D-25): saved, not working, and the last failure a 5xx at the sign-in | Email has stopped: the mail server refused the sign-in. Send a test message to start using it again. |
| State: a service this version does not know (D-14) | Email is off. It was set up with a service this version does not know. Choose a service, or save Off to remove it. |
| "Turn off email?", text for SMTP | The mail server's details, the password and the sender address will be deleted, and "Forgot password" will tell people to ask an administrator. You can set up email again later. |

## The test message, for SMTP (build 3 answers, build 6 shows)

| Outcome | Text |
|---|---|
| Accepted | The mail server accepted a test message to ‹email›. Check that it arrived. |
| Refused | Not sent: the mail server refused the message (‹number›). The server said: ‹cleaned reply› |
| Sign-in refused (number 535) | Not sent: the mail server refused the user name or password (535). The server said: ‹cleaned reply› |
| Sign-in refused (another number; the product owner, 2026-12-19) | Not sent: the mail server refused the sign-in (‹number›). The server said: ‹cleaned reply› |
| Sign-in not offered | Not sent: the mail server does not accept a user name and password. |
| Not reached | Not sent: the mail server could not be reached. Check its name and port. |
| Not reached, self-hosted, added to it | If it is on a private network, it needs a deployment setting. |
| Secure connection failed | Not sent: the secure connection to the mail server failed. Look for the reason in the server log. |
| No secure connection | Not sent: the mail server does not offer a secure connection. |
| Not a mail server | Not sent: the server did not answer as a mail server. |
| Connection lost | Not sent: the mail server closed the connection before it took the message. |
| Timed out, connecting | Not sent: the mail server could not be reached within 10 seconds. |
| Timed out, encryption | Not sent: the secure connection to the mail server was not ready within 10 seconds. |
| Timed out, a reply | Not sent: the mail server did not reply within 30 seconds. |
| Timed out, the whole send | Not sent: the mail server took longer than 50 seconds. |
| Not confirmed | Not known whether the message was sent: the mail server did not confirm it. |

"The server said" is left out when there is no reply to show, and for a refusal before the secure connection.

**Ruled 2026-12-19, the product owner, after build 4's run.** Cloudflare's log does not hold the reason, and there a server whose certificate names another host does not show as "Secure connection failed" at all: the connection is closed once encryption comes up, before any reply (`connection_lost` with the step `secure`). The line for that case:

| Case | Text |
|---|---|
| Connection closed while securing | Not sent: the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate. |

It replaces "Connection lost" for that case only; a connection lost at any other point keeps its line. The same line is used on a self-hosted installation for the same case (Claude, accepted on the product owner's instruction). "Secure connection failed" keeps its approved text; should it ever show on Cloudflare, where no server log can be read, the second sentence is left out there (Claude, accepted on the product owner's instruction; the earlier proposal).

Since build 6 the stored failure carries the step (ruled in `decisions.md`, "Rulings made during the builds"), so the last failure (below) has a row of its own for this case.

## The last failure (Settings, build 6)

"The last message failed on ‹date and time›: ‹reason›."

| Failure, for SMTP | ‹reason› |
|---|---|
| Refused | the mail server refused it (‹number›) |
| Sign-in refused (535) | the mail server refused the user name or password (535) |
| Sign-in refused (another number; the product owner, 2026-12-19) | the mail server refused the sign-in (‹number›) |
| Sign-in not offered | the mail server does not accept a user name and password |
| Not reached | the mail server could not be reached |
| Secure connection failed | the secure connection to the mail server failed |
| No secure connection | the mail server does not offer a secure connection |
| Not a mail server | the server did not answer as a mail server |
| Connection lost | the mail server closed the connection before it took the message |
| Connection closed while securing (step `secure`; `SMTP_LOST_SECURING` in `src/admin/settingsClient.js`) | the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate |
| Timed out, any step | the mail server did not reply in time |
| Not confirmed | the mail server did not confirm it |
| Password unreadable | the password could not be read |

## Invite panel (build 7)

| Where | Text |
|---|---|
| Nothing was sent, for any of the seven new outcomes | Not sent: the mail server could not take the message. Copy the link instead. A test message in Settings shows why. |
| Either deployment key refusal, whatever the service (replaces 1.17's line here, which speaks of the service key) | Not sent: this installation's deployment key is missing or does not match, so the email settings cannot be read. Ask the person who deployed it. Copy the link instead. |
| Refused, not confirmed | story 1.17's two lines, unchanged ("the email service" covers both) |

In Activity too, "the email service" covers SMTP: a message sent by SMTP that the server did not confirm is "The email service did not confirm the message." (ruling 4 of the whole-story review, the product owner, 2026-12-19).

## Change sentences, and Activity (builds 2 and 6)

| Setting | Page | Activity, Detail |
|---|---|---|
| Server | Mail server changed from ‹old› to ‹new›. | Mail server: from ‹old› to ‹new›. |
| Encryption | Encryption changed from ‹old› to ‹new›. | Mail server encryption: from ‹old› to ‹new›. |
| User name | User name changed from ‹old› to ‹new›. | Mail server user name: from ‹old› to ‹new›. |
| Password | Password saved. / replaced. / removed. | Mail server password saved. / replaced. / removed. |

‹old› and ‹new› for the server read "‹host›, port ‹port›"; for encryption "From the start" or "STARTTLS"; "None" where there was none. The service's change reads "SMTP server" beside the existing names, and "Unknown service" for an earlier one this version does not know (D-14). "Turn off email?" is not asked from that state, since email is already off.

## Documentation (build 5, `site-studio/README.md`, "Email through your own mail server")

Not shown in the app; written by build 5 and read by the orchestrator. It must say:

- the two forms of encryption and their usual ports, and that the certificate must name the server as entered;
- the commented block of `config.capnp`: which address and which certificate file to put in it, that the line trusting the usual authorities must stay, and that a restart is needed;
- that a web server in front must wait at least 60 seconds for a reply;
- where the server log shows why a secure connection failed, with the two reasons seen;
- what cannot be done on Cloudflare.

## Route summaries (`shared/routes.ts`, build 2)

| Route | Summary |
|---|---|
| `settings` (amended) | adds: for an SMTP server its host, port, encryption and user name, never the password; and which kind of host the installation runs on |
| `settingsEmail` (amended) | adds: or an SMTP server's host, port, encryption, user name and password; a saved password is kept only for the same host, port and user name |
| both (corrected by build 3; Claude, accepted on the product owner's instruction, 2026-12-19) | a saved key is answered with its last 4 characters; a password with who saved it and when, and none of its characters |
