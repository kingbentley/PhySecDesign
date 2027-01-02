# 7. Designing on the map

This chapter follows the order most people work in: open a project, bring in a drawing, line it up with the map, place equipment, and check what the cameras see.

> The design of a project is kept on your installation and shared by its members, who see each other's changes within seconds. Floor drawings are not saved yet. See [What is saved](#what-is-saved) and [Working at the same time](#working-at-the-same-time).

## Open a project

1. On the **Projects** page, select the project's name. Your role, such as Editor, is shown beside it.

   ![The Projects page](images/projects-list.png)

2. The design workspace opens. A new project has one building, "Building A", with its "Ground floor" and nothing on it.

![The design workspace](images/workspace.png)

| Part of the page | What it is for |
| --- | --- |
| Top row | The project's name, the save status, **Export**, **Review design**, and the menu under your name |
| Second row | **Overview**, **Design**, **Revisions**, **Equipment**, **Materials**, **Capacity** and **Review** |
| Left side | Buildings and floors, the floor's drawing, layers you can show or hide, zones, survey notes, walls and cables |
| Middle | The map, with an address search at the top and the toolbar at the bottom |
| Right side | The settings of whatever you selected |

If you see "Project not found. This project is not on this installation, or you do not have access to it.", ask an administrator to add you.

### On a phone

The left and right sides are hidden. Select **Project & layers** or **Properties** above the map to show them, and select the same button again to hide them. When you place or select something, **Properties** opens by itself. Slide the toolbar and the second row sideways to see all their buttons.

**To draw on a phone:** **Wall**, **Obstacle**, **Zone**, **Cable**, **Coverage** and **Draw area** open **Properties** over the map.

1. Select **Properties** to hide it.
2. Select the points on the map.
3. Select **Properties** again to fill in the details and save. Your drawing is kept.

If the **Camera coverage** card is in the way, select the eye on it. To see the whole drawing, select the button with four arrows at the bottom right of the map.

The project's name is not shown on a phone or in a narrow window. Select **Overview** to see it.

![The workspace on a phone](images/first-project-phone.png)

### What is saved

There is no Save button for the design. A change is saved when you make it: when you let go of something you dragged, select a button or a choice, or finish a drawing or a note with its own button. A value that you type is taken when you leave the field, press Enter (in a text of several lines, Enter only starts a new line), or, if the value is valid, stop typing for two seconds. If the value is not valid when you leave the field, the field goes back to its earlier value, or changes a number to the nearest one allowed. A few camera and capacity numbers that would change another value too wait until you leave the field. A building's or floor's name is saved by its **Add** or **Save** button, and a survey note by **Save survey note**.

