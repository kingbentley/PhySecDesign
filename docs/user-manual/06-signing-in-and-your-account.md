# 6. Signing in and your account

This chapter is for everybody. It works the same on a computer and on a phone.

## Accept an invitation

**When:** an administrator sent you a link. You cannot create an account without one.

1. Open the link. The page is headed "Join" and the name of your installation. It shows who invited you, and your email address.

   ![An invitation on a phone](images/invitation-phone.png)

2. Correct your **Name** if you need to.
3. Choose a password of 12 to 128 characters that is not your email address. Type it in **Password** and in **Password again**. The page shows **Met** beside each rule you have satisfied.
4. Select **Set password and sign in**.
5. The page asks you to **Protect your account**. Select **Skip for now**, or select **Set up two-step verification**. For set-up, type your **Password** once more, select **Continue**, and go on with step 3 of [Turn on two-step verification](#turn-on-two-step-verification).

![The offer to protect your account](images/two-step-offer-phone.png)

**It worked when** you see your project, or the **Projects** page.

| Message | What it means and what to do |
| --- | --- |
| "Remove the hidden characters from this name." | Text copied from elsewhere can hold characters you cannot see. Delete the name and type it by hand. |
| "This invitation link no longer works." | It was used, replaced by a newer one, or has expired. If you used it yourself, sign in as usual. Otherwise ask an administrator for a new one. |
| "This invitation was cancelled and is no longer valid. Ask an administrator for a new one." | Ask an administrator. |
| "Too many attempts. Wait … before trying again." | Your network has opened invitation links very often in the last minute. Wait for the time shown, a minute at most, and try the same link again. |
| "Use 12 to 128 characters." | The password is too short or too long. Choose one of 12 to 128 characters. |
| "The two passwords do not match." | Type both again. |
| "This password is too easy to guess. Choose another." | The password is one that attackers try first. Your link still works. Type another password in both fields and select the button again. See [Passwords that are easy to guess](#passwords-that-are-easy-to-guess). |
| "The set-up could not be loaded. Check the connection and try again, or skip for now and turn it on later from My account." | This can appear under **Protect your account**. Check your connection and select **Try again**, or select **Skip for now**. |

## Sign in

1. Open your installation's address in a web browser.

   ![The sign-in page on a phone](images/sign-in-phone.png)

2. Type your **Email** and **Password**, and select **Sign in**.
3. If you use two-step verification, open your authenticator app. Type the 6 digits in **Code**, and select **Verify and sign in**.

**It worked when** you see your name at the top right. If you are in one project only, it opens at once. Otherwise you see the **Projects** page.

### If you do not have your phone

1. When the page asks for the code, select **Use a recovery code**.
2. Type one of the recovery codes you saved when you turned on two-step verification.

   ![Signing in with a recovery code](images/sign-in-recovery-code.png)

3. Select **Sign in with recovery code**.

Each recovery code works once. If you have none left either, ask an administrator to reset your two-step verification.

### If you cannot sign in

| Message | What it means and what to do |
| --- | --- |
| "That email and password do not match." | Check both. The message is the same if there is no account with that email address, or if it was deactivated. |
| "Too many attempts. Wait … before trying again." | After five wrong attempts in a row you must wait: one minute at first, then longer, up to 15 minutes. Trying during the wait does not help. |
| "That code does not match or was already used. Wait for the next code in your authenticator app and try again." | Use the newest code. If it keeps failing, check that your phone sets its clock automatically. |
| "That recovery code does not match, or it has already been used." | Try another of your codes. |
| "Sign-in could not be completed. Try again." or "Some of the details were not accepted. Check each field and try again.", with the right details | The page was open while Site Survey Design was updated. Reload the page, then sign in. |
| "This sign-in has expired. Sign in again with your email and password." | You waited more than five minutes, or began signing in again in another tab. Start again. |

## Reset a forgotten password

1. On the sign-in page, select **Forgot password**.
2. What happens next depends on your installation:
   - You see "Ask an administrator for a reset link." Email is off. Ask an administrator, who sends you a link that works for 24 hours.
   - You see **Reset your password**. Type your **Email** and select **Send reset link**. If the address has an account, a message arrives with a link that works for 1 hour. If nothing arrives in a few minutes, look in your spam folder or ask an administrator.
3. Open the link. The page is headed **Set a new password**.

   ![Setting a new password from a reset link](images/reset-link-phone.png)

4. Type the new password twice, and select **Set password**. If the page says "This password is too easy to guess. Choose another.", your link still works: type another password in both fields and select **Set password** again. See [Passwords that are easy to guess](#passwords-that-are-easy-to-guess).
5. Select **Sign in**, and use the new password.

**It worked when** the page says "Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password."

If you had two-step verification on, it stays on: you still need your authenticator app or a recovery code. If it was off, the page offers it when you sign in. Set it up, or select **Skip for now**.

If the page says "This reset link no longer works.", the link was already used or has expired. Ask for a new one. If it says "Too many attempts.", wait for the time shown, a minute at most, and try the same link again.

## Passwords that are easy to guess

Site Survey Design refuses a new password that attackers try first:

- a very common password, such as `passwordpassword`;
- one character repeated, such as `aaaaaaaaaaaa`;
- a simple run of digits or letters, such as `123456789012` or `abcdefghijkl`.

Capital and small letters make no difference. This applies wherever a password is set: when the installation is set up, when you accept an invitation, when you change your password, with a reset link, and with an administrator recovery code.

The page then says "This password is too easy to guess. Choose another." below the new password. This attempt changes nothing, and what you typed stays. Type another password in both fields and select the button again. A few words that do not belong together make a good one.

A password that you already use keeps working, even if it is easy to guess.

## Turn on two-step verification

With two-step verification, someone who learns your password still cannot sign in without your phone. You need an authenticator app: an app on your phone that shows a new 6-digit code every 30 seconds.

1. Open the menu under your name and select **My account**.
2. Select **Turn on two-step verification**. Type your **Password** and select **Continue**.
3. In your authenticator app, add an account and scan the square code on the screen.

   ![Scanning the code](images/two-step-scan.png)

   If you are on the phone that has the app, you cannot scan your own screen. Select **Copy key** and paste the key into the app instead. Choose a time-based key if the app asks.

4. Type the 6 digits the app shows in **Code from the app**, and select **Turn on**.
5. The page shows 10 recovery codes. Select **Copy codes** or **Download codes**, and keep them somewhere safe that is not your phone, such as a password manager. **They are shown only now.**

   ![Recovery codes, hidden in this picture](images/two-step-recovery-codes.png)

6. Select **I have saved my codes**. If you came from an invitation or a new password, the button is called **Continue to Site Survey Design**.

**It worked when** **My account** shows **On** beside "Two-step verification:" and "Recovery codes left: 10 of 10".

| Message | What it means and what to do |
| --- | --- |
| "That password is not correct." | Type the password you sign in with. |
| "That code does not match. Check that the app shows this installation and try the newest code." | You may be looking at another account in the app. Wait for a new code and try again. |
| "This set-up has expired or was replaced. Start again." | You have 10 minutes to finish. Start again, and delete the unused entry from the app. |
| "Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator." | The installation is not finished. Tell an administrator. |

### If the page says that you must

If you see "An administrator requires two-step verification for your account. Set it up to continue.", you cannot do anything else until you have finished the steps above.

![An administrator requires two-step verification](images/two-step-required-phone.png)

### Make fresh recovery codes, or turn it off

Both are in **My account**.

- **Make fresh recovery codes** asks for your password and for a code from your authenticator app. Select **Make fresh codes** to get 10 new codes. The old ones stop working. If another tab still shows old codes, it says "These recovery codes no longer work." Do this when you have few left, or if someone may have seen them.
- **Turn off two-step verification** asks for your password. It is refused if an administrator requires it for your account.

To move to a new phone, turn two-step verification off, then on again with the new phone. If an administrator requires it, ask them to reset it for you.

## Change your name or password

1. Open the menu under your name and select **My account**.

   ![My account on a phone](images/my-account-phone.png)

2. To change your name, edit **Name** and select **Save name**. You see "Name saved." If you see "Remove the hidden characters from this name.", delete the name and type it by hand.
3. To change your password, fill in **Current password**, **New password** and **New password again**. Select **Change password**. If the page says "This password is too easy to guess. Choose another.", this attempt changed nothing, and you stay signed in: type another one in **New password** and **New password again**, and select **Change password** again. See [Passwords that are easy to guess](#passwords-that-are-easy-to-guess). If the page also says "The change may have been made. If your current password no longer works, sign in with the new one.", an earlier try got no clear answer and may have changed your password.

**It worked when** you see "Password changed." You stay signed in here, and are signed out on every other device.

Only an administrator can change your email address.

## See where you are signed in

**Where you're signed in**, at the end of **My account**, lists each device with the time it was last used and its network address. The place shown is worked out from that address and can be wrong.

If you do not recognise a device, select **Sign out everywhere else**, then change your password. The page says how many sessions it ended, or "No other session was signed in."

## Sign out

Open the menu under your name and select **Sign out**. Always do this on a shared computer.

If something would be lost, the page first asks "Sign out and lose what is not saved?" It says how many edits of the project may not be saved, whether you have something unfinished, and how many edits are [kept in this browser](#edits-kept-in-this-browser). Select **Cancel** to stay signed in, and save or copy your work. Select **Sign out** to go on: all of that is removed, and the kept edits of your account are removed from this browser.

You are also signed out after a time without use, normally one day, and after 30 days in any case. If this happens while you are working, you see "Your session has ended. Sign in again to carry on. What you were doing is kept on this page." Sign in on that page with the same account to go on where you were. The same happens to a page with unsaved or unfinished work when you sign out in another tab. Keep the page open: closing it loses the work.

![Your session has ended](images/session-ended.png)

## If someone else signs in in the same browser

A page shows and sends your unsaved edits only for your own account. If another account signs in, on the page or in another tab, your unsaved edits of the project are first kept in this browser for you. The page then loads again for the other person, without them.

What you had not finished, such as a shape you were drawing, a changed note or a typed name, is not kept. A value you were still typing is kept with your edits if it is valid. Otherwise only its text is kept: you can copy it, but not put it back.

Sometimes the edits cannot be kept: the browser's storage is full or blocked, or you had signed out in this browser. The page then stays covered and shows none of them. It says "This page still holds edits of the account that was signed in here before. They are not kept in this browser." Sign in there with the first account to get them back. The person at the computer can instead select **Discard them and go on**, which loses them for good.

## Edits kept in this browser

Sign in again with your own account, in the same browser on the same computer. The project's page and the **Projects** page say, for example, "2 edits you made here may not be saved. They are kept in this browser until …" The **Projects** page names the project, or says that it is one you cannot open. The page **Project not found**, at the address of such a project, offers them too. Nothing is sent by itself. Select **Show them** to see the window **Edits that may not be saved**, with each edit's values and reason.

| Button | What it does |
| --- | --- |
| **Copy**, **Copy all** | Copies one edit, or all of them, as text. **Copy all** appears when there are two or more. |
| **Put back** | Saves the edits, as if you had just made them. Where the item was changed since, it puts your edit on the page as a **Conflict** and sends nothing of it. Only on the project's own page, and only if you may edit it. |
| **Discard** | Removes them, after you confirm "Discard these edits? They cannot be brought back." |

**Put back** never writes over a newer change. Where someone changed the item since, your edit becomes a **Conflict** on the page: select **Compare** and choose what to keep, as described under [When you both changed the same item](07-designing.md#when-you-both-changed-the-same-item). The list says "not saved: this was changed since your edit.", or that the edit may have been saved. A kept edit often does not say what a value was before you changed it: then nothing is chosen for you. Changes that others made before you pressed **Put back** are not listed in the window as theirs: your page shows them as saved.

An edit stays in the window, to be copied, when it cannot be put back:

- someone deleted the item since: "not saved: this was deleted since." It can be copied or discarded, and not added again from there.
- its floor or building was deleted since: "not put back: its floor was deleted." (or "its building"). It can be copied or discarded, and not added again from there.
- you are working on that item on the page, or it has an edit of it that is not saved: "not put back: this page has another edit of it." Finish, then select **Put back** again.
- someone changed it, and the page cannot compare it yet: "not saved: this was changed since." Wait a few seconds, then select **Put back** again.
- a later kept edit of it was saved;
- what it belongs to is no longer in the project, or the project holds no more buildings or floors;
- it is only a typed text, or a deletion that was refused: these can only be copied.
- its values no longer make an item together with what is saved.

A line that begins "not put back:" gives the reason. While the window is open, these reasons are brought up to date as others save. If a line says that the page is older than the edit, wait a few seconds and select **Put back** again. If it still says so, reload the page. Where the project already has an edit as you made it, the page says "… was saved after all." and takes it off the list. If another tab has already put them back, you see "Nothing is left to put back."

The edits are only in this browser, not on your installation, so another computer or browser cannot show them. They go after 7 days, when you sign out, or when the browser's stored data is cleared. Until then someone who uses this computer and knows how to look into the browser's storage could read them, so **Put back** or **Discard** them soon.
