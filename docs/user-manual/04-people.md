# 4. People

This chapter is for administrators. It covers inviting people, changing their details, and helping those who cannot sign in.

There are two installation roles:

| Role | Can do |
| --- | --- |
| **Administrator** | Open every project, manage every person, change settings, and read the activity log |
| **Standard user** | Open the projects they are a member of |

## Open Administration

1. Open the menu under your name at the top right.
2. Select **Administration**. It opens on **Users**. The other parts are **Projects**, **Settings** and **Activity**.

   ![The menu under your name, for an administrator](images/account-menu.png)

Only administrators see **Administration** in the menu. Anyone else who opens its address sees "Only an administrator can open Administration."

If you stop being an administrator while the page is open, a note under the heading says "You are no longer an administrator." Nothing on the page can be changed then, but you can still copy text from the fields; **Go to Projects** takes you on. If the role is given back first, the note goes and you can carry on. Where nothing was entered, the section may instead be replaced by "Only an administrator can open Administration."

![The list of people](images/users-list.png)

On a small screen, scroll the table sideways to see every column.

## Invite a person

**When:** someone needs an account. People cannot create accounts themselves.

1. In **Administration**, select **Users**, then **Invite a person**.
2. Type their **Email** and **Name**.
3. Under **Role**, choose **Standard user** or **Administrator**.
4. Under **Projects (optional)**, choose **Editor** or **Viewer** beside each project they should have. Leave the others on **Not added**. You can also do this later.
5. Select **Create invitation**.

   ![An invitation ready to send](images/invite-filled.png)

