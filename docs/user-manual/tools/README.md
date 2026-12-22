# Rebuilding the manual

Everything here uses what `site-studio` already installs. Run the commands from this folder, after `npm ci`, `npm run build` and `npx playwright install chromium` in `site-studio`.

## The PDF

```
node build-pdf.mjs
```

It reads the numbered chapters and writes `../Site-Survey-Design-User-Manual.pdf`. It stops, and writes nothing, if a picture is missing or a link between chapters leads nowhere. The edition on the title page comes from the `Edition:` line in `../README.md`.

## The pictures

1. Start a fresh installation in one terminal. It runs only on this computer, with made-up values and a stand-in for the email service:

   ```
   node start-installation.mjs manual-run.json 8851
   ```

   Keep the run file outside the repository, for example in your temporary folder. It holds the set-up code, the recovery code and the links of that installation.

2. In a second terminal, set `MANUAL_RUN_FILE` to the full path of the run file, and walk through the application:

   ```
   node take-screenshots.mjs
   ```

   This takes about ten minutes. The scripts whose names start with a number do the steps, and write what each screen says to `<run file>.<script>.log`. To run only some of them, give their names without `.mjs`, for example `node take-screenshots.mjs 1-set-up`.

3. Delete the pictures no chapter shows, and make the others smaller:

   ```
   node tidy-pictures.mjs
   ```

4. Stop the installation with Ctrl+C.

The scripts hide links, codes, keys and this computer's address before each picture. They stop if one is still on the screen. Look through the pictures yourself before you commit them.

**Keep the working files private, and never commit them.** Only the pictures have their secrets hidden. These files are written beside the run file and can hold links, codes, keys or signed-in sessions of the test installation:

- the run file itself;
- `<run file>.<script>.log`, the text of every screen as it was before anything was hidden;
- `<run file>.states`, a folder with the browser sessions;
- `<run file>.mail.jsonl`, the messages the stand-in email service received.

Delete them when you have finished.

The map pictures come from OpenStreetMap and USGS over the internet. The recovery code in the run file works for 65 minutes after the start.
