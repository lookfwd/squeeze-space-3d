# The `.pantry.json` design file (pantry-design/1)

One JSON file is one design. Drop it on Pantry Studio to load it. All lengths are **millimetres**, angles are **degrees**,
times are **seconds**. Axes: **x** to the right, **y** into the cabinet (the front opening is at y = 0), **z** up, with the
cabinet's inside floor at z = 0.

```jsonc
{
  "format": "pantry-design/1",          // required
  "title": "Handled bins",
  "about": "One line shown in the View tab",
  "stats": { "fit": "38", "grab": "38", "floor": "86%" },   // optional chips; any keys
  "caution": "Shown in orange under the panels",              // optional
  "camera": { "from": [14, 9], "at": [0, -100, 420], "span": 1500 },  // from = [turn right, look down]
  "room":   { "show": true, "wallColor": "#b7c0b4" },          // optional
  "meshes": { ... }, "parts": [ ... ], "joints": [ ... ], "items": [ ... ], "scenes": [ ... ], "build": { ... }
}
```

## parts (required)

Everything that belongs to the cabinet or is added to it. A part is drawn from **shapes** (easy to write by hand)
or from a **mesh** (what the converter writes).

| key | meaning |
|---|---|
| `id` | unique name; items, joints and build steps refer to it |
| `name` | what the parts list calls it; parts with the same name, kind and note are counted together |
| `kind` | `"buy"`, `"make"` or `"existing"` (already in the kitchen; listed last, not on the shopping list) |
| `buy` | for `buy`: the line for the shopping list, such as `"Side-mount drawer runner, 300 mm"` |
| `made` | for `make`: how, such as `"saw, then drill"` |
| `material`, `color` | the material's name picks the finish (steel, plywood, MDF, polypropylene, glass, polycarbonate, ...) |
| `grams` | optional weight |
| `shapes`, `at`, `turn` | the part as a list of shapes (below), placed at `at` and turned by `turn` |
| `mesh`, `matrix` | or: the key of an entry in `meshes`, and a 16-number column-major placement |
| `joints` | names of the joints that move this part, outermost first |

`meshes` maps a key to `{ "positions", "normals", "indices" }`, each either a plain array or base64 of
little-endian float32 (positions, normals) and uint32 (indices).

## shapes

Each shape may carry `at`, `turn`, `color` and `finish` (`matte`, `gloss`, `metal`, `glass`, `frosted`, `fabric`, `wood`, `glow`).

| shape | meaning |
|---|---|
| `"box": [x, y, z]` | centred; `round` rounds its edges; `text` is written on its +z face along x, in the colour `ink` |
| `"cylinder": [d, h]` | centred, along z |
| `"ball": d` or `[x, y, z]` | centred |
| `"lathe": [[r, z], ...]` | that outline spun about z; with `wall` it is an open vessel |
| `"prism": [[x, z], ...]` | that outline, `width` wide and centred in y |
| `"tube": [[x, y, z], ...]` | a round bar through those points, `d` thick |

## joints

```json
{ "name": "bin_1_slide", "type": "slide", "origin": [0, 4, 0], "axis": [0, -1, 0], "limits": [0, 250], "value": 0 }
```

`type` is `slide` (mm along `axis`) or `turn` (degrees about `axis` through `origin`). `value` is where the joint
stands in the file as drawn. Leave `limits` out for a joint that turns freely. A part moves with every joint named in its own `joints` list. Each joint gets a slider,
and clicking a part sends its last joint to the other end of its travel.

## items

The groceries. Same shapes as parts. `"on": "part id"` stands the item on a part, in that part's own axes, so it rides
along when the part moves; without `on`, `at` is in the cabinet's axes. Items never appear in the parts list.

## scenes

```json
{ "title": "Fetch the baking powder", "steps": [
  { "t": 0.6, "for": 1.4, "joint": "bin_6_slide", "to": 230 },
  { "t": 2.6, "for": 1.6, "item": "bakpow", "to": [138, -420, 498], "lift": 60 },
  { "t": 1.0, "for": 0.5, "part": "tray_1", "shift": [0, 0, 30], "opacity": 0.3 } ] }
```

A step drives a joint to a value, carries an item to a point in the cabinet's axes, or shifts or fades a part.
Scenes are replayed as drawn motion only: there is no physics, so nothing checks that a hand or an item fits.

## build

`about`, `tools` (list of names), `before` (list of `{title, note}`), `buy` (extra shopping lines: `{name, count, size, pieces, note}`)
and `steps` (list of `{title, note, adds}`). `adds` lists the part ids that appear at that step; clicking a step shows
the cabinet as it stands then.
