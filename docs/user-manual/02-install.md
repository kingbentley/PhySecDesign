# 2. Install on a server

This chapter is for the person who puts Site Survey Design on a server. You need to be comfortable with typing commands in a terminal. Everyone else can skip it.

There are two kinds of server:

| | Cloudflare | Your own server (self-hosted) |
| --- | --- | --- |
| Can people use it today? | Yes | **Not yet.** It starts, but its first set-up cannot be completed. See [Your own server](#your-own-server-self-hosted). |
| What you need | A Cloudflare account on the Workers Paid plan | A computer that runs the server program, and a web server in front that provides https |
| Way back in for a locked-out only administrator | Yes, a command | None yet |

> The commands in this chapter come from the product's own instructions and program files. The Cloudflare commands were not run while writing this manual.

## Before you start

You need:

- A computer with **Node.js 22.13 or later**.
- A copy of the Site Survey Design source files.
- For Cloudflare: an account on the **Workers Paid** plan, and permission to manage Workers in it.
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

**You cannot complete this kind of installation yet.** We started the server exactly as the product's instructions say. The set-up page opened, but it refused every set-up code with this message:

> "Set-up is not available yet: no set-up code has been issued for this installation. Deploy again to get one."

A self-hosted server is not given a set-up code, and there is no command yet that issues one. The ready-made package for your own server (a Docker image) does not exist yet either.

If you are evaluating the product, you can see how the server starts:

1. In the `site-studio` folder, run `npm ci` and then `npm run build`.
2. Make a deployment key and keep a copy of it:

   ```
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

3. Put the key in the variable `DEPLOYMENT_KEY`. In PowerShell, type `$env:DEPLOYMENT_KEY = Read-Host "Deployment key"`. On Linux, type `read -rs DEPLOYMENT_KEY && export DEPLOYMENT_KEY`. Then paste the key. Give the server the same key every time it starts.
4. Create an empty folder for its data, and start the server. Put the full path of your folder after `do-storage=`:

   ```
   npx workerd serve deploy/selfhost/config.capnp --directory-path do-storage=/var/lib/site-studio/do --directory-path assets=dist/client --socket-addr http=127.0.0.1:8787
   ```

5. Open `http://127.0.0.1:8787` on the same computer. You see **Set up this installation**. You cannot go further. Press Ctrl+C in the terminal to stop the server.

For planning, two things to know about a server of your own:

- A web server in front of it must provide https, and must wait at least 60 seconds for an answer, because sending an email can take up to 50 seconds.
- Email through a mail server on a private network, or one with a certificate from your organisation's own authority, needs an extra setting in `deploy/selfhost/config.capnp`. The product's `README.md`, under "Email through your own mail server", gives the steps.

## When the only administrator is locked out

**When:** the only administrator has lost the password, or has lost both the phone and the recovery codes, and nobody else is an administrator. If there is another administrator, ask them instead: see [Help someone who cannot sign in](04-people.md#help-someone-who-cannot-sign-in).

This works only for an installation on Cloudflare. The person who runs the command must be signed in to the Cloudflare account that holds the installation.

1. Open a terminal in the `site-studio` folder. If you have not used this folder on this computer before, run `npm ci`. If you are not signed in to Cloudflare, run `npx wrangler login`.
2. Run this command with the administrator's email address, the Worker's name and the installation's address:

   ```
   npm run recover:cloudflare -- --email alex.morgan@example.com --name my-site-survey --url https://survey.example.com
   ```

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
