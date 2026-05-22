# Basic SCORM Authoring Demo

This is the small readable version of the demo: a browser editor that updates a JSON content model live, previews the learner page, and downloads two LMS packages.

- `Editable LMS ZIP`: includes the editor so the imported LMS item can still be changed.
- `Production LMS ZIP`: includes only the learner page, data, CSS, runtime, and SCORM manifest.

There is no build system and no framework. It is plain HTML, CSS, browser ES modules, the D2L Core web component bundle, and a tiny ZIP writer.

## Run

```powershell
npm run dev
```

Open `http://localhost:5174`.

## Files

```text
index.html                 Editor HTML shell. Loads D2L Core, styles.css, then app.js.
preview.html               Learner preview shell. Loads D2L Core, styles.css, then src/preview.js.
app.js                     Tiny startup file. Calls startEditor() from src/main.js.
styles.css                 Shared editor and preview styles.
package.json               Project metadata and npm run dev command.
server.cjs                 Tiny local static server used by npm run dev.
brightspace-core-bundle.js  D2L Core web component bundle used by buttons and alerts.

src/main.js                EditorApp controller and PreviewStore.
src/model.js               PageRepository and BlockFactory.
src/view.js                EditorView and LearnerView.
src/exporter.js            PackageExporter for JSON/editable/production downloads.
src/preview.js             PreviewApp controller for preview.html.
src/zip.js                 ZipWriter utility used by PackageExporter.
```

## Flow

```text
Edit on canvas
  -> updates page JSON
  -> preview renders the same JSON
  -> editable export keeps the editor
  -> production export keeps only learner output
```

## Design Pattern Map

```text
app.js
  -> startEditor()
    -> new EditorApp({
         repository: PageRepository,
         blockFactory: BlockFactory,
         view: EditorView,
         exporter: PackageExporter,
         previewStore: PreviewStore
       })

EditorApp
  -> owns current page state and user actions
  -> delegates persistence to PageRepository
  -> delegates block creation to BlockFactory
  -> delegates rendering to EditorView
  -> delegates package downloads to PackageExporter

PreviewApp
  -> reads temporary preview data
  -> delegates rendering to LearnerView

PackageExporter
  -> builds package file lists and templates
  -> delegates ZIP bytes to ZipWriter
```

## Class Map

`src/main.js`

- `EditorApp`: controller/application class for the editor.
- `EditorApp.start()`: loads the page, binds events, and renders the first screen.
- `EditorApp.handleClick(event)`: routes toolbar, add-block, move/remove, preview, and export actions from `data-*` attributes.
- `EditorApp.handleInput(event)`: writes live `contenteditable` edits back into the page JSON.
- `EditorApp.exportPackage(type)`: asks `PackageExporter` for either `editable` or `production` ZIP output.
- `PreviewStore`: small storage service that passes unsaved page JSON to `preview.html`.
- `startEditor(mountNode)`: public startup function called by `app.js`.

`src/model.js`

- `PageRepository`: repository class for loading, saving, and resetting page JSON.
- `PageRepository.load()`: returns saved localStorage data, editable-package seed data, or `defaultPage`.
- `PageRepository.save(page)`: saves page JSON and returns a copy with `metadata.lastSaved`.
- `PageRepository.reset()`: clears the browser draft and returns starter content.
- `BlockFactory`: factory class for creating valid heading, text, or note blocks.
- `BlockFactory.create(type)`: creates a new block with starter fields.
- `BlockFactory.getLabel(type)`: returns the label shown in editor block headers.
- `createId(prefix)`: creates ids used to target blocks during editing.

`src/view.js`

- `EditorView`: view class for the authoring UI.
- `EditorView.render({ root, page, statusMessage })`: renders the toolbar, canvas, and live JSON panel.
- `EditorView.renderJson(page)`: refreshes only the JSON panel during typing.
- `LearnerView`: view class for preview and production learner output.
- `LearnerView.render({ root, page })`: renders preview/learner output.
- `escapeHtml(value)` and `escapeAttr(value)`: protect generated HTML from author-entered text.

`src/exporter.js`

- `PackageExporter`: export service class.
- `PackageExporter.downloadJson(page)`: downloads the current model as `page.json`.
- `PackageExporter.downloadPackage(page, type)`: downloads either an editable or production LMS ZIP.
- `PackageExporter.buildEditableFiles(page)`: builds the editable LMS package file list.
- `PackageExporter.buildProductionFiles(page)`: builds the production LMS package file list.
- Editable export includes the editor source, styles, `brightspace-core-bundle.js`, manifest, and page data.
- Production export includes only learner HTML, runtime JS, learner CSS, `brightspace-core-bundle.js`, manifest, and page data.

`src/preview.js`

- `PreviewApp`: controller class for `preview.html`.
- `PreviewApp.getPreviewPage()`: reads temporary preview JSON from localStorage.
- `PreviewApp.renderError()`: shows a clear message if preview data is missing.

`src/zip.js`

- `ZipWriter`: ZIP utility class.
- `ZipWriter.createBlob(files)`: receives `{ path, content }` file objects and returns an `application/zip` Blob.
- Helper methods write ZIP headers, timestamps, byte arrays, and CRC32 checksums.

## Kept Simple On Purpose

The previous architecture docs, generated slides, advanced interactions, layout builders, icon picker, and multi-file style system were removed from the basic demo. The D2L Core bundle is kept because it is part of the LMS-style UI surface, but it is treated as a vendor asset rather than app logic.
