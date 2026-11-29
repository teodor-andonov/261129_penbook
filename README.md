# Penbook

Penbook is a local, file-first editor for notes, boards, sheets, and paged notebooks. Use desktop Chromium. To run from source, use Node.js 22.12 or newer.

[Open Penbook](https://teodor-andonov.github.io/261129_penbook/)

```powershell
npm ci
npm run dev
```

Open the localhost address printed by Vite, usually http://127.0.0.1:5173/. Choose **Files** to open one of the five editable demos or browse a local folder.

- **Content** lets you type directly in the document and shows tools for the current block. **Composition** lets you add, select, size and arrange blocks.
- **Blocks** and **Properties** are independently collapsible in Composition. **Fit** shows the whole board. Press **Ctrl+K** or **Command+K** to find commands by name.
- Use **Save as…** to create an editable HTML or JSON copy. Saved HTML opens directly in a regular browser. The app theme leaves the document's appearance to the document.

For offline authoring and app installation, run `npm run build` followed by `npm run preview` and open the new localhost address. **Ready offline** shows when the browser has cached the production app.

Run `npm test` for model tests. The [Prototype 01 review](docs/261129_prototype_01_review.md#reproduce-the-automated-checks) has the browser test commands. Use `tests/redesign.browser.js` with the same Playwright CLI to check theme, pane, keyboard and camera behaviour. See the [redesign brief](docs/261129_ui_ux_cycle.md) for the scope and acceptance walkthroughs.
