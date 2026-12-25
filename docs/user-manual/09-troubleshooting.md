# 9. Troubleshooting

Find what you see on the screen. Many messages end with "Nothing was changed." This means it is safe to try again.

The chapters explain the messages of each task: [installing and recovery](02-install.md), [set-up](03-first-set-up.md), [people](04-people.md), [settings and email](05-projects-settings-and-activity.md), [signing in](06-signing-in-and-your-account.md), [designing](07-designing.md). This chapter has the ones that can appear anywhere, and the questions people ask most.

## Messages that can appear anywhere

| Message | What it means | What to do |
| --- | --- | --- |
| "The server could not be reached. Check the connection and try again." | Your device has no connection to the installation. | Check your internet connection. If other sites work, tell an administrator. |
| "… could not be loaded. Check the connection and try again." | Part of the page did not arrive. | Select **Try again**. |
| "Site Survey Design is busy. Try again in a moment." or "Site Survey Design is busy. Try again shortly." | Many people are signing in at once. | Wait a few seconds. |
| "Site Survey Design is updating. Try again in a moment." or "Site Survey Design is updating, try again shortly." | A new version is being put in place. | Wait a minute. |
| "Something went wrong on the server. Try again." | An unexpected fault. | Try again. If it stays, tell an administrator what you were doing and when. |
| "Your session has ended" | You were signed out, by time or by an administrator. | Sign in again on the same page. |
| "Not saved: access changed." or "Your access does not allow this, or it has changed. Nothing was changed." | An administrator changed what you may do. | Ask an administrator. |
| "Not saved: there was no answer from the server. …" | The change may or may not have been made. | Look at the page again before you repeat it. |
| "Not saved: these settings were changed by someone else since you opened them." | Another administrator saved first. | Select **Reload**, check, and make your change again. |
| "Not known whether this was saved: there was no answer. Reload to check before saving again." | A setting may or may not have been saved. | Select **Reload** and look at the setting. |
| "This page was showing a different account from the one now signed in. Nothing was changed." | Someone else signed in, in another tab of this browser. | Reload the page and check the name at the top right. |
| "…must be sent over HTTPS…" or "This address must be reached over HTTPS: use https:// instead of http://." | The address starts with `http://`. | Type it with `https://`. |

## Messages for the person who runs the server

| Message | What it means | What to do |
| --- | --- | --- |
| "Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator." | The deployment key was never supplied. Until it is, you cannot reset two-step verification for someone who is required to use it: remove the requirement first. | On Cloudflare, run the deploy command again and read what it says about the key. |
| "Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. …" | The key was changed. Recovery codes still work. Until the key is right, you cannot reset two-step verification for someone who is required to use it: remove the requirement first. | Deploy again with the original key: see [Supply an existing deployment key](02-install.md#supply-an-existing-deployment-key). |
| "This installation holds data from a newer release of Site Survey Design than the one running here. …" | An older version was put over a newer one. | Deploy the newer version again. |
| "An update of this installation was not completed, so sign-in cannot run. …" | The last update stopped half way. | Deploy the newest version again. |

## My design has gone

Your design is kept in one browser on one device. It is missing if:

- you are using another browser, another device or a private window;
- someone else signed in on the same browser since you last worked, which erases it;
- the browser's site data was cleared.

If you exported a backup, [open it](08-survey-revisions-and-reports.md#save-a-backup-and-open-it-again). If you did not, the design cannot be brought back, by you or by an administrator.

## All my projects show the same design

This is how the test version works. See the note in the [quick start](01-quick-start.md).

## The project does not open

| Message | What to do |
| --- | --- |
| "Project not found" | Ask an administrator to add you to the project. |
| "Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again." | Close the other tabs, then select **Try again**. |
| "Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data." | Leave private browsing, or allow the site to store data in your browser's settings. |

## Nothing happens when I choose a file or save one

Look for a message at the top of the screen, over the open window. It disappears after a few seconds. If you missed it, try again. If you were saving a file, look in your browser's downloads first.

## I cannot find Administration

Only administrators have it, in the menu under their name. Ask an administrator if you need the role.

## I cannot find a button on my phone

In a project, select **Project & layers** or **Properties** above the map to show or hide those parts. An open **Properties** covers the toolbar and the map: select **Properties** again to hide it. If the **Camera coverage** card is in the way, select the eye on it. Slide the toolbar and the row that starts with **Overview** sideways. In Administration, slide tables sideways.

## The email did not arrive

1. Look in the spam folder.
2. Check that the address is right. The page gives the same answer whether or not the address has an account.
3. Ask an administrator for a link. An administrator can check the **Email** group in **Settings**, and send a test message.

Two limits can also stop an email:

- An account is sent at most three password emails an hour.
- At most 10 **Forgot password** requests an hour count from one network address, whoever they are for. People in one office often share an address, so this limit can be reached first. An administrator can see it in **Activity**.

In both cases, wait an hour, or ask an administrator for a link.
