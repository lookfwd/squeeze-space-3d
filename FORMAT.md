# The `.pantry.json` design file — format `pantry-design/1`

This page is the complete reference for writing a design file that Pantry Studio loads. It is written so that
another Claude session, or a person, can produce a correct file without seeing the app's code.

**One JSON file is one design**: a cabinet, the hardware added to it, the groceries in it, how things move,
and how to build it. Drop the file on the app, or add it to `designs/` (see "Making a design built in").

Check every file before you hand it over:

```bash
python3 tools/validate.py my-idea.pantry.json
```

## 1. Rules that apply everywhere

- **Numbers only.** Lengths are millimetres, angles are degrees, times are seconds. Never write `"88 mm"`; write `88`.
- **Axes** (the "cabinet axes"): **x** to the right as you face the cabinet, **y** from the front opening toward the back
  (the opening is at y = 0; things in front of the cabinet have negative y), **z** up. The inside floor of the
  cabinet is z = 0.
- **Colours** are `"#rrggbb"`.
- **`at`** is `[x, y, z]`. **`turn`** is `[rx, ry, rz]`: a turn about z, then about y, then about x, each about the
  fixed axes of whatever the thing is placed in. Use one non-zero angle at a time where you can.
- Unknown keys are ignored. Keys marked *required* must be present.
- The file is plain JSON: no comments, no trailing commas.

## 2. Top level

| key | required | meaning |
|---|---|---|
| `format` | yes | exactly `"pantry-design/1"` |
| `title` | yes | shown over the view and in the list |
| `parts` | yes | list; see section 3 |
| `about` | | one line under the title in the View tab |
| `stats` | | object of short strings shown as chips, written by you, not computed (a bare number or percentage gets the wording shown here; write units in the value, such as `"14 capsules"`, and it is shown as written): `fit` is how many of the groceries the design holds, `grab` how many can be taken without moving another item first, `floor` the share of shelf floor covered. `fit`, `grab` and `floor` get the labels "items fit", "grab-ready", "of shelf floor used"; any other key is shown as written |
| `caution` | | a sentence shown in orange, for anything that could hurt someone |
| `meshes` | | object; see section 5 |
| `joints` | | list; see section 6 |
| `items` | | list; see section 7 |
| `scenes` | | list; see section 8 |
| `build` | | object; see section 9 |
| `camera` | | `{ "from": [right, up], "at": [x, y, z], "span": mm }`. `from` is how many degrees the camera stands to the right of straight-on and how many degrees above level. `at` is the point it looks at, in cabinet axes. About 0.8 × `span` fits in the height of the view. Default: `[14, 9]`, the upper middle of the parts, `1500` |
| `room` | | `{ "show": true, "wallColor": "#b7c0b4", "wallY": mm, "floorZ": mm }`. By default the wall stands just behind the part that reaches furthest back and the floor lies under the lowest part |

## 3. Parts

A part is anything that belongs to the cabinet or is added to it. Parts make the parts list; groceries do not.

| key | required | meaning |
|---|---|---|
| `id` | yes | unique among parts and items. Letters, digits, `_` and `.` |
| `name` | yes | the line in the parts list. Parts with the same `name`, `kind`, `buy`/`made` and `material` are counted together as "6 × …" |
| `kind` | | `"buy"`, `"make"` (the default) or `"existing"` (already in the kitchen: listed under "Already there", never on the shopping list) |
| `buy` | for `buy` | what to ask for in a shop, with its size: `"Side-mount drawer runner, 300 mm"` |
| `made` | for `make` | how it is made: `"saw, then drill"` |
| `material` | | a plain name. It picks the surface (see the table below) and shows in the parts list |
| `color` | | colour of every shape that gives none; default grey |
| `grams` | | weight of one whole part, for the parts list |
| `shapes` | one of | list of shapes (section 4), in the part's own axes |
| `at`, `turn` | | where the part's own axes sit in the cabinet axes. Default: the same as the cabinet axes |
| `mesh`, `matrix` | one of | instead of `shapes`: a key of `meshes`, and a 16-number column-major matrix (translation in elements 12 to 14) from the part's own axes to cabinet axes |
| `joints` | | names of the joints this part moves with, **outermost first** (section 6) |

