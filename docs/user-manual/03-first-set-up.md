# 3. Set up the installation

**When:** once, straight after installing. The person who does this becomes the first administrator.

You need the installation's address and the set-up code:

- **Cloudflare:** from the end of the deployment.
- **Your own server:** from `docker compose logs app`, as in step 10 of [Install](02-install.md#install). Use the last code printed.

## Create the first administrator

1. Open the installation's address in a web browser. It must start with `https://`. The page is headed **Set up this installation**.

   ![The set-up page](images/setup.png)

2. Type the **Set-up code**. Capital letters, spaces and dashes do not matter.
3. In **Name of this installation**, type the name people will see when they sign in. This is usually your organisation's name.
4. Under **First administrator**, fill in **Your name** and **Email**. You sign in with this email address.
5. Choose a password of 12 to 128 characters that is not your email address. Type it in **Password** and again in **Password again**. A password that is easy to guess is refused: see [Passwords that are easy to guess](06-signing-in-and-your-account.md#passwords-that-are-easy-to-guess).
6. Select **Create administrator and finish**.

If you see "Remove the hidden characters from this name.", delete the name and type it by hand. Text copied from elsewhere can hold characters you cannot see.

**It worked when** the page is headed "Set-up is complete" and shows the installation's name and your email address. Select **Sign in** and use the email and password you just chose.

![Set-up is complete](images/setup-complete.png)

The set-up page now closes for good. Anyone who opens it again sees "Set-up is already complete".

## Do these three things next

1. **Turn on two-step verification for your own account.** Set-up does not offer it. Open the menu under your name, select **My account**, and follow [Turn on two-step verification](06-signing-in-and-your-account.md#turn-on-two-step-verification). Keep the recovery codes safe.
2. **Check the public address.** Open **Administration**, then **Settings**. If people reach the installation at another address than the one in **Public address**, change it before you invite anyone. See [Name the installation and set its address](05-projects-settings-and-activity.md#name-the-installation-and-set-its-address).
3. **Make a second administrator.** If you are the only one and lose your way in, only the person with the Cloudflare account can help you, and on your own server there is no way back in yet. See [Invite a person](04-people.md#invite-a-person).

## If set-up refuses

| Message | What it means and what to do |
| --- | --- |
| "Enter the set-up code that was printed when Site Survey Design was deployed or started. Letter case, spaces and dashes do not matter." | The code field is empty. |
| "That set-up code is not correct. Use the newest code that was printed, and check it for typing mistakes." | Look for typing mistakes. Each deployment and each start of your own server prints a new code: use the newest. |
| "A new set-up code was issued moments ago. Wait about a minute, then try again with the newest code." | The installation is still changing over. Wait a minute. |
| "Too many wrong set-up codes. Wait … before trying again, or deploy or start Site Survey Design again to get a new set-up code, which starts the count again." | Wait for the time shown, or get a new code and use it: on Cloudflare deploy again, on your own server type `docker compose restart app`. |
| "Set-up is not available yet: no set-up code has been issued for this installation. Deploy or start it again to get one." | On Cloudflare, run the deploy command again. On your own server, type `docker compose restart app` in the set-up folder (step 2 of [Install](02-install.md#install)). |
| "Set-up must be sent over HTTPS. Open this installation's https:// address and set up from there." | The address in the browser starts with `http://`. Type it again with `https://`. |
| "Set-up cannot be checked" and "The server did not say whether set-up is open. Check the connection and try again." | Straight after a deployment, wait a minute. Then select **Try again**. |
| "Use 12 to 128 characters." | The password is too short or too long. |
| "The password must not be the same as your email." | Choose another password. |
| "This password is too easy to guess. Choose another." | The password is one that attackers try first. This used up no attempt with the set-up code, and does not say whether the code is right. Type another password in **Password** and **Password again**, and select the button again. See [Passwords that are easy to guess](06-signing-in-and-your-account.md#passwords-that-are-easy-to-guess). |
| "The two passwords do not match." | Type both again. |
| "Set-up is already complete" and "This installation already has an administrator, so the set-up page is no longer available." | Someone has already finished set-up. It may have been your own earlier request, one that got no answer: then sign in with the email and password you sent. If it was not you or a colleague, tell the person who installed it at once. |
