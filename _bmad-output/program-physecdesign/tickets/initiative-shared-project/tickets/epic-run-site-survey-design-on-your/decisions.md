# Version 6 story 2.21: decisions, experiments and what earlier stories left

Every decision here is of 2026-12-31 and is Claude's, accepted on the product owner's instruction, unless a line names another ruling. The product owner can overrule any of them. "Measured" means seen in an experiment of that day, listed at the end. Requirement numbers are those of the epic file.

## To be looked at first

These touch an earlier ruling, or are dear to change once organisations run the server. Nothing is published before version 6 story 9.1, so each can still be changed cheaply until then.

The orchestrator checked the plan on 2026-12-31 before anything was built, above all D-1, D-2, D-3 and D-5, and ruled F-1 to F-4 as written (Claude, accepted on the product owner's instruction).

- **F-1, a new word in `TRUSTED_PROXIES`.** Story 1.19's D-11 (the product owner's, a security ruling) says that the list holds addresses or ranges, and that 2.21 only fills it. D-3 below connects the two containers by a Unix socket, which has no address, and adds the one word `unix` to the list. The purpose of D-11 stays: only the bundled web server is believed. If it is overruled, the way back is a fixed address for the web server, with the faults named in D-3.
- **F-2, server addresses over plain HTTP are refused, not redirected.** The epic's criterion reads "a plain HTTP request is redirected to HTTPS". The product owner's D-8 of story 1.2 refuses `/api`, `/mcp` and `/.well-known` on Cloudflare, and NFR-7 asks for the same rules on both hosts. D-6 below follows D-8.
- **F-3, a restart policy, for now.** AD-20 (second review, item 9) and version 6 story 9.7 want an application container without a restart policy that could revive a replaced image. There is no updater yet, and without a policy the installation stays down after the server restarts. D-7 sets `unless-stopped`; 9.7 takes it away when the updater takes over that work.
- **F-4, names of projects and volumes.** D-5 forms the Compose project's name, and so the volumes' names, from the host name. Changing that later means moving data.

## D-1 The set-up code

