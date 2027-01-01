# 2. Install on a server

This chapter is for the person who puts Site Survey Design on a server. You need to be comfortable with typing commands in a terminal. Everyone else can skip it.

There are two kinds of server:

| | Cloudflare | Your own server (self-hosted) |
| --- | --- | --- |
| Can people use it today? | Yes | You can install it from the source files. It is **not yet a supported way** to run the product. See [Your own server](#your-own-server-self-hosted). |
| What you need | A Cloudflare account on the Workers Paid plan | A Linux server with Docker, and a host name of its own |
| Way back in for a locked-out only administrator | Yes, a command | None yet |

> The Cloudflare commands in this chapter come from the product's own instructions and program files. They were not run while writing this manual. The file `COVERAGE.md` of the manual says what was run for your own server.

## Before you start

For your own server, go straight to [Your own server](#your-own-server-self-hosted). For Cloudflare you need:

- A computer with **Node.js 22.13 or later**.
- A copy of the Site Survey Design source files.
- An account on the **Workers Paid** plan, and permission to manage Workers in it.
- A safe place outside the Cloudflare account for one secret, for example your organisation's password manager.

## Install on Cloudflare

**When:** once for each installation. To replace the version later, see [Put a newer version on it](#put-a-newer-version-on-it).

1. Open a terminal in the `site-studio` folder of the source files.
2. Install the parts the program needs:

   ```
   npm ci
   ```

3. Sign in to Cloudflare. A browser window opens for this:

   ```
   npx wrangler login
   ```

4. Deploy. Replace `my-site-survey` with the name you want for the Worker, which is Cloudflare's word for a program it runs:

   ```
   npm run deploy:cloudflare -- --name my-site-survey
   ```

   Use only lower-case letters, digits and dashes in the name. Write it down: you need the same name for every later deploy and for recovery. Run only one deploy at a time for the same name.

   If the command asks to register a `workers.dev` subdomain, answer yes and choose a name. This happens the first time an account uses Workers.

5. Find the line `Deployment key:` in the output. Copy the key into your password manager now. **It is shown only once.** Your installation needs this key to read its protected secrets, so you may be asked for it again.
6. Find the line `Set-up code:`. Copy the code, and the address printed after `Deployed to`. The code is also shown only once.
7. Wait about a minute, so that every copy of the program at Cloudflare has the new code.
8. Go on with [Set up the installation](03-first-set-up.md) straight away. Until you do, anyone who has the address and the code could become the first administrator.

**It worked when** the output says "Set-up is open." and shows an address and a set-up code.

If you lose the set-up code before you use it, run the same deploy command again. You get a new code, and the old one stops working.

### What the deploy command may tell you

| Message | What it means and what to do |
| --- | --- |
| "Set-up is already complete, so no set-up code was issued." | The installation already has an administrator. Your new version is in place. Nothing more to do. |
| "The Worker already has a deployment key, so none was generated." | Normal when you deploy again. The first key stays in use. |
| "SITE_SURVEY_DEPLOYMENT_KEY does not hold a deployment key: it must be 43 letters, digits, - or _. Nothing was deployed." | You supplied a key that is not complete. Copy it again from your password manager. |
| "This installation already holds secrets saved with a deployment key, but the Worker has none." | Supply the original key as described below, and run the command again. |
| "The Worker already has a deployment key, and it is not the one this installation's secrets were saved with. Nothing was changed." | If you have the original key, remove the wrong one: in the `site-studio` folder, run the command shown in the message with `npx` and a space in front of it. Then deploy again and supply the original key as described below. |
| "The Worker's secrets could not be listed, so no deployment key was generated or supplied." | Check that you are signed in to the right Cloudflare account, and run the command again. |
| "… did not say whether set-up is open. No set-up code was issued. Run the command again." | A new address can be slow to answer. Keep the deployment key you were shown, and run the same command again. It keeps that key and gives you a set-up code. |
| "… did not say whether this installation holds encrypted values, so no deployment key was generated or supplied. Run the command again." | Run the same command again. |
| "… is not an address Wrangler reported for the Worker …" | Run the command again without `--url`. |
| "The key above may or may not have been stored." | Keep the key that was shown. Run the command again and supply that key as described below. |
| "The key in SITE_SURVEY_DEPLOYMENT_KEY is not the one this installation's secrets were saved with, so it was removed from the Worker again. Supply the original key and run the command again." | You supplied the wrong key. Find the original one. |
| "… and it could not be removed from the Worker again. …" | Run the command shown in the message with `npx` and a space in front of it. Then deploy again with the original key. |
| "The Worker did not say whether the key in SITE_SURVEY_DEPLOYMENT_KEY matches the secrets this installation holds. Run the command again with the same key." | Do that. |

### Supply an existing deployment key

**When:** the command asks for the original key.

1. Type the command for your terminal, press Enter, then paste the key and press Enter again. This way the key does not stay in the list of commands you typed. In PowerShell:

   ```
   $env:SITE_SURVEY_DEPLOYMENT_KEY = Read-Host "Deployment key"
   ```

   On Linux or macOS, in bash or zsh. The key does not show while you paste it:

   ```
   read -rs SITE_SURVEY_DEPLOYMENT_KEY && export SITE_SURVEY_DEPLOYMENT_KEY
   ```

2. Run the deploy command again. Checking the key can take a few minutes.
3. Close the terminal window afterwards.

The key does not move anything. A new Worker starts empty, with no people, projects or settings, whatever key you give it. There is no way yet to move them.

### Put a newer version on it

1. Get the newer source files.
2. In their `site-studio` folder, run `npm ci`. If you are not signed in to Cloudflare, run `npx wrangler login`.
3. Run the same deploy command with the same name:

   ```
   npm run deploy:cloudflare -- --name my-site-survey
   ```

If you leave out the name, or type another one, you get a second, empty installation.

**It worked when** the output says "Set-up is already complete, so no set-up code was issued."

### Use your own address

The command prints an address that ends in `workers.dev`. To use an address of your own:

1. Connect the address to the Worker in Cloudflare.
2. After [set-up](03-first-set-up.md), change the **Public address** in [Settings](05-projects-settings-and-activity.md#name-the-installation-and-set-its-address).

Keep running the deploy command without `--url`. It uses the `workers.dev` address, and that is enough. (`--url` works only for an address written in `deploy/cloudflare/wrangler.jsonc`.)

### Older test installations

Some early test installations cannot be brought up to date. If people cannot sign in after you deploy, or a person's details do not open in Administration, the installation has to be made again, and everything in it is lost. The product's `README.md`, under "Server build and hosts", gives the steps.

## Your own server (self-hosted)

Site Survey Design runs on your own Linux server as two Docker containers: the application, and a web server that provides https. Your records stay on your server.

Read this first:

- **It is installed from the source files.** No ready-made image is published. Your server builds the images itself.
- **It is not yet a supported way to run the product.** Use it to try the product. The product is still for testing.
- A certificate from Let's Encrypt was obtained and kept in one test on a public server. Its renewal was tested only with a private certificate authority.
- There is no way back in yet if the only administrator is locked out, and no backup feature.

Words used below: a **container** is a program that Docker runs, apart from the rest of the server. An **image** is what a container is made from. A **volume** is where Docker keeps data that must stay.

### What you need

- A Linux server (x64 or arm64) with **Docker Engine** and the **Docker Compose** plugin, installed as [Docker's instructions](https://docs.docker.com/engine/install/) say. Rootless Docker is not supported. A server with SELinux enforcing has not been checked.
- The source files of Site Survey Design: the whole folder, copied to the server.
- A **host name** for this installation, such as `survey.example.com`, with a DNS entry that points to the server. Each installation needs its own host name.
- Ports **80** and **443** on the server, not used by another program.
- A certificate. Choose one of two ways:

| Way | When | What you need |
| --- | --- | --- |
| By itself, from Let's Encrypt | The server can be reached from the internet | A public host name, and ports 80 and 443 open from the internet. Using it accepts Let's Encrypt's terms, and the host name becomes public. |
| Your own files | An internal server, or your organisation issues certificates | A certificate for the host name, with its chain, and its private key without a passphrase. The browsers of your people must trust whoever issued it. |

- A password manager, for one secret.

### Install

Type each command, then press Enter. If a `docker` command answers "permission denied", put `sudo` and a space in front of it, every time.

1. Check that Docker works. Both commands print a version:

   ```
   docker version
   docker compose version
   ```

2. Go to the set-up folder. `PhySecDesign` is the folder with the source files:

   ```
   cd PhySecDesign/site-studio/deploy/selfhost
   ```

   Do every later command of this chapter in this folder.

3. Make your settings file, readable by you alone, and let the server open the two folders beside it:

   ```
   cp .env.example .env
   chmod 600 .env
   chmod 755 authorities certificates
   ```

4. Make the **deployment key**. It protects two-step verification and the saved email password:

   ```
   openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
   ```

   It prints 43 characters. **Save them in your password manager now.** Use this key every time, and never change it. If it is lost or changed, authenticator codes stop working and no email can be sent. Anyone who may use Docker on the server can read the key, with `docker inspect` or `docker compose config`.

5. Open the settings file in an editor:

   ```
   nano .env
   ```

   Find the line `SITE_HOST=` and type your host name after the `=`, with no `https://` in front. Find the line `DEPLOYMENT_KEY=` and paste the key after the `=`. Leave no spaces.

   ```
   SITE_HOST=survey.example.com
   DEPLOYMENT_KEY=paste-your-key-here
   ```

6. Choose the certificate, in the same file:
   - **Let's Encrypt:** leave the line `CERTIFICATES=automatic` as it is.
   - **Your own files:** change that line to `CERTIFICATES=files`.
   - **Your organisation's own certificate authority with an automatic service (ACME):** leave `CERTIFICATES=automatic`, add the line `ACME_DIRECTORY=` with the authority's `https://` address, and copy the authority's root certificate to `authorities/acme-authority.pem`. Then `chmod 755 authorities` and `chmod 644 authorities/acme-authority.pem`.

   Save and close the editor: press Ctrl+O, Enter, then Ctrl+X.

7. **Only for your own files:** copy them into the folder `certificates`, with exactly these names. Put the path of your own files in place of the first path of each `cp` command. The file with the certificate holds the server's own certificate first, then its chain.

   ```
   cp /path/to/your-certificate.pem certificates/certificate.pem
   cp /path/to/your-key.pem certificates/private-key.pem
   chmod 755 certificates
   chmod 644 certificates/certificate.pem
   sudo chown 65532 certificates/private-key.pem
   sudo chmod 400 certificates/private-key.pem
   ```

   65532 is the user that the web server runs as. It is not a person's account.

8. Build and start:

   ```
   docker compose up -d
   ```

   The first time takes several minutes. The server needs the internet for it, to download the parts it is built from.

9. Wait a minute, then look:

   ```
   docker compose ps
   ```

   **It worked when** two lines, one ending in `-app-1` and one in `-web-1`, say `(healthy)`.

10. Find the set-up code:

    ```
    docker compose logs app
    ```

    Look for the line `Set-up code:`. The next lines give the address to open. Each start prints a new code, and only the last one works. If you lose it, run this command again.

11. Check the web server. With Let's Encrypt, it says within a minute that a certificate is in use:

    ```
    docker compose logs web
    ```

12. Go on with [Set up the installation](03-first-set-up.md) straight away. Until you do, anyone who can read the server's output could use the code.

Docker starts the containers again by itself after the server restarts, if Docker itself starts with the server.

### If it does not start

Look at what the two containers said:

```
docker compose logs app
docker compose logs web
```

After you correct something, run `docker compose up -d` again.

| What you see | What to do |
| --- | --- |
| "SITE_HOST is not set. Set it in the file .env beside docker-compose.yml …" | Type your host name after `SITE_HOST=` in `.env`. |
| "The server did not start. SITE_HOST: …" or "The web server did not start. SITE_HOST: give the name alone …" | Type the name alone, without `https://`, without a port and without a dot at the end. It cannot be an IP address. |
| "… no public certificate authority can certify …" | A name such as `survey.internal` cannot get a certificate from Let's Encrypt. Set `CERTIFICATES=files` and use your own files. |
| "port is already allocated" or "address already in use" | Another program uses port 80 or 443. Stop it, or set `HTTP_PORT` and `HTTPS_PORT` in `.env` to other numbers. Then people type the https port in the address. Let's Encrypt needs 80 and 443. |
| "certificates/certificate.pem is missing." or "certificates/private-key.pem is missing." | Copy the file there, with exactly that name. |
| "certificates/private-key.pem cannot be read by user 65532 …" | Run the two `sudo` commands of step 7. |
| "… is not the key of the certificate …" | The two files do not belong together. Copy the right pair. |
| "certificates/certificate.pem is not for survey.example.com …" | The certificate is for another name. Get one for your host name. |
| "… has the server's certificate after another one …" | Put the server's own certificate first in the file, then the chain. |
| "… is protected by a passphrase …" | Write the key without one, with the command the line shows. |
| "No certificate for … yet …" | Check that the DNS entry points to this server, that ports 80 and 443 reach it from the internet, and that the disk is not full. The web server tries again by itself. Once the cause is mended, `docker compose restart web` tries at once. |
| "The volume certificates-kept cannot be written …" | Free space on the disk. A certificate that is kept and still valid goes on being served. |
| "DEPLOYMENT_KEY is not a deployment key. …" | The key in `.env` is not complete. Copy it again from your password manager. |
| "No DEPLOYMENT_KEY is set, …" | The server runs, but without two-step verification and email. Do steps 4 and 5, then run `docker compose up -d`. |
| "DEPLOYMENT_KEY is not the key that these records were saved with. …" | Put the original key back. |
| "These records belong to …" | The host name changed: see [Change the host name](#change-the-host-name). In a second installation, see [A second installation on the same server](#a-second-installation-on-the-same-server). |
| "No records of … are here; nothing was changed. …" | `SITE_HOST_BEFORE` is set, and this installation has no records. Type `docker compose down`. For a change of the host name, add `COMPOSE_PROJECT_NAME` as under [Change the host name](#change-the-host-name). For a new installation, remove `SITE_HOST_BEFORE` from `.env`. The project of your records is the one named after the **earlier** host name. |
| "Another container is using these records. …" | An installation with these records already runs. Stop it first. |
| "Set-up was completed on this installation, and now the records say that there is no administrator …" | Records are missing. Do not go on: copy the volume as it is, and ask whoever knows Docker for help. |
| `docker compose ps` says `(unhealthy)` for more than a few minutes | Type `docker compose restart app` for the line that ends in `-app-1`, or `docker compose restart web` for the one that ends in `-web-1`. A server that hangs does not start again by itself. |

Another line that starts with "The server did not start." or "The web server did not start." names what is wrong. The product's `README.md`, under "Your own server with Docker", lists them all.

In the browser:

- A warning about the certificate: the browser does not trust whoever issued it, or there is no certificate yet. Do not go past the warning.
- "Site Survey Design is not available for the moment. Try again shortly.": the application is not running yet. Wait, then look at `docker compose logs app`.
- An empty page: the address is not the one in `SITE_HOST`.

### Look after it

All commands are run in the folder of step 2.

| To | Type |
| --- | --- |
| See whether it runs | `docker compose ps` |
| See what it says | `docker compose logs app` or `docker compose logs web` |
| Stop it. Everything is kept | `docker compose down` |
| Start it | `docker compose up -d` |

**Never type `docker compose down -v`**, except to [remove an installation](#remove-an-installation). It deletes all records, files and certificates for good. So does `docker volume prune -a` while the installation is stopped.

**Renew your own certificate** before it expires. Take the key file back, copy both new files over the old ones, and give the key to the web server again:

```
sudo chown $(id -u) certificates/private-key.pem
chmod 600 certificates/private-key.pem
cp /path/to/your-new-certificate.pem certificates/certificate.pem
cp /path/to/your-new-key.pem certificates/private-key.pem
chmod 644 certificates/certificate.pem
sudo chown 65532 certificates/private-key.pem
sudo chmod 400 certificates/private-key.pem
```

The web server takes the new files within two minutes, with no restart. Then `docker compose logs web` says "The new certificate is in use".

### Put a newer version on it

1. Before you change the source files, make a copy as under [Copy your data](#copy-your-data). Do not go on without a copy that passed its check.
2. Put the newer source files in the same folder. Keep your `.env`, and the folders `certificates` and `authorities` with their files. With git, `git pull` does this.
3. Build and start:

   ```
   docker compose up -d --build
   ```

**It worked when** `docker compose ps` says `(healthy)` twice, and you can sign in. No set-up code is printed. Your records, settings and certificate stay. Going back to an older version is not supported.

### Copy your data

There is no backup feature yet. You can copy the data while the server is stopped. The copy holds your records and private keys: keep it as safe as the server.

1. Build the images, in case one of them is no longer on the server, then stop the server:

   ```
   docker compose build
   docker compose down
   ```

2. Make a new folder for this copy, with the date and time in its name. In the commands that follow, `$d` stands for that folder, so type them all in the same terminal:

   ```
   d=~/survey-copy/$(date +%Y-%m-%d-%H%M%S)
   mkdir -p ~/survey-copy
   chmod 700 ~/survey-copy
   mkdir "$d"
   ```

3. Copy the records, the certificates that the server keeps, your settings and the folder `authorities`. A `\` at the end of a line means that the command goes on in the next line. Keep the `< /dev/null`: without it, a command can take the lines that you pasted after it for itself:

   ```
   docker compose run --rm --no-deps -T --entrypoint tar app \
     -czf - -C /var/lib/site-studio . < /dev/null > "$d/records.part" \
     && mv "$d/records.part" "$d/records.tar.gz"
   docker compose run --rm --no-deps -T --entrypoint tar web \
     -czf - -C /certificates-kept . < /dev/null > "$d/certificates.part" \
     && mv "$d/certificates.part" "$d/certificates.tar.gz"
   cp .env "$d/env-copy"
   cp -r authorities "$d/"
   ```

4. **Only with your own certificate files,** copy them too. The key file belongs to the web server's user, so reading it needs `sudo`:

   ```
   mkdir "$d/certificates"
   cp certificates/certificate.pem "$d/certificates/"
   sudo cat certificates/private-key.pem > "$d/certificates/private-key.pem"
   chmod 600 "$d/certificates/private-key.pem"
   ```

5. Check the copy:

   ```
   tar -tzf "$d/records.tar.gz"
   tar -tzf "$d/certificates.tar.gz"
   ```

   The first list must show `./installation.json` and files under `./do/`. The second command must end without an error. **If you see an error, "No such file", or a first list without those names, the copy failed. Do not go on without it:** not with an update, a change of the host name or a removal.

6. Start the server again:

   ```
   docker compose up -d
   ```

**To bring a copy back** onto a new server:

1. Do steps 1 and 2 of [Install](#install).
2. Put the folder of your copy in place of the name in the first line, and check the copy as in step 5 above:

   ```
   d=~/survey-copy/2027-01-31-093000
   tar -tzf "$d/records.tar.gz"
   tar -tzf "$d/certificates.tar.gz"
   ```

3. In place of steps 3 to 6 of Install, bring back your settings and the folder `authorities`:

   ```
   cp "$d/env-copy" .env
   chmod 600 .env
   cp -r "$d/authorities/." authorities/
   chmod 755 authorities
   ```

   If `authorities` holds a file that ends in `.pem`, also type `chmod 644 authorities/*.pem`.

4. **Only with your own certificate files,** do step 7 of Install. The paths of your own files are `"$d/certificates/certificate.pem"` and `"$d/certificates/private-key.pem"`.
5. Do not do step 8. Type these commands instead:

   ```
   docker compose build
   docker compose create
   docker compose run --rm --no-deps -T --entrypoint tar app \
     -xzf - -C /var/lib/site-studio < "$d/records.tar.gz"
   docker compose run --rm --no-deps -T --entrypoint tar web \
     -xzf - -C /certificates-kept < "$d/certificates.tar.gz"
   docker compose up -d
   ```

Do this only into an installation that has no records yet.

**It worked when** `docker compose ps` says `(healthy)` twice and you can sign in.

### Change the host name

Every record is kept. Your people sign in again at the new address. Old links no longer work.

1. Give the new name its DNS entry. With your own files, get a certificate for the new name.
2. Make a copy as under [Copy your data](#copy-your-data), but leave the server stopped: do not do its step 6. Do not go on without a copy that passed its check.

3. Find the present name of your installation's data:

   ```
   docker volume ls
   ```

   You see a line such as `site-survey-surveyexamplecom_records`. The part before `_records` is the **project name**.

4. Open `.env` with `nano .env`. Change the host name, and add two lines (if the line `COMPOSE_PROJECT_NAME` is there from an earlier change, leave it as it is). Here `survey.example.com` is the old name and `plans.example.com` the new one:

   ```
   SITE_HOST=plans.example.com
   SITE_HOST_BEFORE=survey.example.com
   COMPOSE_PROJECT_NAME=site-survey-surveyexamplecom
   ```

5. With your own files, copy the new pair into `certificates`, with the commands under **Renew your own certificate** in [Look after it](#look-after-it).
6. Start:

   ```
   docker compose up -d
   ```

   `docker compose logs app` says "The records of survey.example.com now belong to plans.example.com."

7. Open the new address and sign in. Then open **Administration**, **Settings**, set **Public address** to the new address, and select **Save**. Links in invitations and emails use it.
8. Remove the line `SITE_HOST_BEFORE` from `.env`, and run `docker compose up -d` once more. **Keep the line `COMPOSE_PROJECT_NAME` for good:** without it a new, empty installation starts.

### A second installation on the same server

Each installation is separate: its own records, its own people and its own set-up code.

1. Put a second copy of the source files in another folder. Take it from where you got the first one.

   If you copy the first installation's folder instead, open the copied `.env` and remove the lines `COMPOSE_PROJECT_NAME` and `SITE_HOST_BEFORE` before you start anything. With `COMPOSE_PROJECT_NAME` left in, the second folder takes over the first one's containers: its application says "These records belong to …", and the first installation is down. Its records are not changed. Remove the line, type `docker compose up -d` in the **first** installation's folder, and only then go on with the second. `cp` may say "Permission denied" for `certificates/private-key.pem`: that is right, as the second installation needs a certificate and key of its own.

2. Give it a host name of its own, with its own DNS entry. If the new name and the first one differ only in where their dots stand (`ab.example.com` and `a.bexample.com`), Docker takes them for one installation: choose another name, or, after step 3, add the line `COMPOSE_PROJECT_NAME=site-survey-second` to the second `.env`, and keep it for good. If you have already started the second one, add that line, type `docker compose up -d` in the **first** installation's folder, and then in the second's.
3. Do steps 1 to 3 of [Install](#install) in the second copy's folder. Step 3 makes its `.env`. Do not start anything yet.
4. Give it its own way in. Choose one:
   - **Other ports:** in the second `.env`, set `HTTP_PORT=8080` and `HTTPS_PORT=8443`. People type the port in the address, as in `https://plans.example.com:8443`. Let's Encrypt cannot be used on other ports: use your own certificate files (`CERTIFICATES=files`).
   - **An address of its own:** if the server has two IP addresses, set `LISTEN_ADDRESS` in **both** `.env` files, each to one of them. Then type `docker compose up -d` in the first installation's folder.
5. Go on with [Install](#install) from step 4, in the second copy's folder, with a deployment key of its own. The commands of this chapter act on the installation whose folder you are in.

**It worked when** `docker compose ps` says `(healthy)` twice in each of the two folders.

### Remove an installation

This deletes the installation and everything in it.

1. If you may want any of it later, make a copy as under [Copy your data](#copy-your-data). Do not go on without a copy that passed its check.
2. Go to the folder of the installation that you want to remove, and check that it is the right one:

   ```
   grep -E '^(SITE_HOST|COMPOSE_PROJECT_NAME)=' .env
   docker compose ps
   ```

   `SITE_HOST` must be the host name of the installation that you want to remove.

3. Remove it:

   ```
   docker compose down -v
   ```

   This deletes for good all accounts, projects, files and settings, and the certificates that the server got by itself.

4. Then delete your settings file, which holds the deployment key, and the key file of your own certificate, if you used one:

   ```
   rm -f .env certificates/private-key.pem
   ```

Copies that you made still hold the records and keys. Delete them when you no longer need them.

**It worked when** `docker volume ls` no longer shows a line that begins with this installation's project name: the `COMPOSE_PROJECT_NAME` of its `.env` if it had one, otherwise `site-survey-` and the host name without its dots.

### A mail server on your own network

**When:** your mail server has a private address, or a certificate from your organisation's own authority. The server otherwise connects to public addresses only.

1. Find the number that your mail server's name leads to, for example with `getent hosts mail.example.internal`.
2. Add a line to `.env`:

   ```
   PRIVATE_MAIL_SERVER=10.1.2.3
   ```

3. If your own authority issued the mail server's certificate, copy the authority's certificate to `authorities/mail-authority.pem`, then `chmod 755 authorities` and `chmod 644 authorities/mail-authority.pem`.
4. Run `docker compose up -d`. `docker compose logs app` says "PRIVATE_MAIL_SERVER is set …".
5. Set up the mail server in [Settings](05-projects-settings-and-activity.md), with the name its certificate holds, and send a test message.

The setting allows that one address and no other private one. It stays when you put a newer version on the server.

Other settings, among them IPv6 (off as delivered: do not make an AAAA record unless you turn it on) and your own certificate authority, are in the product's `README.md`, under "Your own server with Docker".

## When the only administrator is locked out

**When:** the only administrator has lost the password, or has lost both the phone and the recovery codes, and nobody else is an administrator. If there is another administrator, ask them instead: see [Help someone who cannot sign in](04-people.md#help-someone-who-cannot-sign-in).

This works only for an installation on Cloudflare. The person who runs the command must be signed in to the Cloudflare account that holds the installation.

1. Open a terminal in the `site-studio` folder. If you have not used this folder on this computer before, run `npm ci`. If you are not signed in to Cloudflare, run `npx wrangler login`.
2. Run this command with the administrator's email address, the Worker's name and the installation's address:

   ```
   npm run recover:cloudflare -- --email alex.morgan@example.com \
     --name my-site-survey --url https://survey.example.com
   ```

   A `\` at the end of a line means that the command goes on in the next line. In PowerShell, type the command on one line, without the `\`.

3. Copy the administrator recovery code it prints: six groups of four letters and digits. It works once, for one hour, and is shown only once.
4. Wait about a minute.
5. Open the installation's address followed by `/recover`. The page is headed **Recover administrator access**.

   ![The page for an administrator recovery code](images/recover.png)

6. Type the code in **Administrator recovery code** and select **Continue**.
7. Check the name and email address the page shows. Type a new password in **New password** and **New password again**, and select **Set password**. If the page says "This password is too easy to guess. Choose another.", type another password in both fields and select **Set password** again. The code still works. See [Passwords that are easy to guess](06-signing-in-and-your-account.md#passwords-that-are-easy-to-guess).
8. Select **Sign in** and sign in with the new password.
9. Set up two-step verification again when the page offers it.

**It worked when** the page is headed "Password changed". The old password no longer works, two-step verification is off, and the account is signed out everywhere.

| Message | What to do |
| --- | --- |
| "The secrets of the Worker … could not be listed, so no code was made. Nothing was changed. …" | Run `npm ci` and `npx wrangler login`, check the Worker's name, and try again. |
| "The Worker … could not be checked, or has no deployment key, so it is not a Site Survey Design installation. …" | Check the Worker's name and the Cloudflare account you are signed in to. |
| "Enter all 24 letters and digits of the administrator recovery code." | Part of the code is missing. Dashes and spaces do not matter. |
| "That administrator recovery code is not correct. Check it and try again. If you have just run the recovery command, wait a minute and use only the newest code." | Check for typing mistakes. If you just ran the command, wait a minute. Do not run it again, because that starts the wait over. |
| "No administrator recovery code is live for this installation…" | If you just ran the command, wait a minute. Otherwise the last code was used or has expired: run the command again. |
| "This installation is still taking up a new administrator recovery code. Try again in a minute." | Wait a minute. If it still says this after a few minutes, the clock of the computer that made the code may be wrong. Correct it and run the command again. |
| "This administrator recovery code has expired…" or "…has already been used…" | Run the command again for a new code. |
| "This administrator recovery code names an account that is not an active administrator of this installation…" | Run the command again with the email address of an administrator. |
| "This password is too easy to guess. Choose another." | The new password is one that attackers try first. Nothing was changed and the code still works. Type another password in both fields and select **Set password** again. See [Passwords that are easy to guess](06-signing-in-and-your-account.md#passwords-that-are-easy-to-guess). |
| "The installation did not answer, so your password may or may not have been changed. …" | Try to sign in with the new password. If that fails, run the command again for a new code. |
| "Too many attempts with an administrator recovery code…" | Wait for the time shown, or run the command again for a new code. |
