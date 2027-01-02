# PhySec · Site Survey Design

Interactive physical security planning proof of concept based on the white/teal Site Studio design. Site plans overlay a persistent geographic map, and each building floor keeps its own drawing, devices, cable routes, walls, and solid obstructions. A project-wide equipment schedule and bill of materials are derived from those floor designs. Camera coverage views show geometric visibility estimates for one camera or combined coverage across an analysis area on the active floor.

The current POC implementation follows four stages: multi-building/floor projects with local saving, a generic equipment catalog and schedule, same-floor cable routing, and an illustrative materials estimate. See [POC-ROADMAP.md](POC-ROADMAP.md) for the ordered scope and acceptance checklist. End-to-end validation of the combined workflow is pending; [design-qa.md](design-qa.md) records verification separately.

## Run locally

Requires Node.js 22.13 or newer (or Node.js 24+) and npm.

    npm install
    npm run dev -- --host 127.0.0.1 --port 4174

Open http://127.0.0.1:4174/

    npm run build
    npm run test:sites

`npm run dev` serves the app through the Worker locally with Cloudflare's Vite plugin, so `/api/v1/status` answers in development. The local review service still runs in the Vite server and answers `/api/reviews/` first, but no page there can start a review (see **Sharing and approvals**).

While the local installation has no administrator, every address opens the set-up page at `/setup` (story 1.2). To complete it locally, put a set-up code of your own in `deploy/cloudflare/.dev.vars` (git ignores it; never commit a code):

    SETUP_CODE=<at least 20 letters and digits>

Once set-up is done, `/setup` says set-up is already complete, and every other address asks you to sign in. After that the app shows your projects, and each opens as a shared project kept by the local server. The prototype that keeps its project in the browser opens only where there is no server (see **Try the workflow**). The local state is in `.wrangler/state`; deleting it starts over. An installation made before story 1.16 must be deleted and set up again: its settings table lacks that story's column, so signing in and every signed-in page fail. The same goes for one made before story 1.17: its `password_resets` table has no `source` column, so opening a person's details in Users and issuing a reset link fail. And for one made before story 2.1 saved buildings and floors: its `sessions` table has no `ref` column, so every signed-in page fails.

A server you start yourself (`npm run dev`, or `wrangler dev` with `deploy/cloudflare/wrangler.jsonc`) has no deployment key, so two-step verification (story 1.5) answers that it is not available, and a Google Maps key or an email service (story 1.17) cannot be saved. To try them locally, add a `DEPLOYMENT_KEY` line to the same `deploy/cloudflare/.dev.vars`: 32 random bytes written as 43 base64url characters. This prints a new one:

    node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"

Keep the same key for as long as you keep the local state: two-step secrets, the email service's key and the mail server's password saved with one key cannot be read with another. The server tests, `npm run smoke:selfhost` and `npm run smoke:selfhost-email` make their own key for each run.

## Server build and hosts

One TypeScript Worker build serves the app and the API on both hosts: Cloudflare, and self-hosted under `workerd`, Cloudflare's open-source runtime.

| Folder | Contents |
| --- | --- |
| `src/` | The React app (JavaScript). `src/admin/` holds the set-up page (S-25). |
| `browser-tests/` | Playwright browser tests with axe, against the built Worker served by `wrangler dev`. |
| `shared/` | TypeScript shared by browser and server: the release and data-format version, reason codes and their wording, the entered-text type, and the route declarations with their input and reply schemas. |
| `server/` | The Worker: `index.ts` (entry), `api/` (routing through the declarations), `objects/` (the shared object base: data-format version, conversion runner, version rule, alarm schedule, object-call helper), `project-room/` and `installation/` (the two Durable Object classes), `email/` (the messages, and the only requests to an outside service), `files/` and `update/` (the file-store and update interfaces, the only place for host-specific code). |
| `deploy/cloudflare/` | `wrangler.jsonc` for Cloudflare. |
| `deploy/selfhost/` | `config.capnp` for `workerd`, the self-hosted smoke test, and the Docker set-up: `Dockerfile`, start scripts, Compose files and the web server's settings. |
| `server-tests/` | Server tests run inside the Workers runtime with Vitest and `@cloudflare/vitest-plugin`. |
| `worker/`, `scripts/prepare-sites-build.mjs`, `.openai/` | The separate static Sites package, unchanged. |

Every server address apart from the app's pages and files is under `/api/v1/` (plus `/mcp` and `/.well-known/`, none declared yet) and is declared in `shared/routes.ts`. Every refusal is `{ "error": { "code", "message", "field"? } }`, with a few more fields where a reason needs them, and never repeats an entered value. The deployed Worker refuses `/api/reviews/` with `not_available`; no form of the app can start a review at present (see **Sharing and approvals**).

Commands:

    npm test                  # the unit tests in tests/ (not the Sites test, which needs a build)
    npm run typecheck         # TypeScript in shared/, server/ and server-tests/
    npm run test:server       # server tests inside the Workers runtime
    npm run build             # dist/client (app), dist/worker (Worker bundle), dist/server and dist/.openai (Sites package)
    npm run test:sites        # the Sites package test, after a build
    npm run smoke:selfhost    # after a build: runs dist/worker under workerd, lists the projects with an access token, restarts it, and checks the saved value
    npm run smoke:selfhost-email    # after a build: email under workerd, through stand-in services and a private mail server on this machine
    npm run smoke:selfhost-address    # after a build: the client's address under workerd, directly and through a proxy on this machine
    npm run smoke:selfhost-jobs    # background jobs under workerd: a job that always fails, tried again after 1 and 2 minutes, and one due just after it (over 3 minutes; not in CI)
    npm run smoke:selfhost-image    # builds the self-hosted Docker images and checks them (needs Docker on Linux and `openssl`; CI runs it on x64 and arm64)
    npm run smoke:selfhost-certificates    # certificates by themselves, from a private authority in Docker; no public one is asked (needs the same; about 6 minutes; CI runs it on x64, as a job of its own)
    npm run test:browser      # builds, then Playwright in desktop Chromium and WebKit with an iPhone profile, with axe
    npm run test:browser:built    # the same on the build already in dist/, for example: npm run test:browser:built -- view-only

`npm run test:server`, `npm run test:browser` and `npm run smoke:selfhost-email` need `openssl`, to make certificates for each run: on the PATH, or on Windows the one that comes with Git.

`npm run test:browser` starts one local server per browser project, each with an empty state folder and a set-up code generated for the run (in the git-ignored `browser-tests/.local/`). Run one project with `npm run test:browser -- --project=chromium`. CI runs each project in 7 shards (`--shard=<i>/7`). The trace and screenshot of a failed test are in `test-results/`, in a folder for each run that is kept for a week. The browsers come from `npx playwright install chromium webkit`; the versions are pinned to `@playwright/test` 1.63.0.

Deploy to Cloudflare (Workers Paid plan; sign in once with `npx wrangler login`). The configuration names the Worker `site-studio`; the test installation uses another name:

    npm run deploy:cloudflare -- --name site-studio-test

An installation made before story 1.17 must be created again, since deploying over it keeps its stored data: its `password_resets` table has no `source` column, so opening a person's details in Users and issuing a reset link fail. And for one made before story 2.1 saved buildings and floors: its `sessions` table has no `ref` column, so every signed-in page fails. Everything in it is lost: accounts, projects, settings and Activity. The stored data is the Worker's two Durable Object classes, `Installation` and `ProjectRoom`, and goes with the Worker: check the name, delete the Worker (`npx wrangler delete --name <worker>`, run from `site-studio/`; this cannot be undone), then run the deploy command again and complete set-up. The deployment key goes with the Worker too, so the deploy is a first deploy again: it makes and prints a new key unless you supply one. This follows Cloudflare's documentation and has not been tried on an installation. One made before story 1.16 cannot be signed in to at all (see **Run locally**); the remedy is the same.

Run self-hosted after a build (in production on Linux, in the Docker image described below):

    npx workerd serve deploy/selfhost/config.capnp --directory-path do-storage=/var/lib/site-studio/do --directory-path assets=dist/client --socket-addr http=127.0.0.1:8787

Run by hand like this, set-up needs a code of your own in the `SETUP_CODE` environment variable (at least 20 letters and digits). A restart makes no new code there: where the set-up page says to start the server again for one, set a new `SETUP_CODE` before the restart.

**The Docker images** (x64 and arm64) do this by themselves, and add HTTPS: see **Your own server with Docker** below.

An installation made before story 1.17, or before story 2.1 saved buildings and floors, must be created again here too, for the same reasons and with the same loss. Stop `workerd`, delete everything inside the `do-storage` folder (`/var/lib/site-studio/do` above) but keep the folder, start it again and complete set-up. The deployment key can stay the same. With the Docker image do not empty the volume, as a start then refuses it (set-up was completed, records lost): give the installation a new volume.

Set the `DEPLOYMENT_KEY` environment variable before `workerd` starts: 32 random bytes as 43 base64url characters, made with the Node command under **Run locally**. Never write it into `config.capnp` or another committed file. Without it, two-step verification and email cannot be turned on. Keep a copy, and give the installation the same key every time it starts: if the key changes, authenticator codes stop working (recovery codes still sign in) and no email can be sent, "Forgot password" included, until the original key is restored. Meanwhile an administrator cannot reset the two-step verification of a person who is required to use it, since that person could not set it up again: remove the requirement first (on their page in **Users**, and in **Settings** if it is required for everyone), then reset. Story 2.23 replaces the variable with a key file kept by the self-hosted server.

**Proxies in front of the server (`TRUSTED_PROXIES`).** The server counts failed sign-ins, access tokens that are not accepted and requests about password reset links and invitations by the client's network address, and shows that address in sessions and in Activity. It takes the address from the connection itself. Only when the connection comes from a proxy named in `TRUSTED_PROXIES`, a line in the `bindings` list of `deploy/selfhost/config.capnp`, does it take the address from the `X-Forwarded-For` header, to which the proxy must add the address it sees, at the end and without a port. As delivered the line names `unix` alone, a connection over a Unix socket, as the web server of the Compose file makes, and no proxy on the network:

    (name = "TRUSTED_PROXIES", text = "unix"),

