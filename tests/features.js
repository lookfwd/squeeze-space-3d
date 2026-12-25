const { chromium } = require('playwright');
const fs = require('fs');
// usage: serve the folder (python3 -m http.server 8124), then: node tests/features.js [URL]
const URL = process.argv[2] || 'http://localhost:8124/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  const res = []; const ok = (name, pass, note = '') => { res.push((pass ? 'PASS ' : 'FAIL ') + name + (note ? '  — ' + note : '')); };
  const ev = (f, a) => p.evaluate(f, a); const wait = ms => p.waitForTimeout(ms);
  const pick = async key => { await ev(k => { location.hash = k; }, key); await p.waitForFunction(k => pantryStudio.current && pantryStudio.designs.find(d => d.key === k)?.data && document.getElementById('title').textContent, key); await wait(1500); };
  const joints = () => ev(() => Object.fromEntries([...pantryStudio.current.joints.values()].map(j => [j.def.name, +j.value.toFixed(2)])));
  // screen position of a part's centre
  const screenOf = id => ev(id => { const c = pantryStudio.current, n = c.parts.get(id).node; const THREE = pantryStudio.THREE; const b = new THREE.Box3().setFromObject(n), v = b.getCenter(new THREE.Vector3()); v.z = b.max.z; v.project(pantryStudio.camera); const r = document.getElementById('c').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, id);
  await p.goto(URL); await wait(5000);

  // --- every design: loads, scenes end where their steps say ---
  const keys = await ev(() => pantryStudio.designs.map(d => d.key));
  for (const k of keys) {
    await pick(k);
    const d = await ev(() => { const c = pantryStudio.current; return { title: c.data.title, parts: c.parts.size, vis: [...c.parts.values()].filter(x => x.node.visible).length, items: c.items.size, scenes: (c.data.scenes || []).map(s => ({ title: s.title, end: Math.max(...s.steps.map(x => x.t + x.for)), last: Object.fromEntries(s.steps.filter(x => x.joint).sort((a, b) => a.t + a.for - b.t - b.for).map(x => [x.joint, x.to])), carries: s.steps.filter(x => x.item).map(x => [x.item, x.to]), shifts: s.steps.filter(x => x.shift).length })) }; });
    ok(`${k}: loads`, d.parts > 0 && d.vis === d.parts, `${d.parts} parts, ${d.items} items`);
    for (let i = 0; i < d.scenes.length; i++) {
      const s = d.scenes[i];
      const cam0 = await ev(() => pantryStudio.camera.position.toArray().join());
      await ev(i => document.querySelectorAll('#p-view .btn.primary')[i].click(), i);
      await p.waitForFunction(() => pantryStudio.animating === 0, null, { timeout: 120000 }).catch(() => {});
      const j = await joints(); const bad = Object.entries(s.last).filter(([n, to]) => Math.abs(j[n] - to) > 0.6);
      ok(`${k}: scene “${s.title}” reaches its end pose`, bad.length === 0, bad.length ? 'off: ' + bad.slice(0, 3).map(([n, to]) => `${n} ${j[n]} not ${to}`).join(', ') : `${Object.keys(s.last).length} joints, ${s.carries.length} carried, ${s.shifts} shifts`);
      for (const id of [...new Set(s.carries.map(c => c[0]))]) { const w = await ev(id => { const c = pantryStudio.current, it = c.items.get(id); const v = new pantryStudio.THREE.Vector3(); it.node.getWorldPosition(v); c.group.worldToLocal(v); return v.toArray(); }, id); const lastTo = s.carries.filter(c => c[0] === id).at(-1)[1]; const gone = await ev(id => !pantryStudio.current.items.get(id).node.visible, id); ok(`${k}: “${id}” is lifted out to its target, then fades away`, Math.hypot(w[0] - lastTo[0], w[1] - lastTo[1], w[2] - lastTo[2]) < 2 && gone, w.map(x => Math.round(x)).join() + (gone ? '' : ' still visible')); }
      ok(`${k}: playing a scene leaves the camera alone`, cam0 === await ev(() => pantryStudio.camera.position.toArray().join()));
      const out = await ev(() => { const c = pantryStudio.current, T = pantryStudio.THREE; const box = new T.Box3(); for (const q of c.parts.values()) if (!(q.def.joints || []).length && !q.shift.length()) box.expandByObject(q.node); box.expandByScalar(0.35); return [...c.parts.values()].filter(q => q.shift.length() > 0 && !box.containsPoint(new T.Box3().setFromObject(q.node).getCenter(new T.Vector3()))).map(q => q.def.id); });
      ok(`${k}: nothing that a scene shifts ends up far outside the cabinet`, out.length === 0, out.join());
      if (i === 0) }
    await p.click('#reset'); await wait(300);
    const j = await joints(), rest = await ev(() => Object.fromEntries([...pantryStudio.current.joints.values()].map(j => [j.def.name, j.def.value])));
    const home = await ev(() => [...pantryStudio.current.items.values()].every(it => it.node.parent === it.home && it.node.position.distanceTo(new pantryStudio.THREE.Vector3(...it.def.at)) < 0.01 && it.node.visible === ((it.def.opacity ?? 1) > 0.01)) && [...pantryStudio.current.parts.values()].every(q => q.shift.length() === 0));
    ok(`${k}: “Put everything back” restores joints and items`, Object.keys(rest).every(n => Math.abs(j[n] - rest[n]) < 1e-6) && home);
  }

  // --- handled bins: mouse features ---
  await pick('handled-bins');
  let [x, y] = await screenOf('bin_5'); await p.mouse.click(x, y); await wait(2500);
  ok('click a bin: it slides out', (await joints()).bin_5_slide > 200, 'bin_5_slide ' + (await joints()).bin_5_slide);
  [x, y] = await screenOf('bin_5'); await p.mouse.click(x, y); await wait(2500);
  ok('click it again: it slides back', Math.abs((await joints()).bin_5_slide) < 0.5);
  [x, y] = await screenOf('door_left'); await p.mouse.click(x, y); await wait(2500);
  ok('click a door: it closes', Math.abs((await joints()).door_left_swing) < 0.5, 'door_left_swing ' + (await joints()).door_left_swing);
  [x, y] = await screenOf('door_left'); await p.mouse.click(x, y); await wait(2500);
  ok('click the closed door: it opens again', Math.abs((await joints()).door_left_swing + 105) < 0.5, '' + (await joints()).door_left_swing);
  const camA = await ev(() => pantryStudio.camera.position.toArray());
  await p.mouse.move(700, 430); await p.mouse.down(); await p.mouse.move(820, 400, { steps: 8 }); await p.mouse.up(); await wait(800);
  const camB = await ev(() => pantryStudio.camera.position.toArray());
  ok('drag orbits the camera', Math.hypot(camA[0] - camB[0], camA[2] - camB[2]) > 0.05);
  ok('a drag does not count as a click', Math.abs((await joints()).bin_5_slide) < 0.5 && Math.abs((await joints()).door_left_swing + 105) < 0.5);
  await p.mouse.move(700, 430); await p.mouse.wheel(0, -600); await wait(800);
  const camC = await ev(() => pantryStudio.camera.position.toArray()); const dist = c => ev(c => Math.hypot(...c.map((v, i) => v - pantryStudio.controls.target.toArray()[i])), c);
  ok('scroll zooms in', await dist(camC) < await dist(camB) - 0.05);
  await p.click('#home'); await wait(500);
  ok('“Front view” puts the camera back', (await ev(() => pantryStudio.camera.position.toArray())).every((v, i) => Math.abs(v - camA[i]) < 1e-3));
  await p.locator('input[data-joint="bin_2_slide"]').fill('180'); await wait(300);
  ok('slider moves its joint and shows the value', (await joints()).bin_2_slide === 180 && (await ev(() => document.querySelector('input[data-joint="bin_2_slide"]').previousElementSibling.textContent)) === '180 mm');
  // the bin really moved on screen, with its contents
  const moved = await ev(() => { const c = pantryStudio.current, v = new pantryStudio.THREE.Vector3(); [...c.items.values()].find(i => i.def.on === 'bin_2').node.getWorldPosition(v); c.group.worldToLocal(v); return v.y; });
  await p.click('#reset'); await wait(300);
  const back = await ev(() => { const c = pantryStudio.current, v = new pantryStudio.THREE.Vector3(); [...c.items.values()].find(i => i.def.on === 'bin_2').node.getWorldPosition(v); c.group.worldToLocal(v); return v.y; });
  ok('groceries ride along with their bin', Math.abs((back - moved) - 180) < 0.5, `moved ${(back - moved).toFixed(1)} mm`);
  // Show boxes
  await p.uncheck('#ck-items'); await wait(200);
  ok('Groceries box hides the groceries', await ev(() => [...pantryStudio.current.items.values()].every(i => !i.node.visible)));
  await p.uncheck('#ck-room'); await pick('pull-out-trays');
  ok('the Show boxes keep their setting on the next design', await ev(() => !document.getElementById('ck-items').checked && !document.getElementById('ck-room').checked && [...pantryStudio.current.items.values()].every(i => !i.node.visible) && !pantryStudio.room.visible));
  await p.check('#ck-items'); await p.check('#ck-room');
  // Parts tab
  await p.click('[data-tab=parts]'); await wait(200);
  const rows = await ev(() => [...document.querySelectorAll('#p-parts h2')].map(h => h.textContent + ':' + h.nextElementSibling.children.length));
  ok('Parts tab lists buy / make / existing', rows.length >= 2, rows.join('  '));
  const total = await ev(() => [...document.querySelectorAll('#p-parts li[data-ids]')].reduce((a, li) => a + li.dataset.ids.split(',').length, 0));
  ok('every part is counted exactly once', total === await ev(() => pantryStudio.current.parts.size), total + ' parts');
  await p.click('#p-parts li[data-ids]'); await wait(200);
  const lit = () => ev(() => { let n = 0; for (const q of pantryStudio.current.parts.values()) { let on = false; q.node.traverse(o => { if (o.isMesh && o.material.emissive?.getHex()) on = true; }); n += on; } return n; });
  const want = await ev(() => document.querySelector('#p-parts li[data-ids]').dataset.ids.split(',').length);
  ok('clicking a row lights up just those parts', await lit() === want, `${await lit()} lit, ${want} in the row`);
  await p.click('#p-parts li[data-ids]'); await wait(200);
  ok('clicking it again clears the highlight', await lit() === 0);
  // Build tab
  await p.click('[data-tab=build]'); await wait(200);
  const nsteps = await ev(() => document.querySelectorAll('li.step').length);
  await p.click('li.step >> nth=0'); await wait(200);
  const v0 = await ev(() => ({ parts: [...pantryStudio.current.parts.values()].filter(q => q.node.visible).map(q => q.def.id), items: [...pantryStudio.current.items.values()].filter(i => i.node.visible).length }));
  ok('build step 1 shows only what is there at the start', v0.parts.length < await ev(() => pantryStudio.current.parts.size) && v0.items === 0, v0.parts.join(', '));
  await p.click(`li.step >> nth=${nsteps - 1}`); await wait(200);
  ok('the last step shows everything, groceries included', await ev(() => [...pantryStudio.current.parts.values()].every(q => q.node.visible) && [...pantryStudio.current.items.values()].every(i => i.node.visible)));
  await p.click('li.step >> nth=1'); await p.click('#p-build .btn'); await wait(200);
  ok('“Show finished” shows everything', await ev(() => [...pantryStudio.current.parts.values()].every(q => q.node.visible) && [...pantryStudio.current.items.values()].every(i => i.node.visible)));
  // rotating boxes: a click slides then turns
  await pick('rotating-boxes'); [x, y] = await screenOf('box_1'); await p.mouse.click(x, y); await wait(6000);
  let j = await joints(); ok('rotating box: one click slides it to the gap and turns it', j.box_1_slide > 80 && Math.abs(j.box_1_turn - 180) < 1, `slide ${j.box_1_slide}, turn ${j.box_1_turn}`);
  // turntable
  await pick('twin-turntables'); [x, y] = await screenOf('tray_1'); await p.mouse.click(x, y); await wait(3000);
  j = await joints(); ok('turntable: a click spins it half a turn', Math.abs(Math.abs(j.tray_1_spin) - 180) < 1, 'tray_1_spin ' + j.tray_1_spin);
  // drop a file twice
  const text = fs.readFileSync(__dirname + '/../examples/under-shelf-drawer.pantry.json', 'utf8');
  const drop = async (t, name) => { const dt = await p.evaluateHandle(([t, name]) => { const d = new DataTransfer(); d.items.add(new File([t], name, { type: 'application/json' })); return d; }, [t, name]); await p.dispatchEvent('body', 'dragenter', { dataTransfer: dt }); const shown = await ev(() => getComputedStyle(document.getElementById('over')).display); await p.dispatchEvent('body', 'drop', { dataTransfer: dt }); await wait(1500); return shown; };
  const cover = await drop(text, 'under-shelf-drawer.pantry.json'); await drop(text, 'under-shelf-drawer.pantry.json');
  ok('dropping a file shows the cover, loads it, and a second drop replaces it', cover === 'flex' && (await ev(() => document.getElementById('title').textContent)).startsWith('Example') && (await ev(() => pantryStudio.designs.length)) === keys.length + 1 && (await ev(() => getComputedStyle(document.getElementById('over')).display)) === 'none');
  await drop('{"hello":1}', 'bad.json'); const t1 = await ev(() => document.getElementById('toast').textContent);
  await drop('not json at all', 'worse.json'); const t2 = await ev(() => document.getElementById('toast').textContent);
  ok('a wrong file is refused with a message and the view stays', /not a design file/.test(t1) && /not a design file/.test(t2) && (await ev(() => document.getElementById('title').textContent)).startsWith('Example'), t1);
  await ev(() => document.querySelector('#p-view .btn.primary') || document.querySelector('[data-tab=view]').click()); await p.click('[data-tab=view]');
  await ev(() => document.querySelector('#p-view .btn.primary').click()); await p.waitForFunction(() => pantryStudio.animating === 0, null, { timeout: 60000 }).catch(() => {});
  await p.click('#home'); await wait(500); // phone
  await p.setViewportSize({ width: 390, height: 800 }); await pick('handled-bins'); await wait(800); const ph = await ev(() => { const c = document.getElementById('c').getBoundingClientRect(); return { cw: Math.round(c.width), ch: Math.round(c.height), sw: document.documentElement.scrollWidth }; });
  ok('phone width: the 3D view has room and nothing overflows sideways', ph.cw >= 380 && ph.ch >= 300 && ph.sw <= 392, JSON.stringify(ph));
  ok('no script errors during the whole run', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(res.join('\n')); console.log(`\n${res.filter(r => r.startsWith('PASS')).length} passed, ${res.filter(r => r.startsWith('FAIL')).length} failed`);
  await b.close();
})();
