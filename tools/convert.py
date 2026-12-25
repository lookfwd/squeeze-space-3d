#!/usr/bin/env python3
"""Turn one 3D Builds project folder plus its --built export into a .pantry.json design file.
usage: convert.py PROJECT_DIR BUILT.json OUT.pantry.json [key=value stats...]"""
import json, re, sys, os, glob

def num(v):
    """'88 mm' -> 88, '180 deg' -> 180, '0.6 s' -> 0.6"""
    if isinstance(v, (int, float)): return v
    m = re.match(r'\s*(-?[\d.]+(?:e-?\d+)?)\s*(\w*)', str(v))
    if not m: return 0
    x = float(m.group(1)); u = m.group(2)
    return x * {'cm': 10, 'm': 1000, 'in': 25.4}.get(u, 1)

def vec(v): return [num(x) for x in v]

def part_files(proj):
    out = {}
    for f in glob.glob(os.path.join(proj, '*.part.txt')):
        s = open(f).read(); key = os.path.basename(f)[:-4]
        params = {m.group(1): m.group(2).strip() for m in re.finditer(r'^\s*(?:param|let)\s+(\w+)\s*=\s*([^\n"/]+?)(?:\s+in\s|\s*"|\s*//|$)', s, re.M)}
        name = re.search(r'part\s+"([^"]*)"', s)
        des = re.search(r'^\s*designation\s+"([^"]*)"', s, re.M)
        made = re.search(r'^\s*made by\s+(.+)$', s, re.M)
        d = des.group(1) if des else None
        if d:
            d = re.sub(r'\{(\w+)(?::\w+)?\}', lambda m: params.get(m.group(1), '\x00'), d)
            d = re.sub(r',?\s*[^,]*\x00[^,]*', '', d).strip(' ,')  # drop a phrase whose size is worked out inside the part file
        mat = re.search(r'^\s*material\s+"([^"]*)"', s, re.M)
        out[key] = dict(material=mat.group(1) if mat else '', name=name.group(1) if name else key, designation=d, bought=bool(re.search(r'^\s*bought\b', s, re.M)),
                        made=made.group(1).strip() if made else None, params=params,
                        notes=[m.group(1).strip() for m in re.finditer(r'//\s*(?:rough|why):\s*(.+)', s)])
    return out

