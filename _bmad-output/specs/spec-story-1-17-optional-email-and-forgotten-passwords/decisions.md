# Story 1.17: decisions (draft, awaiting rulings)

Nothing here is ruled. Each item is written into the spec on its recommended option (a). Kind:

- **Product owner's**: reads one of Kevin's earlier rulings, sets a security or access rule, fixes visible wording, or costs money or needs an account.
- **Orchestrator's**: design within those.

**Flag** marks an item that changes an earlier story's ruling, table, reply shape or tests. "Story 1.n's D-n" names an earlier decision; a bare "D-n" is this story's. Code references are to `site-studio/` at `2c4c7e0` (`brownfield.md`). Outside facts carry a source number, listed at the end.

## At a glance

| D | Question | Recommended (a) | Kind |
|---|---|---|---|
| D-1 | Which email services | Two named services, Resend and Postmark, with addresses fixed in the code | Product owner's (account, cost) |
| D-2 | What the server may call | Only the chosen service's fixed `https:` address; no redirect followed; 10 seconds | Product owner's (security) |
| D-3 | What the service's error may show | Its status and cleaned words on the test message only; everywhere else our own sentence | Product owner's (security) |
| D-4 | The job and the deployment key | The installation object's alarm; no secret waits at rest; the job alone reads the deployment key from `env` | Product owner's (security), **Flag** (story 1.5's D-22) |
| D-5 | "Forgot password" the same for every email | The request never looks at the accounts; the job does | Product owner's (security) |
| D-6 | Counting the limits | Rolling hour, in the installation object; address limit at the request, the other two at the send | Product owner's (security) |
| D-7 | Links cancelling each other | As CA-54, but only once the service has accepted the message | Product owner's (reads CA-54) |
| D-8 | The owner's notice | A waiting message made in the issuing step; a failure is not reported to the administrator | Product owner's |
| D-9 | Using an emailed link | Story 1.11's use unchanged, with no issuer and no later notice | Product owner's (security), **Flag** (story 1.11's D-4, D-6) |
| D-10 | Emailing an invitation | Sent while the administrator waits; the page sends the link's secret back | Product owner's (security) |
| D-11 | "With email working" | Configured and a message accepted since the last change; the sign-in page learns yes or no | Product owner's (access, visible flow) |
| D-12 | Missing or different deployment key | Saving is refused as for the map key; the job waits and tries again | Product owner's (security) |
| D-13 | Changes while messages wait | Any change to the group drops waiting reset messages; an address change applies to them | Product owner's (security) |
| D-14 | A public address on plain `http:` | Email cannot be turned on until it is `https:` (loopback excepted) | Product owner's (security) |
| D-15 | Activity entries | Three new kinds, three setting names; limits logged once an hour each | Product owner's (wording; narrows CA-53) |
| D-16 | Wording and message texts | `wording.md` as written | Product owner's (wording) |
| D-17 | Message format | Plain text, link tracking off | Product owner's (security) |
| D-18 | Reaching a stand-in service in tests | A deployment variable that accepts only a loopback address | Product owner's (security) |
| D-19 | Tables | New tables, and a changed `password_resets`; installations re-created | Orchestrator's, **Flag** (story 1.11's D-1) |
| D-20 | What later stories need | One sender interface; dated lines for 1.18, 1.19, 4.2, 8 and 9 | Orchestrator's |
| D-21 | Build split | Ten builds: 1 to 6 server, 7 to 9 screens, 10 evidence | Orchestrator's |
| D-22 | A refused reset link's next step | A "Go to sign in" link on the refused page | Product owner's (wording) |
| D-23 | Evidence from a real service | Optional, separate, only with the product owner's approval and account | Product owner's (account, cost) |
| D-24 | A stolen administrator session and email | Accept as a limit; every step is in Activity | Product owner's (security) |
| D-25 | Which builds may use Sonnet | Builds 8 and 10 only | Product owner's |

## Decisions

1. **D-1 Which email services** — Product owner's.
   - (a) **Recommended.** A choice of Off, Resend or Postmark. The administrator enters the service, the sender address and the service's API key. Each service's address is fixed in the code: `https://api.resend.com/emails` [1] and `https://api.postmarkapp.com/email` [3]. Both take JSON with a plain-text body, answer 200, and authenticate with one header. A third service later is one small adapter and one list entry.
     - Pros: there is no address field, so nobody can make the server send requests to a machine of their choosing; the request shape is tested, not guessed. It does not stop an administrator from using a service account of their own (D-24).
     - Cons: an organisation with another service cannot use email until it is added. A paid or free account with one of the two is needed.
     - Why these two: Postmark can refuse link tracking per message [4]; Resend leaves it off unless the domain turns it on [2]. SendGrid does not accept Unicode in the sender's name [5] and Mailgun needs form data and a region [6]; either can be added. Cloudflare's own service is in beta [7].
   - (b) One generic form: an address, a header name and a body template. Cons: the server sends requests to an address typed in a browser, and a key to it; every service's shape is the administrator's to get right.
   - (c) Generic, limited to a list of host names. Cons: as many lists as (a), with less certainty.

2. **D-2 What the server may call** — Product owner's (security).
   - (a) **Recommended.** Only D-1's fixed address for the stored service. `POST`, `redirect: "manual"`, and any 3xx counts as refused, so a key never follows a redirect. One 10-second limit covers connecting, the reply and reading at most 8 KB of it. The request carries no cookie, no request header from a visitor, and a fixed `User-Agent` (Resend requires one [1]). The key is checked as 20 to 200 visible ASCII characters, so it cannot break a header. Cloudflare refuses private addresses to `fetch` [8]; the self-hosted runtime allows only public ones by default [9], and `config.capnp` is not changed.
   - (b) Follow redirects within the same host. Cons: no service needs it.

3. **D-3 What the service's error may show** — Product owner's (security). The story asks that the test message report "the service's error".
   - (a) **Recommended.** Four outcomes everywhere: accepted, refused (with the status number), unconfirmed (no answer, or a 5xx other than 503, when the message may have gone), and could not be prepared (the key, D-12). Only the test message's reply also carries the service's own words: control characters become spaces, every occurrence of the key or of any 8 or more consecutive characters of it becomes "[key]", and the text is cut at 200 characters. The test message holds no link, so the words cannot repeat one. Invitations, resets and notices answer and record only our sentence and the status, because a service may repeat the recipient or the content [3][5]. The runtime log line names the event, the service, the outcome and the status, never words, recipient, link or key.
   - (b) Never show the service's words. Cons: "refused (403)" does not tell an administrator that the sender's domain is not verified, and reads the story more narrowly than it is written.
   - (c) Show them for every send. Cons: can repeat a reset link.

4. **D-4 The job, what waits and the deployment key** — Product owner's (security). **Flag: amends story 1.5's D-22** ("the object never reads it from its `env`"; Claude, accepted on Kevin's instruction, 2026-11-22).
   - The difficulty: the service's key is encrypted with the deployment key, which the Worker passes in with each request. An alarm has no request, so the job cannot decrypt the service's key under that rule.
   - (a) **Recommended.**
     - The job is a kind, `email`, in the installation object's existing alarm schedule. It is the first use of that schedule, and it exists on both hosts.
     - A waiting row holds no secret: its kind, the typed email (a forgotten password) or the account (a notice), the network address key, the times and the attempts. The job makes the reset secret in memory as it sends and stores only its hash (standing rule 14).
     - The job, and nothing else in the object, reads `env.DEPLOYMENT_KEY`, only to pass it to the existing key guard, which checks it against the stored fingerprint before decrypting. A running object may hold an older `env` for some minutes after a deployment (Cloudflare gives up to 5 for old code [10], and no page says for secrets); an old key that matches still works and any other is refused, so the wrong key can never be used.
     - The wake-up is set 2 seconds after the request, so the reply always leaves before the job starts. Up to 5 messages are sent at once, never two for one account; the rest follow in the next run, so a slow service never holds other work for long. Rows with no account are cleared first and take no place.
     - Refused with 429 or 503: tried again 30 seconds after the first refusal and 2 minutes after the second, three tries in all, each with a new secret. Any other refusal: not tried again. Unconfirmed: not tried again, since the message may have gone; its link stays valid.
     - A restart or deployment during a send: the row was marked started before the send, so it counts as unconfirmed and is not repeated. An administrator's own send (the test, an invitation) is not repeated either: today `call.ts` runs an operation again after the object stops for another release, so these sends need a new option there. A row not started is sent by the next run. A row older than 15 minutes is dropped unsent, so an outage never produces a burst of stale reset messages.
     - A handler never throws for a service's failure, so the runtime's own retries never repeat a send.
     - Pros: no link secret at rest at any time; one amended sentence of an earlier ruling.
     - Cons: the amendment; a person whose message was unconfirmed and never came must ask again.
   - (b) Keep D-22 and hold the derived key in memory from the last request that carried it. Cons: after a restart nothing can be sent until some request happens to bring the key.
   - (c) The Worker sends after its reply (`waitUntil`). Cons: the story names a job of the installation object; a lost Worker loses the message without trace; a reply's work would differ between emails.
   - (d) Store the finished message, encrypted. Cons: a link's secret at rest, against standing rule 14.

5. **D-5 "Forgot password" the same for every email** — Product owner's (security; CA-39, CA-58).
   - (a) **Recommended.** The request checks its origin and header and the shape of the email, counts the network address, writes one waiting row with the normalised email, sets the wake-up and answers `{}`. It never reads the accounts, so nothing in its reply, time or writes can depend on one. The job looks the email up; with no account or a deactivated one it deletes the row and does nothing else. Over the address limit the reply is the same and nothing is stored; with 200 reset rows already waiting, only the address is counted. A message is sent to the account's stored email, never to the typed text.
     - Cost: the typed email waits in storage, in clear, for about 2 seconds, and is dropped by the first run after 15 minutes. While nothing runs (a stopped server, a rollback to a build without this job) it stays. It is never logged.
   - (b) Look the account up in the request and store its identifier or none. Cons: equal only by care, and a later change could undo it.
   - A deeper leak is not closed: someone who watches a mailbox learns that it has an account. That is what the feature does.

6. **D-6 Counting the limits** — Product owner's (security; CA-39, CA-53).
   - (a) **Recommended.** All counts are rows in the installation object, over a rolling hour.

     | Limit | Counted when | Key | Over it |
     |---|---|---|---|
     | 10 requests an hour | the request | the network address key (an IPv6 address by its /64) | usual reply, nothing stored |
     | 3 reset messages an hour | the job's send | the account | the row is dropped |
     | 100 messages an hour | every send, the tests and notices included | the installation | the job drops the row; an administrator is told, with the link still offered |

     A message is counted once, before its first try, and stays counted whatever the service answers, so refusals cannot be used to make endless calls (at most three for each counted message). The cost: during an outage a person's three an hour can be used up. An unknown network address has no address limit, as story 1.3's D-11 ruled for this story by name; the 200-row cap and the other two limits still hold. How often a limit is logged is D-15.
     - Limit kept: a stranger who knows 34 people's emails and uses several addresses can use the 100 messages for an hour. Administrators then copy links.
   - (b) Keep 20 of the 100 for administrators. Pros: closes that. Cons: a number CA-53 does not have.
   - (c) Count an unknown address as one address. Cons: on a server behind no known proxy, ten requests an hour would serve the whole organisation; against D-11.

7. **D-7 Links cancelling each other** — Product owner's (reads CA-54).
   - (a) **Recommended.** As CA-54: an emailed link cancels every earlier unused link of the account, an administrator's included, and an administrator's new link cancels an emailed one. New: the earlier links are cancelled in the step that records that the service accepted the message, and only links made before this one, and only if this one has not itself been cancelled meanwhile. Without those two conditions, two messages in one run, or an administrator's link issued during a send, would leave the person with no working link (reviews R1-1, R2-1, R3-1). A refused, unconfirmed or limited send cancels nothing. For the seconds of a send, and after an unconfirmed one, two links can work; using either cancels the other, as today.
     - Risk kept: a stranger can press "Forgot password" up to three times an hour and so cancel the link an administrator has just handed over. The owner then has a working link in their mailbox, and the password, sessions and two-step verification are untouched. Someone who cannot reach their mailbox, the very case for an administrator's link, can be blocked this way until the administrator turns email off or the link is used first.
   - (b) An emailed link leaves an administrator's link working. Pros: closes that risk. Cons: changes CA-54, and two people may hold working links.

8. **D-8 The owner's notice** — Product owner's.
   - (a) **Recommended.** When an administrator's reset link is issued and email is working, the issuing step also writes a waiting row. The job sends the notice, without the link, to the account's email. The administrator's reply and panel are unchanged: no line claims that the owner was told. A notice that is not accepted, for any reason, writes its own Activity entry naming the account, so using up the hour or changing the Email group cannot hide it.
     - Limit kept: an administrator who turns email off before issuing avoids the notice; Activity records both acts.
   - (b) Send while the administrator waits, and report. Cons: issuing a link would wait up to 10 seconds on a service.

9. **D-9 Using an emailed link** — Product owner's (security). **Flag**: story 1.11's read and use.
   - (a) **Recommended.** The same read and use as an administrator's link: a new password, every session ended, the email's sign-in wait cleared, earlier browser markers ended (`setMarkerFloor`, story 1.16's D-21 for the same reason), two-step verification left on, nobody signed in. An account that owes set-up under story 1.16 owes it at its next sign-in. Two differences: the page cannot name an issuer, so it says what the link does; and no "Your password was reset by" notice follows, since no administrator did it. An earlier unread notice is cleared, as story 1.13's recovery does.
   - (b) Also show a notice at the next sign-in after an emailed reset. Pros: tells an owner whose mailbox was used. Cons: they already find that their password no longer works.
   - (c) Email the owner after every completed reset, as OWASP advises [11]. Cons: a message the story does not list. Worth a later story.

10. **D-10 Emailing an invitation** — Product owner's (security).
    - (a) **Recommended.** "Email it" sends the link's secret back in the request body, as accepting does. The object hashes it, finds the live invitation, and sends to that invitation's email while the administrator waits (at most 10 seconds). Nothing is stored. The recipient, name, role and expiry come from the stored invitation, never from the request. Every outcome keeps the link on screen. It can be pressed again; each press counts in the 100 an hour, and there is no smaller limit for one recipient (limit 11). After the panel closes, an invitation can no longer be emailed: invite again, as for copying.
    - (b) Make a new secret when emailing. Cons: a link already copied would stop working.
    - (c) A tick box on the invite form. Cons: the UX puts the choice beside the link.

11. **D-11 "With email working"** — Product owner's (access, visible flow). The story says "configured" for the test message and "working" for everything else.
    - (a) **Recommended.** Working means: a service, sender and key are saved, and the service has accepted a test message since the group was last changed. Until then Settings says so and offers the test; the invite panel and sign-in page behave as without email. A later failed message does not turn it off; Settings shows the last failure. Signed-out visitors learn one thing, in the session read: whether a reset can be sent by email. That is what the two sign-in texts show anyway. The service's name, the sender and any failure are for administrators only.
      - Pros: no one is told to wait for a message from a service that was never right.
      - Cons: one more press after each change.
    - (b) Working as soon as it is configured. Cons: a wrong key makes "Forgot password" promise a message that never comes.

12. **D-12 A missing or different deployment key** — Product owner's (security; story 1.15's D-9).
    - (a) **Recommended.** Saving a key is refused `deployment_key_missing` or `deployment_key_mismatch` after the gate and the version check, as for the map key. Turning email off never needs the key. A test or an invitation is refused with the same two codes, nothing counted. "Forgot password" is refused `password_reset_email_off` for every email when the key is not usable, checked before the email is looked at. In the job, the rows are tried again every 60 seconds, which uses up none of their three tries, and are dropped at 15 minutes; Settings' last failure says the key could not be read. A saved key that no longer decrypts is treated the same. The request checks the Worker's key and the job the object's, so for some minutes after the key is first set a person can be told a message is on its way when none can go (limit 12).

13. **D-13 Changes while messages wait** — Product owner's (security: what happens to a key).
    - (a) **Recommended.** Any save that changes the group (service, sender or key, or off) also deletes every waiting reset message and the "working" mark in its step. Owners' notices stay, and go out if email works again within 15 minutes. A send already started finishes with the old details; its outcome changes neither the new details' "working" mark nor their last failure, because the group's version is compared. Links already emailed stay valid. Changing the service needs a new key in the same save, so one service's key is never sent to another. Turning email off deletes the key and the sender. The public address is read as each message is made, so a changed address applies to waiting messages.

14. **D-14 A public address on plain `http:`** — Product owner's (security; story 1.15's D-4).
    - (a) **Recommended.** Turning email on is refused `email_needs_https` while the stored public address is `http:` on anything but a loopback host. Such an address can exist only from set-up; a changed one must already be `https:`.
      - Cost, the same as D-4's of story 1.15: an installation on a private network over plain `http:` cannot use email.
    - (b) Allow it with the existing note. Cons: reset pages and new passwords would travel unencrypted from a link we sent.

15. **D-15 Activity entries** — Product owner's (wording).
    - (a) **Recommended.** `setting_changed` for the service and the sender, `setting_secret_changed` for the key. Three new kinds: `reset_link_emailed` (the account, the asking network address, the expiry, and whether the service confirmed it, since an unconfirmed link may have arrived), `email_limit_reached` (which limit; the address, or the account) and `reset_notice_not_sent` (the account). `password_reset` gains a form without an issuer. No entry holds a typed email that has no account. A test, an emailed invitation and a refused reset message are not logged; the story does not ask for them and Settings shows the last failure.
    - This narrows CA-53, which says the log records each time a limit is reached. A limit is logged at most once an hour for each key, and at most 20 address limits an hour, with one further entry saying that more were reached. The log is permanent, and otherwise a stranger could fill it.
    - (b) Also log an emailed invitation. Cons: a third kind for something `invitation_issued` nearly says.

16. **D-16 Wording and message texts** — Product owner's. `wording.md` lists every line with its source; most are new.

17. **D-17 Message format** — Product owner's (security).
    - (a) **Recommended.** Plain text only, no HTML. Link tracking rewrites links through the service, which would hand it the reset secret and break the link. Postmark is told `TrackLinks: "None"` in every message [4]; Resend rewrites only HTML, and only for a domain that turned it on [2]. Every name (installation, inviter, administrator, recipient) has control, formatting and line-separator characters replaced by spaces wherever it appears, the body included, since a stored name may hold a line break. The sender's name is the installation's, without `< > " \`, always in double quotes, so a comma in it is harmless.
    - (b) HTML with a button. Cons: escaping, tracking, and a second body to keep the same.
    - Either way the email service can read the messages it carries, reset links included, for the hour they work. Two-step verification still protects an account that has it.

18. **D-18 Reaching a stand-in service in tests** — Product owner's (security). Tests run the production build, whose service addresses are fixed.
    - (a) **Recommended.** An optional deployment variable, `EMAIL_STAND_IN`, replaces the host of both services. It is accepted only as `http://` on `127.0.0.1` or `[::1]` with a port; anything else counts as absent and is logged once. No host configuration and no deploy command names it, and a test fails if one does. Only a person who can already change the deployment could set it, and only to their own machine.
    - (b) A test-only build. Cons: the browser tests would no longer test the build that ships.

19. **D-19 Tables** — Orchestrator's. **Flag**: story 1.11's `password_resets`.
    - (a) **Recommended.** New: `email_settings` (one row: version, service, sender, when a test and any message were last accepted, the last failure), `email_waiting`, `email_requests`, `email_sends`, `email_limit_notes`. The key is a row of `settings_secrets`. `password_resets` gains `source` (`issued`, the default, or `email`), and its two issuer columns may be empty for `email`. `CREATE TABLE IF NOT EXISTS` changes no existing table, so every local and test installation is re-created after build 3 (standing rule 8, the precedent of stories 1.11 and 1.16). An installation rolled back past build 3 is re-created too: the older code cannot read a link without an issuer.
    - (b) Keep the table and store an empty issuer. Cons: an empty name that each reader must remember to treat as none.

20. **D-20 What later stories need** — Orchestrator's.
    - (a) **Recommended.** One interface: a sender takes a message and answers one of D-3's outcomes. Story 1.18 adds a second sender, its own fields and its longer time limits. Nothing for SMTP is built. Dated lines for stories 1.18, 1.19, 4.2 and Epics 8 and 9 are in `deferred-intake.md`.

21. **D-21 Build split** — Orchestrator's. Ten builds in strict order (`stories.yaml`). Builds 1 to 6 hold every server rule, secret and limit with their tests. Builds 7, 8 and 9 are screens; build 10 is evidence.

22. **D-22 A refused reset link's next step** — Product owner's (wording).
    - (a) **Recommended.** A used, expired or cancelled link still says "Ask an administrator for a new one.", because the server cannot tell a stranger which kind it was. The page adds a "Go to sign in" link, where "Forgot password" is. Without it, a person whose emailed link ran out after an hour is sent to an administrator for nothing.
    - (b) Change the two messages. Cons: they would be wrong without email.

23. **D-23 Evidence from a real service** — Product owner's (account, cost).
    - (a) **Recommended.** The story is finished on the stand-in. A separate, optional run with the product owner's own service account and mailbox could show what a stand-in cannot: that each service accepts our request as it is today, that a message arrives and is not marked as spam, that the link arrives unchanged, and that the job runs after a deployment on Cloudflare. It needs their approval each time and is not part of any build.

24. **D-24 A stolen administrator session and email** — Product owner's (security; review R1-2).
    - The case: someone using an administrator's session saves a service account of their own, or changes the public address to a site of their own. Reset links asked for afterwards then pass through their hands, with no issuer named and no notice to the owner, also after that session has ended. Two-step verification still protects an account that has it.
    - (a) **Recommended.** Accept as a limit. An administrator's session can already take accounts over: it can invite a second administrator, who may issue a reset link for anyone. Each step here is in Activity too (the service, the key, the sender, the address), and no other Settings group asks for a password.
    - (b) Ask for the administrator's current password when the Email group, or the public address while email is on, is changed. Pros: a session alone is no longer enough, and a lasting diversion cannot be set up with it. Cons: a password field and the counted password check in two Settings groups, about one more build; the invitation route above stays open.

25. **D-25 Which builds may use Sonnet** — Product owner's (the standing arrangement says to ask before story 1.17).
    - (a) **Recommended.** Builds 8 ("Forgot password" on the pages) and 10 (evidence) only. They touch no secret, access rule or the gate. Builds 7 and 9 are screens as well, but the page holds the service key or an invitation's link, so they stay on Opus with builds 1 to 6.
    - (b) Also 7 and 9: their server rules are already built and tested by then.
    - (c) Opus throughout.

## Limits proposed

| # | Limit | From | Fixed by |
|---|---|---|---|
| 1 | Only Resend and Postmark; a key of neither cannot be used | D-1 | Story 1.18 for SMTP; another service is a new adapter |
| 2 | "Accepted" is the service's word; a bounce or a spam folder is not seen | D-3 | Nothing later |
| 3 | An unconfirmed message, or one cut off by a restart, is not repeated | D-4 | Nothing later, by design |
| 4 | A stranger can cause up to 3 messages an hour to a person, and cancel an administrator's link by it | D-6, D-7 | Nothing later (CA-54, CA-39) |
| 5 | A stranger with many emails and addresses can use up the 100 messages for an hour, or keep 200 requests waiting for a moment, so that a real request is dropped without a word | D-5, D-6 | Nothing later |
| 6 | With an unknown network address there is no address limit; self-hosted, a visitor can also choose the address they are counted under | D-6 | Stories 2.21 and 2.22 |
| 7 | An administrator can avoid the owner's notice by turning email off before issuing; Activity shows both | D-8 | Nothing later |
| 8 | Whoever runs the email service can read a reset link while it works | D-17 | Nothing later, by design |
| 9 | A person who reads someone's mailbox can reset that person's password; two-step verification still stands | D-9 | Nothing later, by design (FR-67) |
| 10 | The emailed routes are untested with tokens | D-20 | Story 1.19 |
| 11 | An administrator can send one person many invitations or notices, up to the 100 an hour | D-10 | Nothing later |
| 12 | For some minutes after the deployment key is first set, "on its way" can be said when nothing can be sent | D-12 | Nothing later |
| 13 | A typed email stays in storage past 15 minutes while no run of the job happens | D-5 | Nothing later |
| 14 | A signed-in person who watches how long their own reset message takes may learn whether an email asked for just before it has an account | D-4, D-5 | Nothing later |
| 15 | A stolen administrator session can divert later reset links | D-24 | Nothing later, if (a) is ruled |
| 16 | The log names a limit at most once an hour for each key | D-15 | Nothing later, by design |

## Sources (all read 2026-12-17)

1. Resend, sending and introduction: `https://resend.com/docs/api-reference/emails/send-email`, `https://resend.com/docs/api-reference/introduction.md`, `https://resend.com/docs/api-reference/errors`. The exact keys of its error body could not be confirmed.
2. Resend, tracking: `https://resend.com/docs/dashboard/domains/tracking.md`. It speaks of links in HTML; it does not say outright that plain text is never rewritten.
3. Postmark, sending and errors: `https://postmarkapp.com/developer/api/email-api`, `https://postmarkapp.com/developer/api/overview`.
4. Postmark, link tracking: `https://postmarkapp.com/developer/user-guide/tracking-links`.
5. SendGrid: `https://www.twilio.com/docs/sendgrid/api-reference/mail-send`, `https://www.twilio.com/docs/sendgrid/api-reference/mail-send/errors`.
6. Mailgun: `https://documentation.mailgun.com/docs/mailgun/api-reference/api-overview`.
7. Cloudflare Email Service: `https://developers.cloudflare.com/email-service/`.
8. Cloudflare `fetch`: `https://developers.cloudflare.com/workers/runtime-apis/fetch/`.
9. The self-hosted runtime's default network: `https://raw.githubusercontent.com/cloudflare/workerd/main/src/workerd/server/workerd.capnp`.
10. Cloudflare Durable Objects, alarms and code updates: `https://developers.cloudflare.com/durable-objects/api/alarms/`, `https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/`. No page says outright when a running object sees a changed secret.
11. OWASP, forgotten passwords: `https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html`.
