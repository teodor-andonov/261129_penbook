# Penbook

Stage 1 is a local editor for small Markdown notes. Use desktop Chromium with Node.js 22.12 or newer.

    npm ci
    npm run dev

Open the localhost URL printed by Vite. Select **Open** and choose [workshop-follow-up.html](public/demos/workshop-follow-up.html) or the equivalent [JSON note](public/demos/workshop-follow-up.json).

If the browser blocks access to a file handle, **Open** switches to the standard file picker for the rest of the page session. If the browser requires a fresh click, choose **Open** again. The first **Save** after opening this way asks where to save the note.

1. Click at the end of the heading in **Edit** and type “ draft”. Choose **Heading 2**, then undo and redo with Ctrl+Z and Ctrl+Shift+Z.
2. Select “Send” in the first paragraph and choose **Bold**. Open **Source** to see the heading marker and `**Send**`. Use **Preview** to read the note.
3. Choose **Save as… → HTML** and save a disposable copy. Open the copy directly in your browser, then reopen it in Penbook and check the styling. Use **Save as… → JSON** to try the readable source format.

**Save** writes to the opened or last saved file when Chromium grants a handle. When the required picker API is unavailable, Penbook uses file input or requests a download. A download creates a copy, with unsaved changes still shown until you reopen it or save successfully through a handle.

Run `npm test` for the model tests and `npm run build` for the static app in `dist/`. See the [Stage 1 implementation and verification record](docs/261128_stage_1.md) for the schema, source-only edit steps, and browser checks.
