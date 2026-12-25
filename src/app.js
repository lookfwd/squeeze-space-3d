// Pantry Studio: loads .pantry.json design files and shows them in a lit kitchen scene,
// with moving joints, scenes, a parts list and build steps. File format: see FORMAT.md.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildShapes, decodeMesh, materialFor } from './shapes.js';

const $ = id => document.getElementById(id);
const DEG = Math.PI / 180;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// ---------- renderer and stage ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9b6ad');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 60);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.55; controls.minDistance = 0.3; controls.maxDistance = 8;

// the design lives in millimetres with z up; the world is metres with y up
const world = new THREE.Group(); world.rotation.x = -90 * DEG; world.scale.setScalar(0.001); scene.add(world);
const room = new THREE.Group(); world.add(room);
const sun = new THREE.DirectionalLight('#fff1dc', 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
scene.add(sun, sun.target);
const fill = new THREE.PointLight('#fff8ee', 0.5, 0, 2); scene.add(fill);
scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a4', 0.2));

let dirty = true; const invalidate = () => { dirty = true; };
controls.addEventListener('change', invalidate);
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); invalidate();
}
new ResizeObserver(resize).observe(canvas);

// ---------- textures for the room ----------
function tileTexture() {
  const cv = el('canvas', { width: 512, height: 512 }), g = cv.getContext('2d');
  g.fillStyle = '#b9b1a3'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const v = 188 + Math.floor(Math.random() * 14); g.fillStyle = `rgb(${v + 12},${v + 6},${v - 6})`; g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${80 + Math.random() * 50},60,0.05)`; g.fillRect(i * 256 + Math.random() * 250, j * 256 + Math.random() * 250, 2 + Math.random() * 6, 2); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const TILE = tileTexture();

// ---------- the loaded design ----------
const designs = [];           // {key, title, stats, url?, data?}
const opts = { items: true, room: true };   // what the Show boxes say; kept from one design to the next
let active = null;             // the list entry on show
let cur = null;               // the design on show: {data, parts:Map, items:Map, joints:Map, ...}
const anims = new Set();      // running animations: fn(dtSeconds) -> true when done

function jointDelta(j, value) {
  const d = value - j.value, a = new THREE.Vector3(...j.axis).normalize(), m = new THREE.Matrix4();
  if (j.type === 'slide') return m.makeTranslation(a.x * d, a.y * d, a.z * d);
  const o = new THREE.Vector3(...j.origin);
  return m.makeTranslation(o.x, o.y, o.z).multiply(new THREE.Matrix4().makeRotationAxis(a, d * DEG)).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z));
}

function pose() {
  for (const p of cur.parts.values()) {
    const m = new THREE.Matrix4().makeTranslation(p.shift.x, p.shift.y, p.shift.z);
    for (const name of p.def.joints || []) { const j = cur.joints.get(name); if (j) m.multiply(jointDelta(j.def, j.value)); }
    p.node.matrix.copy(m.multiply(p.base)); p.node.matrixWorldNeedsUpdate = true;
  }
  invalidate();
}

function clearDesign() {
  anims.clear();
  if (!cur) return;
  world.remove(cur.group); room.clear();
  cur.group.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
  cur = null;
}

function show(data) {
  clearDesign();
  data = structuredClone(data);   // the file as loaded is never changed
  const group = new THREE.Group(); world.add(group);
  cur = { data, group, parts: new Map(), items: new Map(), joints: new Map(), step: null, picked: null };
  const geos = new Map();
  for (const def of data.parts || []) {
    const node = new THREE.Group(); node.matrixAutoUpdate = false; node.userData.part = def.id;
    let base = new THREE.Matrix4();
    if (def.mesh && data.meshes?.[def.mesh]) {
      if (!geos.has(def.mesh)) geos.set(def.mesh, decodeMesh(data.meshes[def.mesh]));
      const mesh = new THREE.Mesh(geos.get(def.mesh), materialFor(def.material, def.color));
      mesh.castShadow = mesh.receiveShadow = true; if (mesh.material.transparent) mesh.castShadow = false;
      node.add(mesh);
      if (def.matrix) base.fromArray(def.matrix);
    } else if (def.shapes) {
      node.add(buildShapes(def.shapes, { color: def.color }));
      const t = def.turn || [0, 0, 0], a = def.at || [0, 0, 0];
      base.makeRotationFromEuler(new THREE.Euler(t[0] * DEG, t[1] * DEG, t[2] * DEG)).setPosition(...a);
    }
    group.add(node);
    cur.parts.set(def.id, { def, node, base, shift: new THREE.Vector3() });
  }
  for (const def of data.joints || []) {
    def.value ??= 0;
    // a joint that turns freely has no limits in the file: give its slider one turn either way
    if (!Array.isArray(def.limits) || def.limits.some(v => v == null)) def.limits = def.type === 'turn' ? [def.value - 360, def.value + 360] : [def.value - 300, def.value + 300];
    cur.joints.set(def.name, { def, value: def.value });
  }
  for (const def of data.items || []) {
    const node = buildShapes(def.shapes); node.userData.item = def.id;
    node.position.set(...(def.at || [0, 0, 0]));
    if (def.turn) node.rotation.set(def.turn[0] * DEG, def.turn[1] * DEG, def.turn[2] * DEG);
    const home = cur.parts.get(def.on)?.node || group; home.add(node);
    cur.items.set(def.id, { def, node, home, opacity: def.opacity ?? 1 });
    if (def.opacity != null && def.opacity < 1) fade(node, def.opacity);
  }
  pose(); group.updateMatrixWorld(true);
  buildRoom(); room.visible = opts.room; setVisible(); frameCamera();
  $('title').textContent = data.title || 'Untitled design';
  renderPanels();
}

function boundsMM() { // of the parts, in the design's own axes
  const b = new THREE.Box3(), inv = new THREE.Matrix4().copy(world.matrixWorld).invert();
  for (const p of cur.parts.values()) p.node.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
  if (b.isEmpty()) b.set(new THREE.Vector3(-300, 0, 0), new THREE.Vector3(300, 300, 800));
  return b;
}

function buildRoom() {
  world.updateMatrixWorld(true);
  const b = boundsMM(), r = cur.data.room || {};
  if (r.show === false) return;
  // the closed-door footprint: the cabinet's back is the largest y
  const backY = r.wallY ?? b.max.y + 1, floorZ = r.floorZ ?? b.min.z;
  const tex = TILE.clone(); tex.repeat.set(10, 10); tex.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  floor.position.set(0, backY - 3000, floorZ); floor.receiveShadow = true;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3200), new THREE.MeshStandardMaterial({ color: r.wallColor || '#b7c0b4', roughness: 0.95 }));
  wall.rotation.x = 90 * DEG; wall.position.set(0, backY, floorZ + 1600); wall.receiveShadow = true;
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(6000, 14, 90), new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.6 }));
  skirt.position.set(0, backY - 7, floorZ + 45); skirt.receiveShadow = true;
  room.add(floor, wall, skirt);
  // light from the upper front left, and a soft lamp in front of the shelves
  const c = b.getCenter(new THREE.Vector3()), toW = v => v.clone().applyMatrix4(world.matrixWorld);
  const target = toW(c); sun.target.position.copy(target); sun.position.copy(toW(new THREE.Vector3(c.x - 1500, b.min.y - 2600, b.max.z + 1700)));
  const s = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 1000 * 1.2 + 0.8;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.2, far: 9 }); sun.shadow.camera.updateProjectionMatrix();
  fill.position.copy(toW(new THREE.Vector3(c.x + 300, b.min.y - 900, c.z + 250)));
}

function frameCamera() {
  const b = boundsMM(), cam = cur.data.camera || {};
  const at = cam.at || [0, (b.min.y + b.max.y) / 2, b.max.z - Math.min(450, (b.max.z - b.min.z) / 2)];
  const span = cam.span || 1500, from = cam.from || [14, 9];
  const target = new THREE.Vector3(...at).applyMatrix4(world.matrixWorld);
  const dist = (span / 1000) / (2 * Math.tan(camera.fov * DEG / 2)) * 0.8;
  const az = from[0] * DEG, elv = from[1] * DEG;
  controls.enableDamping = false; controls.update(); controls.enableDamping = true;   // drop any glide left over from the last drag or scroll
  camera.position.set(target.x + dist * Math.sin(az) * Math.cos(elv), target.y + dist * Math.sin(elv), target.z + dist * Math.cos(az) * Math.cos(elv));
  controls.target.copy(target); controls.update(); invalidate();
}

// ---------- motion ----------
const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
function driveJoint(name, to, seconds = 0.7) {
  const j = cur.joints.get(name); if (!j) return;
  const from = j.value; let t = 0;
  const fn = dt => { t += dt; const u = Math.min(1, t / seconds); j.value = from + (to - from) * ease(u); pose(); syncSliders(); return u >= 1; };
  fn.joint = name; for (const a of anims) if (a.joint === name) anims.delete(a);
  anims.add(fn);
}

function playScene(sc) {
  resetPose();
  const steps = sc.steps.map(s => ({ ...s, started: false })); let now = 0;
  let end = Math.max(...steps.map(s => s.t + s.for));
  for (const s of steps) if (s.item) s.takes = !steps.some(x => x.item === s.item && x.t > s.t);   // the last carry of each item
  const design = cur;
  anims.add(dt => {
    if (cur !== design) return true;
    now += dt;
    for (const s of steps) {
      if (now < s.t) continue;
      const u = ease(Math.min(1, (now - s.t) / Math.max(s.for, 0.01)));
      if (s.joint) {
        const j = cur.joints.get(s.joint); if (!j) continue;
        if (!s.started) { s.from = j.value; s.started = true; } if (s.done) continue;
        j.value = s.from + (s.to - s.from) * u;
      } else if (s.item) {
        const it = cur.items.get(s.item); if (!it) continue;
        if (!s.started) { cur.group.attach(it.node); s.from = it.node.position.clone(); s.started = true; } if (s.done) continue;
        it.node.position.lerpVectors(s.from, new THREE.Vector3(...s.to), u); it.node.position.z += (s.lift || 0) * Math.sin(Math.PI * u);
        // nothing holds it up out there, so once it is out of the cabinet it fades: it has been taken away
        if (s.takes && u >= 1 && !s.done) steps.push({ t: now + 0.5, for: 0.5, part: s.item, opacity: 0, started: false }), end = Math.max(end, now + 1.1);
      } else if (s.part) {
        const it = cur.items.get(s.part);
        if (it && s.opacity != null) { fade(it.node, it.opacity + (s.opacity - it.opacity) * u); if (u >= 1) it.opacity = s.opacity; }
        const ps = it ? [] : [...cur.parts.values()].filter(p => p.def.id === s.part || p.def.id.startsWith(s.part + '.'));
        if (!s.started) { s.from = ps.map(p => p.shift.clone()); s.started = true; } if (s.done) continue;
        ps.forEach((p, i) => {
          if (s.shift) p.shift.lerpVectors(s.from[i], new THREE.Vector3(...s.shift), u);
          if (s.opacity != null) fade(p.node, 1 + (s.opacity - 1) * u);
        });
      }
      if (u >= 1) s.done = true;
    }
    pose(); syncSliders();
    return now >= end;
  });
}

// A mesh gets its own copy of its material before a fade or a highlight, and gives it back on reset.
function own(mesh) {
  if (!mesh.userData.base) { mesh.userData.base = mesh.material; mesh.userData.cast = mesh.castShadow; mesh.material = mesh.material.clone(); }
  return mesh.material;
}
function disown(node) {
  node.traverse(o => { if (o.isMesh && o.userData.base) { o.material.dispose(); o.material = o.userData.base; o.castShadow = o.userData.cast; o.userData.base = null; o.userData.alpha = null; } });
}
// Set how see-through everything under a node is. 1 is solid, 0 is gone.
function fade(node, opacity) {
  node.visible = opacity > 0.01 && (node.userData.item ? opts.items : true);
  node.traverse(o => { if (o.isMesh) { const m = own(o); if (o.userData.alpha == null) o.userData.alpha = o.userData.base.opacity; m.transparent = true; m.opacity = o.userData.alpha * opacity; m.depthWrite = opacity > 0.99 && !o.userData.base.transparent; o.castShadow = opacity > 0.5 && o.userData.cast; } });
}
function resetPose() {
  if (!cur) return;
  anims.clear();
  for (const j of cur.joints.values()) j.value = j.def.value;
  for (const p of cur.parts.values()) { p.shift.set(0, 0, 0); disown(p.node); }
  for (const it of cur.items.values()) {
    const d = it.def, t = d.turn || [0, 0, 0];
    it.home.add(it.node); it.node.position.set(...(d.at || [0, 0, 0])); it.node.rotation.set(t[0] * DEG, t[1] * DEG, t[2] * DEG);
    disown(it.node); it.opacity = d.opacity ?? 1; if (it.opacity < 1) fade(it.node, it.opacity);
  }
  cur.picked = null; document.querySelectorAll('#p-parts li.sel').forEach(x => x.classList.remove('sel'));
  setVisible(); pose(); syncSliders();
}

// click a moving part (or something standing on it) to send its joint to the other end of its travel
const ray = new THREE.Raycaster(); let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || !cur) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
  const hit = ray.intersectObject(cur.group, true).find(h => h.object.visible);
  let o = hit?.object; while (o && !o.userData.part) o = o.parent;
  const p = o && cur.parts.get(o.userData.part); const chain = p?.def.joints || []; if (!chain.length || chain.length > 2) return;
  // Where a joint goes when clicked at rest: a door swings shut, a full-turn joint goes half way round, anything else to the far end of its travel.
  const other = j => { const d = j.def, [lo, hi] = d.limits;
    if (d.type === 'turn' && Math.abs(d.value) > 1 && lo <= 0 && hi >= 0) return 0;
    if (d.type === 'turn' && hi - lo >= 360) return d.value + 180;
    return Math.abs(hi - d.value) >= Math.abs(lo - d.value) ? hi : lo; };
  const js = chain.map(n => cur.joints.get(n)), atRest = js.every(j => Math.abs(j.value - j.def.value) < 1e-3);
  // a part on two joints (slide, then turn) does them in order, and undoes them in reverse
  const seq = atRest ? js.map(j => [j, other(j)]) : js.slice().reverse().filter(j => Math.abs(j.value - j.def.value) > 1e-3).map(j => [j, j.def.value]);
  seq.forEach(([j, to], i) => setTimeout(() => { if (cur?.joints.get(j.def.name) === j) driveJoint(j.def.name, to); }, i * 750));
});

// ---------- panels ----------
const nice = s => s.replace(/[_.]+/g, ' ').replace(/^\w/, c => c.toUpperCase());
function syncSliders() {
  for (const inp of document.querySelectorAll('input[data-joint]')) {
    const j = cur.joints.get(inp.dataset.joint); if (!j) continue;
    if (document.activeElement !== inp) inp.value = j.value;
    inp.previousElementSibling.textContent = Math.round(j.value) + (j.def.type === 'turn' ? '°' : ' mm');
  }
}

function setVisible() {
  const upto = cur.step; let shown = null;
  if (upto != null) { shown = new Set(); cur.data.build.steps.slice(0, upto + 1).forEach(s => s.adds?.forEach(id => shown.add(id))); }
  const last = upto == null || upto === cur.data.build.steps.length - 1;
  for (const p of cur.parts.values()) p.node.visible = !shown || last || shown.has(p.def.id);
  for (const it of cur.items.values()) it.node.visible = opts.items && last && it.opacity > 0.01;
  invalidate();
}

function highlight(ids) {
  cur.picked = ids && ids.join() === cur.picked?.join() ? null : ids;
  for (const p of cur.parts.values()) {
    const on = cur.picked?.includes(p.def.id);
    p.node.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.label && (on || o.userData.base)) { const m = own(o); m.emissive.set(on ? '#0f8f73' : '#000000'); m.emissiveIntensity = on ? 0.55 : 1; } });
  }
  invalidate();
}

function renderPanels() {
  const d = cur.data;
  // --- View ---
  const v = $('p-view'); v.replaceChildren();
  if (d.stats) {
    // a bare number or percentage gets the pantry wording; anything else already says what it counts
    const num = x => /^[\d.]+%?$/.test(String(x).trim());
    const lab = { fit: x => num(x) ? 'items fit' : 'fit', grab: x => num(x) ? 'grab-ready' : 'to reach in', floor: x => num(x) ? 'of shelf floor used' : 'footprint' };
    v.append(el('div', { className: 'chips' }, ...Object.entries(d.stats).map(([k, val]) => el('span', {}, el('b', { textContent: val }), ' ' + (lab[k] ? lab[k](val) : k)))));
  }
  if (d.about) v.append(el('p', { textContent: d.about }));
  if (d.scenes?.length) v.append(el('h2', { textContent: 'Scenes' }), el('div', { className: 'row' }, ...d.scenes.map(sc => el('button', { className: 'btn primary', type: 'button', textContent: '▶ ' + sc.title, onclick: () => playScene(sc) }))));
  v.append(el('h2', { textContent: 'Show' }));
  const ck = (id, text, checked, fn) => el('label', { className: 'ck' }, el('input', { type: 'checkbox', id, checked, onchange: e => fn(e.target.checked) }), text);
  v.append(ck('ck-items', 'Groceries', opts.items, on => { opts.items = on; setVisible(); }), ck('ck-room', 'Kitchen wall and floor', opts.room, on => { opts.room = room.visible = on; invalidate(); }));
  if (d.joints?.length) {
    v.append(el('h2', { textContent: 'Moving parts' }));
    for (const { def: j } of cur.joints.values()) {
      const inp = el('input', { type: 'range', min: j.limits[0], max: j.limits[1], step: 'any', value: j.value });
      inp.dataset.joint = j.name;
      inp.oninput = () => { for (const a of anims) if (a.joint === j.name) anims.delete(a); cur.joints.get(j.name).value = +inp.value; pose(); syncSliders(); };
      v.append(el('label', { className: 'sl' }, nice(j.name), el('output'), inp));
    }
  }
  if (d.caution) v.append(el('p', { className: 'caution', textContent: d.caution }));
  syncSliders();

  // --- Parts ---
  const p = $('p-parts'); p.replaceChildren();
  const groups = new Map();
  for (const part of d.parts || []) {
    const key = [part.kind, part.name, part.buy || part.made || '', part.material].join('|');
    if (!groups.has(key)) groups.set(key, { ...part, ids: [], grams: 0 }); const g = groups.get(key); g.ids.push(part.id); g.grams += part.grams || 0;
  }
  const row = g => { const li = el('li', {}, el('span', { className: 'n', textContent: g.ids.length + ' ×' }), el('span', { textContent: g.name }),
      el('small', { textContent: [g.buy, g.made && 'Made by ' + g.made, g.material, g.grams > 1 ? (g.grams >= 1000 ? (g.grams / 1000).toFixed(1) + ' kg' : Math.round(g.grams) + ' g') + ' in all' : ''].filter(Boolean).join(' · ') }));
    li.dataset.ids = g.ids.join(); li.onclick = () => { highlight(g.ids); p.querySelectorAll('li').forEach(x => x.classList.toggle('sel', x === li && !!cur.picked)); }; return li; };
  const section = (title, kind) => { const gs = [...groups.values()].filter(g => (g.kind || 'make') === kind); if (gs.length) p.append(el('h2', { textContent: title }), el('ul', { className: 'pl' }, ...gs.map(row))); };
  const extra = d.build?.buy || [];
  section('What to buy', 'buy');
  if (extra.length) {
    if (![...groups.values()].some(g => g.kind === 'buy')) p.append(el('h2', { textContent: 'What to buy' }));
    p.append(el('ul', { className: 'pl' }, ...extra.map(b => el('li', {}, el('span', { className: 'n', textContent: (b.count || 1) + ' ×' }), el('span', { textContent: b.name }),
      el('small', { textContent: [Array.isArray(b.size) ? b.size.join(' × ') : b.size, b.pieces && 'Cut from it: ' + b.pieces.map(x => String(x).replace('.part', '').replace(/_/g, ' ')).join(', '), b.note].filter(Boolean).join(' · ') })))));
  }
  section('What to make', 'make'); section('Already there', 'existing');
  if (!d.parts?.length) p.append(el('p', { className: 'sub', textContent: 'This design lists no parts.' }));

  // --- Build ---
  const b = $('p-build'); b.replaceChildren(); const bd = d.build;
  if (!bd) b.append(el('p', { className: 'sub', textContent: 'This design has no build steps.' }));
  else {
    if (bd.about) b.append(el('p', { textContent: bd.about }));
    if (bd.tools?.length) b.append(el('h2', { textContent: 'Tools' }), el('p', { textContent: bd.tools.map(t => typeof t === 'string' ? t : t.name || '').filter(Boolean).join(', ') }));
    if (bd.before?.length) b.append(el('h2', { textContent: 'Before you start' }), el('ol', { className: 'st' }, ...bd.before.map(s => el('li', {}, s.title, el('small', { textContent: s.note || '' })))));
    const all = el('button', { className: 'btn', type: 'button', textContent: 'Show finished', onclick: () => { cur.step = null; setVisible(); b.querySelectorAll('li.step').forEach(x => x.classList.remove('sel')); } });
    b.append(el('h2', { textContent: 'Steps' }), el('p', { className: 'sub', style: 'padding:0', textContent: 'Click a step to see the cabinet at that stage.' }),
      el('ol', { className: 'st' }, ...bd.steps.map((s, i) => { const li = el('li', { className: 'step' }, s.title, el('small', { textContent: s.note || '' }));
        li.onclick = () => { cur.step = i; setVisible(); b.querySelectorAll('li.step').forEach(x => x.classList.toggle('sel', x === li)); }; return li; })), el('p', {}, all));
  }
  if (d.caution) b.append(el('p', { className: 'caution', textContent: d.caution }));
}

// ---------- library, loading and drag-and-drop ----------
function toast(msg, ms = 3500) { const t = $('toast'); t.textContent = msg; t.style.display = msg ? 'block' : 'none'; clearTimeout(toast.t); if (msg && ms) toast.t = setTimeout(() => t.style.display = 'none', ms); }
function renderList(active) {
  requestAnimationFrame(() => document.querySelector('#list button[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  $('list').replaceChildren(...designs.map(d => el('li', {}, el('button', { type: 'button', ariaCurrent: String(d === active), onclick: () => select(d) }, d.title,
    el('small', { textContent: d.stats ? [d.stats.fit && d.stats.fit + (/^[\d.]+$/.test(d.stats.fit) ? ' items fit' : ''), d.stats.grab && d.stats.grab + ' grab-ready', d.stats.floor && d.stats.floor + (/%$/.test(d.stats.floor) ? ' floor' : '')].filter(Boolean).join(' · ') : (d.note || '') })))));
}
async function select(d) {
  active = d; renderList(d);
  if (d.url && location.hash.slice(1) !== d.key) { try { history.replaceState(null, '', '#' + d.key); } catch { location.hash = d.key; } }
  try {
    if (!d.data) { toast('Loading…', 0); d.data = await (await fetch(d.url)).json(); }
    if (active !== d) return;
    toast(''); show(d.data);
  } catch (e) { console.error(e); toast('Could not load “' + d.title + '”: ' + e.message, 6000); }
}
function check(data) {
  if (!data || typeof data !== 'object') throw new Error('not a JSON object');
  if (!String(data.format || '').startsWith('pantry-design/')) throw new Error('its "format" is not pantry-design/1');
  if (!Array.isArray(data.parts)) throw new Error('it has no "parts" list');
}
async function addFiles(files) {
  let last = null;
  for (const f of files) {
    try { const data = JSON.parse(await f.text()); check(data); last = { key: f.name, title: data.title || f.name, stats: data.stats, note: 'from ' + f.name, data };
      const old = designs.findIndex(d => d.key === f.name && !d.url); if (old >= 0) designs.splice(old, 1); designs.unshift(last); }
    catch (e) { toast(f.name + ' is not a design file: ' + e.message, 6000); }
  }
  if (last) select(last);
}
let depth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; $('over').style.display = 'flex'; });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('over').style.display = 'none'; } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => { e.preventDefault(); depth = 0; $('over').style.display = 'none'; if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });
$('open').onclick = () => $('file').click();
$('file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
$('reset').onclick = () => resetPose();
$('home').onclick = () => cur && frameCamera();
for (const t of document.querySelectorAll('.tabs button')) t.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === t));
  document.querySelectorAll('.pane').forEach(x => x.classList.toggle('on', x.id === 'p-' + t.dataset.tab));
};

// ---------- frame loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  for (const a of [...anims]) if (a(dt)) anims.delete(a);
  controls.update();
  if (!dirty && !anims.size) return;
  dirty = false;
  renderer.render(scene, camera);
});

resize();
try {
  const index = await (await fetch('./designs/index.json')).json();
  for (const d of index) designs.push({ ...d, url: './designs/' + d.file });
  renderList(null);
  const want = decodeURIComponent(location.hash.slice(1));
  select(designs.find(d => d.key === want) || designs[0]);
} catch (e) { renderList(null); toast('No built-in designs found. Drop a .pantry.json file to begin.', 0); }
addEventListener('hashchange', () => { const d = designs.find(d => d.key === decodeURIComponent(location.hash.slice(1))); if (d && d !== active) select(d); });
// for tests and for poking around in the console
window.pantryStudio = { get current() { return cur; }, get animating() { return anims.size; }, designs, show, addFiles, THREE, camera, controls, room };