How a `material` name is drawn (matched anywhere in the name, case ignored):

| the name contains | drawn as |
|---|---|
| steel, alumin, metal, zinc, brass, iron, chrome | metal |
| glass, polycarbonate, acrylic, perspex | clear |
| polyprop, plastic, abs, nylon, pvc, pet, rubber, acetal | smooth plastic |
| mdf, paint, melamine, laminate | painted board |
| anything else (plywood, pine, card, …) | wood-like matte |

## 4. Shapes

Parts and items are built from the same shapes. A shape is an object with **exactly one** of the keys below, plus
optional `at`, `turn`, `color` and `finish`. `at` and `turn` place the shape in the axes of its part or item.

| shape | geometry before `at` and `turn` |
|---|---|
| `"box": [x, y, z]` | centred on the origin. `"round": r` rounds every edge |
| `"cylinder": [d, h]` | diameter `d`, height `h`, axis along z, centred on the origin |
| `"ball": d` or `[x, y, z]` | centred on the origin |
| `"lathe": [[r, z], ...]` | the outline, as radius and height, spun about the z axis. Not centred: z is as written. Start at `[0, 0]` for a closed bottom. `"wall": t` makes an open vessel `t` thick: give the outside outline from the bottom centre up to the rim |
| `"prism": [[x, z], ...]` | the outline in the x–z plane, made `"width": w` thick along y, centred in y. `width` is required |
| `"tube": [[x, y, z], ...]` | a round bar through the points (smoothly, if more than two; for sharp corners use one two-point tube per straight run). `"d"` is required |

`finish` is one of `matte` (default), `gloss`, `metal`, `glass`, `frosted`, `fabric`, `wood`, `glow`.

**Text.** A box may carry `"text": "Flour"` and `"ink": "#ffffff"`. The words are written on the box's **+z face**,
reading along **+x**, with the tops of the letters toward **+y**. To put a label on the front of a pack, add a
thin box turned to face the front:

```json
{ "box": [100, 60, 0.8], "at": [0, -35.5, 60], "turn": [90, 0, 0], "color": "#ffffff", "text": "Flour", "ink": "#22313f" }
```

Here the label is 100 wide and 60 tall, its face points to −y (the front), and it sits 0.5 mm in front of a pack
that is 70 deep (`-(70 / 2 + 0.5)`). After `turn: [90, 0, 0]` the box's own y becomes "up" and its own z points to the front.

## 5. Meshes

For parts that are easier to export than to describe. `meshes` maps a key to:

```json
{ "positions": [x0, y0, z0, x1, ...], "normals": [...], "indices": [a, b, c, ...] }
```

Triangles, in the part's own axes, counter-clockwise seen from outside. `normals` and `indices` are optional.
Each of the three may instead be a base64 string of little-endian float32 (positions, normals) or uint32 (indices).

## 6. Joints

A joint is one way of moving. Each gets a slider, and clicking a part runs the joints it hangs on.

```json
{ "name": "bin_1_slide", "type": "slide", "axis": [0, -1, 0], "limits": [0, 250], "value": 0 }
```

| key | required | meaning |
|---|---|---|
| `name` | yes | unique |
| `type` | yes | `"slide"` (mm along `axis`) or `"turn"` (degrees about `axis`, right-handed) |
| `axis` | yes | direction in **cabinet axes**, with every joint at its `value` |
| `origin` | for `turn` | a point on the turning axis, in cabinet axes, with every joint at its `value`. A slide ignores it |
| `value` | | the reading of the joint **in the pose the file draws**. Default 0 |
| `limits` | | `[low, high]`; `value` must lie inside. Leave out for a joint that turns freely, such as a turntable: `{ "name": "turntable_spin", "type": "turn", "axis": [0, 0, 1], "origin": [-135, 165, 328] }`. Its slider then runs one full turn each way |