- **Naming a proxy.** Write addresses or ranges after `unix`, separated by commas: `unix,10.1.2.3/32` adds the one proxy at 10.1.2.3, and an IPv6 address takes `/128`. Then restart `workerd`. Behind a proxy that is not named, everyone is seen at the proxy's address and shares its sign-in limit.
- **Name proxies only, never a whole network.** Every machine inside a range named here can choose the address it is seen under, and so get around the limits counted by address.
- **Keep the line, also when there is no proxy.** Without it the server believes a `CF-Connecting-IP` header, which anyone can send.
- **`{"event":"trusted_proxies_missing"}` in the log of `workerd`** means that the server runs from a configuration without that line. Add the line above to the `bindings` list of `config.capnp`, with your proxies in it if you have any, and restart `workerd`.
- **`{"event":"trusted_proxy_unreadable","entry":2}` in the same log** means that the second entry of the list could not be read and is ignored. Correct it and restart `workerd`.

Both lines come once after a start, with the first request whose address the server looks up, such as a sign-in or a request with an access token, and not at the start itself.

Both host configurations declare only the two SQLite Durable Object classes, `ProjectRoom` and `Installation`, and no D1, Workflows, Queues, cron triggers or KV; a server test checks this. Dependency versions are pinned exactly; continuous integration (`.github/workflows/test.yml`) installs from the lock file and runs every command above.

## Your own server with Docker

Two images, built from the source files on your own server (none is published): `app`, the application, and `web`, a web server (Caddy) that provides HTTPS. The Compose file in `deploy/selfhost/` runs both. The user manual, chapters 2 and 3, leads through an installation step by step; this section is the reference. A server of your own is not yet a supported way to run the product.

You need a Linux server (x64 or arm64) with Docker Engine and its Compose plugin (tried with Docker 29.10 and Compose 5.8), and:

- **A host name of its own for each installation**, in DNS, such as `survey.example.com`. Two installations on one host name share cookies, whatever their ports (a browser keeps cookies by host name). Names that differ only in where their dots stand (`ab.example.com`, `a.bexample.com`) make one Compose project: the second replaces the first one's containers, refuses its records and leaves them as they are. Give the second a `COMPOSE_PROJECT_NAME` of its own in its `.env`, such as `site-survey-second`, or another host name.
- **Ports** 80 and 443 open to the people who use it (other ports: `HTTP_PORT`, `HTTPS_PORT`). With an automatic certificate from Let's Encrypt, 80 and 443 must be reachable from the internet. The server itself needs no inbound port besides these; for email it connects out to your mail service, and for certificates to the authority.
- **Not rootless Docker**, which can hide the clients' addresses. Podman, Docker Desktop, Windows and macOS as the host are not checked, and neither is a server with SELinux enforcing (the folders `certificates/` and `authorities/` are mounted without a label).