6. Pass the link on:
   - Select **Copy link** and send it to the person privately. Anyone who has the link can create this account.
   - Or select **Email it**, if this button is there. It appears only when [email is working](05-projects-settings-and-activity.md#set-up-email). The page says "Sent to" and their address. You can still copy the link.
7. Select **Invite another person**, or **Close**.

![The invitation link](images/invite-link.png)

**It worked when** the person appears in the list with the state "Invited, expires" and a date. When they have used the link, the state changes to **Active**.

The link works once, and lasts 7 days unless you changed this in [Settings](05-projects-settings-and-activity.md#change-how-people-sign-in). If you did not copy the link, invite the same person again. The new invitation replaces the old one. Fill in the whole form again, with the role and projects: nothing is carried over.

**If you close the panel before the invitation is ready,** a note appears under the **Administration** heading when the server answers, or when the page stops waiting:

- "The invitation for … was created, but the invite panel was closed before its link could be shown." Select **Show the link**. The link is shown once, as before.
- "The invitation for … may have been created: the invite panel was closed before the outcome was known. …" Its link cannot be shown. Look in **Unused links**, under **Users**: if the invitation is there, cancel it and invite the person again.
- "A later invitation for … may have been created: …" You see this when the page also had the link of an earlier invitation to the same person. Its link cannot be shown. If it was made, the earlier link no longer works. The invitation in **Unused links** may be either one, so to be sure of a working link, invite the person again and send the new link.
- "The invitation for … is no longer waiting: it was accepted, cancelled or replaced. Its link would not work." You see this after **Show the link**, in place of the first note.

Select **Dismiss** to remove a note. The notes are not saved: if you reload the page or follow a link that loads a new one, they are gone, and **Unused links** still lists the invitation if it was made.

With the panel open, a lost connection or a server fault can leave the page not knowing whether the invitation was made. It then says "The invitation may have been made, but its link cannot be shown. Make a new one."

| Message | What it means and what to do |
| --- | --- |
| "That email already has an account." | Look for the person in the list. They may only need a reset link. |
| "That email belongs to a deactivated account. Reactivate it in Users instead." | See [Stop someone's access, or restore it](#stop-someones-access-or-restore-it). |
| "Enter an email address, such as name@example.com, of at most 254 characters." | Correct the email address. |
| "Enter the person's name, 1 to 80 characters." | Fill in the name. |
| "Remove the hidden characters from this name." | Text copied from elsewhere can hold characters you cannot see. Delete the name and type it by hand. |
| "Not saved: one of the chosen projects is no longer on this installation. The list was read again." | Check your choices and select **Create invitation** again. |
| "This list of projects may not be complete. The ones chosen here will be added." | The list of projects may be incomplete. Projects you chose are still added. To add another, do it later. |
| "Select the link and copy it." | Your browser did not allow **Copy link**. The link is already selected: press Ctrl+C (Cmd+C on a Mac). |
| "2,000 invitations are waiting to be accepted, the most there can be. …" | Cancel some under **Unused links**, or wait until people accept them or they expire. Expired and cancelled invitations do not count. |
| "Not sent: …" after **Email it** | The invitation exists, but the email did not go. Copy the link instead. |
| "Not known whether it was sent: …" | Copy the link to be sure. |

## Cancel an invitation or reset link

**When:** you sent a link to the wrong person, or it is no longer needed.

1. In **Users**, scroll down to **Unused links**.
2. Select **Cancel** beside the link.

![Unused links below the list of people](images/users-unused-links.png)

One person can have two reset links waiting for a short time, or when it is not known whether an email was sent: for example one you issued and one they asked for with **Forgot password**. A link you issue stops all earlier ones. The **Issued by** and **Expires** columns tell them apart.

**It worked when** the page says "Cancelled. The link no longer works." If it says "This link was already used, cancelled or replaced, or it expired. Nothing was changed.", there was nothing left to cancel. If the wrong person may have used it, check the list of people.

## Change a person's details or role

1. In **Users**, select the person's name. The name of someone who has not used their invitation yet cannot be selected. To correct their name or role, invite the same address again. To correct the address, cancel the invitation and send a new one.

   ![One person's details](images/user-details.png)

2. Make the change:
   - **Name:** change it and select **Save name**.
   - **Email:** change it, select **Change email**, and confirm. Their sessions end, and from now on they sign in with the new address.
   - **Installation role:** select **Change role** and confirm with **Make administrator** or **Make standard user**.

**It worked when** you see "Name saved.", "Email changed. Their sessions have ended." or "Role changed." On your own account the page says "Your sessions have ended.", and you sign in again with the new address.

An administrator who becomes a standard user keeps only the projects they are a member of. Invitations and reset links they sent stop working.

| Message | What it means and what to do |
| --- | --- |
| "This is the only active administrator. Make another person an administrator first." | You see this under **Change role** and **Deactivate**, which cannot be selected. An installation must always have an administrator. Make someone else an administrator first. |
| "Checking whether this is the only active administrator…" | **Change role** and **Deactivate** cannot be selected yet. Wait a moment. |
| "Whether this is the only active administrator could not be checked." | **Change role** and **Deactivate** cannot be selected until the check succeeds. Select **Try again** beside them. |
| "Enter the person's name, 1 to 80 characters.", or "Enter an email address, such as name@example.com…" | The name is empty or too long, or the email address is not complete. Nothing was sent. Correct it and try again. |
| "Remove the hidden characters from this name." | Delete the name and type it by hand. |
| "That is already their email. Nothing was sent.", or "your email" on your own account | The address is the same as before. |
| "Another account already uses that email. Nothing was changed." | Use another address. |
| "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed." | Cancel it under **Unused links**, then try again. |
| "This person's account was changed since this page read it. Nothing was changed. Read it again." | Another administrator was working on the same person. Select **Read again**, check, and try once more. |

## Help someone who cannot sign in

First find out what they have lost.

| They have lost | What to do |
| --- | --- |
| Their password | [Issue a reset link](#issue-a-reset-link). If email is working, they can use **Forgot password** themselves. |
| Their phone, but they have a recovery code | Nothing. They choose **Use a recovery code** when they sign in. |
| Their phone and their recovery codes | [Reset their two-step verification](#reset-or-require-two-step-verification). |
| Everything | Do both. |

Make sure you are talking to the right person before you help. Someone who pretends to be a colleague could ask you for the same thing.

### Issue a reset link

1. Open the person's details and find **Password**.
2. Select **Issue a reset link**.
3. Select **Copy link** and send it to them privately. The link is not shown again.

![A new reset link](images/user-reset-link.png)

The link works once, for 24 hours. Their current password keeps working until they use it. If you issue another link, the earlier one stops working.

While a link is waiting, the page says "A reset link is waiting" with its expiry and a **Cancel** button. Its address cannot be shown again: if nobody has it, issue a new one.

If the connection is lost while the link is being made, the page says "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more." It then reads the person again. If it finds a new link under your name, it says instead "A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one."

If the server itself cannot tell whether it made the link, the page says "The reset link may have been made, but it cannot be shown. Issue a new one." It then reads the person again. If it finds a new link under your name, this message too changes to "A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one."

Changing the person's email, making them an administrator or deactivating them also cancels the link. Make those changes first, then issue the link.

You cannot do this for your own account. Change your password in **My account** instead.

If email is working, Site Survey Design tells the person by email that you issued a link. The message does not contain the link.

### Reset or require two-step verification

1. Open the person's details and find **Two-step verification**.
2. To let someone in who has lost their phone and codes, select **Reset two-step verification** and confirm. The button is there only if they have it turned on. They then sign in with their password alone, and are offered set-up again. If two-step verification is required for them, they must set it up again before they can do anything else.

   Resetting does not sign them out. If their phone was stolen, also use [Sign out everywhere](#sign-someone-out-everywhere).

3. To make two-step verification compulsory for one person, select **Require two-step verification**, then **Require**. If they do not have it yet, they must set it up before they can do anything else. To undo this, select **Remove the requirement**. If the page says "Required for everyone in Settings.", they still need it until that setting is turned off.

To make it compulsory for everybody, use [Settings](05-projects-settings-and-activity.md#change-how-people-sign-in).

## Sign someone out everywhere

**When:** they lost a device, or left a shared computer signed in.

1. Open the person's details and find **Sessions**.
2. Select **Sign out everywhere**, then confirm.

**It worked when** you see "Signed out everywhere." Their password and two-step verification stay the same. If somebody else may know the password, issue a reset link too.

## Stop someone's access, or restore it

**When:** someone leaves the organisation, or comes back. Accounts are not deleted. The person's name stays on what they did.

1. Open the person's details and find **Account**.
2. Select **Deactivate**, then confirm.

![Deactivating a person](images/user-deactivate.png)

They are signed out at once and cannot sign in. Links they sent to others stop working.

To restore the account, open the person again and select **Reactivate**. There is no question to confirm. You see "Reactivated. They can sign in with their password."

If the deactivated person tries to sign in, they see the same message as for a wrong password.