**The file draws one pose, and joints move things away from it.** A part's `at` or `matrix` is where it is when
every joint is at its `value`. Example: doors drawn open at 105° have `"value": 105, "limits": [0, 115]`; the slider
then closes them by going to 0.

**Which parts a joint moves** is decided by each part's own `joints` list, not by the joint. A tray on a slide:
`"joints": ["tray_slide"]`. A box that sits on a turntable that sits on a sliding carriage:
`"joints": ["carriage_slide", "box_turn"]`, outermost first, and the carriage itself has `["carriage_slide"]`.
Give the same list to every part that rides along (a handle screwed to the tray, the wheels under the carriage).
Items stand `on` a part and ride with it automatically.

Other keys you may see on joints in the built-in files (`moves`) are leftovers and do nothing.

Clicking a part with one or two joints sends them to the other end: a door drawn open swings to 0, a full-turn
joint goes half a turn, anything else goes to the limit furthest from its `value`. Click again to undo.

## 7. Items (the groceries)

```json
{ "id": "flour", "name": "Flour", "on": "bin_3", "at": [40, 120, 2.5], "turn": [0, 0, 90], "shapes": [ ... ] }
```

| key | required | meaning |
|---|---|---|
| `id` | yes | unique among items and parts |
| `shapes` | yes | as in section 4. Build the item standing on z = 0 with its front toward −y |
| `at` | | where the item's origin goes |
| `on` | | a part's `id`. Then `at` and `turn` are in **that part's own axes**, and the item rides with the part. Without `on` they are in cabinet axes |
| `turn` | | `[0, 0, 90]` stands a pack a quarter turn round |
| `name` | | for your own reference |
| `opacity` | | `0` for a stand-in that a scene fades in later |

**The trap with `on`:** a part's own axes are set by its `at` and `turn` (or its `matrix`), so an item's `at` is
measured from the part's origin, not from the cabinet's. For a bin drawn with `"at": [192, 4, 328]` whose floor is
2.5 mm thick, an item in its middle is `"on": "bin", "at": [0, 160, 2.5]`. If you are unsure where a part's origin
is, leave `on` out, give `at` in cabinet axes, and accept that the item will not ride along.

An item's `turn` on a turned part is applied in the part's own axes, like `at`.

`library/items.json` holds the 38 groceries from the photo, each with its size `[width, depth, height]` and ready-made
`shapes` standing on z = 0 and facing the front, with the origin at the centre of the footprint. Copy the `shapes` and add `id`, `on`, `at` and `turn`. You may reuse the catalogue `id`.

## 8. Scenes

A scene is a button that plays a list of timed steps. Playing one first puts everything back.

```json
{ "title": "Fetch the baking powder", "steps": [
  { "t": 0.6, "for": 1.4, "joint": "bin_6_slide", "to": 230 },
  { "t": 2.6, "for": 1.6, "item": "bakpow", "to": [138, -420, 498], "lift": 60 },
  { "t": 4.8, "for": 1.4, "joint": "bin_6_slide", "to": 0 } ] }
```

Every step has `t` (when it starts) and `for` (how long it takes), and exactly one of:

| step | meaning |
|---|---|
| `"joint": name, "to": value` | drives the joint to that reading |
| `"item": id, "to": [x, y, z]` | carries the item's origin, from wherever it is when the step starts (so pull the bin out first), to that point in **cabinet axes**, arcing `"lift"` mm higher on the way. From then on it no longer rides with the part it stood on. After its last carry an item fades away: it has been taken out |
| `"part": id, "shift": [x, y, z]` | slides a part to that offset from where the file draws it (not added to earlier shifts). For motion no joint describes, such as trays going round a loop: give one step per leg of the path, each with the total offset reached |
| `"part": id, "opacity": 0..1` | fades a part or an item, for looking inside |

Scenes are drawn motion only. Nothing checks that a hand fits or that things do not pass through each other.

## 9. Build

