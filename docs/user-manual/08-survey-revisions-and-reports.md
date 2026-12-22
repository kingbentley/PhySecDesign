# 8. Site notes, versions, estimates and reports

## Write a survey note on site

**When:** you are at the property and want to record what you find, with measurements and photos.

1. In the toolbar, select **Survey**, then select the spot on the map. For a note about a device, select the device and then **Add device survey note**.
2. Type a **Survey title** and **Installation notes**.
3. For a measurement, select **Add** beside **Measurements**. Fill in what you measured, the **Value** and the **Unit**.
4. For pictures, select **Add photos**. A note holds up to 6 photos of up to 20 MB each.
5. Select **Save survey note**.

![A survey note](images/survey-note.png)

**It worked when** you see "Survey note saved." and the note is listed under **Site survey** on the left. Select it there to open it again.

| What you see | What to do |
| --- | --- |
| **Save survey note** is grey | Type a title. |
| Your browser asks you to fill in a field | Complete the measurement, or remove it with the X beside it. |
| "… Choose a JPG, PNG, or WebP photo." | Some phones save photos in another format. Change this in your phone's camera settings, or convert the photo. |

> Notes made on your phone stay in that phone's browser. To continue on a computer, export a backup on the phone and open it on the computer.

## Measure a distance

In the toolbar, select **Measure**, then select two points on the map. The distance is shown in metres. To stop, choose **Select**. To remove the distance from the map, select the X beside it.

## Keep a version you can return to

**When:** before you try something different.

1. In the second row, select **Revisions**.
2. Type a **Revision name** and select **Save revision**.

![A saved revision](images/revision-saved.png)

- **Compare** shows a saved revision beside your current design. Choose the **Floor** to look at. It lists the devices that were added, removed or changed. Cables are only counted.
- **Restore** replaces your current design with the saved one. **Undo** takes you back.

![Comparing two versions](images/revision-compare.png)

A design holds up to 20 revisions. If you see "Choose a name that is different from the saved revisions.", use another name.

> **Share & review does not work yet.** The button is there, but **Start review** fails with an error. For now, send reviewers the PDF report.

## Estimate the cost

1. In the second row, select **Materials**. Proposed equipment and cables are already listed.
2. Correct the **Unit cost** of each line. The prices you see are only examples, in US dollars. On a phone, slide the table sideways to reach this column.
3. Select **Add accessory** or **Add labor** for anything else, and fill in the description, quantity, unit and cost. Then select **Add line**.
4. To count labor in the total, turn on **Include installation labor**.
5. Select **Export materials CSV** to save the list as a spreadsheet file.

![The materials estimate](images/workspace-materials.png)

Taxes and freight are not included. Existing equipment is listed but does not add to the cost.

## Check recording space, network and power

1. In the second row, select **Capacity**.
2. Set the **Retention days**: how long recordings are kept.
3. For each camera, correct the **Bitrate** and **Recorded time**.
4. Select **Switches** to compare the ports and power each switch has with what your cameras need. A camera counts for a switch when you draw a Cat6 cable between them.

![Recording space, network and power](images/workspace-capacity.png)

Allow extra for spare disks and busy periods.

## Print a report

1. Select **Export** in the top row.
2. Choose the **Floors**, the **Paper size**, and the **Plan coverage** to show. Turn **Include survey photos** on or off.
3. Select **Preview PDF** and look through the pages.
4. Select **Download PDF**.

![A report ready to download](images/workspace-export.png)

**It worked when** your browser has saved a PDF file.

If you see "This report is too large. Export one floor at a time or omit survey photos.", do one of these.

**Review design**, in the top row, shows a short summary and reminds you of what to check. It does not send your design to anyone.

## Save a backup and open it again

**When:** at the end of every session, before someone else uses your browser, and to move to another device. Your browser holds the only copy of your design.

1. Check that your latest change is saved. On a wide screen, the top of the page says **Saved locally**. On a phone or in a narrow window, select **Overview** and look for **Saved on this device**.
2. Select **Export**, then **Download editable project (JSON)**.
3. Keep the file somewhere safe. Its name ends in `.physec.json`.

**It worked when** your browser has saved the file. Look in your downloads.

To open it again:

1. In the second row, select **Overview**, then **Open project**.
2. Choose the file.

**It worked when** you see a message that starts with "Project restored with".

> Opening a file replaces the design that is in the browser now. Export that one first if you need it.

If nothing happens, there is probably a message at the top of the page, behind the open window. Close the window at once to read it. It disappears after a few seconds.

| Message | What to do |
| --- | --- |
| "This is not a supported PhySec project file." | Choose the file whose name ends in `.physec.json`. |
| "Project files must be under 100 MB." | The file is too large to open. |
| "This backup exceeds 100 MB. Remove unused revisions or reduce drawing and photo sizes, then export again." | Do what the message says, then export again. |