1. **One start, or two.** The start script starts the runtime without a code and asks `GET /api/v1/setup/state` over the Unix socket. If the answer is `closed`, that runtime goes on serving, and no code was ever made. If it is `open`, the script stops it, makes a code, starts the runtime again with it, waits until it answers, and only then prints the code. Reason: the first runtime can do no harm, as set-up without a code is refused (`setup_code_not_configured`). Once an administrator exists there is one start and no runtime is stopped, so no email or job in progress is cut off. Measured: an answer after about 0.1 s, a stop in 6 ms.
2. **It fails closed.** If the runtime ends, or does not answer `open` or `closed` in the exact form within 60 seconds, the script stops it, makes no code and ends with exit code 1 and the reason. Measured by accident: with a socket folder that could not be written, no code came out.
3. **How the code travels.** In the environment of the runtime's process alone, read by `(name = "SETUP_CODE", fromEnvironment = "SETUP_CODE")` in `config.capnp`. It is in no file of ours, no argument and not in `docker inspect` (measured). Root on the server, or whoever may run `docker exec`, can read a process's environment; they can also read the log it is printed in. A `SETUP_CODE` given to the container from outside is not passed on, so nobody can choose a weak one or keep one alive.
4. **Printing after serving.** A crash before the code is served prints none; a printed code is always one that a running server took. After a crash the next start prints a new one, and the last code in the output is the one that counts. The printed lines say so, name the installation's address and give the time.
5. **Docker's restarts while set-up is open.** The script does not start a runtime that ended again: it ends too, and Docker starts the container, with a new code. A start that keeps failing prints none.
6. **The "replaced code" refusal** (`setup_code_replaced`, story 1.2's D-7) exists for two copies of the Worker at once. With the lock (D-5) there is one, so an earlier code is answered `setup_code_wrong` (measured). A new code's first use clears the wrong-code counts, as on Cloudflare; only whoever can restart the server can bring that about. The rows of replaced fingerprints grow by at most one for each start in which someone tried a code, and go when set-up is completed.
7. **The code's form** is the deploy command's: 24 characters of its alphabet. The generator moves to a module that both use.
8. Weighed and not taken: reading the runtime's SQLite files (ties us to their form), a marker file "set up" (could say something else than the records), a code made in the installation object (another way of set-up than on Cloudflare, and the code would be stored).
9. For version 6 story 9.3: while an update is recorded, the state route may answer `updating`. The start then has to tell this from a failure.

Added after the separate review of part 1 (2026-12-31; Claude, accepted on the product owner's instruction):

10. **The note that set-up was completed.** `installation.json` becomes `{"host":"...","setUp":true}` once the runtime has said `closed`: at a start, or while it serves with set-up open, as the start then asks again about every 5 seconds. A start that hears `open` with the note stops the runtime, makes no code and ends with exit code 1: records are missing. Reason: records partly lost (database files without their `-wal`, emptied files, one folder of two restored) made a start print a code, and whoever read it became administrator over what was left. The note only ever refuses; it never opens or closes set-up. A record without it stays valid, and a change of name keeps it. With the note and `do/` empty or missing, the start refuses before the runtime starts, so that no new databases are made. The line says to copy the volume as it is first, as opening damaged records can change them. A note that cannot be written while serving is said once and tried again; the server goes on.
11. **A route that fails is asked less often:** the pause doubles from 50 ms to 2 seconds. A failing start had logged thousands of lines.

## D-2 Certificates

1. **An explicit choice:** `CERTIFICATES=automatic` (the default) or `files`. A missing file is then a failure and never a silent change to the other way. Measured: given a file for another name, Caddy by itself turned to Let's Encrypt; and for a name such as `survey.internal` it made a certificate of its own that no browser trusts, even with another authority set globally.
2. **Files** are `certificate.pem` (with its chain) and `private-key.pem` in the folder `certificates/` beside the Compose file. The folder is mounted, not the files, because a mounted file keeps showing the old one after a renewal that replaces it. The start script of the web server checks: both there, readable, a certificate, a key, the key belongs to it, the host name is covered. A failure ends the start with one line that names the file and what to do; the web server then serves nothing, with that certificate or another. Reading as a user other than root is the likely fault: the line gives the user's number.
3. **Expiry** is said and does not stop a start: from 14 days before, one line at the start and one each day. A refusal would take nothing from the browsers that already refuse, and would hide the reason.
4. **A renewed file** is looked for each minute. The new pair is checked first, copied to memory (a tmpfs) and taken in with the web server's own signal for reading its settings again. The web server only ever reads the copies, so it never sees half a pair. A pair that fails the checks changes nothing and is named in the output once. Measured with Caddy 2.11.9: the signal works with the admin interface off, a broken pair leaves the old one in use, and without the signal a new file is not noticed. **The copies and the signal are replaced by item 25:** the signal closed connections.
5. **Automatic** is Let's Encrypt alone, named on the site itself. Caddy's own second authority is not used: it would be one more outside party, and one that wants an email address. The manual says that using it accepts Let's Encrypt's terms, and that the host name becomes public in the certificate logs.
6. **Another authority:** `ACME_DIRECTORY` (an https address) and, for a private one, its root certificate in `authorities/acme-authority.pem`. Needed for the test, useful to organisations. `ACME_EMAIL` is optional.
7. **A name that no public authority can certify** (one label, or ending in, or being, `.local`, `.internal`, `.lan`, `.home`, `.corp`, `.home.arpa`, `.localhost`, `.test`, `.example`, `.invalid`; `.home`, `.corp` and the bare `home.arpa` added by the fix round of 2027-01-01) refuses at the start with `automatic` and no `ACME_DIRECTORY`, and names the two ways out. Otherwise the web server would ask in vain for weeks.
8. **Kept:** certificates, keys and the authority's account in the volume `certificates-kept`, apart from the records. Measured: a recreated container showed the same certificate and made no new account.
9. **Shown, and not shown.** Shown with a private authority (`smallstep/step-ca`) and certificates of two minutes: obtaining, trust by its root, renewal while running, keeping. Not shown without a public server and name: Let's Encrypt's own service, limits and validation from outside; DNS; a router or firewall in between; the renewal of a 90-day certificate at its real time; a browser's trust in the public root. Version 6 story 9.1's walk on a real server is the place for these. (Update 2027-01-01: done afterwards on a public server; see the result file of the part about automatic certificates. The renewal at its real time is left to 9.1.)
10. In the test the authority reaches the web server through the ports published on the host, as Let's Encrypt would. Where 80 and 443 are taken on the machine, the authority's own flags for other ports are used (they need its `--insecure`; measured), and the run says so.

Added by the build of part 3 (2026-12-31 and 2027-01-01; Claude, accepted on the product owner's instruction):

16. **The authority is also named as Caddy's rehearsal authority (`test_dir`), always** (changed by the fix round of 2027-01-01, on the separate review of part 3). As first built, with Let's Encrypt a retry was rehearsed at Let's Encrypt's staging directory, as Caddy does by default, and this was kept. It is a fault: where the rehearsal passes and the real order then fails with anything but "too many requests", the library (certmagic 0.25.6) returns an error that ends all retries until a restart (`ErrNoRetry`), while the line said that the web server tries again by itself. With `test_dir` equal to `dir` there is no second order and no such end. The earlier sentence that naming it would order twice was wrong: the library orders again only where the two differ. The price: every retry is at the real authority and counts against its limits (item 22), and a renewal is not marked as replacing the earlier certificate (the library leaves that out at a rehearsal address, which now is every address); Let's Encrypt then counts it under its limit of 5 certificates for one name in 7 days, where one renewal in about 60 days is far below it. Shown in the certificates check with two private authorities: with a rehearsal authority of its own Caddy ended the asking; with the start's settings it asked on and got the certificate. Let's Encrypt was not asked.
17. **`authorities/acme-authority.pem` without `ACME_DIRECTORY` is refused:** a forgotten setting would ask Let's Encrypt. Refused too: a file that is not a certificate authority's certificate, or holds a key.
18. **`RENEW_INTERVAL` takes 5s to 10m** and is empty as delivered (10 minutes). Caddy also renews, whatever the rule, when 5 such intervals are left; the check therefore asserts how much lifetime was left, not only that a renewal came.
19. **What is said:** the web server looks every 5 seconds at the certificate it shows. It says each new one, after 30 seconds that there is none (then hourly), and, with a quarter of the lifetime left, that it has not been renewed (then daily). The authority's answer stands in Caddy's own lines above.
20. **Caddy's `skip_install_trust` is taken out:** it made Caddy create a certificate authority of its own, with its key, in the kept volume.
21. **While there is no certificate** the greeting over HTTPS fails (a TLS alert), plain HTTP redirects and refuses as ever, and the container is healthy, so nothing restarts it. A restart without a certificate tries once more; with one it orders nothing.

Added by the fix round on the separate review of part 3 and CodeRabbit's fourth round (2027-01-01; Claude, accepted on the product owner's instruction). The rules of items 19, 22, 23 and 24 are one table, `web/automatic-state.mjs`, with a test for each row.

22. **The authority is asked anew after 7 days without a certificate, and when a volume that could not be written can be again, for that at most once in an hour** (free room hovering about 1 MiB had it asked 60 times in an hour). The web server has Caddy read its settings again, which begins its asking anew (shown: a new order right after). Caddy by itself ends for good in three ways: after 30 days of retries; where its own test of the storage or its lock fails before the first try, which it then does not repeat; and (closed by item 16) after a rehearsal. What failed tries cost, from Caddy's schedule (certmagic `retryIntervals`) and Let's Encrypt's published limits (read 2027-01-01 from the copy of its documentation that Context7 serves; not asked of Let's Encrypt):

    | Asking | Tries | Against the limits |
    | --- | --- | --- |
    | First hour | 9 | At most 5 failed validations for one name and account in an hour (one more each 12 minutes); past that new orders are refused, which is retried |
    | First 24 hours, then each day | 25, then 4 | 1,152 failures in a row for one name and account pause it until someone unpauses it (one given back each day) |
    | 30 days, left alone | 142 | About 4 to 8 a day: the pause after many months |
    | Asked anew each 7 days (chosen) | about 49 a week | About 7 to 14 a day: the pause after about 3 to 6 months without ever a certificate |
    | Asked anew each day (not taken) | 25 a day | About 25 to 50 a day: the pause after 3 to 7 weeks |

    A try is counted once or twice, as the library may try both kinds of question; not measured. The line says to restart once the cause is mended, which tries at once.
23. **The kept certificate is read before the start** (its three files, for this authority and name). Unreadable: the start is refused with the file and the command that gives the volume back to user 65532. Does not parse, does not belong together, not for the name, or a part missing: moved to `set-aside/<time>-<name>/` on the volume, never deleted, said once, and a new one is asked for. Caddy never replaced such a file and the line blamed the network. The account and other names' files are not touched.
24. **The volume is tried with 1 MiB**, and the try's file is removed, also after a failure. With 1 byte a nearly full volume passed, and each retry got a certificate that could not be kept (5 in 10 minutes, a week's limit). **A volume that cannot be written refuses the start only without a certificate that holds now**; with one it is served, with a line that says until when. While there is no certificate, or a renewal is late, the volume is tried every 30 seconds and the line names it in place of the network. Caddy is not kept from ordering while the volume cannot be written: it makes its own test with 10 KiB before an order, and stopping its program would take plain HTTP and the health check with it (limit 12).
25. **With the operator's files Caddy asks for the pair at each greeting** (`get_certificate http`, from the start script on 127.0.0.1:8082, on a path made at the start), and reads its settings again no more. Found: 1 of 2,036 requests during a renewal ended in `ECONNRESET`, on a new connection. Reproduced: with new connections all the time and 100 reloads, about 1 in 18 failed, none without a reload; a connection accepted before the reload whose request had not been read was closed without an answer (HTTP/1.1), its stream refused (HTTP/2). `grace_period` changes nothing and `shutdown_delay` acts only where a listener closes; the kernel's `tcp_migrate_req` changed nothing either. With `get_certificate`: 36,525 requests, none failed. Each pair is still checked by Caddy (`caddy validate`) with a copy in memory that goes at once. Caddy calls the module experimental; the pinned version is tested by the image check.
26. **A certificate chain that the authority's new root would replace** stays until its renewal; `README.md` gives the command that asks for a new one at once.
27. **External account binding is not offered** (some authorities require it): `deferred-work.md`, story 9.1.

