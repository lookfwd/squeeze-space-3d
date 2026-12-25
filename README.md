# Pantry Studio

A static web app that shows pantry-cabinet organizer designs in 3D: a lit kitchen scene with the groceries on the
shelves, sliders and clicks for everything that moves, replayable scenes, a parts and shopping list, and build steps.

- **Run it:** serve this folder with any static web server and open `index.html`
  (`python3 -m http.server` in this folder, then http://localhost:8000). It needs no build step and no internet.
  Opening `index.html` straight from disk does not work, because browsers block module scripts on `file://`.
- **Host it:** upload the folder as it is to any static host. On GitHub: Settings, Pages, deploy from the `main` branch, root folder.
- **Load a design:** pick one from the list, or drag a `.pantry.json` file onto the page.
- **Add an idea:** write a `.pantry.json` (see `FORMAT.md`, start from `designs/01-open-shelves.pantry.json`), check it with
  `python3 tools/validate.py FILE`, then drop it on the page or add it to `designs/index.json` to make it built in.

## Layout

| path | what |
|---|---|
| `index.html`, `src/app.js`, `src/shapes.js` | the app |
| `designs/` | the eleven built-in designs and `index.json`, the list the app reads |
| `examples/` | a small hand-written design to copy from |
| `FORMAT.md`, `format.html` | the file format, written so another Claude session can produce files; `format.html` is the same text as a page (`python3 tools/build-format-page.py` rebuilds it) |
| `library/items.json` | the 38 groceries with sizes and ready-made shapes |
| `tools/validate.py` | checks a design file against the format |
| `tools/convert.py` | turns a Claude 3D Builds project (its files plus a `--built` export) into a design file |
| `vendor/three/` | three.js r170 (MIT licence), the only dependency |

## Limits

The groceries are drawn shapes with name labels, not photographs of real packs. Scenes replay motion as drawn and
simulate nothing. Item sizes were estimated from one photo. Have someone qualified check a design before it is built or used.
