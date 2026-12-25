#!/usr/bin/env python3
"""Check .pantry.json design files against FORMAT.md.  usage: validate.py FILE...   (exit code 1 if any file has an error)"""
import json, sys, base64

SHAPES = ('box', 'cylinder', 'ball', 'lathe', 'prism', 'tube')
FINISH = ('matte', 'gloss', 'metal', 'glass', 'frosted', 'fabric', 'wood', 'glow')

def nums(v, n=None):
    return isinstance(v, list) and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v) and (n is None or len(v) == n)

def check_shapes(shapes, where, err, warn):
    if not isinstance(shapes, list) or not shapes: return err(f'{where}: "shapes" must be a list with at least one shape')
    for i, s in enumerate(shapes):
        w = f'{where} shape {i}'
        kinds = [k for k in SHAPES if k in s]
        if len(kinds) != 1: err(f'{w}: needs exactly one of {", ".join(SHAPES)}'); continue
        k = kinds[0]; v = s[k]
        if k == 'box' and not (nums(v, 3) and min(v) > 0): err(f'{w}: box is [x, y, z], all above 0')
        if k == 'cylinder' and not (nums(v, 2) and min(v) > 0): err(f'{w}: cylinder is [diameter, height]')
        if k == 'ball' and not (isinstance(v, (int, float)) or nums(v, 3)): err(f'{w}: ball is a diameter or [x, y, z]')
        if k in ('lathe', 'prism') and not (isinstance(v, list) and len(v) >= 3 and all(nums(p, 2) for p in v)): err(f'{w}: {k} is a list of at least three [a, b] points')
        if k == 'lathe' and isinstance(v, list) and any(nums(p, 2) and p[0] < 0 for p in v): err(f'{w}: a lathe radius cannot be negative')
        if k == 'prism' and not isinstance(s.get('width'), (int, float)): err(f'{w}: a prism needs "width"')
        if k == 'tube':
            if not (isinstance(v, list) and len(v) >= 2 and all(nums(p, 3) for p in v)): err(f'{w}: tube is a list of at least two [x, y, z] points')
            if 'd' not in s: err(f'{w}: a tube needs "d"')
        for key in ('at', 'turn'):
            if key in s and not nums(s[key], 3): err(f'{w}: "{key}" is three numbers')
        if 'finish' in s and s['finish'] not in FINISH: err(f'{w}: finish "{s["finish"]}" is not one of {", ".join(FINISH)}')
        if 'text' in s and k != 'box': err(f'{w}: only a box can carry "text"')
        for key in s:
            if isinstance(s[key], str) and key not in ('color', 'finish', 'text', 'ink'): err(f'{w}: "{key}" must be a number, not the text "{s[key]}" (no units in the file)')