Added on the second review of part 3 (2027-01-01; Claude, accepted on the product owner's instruction).

28. **The volume is tried in every folder Caddy writes in** for this authority and name, where it exists (`locks/`, `certificates/`, `acme/` and what is under them), at the start and wherever item 24 tries it. With `certificates/` owned by root, as after a partial restore, the start passed and certificates were issued and lost. The line names the folder, an account's folder without its e-mail address, and for a right that is lacking gives the command of item 23.
29. **The operator's files are read off the process's main thread, with 10 seconds for an answer.** A folder that hangs (a dead network mount) stopped HTTPS, as the same process answers Caddy. Now the pair in use stays in memory and is given, one line is said, and no second read is begun while one hangs, as each holds one of Node's few threads. At a start it ends with a line; the process is then ended by force, as a normal exit waits for the hung read for ever. Answering Caddy uses no such thread (tested with all four hanging).
30. **With the operator's files the web server's health check also greets over TLS**, so that it fails where the start script, which gives Caddy the certificate, stands still.

Added by the build of part 2 (2026-12-31; Claude, accepted on the product owner's instruction):

11. **The files are looked at every 30 seconds,** not each minute. A new pair that passes is taken at the first look that finds it; one that fails is named at the second look that finds the same files, so that a renewal half written makes no line, and the line still comes within about a minute.
12. **A renewal that does not hold now is kept out:** a pair not yet valid, and an expired one while the one in use has not expired, leave the one in use with a line. A pair not yet valid is taken once its time has come. At a start both are served with a line, as an expired one is (item 3).
13. **Also refused:** a certificate that is not first in its file, a key with a passphrase, a key that is not RSA or ECDSA on P-256, P-384 or P-521 (an Ed25519 key was taken until the separate review of part 2: browsers built on Chromium cannot open such a site), and a link that leads out of the folder. Caddy checks each pair too (`caddy validate`) before it is given it.
14. **Part 2 has `files` alone:** with `CERTIFICATES` unset or `automatic` the web server refuses and says so. Part 3 takes that away.
15. **The web server's health** is asked on a port of its own (8081, on 127.0.0.1 alone, not logged), so that its log does not fill with the health check's lines.

## D-3 The client's address

1. **A Unix socket between the containers.** The runtime listens on `app.sock` in a volume that both containers mount, and on no network address. `TRUSTED_PROXIES` in `config.capnp` becomes `unix`. A connection counts as `unix` only when the runtime gives a peer process for it (`request.cf.clientUid`, measured) and no address. The file belongs to the user both containers run as, and nobody else can open it, but root and those who may use Docker.
2. **Why not an address** (each weighed):

| Way | Fault |
| --- | --- |
| The project's network range | Holds the host's gateway address. Measured: a program on the host reached an unpublished port of a container, was seen as the gateway, and its made-up `X-Forwarded-For` arrived |
| A fixed address | Needs a fixed range. Two installations clash, and so can the organisation's own network |
| The name looked up at the start | Wrong once the web server is recreated; its old address can go to another container |
| A shared network namespace | Ends when the container that owns it restarts; both would have to be recreated together |
| A network without a host address | Needs a recent Docker, and still leaves the name or the fixed address |
| **A Unix socket** | One word more in the list, in the server (F-1). A leftover socket file must be removed before a start (measured: the runtime otherwise ends with "address already in use"), which is safe under the lock of D-5 |

3. **What the web server sends on:** `X-Forwarded-For` with the connection's address alone, `X-Forwarded-Proto` `https`, `Host` with the installation's own name and port. A client's `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`, `Forwarded` and `CF-Connecting-IP` are dropped. Measured for each.
4. **What address is seen.** An IPv4 client from outside: its own (measured with a client on a network interface of its own). A program on the server itself, or in another container there: an address of the Docker network, shared by all of them.
5. **IPv6** is off as delivered: the ports are published on IPv4 only. Docker otherwise takes IPv6 clients in through its helper program, and all of them would be seen at one address and share one sign-in limit. `docker-compose.ipv6.yml` turns it on, with an IPv6 network, so that each keeps its address; it publishes on `LISTEN_ADDRESS_IPV6`, by default `[::]`. It cannot be the default: on a machine without IPv6 the network cannot be made (measured here). Hence IPv6 is shown in continuous integration, or not at all if its machine cannot; the result file says which. The manual says: no AAAA record unless it is on.
6. **Docker in rootless mode** can hide clients' addresses. The README says that it is not supported.
7. Version 6 story 2.22 (an operator's own proxy) adds a network listener and that proxy's address to the same list. `unix` stays valid beside it. The runtime believes `X-Forwarded-Proto` on the Unix socket only (its option `forwardedProtoHeader`); on a network address it could not tell who sent it, so 2.22 must check that in the server.

Added by the build of part 2 (2026-12-31; Claude, accepted on the product owner's instruction):

8. **The socket's options are in a file of their own.** The image serves `image.capnp`, which takes `config.capnp`'s services (now a list of their own there) and names the Unix socket with `forwardedProtoHeader`. Reason: the start names the socket with `--socket-addr`, which keeps the options of the socket in the file, so the option in `config.capnp` would also hold for a start by hand on a network port, and anyone could then send the header. Measured both ways. Part 4's private mail server has to reach `config.capnp`'s services through this file.
9. **What makes a peer `unix`:** no `clientIp` at all and a `clientUid`. `clientPid` is not asked for: the runtime leaves it out for a process it cannot see, as one in another container.
10. **The web server mounts the socket volume read-only:** it connects, and can neither remove nor replace the socket. Its image makes the folder with the same owner and mode, as either container may mount the new volume first.
11. **The application is asked before a body is sent:** the web server sends `Expect: 100-continue` to it and waits up to 30 seconds. Measured: the runtime sends `100 Continue` when the application reads the body and answers at once when it refuses without reading. Without this, a body over the application's limit of 1 MiB was in about half of the tries answered "not available" in place of the application's refusal, as writing the body failed. With it: the refusal in every try, up to 200 MiB, and no added wait. The separate review of part 2 found that the web server passes that `100 Continue` on to a client that did not ask for it, HTTP/1.0 too (limit 11). Tried and not taken: asking only for a body of 10,000 bytes or more, as 4 of 40 refused bodies of 9,999 bytes were then lost; a limit on the body in the web server, which would answer before the application's checks of the route, the token and the origin, so not as on Cloudflare.

## D-4 The public address

1. The request's address as the Worker sees it is `https://`, the host name and, unless it is 443, the port. The scheme comes by the runtime's `forwardedProtoHeader`, the name and port by the web server, from the settings and never from the request. Measured with another port: set-up from that origin was accepted, from the same name without the port refused.
2. So set-up records the right public address, the origin rule holds, and links work. The server's code does not change for it.
3. **Another host name** than the configured one, or a bare address: 421 with no body, over HTTP and HTTPS, and no redirect. With an automatic certificate such a name gets no certificate at all.
4. `SITE_HOST` is a DNS name in small letters: no scheme, port, path, wildcard, address or trailing dot. Capital letters are made small. Anything else ends the start with what is wrong.
5. The public port is `HTTPS_PORT`. A router that shows another port to the outside than the server publishes is not provided for (limit 4).

## D-5 Two installations, one volume

1. **The Compose project is named after the host name:** `name: site-survey-${SITE_HOST}`. Compose takes the dots out (measured), so every installation has containers, networks and volumes of its own, in whatever folder it stands. Without it every copy would be the project `selfhost`, after the folder the file is in. Measured: the second `up` then took the first one's container for its own.
2. **The records volume remembers its installation.** The first start writes the host name into `installation.json` on it, before any record. A start under another name ends without starting the runtime, and names both. This catches what the project's name does not: `COMPOSE_PROJECT_NAME` or `-p` set by hand, two names that differ only in their dots, a volume mounted by hand.
3. **A real change of name** is confirmed by `SITE_HOST_BEFORE` with the old name. It counts only if it is the remembered one. As the project's name would change too, and a new name alone would begin an empty installation, the manual's steps are: stop, set `COMPOSE_PROJECT_NAME` to the present project, set both names, start, correct the public address in Settings.
4. **A first start on an empty volume says so:** "New installation for ‹host›. Its records are empty." Whoever expected their data sees that it is another volume.
5. **Records without the remembered name** (a volume from elsewhere) refuse too, until `SITE_HOST_BEFORE=unknown`.
6. **A lock.** The start script takes an exclusive `flock` on a file of the records volume before it reads or writes anything there, and the runtime holds it too, so that it lasts as long as either lives and goes when they end, also by force. Measured: the runtime itself lets two of them answer from the same storage, each unaware of the other; with the lock the second container ended and the first went on. It is built here because the promise about the code needs it. Version 6 story 2.26 keeps its criterion and shows it on its kinds of disk, NFS among them.
7. **Two installations on one machine** need a host name each (story 1.3's D-12: cookies go to every port of a host), and either an address of the machine each (`LISTEN_ADDRESS`) or other ports for one. On other ports an automatic certificate cannot be had, as the authority asks on 80 or 443: that one uses files, or a proxy (2.22).

Added by the build of part 1 (2026-12-31; Claude, accepted on the product owner's instruction):

8. **The socket folder has a lock too.** The start takes a second `flock`, on a file of the socket volume, and hands it to the runtime. Reason: the lock of item 6 is per records volume. Two containers with their own records and one socket volume by mistake would each remove the other's socket, and one could print a code for the answers of the other.
9. **A volume must have room.** Before anything on it changes, the start writes and removes 1 MiB on the records volume and in `do/`. Reason: on a full volume a start that only reads can succeed, and the fault then shows later; INV-2 asks for a refusal. A volume with less than 1 MiB free refuses, also when its installation is set up.
10. **What counts as records:** anything in `do/` but the start's own probe file, and anything at the volume's root that the start does not make itself (`lost+found` aside).

Added after the separate review of part 1 (2026-12-31; Claude, accepted on the product owner's instruction):

11. **The folder `do/` has a lock of its own,** taken on the opened folder and handed to the runtime. Reason: the lock of item 6 is on a file of the volume's root, and with one installation's `do/` reached from a second volume two servers ran on one storage.
12. **The records folder must be a volume, and `do/` no volume of its own** (read from `/proc/self/mountinfo`; anything mounted below `do/` counts too). Without a volume the records would go with the container. A `do/` mounted by itself has another volume's name and lock file around it.
13. **Also refused:** a `/tmp` that cannot be written (the start would print a code and then end); a `lock` that is not a plain file (a pipe made the start wait for ever), also through a link; `unknown` as `SITE_HOST`. The probe file and the record's draft are removed and then made anew, never written through a link.
14. **`SITE_HOST_BEFORE` is to be removed:** the lines of a change of name and of adopting say so, and while it is set and not needed each start says so. Left set, it would take records over later without a question. (Changed 2027-01-01 for a volume without records: item 16.) A volume that has its record, no note and nothing in `do/` is said to be empty.
15. **Records are adopted only from `do/`.** Data without `installation.json` and nothing in `do/` (a hand start with the volume's root as its storage, or one installation's `do/` mounted as another's whole volume) is refused, also with `unknown`, with nothing changed: adopting it made an empty `do/` and printed a set-up code beside the real records.

Added after the separate review of part 4 (2027-01-01; Claude, accepted on the product owner's instruction):

16. **An earlier name on a volume without records refuses the start,** `unknown` too, before anything but the lock file is made and with no code. The line says to stop the containers, and for a change of the host name to set `COMPOSE_PROJECT_NAME`, for a new installation to remove `SITE_HOST_BEFORE`. Reason: a change of name made without `COMPOSE_PROJECT_NAME` began an empty installation, printed a set-up code and called the earlier name not needed (item 14, which this changes for a new volume alone). A first start cut off before its record leaves such a volume: it starts once `SITE_HOST_BEFORE` is away.
17. **A folder copied for a second installation** may still hold `COMPOSE_PROJECT_NAME`. Its start takes over the first one's containers; item 2 refuses the records, which stay. The line of item 2 now names that setting, and the manual says to remove it from a copied `.env`.

## D-6 Plain HTTP, HSTS

1. A page: 308 to the same address over HTTPS, with `cache-control: no-store`. `/api`, `/mcp`, `/.well-known` and all under them: 403 with the refusal `https_required`, word for word as on Cloudflare; a test compares it with `shared/refusal.ts`. A client that sent a token in clear learns of it (F-2).
2. The one exception is `/.well-known/acme-challenge/` while a certificate is being asked for, which the web server answers itself.
3. Every answer of the installation over HTTPS carries `Strict-Transport-Security: max-age=31536000`, as on Cloudflare, with an operator's certificate too. A browser takes it only over a connection it trusts, so a private authority's certificate cannot lock out someone who could get in before.
4. HTTP/3 is off: it needs a UDP port and gives nothing asked for here.

Added after the separate review of part 2 (2026-12-31; Claude, accepted on the product owner's instruction):

5. **An address that is no path** (not beginning with `/`, as `x:@other.example/`) is answered 400 over plain HTTP: put into the redirect it named another host.
6. **`CONNECT` is refused** with 405: the web server is no tunnel.
7. **While the application gives no answer** (stopped, killed, or silent for longer than item D-8, 5), `GET` and `HEAD` are answered 503 with one sentence and `Retry-After: 10`. Every other method is answered the application's own `may_have_been_saved` of `shared/refusal.ts` (500, the same JSON, no `Retry-After`), as the application may have taken the change, and a program sends a 503 again by itself. A change that never reached it is answered the same: the web server cannot tell.
8. **A change left unanswered (chosen by Claude on the product owner's instruction, 2027-01-01).** The rule: when the outcome of a change is not known, say that it may have been saved, show or read again what the server holds, and never send it again by itself. Only a reading gets 503 with `Retry-After`. Weighed:
    - (a) 503 "try again" for everything: simple, but a program or a person makes the change twice (measured: 11 changes saved in one trial of 56 such answers).
    - (b) The rule above: true in every case, nothing to store, it costs the person one look, and it is sometimes said of a change that never arrived.
    - (c) Operation identifiers on every change, so that sending again is safe: the strongest, and already so for a project's changes and for drafts (story 1.19, D-13 and D-14). For the administration forms it means a new field in each route, stored replies and a migration, for changes made rarely and by one person who can look.

    Chosen: (b) everywhere, (c) where it already is. Look at (c) again if an administration change is found made twice.

## D-7 The images

1. **Two images from one `deploy/selfhost/Dockerfile`:** `app` (the runtime, the Worker bundle, the app's files, the configuration, the start script) and `web` (Caddy with our settings and its start script). The epic's "one Docker image" is `app`. The web server has its own, so that an operator can leave it out (2.22).
2. **Base** `node:24-trixie-slim`, for both: glibc, both platforms, and Node runs the start scripts, whose logic then has unit tests like the rest. A shell script was weighed: it would need `curl`, and the checks of certificates `openssl`. The `caddy` program is copied from the official image, and so is its list of certificate authorities, which the runtime does not start without. No package is installed from Debian. About 136 and 101 MB to download (measured).
3. **Pinned** by version and digest: Node, Caddy, and in the tests `step-ca`; `workerd` by `package-lock.json`. Seen on 2026-12-31: Caddy 2.11.9, Node 24.24.0, step-ca 0.31.0. The digest is that of the list for all platforms, not of one.
4. **The bundle.** The build context is the repository root, so that part 4 can take in `LICENSE` and the notices (item 11). A stage named `bundle` runs `npm ci` and `npm run build`, so that a machine with Docker alone can build. `--build-context bundle=‹folder›` puts a finished bundle in its place (measured): the release of story 9.2 uses it to pack the very bundle it tested, and so do machines without a direct way to npm.
5. **Not root:** user 65532 (changed by the build of part 1, 2026-12-31, from user 1000; Claude, accepted on the product owner's instruction), all capabilities dropped, `no-new-privileges`, a read-only file system, memory for `/tmp` and the generated configuration. The web server listens on 8080 and 8443 inside, published as 80 and 443. Measured: both run so. A named volume takes its owner from the image.
Why not user 1000 (`node`), measured in part 1: on the server itself, a person or program with the same user number reads the environment of the container's processes (`/proc/<pid>/environ`: the set-up code and the deployment key) and, through `/proc/<pid>/root`, its volumes, without any right to use Docker. User 1000 is the first account of most Linux servers (`ubuntu` on the build machine). 65532 is the number images use for a user that is nobody's account. So the line of D-1, 3 holds: only root, whoever may use Docker, and a process of user 65532 on the server can read them. Part 2's web server runs as 65532 too, and an operator's private key must be readable by it.

6. **Stopping.** The script passes SIGTERM on and waits. Measured: the runtime ends at once when idle, and finishes a request in progress first (3 s). Compose waits 60 seconds, as an email may take 50.
7. **Health.** `app`: `/api/v1/status` over the socket, and the script past its decision about the code. `web`: its own answer, and with the operator's files a greeting over TLS as well (D-2, 30). The web server starts whether or not the application is ready, and says 503 with one plain sentence until it is.
8. **Restart** `unless-stopped` (F-3). A refused start is tried again by Docker, at most once a minute, with the same line; when the cause is mended it starts by itself.
9. **An acceptance bundle:** the start refuses if `dist/worker/index.js` holds `/api/v1/acceptance/` or cannot be read, as the deploy command does, and so does the build of the image.
10. **What goes in:** `Dockerfile.dockerignore` begins by leaving out everything and names what is taken in. The image check plants a marked `.env` and `.dev.vars` and searches the layers and the history for the mark.
11. **Licences:** the images hold the repository's `LICENSE` and `THIRD_PARTY_NOTICES.md` and the licence texts of `workerd`, Caddy and Node. The notices gain a table for the images, checked by `tests/third-party-notices.test.mjs`.

## D-8 Settings

All in `.env` beside the Compose file (git-ignored; `.env.example` is delivered). Only `SITE_HOST` is required.

| Setting | As delivered | From part |
| --- | --- | --- |
| `SITE_HOST`, `SITE_HOST_BEFORE` | required; empty | 1 |
| `DEPLOYMENT_KEY` | empty | 1 |
| `HTTP_PORT`, `HTTPS_PORT`, `LISTEN_ADDRESS`, `LISTEN_ADDRESS_IPV6` (with the IPv6 file) | 80, 443, 0.0.0.0, `[::]` | 2 |
| `CERTIFICATES` | `automatic` (part 2 has `files` alone) | 2, 3 |
| `ACME_DIRECTORY`, `ACME_EMAIL` | empty | 3 |
| `PRIVATE_MAIL_SERVER` | empty | 4 |

1. **The private mail server:** `PRIVATE_MAIL_SERVER` takes one address, IPv4 or IPv6; the script adds `/32` or `/128`, and a range is refused. `authorities/mail-authority.pem` is used if it is there. The script turns on the marked block of `config.capnp` with the same functions that `npm run smoke:selfhost-email` uses, in a copy in memory. The image's file is never edited, so a new image cannot lose the setting. A file that is no certificate, or a certificate without an address, ends the start with the reason.
2. **`DEPLOYMENT_KEY`** stays a variable until story 2.23. Empty: the start says that two-step verification and email are not available, and how to make a key with `openssl`. In a wrong form: the start is refused, as the server would otherwise take it for none. Not the one the records were saved with: one line says so (`/api/v1/deployment-key/state`), and the start goes on, as today; 2.23 decides about refusing. The manual says: make it before set-up, keep a copy off the server, never change it, `chmod 600 .env`, and that `docker inspect` shows it to whoever may use Docker.
3. **`HOST_KIND`** needs no setting: `config.capnp` in the image says `selfhost`. It is a fact of the image, not a choice.
4. **Outgoing connections:** the application's container has a network for email and nothing listening on it. It shares none with the web server.
5. **Waiting:** the web server waits 120 seconds for an answer's beginning once the request has been sent, above the 60 that story 1.18 asks for. A body that the application does not ask for (D-3, 11) is sent after 30 seconds, so an application that is frozen holds such a request 150 seconds.

Added by the build of part 4 (2027-01-01; Claude, accepted on the product owner's instruction):

6. **Refused besides a range, a name and two addresses:** loopback (the application's own container), `0.0.0.0` and `::`, link-local (a cloud's metadata address among them), multicast and reserved, an address with brackets or a zone, and an IPv4 address written as IPv6. Each is a way to something that is not the one mail server. The runtime takes `[::ffff:...]` for no address of the setting's, the named one too (measured).
7. **The copy is in `/tmp`**, and names the bundle from an import path (`--import-path /app`), as it does not lie beside it. Each certificate of `mail-authority.pem` is written anew to a file of its own.
8. **A folder `authorities/` closed to user 65532** stops a start only where `PRIVATE_MAIL_SERVER` is set.
9. **The IPv6 file gives the application's outgoing network IPv6 too**; without it no IPv6 mail server is reached. Not run.
10. **The web server's image holds the list of certificate authorities** (D-7, 2 named it for the runtime alone), the same one the official image ships. Corrected by the fix round of 2027-01-01: it was said here that without it Caddy cannot verify Let's Encrypt. The pinned Caddy is built with a list of its own (`golang.org/x/crypto/x509roots/fallback`, `caddy build-info`), which holds Let's Encrypt's roots; the list in the image takes its place.

## D-9 Logs

The web server's log, access and error lines alike, holds time, address, method, path, status and duration: no query string or what follows a `#`, no user written in an address, no headers of the request or the answer. Measured with the application running and stopped: a token in the address, a cookie, an `Authorization` header and a `Referer` were nowhere. A token in the path itself stays visible, as on Cloudflare (story 1.19's limit 11). The admin interface is off. `ACME_EMAIL` is not in the log either (fix round of 2027-01-01): the fields `email`, `contact`, `account_contact`, `account` and `key_location` are left out, and an address or a path of the account's files in an `error` is replaced. One line escapes this: after a crash while the account was being registered, Caddy's library logs that the lock `register_acme_account_<address>` is stale, as plain text that no filter of fields reaches; Caddy's locks are not deleted for it. The filter of `error` also cuts any other word with an `@`, which is accepted. The address is kept with the authority's account and with the authority, and stays after the setting is removed. Docker keeps the logs; the Compose file bounds them to 5 files of 10 MB each. The set-up code stands in the application's log by the story's own wish, and is worth nothing once used or replaced.

## D-10 The set-up page's words

The same on both hosts, and without saying which it is: the page would otherwise tell any visitor how the server is run, for no use to the one who installs it.

| Where | New text |
| --- | --- |
| Hint | Printed when Site Survey Design was deployed or started. It proves you are the person who installed it. |
| Empty | Enter the set-up code that was printed when Site Survey Design was deployed or started. Letter case, spaces and dashes do not matter. |
| Wrong | That set-up code is not correct. Use the newest code that was printed, and check it for typing mistakes. |
| None issued | Set-up is not available yet: no set-up code has been issued for this installation. Deploy or start it again to get one. |
| Too many | Too many wrong set-up codes. Wait ‹time› before trying again, or deploy or start Site Survey Design again to get a new set-up code, which starts the count again. |

The server's own line for "too many" (`shared/refusal.ts`) changes in the same way. "A new set-up code was issued moments ago" stays: it comes on Cloudflare only and is right there. The words about the deployment key ("deploy it again") are left to story 2.23, which changes how the key is kept.

## D-11 Tests and continuous integration

1. **`npm run smoke:selfhost-image`** (`server-tests/selfhost-image.mjs`), in named groups that can be run alone: `start` (part 1), `https` (part 2), `settings` (part 4). **`npm run smoke:selfhost-certificates`** (part 3) has the private authority. Each makes its certificates, codes and keys at run time, names its containers after the run, and removes only those.
2. **A job `selfhost-image`** (since the fix round of 2027-01-01 two jobs of that workflow, `check` and `certificates`, so that none is expected to need more than about 12 minutes) in `test.yml` (built as a workflow of its own, `selfhost-image.yml`, that `test.yml` calls, so that it can also be started by hand without starting anything else; a start by hand is offered only once the file is on the default branch), on `ubuntu-latest` and on `ubuntu-24.04-arm`, GitHub's own arm64 machine: it builds the images as an operator does, with the `bundle` stage, and runs the first script. That shows arm64 on real hardware; here it ran emulated only. The certificates script runs on x64 alone. The job runs when the browser tests do: not for records alone, and not for a draft. Its time is to be measured in part 1; about 5 minutes for each machine is expected, and 20 is the limit. Whether it becomes a required check is a setting of the repository, the product owner's.
3. **Only locally:** the slow answer of more than 60 seconds, once; the walk.
4. **Apart from story 2.24:** these check the image and what stands around the application (start, code, lock, names, certificates, addresses, logs). What the application does (two-step codes, saving, conflicts, import) is 2.24's named list, which can start the images with this script's helpers.
5. **Each test is shown to fail.** The stories list the faults to put in; the result files say which test caught each.
6. A trap found on the way: `openssl s_client` prints "Verify return code: 0 (ok)" also when it got no certificate. Ask for a page with the authority's root given, and read the serial number.

## D-12 Documents

`README.md` gets the reference (settings, files, volumes, refusals and their lines), the manual the way from an empty server to a signed-in administrator, `COVERAGE.md` what was walked. All say: one host name for each installation; `docker compose down` keeps everything; `docker compose down -v`, and `docker volume prune -a` while it is stopped, delete the records, the files and the certificates for good; there is no backup yet (version 6 epic 8). That the product is supported on a server of one's own is not said: SM-6 and FR-66 ask for the acceptance run first.

## Limits

1. Until story 2.23 the deployment key can be read by whoever may use Docker on the server, and there is no way back in for a locked-out only administrator.
2. Until story 2.26 it is not shown that a crash or a full disk loses nothing, nor that the lock holds on a network disk.
3. Programs on the server itself and in its containers are seen at one shared address.
4. The public port must be the published one.
5. Rootless Docker, Podman, Docker Desktop and Windows are not checked.
6. A renewed certificate file is noticed within a minute, not at once.
7. Let's Encrypt itself was not used (D-2, 9). (Update 2027-01-01: done afterwards on a public server; see the result file of the part about automatic certificates. The renewal at its real time is left to 9.1.)
8. Set-up completed less than about 5 seconds before the server stops, or is ended by force, may not be noted; the next start that hears `closed` notes it. Records lost in between are not recognised (D-1, 10). Neither are records lost together with `installation.json` and then adopted with `unknown`.
9. Two host names that differ only in where their dots stand (`ab.example.test` and `a.bexample.test`) make one Compose project: starting the second replaces the first one's containers. Its application refuses the first one's records (D-5, 2), which stay as they are; the first is down until it is started again.
10. The answers that the web server's HTTP library gives by itself (`OPTIONS *`, a request it cannot read: 400, 417, 431) carry no `Strict-Transport-Security`.
11. A client that sends a body without asking first may get a `100 Continue` it did not ask for, an HTTP/1.0 client too, which does not know it (D-3, 11). HTTP/1.1 requires a client to take it; browsers use HTTP/1.1 or 2. Story 2.22 meets the same.
12. A volume that fills while the server runs does not keep Caddy from ordering a certificate that it then may not be able to keep, where its own test of 10 KiB still passes (D-2, 24). Each such order counts against the authority's limit for the name.

## Experiments of 2026-12-31

On Linux x64 with Docker 29.10.2 and Compose 5.8.1, `workerd` 1.20261117.1, the built bundle of `develop` at `b9ea466`, and throwaway certificates and codes. The trial files are not kept.

| What was tried | Result |
| --- | --- |
| Start without a code, ask, stop, start with one | `open` after about 0.1 s; stop in 6 ms; a request of 3 s was finished before the end |
| Set-up through the web server with TLS, on another port | The earlier code: `setup_code_wrong`. Another origin: `origin_refused`. The newest code: accepted. After a restart: no code |
| Two runtimes on one storage folder | Both answer. The runtime has no lock of its own |
| `flock` between two containers on one volume | The second ends, the first goes on. After `docker kill` the next start gets it |
| Unix socket | Works between containers; `cf` holds `clientPid` and `clientUid`, no address; a leftover file stops the next start |
| A container's unpublished port, from the host | Reached, seen as the gateway; a made-up `X-Forwarded-For` passed |
| An outside IPv4 client through a published port | Seen at its own address |
| IPv6 | Not possible: this machine has none, and Docker refuses to make the network |
| Headers a client makes up | All five dropped or replaced |
| Certificate for another name, key of another certificate, file missing, file unreadable | Caddy alone: turns to Let's Encrypt; ends; ends; ends. Hence the checks of our own |
| New files and the signal, admin interface off | Taken in; a broken pair leaves the old one |
| `step-ca`, certificates of 2 minutes | Obtained; renewed when 58 s were left; same serial after the container was recreated |
| Compose names | Dots taken out of `name:`; a missing `SITE_HOST` ends with our sentence; two folders of one name share a project without `name:` |
| Images with a read-only system, no capabilities, user 1000 | Both run. The `bundle` stage replaced by a folder; built without a network |
| arm64, emulated | The whole image starts and prints a code after about 8 s |

**One slip:** in the trial with a certificate for another name, Caddy tried by itself to reach Let's Encrypt for `s.example.test`. The container had no way out and the name was not resolved, so nothing reached it. That is how D-2, 1 was found. In every test of the build an authority on this machine is set, or automatic certificates are off.

## What earlier stories left to 2.21

"Taken" names the part. The builder of that part closes the entry in `deferred-work.md`, or in `accepted-limits.md`, in the same commit. The line numbers are those of 2026-12-31.

| Entry | What | Taken or left |
| --- | --- | --- |
| Deferred 65 to 67 | Origin rule and public address behind TLS | Taken by part 2 (E21-REQ-25). Behind an operator's proxy: 2.22 |
| Deferred 69 to 73 | A made-up `CF-Connecting-IP` | Closed by story 1.19. Part 2 drops the header as well |
| Deferred 131 | The set-up page assumes Cloudflare | Taken by part 1 (E21-REQ-18), for both hosts, so nothing is left to 2.22 |
| Deferred 155 to 157 | Rows without a bound at an unknown address | Left to 2.22, as the entry says. Through the bundled web server the address is always known |
| Deferred 182 to 191 | A trustworthy address self-hosted | Taken by part 2 for the bundled web server (E21-REQ-28 to 31). Stays open for 2.22 |
| Deferred 194 to 197 | Installations on one host name share cookies | Taken by part 4 for README and manual (E21-REQ-55). Published instructions: 9.1 |
| Deferred 301 to 303 | Set-up behind TLS records `http://` | Taken by part 2 (E21-REQ-25), with the test it asks for. Operator's proxy: 2.22 |
| Deferred 314 to 316 | The key can be read with `docker inspect` | Does not name 2.21; left to 2.23. Part 4 says it in the manual |
| Deferred 342 to 345 | How the Docker set-up is given the key | Taken by part 1 (setting and lines) and part 4 (manual). Moving to the key file: 2.23 |
| Deferred 441 to 443 | A comment in `clientAddress.ts` | Closed. Part 2 changes the comment where it speaks of 2.21 |
| Deferred 1239 to 1244 | Refuse an acceptance bundle at the start | Taken by part 1 (E21-REQ-13). The check of release bundles: 9.2 |
| Deferred 1591 to 1594 | The limit on "Forgot password" by address | Taken by part 2 (E21-REQ-28). Stays open for 2.22 |
| Deferred 1753 to 1756 | The mail server block, `HOST_KIND`, 60 seconds | Taken: part 2 the waiting (E21-REQ-33), part 4 the block (E21-REQ-50). `HOST_KIND` needs no setting (D-8, 3) |
| Deferred 1782 to 1785 | A new release drops the mail server setting | Taken by part 4 (E21-REQ-51) |
| Deferred 1854 to 1858 | Fill `TRUSTED_PROXIES`; no query strings in the log | Taken by part 2 (E21-REQ-28, 34). Stays open for 2.22 |
| Limits line 75 | Client address and proxy | Part 2 rewrites it for the bundled web server; the rest is 2.22's |
| Limits, story 1.2, rows 4 and 6 | Set-up refused; origin behind TLS | Row 4 closed by part 1, row 6 by part 2 for the bundled web server, else 2.22 |
| Limits, story 1.2, row 5; 1.6, row 7 | A chosen `CF-Connecting-IP` | Closed before |
| Limits, story 1.2, row 22 | The Worker's redirect and HSTS do not act | Part 2: the web server does both (E21-REQ-35 to 37). The row stays true of the Worker |
| Limits, story 1.3, row 3 | No limit at an unknown address | Part 2 for the bundled web server; 2.22 |
| Limits, story 1.3, row 4 | Rows without a bound | Left to 2.22, as in Deferred 155 |
| Limits, story 1.3, row 5 | Cookies between ports | Part 4 writes it down; the limit stays |
| Limits, story 1.5, row 21 | Guidance on the key | Part 4; 2.23 and 9.1 keep theirs |
| Limits, story 1.7, row 25; 1.8, row 26 | Origin rule behind TLS | As story 1.2, row 6 |
| Limits, notes at lines 512 and 544 | Limits left out because 2.21 fixes them | Part 2 (address), part 4 (mail server setting) |

## For later stories

The part named puts each into `deferred-work.md` with its owner, in its last commit.

- 2.22: a network listener, `X-Forwarded-Proto` checked in the server, the proxy's address beside `unix`, a Compose file without `web` (part 2).
- 2.23: a refusal or a line for a missing or other key; the words that say "deploy it again" (part 1).
- 2.24: the helpers of `selfhost-image.mjs` (part 2).
- 2.25 and 2.26: folders on the records volume, a full disk, the lock on NFS (part 1).
- 9.1: Let's Encrypt on a real server, IPv6 with an outside client, the versions of Docker supported (part 3).
- 9.2: the finished bundle by `--build-context`, the licences in the images, newer digests for the base images (part 1).
- 9.3 and 9.7: `updating` at the start; the restart policy; the updater's way to an application without a network port (part 1).
