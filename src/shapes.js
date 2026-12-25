// Turns the simple shapes of a design file (box, cylinder, lathe, prism, tube, ball) into three.js meshes.
// All sizes are millimetres, z is up, and a shape is centred as the file format says (see FORMAT.md).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const DEG = Math.PI / 180;

export function finishMaterial(color, finish) {
  const c = new THREE.Color(color || '#cccccc');
  const base = { color: c, roughness: 0.8, metalness: 0 };
  switch (finish) {
    case 'gloss': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.2 });
    case 'metal': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.32, metalness: 0.9 });
    case 'glass': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6, clearcoat: 1 });
    case 'frosted': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    case 'fabric': return new THREE.MeshStandardMaterial({ ...base, roughness: 1 });
    case 'wood': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.6 });
    case 'glow': return new THREE.MeshStandardMaterial({ ...base, emissive: c, emissiveIntensity: 1 });
    default: return new THREE.MeshStandardMaterial({ ...base, roughness: 0.85 });
  }
}

// A part's look from the name of what it is made of.
export function materialFor(name, color) {
  const n = (name || '').toLowerCase();
  const c = new THREE.Color(color || '#cccccc');
  if (/steel|alumin|metal|zinc|brass|iron|chrome/.test(n)) return new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.85 });
  if (/glass|polycarbonate|acrylic|perspex/.test(n)) return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  if (/polyprop|plastic|abs|nylon|pvc|pet|rubber|acetal/.test(n)) return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  if (/mdf|paint|melamine|laminate/.test(n)) return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5 });
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }); // wood, plywood, card and anything unknown
}

function textPlane(text, w, h, ink) {
  const pxmm = 6, cw = Math.max(32, Math.round(w * pxmm)), ch = Math.max(24, Math.round(h * pxmm));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  const words = String(text).split(/\s+/);
  let best = null;
  for (let lines = 1; lines <= Math.min(3, words.length); lines++) {
    // split the words into `lines` rows of similar length
    const rows = []; const per = Math.ceil(words.length / lines);
    for (let i = 0; i < words.length; i += per) rows.push(words.slice(i, i + per).join(' '));
    let size = (ch * 0.8) / rows.length;
    g.font = `700 ${size}px system-ui, sans-serif`;
    const widest = Math.max(...rows.map(r => g.measureText(r).width));
    if (widest > cw * 0.9) size *= (cw * 0.9) / widest;
    if (!best || size > best.size) best = { size, rows };
  }
  g.font = `700 ${best.size}px system-ui, sans-serif`; g.fillStyle = ink || '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
  best.rows.forEach((r, i) => g.fillText(r, cw / 2, ch / 2 + (i - (best.rows.length - 1) / 2) * best.size * 1.08));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.userData.label = true;
  return m;
}

function geometryOf(s) {
  if (s.box) {
    const [x, y, z] = s.box, r = Math.min(s.round || 0, Math.min(x, y, z) / 2 - 0.01);
    return r > 0.2 ? new RoundedBoxGeometry(x, y, z, 3, r) : new THREE.BoxGeometry(x, y, z);
  }
  if (s.cylinder) return new THREE.CylinderGeometry(s.cylinder[0] / 2, s.cylinder[0] / 2, s.cylinder[1], 40).rotateX(90 * DEG);
  if (s.ball != null) {
    const d = Array.isArray(s.ball) ? s.ball : [s.ball, s.ball, s.ball];
    return new THREE.SphereGeometry(0.5, 32, 20).scale(d[0], d[1], d[2]);
  }
  if (s.lathe) {
    let pts = s.lathe.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.001), z));
    if (s.wall) { // an open vessel: go up the outside, then back down the inside
      const w = s.wall, inner = s.lathe.slice().reverse().map(([r, z]) => new THREE.Vector2(Math.max(r - w, 0.001), Math.max(z, w)));
      pts = pts.concat(inner);
    }
    return new THREE.LatheGeometry(pts, 48).rotateX(90 * DEG);
  }
  if (s.prism) {
    const sh = new THREE.Shape(s.prism.map(([x, z]) => new THREE.Vector2(x, z)));
    const w = s.width || 10;
    return new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }).rotateX(90 * DEG).translate(0, w / 2, 0);
  }
  if (s.tube) {
    const pts = s.tube.map(p => new THREE.Vector3(...p));
    const d = Array.isArray(s.d) ? s.d.reduce((a, b) => a + b, 0) / s.d.length : (s.d || 5);
    const curve = pts.length === 2 ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, Math.max(1, (pts.length - 1) * 12), d / 2, 20, false);
    // close the two ends
    const caps = [0, 1].map(t => { const c = new THREE.CircleGeometry(d / 2, 20); const p = curve.getPoint(t), tan = curve.getTangent(t).multiplyScalar(t ? 1 : -1);
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tan.clone().negate(), new THREE.Vector3(0, 0, 1)).setPosition(p); return c.applyMatrix4(m); });
    return mergeSimple([g, ...caps]);
  }
  return null;
}

function mergeSimple(list) {
  const pos = [], nor = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

// One group for a list of shapes. `fallback` is the colour and finish for shapes that give none.
export function buildShapes(shapes, fallback = {}) {
  const grp = new THREE.Group();
  for (const s of shapes || []) {
    const geo = geometryOf(s); if (!geo) continue;
    const mesh = new THREE.Mesh(geo, finishMaterial(s.color || fallback.color, s.finish || fallback.finish));
    mesh.castShadow = !(s.finish === 'glass'); mesh.receiveShadow = true;
    const holder = new THREE.Group(); holder.add(mesh);
    if (s.box && s.text) { const t = textPlane(s.text, s.box[0] * 0.92, s.box[1] * 0.86, s.ink); t.position.z = s.box[2] / 2 + 0.12; holder.add(t); }
    if (s.at) holder.position.set(...s.at);
    if (s.turn) holder.rotation.set(s.turn[0] * DEG, s.turn[1] * DEG, s.turn[2] * DEG, 'XYZ');
    grp.add(holder);
  }
  return grp;
}

export function decodeMesh(m) {
  const bytes = b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const g = new THREE.BufferGeometry();
  const arr = (v, T) => typeof v === 'string' ? new T(bytes(v)) : new T(v);
  g.setAttribute('position', new THREE.BufferAttribute(arr(m.positions, Float32Array), 3));
  if (m.normals) g.setAttribute('normal', new THREE.BufferAttribute(arr(m.normals, Float32Array), 3));
  if (m.indices) g.setIndex(new THREE.BufferAttribute(arr(m.indices, Uint32Array), 1));
  if (!m.normals) g.computeVertexNormals();
  return g;
}
