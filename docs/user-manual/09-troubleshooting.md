# 9. Troubleshooting

Find what you see on the screen. Many messages end with "Nothing was changed." This means it is safe to try again.

The chapters explain the messages of each task: [installing and recovery](02-install.md), [set-up](03-first-set-up.md), [people](04-people.md), [settings and email](05-projects-settings-and-activity.md), [signing in](06-signing-in-and-your-account.md), [designing](07-designing.md). This chapter has the ones that can appear anywhere, and the questions people ask most.

## Messages that can appear anywhere

| Message | What it means | What to do |
| --- | --- | --- |
| "The server could not be reached. Check the connection and try again." | Your device has no connection to the installation. | Check your internet connection. If other sites work, tell an administrator. |
| "Not connected. Your entries are kept on this page until you are back online. Keep this page open." | The project's page cannot reach the installation. | Keep the page open and check your connection. Your changes are sent when it is back. |
| "Not connected. Changes other people make are not shown until you are back online." | The same, on the page of someone who only looks. | Check your connection. |
| "You no longer have access to this project. What you see here is not kept up to date." | You were removed from the project. | Ask an administrator. Copy what is not saved. |
| "Other people’s changes cannot be loaded at the moment. …" | The page cannot show what others save. | If the line asks you to reload, copy what is not saved and reload. Otherwise wait. |
| "The set-up could not be loaded. Check the connection and try again, or skip for now and turn it on later from My account." | The set-up of two-step verification did not arrive. | Select **Try again**, or **Skip for now**. |
| "… could not be loaded. Check the connection and try again." | Part of the page did not arrive. | Select **Try again**. |
| "Site Survey Design is busy. Try again in a moment." or "Site Survey Design is busy. Try again shortly." | Many people are signing in at once. | Wait a few seconds. |
| "Site Survey Design is updating. Try again in a moment." or "Site Survey Design is updating, try again shortly." | A new version is being put in place. | Wait a minute. |
| "Something went wrong on the server. Try again." | An unexpected fault. | Try again. If it stays, tell an administrator what you were doing and when. |
| "Your session has ended" | You were signed out, by time, by an administrator or in another tab. | Sign in again on the same page, with the same account. Where nothing was unsaved, you may see the sign-in page instead of this window. |
| "Not saved: access changed" or "Your access does not allow this, or it has changed. Nothing was changed." | An administrator changed what you may do. | Ask an administrator. In a project, keep the page open and copy what is not saved: see [If your access changes](07-designing.md#if-your-access-changes). |
| "Not saved: there was no answer from the server. …" | The change may or may not have been made. | Look at the page again before you repeat it. |
| "Not saved: these settings were changed by someone else since you opened them." | Another administrator saved first. | Select **Reload**, check, and make your change again. |
| "Not known whether this was saved: there was no answer. Reload to check before saving again." | A setting may or may not have been saved. | Select **Reload** and look at the setting. |
| "This page was showing a different account from the one now signed in. Nothing was changed." | Someone else signed in, in another tab of this browser. | Reload the page and check the name at the top right. |
| "…must be sent over HTTPS…" or "This address must be reached over HTTPS: use https:// instead of http://." | The address starts with `http://`. | Type it with `https://`. |

## The map is empty or Google Maps is missing

| What you see | What to do |
| --- | --- |
| A line that says map pictures could not be loaded, or that Google Maps could not be opened or refused the key | See [Choose a map](07-designing.md#choose-a-map). Your design is not lost: it does not depend on the pictures. |
| **Google Maps** is not in the list of maps | An administrator has to [save a Google Maps key](05-projects-settings-and-activity.md#save-a-google-maps-key). If the list says that the key cannot be read, it has to be saved again. |
| A blank aerial map outside the United States | The aerial pictures cover the United States only. Select **Street**. |
| A message under the search field | See [Find the property on the map](07-designing.md#find-the-property-on-the-map). |

## Messages for the person who runs the server

| Message | What it means | What to do |
| --- | --- | --- |
| "Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator." | The deployment key was never supplied. Until it is, you cannot reset two-step verification for someone who is required to use it: remove the requirement first. | On Cloudflare, run the deploy command again and read what it says about the key. On your own server, follow steps 4 and 5 of [Install](02-install.md#install), then run `docker compose up -d`. |
| "Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. …" | The key was changed. Recovery codes still work. Until the key is right, you cannot reset two-step verification for someone who is required to use it: remove the requirement first. | On Cloudflare, deploy again with the original key: see [Supply an existing deployment key](02-install.md#supply-an-existing-deployment-key). On your own server, put the original key in `.env` and run `docker compose up -d`. |
| "This installation holds data from a newer release of Site Survey Design than the one running here. …" | An older version was put over a newer one. | Deploy, or install, the newer version again. |
| "An update of this installation was not completed, so sign-in cannot run. …" | The last update stopped half way. | Deploy, or install, the newest version again. |

## Part of my design is missing

- **A floor drawing:** drawings are not saved yet. Import the same file again, and for a PDF the same page. It comes back where it was.
- **A change:** it may not have been saved before the page was closed or reloaded. Make it again, and wait for **Saved**. If someone else signed in while it was unsaved, see [My edits are not there after someone else signed in](#my-edits-are-not-there-after-someone-else-signed-in).
- **Someone else's change:** it appears by itself within a few seconds. If a line says that the page is not connected, that you no longer have access, or that others' changes cannot be loaded, see [When the page is not up to date](07-designing.md#when-the-page-is-not-up-to-date). Where you have an edit of the same item that is not saved, the item reads **Conflict** and the page keeps yours: see [When you both changed the same item](07-designing.md#when-you-both-changed-the-same-item).
- **Something that was there:** someone else may have deleted it.
- **A floor or a building:** someone may have deleted it. Only an empty one can be deleted. See [When someone deletes a floor or a building](07-designing.md#when-someone-deletes-a-floor-or-a-building).
- **A floor that says Not opened yet:** nothing is missing. It is loaded when you select it: see [Floors are loaded when you open them](07-designing.md#floors-are-loaded-when-you-open-them).

## A change stays Unsaved

Select **Unsaved** or **Conflict** at the top of the page. The list says why. Copy what you want to keep before you reload: see [See and copy what is not saved](07-designing.md#see-and-copy-what-is-not-saved).

| The list says | What to do |
| --- | --- |
| "… *name* changed this." or "… this was changed since your edit." ("someone else" to a Viewer, and until the page has heard who) | The item reads **Conflict**. Select **Compare** and choose: see [When you both changed the same item](07-designing.md#when-you-both-changed-the-same-item). |
| "… *name* deleted this." or "… someone else deleted this." (to a Viewer, always "someone else") | The item is gone. Select **Compare**, then **Let it go** or, where offered, **Add it again as a new item**. |
| "This may have been saved, and was changed since." or "This may have been saved, and was deleted since." or "This was saved, and has been deleted since." | Select **Compare**, and look at both before you choose. |
| "… you were signed out …" | Sign in again with the same account. It is then sent. |
| "… set up two-step verification first …" | Set it up. It is then sent. |
| "… this could not be sent …" | It goes with your next edit on the page. |
| "… access changed" | If you may edit again, select **Save again**. |
| "… already uses this name." | Select the item in the list, type another name, and select **Save**. |
| "… may have been saved …" | The installation did not confirm it. If the line says it is sent again by itself, wait. Otherwise do what the line says, such as reload the page to check. |
| "Waiting for … to be saved." | Save the item it names first. This one then follows. Where it names a floor or a building, see whether that one has a reason of its own, such as a name that is taken. |
| "… its floor was deleted." or "… its building was deleted." | Nothing more can be saved there. Open the window of the deleted floor: **Add it again as a new floor**, **Copy** or **Let it all go**. See [When someone deletes a floor or a building](07-designing.md#when-someone-deletes-a-floor-or-a-building). |
| "This page cannot go on: a change could not be shown. Copy what is not saved, then reload the page." | Nothing more is sent from this page. Select **Copy** beside the item, or **Copy all** where there are two or more, then reload and make the changes again. |

## My edits are not there after someone else signed in

1. Sign in with your own account, in the same browser on the same computer, within 7 days.
2. Look on the project's page or the **Projects** page for "… may not be saved. … kept in this browser until …", and select **Show them**.
3. Open the project and select **Put back**, or copy the values.

If there is no such line, they were discarded or are more than 7 days old, you signed out since, the browser's data was cleared, or the page was closed or crashed before it could keep them. A page that is still covered keeps them until you sign in on it. See [Edits kept in this browser](06-signing-in-and-your-account.md#edits-kept-in-this-browser).

| Message | What to do |
| --- | --- |
| "They cannot be shown now: the sign-in could not be checked. Try again." | Check your connection and select **Show them** again. |
| "Not put back: the sign-in could not be checked. Try again." or "Not discarded: the sign-in could not be checked. Try again." | Check your connection and try again. |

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