def main():
    proj, builtf, outf = sys.argv[1:4]
    stats = dict(a.split('=', 1) for a in sys.argv[4:])
    B = json.load(open(builtf)); PF = part_files(proj)
    dj = json.load(open(os.path.join(proj, 'design.json')))
    title = stats.pop('title', None) or re.sub(r'^Pantry organizer:\s*', '', dj.get('title', ''))
    out = {"format": "pantry-design/1", "title": title[:1].upper() + title[1:], "units": "mm", "up": "z"}
    if stats: out["stats"] = stats
    # meshes, renamed m0, m1...
    mid = {k: 'm%d' % i for i, k in enumerate(B['shapes'])}
    out["meshes"] = {mid[k]: {"positions": v['positions'], "normals": v['normals'], "indices": v['indices']} for k, v in B['shapes'].items()}
    ids = [b['id'].split('#', 1)[1] for b in B['bodies']]
    inst_file = {}
    parts = []
    for b, pid in zip(B['bodies'], ids):
        pf = PF.get(b['file'], {}); inst_file[pid.split('.')[0]] = b['file']; inst_file[pid] = b['file']
        kind = 'existing' if pf.get('designation') == '' else 'buy' if pf.get('bought') else 'make'
        p = {"id": pid, "name": b['path'][-1], "mesh": mid[b['shape']], "matrix": [round(x, 5) for x in b['matrix']],
             "color": b.get('color') or '#cccccc', "material": b.get('material') or '', "grams": round(b.get('grams') or 0, 1), "kind": kind}
        if kind == 'buy' and pf.get('designation'): p["buy"] = pf['designation']
        if kind == 'make' and pf.get('made'): p["made"] = pf['made']
        parts.append(p)
    out["parts"] = parts
    # joints: which body each one moves, and what that body hangs from
    L = B['plan']['linkage']; adj = {}
    pnames = [x[0] for x in B['plan']['bodies']]  # linkage bodies: every part, plus each sub-assembly as a node of its own
    for j in L['joints']:
        a, c = j['ends'][0]['body'], j['ends'][1]['body']
        adj.setdefault(a, []).append((c, j)); adj.setdefault(c, []).append((a, j))
    parent = {None: None}; via = {}; q = [None]
    while q:
        n = q.pop(0)
        for m, j in adj.get(n, []):
            if m not in parent: parent[m] = n; via[m] = j; q.append(m)
    joints = []; jn = {}
    for body, j in via.items():
        h = j['hinges']
        if h['end'] > h['start']:
            J = B['joints'][h['start']]
            jn[body] = J['name']
            joints.append({"name": J['name'], "type": "slide" if J['slides'] else "turn", "origin": J['axis'][0], "axis": J['axis'][1],
                           "limits": J['limits'], "value": J['value'], "moves": pnames[body]})
    order = {J['name']: i for i, J in enumerate(B['joints'])}
    joints.sort(key=lambda j: order[j['name']])
    out["joints"] = joints
    for i, p in enumerate(parts):  # chain of joints from the ground to this part, outermost first
        ch = []; n = pnames.index(p['id'])
        while n is not None:
            if n in jn: ch.append(jn[n])
            n = parent.get(n)
        if ch: p["joints"] = ch[::-1]
    # groceries and scenes from the Try it tab
    tf = os.path.join(proj, 'try_it.tab.txt')
    if os.path.exists(tf):
        T = json.load(open(tf)); items = []
        try: names = {i[0]: i[1] for i in __import__('items').ITEMS}
        except Exception: names = {}
        for k, p in T.get('props', {}).items():
            if 'shapes' not in p: continue
            it = {"id": k, "name": names.get(re.sub(r'(_\d+)$', '', k), k), "at": vec(p.get('at', [0, 0, 0]))}
            if p.get('on'): it["on"] = p['on']
            if p.get('turn'): it["turn"] = vec(p['turn'])
            if p.get('opacity') is not None: it["opacity"] = p['opacity']  # a stand-in that a scene fades in later
            sh = []
            for s in p['shapes']:
                o = {}
                for kk, v in s.items():
                    if kk in ('box', 'at', 'turn'): o[kk] = vec(v)
                    elif kk == 'cylinder': o[kk] = vec(v)
                    elif kk in ('lathe', 'prism', 'tube'): o[kk] = [vec(q) for q in v]
                    elif kk in ('round', 'width', 'wall', 'ball'): o[kk] = vec(v) if isinstance(v, list) else num(v)
                    elif kk == 'd': o[kk] = vec(v) if isinstance(v, list) else num(v)
                    elif kk in ('color', 'finish', 'text', 'ink'): o[kk] = v
                sh.append(o)
            it["shapes"] = sh; items.append(it)
        out["items"] = items
        cam = T.get('camera') or {}
        if cam: out["camera"] = {"from": vec(cam.get('from', [14, 9])), "at": vec(cam.get('at', [0, 0, 400])), "span": num(cam.get('span', 1500))}
        scenes = []
        for s in T.get('scenes', []):
            steps = []
            for st in s.get('steps', []):
                o = {"t": num(st.get('t', 0)), "for": num(st.get('for', 1))}
                if st.get('button'): o["button"] = st['button']
                if 'drive' in st: o.update(joint=st['drive'], to=num(st['to']))
                elif 'carry' in st and isinstance(st.get('to'), list): o.update(item=st['carry'], to=vec(st['to']), lift=num(st.get('lift', 60)))
                elif 'change' in st and ('shift' in st or 'opacity' in st):
                    o["part"] = st['change']
                    if 'shift' in st: o["shift"] = vec(st['shift'])
                    if 'opacity' in st: o["opacity"] = st['opacity']
                else: continue
                steps.append(o)
            if steps: scenes.append({"title": s.get('title', 'Scene'), "steps": steps})
        out["scenes"] = scenes
        # a scene may drive a stand-in joint past the travel its part file gave it: widen the travel to match
        byname = {j['name']: j for j in out['joints']}
        for sc in scenes:
            for st in sc['steps']:
                j = byname.get(st.get('joint'))
                if j and j.get('limits') and None not in j['limits']:
                    j['limits'] = [min(j['limits'][0], st['to']), max(j['limits'][1], st['to'])]
    # build plan
    bf = os.path.join(proj, 'build_it.tab.txt')
    if os.path.exists(bf):
        Bt = json.load(open(bf))
        def tpl(s):
            def rep(m):
                e = m.group(1).split(' as ')[0].strip()
                mm = re.match(r'(\w+)\.(\w+)$', e)
                if mm and mm.group(2) == 'material':
                    return PF.get(inst_file.get(mm.group(1), mm.group(1) + '.part'), {}).get('material') or 'material'
                if mm:
                    v = PF.get(inst_file.get(mm.group(1), ''), {}).get('params', {}).get(mm.group(2))
                    if v: return v
                return e
            return re.sub(r'\{([^{}]+)\}', rep, s) if isinstance(s, str) else s
        def clean(o):
            if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
            if isinstance(o, list): return [clean(v) for v in o]
            return tpl(o)
        def buy(b):
            o = {k: clean(b[k]) for k in ('name', 'note', 'count', 'size') if k in b}
            files = []
            for x in b.get('pieces') or []:
                v = (x.get('part') or x.get('name') or 'piece') if isinstance(x, dict) else x
                files += v if isinstance(v, list) else [v]
            if files:
                o['pieces'] = sorted({PF.get(str(f), {}).get('name') or str(f).replace('.part', '').replace('_', ' ') for f in files})
                mat = next((PF[f]['material'] for f in files if f in PF and PF[f]['material']), '')
                if mat: o['name'] = b.get('name', '').replace('{material}', mat)
            return o
        build = {"about": tpl(Bt.get('about', '')), "buy": [buy(b) for b in Bt.get('buy', [])], "tools": clean(Bt.get('tools', [])),
                 "before": [{"title": tpl(x.get('title', '')), "note": tpl(x.get('note', ''))} for x in Bt.get('before', [])], "steps": []}
        for st in Bt.get('steps', []):
            adds = []
            for m in st.get('moves', []):
                a = m.get('add') or (m.get('on') if list(m) == ['on'] else None)
                for x in (a if isinstance(a, list) else [a] if a else []):
                    adds += [i for i in ids if i == x or i.startswith(x + '.')]
            build["steps"].append({"title": tpl(st.get('title', '')), "note": tpl(st.get('note', '')), "adds": adds})
        out["build"] = build
    if dj.get('couldInjure'): out["caution"] = "Have someone qualified check this design before it is built or used."
    json.dump(out, open(outf, 'w'), separators=(',', ':'))
    print(os.path.basename(outf), len(parts), 'parts', len(out['joints']), 'joints', len(out.get('items', [])), 'items', len(out.get('scenes', [])), 'scenes', os.path.getsize(outf) // 1024, 'KB')

main()