- The top of the page says **Saved**, **Saving**, **Unsaved** or **Conflict**, with the number of items. Where items stand differently, it says **Conflict** before **Unsaved**, and **Unsaved** before **Saving**, and counts only those.
- **Saved** means that your installation has the change. **Saving** means that it is on its way or waits its turn. **Unsaved** means that it is not saved, or that the installation has not confirmed it. **Conflict** means that someone else changed or deleted the item, so that your edit of it is not sent: you choose what to keep. See [When you both changed the same item](#when-you-both-changed-the-same-item).
- Floor drawings are not saved: only where each one lies. After you reload the page, import each drawing again.
- What you only look at is not saved: the floor shown, which map you chose, the layers you hide, a measurement, and a search. Opening a project shows the street map again. Nobody else sees your choice of map.
- **Undo**, saved versions, sharing for review and opening a project file are not available yet.

### See and copy what is not saved

Select the status at the top of the page. The list **Not saved yet** names each item, with its building and floor and the reason. Select an item to go to it.

To keep the values somewhere else, select **Copy** beside an item marked **Unsaved** or **Conflict**, or **Copy all** when there are two or more. An item marked **Conflict** also has **Compare**. The copied text has the item's name, place, reason and the values that are not saved, and you see "Copied." If the browser does not allow copying, you see "Copying is not allowed here. This is the text as it was when you pressed Copy: select it and copy it." That text does not follow later changes.

### Without a connection

A line says "Not connected. Your entries are kept on this page until you are back online. Keep this page open." You can go on working. When the connection is back, what waits is sent by itself, what others saved meanwhile appears, and the line goes. A Viewer, who has nothing to send, sees "Not connected. Changes other people make are not shown until you are back online."

### If your access changes

An open page hears of a change of your access within a few seconds, without a reload.

- If you are made a **Viewer**, the page shows **View only** and says "You can no longer edit this project." Others' changes still appear.
- If you are removed from the project, the page also stays, as **View only**, and says "You no longer have access to this project. What you see here is not kept up to date." It asks again every 30 seconds, and goes on as before if you are given access again.
- If you are made an **Editor**, you can edit from then on.
- If you are signed out, for example in another tab or by an administrator, the window "Your session has ended" appears. Where nothing on the page was unsaved, you may see the sign-in page instead.

If something was not saved when your access went, the list marks those items "not saved: access changed". They stay on this page for you to copy. They are not sent by themselves, even if you may edit again, unless you change such an item again. Where the installation gave no answer, the list says that the edit may have been saved.

When you may edit again and the page is still open, the list has **Save again**, which sends them. A deletion that was refused is not sent again: the item is back on the page, so delete it again if you still want to. An item that someone else changed in the meantime is not written over.

If your account was deactivated, the window "Your session has ended" lists your unsaved edits with **Copy** and **Copy all**. Copy them before you close the page: you cannot sign in again to get them.

### Before you leave the page

If you close the page, reload it or go to another address while something is **Saving**, **Unsaved** or in **Conflict**, or while you have something unfinished, the browser asks whether you want to leave. Unfinished means a shape, a path or an area you are drawing, an alignment you are making, a changed survey note, or a name typed for a building or floor.

**What is not kept:** if you leave anyway, or the browser closes or crashes, everything that is not saved is lost, along with what you had not finished. Do not rely on the question on a phone or tablet: an iPhone or iPad does not ask it.

For what happens when you sign out, or someone else signs in, see [Sign out](06-signing-in-and-your-account.md#sign-out).

## Working at the same time

Others can work on the project while you have it open. What a member or an agent saves appears on your page by itself, usually within 5 seconds, without a reload: new, changed and deleted items, and new buildings, floors and names. The floor you are on, the map and what you have selected stay as they are. A page you are not looking at, such as one in a background tab, does not ask for changes. It catches up when you come back to it.

A drawing that someone else places or replaces appears as a place and a file name only, because drawings are not saved: see [Bring in a floor drawing](#bring-in-a-floor-drawing).

### What you are working on

The page does not take out of your hands what you are working on: a field you are typing in, a slider or an item you are holding or dragging, a note you are changing, a shape you are drawing again, an alignment you are making, or a drawing file you are choosing. Their change to that item waits, and a line under its heading on the right says:

- "*name* changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved."
- "*name* deleted this while you were working on it. Your input is kept on this page and cannot be saved."

For a Viewer, "Someone else" stands in the place of *name*: see [Who changed it](#who-changed-it).

If you give up without changing anything, their change appears. In the **Capacity** window the same line stands beside the retention or the device in question. Where the line is not on your screen, as on a phone with **Properties** closed, it appears as a short message at the top.

### Who changed it

- When someone changes the item you have selected, a line under its heading says "Last changed by *name*, *time*." It stays until you choose another item or edit this one.
- When someone deletes the item you have selected, the floor's properties are shown, with "*item* was deleted by *name*."

Names are for the project's **Editors**, administrators included. For them *name* is the person's name, and for an agent the name of its access token, followed by ", an agent of" and its owner's name. A **Viewer** reads "someone else" instead, for example "Last changed by someone else, 31 December 2026, 10:42." For both, a change from your own other tab or device is by "you, in another window".

When your role changes, a line already on the page stays as it is. The next change is named by your role at that time.

### When you both changed the same item

If someone else changes or deletes an item while you have an edit of it that is not saved, the item reads **Conflict**. Nothing is merged and nothing of theirs is written over, even where you changed different things, such as its name and its position. Your value stays on your page, theirs stays in the project, and the list of what is not saved says "not saved: *name* changed this." or "not saved: *name* deleted this." It says "someone else" for a moment, until the page has heard who it was. The same happens to an edit made without a connection, once the connection is back, and to a kept edit that you put back: see [Edits kept in this browser](06-signing-in-and-your-account.md#edits-kept-in-this-browser). Edits of different items never clash. If they saved just what you have, your edit counts as saved.

#### Compare and choose

Select **Compare** in that list, under the heading of the item on the right, beside the name of a building or a floor (its pencil does the same), or beside the retention or a device in the **Capacity** window. The window **Compare:** with the item's name shows who last changed the item and when, and each value that you changed, **Saved** beside **Yours**. Where the page does not know who it was, it says "This was changed since your edit."

- Where the saved value is still as it was when you made your edit, **Yours** is already chosen, and the window says so.
- Where it says "Changed on both sides.", or where the page does not know what the value was, nothing is chosen. Choose **Saved** or **Yours** for each such value.
- **Also changed, and kept as saved** lists what only someone else changed. It stays as saved, and you are not asked.
- After **Put back**, changes that someone made before you pressed it are not listed there: your page shows them as saved. Only later ones are. For a deletion that you put back, the window may say "What was changed is not known here. The page shows the item as it is saved."
- Some values belong together and are chosen as one: a position; a camera's lens, sensor width and field of view; a switch's copper and PoE ports; a cable route's devices and path; and a drawing's file, PDF page, position, width, height and rotation.
- A changed outline or path is also drawn as a sketch, north up, the saved one as a full line and yours as a broken line.

Select **Use these choices**. Only the values of yours that you chose are sent. The page says "*item*: your choices are being saved.", or "*item* is shown as saved." where you chose nothing of yours. Where you have no value of your own that differs, the button is **Show what is saved**. **Close** leaves the item in **Conflict**: what you chose in the window is forgotten, and your values stay on the page.

While the window is open, the page goes on hearing of others' changes:

- If a value that you are choosing changes again, its choice is taken back: "Changed again: choose once more."
- If someone changes the item just as you select the button, nothing is written: "Nothing was changed: *name* changed this in the meantime. Compare again."
- "The saved version is being loaded." lasts a few seconds. Then you can choose.
- If someone saves just your values, the window closes and says "This is saved now: the same values were saved by someone else."
- "Finish or cancel what you are doing with this item first." means that you are changing the item elsewhere, such as in a survey note's form or by drawing its shape again.
- "First choose “Save again” in the list of unsaved items, or type the value again: a text that you typed is not taken in yet." appears after your access had changed.

#### If one of you deleted the item

- **Someone else deleted it:** the window says "Your values are not in the project." and shows them. **Let it go** drops them. For a wall, an obstacle, a cable route or a zone, **Add it again as a new item** makes a new item with your values. It is not the old one.
- **You deleted it, and they changed it:** the item is back on the page, and the window says "You deleted this. It was changed since." **Delete it** deletes it as it is saved now, and **Keep it** keeps it.
- **You both deleted it:** there is nothing to do.

A Viewer can open the window and **Copy** from the list, but cannot choose: "You can no longer edit this project. You can still copy your values from the list." A Viewer who reloads the page sees what is saved. Choices are not made for you: until you choose, or reload, your values stay on the page. A reload, and closing the page, loses them.

### When the page is not up to date

| The page says | What it means |
| --- | --- |
| "Not connected. …" | There is no connection. See [Without a connection](#without-a-connection). |
| "You no longer have access to this project. …" | See [If your access changes](#if-your-access-changes). |
| "Other people’s changes cannot be loaded at the moment. Reload the page to see the latest." | The installation answers, but the page cannot read the answer. Reload the page. Copy what is not saved first. |
| "Other people’s changes cannot be loaded at the moment." | The installation is busy with something such as an update. Wait: the line goes when the changes load again. |

## Floors are loaded when you open them

A project opens with its first floor. Another floor is loaded when you first select it, and stays loaded until you close the page or load it again.

- A floor that you have not opened says **Not opened yet** in the list on the left, often with its number of devices. The number goes when someone else changes a device there.
- When you select it, the floor that you are on stays while the other one comes, and a line above the map says "Opening *floor*…". If you have started something in the meantime, such as a drawing, the page stays where you are and says "*floor* can be opened now."
- "*floor* cannot be loaded at the moment. Choose it again to try again." means just that. Without a connection a floor that you have not opened cannot be opened.
- The project schedule, **Materials**, **Capacity**, a report of all floors and the project file need every floor. They load the floors that are missing first, say how many they have, such as "Loading every floor: 3 of 12.", and show or make nothing before all are there.
- Devices and cable routes of the whole project are counted only once every floor has been opened.

## Add buildings and floors

1. On the left, select **Manage** beside **Project**.
2. Make your changes:
   - To add something, select **Add building** or **Add floor**, type a name, and select **Add**. A new building comes with its "Ground floor".
   - To change a name, select the pencil beside it, type the new name, and select **Save**.
   - To delete a floor or a building, see [Delete a floor or a building](#delete-a-floor-or-a-building).
3. Select **Done**.

The form closes as soon as you select **Add** or **Save**, and the list shows **Saving** beside the name until it is saved. A new floor says "Can be opened once it is saved." When it is saved, it opens by itself if you have not started anything else meanwhile.

If a name cannot be used, the form stays open and says why, for example "A floor in this building already uses this name." A name can also be refused after the form has closed, for example because someone else has just used it. It then shows **Unsaved**, and the list at the top of the page says why:

- Select it in that list. Its form opens with your name in it. Type another name and select **Save**. To try the same one again, select **Save** as it is. Where the name is marked **Conflict**, the pencil opens the comparison instead: see [When you both changed the same item](#when-you-both-changed-the-same-item).
- To give up a new name for an existing item, type the saved name again. The form shows it as **Saved name**.
- A new building or floor that was refused, or never sent, has a **Remove** button (a waste bin) under **Manage**. Removing a building removes the floors waiting in it. Where there is something on it that is not saved, such as on a floor that was added again, the page asks first, as that goes with it. One that may have been saved cannot be removed, but you can correct its name.

If the form says "someone else changed this.", the other name is now shown. Select **Save** again to replace it with yours.

![Managing buildings and floors](images/floors-manage.png)

A new floor has no drawing or equipment. Select a floor on the left to work on it.

On a phone, a card covers part of the list after you add a floor. Select a floor that has a drawing to make the card go away.

## Delete a floor or a building

An Editor can delete a floor that has nothing on it, and a building that has no floors. A Viewer cannot delete. It cannot be undone.

1. Select **Manage**, then the waste bin beside the floor or the building (**Delete** with its name).
2. Read the question and select **Delete**, or **Cancel**.

**It worked when** the page says "*name* deleted." and it has gone from the list. If it was the floor that you were on, the next floor in the list opens.

A floor is empty when it has no device, cable route, wall, obstacle, zone and survey note. Layers that you hide still count. The place of its drawing and its analysis settings are deleted with it. Delete a building's floors before the building.

| The page says | What it means and what to do |
| --- | --- |
| "“*floor*” was not deleted. It holds 2 devices and 1 wall:" with their names, and "and 14 more" | Something is on it. Nothing was deleted. Delete what can be deleted first. In this version a device or a survey note that is saved cannot be deleted, so a floor with one cannot be. |
| "“*building*” was not deleted. It has 2 floors:" with their names | Delete its floors first. |
| "A project keeps at least one floor." or "A project keeps at least one building." | The last one stays. |
| "Something on this floor is not saved yet. Wait until it is, or let it go, then delete the floor." (or "in this building") | Wait for **Saved**, or finish or cancel what you started there. |
| "“*name*” was not deleted: it was renamed in the meantime." | Someone renamed it. Look at it, and delete it again if you still want to. |
| "*name* was deleted already." | Someone else deleted it first. |
| "It is not known yet whether *name* was deleted. This page asks again by itself." | The installation has not answered. Keep the page open. If you close the page, look in the list when you open it again. |
| "*name* may have been deleted. The list shows it once the page is up to date." | You see it when a request had no answer, and the page's next one was refused for another reason than what is on the floor or building: for example, you were signed out, or your role changed. Sign in again if the page asks, then look in the list. |

A floor or building can be deleted only while you are connected.

## When someone deletes a floor or a building

A floor that you are not on, and on which nothing of yours is unsaved, goes from the list by itself. A floor that you are on stays, marked "Deleted by *name*" (a Viewer reads "someone else"), and a line above the map says "*floor* was deleted by *name*. Nothing more can be saved on it. Choose another floor." It goes from the list once you open another floor.

What you typed, drew or placed there and had not saved stays, and is listed as "not saved: its floor was deleted." (or "its building"). The line above the map and the list on the left then have a button such as **3 items not saved**. It opens the window "*floor* was deleted". The button of a deleted building in the list opens the window "*building* was deleted", which lists what you have not saved on all its floors.

| Button | What it does |
| --- | --- |
| **Copy**, **Copy all** | Copies your values as text. |
| **Add it again as a new floor** (with the number of items) | For an Editor. Makes a new floor with the same name, the place of its drawing, its analysis settings and everything that you still have on it. |
| **Add** *floor* **again as a new floor** (with the number of items) | For an Editor, in the window of a deleted building. The same, for one floor: there is a button for each floor with something unsaved. |
| **Let it all go** | For an Editor. Drops all of it. Nothing is sent. |
| **Close** | Closes the window and keeps everything as it is. |

After you add a floor again, the window closes. To add another floor of a deleted building, open that window again. Floors of one deleted building go into one new building.

The floor that is added again is a new one. Its devices get new numbers from the installation. If its building was deleted too, it goes into the building of that name, or into a new one with that name. The page says "*floor* was added again and is being saved.", and opens the floor once it is saved, unless you have started something else. Where a save of yours had no answer before the floor was deleted, the page also says that some of it may have been saved before.

- The new floor is saved first, and then what is on it. Until then each item says "Waiting for *floor* to be saved.", and the floor cannot be opened. Where the floor is the first of a new building, the items name the building: "Waiting for *building* to be saved."
- If the floor cannot be saved, for example because another floor has that name by now, it stays **Unsaved** with the reason. Change its name under **Manage**.
- "First choose “Save again” in the list of unsaved items, or type the value again: a text that you typed is not taken in yet." means that you had typed a value there when your role was taken away, and have the role back.
- "Finish or cancel what you are doing there, and wait for what is being saved, then add it again." means that you are still drawing or typing on that floor, or a save is on its way.

## Find the property on the map

1. Type an address or place in **Search address or coordinates**.
2. Press **Enter**, or select the arrow. Nothing is sent while you type.
3. Select one of the results. Up to five are listed.

**It worked when** the map moves and a card says "Property located". Nothing else changes: your design stays where it was, and the tool, what you selected and what you were drawing stay as they are. On a phone an open panel closes, so that you see the map. To move the floor drawing there too, select **Bring plan here** (Editors only). If that button is grey, select **Unlock alignment** first. The X on the card closes it.

**Escape**, with the focus in the search or in the list of maps, closes what is open there and leaves your drawing alone. The results stay when you change floors.

### Coordinates

You can type a latitude and a longitude instead, in that order, in decimal degrees: `41.8898, -87.6366`. A space may stand in place of the comma. With letters, write one of N or S and one of E or W (`41.8898 N 87.6366 W`), and no minus sign. Latitude runs from -85 to 85, longitude from -180 to 180.

Coordinates are read on your own device and **are never sent to an address service**. Neither is anything that looks like coordinates or a map link: degrees with minutes and seconds, a decimal comma, three numbers, or a link. The page then tells you how to write them. The other side of this: a few addresses look like coordinates, such as "100 N 200 W" alone. Add the town or the street in words. No list of ways to write coordinates is complete, so a way that the page does not know can be taken for an address and sent: write decimal degrees.

### What a search sends, and to whom

An address is sent from your browser to **Photon**, a public address service on the internet that uses OpenStreetMap's data (`photon.komoot.io`). The page says so under the field before you press.

- **Sent:** the words you typed, that five results are wanted, and that the answer should be in English.
- **Seen by Photon besides:** your network address, as with any website, and the address of your installation, but not of your project's page.
- **Not sent:** your name, your account, the project, its address or anything in your design.
- Your installation hears nothing of a search and keeps no record of it.

The page keeps the answers it has had while the project is open, and forgets them when you leave the project or sign out.

| Message | What to do |
| --- | --- |
| "Enter an address, place name, or latitude, longitude." | Type something first. |
| "Enter an address or place name with at least 3 characters." | Type more of the address. |
| "Please shorten the address to 240 characters or fewer." | Type less. |
| "Write coordinates as latitude, longitude in decimal degrees, for example 41.8898, -87.6366. Nothing was sent." | Write them that way. If it is an address, add the town or street in words. |
| "Latitude must be between -85 and 85, and longitude between -180 and 180. Nothing was sent." | Check the numbers, and their order: latitude first. |
| "No matching address found" | Try a street number, city and postcode, or type coordinates. |
| "Address search is busy. Wait a moment and try again." | Wait, then search again. |
| "Address search did not answer in time. Try again, or enter coordinates." | Try again, or type coordinates. |
| "Address search could not be reached. Check your connection, or enter coordinates." | Check your internet connection. Some networks block the service: type coordinates. |
| "Address search is not available right now. Try again later, or enter coordinates." | Try later. |
| "Address search answered something that cannot be used. Try again, or enter coordinates." | Try again, or type coordinates. |

The page never searches again by itself. Your words stay in the field.

## Choose a map

The map lies under your design. Select **Street** or **Satellite** below the map's name at the top right to change the kind of map. Select the map's name to choose who provides it:

| In the list | What it shows | Where its pictures come from |
| --- | --- | --- |
| **OpenStreetMap** | A street map. Shown when a project opens. No key needed. | OpenStreetMap |
| **USGS Imagery** | Pictures from the air, for the United States only. No key needed. Their date and detail vary. | The United States Geological Survey (USGS) |
| **Google Maps** | Google's street and satellite maps. Listed only when an administrator has [saved a Google Maps key](05-projects-settings-and-activity.md#save-a-google-maps-key). Nobody types a key. | Google |

Changing the map keeps the same spot in the middle and the same zoom, and your drawing and equipment stay at the same places on the ground. Nothing is saved or changed. Zoomed in further than a provider has pictures, the map enlarges the closest ones, which look blurred. A distance you are measuring is cleared when you change to Google Maps or back.

**What each map sends:** the provider whose map you look at learns which area you look at, and sees your network address and the address of your installation. Google also receives your installation's Google Maps key. A provider you have not chosen is not asked for a map. Apart from maps, every page of the program loads its typeface from Google's font service.

The list of maps may say:

| The list says | What it means |
| --- | --- |
| "Looking for Google Maps…" | The page is asking your installation whether there is a key. |
| "Google Maps cannot be used: its saved key cannot be read. Ask an administrator." | An administrator has to save the key again. |
| "Could not find out whether Google Maps can be used. Open this list again to try once more." | No answer came. Open the list again. |
| "The Google Maps key was removed. The map shown stays until you choose another." | Google's map stays until you choose another or leave the page. |

And above the map:

| The page says | What it means and what to do |
| --- | --- |
| "Opening Google Maps…" | The map you had stays in use until Google's is ready. |
| "Google Maps could not be opened. The map you had is still shown." | Google did not answer. Check your connection and choose it again. |
| "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key." | An administrator has to look at the key in Google Cloud and in **Settings**. |
| "Some street map pictures could not be loaded. Check your connection, or choose another map." | **Choose another map** opens the list. |
| "Aerial pictures could not be loaded here. They cover the United States only. Choose Street, or Google Maps if it is offered." | **Use street map** goes to the street map. |
| "The closer aerial pictures could not be loaded. The coarser ones are shown." | You can go on. The picture is less sharp. |

A line about pictures goes by itself once all the pictures in view have come, or when you change the map. Move or zoom the map to have the missing ones asked for again. The X puts a line away; it comes back if pictures are still missing after you move the map. Without any map pictures your drawing and equipment are still there, and you can go on working. Outside the United States the aerial map may simply stay blank, with no message. Google's own maps report no missing pictures to the page.

## Bring in a floor drawing

You can use a PDF of up to 50 MB, or a PNG, JPG or WebP picture of up to 12 MB. Each floor holds one drawing. A new drawing replaces the one that is there.

1. Select the floor on the left.
2. Select **Import site plan**. On a phone, select **Import plan**.

   ![Choosing a drawing](images/import-plan.png)

3. Choose your file, or drag it onto the page. To practise, select **Try a sample PDF drawing set**.
4. For a PDF, choose the page you need. Select **Use page** and its number.

   ![Choosing a page of a PDF](images/import-pdf-page.png)

![A floor drawing just brought in](images/plan-imported.png)

**It worked when** the drawing appears on the map. The file stays in your browser and is not uploaded.

Where the drawing lies is saved, but the drawing itself is not yet. After you reload the page, and for other members, the page names the file and says that it is not saved. To see it again, import the same file, and for a PDF the same page: it comes back at its saved place, and you do not line it up again.

The map changes to **Satellite** so that you can line up the drawing. These pictures cover the United States only. Elsewhere, select **Street**.

If nothing happens when you choose a file, look for a message at the top of the screen, over the open window. It disappears after a few seconds.

| Message | What to do |
| --- | --- |
| "Choose a PDF, PNG, JPG, or WebP drawing." | Save the drawing as one of these. A CAD program can export a PDF. |
| "Choose a PDF smaller than 50 MB." or "Choose an image smaller than 12 MB." | Make the file smaller, or split the PDF. |
| "This PDF needs a password before its pages can be opened." | Type the PDF's password. |
| "This file could not be read as a PDF. Try another copy of the drawing." | The file may be damaged. Get a new copy. |

## Line up the drawing with the map

You need this so that distances and camera views are right. The best way is to match two points.

1. Select the drawing under **Floor drawing** on the left. The right side shows **Alignment**.
2. Select **Two-point alignment**. If the button is grey, select **Unlock alignment** first. The map changes to **Satellite**. If you do not see your building there, select **Street**.

   ![Marking two corners on the drawing](images/align-1-plan.png)

3. Select two corners of the building on the drawing. Choose corners that are far apart.
4. Select **Match building**. The drawing disappears so that you can see the building.
5. Select the same two corners on the map, in the same order.
6. The drawing comes back in its new place. Check the other walls.

   ![Checking the result](images/align-3-preview.png)

7. Select **Apply alignment**, or **Start over**.
8. Select **Lock alignment**, so that you do not move the drawing by accident.

You can also line it up by hand. Drag the handle in the middle to move the drawing, and the handle at the corner to resize it. Or type values in **Rotation** and **Width**. **50% overlay** lets you see the map through the drawing.

Equipment you have already placed does not move with the drawing. Line up the drawing before you place anything.

## Place equipment

1. In the toolbar, select **Camera**, **Reader** or **Light**. For anything else, select **Catalog**, then **Place** beside the item.
2. Select the spot on the map.
3. On the right, fill in the details: a name, the model, and the **Installation status**. Choose **Proposed** for new equipment, and **Existing** for equipment that is already there.

![A camera just placed](images/camera-placed.png)

**It worked when** a label such as C-07 appears on the map.

- Drag a device to move it.
- The server gives each device its number. Until it has, the number reads like "C-07 · provisional", and no project file or report can be made.
- A saved device cannot be removed yet. One that the server refused or never got has **Remove device** at the bottom of the right side. A cable that the server already has is not deleted with it: it goes back to the devices it joined there.
- Select **Equipment** in the second row, then **Project schedule**, for a list of everything on all floors.

The items in the catalog are general examples, not real products. Type the real model in the device's details.

### Correct a mistake

There is no **Undo** in a project yet. Change the value back, or move the item back. You can delete a wall, an obstacle, a cable route and a zone. **Undo last alignment** takes back the last two-point alignment. It goes away if someone else moves that floor's drawing meanwhile.

## Check what one camera sees

1. Select the camera on the map.
2. On the right, under **Camera geometry**, set the **Mounting height**, **Tilt downward**, **Aim / bearing** and **Lens focal length** or **Horizontal FOV** (how wide the camera sees).
3. Set the **Target plane height**: how high above the floor the things are that you want to see. 0 is the floor. It must be lower than the camera.
4. Look at the colours on the map:

| Colour | Meaning |
| --- | --- |
| Green | The camera can see this area. |
| Red | A wall or object blocks the view. |
| Amber | Too close to the camera, below its view. |

### Check how much detail it shows

Select **DORI** instead of **Visibility**. DORI is a common scale for how much a camera picture tells you: Detect, Observe, Recognize, Identify.

![The detail a camera shows](images/camera-dori.png)

In **DORI** the colours on the map mean something else: read the key on the map. Select **Visibility** to go back.

Set the **Horizontal stream resolution** to the width in pixels of your camera's video, or the result will be wrong.

## Draw walls and obstacles

The program does not read walls from your drawing. A camera "sees" through a wall until you trace it.

1. In the toolbar, select **Wall** for a line, or **Obstacle** for a solid shape such as a cabinet.
2. Select each corner on the map: at least two for a wall, at least three for an obstacle.
3. Set the **Height above floor**. Leave **Blocks camera views** on.
4. Select **Save wall** or **Save obstruction**.

![Tracing a wall](images/wall-draw.png)

**It worked when** you see "Wall applied. Camera coverage updated." and the camera colours change. To correct it later, select it on the left and select **Edit shape**.

## Check all cameras together

1. In the toolbar, select **Coverage**.
2. Look at the map: teal areas are seen by one camera, purple by two or more, and red areas by none.
3. The right side shows how much is **Covered**, the **Overlap**, and the **Blind spots**, as a share of the area being checked.

![All cameras together](images/combined-coverage.png)

The area checked is the whole drawing, including its margins. To check a smaller area, select **Draw area**, select its corners on the map, and select **Finish area**.

## Set a target for an important area

**When:** you want to know if, say, the main entrance is covered well enough.

1. In the toolbar, select **Zone**, and select at least three corners on the map.
2. Give it a **Zone name** and **Zone type**.
3. Choose a **DORI target**, and the **Required zone coverage (%)**.
4. Select **Save zone**.

![A zone that misses its target](images/zone-saved.png)

The panel shows how much of the zone meets the level. "Below target" means the zone does not reach your percentage. Move a camera or add one, and look again.

## Draw a cable

1. In the toolbar, select **Cable**.
2. Choose a **From device** and a **To device** on the same floor.
3. Choose the **Cable type** and the **Slack allowance**, which is extra length.
4. For a route with bends, select each bend on the map. For a straight one, do nothing.
5. Select **Save route**.

![Drawing a cable route](images/cable-draw.png)

**It worked when** you see "Cable route applied. Length and materials updated." Lengths are measured flat on the plan. Allow extra for going up and down walls.

> **What these results are worth**
>
> Coverage is a calculation from the shapes and numbers you enter. It does not know about lighting, glass or picture quality. Check everything on site before you order or install equipment.
