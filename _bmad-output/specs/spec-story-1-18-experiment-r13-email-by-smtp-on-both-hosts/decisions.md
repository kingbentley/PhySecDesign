# Story 1.18: decisions (ruled and frozen 2026-12-18)

**Ruled 2026-12-18: every item is ruled as its option (a).** The product owner ruled D-1 (with D-21), D-2 to D-4, D-6 to D-11, D-15, D-16, D-18, D-19 (with `wording.md`) and D-23 to D-25: "Yes, all 17", after the orchestrator showed them each question with its recommendation, the wording and the one real run. The orchestrator passed the answer on to the session that wrote this file. The rest, D-5, D-12 to D-14, D-17, D-20 and D-22, are "Claude, accepted on Kevin's instruction, 2026-12-18"; the product owner may overrule any. Rejected options are kept for the record.

**Not covered by these rulings, and still the product owner's:**

- the go-ahead for the real run, on the day and with them present (build 4);
- the result of that run (the gate), and what to do about a host on which only one form of encryption delivers, or on which the check of a wrong certificate shows nothing (D-1, D-5);
- the shorter text for Cloudflare, if its log does not hold the reason for a failed secure connection (`wording.md`).

**Earlier rulings amended, recorded here only; the other stories' folders are unchanged:** D-7 amends CA-35 and this story's own line, for the SMTP password alone. D-9 narrows this story's line on the server's reply. D-10 adds to CA-42. D-11 amends 1.17's D-4, D-25 amends 1.17's D-11 for SMTP alone, and D-19 replaces one line of 1.17's `wording.md`. D-15 and D-24 are exceptions to standing rule 7.

Each item keeps the kind it was put forward as:

- **Product owner's**: security, access, visible wording, a change to an earlier ruling of theirs, or anything that needs a real server, mailbox, account or deployed run.
- **Orchestrator's**: design within those.

**Flag** marks a ruling that changes an earlier ruling, table, reply shape or rule. "1.17's D-n" is story 1.17's decision; a bare "D-n" is this story's. Code references are to `site-studio/` at `9fff12e`. "Measured" means seen on 2026-12-18 on the product owner's workstation, with the repository's own runtime (workerd 1.20261117.1) and a throwaway mail server on the same machine; `brownfield.md` section 6 has the results. [n] is a source listed at the end.

## At a glance

| D | Question | Ruled (a) | Kind; whose ruling |
|---|---|---|---|
| D-1 | The real run that decides whether SMTP is offered | One session after build 3, before any screen: both hosts, one throwaway installation on the test account | **Product owner's** (deployed run, mailbox); the product owner |
| D-2 | Which mailbox | A new mailbox made only for this, with a password that can be revoked | **Product owner's** (account); the product owner |
| D-3 | An administrator names a machine the server connects to | Any host name and port; the runtime's network rules are the limit | **Product owner's** (security); the product owner |
| D-4 | Encryption | Always, in one of two forms the administrator chooses; the certificate always checked | **Product owner's** (security); the product owner |
| D-5 | Telling "not reached" from "secure connection failed" | Connect first, start encryption as a second step, for both forms | Orchestrator's; Claude |
| D-6 | How the server signs in | User name and password, by `PLAIN` or `LOGIN`; both always required | **Product owner's** (security); the product owner |
| D-7 | What Settings shows of a saved password | That one is saved, by whom and when; no characters of it | **Product owner's** (security), **Flag** (CA-35, the story's own line); the product owner |
| D-8 | A saved password and a changed server | Changing the host, port or user name needs the password again | **Product owner's** (security); the product owner |
| D-9 | What an error may show | The server's reply on the test message only, cleaned; elsewhere our own sentence | **Product owner's** (security); the product owner |
| D-10 | A limit on the whole send | 50 seconds, beside CA-42's 10 and 30 | **Product owner's** (adds to CA-42); the product owner |
| D-11 | What is tried again | Whatever certainly sent nothing and may pass: not reached, cut off or timed out early, a 4xx reply | **Product owner's**, **Flag** (1.17's D-4); the product owner |
| D-12 | How the message is written | Our own small writer: plain text, base64, no library | Orchestrator's; Claude |
| D-13 | Where the details are stored | One new table; no installation re-created | Orchestrator's; Claude |
| D-14 | A stored service this version does not know | A state of its own; email off until changed | Orchestrator's (its text is D-19's); Claude |
| D-15 | How the page knows its host | A fixed word in each host configuration | **Product owner's**, **Flag** (standing rule 7); the product owner |
| D-16 | The private mail server setting | A documented block in the self-hosted configuration, naming one address | **Product owner's** (security, network access); the product owner |
| D-17 | Certificates and servers in tests | Made for each run with `openssl`; only this machine is ever named | Orchestrator's; Claude |
| D-18 | A browser offering to keep these secrets | Look in real browsers; if it happens, use a masked text field | **Product owner's** (security, accessibility); the product owner |
| D-19 | Wording | `wording.md` as written | **Product owner's** (wording); the product owner |
| D-20 | A standing check of self-hosted email | One script, also run in CI | Orchestrator's; Claude |
| D-21 | Two older questions waiting for a deployed run | Answered in D-1's session | Part of D-1; the product owner |
| D-22 | Build split | Nine builds, with the gate at build 4, and one more only if the gate fails | Orchestrator's; Claude |
| D-23 | Which builds may use Sonnet | Builds 1a, 7 and 8 only | **Product owner's**; the product owner |
| D-24 | Outgoing sockets | Allowed for this story; the architecture's list gains them after a pass | **Product owner's**, **Flag** (standing rule 7, AD-16); the product owner |
| D-25 | The mail server refuses the saved sign-in | Email stops counting as working until a test message is accepted | **Product owner's** (security, visible flow), **Flag** (1.17's D-11); the product owner |

