# Penbook

Penbook Prototype 01 is a local, file-first editor for notes, boards, fixed sheets, and paged notebooks. Use desktop Chromium with Node.js 22.12 or newer.

```powershell
npm ci
npm run dev
```

Open the localhost address printed by Vite, usually http://127.0.0.1:5173/. Choose **Files** to open one of the five editable demos. **Content** edits the material inside a block. **Composition** selects, sizes, and arranges blocks. Use **Save as…** to create a disposable HTML or JSON copy. Saved HTML opens directly in a regular browser.

For offline authoring and app installation, run `npm run build` followed by `npm run preview` and open the new localhost address. **Ready offline** shows when the browser has cached the production app.

Run `npm test` for model tests. See the [Prototype 01 review](docs/261129_prototype_01_review.md) for the hands-on checklist, implementation choices, and acceptance evidence.
