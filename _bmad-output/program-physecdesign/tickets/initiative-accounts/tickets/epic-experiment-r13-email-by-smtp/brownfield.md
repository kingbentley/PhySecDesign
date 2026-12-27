# Story 1.18: brownfield

What exists at `9fff12e`, read from the code on 2026-12-18, and what this story does with it: **extends**, **generalises** or **leaves alone**. Paths are under `site-studio/`. Line numbers are a guide.

## 1. Sending (story 1.17)

- `server/email/sender.ts`: `send(service, key, message, outside)` builds a service's HTTP request, makes the one outside `fetch` and answers accepted, refused (status, raw words) or unconfirmed. `Outside` carries the `fetch`, the clock and the stand-in, so a test can replace them. **Generalises**: it chooses between HTTP and SMTP by the details given; `Outside` gains the socket's `connect`. The HTTP path does not change.
- `cleanedWords` (151) hides every run of 8 or more of the key's characters. **Generalises**: it takes the list of secrets to hide and the word to show for them. A secret shorter than 8 characters would not be hidden, hence D-7's least length.
- `server/email/messages.ts`: `EmailMessage` is `from` (a quoted name and an address), `to`, `subject`, `text`, each already cleaned; `mailbox` writes an address so that it reads as one. SMTP also needs the sender's address without the name. **Extends** (build 1a): the message gains that address, from the same `mailbox`, and the sender's name alone.
- `Outside.clock.after` is `AbortSignal.timeout`, which cannot be cleared, and many tests freeze `clock.now`. **Extends**: a timer that can be cancelled; SMTP's limits never compare times.
- `REQUESTS` is keyed by every service, so adding `smtp` to the list stops `sender.ts` from compiling. **Changes** to the HTTP services' own type.

## 2. The store and its callers

- `server/installation/emailStore.ts`: `EmailDetails` (184) is version, service, sender, key. `readDetails` (326) joins `email_settings` with the key's row and answers null for a service it does not know. `save` (283) follows version, address rule, needed key, key refusal, changes. `recordOutcome` (411) writes the last failure. **Generalises**: details become one of two shapes, HTTP or SMTP.
- `group()` (260) answers the stored service as it is; the reply's schema refuses one it does not know, so the whole settings read fails. **Changes** (D-14).
- `recordOutcome` clears the last failure on any acceptance, and only a test sets the mark; `ActivityLog.append` refuses a secret's name it does not know, which rolls the save back. **Changes** for D-25 and D-14.
- `workingAt` (433) reads only the mark, so an unknown service once tested would still count as working for the signed-out read (`signInStore.ts` 1807), `addNotice` (465), `Installation.ts` (867, 1116) and the job's `tidy` (177). `detailsAt` (350) would answer `settings_changed` for ever. **Changes** in one place, `row()`.
- The router checks a reply after the object has committed, and `settingsEmailReply.changes` holds at most 3: from Resend to SMTP there are 7. **Changes** the limit. `activity.ts` (239) checks the earlier service against the known list. **Extends** with "unknown", as an earlier value only.
- `failureOf` (221) already answers null for a failure it does not know. **Leaves alone.**
- `server/installation/emailJob.ts`: `TRY_AGAIN_STATUSES` (52) is 429 and 503, and `record` (299) treats only `refused` as "nothing was sent", withdrawing the link there. **Generalises** (D-11): the sender's result says whether nothing was sent and whether to try later. The catch path of `deliver` (289) has the same test for `refused`.
- The comment on `email_waiting`'s bound (head of `emailStore.ts`, and 1.17's D-29) assumes sends end within 10 seconds. **Changes** with D-10.
- `Installation.ts`: `settingsEmail` (1035), `settingsEmailTest` (1070), `emailInvitation`. **Extends** the first two's input and reply; the third only passes outcomes on.
- `settings_secrets`: `saveSecret` (333) always stores the last 4 characters; `last4` is `NOT NULL`. **Extends**: a secret that keeps none stores an empty text, and its state is answered without it.