def validate(path):
    errs, warns = [], []
    err, warn = errs.append, warns.append
    try: d = json.load(open(path))
    except Exception as e: return [f'not valid JSON: {e}'], []
    if not str(d.get('format', '')).startswith('pantry-design/'): err('"format" must be "pantry-design/1"')
    if not isinstance(d.get('title'), str) or not d.get('title'): warn('no "title"')
    parts = d.get('parts')
    if not isinstance(parts, list): return errs + ['"parts" must be a list'], warns
    joints = {j.get('name'): j for j in d.get('joints', []) if isinstance(j, dict)}
    if len(joints) != len(d.get('joints', [])): err('joint names must be unique')
    ids = set()
    for p in parts:
        i = p.get('id'); w = f'part "{i}"'
        if not isinstance(i, str) or not i: err('a part has no "id"'); continue
        if i in ids: err(f'{w}: id used twice')
        ids.add(i)
        if not p.get('name'): err(f'{w}: no "name" for the parts list')
        if p.get('kind', 'make') not in ('buy', 'make', 'existing'): err(f'{w}: kind must be buy, make or existing')
        if p.get('kind') == 'buy' and not p.get('buy'): warn(f'{w}: kind is buy but there is no "buy" line for the shopping list')
        if 'mesh' in p:
            if p['mesh'] not in d.get('meshes', {}): err(f'{w}: mesh "{p["mesh"]}" is not in "meshes"')
            if not nums(p.get('matrix', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 16): err(f'{w}: matrix is 16 numbers')
        elif 'shapes' in p:
            check_shapes(p['shapes'], w, err, warn)
            for key in ('at', 'turn'):
                if key in p and not nums(p[key], 3): err(f'{w}: "{key}" is three numbers')
        else: err(f'{w}: needs "shapes" or "mesh"')
        for n in p.get('joints', []):
            if n not in joints: err(f'{w}: joint "{n}" is not in "joints"')
    used = {n for p in parts for n in p.get('joints', [])}
    for n, j in joints.items():
        w = f'joint "{n}"'
        if j.get('type') not in ('slide', 'turn'): err(f'{w}: type must be slide or turn')
        if not nums(j.get('axis'), 3) or not any(j.get('axis', [0])): err(f'{w}: axis is three numbers, not all 0')
        if j.get('type') == 'turn' and not nums(j.get('origin'), 3): err(f'{w}: a turn joint needs "origin"')
        v = j.get('value', 0)
        if 'limits' in j and j['limits'] is not None:
            if not nums(j['limits'], 2) or j['limits'][0] >= j['limits'][1]: err(f'{w}: limits is [low, high]')
            elif not (j['limits'][0] <= v <= j['limits'][1]): err(f'{w}: value {v} is outside its limits')
        if n not in used: warn(f'{w}: no part lists it, so it moves nothing')
    for m, g in d.get('meshes', {}).items():
        for key in ('positions',):
            if key not in g: err(f'mesh "{m}": no "{key}"')
        for key, size in (('positions', 12), ('normals', 12), ('indices', 12)):
            v = g.get(key)
            if isinstance(v, str):
                try:
                    if len(base64.b64decode(v)) % size: err(f'mesh "{m}": {key} is not a whole number of triangles or points')
                except Exception: err(f'mesh "{m}": {key} is not base64')
            elif v is not None and not nums(v): err(f'mesh "{m}": {key} must be numbers or base64')
    items = set()
    for it in d.get('items', []):
        i = it.get('id'); w = f'item "{i}"'
        if not i or i in items or i in ids: err(f'{w}: needs an id that no other item or part uses')
        items.add(i)
        if 'on' in it and it['on'] not in ids: err(f'{w}: stands on "{it["on"]}", which is not a part')
        if not nums(it.get('at', [0, 0, 0]), 3): err(f'{w}: "at" is three numbers')
        check_shapes(it.get('shapes'), w, err, warn)
    for sc in d.get('scenes', []):
        w = f'scene "{sc.get("title")}"'
        if not sc.get('title'): err('a scene has no title')
        for k, s in enumerate(sc.get('steps', [])):
            if not isinstance(s.get('t'), (int, float)) or not isinstance(s.get('for'), (int, float)): err(f'{w} step {k}: needs numbers "t" and "for"')
            kinds = [x for x in ('joint', 'item', 'part') if x in s]
            if len(kinds) != 1: err(f'{w} step {k}: needs exactly one of joint, item, part'); continue
            if 'joint' in s:
                j = joints.get(s['joint'])
                if not j: err(f'{w} step {k}: no joint "{s["joint"]}"')
                elif not isinstance(s.get('to'), (int, float)): err(f'{w} step {k}: "to" is a number')
                elif j.get('limits') and nums(j['limits'], 2) and not (j['limits'][0] - 1e-6 <= s['to'] <= j['limits'][1] + 1e-6): warn(f'{w} step {k}: drives {s["joint"]} to {s["to"]}, outside its limits')
            if 'item' in s:
                if s['item'] not in items: err(f'{w} step {k}: no item "{s["item"]}"')
                if not nums(s.get('to'), 3): err(f'{w} step {k}: a carry goes "to" [x, y, z]')
            if 'part' in s:
                if s['part'] not in ids and s['part'] not in items and not any(i.startswith(s['part'] + '.') for i in ids): err(f'{w} step {k}: no part or item "{s["part"]}"')
                if 'shift' not in s and 'opacity' not in s: err(f'{w} step {k}: needs "shift" or "opacity"')
                if 'shift' in s and not nums(s['shift'], 3): err(f'{w} step {k}: shift is three numbers')
    b = d.get('build')
    if b:
        added = set()
        for k, s in enumerate(b.get('steps', [])):
            if not s.get('title'): err(f'build step {k + 1}: no title')
            for a in s.get('adds', []):
                if a not in ids: err(f'build step {k + 1}: adds "{a}", which is not a part')
                added.add(a)
        missing = ids - added
        if b.get('steps') and missing: warn(f'no build step adds: {", ".join(sorted(missing)[:8])}{"…" if len(missing) > 8 else ""} (they appear only at the last step)')
    return errs, warns

bad = 0
for f in sys.argv[1:]:
    e, w = validate(f)
    print(('ERROR ' if e else 'ok    ') + f + (f'  ({len(w)} warnings)' if w else ''))
    for x in e: print('   error: ' + x)
    for x in w[:6]: print('   warning: ' + x)
    bad += bool(e)
sys.exit(1 if bad else 0)
