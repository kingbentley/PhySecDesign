# 1. Quick start

Site Survey Design helps you plan the security equipment of a property. You put a floor drawing on a map, place cameras, readers and lights on it, check what the cameras can see, and print the result.

Your organisation runs its own copy, called an **installation**. People sign in to it with a web browser, on a computer or a phone. There is nothing to install on your own device.

> **Important: this version is for testing**
>
> The Projects page says so itself: "Testing only. This build does not save drawings: import them again after you reload the page. If you leave the page while it says Saving, Unsaved or Conflict, those edits are lost. Do not use it for real project data."
>
> In practice:
>
> - Each project has one design, kept on your installation. Its members see the same design, on any device, and see each other's changes within a few seconds.
> - Your changes are saved by themselves. The top of the page says whether they are **Saved**.
> - The floor drawings are not saved. After you reload the page, import each one again: it comes back where it was.
> - Some things are not available in a project yet: undo, saved versions, sharing for review, opening a project file, photos in notes, and costs.

## Which part is for you

| You are | You want to | Start with |
| --- | --- | --- |
| The installer | Put Site Survey Design on a server and create the first administrator | [Install on Cloudflare](02-install.md), then [Set up the installation](03-first-set-up.md) |
| An administrator | Invite people, give them projects, change settings, help people who are locked out | [People](04-people.md) |
| An everyday user | Sign in and design | The steps below, then [Signing in](06-signing-in-and-your-account.md) |

## Everyday user: from invitation to first design

1. Open the invitation link you were sent. The page is headed "Join" and the name of your installation.
2. Type a password of 12 to 128 characters in **Password**, and again in **Password again**. Select **Set password and sign in**. If the page says "This password is too easy to guess. Choose another.", type another one in both fields and select the button again: see [Passwords that are easy to guess](06-signing-in-and-your-account.md#passwords-that-are-easy-to-guess).
3. On **Protect your account**, select **Set up two-step verification** (recommended) and follow [these steps](06-signing-in-and-your-account.md#turn-on-two-step-verification), or select **Skip for now**.
4. If you are a member of one project, it opens at once. Otherwise select a project on the **Projects** page. If the page says "You have not been added to a project yet. Ask an administrator.", do that.
5. A new project has one building, "Building A", with its "Ground floor" and nothing on it. Select **Camera** in the toolbar at the bottom of the map, then select a place on the map. A new camera appears, with the area it can see. On a phone, the **Properties** panel opens over it: select **Properties** to see the map again.
6. Look at the top of the page: **Saved** means that the camera is on the installation. There is no Save button.

![The design workspace](images/workspace.png)

## Administrator: from set-up to first user

1. Sign in, open the menu under your name at the top right, and select **My account**. Turn on two-step verification for yourself first.
2. Open the menu again and select **Administration**, then **Settings**. Check the **Public address**, because invitation links start with it.
3. Select **Projects**, then **Create project**. Type a name and select **Create**.
4. Select **Users**, then **Invite a person**. Fill in the form, choose their projects, and select **Create invitation**.
5. Select **Copy link** and send the link to that person privately.

## How this manual is written

- **Bold** words are the exact words on the screen: buttons, fields and headings.
- "Quoted" words are messages the screen shows you. Three dots stand for words that change. Many messages start with "Not saved:" or "Not sent:". The tables often leave that part out.
- Pictures use made-up people and addresses. Links, codes and keys are hidden in them.
- On a phone some buttons are in a different place. The manual says so where it matters.