```json
"build": {
  "about": "Hang one drawer under the middle shelf",
  "tools": ["Hand saw", "Drill"],
  "before": [ { "title": "Measure under the shelf", "note": "You need 70 mm clear." } ],
  "buy": [ { "name": "Birch plywood, 6 mm", "size": "610 x 610 mm", "count": 1, "pieces": ["Shallow drawer"], "note": "" } ],
  "steps": [ { "title": "Screw the runners under the shelf", "note": "Parallel, 400 mm apart.", "adds": ["runner_l", "runner_r"] } ]
}
```

- **`buy`** is for what is not a part: sheet stock that parts are cut from (`pieces` names them), screws, glue.
  Bought parts are already listed from `parts`, so do not repeat them here.
- **`steps[].adds`** lists the part ids that appear at that step. Clicking a step shows every part added up to and
  including it. The first step should add what is `existing`. The last step always shows everything, with the groceries.
- A new line inside a `note` is written `\n`.

## 10. The cabinet these designs share

Inside: **580 wide × 330 deep × 790 high**, so x runs −290 to 290, y from 0 to 330, z from 0 to 790. Panels are
18 thick. Two shelves, 18 thick, with their top faces at z = 328 and z = 511, which leaves three bays that are
310, 165 and 279 high. Two doors, each 306 × 826 × 18, hinged on x = ±308 and drawn open: `door_left_swing` at −105 with limits [−115, 0], `door_right_swing` at 105 with limits [0, 115].

`designs/01-open-shelves.pantry.json` is exactly this cabinet with nothing added: parts `cabinet`, `shelf_low`,
`shelf_high`, `door_left`, `door_right` (all `existing`, as meshes), joints `door_left_swing` and
`door_right_swing`, and all 38 groceries standing on the shelves. **To add an idea, copy that file**, keep its
`meshes`, those five parts and the two joints, then add your parts and rearrange the items. The cabinet's own axes are the cabinet axes, so anything standing on a shelf or the floor is `"on": "cabinet"` with `at` in cabinet axes (z = 0, 328 or 511). Keep things 20 mm clear of each side at the front, where the hinges are, and leave 5 mm between a sliding part and its neighbours. One product with a fixed and a moving half (a turntable, a basket on runners) is best written as one part. For a design that
removes the shelves, leave `shelf_low` and `shelf_high` out of `parts`.

## 11. A complete small file

`examples/wire-baskets.pantry.json` was written from this page alone, starting from the bare cabinet: two wire baskets on slides, a free-turning turntable, twelve groceries, a scene and a build plan.

`examples/under-shelf-drawer.pantry.json` is written by hand with shapes only: a cabinet from seven boxes, two
bought runners, one made drawer on a slide joint, two items riding in the drawer and one on the cabinet floor,
a scene and a build plan. Read it next to this page.

## 12. Checklist before you hand a file over

1. `python3 tools/validate.py FILE` prints `ok`.
2. No number carries a unit, and every `at`, `turn`, `axis`, `origin` and `shift` has three numbers.
3. Every part has `id`, `name` and `kind`; every `buy` part has a `buy` line with a size someone can shop for.
4. Each moving part lists its joints outermost first, and so does everything fixed to it.
5. Each joint's `value` is the pose the file draws, and lies inside its `limits`.
6. Items that should ride along have `on`, with `at` measured in that part's own axes.
7. Nothing pokes through a wall (the validator does not check geometry): x within ±290, y within 0 to 330, z within 0 to 790, less the item's own size,
   and under the shelf above it.
8. Tall items stand behind short ones only if that is the point of the design.
9. Every scene step names a joint, item or part that exists, and joint targets lie inside the limits.
10. Every part is added by some build step.
11. Load it in the app and look: front view, each scene, each build step.

## 13. Making a design built in

Put the file in `designs/` and add an entry to `designs/index.json`:

```json
{ "key": "under-shelf-drawer", "file": "12-under-shelf-drawer.pantry.json", "title": "12. Under-shelf drawer", "stats": { "fit": "38", "grab": "36", "floor": "104%" } }
```

`key` becomes the address of the design (`…/#under-shelf-drawer`); use lower-case letters, digits and hyphens.
