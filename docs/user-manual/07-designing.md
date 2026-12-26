# 7. Designing on the map

This chapter follows the order most people work in: open a project, bring in a drawing, line it up with the map, place equipment, and check what the cameras see.

> Your design is kept only in this browser, and all your projects show the same one. Export a backup when you stop. See [Save a backup and open it again](08-survey-revisions-and-reports.md#save-a-backup-and-open-it-again).

## Open a project

1. On the **Projects** page, select the project's name. Your role, such as Editor, is shown beside it.

   ![The Projects page](images/projects-list.png)

2. The design workspace opens. The first time, it shows a made-up sample called Westbrook Campus. You can practise on it.

![The design workspace](images/workspace.png)

| Part of the page | What it is for |
| --- | --- |
| Top row | The design's name, the save status, **Export**, **Review design**, and the menu under your name |
| Second row | **Undo** and **Redo** arrows, then **Overview**, **Design**, **Revisions**, **Equipment**, **Materials**, **Capacity** and **Review** |
| Left side | Buildings and floors, the floor's drawing, layers you can show or hide, zones, survey notes, walls and cables |
| Middle | The map, with an address search at the top and the toolbar at the bottom |
| Right side | The settings of whatever you selected |

The name at the top belongs to the design, so it can differ from the project's name in the list.

If you see "Project not found. This project is not on this installation, or you do not have access to it.", ask an administrator to add you.

### On a phone

The left and right sides are hidden. Select **Project & layers** or **Properties** above the map to show them, and select the same button again to hide them. When you place or select something, **Properties** opens by itself. Slide the toolbar and the second row sideways to see all their buttons.

**To draw on a phone:** **Wall**, **Obstacle**, **Zone**, **Cable**, **Coverage** and **Draw area** open **Properties** over the map.

1. Select **Properties** to hide it.
2. Select the points on the map.
3. Select **Properties** again to fill in the details and save. Your drawing is kept.

If the **Camera coverage** card is in the way, select the eye on it. To see the whole drawing, select the button with four arrows at the bottom right of the map.

The design's name and the save status are not shown on a phone or in a narrow window. Select **Overview** to see them.

![The workspace on a phone](images/first-project-phone.png)

## Add buildings and floors

1. On the left, select **Manage** beside **Project**.
2. Make your changes:
   - To add something, select **Add building** or **Add floor**, type a name, and select **Add**.
   - To change a name, select the pencil beside it, type the new name, and select **Save**.
   - To remove a floor, select the wastebasket beside it, then **Remove floor** to confirm. Its drawing and equipment go too.
3. Select **Done**.

![Managing buildings and floors](images/floors-manage.png)

A new floor has no drawing or equipment. Select a floor on the left to work on it. You cannot remove the last floor.

On a phone, a card covers part of the list after you add a floor. Select a floor that has a drawing to make the card go away.

## Find the property on the map

1. Type an address or place in **Search address or coordinates**, and select the arrow. You can also type a latitude and longitude, such as `41.8898, -87.6366`.
2. Select a result if there are several.
3. Choose **Street** or **Satellite** to change the kind of map. On a phone, first close the card with the search result.

**It worked when** the map moves and you see "Property located". Your design stays where it was. To move the floor drawing here too, select **Bring plan here**. If that button is grey, select **Unlock alignment** first. Select the X on the card to close it.

An address you search for is sent to a public address service on the internet. A latitude and longitude are not.

| Message | What to do |
| --- | --- |
| "Enter an address or place name with at least 3 characters." | Type more of the address. |
| "Address search is unavailable right now. Try again or enter latitude, longitude." | Wait a little, or type the coordinates. |
| "Could not reach address search. Check your connection, or enter latitude, longitude." | Check your internet connection. |

### Choose another map

Select the map's name at the top right of the map.

- **OpenStreetMap:** street map. No key needed.
- **USGS Imagery:** pictures from the air, for the United States only. No key needed.
- **Google Maps:** asks for a **Maps JavaScript API key** of your own. The key is used only until you close the browser session.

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

In a project that your installation keeps on the server, where the drawing lies is saved, but the drawing itself is not yet. After you reload the page, and for other members, the page names the file and says that it is not saved. To see it again, import the same file, and for a PDF the same page: it comes back at its saved place, and you do not line it up again.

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
- In a project that your installation keeps on the server, each device is saved by itself and the server gives its number. Until it has, the number reads like "C-07 · provisional", and no project file or report can be made. A saved device cannot be removed there yet.
- In such a project, cable routes, security zones, survey notes and each floor's analysis settings are saved by themselves too. A saved survey note cannot be deleted there yet, and a note takes no photos there yet.
- Select **Remove device** at the bottom of the right side to delete it. This also deletes cables connected to it: the button is then called **Remove device & connected routes**. In a project that your installation keeps on the server, a cable that the server already has is not deleted: it goes back to the devices it joined there.
- Select **Equipment** in the second row, then **Project schedule**, for a list of everything on all floors.

The items in the catalog are general examples, not real products. Type the real model in the device's details.

### Undo a mistake

Select the **Undo** arrow, or press Ctrl+Z (Cmd+Z on a Mac). **Redo** brings the change back. You can undo your last 40 changes, until you close or reload the page.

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

**It worked when** you see "Wall saved. Camera coverage updated." and the camera colours change. To correct it later, select it on the left and select **Edit shape**.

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

**It worked when** you see "Cable route saved. Length and materials updated." Lengths are measured flat on the plan. Allow extra for going up and down walls.

> **What these results are worth**
>
> Coverage is a calculation from the shapes and numbers you enter. It does not know about lighting, glass or picture quality. Check everything on site before you order or install equipment.
