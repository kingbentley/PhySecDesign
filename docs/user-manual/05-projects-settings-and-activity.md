# 5. Projects, settings and activity

This chapter is for administrators. Open **Administration** from the menu under your name. If you stop being an administrator while it is open, the page says so and nothing on it can be changed, as [People](04-people.md#open-administration) describes.

## Create a project

1. In **Administration**, select **Projects**, then **Create project**. The same button is on the **Projects** page.
2. Type a **Project name** of up to 120 characters. Two projects can have the same name.
3. Select **Create**.

**It worked when** you see "Project created." and the project is in the list.

There is no button yet to rename or delete a project, so check the name before you create it.

One account can create up to 200 projects in an hour. After that you see "You have created many projects in a short time." and how long to wait. The name you typed stays in the form.

> Each project has one design, kept on your installation and shared by its members. This is a test version, which does not save floor drawings: do not use it for real project data.

## Choose who can open a project

Administrators can open every project. A standard user can open only the projects they are a member of.

1. In **Administration**, select **Projects**, then the project's name.

   ![The members of a project](images/project-members.png)

2. Under **Add a member**, choose a **Person** and a **Role**: **Editor** or **Viewer**.
3. Select **Add**.

**It worked when** you see the person's name and "was added as an Editor." or "was added as a Viewer."

- To change a role, select **Make Viewer** or **Make Editor** beside the person.
- To take someone out, select **Remove** beside them, then **Remove** again to confirm. A standard user can no longer open the project. An administrator still can.

An **Editor** can add, rename and delete buildings and floors: see [Delete a floor or a building](07-designing.md#delete-a-floor-or-a-building). So can an agent whose access token may change the project.

A **Viewer** opens the project with **View only** at the top and can change nothing in it. A Viewer is told that something was changed, and not by whom ("someone else"), unless it was by themselves. An **Editor**'s changes are saved for everyone. A change of role, or a removal, reaches a page that is open within a few seconds.

| Message | What it means and what to do |
| --- | --- |
| "Choose a person." | Pick someone from the list first. |
| "Everyone who can be added is already a member." | Invite the person first: see [Invite a person](04-people.md#invite-a-person). |
| "This person is already a member of this project. Nothing was changed." | Another administrator added them a moment ago. |
| "This person's access to the project was changed or removed by someone else. Nothing was changed. Read the members again." | Select **Read again**, check, and try once more. |
| "Administrators are not marked, because the people could not be loaded." | The members are shown, but not which of them are administrators, who can open every project. Select **Try again** under **Add a member**. |

## Name the installation and set its address

1. In **Administration**, select **Settings**. Each group on this page is saved separately.

   ![The Installation group in Settings](images/settings-installation.png)

2. Change the **Installation name**. People see it on the sign-in page.
3. Check the **Public address**. This is the address people use to reach the installation. Invitation and reset links start with it.
4. Select **Save**.

**It worked when** you see "Saved." and what changed. "Nothing changed." means the values were the same as before.

If you see "Enter an address such as https://survey.example.com, with no path. It must start with https://, except for localhost.", start the address with `https://` and remove everything after the host name.

If you see "Remove the hidden characters from this name.", delete the name and type it by hand.

Links you copied before the change keep the old address.

## Change how people sign in

In **Settings**, find **Sign-in**, make your changes, and select **Save**.

![The Sign-in group in Settings](images/settings-sign-in.png)

| Setting | What it does |
| --- | --- |
| **Sign out after this long without use** | From 15 minutes to 30 days. At first it is 1 day. It applies to everyone at once. |
| **Invitations last** | From 1 to 30 days. At first it is 7. It applies to new invitations. |
| **Require two-step verification** | Everyone who does not have it must set it up before they can do anything else. |
| **Standard users may create projects** | Adds **Create project** to their Projects page. A standard user who creates a project becomes its Editor. Only administrators can add members. |

Before you require two-step verification, turn it on for your own account. Otherwise you see "Turn on two-step verification for your own account in My account first. Nothing was changed." Tell people beforehand, because they need an authenticator app on their phone.

## Set up email

**When:** you want Site Survey Design to send invitations, and to let people reset a forgotten password themselves. Email is off at first, and everything else works without it.

You need:

- An account with **Resend** or **Postmark**, or a mail server of your own that accepts a user name and password (**SMTP server**).
- An email address to send from, which the service or server accepts.
- A public address that starts with `https://`.

### With Resend or Postmark

1. In **Settings**, find **Email**. In **Email service**, choose **Resend** or **Postmark**.
2. Fill in the **Sender address**, and paste the key from your email service in **Service key**.

   ![Email settings with a service chosen](images/settings-email-filled.png)

3. Select **Save**. You see "Email is not in use yet. Send a test message to start using it."
4. Select **Send a test message**. The message goes to your own email address.
5. Check that it arrived.

**It worked when** the group says "Email is working." and the message is in your mailbox.

![Email is working](images/settings-email-working.png)

### With your own mail server

1. In **Email service**, choose **SMTP server**.

   ![Email settings for a mail server](images/settings-email-smtp.png)

2. In **Mail server**, type the server's name exactly as its certificate gives it, such as `mail.example.com`.
3. In **Encryption**, choose **From the start (usually port 465)** or **STARTTLS (usually port 587)**. Check the **Port**.
4. Fill in **User name**, **Password** and **Sender address**.
5. Select **Save**, then **Send a test message**, and check that it arrived.

An installation on Cloudflare cannot use a mail server on a private network, or port 25.

### Good to know about email

- After you change a mail setting, send a new test message. Email is not used until one has been accepted.
- The key or password is never shown again in full. Leave the field empty to keep the saved one. You must type it again if you change the email service, or the mail server's name, port or user name.
- Whoever runs the email service can read the messages, including reset links. Choose one you trust.
- An installation sends at most 100 messages an hour.

### Turn email off

1. In **Email service**, choose **Off** and select **Save**.
2. Under "Turn off email?", select **Turn off email**. The key or password and the sender address are deleted.

### When a test message fails

| Message | What to do |
| --- | --- |
| "Email needs a public address that starts with https://. Change the public address first. Nothing was changed." | Correct the **Public address** in the **Installation** group. |
| "Not sent: the service refused the message …" | Read what "The service said". Most often the key is wrong, or the service has not approved the sender address. |
| "Not sent: the mail server could not be reached. Check its name and port." | Correct **Mail server** and **Port**. |
| "…the server did not answer as a mail server…", or a message with "within" and a number of seconds | Check **Mail server**, **Port** and **Encryption**. |
| "Not sent: the mail server refused the message …" | Read what "The server said". Most often this user may not send from the **Sender address**. |
| "…the mail server refused the sign-in …" or "…the mail server does not accept a user name and password…" | Ask the person who runs the mail server. |
| "…the mail server refused the user name or password (535)…" | Type both again. |
| "…the secure connection to the mail server failed…" or "…closed while the secure connection was being set up…" | The name must match the server's certificate. Also try the other **Encryption** choice with its usual port. |
| "…the mail server does not offer a secure connection…" | The server must support encryption. Site Survey Design never sends a password without it. |
| "Enter the password for this server and user name." or "Enter the key for this service." | You changed the server, port, user name or service. Type the password or key again. |
| "Email has stopped: the mail server refused the sign-in…" | The password was probably changed on the mail server. Enter the new one, save, and send a test message. |
| "Not known whether the message was sent …" | Look in your mailbox before you try again. |
| "This installation has sent as many messages as it may in an hour. Try again later." | Wait an hour. You can still copy links. |
| "…this installation's deployment key is missing or does not match…" | Ask the person who installed Site Survey Design. |

## Save a Google Maps key

**When:** your members should be able to use Google's street and satellite maps. The other maps need no key.

With a key saved, every person who is signed in can choose **Google Maps** on a project's map, without typing anything. Their browser receives the key, because Google's map cannot be drawn without it. So **anyone who can sign in can read the key and copy it**. What protects it is the restriction you set at Google, not the installation.

1. At Google, make an API key for the Maps JavaScript API: follow Google's page [Get an API key](https://developers.google.com/maps/documentation/javascript/get-api-key). Google may charge for use; read its terms and prices first.
2. Restrict the key before you use it, as Google's page [API security best practices](https://developers.google.com/maps/api-security-best-practices) describes:
   - to your installation's **public address** (a website restriction), so that other websites cannot use it;
   - to the **Maps JavaScript API** alone, so that it opens no other service of Google.
3. Set a limit on the number of requests, so that a copied key cannot run up costs without end. A program that is not a browser can pretend to be your website.
4. In **Settings**, in the **Maps** group, paste the key in **Google Maps key** and select **Save key**. The key is stored encrypted. The page shows only its last four characters, who saved it and when.
5. Open a project, select the map's name, and choose **Google Maps**.

**It worked when** Google's map is under the design. If the page says that Google refused the key, check the restrictions and the account at Google.

**To replace it:** paste the new key and select **Replace key**. A page that already shows Google's map keeps the old key until its map is changed or it is reloaded.

**To end it:**

1. Select **Remove key**, and confirm. Members are no longer offered Google Maps.
2. **Delete the key in Google Cloud too.** Removing it here does not end it at Google, and neither does signing someone out or deactivating their account. Whoever copied it can use it until Google no longer accepts it.

**If someone typed a key in an earlier test version:** the map once had a window that asked each person for a key. A browser's password manager may have kept it. The page cannot reach it: delete it in the browser's list of saved passwords, under your installation's address.

## See what happened

**When:** you want to know who signed in, who changed something, or whether someone is guessing passwords.

1. In **Administration**, select **Activity**. The newest entries come first.

   ![The activity log](images/activity.png)

2. To narrow the list, choose a **Person** or a **Kind**, or fill in **From** and **To**. Then select **Apply filters**. **Clear filters** shows everything again.
3. To go further back, select **Show older entries**.
4. To keep a copy, select **Export CSV**. A spreadsheet file with the entries that match the filters you applied is saved on your device. Its times are in UTC, so they can differ from the page. The page says how many were exported.

Entries cannot be changed or removed. Passwords, codes and links are never written in the log.

To look for password guessing, choose **Failed sign-ins** under **Kind**. The **Who** column shows the network address the attempts came from. The **Detail** column shows how many there were, why they failed, and which accounts were tried.

"second step not completed after a correct password" means that someone entered the right password of an account with two-step verification, but did not sign in: no code was entered in time, or the attempt ended first. Starting a sign-in again before entering the code leaves one too. The entry is made when the attempt ends, which can be up to about 5 minutes after the password was entered. It is counted besides any wrong codes of the same attempt. If the person did not try to sign in, someone else knows their password: [issue them a reset link](04-people.md#issue-a-reset-link).

If you see '"To" must be on or after "From".', correct the dates.