First start, in `deploy/selfhost/`: `cp .env.example .env`, `chmod 600 .env`, `chmod 755 authorities certificates` (the containers' user must be able to open both folders, which a copy of the source files made with a strict `umask` does not allow), set `SITE_HOST` (and, before set-up, `DEPLOYMENT_KEY`), then `docker compose up -d`. `docker compose ps` shows both services, `docker compose logs app` and `docker compose logs web` what they said.

**The set-up code** is printed in `docker compose logs app` while no administrator exists, and again at each start, with a new code; only the last one printed works. Once an administrator exists, no start makes one.

**A second installation on the same server** needs a copy of the source files of its own, a host name of its own, and other ports or a `LISTEN_ADDRESS` of its own (in both installations); on other ports Let's Encrypt cannot be used. Remove `COMPOSE_PROJECT_NAME` and `SITE_HOST_BEFORE` from a copied `.env`: with the first line the second folder takes the first one's containers over. **To remove an installation,** copy what you need and then `docker compose down -v`. The user manual, chapter 2, has the steps for both.

### Settings

All in `.env` beside the Compose file, which Git ignores. Only `SITE_HOST` is required. After a change run `docker compose up -d`. A wrong `HTTP_PORT`, `HTTPS_PORT` or `LISTEN_ADDRESS` is refused by Docker Compose itself, in its own words (`invalid hostPort`, `invalid IP address`).

| Setting | As delivered | Meaning |
| --- | --- | --- |
| `SITE_HOST` | required | The DNS name people use: no `https://`, no port, no dot at the end, not an IP address. Capital letters are made small. |
| `SITE_HOST_BEFORE` | empty | For a real change of host name: the earlier name, or `unknown` for records that hold no name. Remove it after the start. On a volume without records a start with it is refused. |
| `DEPLOYMENT_KEY` | empty | 43 letters, digits, `-` or `_`. Without it two-step verification and email are not available. |
| `HTTP_PORT`, `HTTPS_PORT` | 80, 443 | The published ports. The public address holds `HTTPS_PORT` when it is not 443. |
| `LISTEN_ADDRESS` | 0.0.0.0 | The IPv4 address the ports are published on. |
| `LISTEN_ADDRESS_IPV6` | `[::]` | With `docker-compose.ipv6.yml` only. |
| `CERTIFICATES` | `automatic` | `automatic` or `files`. Never a silent change from one to the other. |
| `ACME_DIRECTORY` | empty (Let's Encrypt) | The `https://` address of another authority's ACME directory. |
| `ACME_EMAIL` | empty | An address the authority may write to. It is kept with the account at the authority, and stays there after the setting is removed. The web server leaves it out of its log, but for a line about a stale lock after a crash while the account was registered. |
| `PRIVATE_MAIL_SERVER` | empty | One private mail server, by its IP address. See below. |
| `RENEW_INTERVAL` | empty | For tests only. |
| `COMPOSE_FILE`, `COMPOSE_PROJECT_NAME` | empty | Docker Compose's own: the IPv6 file, and the project's name after a change of host name. |

**The deployment key** encrypts the authenticator secrets and the saved email password. Make it before set-up (`openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`), keep a copy off the server (a password manager), give the same one at every start and never change it. Keep `.env` readable by you alone (`chmod 600 .env`). Whoever may use Docker on the server can read the key with `docker inspect` or `docker compose config`.

**A private mail server.** As delivered the server connects to public addresses only. `PRIVATE_MAIL_SERVER=10.1.2.3` (the number your mail server's name leads to from this server, or an IPv6 address) lets it connect to that one address as well, on any port, for every outgoing connection. Refused: a range, a name, two addresses, brackets, an IPv4 address written as IPv6, and this container's own, link-local, multicast and unspecified addresses. With a certificate from your organisation's own authority, put the authority's certificate (PEM) in `authorities/mail-authority.pem` (`chmod 644`); the usual authorities stay trusted. Then set up the mail server on the Settings page, by the name its certificate holds. An IPv6 mail server needs `docker-compose.ipv6.yml` too (not tried: no machine with IPv6). The setting is read at each start and written into a configuration in memory, so a new image keeps it. Do not edit `config.capnp` for the images.

**Certificates.** `automatic`: from Let's Encrypt, which needs a public DNS name that points to the server and ports 80 and 443 reachable from the internet; using it accepts Let's Encrypt's terms, and the host name becomes public in the certificate logs. Tried once with Let's Encrypt on a public server (got, trusted and kept); its renewal was tried only with a private authority. `ACME_DIRECTORY` names another authority; put a private one's root certificate in `authorities/acme-authority.pem`. A new root at the same `ACME_DIRECTORY` does not replace the certificate in use until its renewal; to ask for a new one at once, run `docker compose run --rm --no-deps --entrypoint mv web /certificates-kept/certificates /certificates-kept/certificates-before-$(date +%Y-%m-%d-%H%M%S)` and then `docker compose restart web` (the earlier ones stay in the volume). A kept certificate that is damaged is moved to `set-aside/` in the volume at the next start, and a new one is asked for; while there is none for 7 days, or once a volume that could not be written can be again, the web server asks anew by itself. `files`: `certificates/certificate.pem` (the server's own certificate first, then its chain) and `certificates/private-key.pem` (RSA or ECDSA P-256, P-384 or P-521, without a passphrase), both readable by user 65532 (`sudo chown 65532 certificates/private-key.pem && sudo chmod 400 certificates/private-key.pem`; `chmod 644 certificates/certificate.pem`; `chmod 755 certificates`). A replaced pair is taken within two minutes without a restart; a pair that does not fit is left out, with a line. Replace the folder's files, not the folder.

**IPv6** is off: as delivered no IPv6 port is published. To turn it on, set `COMPOSE_FILE=docker-compose.yml:docker-compose.ipv6.yml` in `.env` and run `docker compose up -d` on a server whose Docker can make IPv6 networks (not tried on a real one). Give the host name an AAAA record only when it is on: otherwise browsers that prefer IPv6 reach nothing, or an automatic certificate fails.

**Proxies of your own** in front of the server are not supported with these files yet. A web server in front of the application must wait at least 60 seconds for a reply.

### Files and volumes

| File in `deploy/selfhost/` | What it is |
| --- | --- |
| `docker-compose.yml`, `docker-compose.ipv6.yml` | The services. |
| `.env` (from `.env.example`) | Your settings and the key. |
| `certificates/certificate.pem`, `certificates/private-key.pem` | Yours, with `CERTIFICATES=files`. |
| `authorities/acme-authority.pem` | The root of a private certificate authority. |
| `authorities/mail-authority.pem` | The authority of your mail server's certificate. |

Docker names the volumes after the Compose project, `site-survey-` and the host name without its dots (`docker volume ls`):

| Volume | What it holds |
| --- | --- |
| `…_records` | All records: accounts, projects, settings, Activity (`do/`), and `installation.json`, which holds the installation's host name and whether set-up was completed. |
| `…_certificates-kept` | Certificates from an authority, their private keys and the account there. |
| `…_socket` | The socket between the two containers. Nothing to keep. |

`docker compose down` keeps every volume. **`docker compose down -v`, and `docker volume prune -a` while the installation is down, delete the records, the files and the certificates for good.**

**Backup.** There is no backup feature yet, and a copy of the volumes is not a tested way to keep data through a failure. To copy them, stop the server (`docker compose down`) and copy every file of `…_records` and `…_certificates-kept`, the `-wal` files too, and `.env`, `certificates/` and `authorities/`. Check each archive with `tar -tzf`: that of the records lists `./installation.json` and files under `./do/`. The copy holds private keys: keep it as safe as the server. The user manual, chapter 2, gives the commands.

**Update from source.** Copy what you need to keep, get the newer source into the same folder (keep `.env`, `certificates/` and `authorities/`), then `docker compose up -d --build` in `deploy/selfhost/`. Records, certificates and settings stay. Going back to an older version is not supported.

**A change of host name**, keeping every record: see the manual, chapter 2. In short: `docker compose down`; in `.env` set `COMPOSE_PROJECT_NAME` to the present project's name, `SITE_HOST` to the new name and `SITE_HOST_BEFORE` to the old one; give the new name its DNS entry and certificate; `docker compose up -d`; change the **Public address** in Settings; remove `SITE_HOST_BEFORE`.

### When a start refuses

The line stands in `docker compose logs app` or `logs web`; Docker then tries again, so mend the cause and it starts by itself, or run `docker compose up -d`. A refused start of the application changes no record and prints no code. No line holds a key or a setting's secret value.

| Line (begins or holds) | What to do |
| --- | --- |
| Compose: `SITE_HOST is not set. Set it in the file .env …` | Set `SITE_HOST`. |
| `The server did not start.` / `The web server did not start.` then `SITE_HOST:`, `SITE_HOST_BEFORE:`, `HTTPS_PORT:`, `CERTIFICATES:`, `ACME_DIRECTORY:`, `ACME_EMAIL:`, `RENEW_INTERVAL:` or `PRIVATE_MAIL_SERVER:` | The setting named has a wrong form; the line says what is wrong. `SITE_HOST: no public certificate authority can certify …`: use `CERTIFICATES=files` or `ACME_DIRECTORY`. |
| `DEPLOYMENT_KEY is not a deployment key.` | Give the original key. |
| `No DEPLOYMENT_KEY is set, …` (a warning; the server starts) | Make a key and set it. |
| `DEPLOYMENT_KEY is not the key that these records were saved with.` (a warning; the server starts) | Set the original key. |
| `authorities/mail-authority.pem …` (is not a file, is a link out of the folder, cannot be read or looked for, is too large, holds a private key, holds no certificate, holds one that cannot be read) | Mend the file or the folder as the line says. |
| `authorities/mail-authority.pem is there and PRIVATE_MAIL_SERVER is not set.` | Set the address or remove the file. |
| `certificates/certificate.pem …` or `certificates/private-key.pem …` (missing, unreadable by user 65532, the folder closed to it, a link out of the folder, too large, no certificate or key, wrong order, passphrase, unsupported kind, another key, not for the host name) | Mend the file named. The web server serves nothing until then. |
| `The files in certificates/ could not be read in 10 seconds.` (at a start) | Check the folder's disk or network mount. |
| `authorities/acme-authority.pem …` and `authorities/acme-authority.pem is there and ACME_DIRECTORY is not set` | Put the authority's root there without any key, open the folder (`chmod 755 authorities`), or set or remove as it says. |
| `The volume certificates-kept cannot be written` | Check the volume and the disk. The start is refused only when the volume holds no certificate that can still be served; otherwise it serves that one and says until when it is valid. |
| `In the volume certificates-kept, … cannot be read by user 65532` | Run the command that the line gives. |
| `The certificate kept for … was damaged` | Nothing: it was moved to `set-aside/` in the volume, and a new one is asked for. |
| `The certificate kept for … is damaged and could not be moved aside (…)` | Move that name's folder under `certificates/` in the volume away, or give the volume's files to user 65532. |
| `Its program did not take the settings of the authority.` | Check `ACME_DIRECTORY`, `ACME_EMAIL` and the root file. |
| `These records belong to …` | The volume is another host name's. For a real change of name set `SITE_HOST_BEFORE`. In a second installation's folder: remove a `COMPOSE_PROJECT_NAME` copied from the first one's `.env`; or, where the two host names differ only in where their dots stand, give it a `COMPOSE_PROJECT_NAME` of its own, or another host name. Then run `docker compose up -d` in the first one's folder, and then in the second's. |
| `No records … are here; nothing was changed.` | `SITE_HOST_BEFORE` is set and the volume is empty. Run `docker compose down`. For a change of host name set `COMPOSE_PROJECT_NAME` to the earlier project's name; for a new installation remove `SITE_HOST_BEFORE`. |
| `holds data but no installation.json` | If they are this installation's, set `SITE_HOST_BEFORE=unknown`; data beside `do/` must be moved into it first. |
| `installation.json on the records volume cannot be read` | Restore the file, or write `{"host":"your host name"}` in it, with `"setUp":true` when set-up was completed here: `{"host":"your host name","setUp":true}`. |
| `Set-up was completed on this installation, and now the records say that there is no administrator` | Records are missing. Copy the volume as it is, then restore all its files or begin a new volume. |
| `Another container is using these records.` / `… the socket folder.` | Stop the other one. |
| `No volume is mounted at …`, `… is mounted by itself`, `/tmp cannot be written`, `The file lock on the … is not a plain file`, `The … cannot be used (…)` | Use the Compose file; check the volume, its owner (user 65532) and that the disk has room. |
| `The Worker bundle in the image …`, `The configuration in the image …` | Build the images again. |
| `The server did not say within 60 seconds …`, `The server ended before it said …` | Read the lines above it. |

A web server with `automatic` and no certificate yet says `No certificate for … yet` with what to check (DNS, ports, the authority, its root, the disk), and keeps trying, at times hours or days apart; `docker compose restart web` tries at once. It refuses nothing else. A browser that asks for another host name gets an empty page (421). While the application is not running the web server answers 503 with one sentence.

Docker starts again only a container that ends. One whose runtime hangs without ending stays as it is: if `docker compose ps` says `(unhealthy)` for more than a few minutes, run `docker compose restart app`, or `docker compose restart web`.

The containers hold their licences in `/app/licenses/` (see `THIRD_PARTY_NOTICES.md` at the repository's root).

## Email through your own mail server

An installation can send its email through a mail server of your own (SMTP). The connection is always encrypted, in one of two forms:

- **From the start**, usually on port 465.
- **STARTTLS**, usually on port 587: the connection opens unencrypted, and encryption starts before the user name or password is sent.

In both forms the mail server's certificate must name the server exactly as you enter it. If you enter a name, the certificate must hold that name; if you enter a number such as 10.1.2.3, it must hold that number. There is no way to accept a certificate that fails this check.

**Setting it up on the Settings page.** An administrator sets the mail server up in **Settings**, in the **Email** group. The installation needs an https public address and a deployment key first. Choose **SMTP server** as the **Email service**, fill in **Mail server**, **Encryption**, **Port**, **User name**, **Password** and **Sender address**, and press **Save**. The password is stored encrypted and never shown again. When you change the server, the port or the user name later, enter the password again. If the port is the usual one for the encryption you change from (465 or 587), changing the encryption changes the port too, so the password is needed then as well. To change only the sender address, or the encryption on the same port, leave the password empty to keep the saved one. Then press **Send a test message**: email is not in use until the mail server has accepted one, and after each change it needs a new one.

**A server on a private network, or a certificate from your own authority (self-hosted only).** As delivered, a self-hosted installation connects only to public addresses and trusts only the usual certificate authorities. With the Docker images, set `PRIVATE_MAIL_SERVER` (see **Your own server with Docker**) and leave `config.capnp` alone. For a server started by hand, `deploy/selfhost/config.capnp` holds a setting that changes this, as comments in two parts, each between a line with `>>>` and a line with `<<<`:

1. Remove the `# ` in front of every line between the markers, in both parts.
2. Put the number your mail server's name leads to on this machine in place of `10.1.2.3`. Keep the `/32` after it for an IPv4 address, and write `/128` for an IPv6 one: either allows that one address and no other.
3. Put the file of your authority's certificate (PEM) in place of `mail-authority.pem`. Its path starts from the folder of `config.capnp`. If a usual authority issued the mail server's certificate, delete this line.
4. Keep the line `trustBrowserCas = true`. Without it the usual authorities are no longer trusted, and the installation's other encrypted connections fail.
5. Restart `workerd`.

The setting holds for every connection the installation makes, not only for email: each may reach that address, on any port, and trusts that authority.

**A web server in front.** Sending a message can take up to 50 seconds. A web server in front of the installation must wait at least 60 seconds for a reply.

**When the secure connection fails.** The reason is in the log of `workerd`, which it writes to its output:

| The log says | Meaning |
| --- | --- |
| `certificate not valid for name` (on Windows: `NotValidForName`) | The certificate does not name the server as you entered it. Enter the name the certificate holds. |
| `UnknownIssuer` | The certificate comes from an authority this server does not trust. If it is your organisation's own, put its certificate file in the setting above. |
| `InvalidContentType` | The server did not answer with encryption. This happens when **Encryption** is **From the start** and the server expects **STARTTLS**: choose **STARTTLS** and the port the server uses for it, usually 587. |

If the page says that the mail server could not be reached, look in the same log (with Docker: `docker compose logs app`) for `not allowed`. It means that the installation may not connect to that address until the setting above is turned on (with Docker: `PRIVATE_MAIL_SERVER`). The log says it once after each start.

**On Cloudflare** an installation cannot use a mail server on a private network, one at Cloudflare's own addresses, or port 25, and the setting above does not exist. The reason for a failed secure connection is not shown there, not even in the log. A server whose certificate names another host shows as a connection that closed while the secure connection was being set up.

## Creating projects

One account, an administrator's too, can create at most 200 projects in a sliding hour. One more is refused with `project_create_wait` (429), and the `Retry-After` header says how many seconds to wait. An access token cannot create a project.

## Access tokens

An access token lets an AI agent or another program use the API for the person who made it (story 1.19).

**Turning agent access on.** It is off in a new installation, and while it is off every access token is refused. An administrator turns it on in **Settings**, in the **Agent access** group: choose **On** under **Let people create access tokens for AI agents** and press **Save**. Turning it on needs a public address that starts with `https://`, or one on this machine, such as `http://127.0.0.1:8787`. The same group sets the longest lifetime of a token.

**Making a token.** While agent access is on, a person makes a token in **My account**, under **Access tokens**, with **Create token**. They give it a name and choose what it may do: **Read only**, or **Read and draft**, which can also prepare changes in projects where they are an Editor. They choose **All of my projects**, which follows the projects they join and leave, or **Chosen projects**. An administrator's token also reaches only projects they are a member of. The token lasts 90 days unless they enter another number, or the longest lifetime set in **Settings** if that is shorter. Creating it needs their current password. The token is shown once and cannot be shown again, so copy it at once.

**What ends a token.** A token ends when it expires, or when its owner revokes it in **My account** or an administrator does in the person's details under **Users**. All of a person's tokens are revoked when their account is deactivated, when a password reset link for it is used, and when an administrator recovery code for it is used. None of these can be undone; reactivating the account does not bring its tokens back. Lowering the longest lifetime in **Settings** shortens the tokens that would last longer, counted from when each was made, and ends those already past it. A person removed from a project loses it from their tokens' chosen projects for good. These leave tokens working: changing one's own password, signing out everywhere, and a change of email, role or two-step verification, though a token can never do more than its owner's role allows. Turning agent access off ends no token: all are refused until it is on again.

**Sending a token.** A token goes in this header of each request, and nowhere else: not in the address, a cookie or the body.

    Authorization: Bearer <token>

**A sign-in proxy in front of the installation** must not send a bearer header of its own on to it. If it does, a page left open does not notice that its session has ended until it is reloaded.

**Changing a draft.** A request that changes a draft with a token must carry the field `operationId` in its JSON body, so that a change sent twice is made once. The identifier is the UTC time at which it was made, to the second, a dot, and 8 to 64 letters, digits, `-` or `_` of the agent's own choice:

    2026-12-19T14:05:00Z.4fQ9c1xT

Make a new one for each change, and send the same one again when no answer came. Its time may be at most 5 minutes ahead of the server's clock and at most 24 hours old. It must not contain `ssat_`, with which every token starts.

**Buildings and floors.** `POST /api/v1/project/change` adds, renames and deletes them. The app's own page adds, renames and deletes through it. One request is one operation: all of its changes are saved, or none.

    {
      "projectId": "<the project>",
      "operationId": "2026-12-23T14:05:00Z.4fQ9c1xT",
      "changes": [
        { "action": "add", "item": "building", "id": "<new UUID>", "name": "Annexe", "floor": { "id": "<new UUID>", "name": "Ground floor" } },
        { "action": "add", "item": "floor", "id": "<new UUID>", "buildingId": "<a building>", "name": "Level 2" },
        { "action": "rename", "item": "floor", "id": "<a floor>", "version": 1, "name": "Lobby" }
      ]
    }

- A new item takes an identifier the caller makes: a lower-case UUID. A new building comes with its first floor.
- A rename names the version it was based on, as the reading of the project answered it. If the item was changed since, the request is refused with `item_changed`, and `error.current` is a list of the items changed since, each as it is now.
- A building's or a floor's name has 1 to 80 characters. Two buildings of a project, or two floors of a building, cannot share a name; letter case does not count.
- The reply holds each item added or changed, with its new version. Each text of an item says where it came from in `source`, such as `member`, `agent` or `file_name`. Its `ref` names the account or the token that entered it for a signed-in Editor of the project alone; for a token, of either kind, and for a Viewer it is `null`.
- A token that sends a text just as it is stored leaves it where it came from, so a program can send back what it read.
- `{ "action": "delete", "item": "floor", "id": "<a floor>", "version": 1 }` deletes a floor, and with `"item": "building"` a building, with the version the reading answered. A floor goes only when it holds no device, route, wall, obstruction, zone or note; the place of its drawing and its analysis settings go with it. A building goes only when it has no floor. The last floor and the last building of a project are never deleted (`item_last`). A deletion is judged by what the whole request leaves, so one request may delete a floor's last wall and the floor, or a floor and its building. A deletion of what holds something is refused with `item_not_empty`: `error.standing` has `counts`, how many of each kind (`item`, and for an obstruction `type`), and `first`, the first 20 by `item`, `id` and `name`, a device with its `label` too. The reply names what was deleted in `deleted`, the floor's settings among it. A deleted identifier is never used again.

**Reading a project.** `GET /api/v1/project?id=<the project>` answers the lists of buildings and floors, each floor with the number of its devices, the items that stand on no floor in `projectItems` (the capacity settings), and the content of **one** floor in `floor`: its `floorId` and its `items`. That is the first floor, or the one named with `&floor=<a floor>`; `floor` is `null` when the project has no floor of that identifier. To read a whole project, ask once for each floor. Each reply is of one moment, which `sequence` names; two replies may be of two moments, so ask for changes after the `sequence` of the first. The reply had every item in `items` until version 6 story 2.6: a program written for that has to be changed.

A floor's items take at most 10 MB, counted as their values are stored. A change that would make a floor larger than that is refused with `item_floor_full`; deleting items there, and changes that make nothing longer, are saved. Items on another floor do not count.

**Reading what changed.** `GET /api/v1/project/news?id=<the project>&since=<a number>` answers what was changed after that number of the project's change log; the reading of a project answers the number it was made at, in `sequence`.

- Who made a change (`by`: the account and its name, and the token's name where an agent made it) is told to a signed-in Editor of the project, an administrator included. A signed-in Viewer is told it of their own account's changes alone, and a token of none; otherwise `by` is `null`. Each request is judged by the role at that moment.
- A reply holds only what is still so: each item added or changed in the version that the project holds now, and of one deleted since its kind, its identifier and the version that was deleted. No earlier or deleted value is sent. An operation that nothing is left of is left out.
- One reply looks at no more than 100 operations or about 1 MB of the log. `sequence` is the number it reached, and `isMore` says that others follow; ask again from that number. A reply can be empty and still have more to come.
- The parts of an answer belong together: an item of one part may stand on a floor, or name a device, that comes only in a later one. Take them in when the last has come, buildings first, then floors, then devices, then everything else.

**Walls and obstructions.** The same request also adds, changes and deletes them, alone or beside the changes above:

    { "action": "add", "item": "obstruction", "id": "<new UUID>", "floorId": "<a floor>",
      "values": { "type": "wall", "name": "Lobby partition", "points": [{ "lat": 41.8898, "lng": -87.6366 }, { "lat": 41.8899, "lng": -87.6366 }], "height": 3, "blocksViews": true } }
    { "action": "change", "item": "obstruction", "id": "<an obstruction>", "version": 1, "values": { "height": 2.4 } }
    { "action": "delete", "item": "obstruction", "id": "<an obstruction>", "version": 2 }

- `type` is `wall`, a line of 2 to 100 points, or `obstacle`, a closed outline of 3 to 100 points that does not repeat its first one and does not cross itself. It cannot be changed. Points next to each other are at least 1 cm apart.
- An outline has an area of at least 0.01 square metres: three points on one line are refused, with `points` named. Two edges that are not next to each other may not touch either.
- `lat` is -85 to 85 and `lng` is -180 to 180.
- A wall or obstruction on a floor that the same request adds, alone or with its building, comes after that floor in `changes`.
- `height` is 0.1 to 50 metres. The name has at most 100 characters, without line breaks or other control characters, and may be empty.
- An addition carries every value, a change only the changed ones. Values are saved as they are sent, or the request is refused with the wrong field named.
- A floor holds at most 100 of them. The identifier of a deleted one is never used again.
- A reading of a floor holds them in `floor.items`, and the reply to a change in its `items`; the reply's `deleted` names what was deleted.

**Devices.** The same request adds and changes them. A device cannot be deleted yet.

    { "action": "add", "item": "device", "id": "<new UUID>", "floorId": "<a floor>",
      "values": { "type": "camera", "name": "North door", "lat": 41.8898, "lng": -87.6366, "bearing": 180, "height": 3.2, "fov": 77.31961650818019, "range": 28, "lens": 4,
                  "catalogId": "camera-dome-4mp", "model": "Generic 4 MP dome", "mounting": "Ceiling", "requirement": "", "notes": "", "status": "proposed",
                  "sensorWidth": 6.4, "aspectRatio": 1.7777777777777777, "tilt": 25, "targetHeight": 0, "imageWidth": 2688, "poeWatts": 15.4, "bitrateMbps": 4, "recordingPercent": 100 } }
    { "action": "change", "item": "device", "id": "<a device>", "version": 1, "values": { "bearing": 90 } }

- `type` is `camera`, `reader`, `light`, `door`, `sensor`, `intercom`, `switch` or `cabinet`. It cannot be changed.
- The server gives each device its label, such as `C-04`: one number above the highest of its type in the project. The reply holds it in `values.label`. A request that sends `label` is refused with that field named.
- Every device has `name`, `lat`, `lng`, `bearing` (0 to 360), `height`, `fov`, `range`, `lens`, `catalogId`, `model`, `mounting`, `requirement`, `notes` and `status` (`proposed` or `existing`). `height` is 0 to 1000 metres, `fov` 1 to 180, `range` 0.1 to 10000, `lens` 0.1 to 1000.
- A camera also has `sensorWidth` (1 to 36), `aspectRatio` (0.5 to 4), `tilt` (0 to 90), `targetHeight` (0 to 10, below `height`), `imageWidth` (a whole number from 160 to 16384), `poeWatts` (0 to 100), `bitrateMbps` (0 to 200) and `recordingPercent` (0 to 100). Its `height` is 0.5 to 30, `fov` 1 to 160 and within 0.1 of what its lens and sensor width give, `range` 1 to 150 and `lens` 0.5 to 100.
- A switch also has `copperPorts` and `poePorts` (whole numbers from 0 to 128, `poePorts` no more than `copperPorts`), `poeBudgetWatts` (0 to 5000) and `poePerPortWatts` (0 to 100). Every other type has `networked` (true or false) and `poeWatts`.
- `name` has at most 240 characters, `catalogId` 96, `model` and `mounting` 160, `requirement` 2000 and `notes` 4000. `requirement` and `notes` keep their line breaks and tabs; no other text has a control character.
- A floor holds at most 5,000 devices.

**Cable routes, security zones, survey notes and analysis settings.** The same request adds and changes them, and deletes routes and zones. A survey note cannot be deleted yet.

    { "action": "add", "item": "route", "id": "<new UUID>", "floorId": "<a floor>",
      "values": { "name": "Door camera to switch", "fromDeviceId": "<a device>", "toDeviceId": "<a device>", "via": [], "cableType": "cat6", "slackPercent": 10 } }
    { "action": "add", "item": "zone", "id": "<new UUID>", "floorId": "<a floor>",
      "values": { "name": "Loading dock", "type": "restricted", "targetLevel": "recognize", "targetPercent": 90,
                  "points": [{ "lat": 41.8898, "lng": -87.6366 }, { "lat": 41.8899, "lng": -87.6366 }, { "lat": 41.8899, "lng": -87.6365 }] } }
    { "action": "add", "item": "note", "id": "<new UUID>", "floorId": "<a floor>",
      "values": { "title": "Mounting check", "notes": "", "measurements": [{ "label": "Ceiling", "value": 3.1, "unit": "m" }], "anchor": { "kind": "device", "deviceId": "<a device>" } } }
    { "action": "add", "item": "analysis", "id": "<the floor>", "floorId": "<the same floor>", "values": { "area": null, "targetHeight": 1.5 } }
    { "action": "change", "item": "analysis", "id": "<the floor>", "version": 1, "values": { "targetHeight": 0 } }
    { "action": "delete", "item": "route", "id": "<a route>", "version": 1 }

- A route joins two different devices of its floor, and a note's `anchor` names a device of its floor (`kind` `device`) or a place (`{ "kind": "point", "lat": …, "lng": … }`). Another is refused with the value named. A device added by the same request may be named.
- A route has `name` (at most 100 characters, may be empty), `via` (at most 500 places), `cableType` (`cat6`, `fiber` or `security`) and `slackPercent` (0 to 100).
- A zone has `name` (1 to 80 characters), `type` (`entrance`, `restricted`, `parking`, `perimeter` or `other`), `targetLevel` (`detect`, `observe`, `recognize`, `identify` or null), `targetPercent` (0.1 to 100) and `points`, a closed outline as an obstacle's.
- A note has `title` (1 to 100 characters), `notes` (at most 5,000, keeping line breaks and tabs), at most 12 `measurements`, each with `label` (1 to 80 characters), `value` (0 to 1,000,000) and `unit` (`m`, `cm`, `mm`, `ft` or `in`), and `anchor`. It takes no photo.
- A route's and a zone's name, a note's title and a measurement's label hold no line break or other control character, and a zone's name, a title and a label are not spaces alone. The lengths of these texts and of a note's text are counted in UTF-16 units, so an emoji may count as two.
- A floor's analysis settings are one item, whose `id` is the floor's: `area` (a closed outline of 3 to 100 places in `points`, or null for the default area) and `targetHeight` (0 to 10 metres). A floor has none until they are added. Adding them where they are is refused with `item_changed`.
- A floor holds at most 5,000 routes, 100 zones and 100 notes.

**Drawing placements.** The same request says where a floor's drawing lies, and changes it. No image is sent or kept: the drawing itself is not saved yet.

    { "action": "add", "item": "placement", "id": "<the floor>", "floorId": "<the same floor>",
      "values": { "lat": 41.8898, "lng": -87.6366, "width": 140, "height": 105, "rotation": 0, "opacity": 0.75, "visible": true, "locked": false,
                  "name": "Ground floor", "filename": "Ground floor.png", "sourcePdf": null } }
    { "action": "change", "item": "placement", "id": "<the floor>", "version": 1, "values": { "rotation": 12, "locked": true } }

- A floor has one, whose `id` is the floor's. It is made when a drawing is first imported, and is not deleted. Adding one where there is one is refused with `item_changed`.
- `lat` and `lng` are its middle. `width` and `height` are 0.1 to 100,000 metres, `rotation` -360 to 360 degrees and `opacity` 0 to 1.
- `name` (may be empty) and `filename` (not empty) have at most 240 characters and no control character.
- `sourcePdf` is null for an image. For a page of a PDF it has `filename` (at most 240 characters), `pageNumber` and `pageCount` (1 to 10,000), `pageLabel` (at most 100) and, when known, `widthPoints`, `heightPoints` (0.01 to 1,000,000), `rasterWidth` and `rasterHeight` (whole numbers from 1 to 10,000). A change sends all of it.

**Capacity settings.** The same request sets how long the project's recordings are kept:

    { "action": "add", "item": "capacity", "id": "<the project>", "values": { "retentionDays": 45 } }
    { "action": "change", "item": "capacity", "id": "<the project>", "version": 1, "values": { "retentionDays": 90 } }

- A project has one, whose `id` is the project's, and it is on no floor: a reading of the project holds it in `projectItems`, and the reply to a change in its `items`, each with `floorId` null. A project has none until they are added, and the retention is then 30 days. Adding them where they are is refused with `item_changed`, and they are not deleted.
- `retentionDays` is a whole number from 1 to 3650.

An agent's request does not name an account; a page's names the account it shows, in `accountId`.

**Limits.**

- One token: 300 requests a minute. All tokens of one person together: 600 a minute.
- One network address: 20 tokens that are not accepted in a minute. An IPv6 address is counted together with the rest of its /64 network. Valid tokens from that address keep working. On a self-hosted server behind a proxy this needs `TRUSTED_PROXIES`, under **Server build and hosts**.
- One person: 10 active tokens.
- One token: from 1 day to the longest lifetime set in **Settings**, which is at most 365 days.

A minute is always the last 60 seconds. A request over one of the limits by the minute is refused with `too_many_requests`, and the `Retry-After` header says how many seconds to wait.

**Refusals.** These are the refusals that matter for a token, by their code in `error.code` of the reply. A request with a token can also meet the server's general ones, such as `not_found` for an address that does not exist.

| Code | Status | Meaning |
| --- | --- | --- |
| `token_in_address` | 400 | A token was sent in the query string of the address. Revoke it, since addresses may be kept in logs. |
| `https_required` | 403 | On Cloudflare: the address started with `http://`, so the token was sent unencrypted. Revoke it and use `https://`. |
| `session_and_token` | 400 | The request carries a session cookie as well as a token. Send only the token. |
| `agent_access_off` | 403 | Agent access is off on this installation. |
| `token_not_accepted` | 401 | The token is unknown, expired or revoked, or its owner's account is deactivated. |
| `too_many_requests` | 429 | One of the limits by the minute was reached. |
| `two_step_setup_required` | 403 | The token's owner must set up two-step verification first. |
| `needs_a_person` | 403 | Only a signed-in person can do this. |
| `token_read_only` | 403 | The token can only read, and this is a change. |
| `invalid_input` | 400 | The request is not in the declared form; `error.field` names the field, where there is one. |
| `operation_from_future` | 400 | The time in `operationId` is more than 5 minutes ahead of the server's clock. |
| `operation_expired` | 400 | The time in `operationId` is more than 24 hours old. An earlier request with the same `operationId` may have been applied. |
| `project_not_found` | 404 | The project does not exist, the token does not reach it, or its owner is not a member of it. |
| `access_changed` | 403 | The token's owner is only a Viewer in this project. |
| `operation_reused` | 409 | This `operationId` was already used for a different request. |
| `item_changed` | 409 | The item was changed after the version the request named. `error.current` lists each such item as it is now. |
| `item_name_taken` | 409 | Another building of the project, or another floor of the building, already uses this name. |
| `item_not_found` | 404 | The project has no such item, or no such floor or building to put it on or in. |
| `item_exists` | 409 | The project already uses the identifier given to a new item, or a deleted item had it. |
| `item_limit` | 409 | The project would hold more than 100 buildings or 250 floors, or a floor more than 100 walls and obstructions, 5,000 devices, 5,000 routes, 100 zones or 100 survey notes. `error.message` names the limit. |
| `item_floor_full` | 409 | The change would make the items of a floor take more than 10 MB. |
| `item_not_empty` | 409 | The floor or building to be deleted holds something. `error.standing` says what. |
| `item_last` | 409 | The deletion would leave the project without a floor or without a building. |
| `updating` | 503 | The installation is being updated. Wait as many seconds as the `Retry-After` header says, then send the same request again, with the same `operationId` if it has one. |

## The deployment key on Cloudflare

Two-step verification (story 1.5) encrypts each person's authenticator secret with the installation's deployment key. On Cloudflare the key is the Worker secret `DEPLOYMENT_KEY`, and `npm run deploy:cloudflare` looks after it. Its unit tests use stand-ins for Wrangler. Spec 9 of story 1.5 then ran it on a real Cloudflare test account on 2026-11-24. That run showed:
- a first deploy prints the key once and stores it;
- a redeploy keeps the key, and a two-step set-up made before the redeploy still signs in;
- a key supplied for a new Worker is used and not printed;
- the restore paths below end as described, each check taking about a minute.

It did not show that a failed `wrangler secret put` exits with an error, and it did not check the code field on a real phone (story 10.6).

- **One deploy at a time.** Every run first says to run one deploy at a time for a Worker: two at once can each generate a key, and the one printed may not be the one kept.
- **First deploy.** When the Worker has no key and the installation has saved nothing with one, the command generates a key, prints it once as `Deployment key: …`, and then supplies it to the Worker. Keep a copy outside the Cloudflare account, for example in your organisation's password manager. It is not shown again. If supplying it fails, the command says the key may or may not have been stored: keep it and run the command again with it in `SITE_SURVEY_DEPLOYMENT_KEY`.
- **Later deploys.** A key already in the Worker is never replaced: the command says the Worker already has one and generates none.
- **Supplying a key.** To deploy the installation to a new Worker, or to recover it, put the key in the `SITE_SURVEY_DEPLOYMENT_KEY` environment variable for that run. The command checks its form (43 letters, digits, `-` or `_`) before deploying anything, never prints it, and does not pass the variable on to Wrangler; the key reaches Wrangler only on its standard input. If the Worker already has a key, the supplied one is not used; when the installation already holds secrets saved with a key, the command first checks, as below, that the Worker's key is the original, and stops with nothing changed if it is not or if no settled answer comes.
- **Confirming a restored key.** When the installation already holds secrets saved with a key and the Worker has none, the command refuses to generate one. With the original supplied, it puts the key and then checks it with the installation. The command says first that this takes at least a minute: copies of the Worker on the earlier version keep answering for a while, so it waits until every reply for a full 60 seconds agrees, and gives up after 3 minutes. A match goes on to the set-up code. A supplied key that is not the original is removed from the Worker again, so that a rerun with the original finds no key. If no settled answer comes in time, the key is left in place: run the command again with the same key.
- **"The Worker already has a deployment key, and it is not the one …".** This comes when you supply a key and the key already in the Worker is not the one the installation's secrets were saved with. The command changes nothing. If you have the original, remove the Worker's key with the command it prints (`wrangler secret delete DEPLOYMENT_KEY --name <worker>`, run as `npx wrangler …` from `site-studio/`), then run the deploy command again with the original in `SITE_SURVEY_DEPLOYMENT_KEY`.
- **`--url` for a custom domain.** The key steps read the installation's state from the address, so `--url` is accepted only for a host Wrangler reported for this deploy (the workers.dev address, a custom domain, or a route covering the whole host, `host/*`), with no port written (not even `:443`), and the command follows no redirect when it reads the installation's state; any other address, such as a wildcard route, a route limited to a path, or a proxy in front of the Worker, is refused after the deploy with nothing listed, put or deleted and no set-up code. An installation reachable only that way cannot run the key steps with this command until story 9.12. With `--url` on a custom domain or a `host/*` route, the command trusts that no other Worker's route on that host covers `/api/v1/`; the workers.dev address avoids the question.
- **When the command cannot tell.** If listing the Worker's secrets fails, or the installation does not say whether it holds encrypted values, the command generates and supplies nothing and asks you to run it again.

The deploy itself happens before the key steps, so a run that stops at a key step has still deployed the new code. The set-up code follows the key steps only when they succeed.

## When the only administrator is locked out

If an administrator can no longer sign in (a lost password, or a lost phone and two-step recovery codes) and no other administrator can reset them, the recovery command gives them a way back in (story 1.13). Anyone signed in to Wrangler for the Cloudflare account that runs the installation can run it; nothing in the app itself can. Only this command issues an administrator recovery code: no page or request in the app does. From `site-studio/` (the same form works in Windows PowerShell and PowerShell 7):

    npm run recover:cloudflare -- --email ‹address› --name ‹worker›

- `‹address›` is the email address of the administrator account to recover, and `‹worker›` is the installation's Worker name. Add `--url ‹address›` with the installation's https address to have the command print the page's full address; the command never opens it. No build is needed: only a Worker secret changes.
- The command first checks that the Worker is a Site Survey Design installation (it has a deployment key) and changes nothing if it is not. If it cannot list the Worker's secrets at all, it says so and changes nothing: check that Wrangler is signed in to the account that holds the Worker, and the `--name`. It then makes a one-time administrator recovery code on your machine and gives the Worker only the code's hash, the account and the expiry, as the Worker secret `ADMIN_RECOVERY`. Only when that succeeds does it print the code, in six groups of four, with its expiry in your local time and in UTC. If giving the secret to the Worker fails, no code is shown: run the command again.
- The code is shown only once and works once, for one hour. Running the command again replaces it, and the earlier code stops working, unless the new code was made on a computer whose clock is behind (next point).
- If you run the command again to cancel an earlier code (for example because someone else may have seen it), run it from a computer whose clock is not behind the clock of the computer that made the earlier code. The installation cannot tell the order in which codes were made, only their expiry times: a new code that expires no later than an earlier code still within its hour, used or not, is refused for good, and an unused earlier code keeps working until it is used or its hour ends. If the new code is refused this way, the page keeps saying the installation is still taking up a new code even after a few minutes: run the command again from a computer with a correct clock.
- Wait about a minute before using it: until every copy of the Worker has the new code, the page may say no code is live, that the code is not correct, or that it is still taking up a new code.
- If the page says the code is not correct right after you ran the command again, wait a minute and try the newest code again; do not run the command again, which would start the wait over.
- Open the installation's address followed by `/recover` (`‹address›/recover`), enter the code, check the account it names, and choose a new password. Using the code sets the new password, turns the account's two-step verification off, ends every session of the account, revokes its access tokens and clears its sign-in wait. It signs nobody in: sign in with the new password, and set up two-step verification again when offered.
- Only an active administrator can be recovered. If the email does not belong to one, the page says so after the code is entered: run the command again with an administrator's email address.
- The secret may stay in the Worker after use: it holds only a used hash. To remove it, run `npx wrangler secret delete ADMIN_RECOVERY --name ‹worker›` from `site-studio/`. Like running the command again, removing it takes up to a minute to stop an unused code from working.
- Run one recovery at a time for a Worker.

Self-hosted installations get their own form of this command in story 2.23; until then they have no recovery.

## Try the workflow

These steps are for the build with no server (the Sites package), where the browser keeps the project. On an installation, a project is one shared copy: its address shows the buildings, floors and work scope held on the server, starting with "Building A" and its "Ground floor". The page's notice says what is not saved yet: the drawings themselves, and edits still Saving or Unsaved are lost if you leave the page. Named revisions, review and opening a project file are not available there yet, and neither is renaming the project. An Editor deletes an empty floor, or a building without floors, with **Delete** in the managed list: the page asks once more and waits for the server. A deletion that is refused names what is there; one without an answer is asked again with the same request until it has one. Adding or renaming a building or floor is saved on the server for everyone. A wall or solid obstruction is saved for everyone in the same way when it is drawn, changed or deleted, and so is a device when it is placed or changed. A name, a number or a text that is typed is saved when the field is left, on Enter (in a text of several lines, Enter starts a new line and commits nothing), or after two seconds without typing. The server gives each device its number, so two people can place cameras at once; until it has, the page shows its own guess, such as "C-02 · provisional", and makes no project file and no report. A device can be removed only while the server has refused it or has not been sent it. Cable routes, security zones, survey notes and each floor's analysis settings (the custom area and the common target height) are saved the same way; a route or a zone can be deleted, a survey note only while the server has refused it or has not been sent it, and a note takes no photo yet. A route or a note that names a device which is not saved yet waits for it, and is sent once the device is saved. When such a device is removed, a route or a note that the server has, or may have, goes back to the devices or the place it had there; a route it has nothing of goes with the device, and a note stays as a pin. The retention of the **Capacity** window is saved for the project, and the window shows and changes the same values of each device as the device's own properties. The **Materials** window lists quantities of equipment and cable alone: it has no prices, costs, accessories or labour, its CSV file has no cost columns, and it says that costs are not available yet. Where a floor's drawing lies (its position, size, rotation, opacity, whether it is shown and locked, the plan's name and the file's name, and a PDF's page) is saved the same way, but the drawing itself is not: it is in the open page alone. After a reload, and for another member, the page names the file that is missing; an Editor who imports the same file and page again gets it back at its saved place, and nothing is sent unless its proportions differ. A floor opens at its drawing's place, or with no drawing placed at the items on it. The header, an item's row beside the map and its properties say **Saving**, **Unsaved** or **Saved**, with a count in the header; **Saved** means that the server has the edit. Undo and redo are not available there yet.

Choose the status in the header to list what is not saved, each item with its building and floor and the reason. Choose an item to go to it. A value that the server refuses stays on the page, marked "not saved:", and is sent again once you change it; one refused because the floor is full also goes by itself once something of its kind there is deleted, by you or by someone else. A floor also holds at most 10 MB of items; one refused for that goes by itself once anything on that floor is deleted, or when you change it. The project's page opens with the first floor alone. Another floor is read when it is first chosen: the floor shown stays until the chosen one is there, and is not changed if you have begun something meanwhile, when the page says that the other can be opened. Until then the list says "Not opened yet", with the number of its devices while no news has come of one there. The project schedule, the bill of materials, the capacity plan, the report of all floors and the project file first read every floor, one after another, say how many are read, and show or make nothing before all are there. While the server is updating, or when it does not answer, the edit is sent again by itself after 2, 5 and 15 seconds and then every 30, and is never saved twice; until it is known, the list says that it may have been saved. One that cannot be sent again, as it is over a day old, is looked for in the project instead. When your session ends, or you have to set up two-step verification first, your edits stay on the page and are sent once you have done so. When another account signs in in this browser, the page first keeps your unsaved edits in the browser for your account, for 7 days, and then loads again for the other account; where it cannot keep them it stays covered and shows none of them. After you sign in again, the project's page and the projects list offer them, to be copied, discarded or, on the project's page, put back. An edit refused because your access changed is sent only when you choose **Save again**. The names of buildings and floors are saved in the same way: the form closes at Save, the name shows in the list of floors as **Saving** or **Unsaved** until it is saved, choosing it in the list of unsaved edits opens its form, and a new floor can be opened once it is saved. A new building or floor that the server refused, or was never sent, can be removed. When someone else changed or deleted the item first, your value stays on your page, theirs on the server, and the item reads **Conflict**: **Compare** shows both, and nothing of theirs is written over but what you choose to replace. A kept edit of such an item is put back as a conflict, with nothing sent. An open page asks every 3 seconds what others, people and agents, have saved, and shows it without a reload; a page that is hidden or covered does not ask, and catches up when it is back. What you are typing, dragging, drawing or aligning is not replaced: the news of that item waits, and the page says who changed it: by name to an Editor, and "someone else" to a Viewer unless the change is their own. An item with an unsaved edit is never merged with another's change. The same checks tell a page of a changed role, a removal or an ended session, and the page says when it is not kept up to date. A deletion that is refused brings the item back.

A Viewer opens the same project with "View only" in the header and none of the controls that change it, and has no project file export. They can switch floors, select and read items, choose map styles, measure, show and hide layers and the drawing for themselves, read coverage, zone results and schedules, and export the design report and the materials CSV. When an Editor becomes a Viewer while the project is open, the page follows at its next reading of the project or refused save.

1. Open **Manage** in the Project sidebar. Rename the project, add a building, and add or select a floor. A new building starts with a blank ground floor; additional floors start without a drawing.
2. Search for an address or place and select a result, or enter latitude, longitude. Choose Street or Satellite.
3. Choose **Import site plan** for the active floor and select a PDF, PNG, JPG, or WebP drawing. For a PDF, preview and select one page. Use another floor for an additional PDF page.
4. Use **50% overlay** or **Hide plan** to compare the drawing with the imagery. Move its center handle, resize with its corner handle, or use two-point alignment. Adjust rotation, width, coordinates, and opacity, then lock alignment. Moving a plan retains existing device coordinates.
5. Open **Catalog** in the map toolbar or **Equipment** in the navigation. Choose **Place** beside a generic item, then click its position on the active floor. Select a device to edit its name, model, mounting details, notes, and proposed/existing status. The Equipment **Project schedule** tab lists devices across all buildings and floors; **Locate** returns to a device's floor.
6. Choose **Cable**, select two different devices on the active floor, and choose a cable type and slack allowance. Save immediately for a direct route, or click the map to add bends before **Save route**. Select a saved route to edit its properties or choose **Edit path**.
7. Open **Materials** to review equipment and cable costs. Use **Add accessory** and **Add labor** to enter a description, quantity, unit, and USD unit cost. Turn on **Include installation labor** to add saved labor lines to the estimate and materials CSV.
8. Wait for **Saved locally**, then use **Export** to download a portable `.physec.json` backup. Use **Overview → Open project** to restore an exported project. Older v1 files migrate into a building and floor automatically.

To explore camera visibility, select a camera, use **Wall** or **Obstacle** to trace blocking geometry on that floor, save its height, then select the camera again and adjust its optics and position. See **Camera geometry and obstruction coverage** below.

To compare all cameras on the floor, choose **All cameras · this floor** in the coverage view, then **Area & analysis settings**. Set the common target height and review the default area, or draw a custom boundary. See **Combined floor coverage** below.

At narrow widths, Project & layers and Properties buttons reveal the side panels.

## Buildings, floors, and saving

Each floor has an independent plan image, alignment, device list, route list, and barrier list. Barriers are wall polylines or solid-obstruction polygons, each with a height and a setting that includes or excludes it from visibility calculations. Selecting a floor changes the active design; the equipment schedule and materials estimate aggregate the entire project. Manage supports project/building/floor renaming, adding buildings/floors, and removing a floor with an inline confirmation that names its drawing, device count, route count, and barrier count. The final floor cannot be removed.

Where there is no server, the browser saves one current project draft in IndexedDB after changes. A shared project on an installation neither reads nor writes that draft; a draft left by an earlier build stays in the browser until another account signs in there. The header reports saving, saved, or failed status. This is storage in this browser on this device and site origin; it is not an account, cloud sync, multi-user collaboration, or a backup service. Clearing site data, using another browser/profile, or changing the site's origin can make that draft unavailable. Export regularly, and export immediately if local saving fails.

Portable v2 project files embed floor images and retain buildings, floor names, device properties, camera geometry and stream resolution, routes, barriers, each floor's custom coverage boundary and common target height, PDF page identity, unit-cost overrides, accessory and labor lines, and the installation labor setting. Coverage additions extend v2 without a version bump: earlier v2 projects without barriers load with an empty barrier list, older camera records receive compatible geometry defaults, and floors without combined-coverage settings use the default analysis area and a 0 m common target height. API keys and transient interface state are excluded. Importing a supported v1 file preserves its plan and devices within the new building/floor structure. Opening a project replaces the current working draft, so export any work you want to keep first.

## Site survey

Use **Survey** on the map toolbar and click a location, or select a device and choose **Add device survey note**. Enter a title and installation notes, add labeled measurements with units, attach photos, and choose **Save survey note**. Open a note from the floor's **Site survey** list, a survey pin, or the device inspector.

The build with no server accepts up to six JPG, PNG or WebP attachments per note. Photos are resized in the browser and embedded in local saves and portable project files. Device notes follow their device and become map pins at its last location if it is removed.

## Printable design report

Open **Export**, choose the current floor or all floors, and select US Letter or A4 landscape. Choose a combined visibility or DORI layer, or export the plan without coverage. **Preview PDF** builds the packet locally. Use the page selector to check the sheets, then choose **Download PDF**.

The report includes an annotated drawing with a north arrow and scale bar, corresponding equipment and cable schedules, zone requirements, and survey notes with measurements and optional photos. Floors without a drawing get a schematic. Plans use the project's drawing and placement data, with no live map tiles. Pages are rendered at 216 dpi for printing. **Download editable project (JSON)** remains available for transferring the working design.

## Capacity planning

Open **Capacity** to set retention days and edit each camera's average stream bitrate, recorded percentage and switch-side PoE allocation. Storage is the recorded portion of each stream over the retention period, in decimal GB or TB. Aggregate camera bandwidth assumes the configured streams are active together. Generic camera defaults are starting values to replace with the stream settings or measured bitrate for the design.

**Switches** compares assigned copper ports, powered ports and allocated watts with each switch's editable limits, including maximum watts per port. Cameras and IP intercoms start as network endpoints. Enable other IP devices in **Network & PoE**. A direct same-floor Cat6 route to one switch assigns the endpoint to that switch. A Cat6 route between switches counts one copper uplink port at each end. Missing or ambiguous endpoint assignments are flagged and their demand still counts in the project totals.

Use the switch model's rated budgets and switch-side allocations. Allow separately for RAID, recorder overhead, peak traffic and undrawn uplinks. See the [AXIS Site Designer recording guidance](https://help.axis.com/en-us/axis-site-designer) and [Cisco PoE budget guidance](https://www.cisco.com/c/en/us/td/docs/IIOT/switches/ie35xx/sw-config-guide/17-17/b-ie3500-1717-cg/configuring-poe.html). Capacity inputs save with the project and in editable JSON exports. In a shared project the server holds them: the retention as the project's capacity settings, and the others on each device.

## Undo and revisions

In the build with no server, use **Undo** and **Redo** above the map, or Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. Site Survey Design keeps the last 40 project edits in the current session. Saved drawing changes, devices and their connections, zones, survey records, and estimate settings use the same edit history.

Open **Revisions**, enter a name, and choose **Save revision** to capture the entire property design. **Compare layouts** shows a floor at the same scale in any two saved revisions or in a revision and the working draft. Device changes identify additions, removals, moves, and changes to device properties. **Restore** replaces the working layout with the selected revision, but deletes no building or floor and renames none: those added since stay, and names are as they are now. Use **Undo** to recover the previous working layout.

Up to 20 named revisions autosave with the project in IndexedDB and travel in the portable project backup. The project file limit is 100 MB, including revision drawings and photos.

## Sharing and approvals

**Reviews cannot be started at present.** They need the browser's own project and the local review service together, and no way of running the app has both. The Vite development and preview servers run the review service, but since story 2.1 they open shared projects, which have no revisions or reviews. The build with no server has revisions, but no review service, so **Start review** fails. Reviewer links come back with stories 4.10 and 4.11. The steps below describe the prototype's reviews as they were built.

1. Open **Revisions**, choose **Share & review** beside the named revision, then select **Start review**. It shares a fixed copy of that version’s floor drawings, equipment layout, routes, barriers and zones.
2. Enter each reviewer’s name and email to create an individual link. Copy each link and send it to its assigned reviewer. When sharing across devices, open Site Survey Design at the address those reviewers can reach before making links. A loopback address works only on the same machine.
3. Reviewers choose a floor and use **Pin comment**. They can submit **Approve revision** or **Request changes**. The designer can see pinned comments and the current and past decisions with names and times in the same revision’s review.
4. Use **Revoke access** to disable an invite or **New link** to replace it. Revoking or replacing a link retains its comments and decision history. Start a separate review for a new revision.

The review service is part of the local Vite dev and preview servers and stores data in the private `.review-data/` directory. The designer’s management key stays in their browser. Invitations are bearer links, so whoever has a link can respond as the named reviewer. Keep this proof of concept on a trusted network. The static Sites package, portable project files and new browser profiles do not carry the review service or owner keys. The review snapshot limit is 64 MB.

## Equipment, cable, and materials

The catalog contains nine generic items across eight types: cameras, credential readers, lights, door contacts, intrusion sensors, intercoms, network switches, and equipment cabinets. Camera choices include a dome and an outdoor bullet. These are editable planning objects, not live vendor models or verified specifications. The schedule can be searched and filtered, and shows each device's building, floor, and proposed/existing status.

Cable routes connect two different devices on the same floor. Supported planning categories are Cat6, fiber optic, and security cable. A route can be direct or contain map waypoints; saved paths can be edited, and endpoint positions follow their devices. The route inspector reports horizontal map distance and distance with a configurable 0–100% slack allowance. In the build with no server, removing a device also removes its connected routes; in a shared project only a device that the server does not have can be removed, and a route that the server has goes back to the devices it had there. Cross-floor risers, vertical runs, routing obstacles, cable limits, power budgets, and installation allowances are not engineered by the prototype.

The bill of materials of the build with no server groups proposed equipment by catalog item and cable by type across all floors. Cable quantities include saved slack. Enter accessories and installation labor as project-wide line items. The estimate shows separate equipment, cable, accessory, and labor subtotals. You can switch between materials-only and installed pricing with **Include installation labor**. The CSV includes the lines used in the estimate. Project autosave and portable backups preserve all lines and the labor setting. USD unit costs are planning allowances. Allow separately for taxes and freight. A shared project's bill of materials has the quantities alone, with no price, accessory or labour: costs are not available there yet.

A shared project has no general undo history yet. The specific alignment undo and draft-route last-waypoint action remain available in their respective workflows; the alignment undo is taken away when someone else moves that floor's drawing.

## Camera geometry and obstruction coverage

The selected camera uses a rectilinear camera frustum projected onto a horizontal target plane. This is a 2.5D planning model: floor-plan footprints have vertical heights, and the model checks sight lines from the camera to target-plane samples against enabled barriers. Walls and objects are not extracted automatically from the drawing or aerial imagery; trace the barriers you want the calculation to consider.

1. Select a camera on the active floor to open **Camera geometry** and its estimated visibility.
2. Choose **Wall** to trace an open wall line with at least two map points, or **Obstacle** to outline a solid footprint with at least three points. Set **Height above floor** and whether it **Blocks camera views**, then choose **Save wall** or **Save obstruction**. Heights are measured from the same floor level as camera and target heights.
3. Select the camera again. Adjust **Lens focal length** or **Horizontal FOV**; changing either updates the other using the sensor width. Under **Advanced optics**, match sensor width and aspect ratio to the intended camera specification.
4. Adjust **Mounting height**, **Tilt downward**, **Aim / bearing**, and **Target plane height** to study the view. A target height of 0 m analyzes the floor/ground plane; a higher horizontal plane changes the modeled intersections. The target plane must remain below the camera.
5. Set **Analysis distance** to bound the calculation. Inspect the visibility colors and near blind distance, then edit a barrier's shape, height, or blocking setting to compare the result.

| Color | Meaning |
| --- | --- |
| Green | Sampled target-plane area inside the camera view with no modeled barrier blocking the sight line. |
| Red | Sampled area inside the view whose sight line is blocked by an enabled wall or solid obstruction. |
| Amber | Near area below the camera's view; being close to a camera does not by itself make a target visible. |

In the single-camera view, only the selected camera receives this detailed analysis. Its visible/blocked percentages describe sampled points within its target-plane field of view, not the entire floor analysis area or a probability of identification. Barrier height matters: a lower obstruction may permit a sight line over its top. The sampling resolution and the user-entered geometry limit accuracy. Analysis distance is a computational boundary, not a detection range or performance guarantee.

Barriers and camera settings autosave and export with their floor. Moving or realigning a plan image does not move geographically anchored devices or barriers. Visibility geometry does not add barrier materials to the bill of materials or automatically reroute cables.

This model does not simulate lighting, image detail, motion blur, fisheye projection, lens distortion, glass transparency, terrain, or a complete 3D building. It provides geometric estimates for design exploration; it does not certify coverage or guarantee detection or identification.

The lens/FOV relationship uses focal length and sensor dimensions; real lens specifications and image performance need separate verification. Primary references: [Edmund Optics — Understanding Focal Length and Field of View](https://www.edmundoptics.com/knowledge-center/application-notes/imaging/understanding-focal-length-and-field-of-view/) and [Axis — Lenses in surveillance](https://whitepapers.axis.com/en-us/lenses-in-surveillance).

## DORI coverage

Choose **DORI** in the coverage overlay controls for one camera or **All cameras · this floor**. Adjust **Horizontal stream resolution** in camera properties to match the configured video stream. Older projects use the generic 2,688 px default, or 3,840 px for the 8 MP bullet catalog entry. Stream resolution is saved in the project.

The view uses the [IEC 62676-4:2014 DORI thresholds documented by Axis](https://whitepapers.axis.com/en-us/pixel-density-based-on-iec-62676-4-2014) of 25, 63, 125 and 250 px/m for Detect, Observe, Recognize and Identify. Estimates divide horizontal stream pixels by the projected scene width at each visible sample. Use the target plane for the detail height of interest, such as face height. Visible samples below 25 px/m appear separately from blocked or unseen areas.

Combined DORI reports the best unobstructed level reached by any one camera at each sample. The level areas are mutually exclusive. **Detect or better** totals all four DORI levels. Switch back to **Visibility** to see camera counts and overlap. Confirm the estimates in live footage under representative lighting, face angles and stream compression.

## Combined floor coverage

The combined view evaluates the entire analysis area on the active floor and counts how many cameras can see each sampled point. It uses each camera's optics, position, bearing, tilt, mounting height, and analysis distance, together with enabled walls and solid obstructions. All cameras on that floor are considered, including cameras whose display layer is hidden. Cameras on other floors do not contribute.

1. Select a camera, then choose **All cameras · this floor** in **Coverage view**. Open **Area & analysis settings** to inspect the combined results and boundary.
2. Set **Common target height** from 0–10 m. The default 0 m plane represents the floor/ground level. This floor setting replaces individual camera target heights for the combined calculation without changing those camera settings. A camera with invalid geometry or a mounting height at or below the common plane is excluded; review the warning and included-camera count.
3. Review the **Analysis boundary** source. An uploaded plan uses the extent of the whole image, including any blank sheet margins. Without a drawing, the default area surrounds the floor's camera positions and analysis distances. An empty floor uses its map area. These are starting bounds, not an automatically recognized building interior.
4. Use **Draw area** to click at least three corners around the space to evaluate, then **Finish area**. The polygon must enclose an area without crossing its own edges. Use **Edit boundary** to drag corners, **Redraw area** to replace it, or **Use default area** to return to the automatic bounds. Choose **Fit area on map** to frame the analysis boundary after editing custom bounds or opening a saved project.
5. Review **Covered**, **Overlap · 2+ cameras**, **Blind spots**, the area analyzed, actual sampling resolution, and warnings. Adjust camera geometry, enabled barriers, the common target height, or the boundary to compare designs.

| Combined-view color | Camera count at a sample |
| --- | --- |
| Red — blind spot | 0 cameras see the point. This includes samples outside camera views or analysis distances as well as samples blocked by modeled barriers. |
| Teal | Exactly 1 camera sees the point. |
| Purple — overlap | 2 or more cameras see the point. |

Every percentage uses the entire sampled analysis area as its denominator, including solid-obstruction footprints and sheet margins inside the boundary. **Covered** is the area seen by at least one camera; **Blind spots** is the unseen remainder. **Overlap** is a subset of Covered, not an additional area to add to it. Each sampled point counts once toward Covered even when multiple cameras see it. The combined red region therefore means unseen within the chosen boundary; single-camera red means blocked within that camera's view.

The custom boundary and common target height autosave and export independently for each floor. Default bounds are derived from the floor's current plan or camera surroundings; a saved custom boundary remains geographically anchored. Older v2 projects migrate to default bounds and a 0 m common target height when these fields are absent.

This remains a sampled 2.5D geometric estimate. Solid footprints are included in the analysis rather than silently removed from its area, and barrier heights affect sight lines. Sampling can miss fine details or narrow gaps; inspect the reported resolution and confirm the boundary, scale, and geometry. The view does not provide full 3D simulation, lighting analysis, or certified detection and identification guarantees. All calculations run in the browser. In the build with no server the drafts are saved there too; an installation saves a shared project's items on its server.

## Two-point plan alignment

Open Properties → Alignment → Two-point alignment (unlock the plan first).

1. Pick two distinct points on the plan image, preferably corners far apart.
2. Click Match building. The plan is hidden; pick the corresponding building corners on the imagery in the same order. Use View plan points in the compact guide to reference the source points.
3. Review the calculated rotation, size, and scale. Adjust preview opacity to inspect the match.
4. Apply alignment, then verify the remaining edges before locking.

Back reselects a point/step; Start over resets the selections. Cancel or Escape leaves the plan unchanged. Undo last alignment restores the prior geometry after applying, until another geometry edit or import; unlock the plan before undoing. Devices retain their geographic positions.

The tool solves translation, clockwise rotation, and uniform scaling while preserving aspect ratio. It uses one shared Web Mercator geometry model for rendering, picking, and solving, including unrounded image positioning. It does not correct skew, perspective distortion, or inaccurate source drawings. Closely spaced anchors and unrealistic output dimensions are rejected. Unchanged numerical fields retain the precise alignment values when focus leaves them.

Alignment checks: node --test tests/alignment.test.mjs

## PDF site plan import

Choose Import site plan → Choose a file, then select a PDF up to 50 MB. Browse page thumbnails or enter a page number, inspect the large preview, and choose Use page. The selected sheet replaces the current plan at the map center and opens the satellite-view alignment controls. Use two-point alignment to match two drawing corners to the building.

PDFs are processed locally in the browser using bundled PDF.js resources; the document is not uploaded. Password-protected PDFs prompt for their password locally. Page labels and landscape/portrait aspect ratios are preserved. A selected page is rendered as a bounded high-resolution image (up to 3200 pixels on its longest side); project export embeds this image and its source filename/page identity. The original PDF and its password are not exported. Each floor supports one selected PDF page or image overlay. To retain another page, add/select another floor and import that page there. The prototype does not provide PDF editing, cropping, native CAD import, or multiple simultaneous drawings on the same floor.

Try a sample PDF drawing set in the import dialog to explore three fictional sheets without uploading a file. Canceling the picker leaves the current plan intact.

PDF checks: node --test tests/pdf-import.test.mjs

## Maps

OpenStreetMap street maps work at once through Leaflet. **Satellite** without a key uses public USGS aerial imagery, which covers the United States only, with USGS's NAIP Plus mosaic from zoom 16; the date and detail of the imagery vary, and roof edges in it are not surveyed ground control. Changing the map keeps the middle, the zoom and the places of the design; the choice is the open page's own and is not saved. Each map is asked for from the person's browser, so its provider sees the area looked at and the browser's network address.

A line over the map says when at least four pictures in sight (all of them, where fewer are in sight) could not be loaded, names which, and goes when they have come or the map is changed (`src/mapPictures.js`, `src/tileWatch.js`). Google's own maps report no missing pictures.

The list of maps also offers the official Google Maps JavaScript API with street and satellite views. It is offered to signed-in people once an administrator has saved the installation's Google Maps key in Settings; nobody types a key in the workspace. Their browsers get that key, so restrict it in Google Cloud to the installation's public address and to the Maps JavaScript API, and set a limit on requests; removing it in Settings does not end it at Google. It is not included in exported project files. Nothing of it was tried against Google itself, as there is no key: not that the saved key loads the map, that a restricted key is accepted from the app's own frame, what Google does for a refused or exhausted key, where its overlay lays the drawing, its zoom at the closest levels, touch, WebKit, or how long `google.maps.Marker` goes on working.

Official references:
- https://leafletjs.com/reference-1.9.4.html
- https://developers.google.com/maps/documentation/javascript/get-api-key
- https://operations.osmfoundation.org/policies/tiles/

Address lookup uses Photon (OpenStreetMap data), asked from the person's browser on a press alone, with the typed words, the number of results and the language; coordinates, and whatever looks like them or a map link, are never sent (`src/geocoding.js`). A search is cancelled when the words change, gives up after 10 seconds, and its answers are kept for the open project alone. The public service promises no availability and slows extensive use down. To use another, set `VITE_GEOCODING_URL` to a Photon endpoint when the app is built; the self-hosted image's build does not take it.

Additional source references:
- https://github.com/komoot/photon#demo-server
- https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer
- https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map

Search checks: node --test tests/geocoding.test.mjs

## Prototype scope

The sample site plan is fictional and shown over real map tiles. Single-camera and combined floor coverage estimates include manually modeled walls and solid obstructions, camera optics, height, tilt, and a target plane. Combined results depend on the chosen analysis boundary and common target height. They remain sampled geometric estimates and do not model lighting, fisheye projection, lens distortion, or certified performance. Camera coverage, equipment specifications, cable quantities, and prices need field and professional verification. PDF page import is supported; native CAD sheets must first be exported as PDF or images.

The build with no server combines browser-local autosave and portable export. The prototype's local review service, for pinned comments and approvals, cannot be reached from it at present (see **Sharing and approvals**). Hosted identity, cloud sync, live vendor pricing and engineering certification remain outside that build. It makes no PSP compliance claim. Google rendering still requires live credential verification. Plan separately for production map/geocoding services, account and access controls, reliable backup/sync, validated engineering calculations, and requirements traceability using licensed PSP reference materials.

Validation commands for the implemented modules:

    node --test tests/project-model.test.mjs tests/project-storage.test.mjs
    node --test tests/cables.test.mjs tests/materials.test.mjs
    node --test tests/alignment.test.mjs tests/pdf-import.test.mjs tests/geocoding.test.mjs

Run `npm run build` and `npm run test:sites` before a Sites handoff. Implementation status and a test command do not by themselves mean the browser acceptance workflow has passed.

See design-qa.md for visual and functional verification. Source concept: ../design-mockups/04-map-overlay-studio.png.