## 3. The page

- `src/admin/SettingsPage.jsx` `EmailGroup` (859): service, sender, key, notice, test. `checkEmail` (173), `storedOf` and the fields list (100–113) name each field. **Extends** with the SMTP fields, shown only for that choice.
- `EMAIL_SERVICE_CHOICES` fills the page's list (895), so a new service would show at once: builds 2 to 5 keep it off the page.
- `settingsClient.js`: 25-second wait for the test; texts that say "the service". **Extends.**
- `src/admin/invitationClient.js`: its own list of outcomes (192) and its own 25 seconds (29). An outcome it does not know reads "there was no answer". **Changes** to the shared list and wait (deferred row).

## 4. Guards that must change, and only so far

- `tests/outgoing-requests.test.mjs`: no file may name `cloudflare:sockets`. It becomes: `server/email/smtp.ts` alone may, exactly once. The rest stays.
- `server-tests/host-config.test.ts`: both host configurations. `HOST_KIND` joins; the self-hosted default network stays absent from the active text, which gains its own assertion.
- `server-tests/activity-secrets.test.ts`: every table classified; `email_smtp` joins, and the password is searched for in both log tables.
- `tests/activity-describe.test.mjs`, `settings-rules.test.mjs`, `settings-client.test.mjs`, `email-rules.test.mjs`, `server-tests/settings-store.test.ts`, `email-settings.test.ts`: exact lists and reply shapes.

Any other change to an earlier test is listed in its build record with the reason. No route is added, so the route lists do not change.

## 5. The R13 experiment (`experiments/r13-smtp/`)

- `worker.js` is a small SMTP client: the starting point for `smtp.ts`, not a copy of it. It has no time limits, asks for encryption from the start in the way D-5 rejects, ignores bytes that arrive before encryption, offers only `PLAIN`, and writes non-ASCII text unencoded.
- `smtp-server.mjs` and `make-certs.sh` are the starting points for the tests' server and certificates.
- The experiment folder stays as it is: it is a record.

## 6. Measured for this spec (2026-12-18)

On the product owner's workstation (Windows 11), with workerd 1.20261117.1 from the repository's own dependencies, a probe Worker and a throwaway mail server, all in a temporary folder outside the repository. No outside server was called; one lookup of a name that cannot exist (`no-such.invalid`) was made.

| Case | Encryption asked for from the start | Opened in `starttls` mode, `startTls()` at once |
|---|---|---|
| Good certificate | works | works |
| Certificate names another host | `opened` fails: "proxy request failed, cannot connect to the specified address" | connection opens; encryption fails: "internal error; reference = …" |
| Authority not trusted | the same text | the same as above |
| Server without encryption on that port | the same text | the same as above |
| Nothing listening; unknown name | the same text | the connection fails with "proxy request failed, …" |
| Default network, private address or `localhost` | the same text | the connection fails with "proxy request failed, …" |
| Server accepts and stays silent | no answer until our own limit | connection opens; no answer until our own limit |

- STARTTLS after a greeting behaves like the right-hand column.
- The runtime's log held "invalid peer certificate: NotValidForName", "invalid peer certificate: UnknownIssuer", and for a blocked address "connecting to 127.0.0.1:4465 is not allowed". It held no user name or password; none was sent in these cases.
- After a failed start of encryption, every later use of the socket fails too, and each writes its own log line: touch it once.
- Closing a socket whose encryption never finished did not end within half a second: never wait for a close.
- An error text with a reference number is the runtime's own and is not shown to anyone.
- With `NODE_EXTRA_CA_CERTS` set inside the test configuration before the test plugin is loaded, the server tests' runtime trusted the throwaway authority for both forms and refused the wrong name.

Not measured: anything on Cloudflare; `wrangler dev`; a server on another machine; Linux.