## Decisions

1. **D-1 The real run (experiment R13's gate)** — Ruled (a): the product owner, 2026-12-18. **Product owner's.** The story offers SMTP only if R13 passes on both hosts (CA-40). A pass is a message delivered to a real mailbox from each host after signing in. No test on this machine can show that.
   - **What can be shown without it:** everything the code does: both forms of encryption, sign-in, refusals, bad certificates, time limits and the private-server setting, all against a throwaway mail server on this machine, also under the self-hosted runtime. From Cloudflare, only what R13 showed on 2026-11-19: encrypted connections to two public mail services reached the point of signing in.
   - **What cannot:** a delivery from Cloudflare; whether a mail provider accepts a sign-in from Cloudflare's addresses; whether Cloudflare allows D-5's order of steps on port 465; what Cloudflare's log says when a certificate is refused; arrival in a mailbox or a spam folder.
   - (a) **Ruled.** One session, after builds 1 to 3 (the server can send by SMTP) and before any screen is built.
     - **Used:** the test account "PhySec Site Studio" only; one throwaway installation (`site-studio-test-18a`) with the product's own code and a deployment key as its secret, and one small throwaway probe for D-21 (`site-studio-test-18b`); Wrangler, signed in as the product owner; a look at the installation's log in Cloudflare's dashboard; D-2's mailbox. From the workstation, the same bundle under the self-hosted runtime with the configuration of story 1.1 and its data in a temporary folder.
     - **Messages:** four test messages, one for each form of encryption from each host, all to the mailbox that sends them. Three more attempts on each host send nothing: a made-up wrong password once, and the provider's server called by its number once for each form of encryption, with a made-up password, so that its certificate does not match.
     - **Time:** about an hour of the product owner's presence, and the time to make and remove the mailbox (estimates). Both Workers and the temporary folder are deleted at the end of the same session, and the deletion is checked.
     - **Cost:** no new purchase. Story 1.2's acceptance run recorded the test account on the paid plan ($5 a month plus use, November 2026); check that it still is.
     - **The password:** the product owner types the address, user name and password at a hidden prompt of a script in their own terminal. The script prints and records none of them. They do leave its memory: each installation stores the address as its administrator's email, the provider's host and the user name in its settings and Activity, and the mailbox's password encrypted, as the product does, and passes the password to the provider's server. The Cloudflare one is reachable by anyone who knows its address, behind a generated password, until it is deleted. So the script turns email off and deletes both installations at the end, on a failure and on a first Ctrl+C; if its window is closed or it crashes, they are deleted by hand, by the names and folder it printed at the start. Removing the password at the provider afterwards is the safeguard that always works. Cloudflare may keep log lines of a deleted Worker for its own time; they may name the provider's server, and should hold no password or address. The provider's host is fixed for the run by D-2's ruling, not typed, so that a typing mistake cannot send the password to a look-alike.
     - **Result:** the product owner looks in the mailbox and answers "arrived", "in spam" or "not there" for each message. Arrival in the spam folder counts as delivered, and is recorded.
     - **A pass** is: on both hosts, both forms delivered, and for both forms the server called by its number was refused while encryption was being set up. If a host let that sign-in go ahead, SMTP is not offered, whatever was delivered.
     - **Back to the product owner:** a host on which only one form delivered (the choices: offer only that form on both hosts, use D-5 (b), or count it as a failure), or on which the wrong certificate failed at another step. A refusal counts for a form only where that form also delivered, since otherwise it may have nothing to do with the certificate; the reason is known only if the log names it.
     - Pros: one approval and one use of the mailbox; the run uses the code that will ship, and meets the story's words ("a deployed Cloudflare test installation").
     - Cons: if it fails, three server builds were made only for the record.
   - (b) Two sessions: first the old experiment code alone, before anything is built; then the real installation at the end. Pros: a failure costs no build. Cons: two approvals and two deployments, and the first does not test our code. The evidence of 2026-11-19 makes a failure unlikely.
   - (c) No run. SMTP is then not shown to pass, so by CA-40 the Email group stays as it is, and the story closes with that record. Builds 1 to 3 would be pointless: choose this before they start. Build 4b then does the deferred items alone.
   - **If the run fails on either host:** builds 5 to 7 are not built as written. Build 4b takes the SMTP code out of the story branch before it is merged, also build 5's network block if that went first, and does the deferred items that do not depend on SMTP (D-14, D-18 for the two existing keys, D-20 for the HTTP service). The two checks of a private server and of bad certificates (criteria 14 and 15) are made once and recorded before the code goes. Build 8 records the reason (the story's second criterion). Offering SMTP only where it passed would need CA-40 overruled.

2. **D-2 Which mailbox** — Ruled (a): the product owner, 2026-12-18. **Product owner's.** Only they can create an account or give a password.
   - (a) **Ruled.** A new mailbox made only for this run, at a provider that offers sending by user name and password on ports 465 and 587; for example a free Google account with an "app password". Google's app passwords need 2-Step Verification to be on and can be removed afterwards [2]. Google's server is also one of the two R13 reached from Cloudflare. Whether Google asks for a phone number when the account is made was not checked.
     - Pros: nothing of value behind the password; the app password, or the whole mailbox, is deleted the same day.
     - Cons: some minutes to make; a provider may treat a new account with suspicion.
   - (b) An existing mailbox with an app password. Pros: no new account. Cons: while it exists, that password opens the mailbox to mail programs, not only to sending.
   - (c) A business email service's SMTP. Cons: needs an account, usually an own domain, and perhaps payment.
   - (d) A catch-all test service such as Ethereal, with no personal details [5]. It accepts messages and never delivers them, so it is **not** a real mailbox and cannot pass R13. If (a) to (c) are refused, it could show a complete signed-in send from Cloudflare on port 587, leaving only the delivery unshown. It needs approval too.
   - Microsoft 365 is not advised: Microsoft has announced the end of this way of signing in [3].

3. **D-3 An administrator names a machine the server connects to** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security).** Story 1.17's D-1 chose fixed addresses exactly so that nobody could make the server call a machine of their choosing. SMTP needs an address, so that protection ends here.
   - (a) **Ruled.** Any host name or number, and any port from 1 to 65535. What limits it:
     - On Cloudflare the platform refuses private addresses, Cloudflare's own addresses and port 25 [1]. Self-hosted, the runtime refuses every private address, this server included, unless the deployment allows it (D-16).
     - The server speaks only SMTP there. It sends no password, address or text before encryption with a checked certificate. It shows a server's words only on the test message, and only those that came over the checked encryption (D-9).
     - Only an administrator can save or test. Every save is in Activity. The hour's 100 messages (1.17's D-6) also bound the attempts.
     - Limit kept: someone with an administrator's session can learn from the test's answers whether an address and port answer, and the number a service there replies with, up to 100 times an hour; with D-16's setting, also at the address that setting names. They can also send the installation's later messages through a server of their own, as 1.17's D-24 already accepted for a service account.
   - (b) Only ports 25, 465, 587 and 2525. Pros: less to probe. Cons: an organisation with another port is shut out, and the tests could not use free ports without a switch in the product.
   - (c) The deployment, not Settings, names the server. Pros: a session alone can point it nowhere. Cons: the story asks for the details in Settings.

4. **D-4 Encryption** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security).** The story refuses a server without encryption.
   - (a) **Ruled.** The administrator chooses one of two forms: "From the start" (usually port 465) or "STARTTLS" (usually port 587). Choosing SMTP starts with "From the start" and port 465. Choosing a form fills in its usual port if the port is empty or is the other form's usual one.
     - With STARTTLS, a server that does not offer it, or refuses it, is reported as not offering a secure connection, and nothing more is sent.
     - Anything that arrives after the server's answer to STARTTLS and before encryption ends the attempt, since someone on the way could have slipped it in.
     - The certificate must name the host as entered and come from an authority the runtime trusts. There is no "accept anyway".
     - Once encryption has started, what the server said before is forgotten and asked again.
   - (b) Work the form out from the port (465 from the start, any other STARTTLS). Pros: one field less. Cons: wrong for some servers, with a confusing error.
   - (c) Try one, then the other. Cons: two connections, twice the waiting, and an error that may be about the wrong one.

5. **D-5 Telling the failures apart** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's. The story wants "not reached" and "secure connection failed" told apart.
   - Measured: if the runtime is asked for encryption from the start, a refused connection, a blocked address, an unknown name and a bad certificate all give the same error text. They cannot be told apart.
   - Measured: if the connection is opened in the runtime's `starttls` mode and encryption is started at once, without a word of SMTP, a server that expects encryption from the start works normally, and the two kinds of failure come at two different steps.
   - (a) **Ruled.** Always open in `starttls` mode. For "From the start", call `startTls()` as soon as the connection is open; for STARTTLS, after the server agreed. One connection, one code path.
     - Not shown: that Cloudflare allows this on port 465. Its page neither forbids nor mentions it [1]. D-1's run checks it. If it fails there, (b) is the fallback and its text needs a ruling.
   - (b) Ask for encryption from the start and say "could not be reached, or its secure connection failed". Cons: not what the story says.
   - (c) After a failure, open a second, bare connection to see whether the server answers. Cons: a second connection and a guess.

6. **D-6 Signing in** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security).**
   - (a) **Ruled.** A user name and a password are always required, and sent with `AUTH PLAIN`, or with `AUTH LOGIN` where the server offers only that. Both carry the password itself, which is why D-4 never sends it unencrypted. A server that offers neither is reported so, with nothing sent.
     - Cons: a server that takes messages without signing in, and one that needs OAuth, cannot be used. Microsoft plans to end passwords for this in Microsoft 365; the page read gives no date [3]. Both are recorded as limits.
   - (b) Make the user name and password optional. Pros: internal mail servers without sign-in work. Cons: the story speaks of signing in throughout; more states to test.
   - (c) Add OAuth. Cons: a registered application and tokens to renew; a story of its own.

7. **D-7 What Settings shows of the password** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security). Flag**: the story says the password is "stored and shown as story 1.15 states for secrets", and CA-35 shows a secret's last 4 characters.
   - (a) **Ruled.** Stored as story 1.15 states: encrypted with the deployment key. Shown as "A password is saved, saved by ‹name› on ‹date and time›.", with no characters of it shown or stored. The last 4 characters of a 40-character key give little away; of a 10-character password chosen by a person they are nearly half.
     - Cons: two saved passwords cannot be told apart by looking; the name and date can help.
   - (b) The last 4, as the story says. Pros: one rule for all secrets. Cons: the above, in every administrator's Settings and in the backup.
   - Under both: 8 to 256 characters, no control, formatting or line-separating characters (the server's cleaning of a reply would change them, and the password could then slip past it); spaces around it are removed, as for the keys, and spaces inside are kept. A shorter password could not be reliably hidden in a server's reply (D-9), so a server whose password is shorter cannot be used.

8. **D-8 A changed server** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security; follows 1.17's D-13 and D-27).**
   - (a) **Ruled.** Changing the host, the port or the user name needs the password entered again in the same save, and so does changing to SMTP from another service. Changing the sender address or the form of encryption does not. The encrypted password names its host, port and user name, so rows mixed up in storage cannot send it elsewhere. Any change drops waiting reset messages and the "working" mark, as 1.17's D-13 says. Turning email off, or choosing another service, deletes the password and all SMTP details.
     - Why: otherwise someone with an administrator's session could point the saved password at a server of their own and read it.
   - (b) Keep the password whatever changes. Cons: the above.

9. **D-9 What an error may show** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security; extends 1.17's D-3).**
   - (a) **Ruled.** Outcomes: accepted; refused, with the server's number and step; not confirmed; and seven new ones that certainly sent nothing: not reached, secure connection failed, no secure connection offered, sign-in not offered, not a mail server, connection lost, and timed out, with the step. Only number 535 at the sign-in is said to be about the user name or password.
     - The server's own reply is shown on the test message only, cleaned as 1.17's D-3 says, and only if it came after encryption was up: before that, someone on the way could write it, so a refusal then shows its number alone (narrower than the story's line). The password, the user name and password as sent (base64), and any 8 or more consecutive characters of either, become "[password]"; the search ignores line breaks, reply numbers and spaces. A reply that is not SMTP is never shown.
     - Settings' last failure, invitations, Activity and our own log line hold only the outcome, the step and the number.
     - The runtime's own log line holds the reason for a failed secure connection. Measured: "NotValidForName" and "UnknownIssuer", and no credential.
   - (b) Never show the reply. Cons: the story asks for it.

10. **D-10 A limit on the whole send** — Ruled (a): the product owner, 2026-12-18. **Product owner's (adds to CA-42).** CA-42 gives 10 seconds to connect and 30 for each reply. A send has up to eleven replies, so a slow server could hold one for more than five minutes. The page would have given up long before, and the job would hold back other messages.
    - (a) **Ruled.** CA-42's two limits, 10 seconds for setting up encryption, and 50 seconds for the whole send. 50 leaves room for 10 + 10 + 30, so a server that stops answering once is usually still reported by its step. The page waits 65 seconds for a test or an emailed invitation, whichever service is used. Once the message has been handed over, running out of time is "not confirmed"; before that it is "timed out" and nothing was sent.
      - Side effects, recorded: a run of the job can take 50 seconds instead of 10, so waiting requests can gather to about 5,200 short rows instead of 1,200 (1.17's D-29; the 15-minute ceiling is unchanged), and 1.17's limit 14 becomes easier to use: the job sends one batch at a time, so a signed-in person who asks for someone else's email and then for their own can tell from the delay whether that email has an account, and a conversation by SMTP takes longer than one HTTP call (limit 12). A web server in front of a self-hosted installation must wait at least 60 seconds for a reply.
    - (b) CA-42 alone. Cons: the above.
    - (c) 25 seconds in all, so that nothing else changes. Cons: contradicts CA-42's 30 seconds for a reply.

11. **D-11 What is tried again** — Ruled (a): the product owner, 2026-12-18. **Product owner's** (amends their ruling). **Flag**: 1.17's D-4 tries again after 429 and 503. In SMTP, 503 is a permanent error and the temporary ones are 400 to 499, so the number alone no longer decides.
    - (a) **Ruled.** The sender says whether a failure is for "later". HTTP: 429 and 503, as now. SMTP: any 4xx reply, not reached, and connection lost or timed out before the message was handed over. Between sending the sign-in and its acceptance only a 4xx reply is tried again: a lost connection or a time limit there is not, so that a server that drops bad sign-ins does not see three. The waits, the three tries and the new secret each time stay as in 1.17's D-4. Not tried again: any 5xx, every failure of the secure connection, sign-in not offered, not a mail server, not confirmed. Every outcome that certainly sent nothing withdraws its reset link, as a refusal does today.
    - (b) Try again only after a 4xx reply. Cons: a mail server restarting for a minute loses the message.

12. **D-12 How the message is written** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's.
    - (a) **Ruled.** A small writer of our own in `server/email/`: `From`, `To`, `Subject`, `Date`, `Message-ID` (random, at the sender's domain), `MIME-Version`, `Auto-Submitted: auto-generated`, and the plain text in base64 with lines of 76 characters. Names and subjects with other than plain ASCII are written as encoded words. No line of the text can then begin with a dot or be too long, and no link is cut. A command holding a line break or a NUL is never sent. An address with other than ASCII characters is sent with `SMTPUTF8` where the server offers it, and as it is otherwise, for the server to refuse. The name the server gives itself in `EHLO` is the fixed word `client.invalid`, which says nothing about the installation; if build 4's provider refuses it, the fallback is `[127.0.0.1]`.
    - (b) A library. Cons: the usual one, Nodemailer, is written for Node's network interface; whether it runs on both hosts was not looked into, and it would be the server's first dependency beside `zod`.

13. **D-13 Where the details are stored** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's.
    - (a) **Ruled.** `smtp` becomes a third choice of the stored service. Host, port, form of encryption and user name go in one new one-row table, `email_smtp`; the password in `settings_secrets` as `email_smtp_password`, its `last4` left empty under D-7 (a). `email_settings` does not change shape, so no installation is re-created. The group keeps its one version and one save.
    - (b) New columns in `email_settings`. Cons: every local and test installation is re-created.

14. **D-14 A stored service this version does not know** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's; its text is D-19's. Deferred from story 1.17's build 1.
    - (a) **Ruled.** The settings read answers a state of its own, "unknown": the group says so, nothing is sent, email counts as not working, and an administrator can turn email off or choose a service, after the same address check as from Off. The other groups work. Such a save is logged as a change from "Unknown service", and deletes every stored email secret, also one whose name this version does not know, and the SMTP details that do not belong to the new choice. Every save does that deletion, whatever was stored, so a password cannot be left behind by a return to another version.
    - It protects a return to this version from a later one. It cannot help a return from this version to story 1.17's, whose code is already written: there the whole Settings page would fail while SMTP is saved. No release exists yet, so this matters only to test installations (limit 10).
    - (b) State the limit only.

15. **D-15 How the page knows its host** — Ruled (a): the product owner, 2026-12-18. **Product owner's** (departs from a standing rule). **Flag**: standing rule 7 keeps host-specific code behind the file-store and update interfaces, while this story asks for a different sentence on each host.
    - (a) **Ruled.** Each host configuration gives the Worker one fixed word, `HOST_KIND`: `cloudflare` or `selfhost`. The settings read answers it to administrators, and only the text of the Email group depends on it: no rule, limit or stored value does. If it is missing or not one of the two, the page shows both sentences.
    - (b) Guess from what Cloudflare adds to a request. Cons: a guess, and the local test runtime may add it too.
    - (c) Always show both sentences. Pros: no host knowledge at all. Cons: the story wants no deployment setting mentioned on Cloudflare.

16. **D-16 The private mail server setting** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security: what the server may reach).** The runtime's default reaches only public addresses and trusts only the usual authorities. The story wants a documented deployment setting that changes both.
    - (a) **Ruled.** `config.capnp` keeps the default. It gains a commented block, and the README explains it: an outgoing network that allows public addresses **and the one address of the mail server** (for example `10.1.2.3/32`), keeps the usual authorities, and adds the organisation's own certificate file. The standing check (D-20) takes the block from the file itself, so the documentation cannot drift.
      - The block must keep the line that trusts the usual authorities: by the runtime's schema it is off unless written [4], and without it the server's other encrypted connections would be refused.
      - Limits: the setting applies to all of the server's outgoing connections, not only email; today the only others go to the email services' fixed addresses. The added authority is trusted for those too. It takes a restart.
    - (b) Document `allow = ["public", "private"]`, as the experiment did. Pros: no address to look up, and it survives a changed address. Cons: opens the whole internal network, and the server itself, to D-3's probing.
    - (c) A separate network used only for email. Pros: nothing else gains anything. Cons: a binding that only one host has, and a second code path. Worth it if a later story makes the server call addresses that people enter.

17. **D-17 Certificates and servers in tests** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's.
    - (a) **Ruled.** The tests start a throwaway mail server on this machine. They make a certificate authority and certificates for each run with `openssl` (on the PATH, else the one Git for Windows brings), in a temporary folder deleted afterwards; without `openssl` the run stops and says so. The local runtime is told to trust that authority through `NODE_EXTRA_CA_CERTS`, set in the test configuration before the test plugin loads (measured: works with the server tests' plugin). No switch is added to the product: a test enters `localhost` or `127.0.0.1` like any administrator. A sweep checks that no test names another mail host.
      - Not shown: the same for the browser tests' `wrangler dev`, which uses the same local runtime. Build 6 begins with it.
    - (b) A package that makes certificates. Cons: a new dependency.
    - (c) Certificates in the repository. Cons: a private key in the repository, and an expiry date.

18. **D-18 A browser offering to keep these secrets** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security, accessibility).** Deferred from story 1.17's build 7. Settings' key fields are password fields in a form, so a browser may offer to save them. With an SMTP user name beside a password it looks exactly like a sign-in: the browser might offer to replace the administrator's own saved sign-in for this site, or fill that sign-in into these fields.
    - (a) **Ruled.** Look first: build 7 opens the page in real browsers on the workstation (Chrome, and Edge and Firefox if installed), each with a throwaway profile and made-up values, and records what each offers and fills. If none does either, nothing changes. If one does, all three secret fields become text fields hidden by a style where the browser supports it, and stay password fields elsewhere.
      - Cons: a screen reader may speak the characters typed into such a field, and the browser's other protections for password fields do not apply. Safari cannot be checked on this workstation.
    - (b) Leave password fields whatever is seen, and record it. Pros: the best supported kind of field. Cons: the above.

19. **D-19 Wording** — Ruled (a): the product owner, 2026-12-18. **Product owner's.** `wording.md` lists every new line.

20. **D-20 A standing check of self-hosted email** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's. Closes limit 27 of story 1.17 as far as this story can.
    - (a) **Ruled.** `server-tests/selfhost-email.mjs`, run by `npm run smoke:selfhost-email` and by CI after the existing smoke test. It starts the built bundle under the self-hosted runtime on a temporary copy of the configuration and shows: a reset message by the stand-in HTTP service, also after a stop; the private mail server refused without D-16's block and accepting with it; and a certificate naming another host, and one of an untrusted authority, each giving the outcome the page words, with the reason in the runtime's log. It stays outside `deploy/`, where nothing may name the stand-in.
      - Cost: one more CI step, guessed at one to two minutes.
    - (b) Run it by hand once. Cons: what limit 27 complains of.

21. **D-21 Two older questions waiting for a deployed run** — Ruled (a): the product owner, 2026-12-18. Part of D-1's approval.
    - (a) **Ruled.** In D-1's session: every test route of story 1.8 answers "not found" on the deployed installation; and a small probe, run on Cloudflare and under the self-hosted runtime, measures whether the clock read after a password hash inside a Durable Object differs from the one read before (story 1.6). The probe holds no data.
    - (b) Leave both to the first Epic 10 run.

22. **D-22 Build split** — Ruled (a): Claude, accepted on Kevin's instruction, 2026-12-18. Orchestrator's. Nine builds in strict order (`stories.yaml`): 1a the message as SMTP carries it, 1b the SMTP conversation ("build 1" means both), 2 the settings, 3 sending through it, 4 the real run (gate), 5 the self-hosted setting and its standing check, 6 the Settings page, 7 the invite panel and the secret fields, 8 evidence. Build 4b exists only for a failed gate, or if the run is not made after all. If the run's go-ahead is slow, build 5 may go ahead of build 4; builds 6 and 7 wait for it, and nothing is merged into `develop` before it.

23. **D-23 Which builds may use Sonnet** — Ruled (a): the product owner, 2026-12-18. **Product owner's.**
    - (a) **Ruled.** Builds 1a, 7 and 8. Build 1a only writes text. Build 7 moves texts and a shared rule and may change how a field looks; build 8 records evidence. Builds 1b to 5, and 4b, touch secrets, security or the network. Build 6 handles the password as it is typed.
    - (b) Only build 8. Pros: build 7 touches the secret fields too.
    - (c) Opus throughout.

24. **D-24 Outgoing sockets** — Ruled (a): the product owner, 2026-12-18. **Product owner's. Flag**: standing rule 7 allows no platform feature outside AD-16's list, and the list does not name outgoing TCP sockets. AD-18 and R13 expect them.
    - (a) **Ruled.** Allowed, for `server/email/smtp.ts` alone, with a test that says so. R13 showed them on both hosts without an experimental flag. The orchestrator adds them to AD-16 after a pass.
    - (b) Amend the architecture first, through `bmad-correct-course`. Pros: the rule is never bent. Cons: an amendment for something the gate may still refuse.

25. **D-25 The mail server refuses the saved sign-in** — Ruled (a): the product owner, 2026-12-18. **Product owner's (security, visible flow). Flag**: 1.17's D-11 says a later failed message does not turn "working" off.
    - The case: the mailbox's password is changed at the provider. Every "Forgot password" for a real account, which anyone may press, then makes the server try the old one again, up to 100 times an hour. Providers may lock a mailbox or block the server for that.
    - (a) **Ruled.** For SMTP only: a permanent refusal (5xx) at the sign-in ends the "working" mark. Settings says so and asks for a test message; until one is accepted, "Forgot password" says to ask an administrator and "Email it" is not offered, as with email never tested. Waiting reset messages are dropped.
      - Cons: one wrong refusal by the provider stops email until an administrator acts, and nobody is told except on the Settings page.
    - (b) Leave it, as a limit. Pros: 1.17's rule unchanged. Cons: the above.

## Rulings made during the builds

- **2026-12-19, the product owner** (adds to D-6 and D-7; build 3): a password equal to its user name is refused, compared after trimming. Some mail services take one token as both, and a user name stands in clear in Settings, the backup and Activity. The line is in `wording.md`.
- **2026-12-19, Claude, accepted on the product owner's instruction** (build 3): a user name holding invisible characters (format characters, line and paragraph separators) is refused, as the password's rule does, with the text for a user name that is not valid.
- **2026-12-19, Claude, accepted on the product owner's instruction** (build 3): the route summaries of `settings` and `settingsEmail` say that a password is answered with who saved it and when and none of its characters (`wording.md`).
- **2026-12-19, the product owner** (D-1, the gate; build 4): **the gate is a pass.** On both hosts both forms of encryption delivered to the mailbox (`site-studio/deploy/acceptance/runs/smtp-2026-12-19-4.md`). With the server called by its number, the self-hosted runtime refused both forms as a failed secure connection. On Cloudflare both forms ended as a connection lost with the step `secure`: dropped once encryption came up and before any reply, with no sign-in sent. Asked "Does a connection dropped while securing count as a refusal, so the gate passes, and is the proposed Cloudflare line right?", the product owner answered "Yes to both." Builds 5, 6 and 7 are open; build 4b is not needed. Not shown: that the certificate was the reason for the drop on Cloudflare, whose log gives none; any other mail provider or Cloudflare location.
- **2026-12-19, the product owner** (D-9, D-19; build 4): the line for a connection closed while the secure connection was being set up, as it shows on Cloudflare, is "Not sent: the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate." (`wording.md`). The self-hosted line for a failed secure connection stays as approved.
- **2026-12-19, the product owner approved; Claude specified** (build 4's fix, commit `c4f1039`): a connection lost once encryption is up and before one whole reply over it is `connection_lost` with the step `secure`. It is not renamed `secure_failed`, and it is tried again as any connection lost before the sign-in.
- **2026-12-19, Claude, accepted on the product owner's instruction** (build 4's script, commit `1390a2d`): on port 465 a connection lost without a step is judged "taken", since it can only come after the greeting was read over encryption.
- **2026-12-19, Claude, accepted on the product owner's instruction**: the same line is used on a self-hosted installation for the same case (a connection lost with the step `secure`), which the run did not produce there. The product owner can overrule this.
- **2026-12-19, the product owner** (D-19; build 5): the README section "Email through your own mail server" is approved as written in commit `2730bd8`, the sentences that `wording.md` does not cover word for word included (listed in build 5's report), and the section gains one row explaining "not allowed" in the log. Asked "Do you approve the README wording with the added row, and shall I start build 6?", the product owner answered "Yes to both". The row's text is written in build 6 and shown to the product owner with that build.
- **2026-12-19, Claude, accepted on the product owner's instruction** (build 6): the stored failure (`emailFailure`) may carry `step: "secure"` on a `connection_lost`, as an optional addition that older stored rows read without it, so that the last failure can show the line for a connection closed while securing. No installation is re-created for it.
- **2026-12-19, the product owner** (D-9, D-19; build 6's four wording points, each as Claude recommended; asked "Do you approve the four wording points as recommended, and shall I start build 7?", answered "Yes to both"): (1) the README paragraph on `not allowed` is approved as written in commit `8a2f75d`; (2) a sign-in refused with another number than 535 gets a line of its own, "the mail server refused the sign-in (‹number›)", in the test's answer and the last failure (`wording.md`), built in build 7; it never says that the user name or password is wrong; (3) a password holding an invisible character keeps the line "Enter a password of 8 to 256 characters."; (4) the README gains a short paragraph on setting SMTP up on the page, written in build 8 and shown to the product owner then.
- **2026-12-19, the product owner** (D-9; build 7; as Claude recommended; asked "Shall I leave the refused sign-in line as it is and start build 8?", answered "Yes to both"): in the invite panel a mail server that refuses the sign-in keeps the line of any refused message, "Not sent: the email service refused the message. Copy the link instead.", with no word of Settings. A permanently refused sign-in stops email, and Settings then says why. The masked secret fields of build 7 stand as built under D-18 (a), its named cost included.
- **2026-12-19, the product owner** (D-19; build 8): the README paragraph "Setting it up on the Settings page" is approved as written in commit `f067975` (answered "Approve as written" in the build session, and "Yes to both" to the orchestrator). Asked again because the two answers differed on it, the product owner then ruled: "Add the sentence on the https address and deployment key to the README." The sentence is "The installation needs an https public address and a deployment key first.", added to that paragraph with the fixes of the whole-story review; `evidence.md` and build 8's spec, which say the paragraph names no prerequisites, are corrected with it.
- **2026-12-19, the product owner** (the whole-story review; each as Claude recommended; asked "Do you accept my four recommendations, and shall I start the fix session?", answered "Yes to both"): (1) the README is changed in three places: the sentence on keeping the password (changing the encryption on a usual port also changes the port, so the password is asked for), a row for `InvalidContentType` in the table of log reasons, and the mail server's password named in the warning about the local deployment key; the exact words are shown to the product owner before the push. (2) Adds to D-4 and D-11: a 4xx reply to `STARTTLS` (454, 421) is tried again later as any 4xx reply is; the visible line stays "does not offer a secure connection". (3) A mail server that repeats the password in another form (percent-encoded, in hex, in other capitals, in base64 that starts elsewhere, in short pieces) gets past the cleaning of its reply: recorded as a limit; only the administrator who sent the test message sees it, and it is never stored or logged. (4) Activity keeps "The email service did not confirm the message." for a message sent by SMTP: "the email service" covers both there, as in the invite panel.
- **2026-12-19, Claude, accepted on the product owner's instruction** (the whole-story review's findings 15 to 19): recorded as limits or deferred. A phone's keyboard may learn or suggest what is typed in a masked secret field (with D-18's costs). With the `email_smtp` row damaged or missing, Settings can still say that email is working while every send is refused as off (Epic 9, the update stories). The real run's script can leave things behind on rare paths (a note for the next story that uses it). The self-hosted check uses one port for all its starts and says little when the runtime does not start (watched in the first CI run; story 2.24). No test holds a send open for longer than 10 seconds through the whole request path (story 2.24).
- **2026-12-19, Claude, accepted on the product owner's instruction** (the whole-story review's fixes, commit `72cdd2c`; checked by the orchestrator: the report, and the diff of `server/`, `shared/`, the README, the workflow and the test helpers read line by line; the checks were the fixing session's, on the tree that was merged): the twelve fixes are accepted. A refused `STARTTLS` is logged without its number, so in the log a 454 looks like a server that never offers it: recorded as a limit, as it was before the change. No standing check fails if the runtime changes the word `InvalidContentType`: accepted. The patches made after the fixing session's review had no second review; the pull request's reviewers are the next look. Not seen at work: the 8-minute limit of the CI step, the 10-second limit in the self-hosted check, the second try of the test helper.
- **2026-12-19, the product owner** (D-19; the whole-story review's fixes): the three README texts of commit `72cdd2c` are approved as written (the sentences on keeping the password, the row for `InvalidContentType`, and the mail server's password in the warning about the local deployment key). Asked "Do you approve the three README texts, and shall I push the branch and open the pull request?", the product owner answered "Yes to both".

## Limits recorded

| # | Limit | From | Fixed by |
|---|---|---|---|
| 1 | Someone with an administrator's session can use the test message to learn whether an address and port answer and with which number, and can send later messages through a server of their own | D-3 | Nothing later (as 1.17's D-24) |
| 2 | Only sign-in by user name and password: no server without sign-in, and none that needs OAuth. Microsoft 365 is expected to stop accepting this | D-6 | Nothing planned |
| 3 | On Cloudflare no private mail server, no port 25, and no server at one of Cloudflare's own addresses | D-3; the platform | Nothing later |
| 4 | "Accepted" means the server took the message; a bounce or a spam folder is not seen | 1.17's limit 2 | Nothing later |
| 5 | A password shorter than 8 or longer than 256 characters cannot be used | D-7 | Nothing later |
| 6 | A send may take 50 seconds; meanwhile the job sends nothing else, and more requests can gather | D-10 | Nothing later |
| 7 | The private-server setting applies to every outgoing connection and needs a restart | D-16 | Option (c), if a later story needs it |
| 8 | The reason for a failed secure connection is only in the runtime's log; whether Cloudflare's log shows it is not known before D-1's run | D-9 | D-1's run says |
| 9 | Whoever runs a mail server on the way can read the messages | 1.17's limit 8 | Nothing later, by design |
| 10 | An installation with SMTP saved, returned to story 1.17's version, cannot open Settings | D-14 | Nothing; no release exists |
| 11 | If the connection breaks after the message is handed over, it counts as not confirmed and is not repeated | 1.17's limit 3 | Nothing later, by design |
| 12 | A signed-in person can tell from the delay of their own reset message whether an email asked for just before has an account; easier by SMTP than by the HTTP services | 1.17's limit 14, D-10 | Nothing later |
| 13 | A later version's email details that this version cannot name (its secrets excepted) stay in storage after a return to this one | D-14 | Nothing later |
| 14 | A mail server that refuses the sign-in without a number (it hangs up or stays silent) does not stop email: each "Forgot password" for a real account signs in again with the same password, up to 100 times an hour. A dropped connection does not show that the password is wrong (the product owner, 2026-12-19: D-25 kept as ruled) | D-25; build 3 | Nothing later |
| 15 | On Cloudflare the reason for a failed secure connection is never shown: a server whose certificate names another host shows as a connection closed while the secure connection was being set up, and the log gives no reason. A server that hangs up at that moment for another reason gets the same line | D-1's run; D-9 | Nothing later; the platform |
| 16 | A connection closed while the secure connection was being set up is tried again, where a refused certificate on a self-hosted installation is not: a wrong server name on Cloudflare costs the retries before the failure stays. Nothing is sent meanwhile | Build 4's fix; D-11 | Nothing later |
| 17 | The gate's evidence is one mail provider (Gmail), one Cloudflare location, and a self-hosted run on Windows without Docker | D-1's run | Build 5's standing check for self-hosted on Linux; nothing for other providers |

## Sources (read 2026-12-18)

1. Cloudflare, TCP sockets: `https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/`; connection and time limits: `https://developers.cloudflare.com/workers/platform/limits/`. At most six connections of one invocation may be opening at once; a Durable Object's alarm may run 15 minutes.
2. Google, app passwords: `https://support.google.com/accounts/answer/185833`.
3. Microsoft, basic authentication: `https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online`. The page points to another for current dates, which was not read.
4. The self-hosted runtime's network and encryption options: `node_modules/workerd/workerd.capnp`, `struct Network` and `struct TlsOptions`, version 1.20261117.1.
5. Ethereal: `https://ethereal.email/`, `https://ethereal.email/help`.
