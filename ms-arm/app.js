// MS ARM phone app: drives the arm on screen, the real one over Bluetooth, or the studio's arm over the internet.
// The arm model and its geometry come from the site's own arm-studio-model.js, so there is one arm everywhere.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildArm, buildCell, beltTex, mesh, BINS, BELT, CUBE, COLORS, DEG, fk, ik, jointsOk, surfaceAt, clamp, lerp } from '/arm-studio-model.js?v=6';
import { WORDS } from './words.js?v=1';
import * as login from './login.js?v=1';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };

/* ---------- words ---------- */
const CFG = Object.assign({lang: '', speed: 60, hand: false}, read('msarm.phone.v1', {}));
const keep = () => save('msarm.phone.v1', CFG);
if (!['en', 'fr', 'ar'].includes(CFG.lang)) CFG.lang = {fr: 'fr', ar: 'ar'}[(read('msarm.settings.v1', {}).lang || navigator.language || 'en').slice(0, 2)] || 'en';
const t = (s, v) => {
  const w = WORDS[s];
  let r = CFG.lang === 'fr' ? w?.[0] || s : CFG.lang === 'ar' ? w?.[1] || s : s;
  if (v) for (const k in v) r = r.replace(`{${k}}`, v[k]);
  return r;
};
const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
function words() {
  document.documentElement.lang = CFG.lang;
  document.documentElement.dir = CFG.lang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-t]').forEach(e => put(e, t(e.dataset.t)));
  $$('#lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === CFG.lang));
  $('nav .mid').setAttribute('aria-label', t('Drive the arm'));
  $('#stick').setAttribute('aria-label', t('Turn and reach'));
  $('#lift').setAttribute('aria-label', t('Height'));
  $('#code').setAttribute('aria-label', t('Studio code'));
}
let toastT = 0;
function toast(s, act, run) {
  const b = $('#toast'); b.textContent = t(s);
  if (act) { const a = document.createElement('button'); a.type = 'button'; a.textContent = t(act); a.onclick = () => { b.classList.remove('on'); run(); }; b.append(a); }
  b.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove('on'), act ? 6000 : 3200);
}
// a small dialog; resolves to true when the person agrees
function dialog(title, body, ok, no) {
  const d = $('#dlg'); put($('#dT'), title); $('#dB').replaceChildren(...body);
  put($('#dOk'), ok); $('#dNo').hidden = !no; put($('#dNo'), no || '');
  d.returnValue = ''; d.showModal();
  return new Promise(k => d.onclose = () => k(d.returnValue === 'ok'));
}
const el = (tag, p = {}, ...kids) => { const e = Object.assign(document.createElement(tag), p); e.append(...kids); return e; };

/* ---------- state ----------
   yaw, sh, el in degrees, grip 0 shut to 1 open. cur is where the arm is, tgt where it is going. */
const LIM = {yaw: [-45, 45], sh: [30, 150], el: [-80, 40]};
const HOME = {yaw: 0, sh: 100, el: -10, grip: 1};
const VMAX = {yaw: 95, sh: 80, el: 80, grip: 1.6}, J3 = ['yaw', 'sh', 'el'];
const st = {cur: {...HOME}, tgt: {...HOME}, vel: {yaw: 0, sh: 0, el: 0, grip: 0}, stop: false, mode: '', cubes: [], held: null, belt: false, sorted: [0, 0, 0], see: -1, time: 0};
const speed = () => CFG.speed / 100;
const LINK = {kind: 'sim'};                                   // sim, ble or studio
const sim = () => LINK.kind === 'sim';

/* ---------- 3D ---------- */
const scene = new THREE.Scene();
let gl, A, controls, cell, view = '', wake = 2;
const camera = new THREE.PerspectiveCamera(26, 1, .05, 80);
// where each page looks from: direction, what it looks at, and how much must fit (half height, half width)
const CAMS = {
  home: {d: [4.2, 2.1, 7.6], t: [.86, 1.45, 0], h: 1.62, w: 1.8}, moves: {d: [5.4, 2.1, 6.6], t: [.86, 1.62, 0], h: 1.85, w: 2},
  drive: {d: [4.9, 3.6, 6.6], t: [1.2, .72, 0], h: 2.05, w: 2.35}, sort: {d: [4.6, 4.1, 6.4], t: [1.25, 1.05, 0], h: 1.95, w: 2.45}
};
const cubeGeo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 3, .03);
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({color: 0xd9dce1, roughness: .95}));
floor.rotation.x = -Math.PI / 2; floor.position.y = -.004; floor.visible = false; floor.receiveShadow = true;
function make3D() {
  gl = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = .8;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .7;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(3, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 18}); key.shadow.normalBias = .02; key.shadow.radius = 5; scene.add(key);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({opacity: .16})); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g, floor);
  A = buildArm('#f0560c', '/files/ms-parts.bin?v=2'); scene.add(A.arm); A.ready.then(() => wake = 2, () => toast('Could not load the arm. Check the connection.'));
  cell = buildCell(); scene.add(cell.cell);
  controls = new OrbitControls(camera, gl.domElement);
  Object.assign(controls, {enablePan: false, minPolarAngle: .15, maxPolarAngle: 1.5, minDistance: 3, maxDistance: 22, enableDamping: false});
  controls.addEventListener('change', () => wake = 1);
}
const usesCell = () => !(LINK.kind === 'ble' && st.mode !== 'sort' && view !== 'sort') && (view === 'drive' || view === 'sort' || VR.on || (view === 'moves' && st.mode === 'play' && MV[sel]?.cube));
function show(name) {                                         // the one picture moves to the page that is open
  const slot = $(`[data-view="${name}"]`); view = slot ? name : '';
  if (!slot || !gl) return;
  slot.append(gl.domElement); const c = CAMS[name];
  camera.position.set(...c.d).add(new THREE.Vector3(...c.t)); controls.target.set(...c.t);
  controls.enabled = name === 'drive' || name === 'sort';
  gl.domElement.style.touchAction = controls.enabled ? 'none' : 'auto';
  fit(true);
}
let fitW = 0, fitH = 0;
function fit(force) {
  const box = VR.on ? $('#vr') : gl.domElement.parentElement; if (!box) return;
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h || (!force && w === fitW && h === fitH)) return;
  fitW = w; fitH = h; gl.setPixelRatio(Math.min(devicePixelRatio, VR.on ? 1.6 : 2)); gl.setSize(w, h); wake = 1;
  if (VR.on || !CAMS[view]) return;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const c = CAMS[view], tan = Math.tan(camera.fov * DEG / 2), dist = Math.max(c.h / tan, c.w / (tan * camera.aspect));
  camera.position.sub(controls.target).setLength(dist).add(controls.target); controls.update();
}

/* ---------- cubes ---------- */
const tcp = () => A.tcpObj.getWorldPosition(new THREE.Vector3());
function addCube(ci, x, y, z) {
  const m = mesh(cubeGeo, new THREE.MeshStandardMaterial({color: COLORS[ci], roughness: .42})); m.position.set(x, y, z); m.rotation.y = (Math.random() - .5) * .2; scene.add(m);
  const c = {m, ci, state: 'belt', vy: 0}; st.cubes.push(c); return c;
}
function dropCube(c) { scene.remove(c.m); c.m.material.dispose(); st.cubes = st.cubes.filter(x => x !== c); if (st.held === c) st.held = null; }
function clearCubes() { [...st.cubes].forEach(dropCube); BINS.forEach(b => b.count = 0); }
function spawn() {
  if (st.cubes.some(c => c.state === 'belt' && c.m.position.z < BELT.z0 + .95)) return false;
  addCube(Math.floor(Math.random() * 3), BELT.x + (Math.random() - .5) * .12, BELT.top + CUBE / 2, BELT.z0 + .25); return true;
}
const atPick = () => st.cubes.find(c => c.state === 'belt' && c.m.position.z >= BELT.pickZ - .02 && c.m.position.z < BELT.pickZ + .4);
function grab() {
  if (st.held || !sim() || st.tgt.grip > .5) return;
  const p = tcp(); let best = null, bd = .2;
  for (const c of st.cubes) { const q = c.m.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < .18) { bd = d; best = c; } }
  if (best) { best.state = 'held'; best.vy = 0; st.held = best; buzz(12); }
}
function letGo() { const c = st.held; if (c) { st.held = null; c.state = 'fall'; c.vy = 0; } }
function moveCubes(dt) {
  const v = st.belt && !st.stop ? .5 : 0; if (v) beltTex.offset.y += v * dt * 9 / (BELT.z1 - BELT.z0);
  for (const c of [...st.cubes]) {
    const p = c.m.position;
    if (c.state === 'held') { p.copy(tcp()); c.m.rotation.y = st.cur.yaw * DEG; }
    else if (c.state === 'belt') {
      p.z += v * dt;
      const ahead = st.cubes.filter(o => o !== c && o.state === 'belt' && o.m.position.z > p.z).reduce((m, o) => Math.min(m, o.m.position.z), Infinity);
      if (ahead - p.z < CUBE + .04) p.z = ahead - CUBE - .04;
      if (p.z > BELT.z1) c.state = 'fall';
    } else if (c.state === 'fall') {
      c.vy -= 5.4 * dt; p.y += c.vy * dt * 1.6;
      const bin = BINS.find(b => Math.abs(p.x - b.x) <= b.size / 2 && Math.abs(p.z - b.z) <= b.size / 2);
      const y = bin ? .05 + CUBE / 2 + Math.floor(bin.count / 4) * CUBE : surfaceAt(p.x, p.z) + CUBE / 2;
      if (p.y > y) continue;
      p.y = y;
      if (bin) {
        const [ox, oz] = [[-1, -1], [1, -1], [-1, 1], [1, 1]][bin.count % 4].map(q => q * .13), a = bin.yaw * DEG;
        bin.count++; c.state = 'bin'; c.bin = bin; p.x = bin.x + ox * Math.cos(a) + oz * Math.sin(a); p.z = bin.z - ox * Math.sin(a) + oz * Math.cos(a); c.m.rotation.y = a;
        const mine = st.cubes.filter(x => x.bin === bin);     // a full box is emptied
        if (mine.length >= 8) setTimeout(() => { mine.forEach(dropCube); bin.count = 0; wake = 1; }, 900);
      } else c.state = Math.abs(p.x - BELT.x) <= BELT.w / 2 && p.z >= BELT.z0 && p.z <= BELT.z1 ? 'belt' : 'table';
    }
  }
}

/* ---------- motion ---------- */
function clearance(j) {                                       // how deep a pose is inside the table, belt or a box
  if (!jointsOk(j)) return Infinity;
  const f = fk(j);
  return Math.max(0, surfaceAt(f.x, f.z) + (st.held ? CUBE / 2 + .01 : .1) - f.y) + Math.max(0, surfaceAt(f.wx * Math.cos(j.yaw * DEG), -f.wx * Math.sin(j.yaw * DEG)) - f.wy + .1);
}
let ctlT = -9;                                                // when this phone last moved the arm, for the studio link
function aim(j, force) {
  const n = {...st.tgt, ...j}; for (const k of J3) n[k] = clamp(n[k], ...LIM[k]); n.grip = clamp(n.grip, 0, 1);
  if (!force) { const c = clearance(n); if (c > 0 && !(isFinite(c) && c <= clearance(st.tgt) + 1e-6)) return false; }
  st.tgt = n; ctlT = st.time; wake = 1; return true;
}
function jog(dYaw, dR, dY) {                                  // move the tool, sliding along a limit when one way is blocked
  const f = fk(st.tgt);
  for (const [a, b, c] of [[dYaw, dR, dY], [dYaw, dR, 0], [dYaw, 0, dY], [0, dR, dY], [dYaw, 0, 0], [0, dR, 0], [0, 0, dY]]) {
    if (!a && !b && !c) continue;
    const j = ik(clamp(st.tgt.yaw + a, ...LIM.yaw), f.r + b, f.y + c);
    if (j && aim({...j, grip: st.tgt.grip})) return true;
  }
  return false;
}
function servo(dt) {
  if (st.stop) { for (const k in st.vel) st.vel[k] = 0; return; }
  for (const k in VMAX) {
    const top = VMAX[k] * speed(), err = st.tgt[k] - st.cur[k];
    st.vel[k] += clamp(clamp(err * 5, -top, top) - st.vel[k], -top * 5 * dt, top * 5 * dt);
    let n = st.cur[k] + st.vel[k] * dt;
    if ((err > 0 && n > st.tgt[k]) || (err < 0 && n < st.tgt[k])) { n = st.tgt[k]; st.vel[k] = 0; }
    st.cur[k] = n;
  }
  if (st.held) st.cur.grip = Math.max(st.cur.grip, (CUBE / 2 - .035) / .295);
}
const there = (tol = .8) => J3.every(k => Math.abs(st.tgt[k] - st.cur[k]) < tol) && (st.held || Math.abs(st.tgt.grip - st.cur.grip) < .04);
function hold() { st.tgt = {...st.cur}; for (const k in st.vel) st.vel[k] = 0; }
// true when the person may move the arm now; says why not otherwise
function may() {
  if (st.stop) { toast('Release the stop first'); return false; }
  if (LINK.kind === 'studio' && !RM.drive) { toast('The studio has not allowed driving'); return false; }
  return !(LINK.kind === 'ble' && !BLE.ready);
}
function byHand() { if (st.mode) endMode(); }                 // touching the controls ends sorting or a move
function setGrip(open) {
  st.tgt.grip = open ? 1 : 0; ctlT = st.time; wake = 1; buzz(12);
  if (sim()) open ? letGo() : setTimeout(grab, 280);
}

/* ---------- sorting ---------- */
const S = {at: '', t: 0, spawn: 0, cube: null, pick: null};
const toward = (yaw, r, y, grip) => { const j = ik(yaw, r, y); if (j) { st.tgt = {...j, grip}; ctlT = st.time; } return !!j; };
function startSort() {
  if (!may()) return;
  if (LINK.kind === 'studio') { if (!RM.auto) RM.send({t: 'cmd', a: 'auto'}); return; }
  endMode(); st.sorted = [0, 0, 0]; st.see = -1; st.mode = 'sort'; wake = 1;
  if (LINK.kind === 'ble') { ble('A1'); return; }
  letGo(); Object.assign(S, {at: 'back', t: 0, spawn: 99}); st.belt = true; toward(0, BELT.x, BELT.top + .95, 1);
}
function stepSort(dt) {
  const y = BELT.top + CUBE / 2, go = s => { S.at = s; S.t = 0; };
  S.t += dt; S.spawn += dt; if (S.spawn > 4.5 && spawn()) S.spawn = 0;
  if (S.at === 'look') {
    st.belt = true; const c = atPick(); if (!c) return;
    const p = c.m.position; st.belt = false; S.cube = c; st.see = c.ci; S.pick = [Math.atan2(-p.z, p.x) / DEG, Math.hypot(p.x, p.z)];
    if (toward(...S.pick, y + .6, 1)) go('above');
  } else if (S.at === 'above') { if (there()) { toward(...S.pick, y, 1); go('down'); } }
  else if (S.at === 'down') { if (there(.5)) { st.tgt.grip = 0; go('grip'); } }
  else if (S.at === 'grip') {
    if (S.t > .25) grab();
    if (st.held && S.t > .45) { toward(...S.pick, y + .75, 0); go('lift'); } else if (S.t > 1.5) { toward(0, BELT.x, BELT.top + .95, 1); go('back'); }
  } else if (S.at === 'lift') { if (there()) { const b = BINS[S.cube.ci]; toward(b.yaw, b.r, b.h + .8, 0); go('carry'); } }
  else if (S.at === 'carry') { if (there()) { st.tgt.grip = 1; go('drop'); } }
  else if (S.at === 'drop') {
    if (S.t > .15) letGo();
    if (S.t > .45) { st.sorted[S.cube.ci]++; st.see = -1; buzz(8); toward(0, BELT.x, BELT.top + .95, 1); go('back'); }
  } else if (there(1.5)) go('look');
}

/* ---------- saved moves ---------- */
const MK = 'msarm.phone.moves.v1', D = (yaw, sh, el, grip, wait = .3) => ({yaw, sh, el, grip, wait});
function firstMoves() {
  const y = BELT.top + CUBE / 2, g = BINS[1], q = (yaw, r, h, grip, wait) => ({...ik(yaw, r, h), grip, wait});
  return [
    {name: 'Wave', loop: false, steps: [D(0, 112, 20, 1), D(-22, 112, 30, 0, 0), D(22, 112, 30, 1, 0), D(0, 100, -10, 1)]},
    {name: 'Pick and place', loop: true, cube: true, steps: [q(0, BELT.x, y + .7, 1, .2), q(0, BELT.x, y, 1, .2), q(0, BELT.x, y, 0, .5), q(0, BELT.x, y + .8, 0, .1), q(g.yaw, g.r, g.h + .8, 0, .2), q(g.yaw, g.r, g.h + .8, 1, .5), {...HOME, wait: .4}]},
    {name: 'Show the arm', loop: false, steps: [D(-35, 120, 10, 1), D(35, 120, 10, 1), D(0, 80, 10, 0), D(0, 120, -50, 1), D(0, 100, -10, 1)]}
  ];
}
const okStep = s => s && J3.every(k => isFinite(s[k]));
let MV = read(MK, null), sel = 0;
MV = Array.isArray(MV) ? MV.filter(m => m && Array.isArray(m.steps) && m.steps.length && m.steps.every(okStep)) : firstMoves();
const saveMV = () => save(MK, MV);
const P = {i: 0, wait: -1};
const mvName = m => m.name.replace(/^Move(?= \d+$)/, t('Move')).replace(/^.*$/, s => WORDS[s] ? t(s) : s);
const many = m => t(m.loop ? '{n} steps, repeats' : '{n} steps', {n: m.steps.length});
function play(i) {
  if (!MV[i] || !may()) return;
  endMode(); sel = i; st.mode = 'play'; P.i = 0; P.wait = -1; draw();
  if (sim() && MV[i].cube) { if (st.held) letGo(); if (!atPick()) addCube(1, BELT.x, BELT.top + CUBE / 2, BELT.pickZ + .02); }
  aim(MV[i].steps[0], true);
}
function stepPlay(dt) {
  const m = MV[sel], s = m?.steps[P.i]; if (!s) return endMode();
  ctlT = st.time;
  if (P.wait < 0) { if (there(LINK.kind === 'studio' ? 2 : .6)) { P.wait = 0; s.grip < .5 ? grab() : letGo(); } return; }
  P.wait += dt; if (P.wait < (s.wait || 0)) return;
  if (++P.i >= m.steps.length) {
    if (!m.loop) { endMode(); toast('Move finished'); return; }
    P.i = 0; if (m.cube && sim() && !atPick()) addCube(Math.floor(Math.random() * 3), BELT.x, BELT.top + CUBE / 2, BELT.pickZ + .02);
  }
  P.wait = -1; aim(m.steps[P.i], true);
}
// the short job behind "Pick up a cube": three poses, then the arm is yours with the cube in it
function pickOne() {
  endMode(); if (st.held) letGo();
  const c = atPick() || addCube(Math.floor(Math.random() * 3), BELT.x, BELT.top + CUBE / 2, BELT.pickZ + .02), p = c.m.position, y = BELT.top + CUBE / 2;
  const a = [Math.atan2(-p.z, p.x) / DEG, Math.hypot(p.x, p.z)], q = (h, grip, wait) => ({...ik(...a, h), grip, wait});
  st.mode = 'pick'; P.i = 0; P.wait = -1; P.list = [q(y + .6, 1, 0), q(y, 1, .05), q(y, 0, .45), q(y + .9, 0, 0)]; aim(P.list[0], true);
}
function stepPick(dt) {
  if (P.wait < 0) { if (there(.5)) { P.wait = 0; grab(); } return; }
  P.wait += dt; if (P.wait < P.list[P.i].wait) { grab(); return; }
  if (++P.i >= P.list.length) { st.mode = ''; return; }
  P.wait = -1; aim(P.list[P.i], true);
}
function endMode() {
  const was = st.mode; st.mode = ''; st.belt = false; st.see = -1; if (!was) return;
  if (LINK.kind === 'ble' && was === 'sort') { BLE.sync = 1.2; ble('A0'); }
  hold(); ctlT = st.time; wake = 1; draw();
}

/* ---------- recording ---------- */
const REC = {on: false, steps: []};
function recUI() {
  $('#rec').hidden = !REC.on; $('.ways').hidden = REC.on; if (!REC.on) return;
  put($('#recTxt'), t(REC.steps.length === 1 ? '1 step' : REC.steps.length ? '{n} steps' : 'Move the arm, then add a step', {n: REC.steps.length})); put($('#recAdd'), t('Add step {n}', {n: REC.steps.length + 1}));
}
$('#mNew').onclick = () => { byHand(); REC.on = true; REC.steps = []; recUI(); go('drive'); };
$('#recNo').onclick = () => { REC.on = false; recUI(); };
$('#recAdd').onclick = () => {
  if (REC.steps.length >= 60) return; const r = v => Math.round(v * 10) / 10, c = st.tgt;
  REC.steps.push({yaw: r(c.yaw), sh: r(c.sh), el: r(c.el), grip: c.grip > .5 ? 1 : 0, wait: .3}); buzz(12); recUI();
};
$('#recOk').onclick = async () => {
  if (REC.steps.length < 2) { toast('Add two steps first'); return; }
  let n = 1; while (MV.some(m => m.name === 'Move ' + n)) n++;
  const name = await askName(t('Move') + ' ' + n); if (name == null) return;
  MV.push({name: name === t('Move') + ' ' + n ? 'Move ' + n : name, loop: false, steps: REC.steps}); sel = MV.length - 1; saveMV();
  REC.on = false; recUI(); go('moves'); toast('Move saved');
};
async function askName(v) {
  const i = el('input', {type: 'text', maxLength: 28, value: v, ariaLabel: t('Name')}), w = dialog(t('Name'), [i], t('Save'), t('Cancel')); i.select();
  return await w ? i.value.trim() || v : null;
}

/* ---------- the real arm over Bluetooth (HM-10 or a Nordic UART) ----------
   Same lines as the studio, see files/ms_arm.ino. The phone moves nothing until the arm has said where it is. */
const HM10 = '0000ffe0-0000-1000-8000-00805f9b34fb', NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const BLE = {dev: null, chr: null, ready: false, q: [], next: '', last: '', busy: false, t: 0, hT: 0, sync: 0, slow: false};
const LK = read('msarm.link.v1', {}), CAL = {B: {off: 90, dir: 1, min: 0, max: 180}, S: {off: 0, dir: 1, min: 15, max: 165}, E: {off: 90, dir: 1, min: 10, max: 170}};
for (const k in CAL) Object.assign(CAL[k], LK.cal?.[k]);     // the studio's servo calibration, when it was set in this browser
const GEAR = {B: 2, S: 1, E: 1}, G0 = LK.gClosed ?? 80, G1 = LK.gOpen ?? 30;
const deg = (k, v) => Math.round(clamp(CAL[k].off + CAL[k].dir * GEAR[k] * v, CAL[k].min, CAL[k].max));
const joint = (k, d) => (d - CAL[k].off) / ((CAL[k].dir || 1) * GEAR[k]);
const pose = j => `B${deg('B', j.yaw)} S${deg('S', j.sh)} E${deg('E', j.el)} G${Math.round(lerp(G0, G1, clamp(j.grip, 0, 1)))}`;
function ble(line) { if (line === 'X') { BLE.q.length = 0; BLE.next = ''; } BLE.q.push(line); pump(); }
async function pump() {
  if (BLE.busy || !BLE.chr) return; BLE.busy = true;
  try {
    while (BLE.chr && (BLE.q.length || BLE.next)) {
      let l = BLE.q.shift(); if (l == null) { l = BLE.next; BLE.next = ''; }
      const d = new TextEncoder().encode(l + '\n');
      for (let i = 0; i < d.length && BLE.chr; i += 20) { const c = BLE.chr, p = d.slice(i, i + 20); c.properties?.writeWithoutResponse || !c.writeValue ? await c.writeValueWithoutResponse(p) : await c.writeValue(p); }
    }
  } catch { BLE.fail = (BLE.fail || 0) + 1; if (BLE.fail > 3) unlink(true); }
  BLE.busy = false; if (BLE.chr && BLE.q.length) setTimeout(pump, 30);
}
function heard(l) {
  let m; BLE.fail = 0;
  if ((m = /^P B(\d+) S(\d+) E(\d+) G(\d+)$/.exec(l))) {
    if (BLE.ready && st.mode !== 'sort' && !(BLE.sync > 0)) return;
    if (!BLE.told) return;
    st.cur = {yaw: joint('B', +m[1]), sh: joint('S', +m[2]), el: joint('E', +m[3]), grip: G0 === G1 ? 1 : clamp((m[4] - G0) / (G1 - G0), 0, 1)}; hold(); BLE.last = pose(st.cur); wake = 1;
    if (st.mode !== 'sort') BLE.sync = 0;
    if (!BLE.ready) { BLE.ready = true; LINK.kind = 'ble'; clearCubes(); toast('Connected'); buzz(20); draw(); }
  } else if (/^MS ARM \d+ U/.test(l)) { if (!BLE.told) { BLE.told = true; ble(st.stop ? 'X' : 'R'); ble('L0'); ble('A0'); } }
  else if ((m = /^SEE ([RGB])$/.exec(l))) st.see = 'RGB'.indexOf(m[1]);
  else if ((m = /^SORTED ([RGB])$/.exec(l))) { st.sorted['RGB'.indexOf(m[1])]++; st.see = -1; buzz(8); }
  else if ((m = /^BELT ([01])$/.exec(l))) st.belt = m[1] === '1';
  else if ((l === 'SORT 0' || l === 'LOST' || l === 'READY') && st.mode === 'sort') { st.mode = ''; st.belt = false; BLE.sync = 1.2; }
}
async function findBle() {
  if (BLE.dev) { unlink(); return; }
  if (!navigator.bluetooth) { toast('No Bluetooth here. Use Chrome on Android.'); return; }
  let dev;
  try { dev = await navigator.bluetooth.requestDevice({filters: [{services: [HM10]}, {services: [NUS]}, {namePrefix: 'HM'}, {namePrefix: 'BT'}, {namePrefix: 'MLT'}, {namePrefix: 'MS'}], optionalServices: [HM10, NUS]}); }
  catch (e) { if (e.name !== 'NotFoundError') toast('Could not connect. Try again next to the arm.'); return; }
  leaveStudio(); endMode(); Object.assign(BLE, {dev, ready: false, told: false, q: [], next: '', last: '', sync: 0, fail: 0}); draw();
  try {
    const g = await dev.gatt.connect(); let tx, rx;
    try { rx = tx = await (await g.getPrimaryService(HM10)).getCharacteristic('0000ffe1-0000-1000-8000-00805f9b34fb'); }
    catch { const s = await g.getPrimaryService(NUS); tx = await s.getCharacteristic('6e400002-b5a3-f393-e0a9-e50e24dcca9e'); rx = await s.getCharacteristic('6e400003-b5a3-f393-e0a9-e50e24dcca9e'); }
    let buf = ''; const dec = new TextDecoder(); await rx.startNotifications();
    rx.addEventListener('characteristicvaluechanged', e => { buf += dec.decode(e.target.value); let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (l) heard(l); } if (buf.length > 300) buf = ''; });
    dev.addEventListener('gattserverdisconnected', () => { if (BLE.dev === dev) unlink(true); }, {once: true});
    if (BLE.dev !== dev) { g.disconnect(); return; }
    BLE.chr = tx; ble('?');
    for (let i = 0; i < 12 && BLE.dev === dev && !BLE.ready; i++) { await new Promise(k => setTimeout(k, 500)); if (i === 5 && !BLE.told) ble('?'); }
    if (BLE.dev === dev && !BLE.ready) { unlink(); toast('The arm did not answer. Upload the arm program in the studio first.'); }
  } catch { if (BLE.dev === dev) unlink(); toast('Could not connect. Try again next to the arm.'); }
}
async function unlink(lost) {
  const d = BLE.dev, was = BLE.ready, sorting = st.mode === 'sort'; if (!d) return;
  if (!lost && was && sorting) { ble('A0'); await new Promise(k => setTimeout(k, 150)); }
  Object.assign(BLE, {dev: null, chr: null, ready: false, q: [], next: ''}); st.mode = ''; st.belt = false; if (LINK.kind === 'ble') LINK.kind = 'sim';
  hold(); try { d.gatt.disconnect(); } catch {}
  if (was) toast('The link closed'); draw();
}
function stepBle(dt) {
  if (LINK.kind !== 'ble') return;
  if (BLE.sync > 0) { BLE.sync -= dt; return; }
  if (st.mode === 'sort') { BLE.hT += dt; if (BLE.hT > 1) { BLE.hT = 0; ble('H'); } return; }   // the arm stops sorting by itself when these stop
  BLE.t += dt; if (st.stop || BLE.t < .07) return; BLE.t = 0;
  const l = pose(st.cur); if (l !== BLE.last) { BLE.last = BLE.next = l; pump(); }
}

/* ---------- the studio's arm over the internet (PeerJS, same messages as the studio's own remote) ---------- */
const RM = {peer: null, conn: null, drive: false, last: null, rx: 0, auto: false, t: 0, cubes: [], sent: '', send(m) { try { if (this.conn?.open) this.conn.send(m); } catch {} }};
const pack = j => [+j.yaw.toFixed(2), +j.sh.toFixed(2), +j.el.toFixed(2), +j.grip.toFixed(3)], unpack = a => ({yaw: +a[0], sh: +a[1], el: +a[2], grip: +a[3]});
const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = el('script', {src: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', onload: ok, onerror: no}); document.head.append(s); });
async function join(code) {
  code = code.trim().toUpperCase(); if (!/^[A-Z0-9]{4}$/.test(code)) { toast('Type the 4 letters from the studio'); return; }
  leaveStudio(); await unlink(); endMode(); RM.busy = true; draw();
  try { await loadPeer(); } catch { RM.busy = false; draw(); toast('Check the connection and try again'); return; }
  const p = RM.peer = new window.Peer(), fail = m => { if (RM.peer !== p) return; leaveStudio(); toast(m); };
  const late = setTimeout(() => { if (!RM.conn?.open) fail('Check the connection and try again'); }, 15000);
  p.on('error', e => { clearTimeout(late); fail(e.type === 'peer-unavailable' ? 'No studio is open with this code' : 'Check the connection and try again'); });
  p.on('open', () => {
    const c = RM.conn = p.connect('madedstudio-arm-' + code, {serialization: 'json'});
    c.on('open', () => { clearTimeout(late); RM.busy = false; RM.rx = performance.now(); LINK.kind = 'studio'; st.stop = false; clearCubes(); toast('Connected'); buzz(20); draw(); });
    c.on('data', fromStudio); c.on('close', () => fail('The link closed'));
  });
}
function leaveStudio() {
  const p = RM.peer; RM.busy = false; if (!p) return;
  try { RM.conn?.close(); } catch {} try { p.destroy(); } catch {}
  RM.cubes.forEach(m => { scene.remove(m); m.material.dispose(); });
  Object.assign(RM, {peer: null, conn: null, drive: false, last: null, auto: false, cubes: [], sent: ''});
  if (LINK.kind === 'studio') { LINK.kind = 'sim'; st.mode = ''; st.belt = false; st.stop = false; hold(); } draw();
}
function fromStudio(m) {
  if (!m || typeof m !== 'object') return; RM.rx = performance.now();
  if (m.t === 'ping') RM.send({t: 'pong', ts: m.ts});
  else if (m.t === 'perm') { RM.drive = !!m.drive; toast(RM.drive ? 'You can drive the arm now' : 'The studio lets you watch only'); draw(); }
  else if (m.t === 's' && Array.isArray(m.cur) && Array.isArray(m.tgt) && m.cur.every(isFinite) && m.tgt.every(isFinite)) {
    RM.last = m; RM.drive = !!m.dr; st.belt = !!m.b; if (!!m.e !== st.stop && st.time - (RM.stopT || -9) > .8) { st.stop = !!m.e; if (st.stop) st.mode = ''; draw(); }
    if (st.time - ctlT > .6) st.tgt = unpack(m.tgt);
    RM.auto = !!m.a; if (Array.isArray(m.n)) st.sorted = m.n.slice(0, 3).map(Number);
    const cs = Array.isArray(m.c) ? m.c.slice(0, 40) : [];
    while (RM.cubes.length > cs.length) { const x = RM.cubes.pop(); scene.remove(x); x.material.dispose(); }
    cs.forEach((q, i) => { let x = RM.cubes[i]; if (!x) { x = RM.cubes[i] = mesh(cubeGeo, new THREE.MeshStandardMaterial({roughness: .42})); scene.add(x); } x.material.color.setHex(q[4]); x.position.set(q[0], q[1], q[2]); x.rotation.y = q[3]; });
    wake = 1;
  }
}
function stepStudio(dt) {
  if (LINK.kind !== 'studio') return;
  const m = RM.last, a = 1 - Math.exp(-dt * 24);
  if (m) { const c = unpack(m.meas && m.meas.every(isFinite) ? m.meas : m.cur); for (const k in c) st.cur[k] = lerp(st.cur[k], c[k], a); }
  if (performance.now() - RM.rx > 8000) { leaveStudio(); toast('The link closed'); return; }
  RM.t += dt; if (RM.t < 1 / 20) return; RM.t = 0; RM.send({t: 'hb'});      // the studio holds the arm when these stop
  const s = JSON.stringify(pack(st.tgt));
  if (RM.drive && !st.stop && st.time - ctlT < .6 && s !== RM.sent) { RM.sent = s; RM.send({t: 'tgt', j: pack(st.tgt)}); }
}

/* ---------- Stop ---------- */
function stop(on = !st.stop) {
  st.stop = on; if (on) { st.mode = ''; st.belt = false; hold(); buzz([40, 40, 40]); }
  if (BLE.chr) { if (on) BLE.sync = 1.2; ble(on ? 'X' : 'R'); }
  if (LINK.kind === 'studio') { RM.stopT = st.time; RM.send({t: 'estop', on}); }
  if (on) toast('Stopped. Press Release to go on.'); wake = 1; draw();
}
$('#stop').onclick = () => stop();
document.addEventListener('visibilitychange', () => { if (document.hidden) { sticks.forEach(s => s.off()); if (st.mode) endMode(); hold(); if (HAND.on) stopHand(); } wake = 1; });

/* ---------- touch controls ---------- */
const sticks = [stick($('#stick'), 1), stick($('#lift'), 0)];
function stick(b, both) {
  const k = b.firstElementChild, s = {x: 0, y: 0, on: false, off() { s.x = s.y = 0; s.on = false; k.style.setProperty('--x', '0px'); k.style.setProperty('--y', '0px'); }};
  const move = e => {
    const r = b.getBoundingClientRect(), R = (r.height - k.offsetHeight) / 2 - 6; let x = both ? e.clientX - r.left - r.width / 2 : 0, y = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(x, y); if (d > R) { x *= R / d; y *= R / d; }
    k.style.setProperty('--x', x + 'px'); k.style.setProperty('--y', y + 'px');
    const n = v => Math.abs(v) < .1 ? 0 : Math.sign(v) * ((Math.abs(v) - .1) / .9) ** 1.5; s.x = n(x / R); s.y = n(y / R);
  };
  b.addEventListener('pointerdown', e => { if (!may()) return; byHand(); b.setPointerCapture(e.pointerId); s.on = true; move(e); });
  b.addEventListener('pointermove', e => { if (s.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, s.off);
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { const d = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[e.key]; if (d && (both || d[1]) && may()) { e.preventDefault(); byHand(); s.on = true; [s.x, s.y] = d; } });
  b.addEventListener('keyup', s.off); b.addEventListener('blur', s.off);
  return s;
}
function toggleGrip() { if (!may()) return; byHand(); setGrip(st.tgt.grip < .5); draw(); }
$('#grip').onclick = toggleGrip;

/* ---------- gamepad: same buttons as in the studio ---------- */
const PAD = {was: [], name: ''};
const PADMAP = [['Left stick', 'Turn and reach'], ['Right stick', 'Height'], ['A', 'Gripper'], ['B', 'Go home'], ['Start', 'Sort colors'], ['R3', 'Stop']];
function gamepad() {
  const g = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!g) { PAD.name = ''; PAD.was = []; return null; }
  PAD.name = g.id; const b = g.buttons.map(x => x.pressed), hit = i => b[i] && !PAD.was[i]; const first = !PAD.was.length;
  if (!first) { if (hit(11)) stop(); if (hit(0)) toggleGrip(); if (hit(1)) goHome(); if (hit(9)) sorting() ? endSort() : startSort(); }
  PAD.was = b; const z = v => Math.abs(v || 0) < .15 ? 0 : v; return [z(g.axes[0]), z(g.axes[1]), z(g.axes[3])];
}
$('#bPad').onclick = () => {
  const dl = el('dl'); for (const [a, b] of PADMAP) dl.append(el('dt', {textContent: t(a)}), el('dd', {textContent: t(b)}));
  const p = el('p'), tick = () => { put(p, PAD.name ? PAD.name.replace(/\s*\(.*$/, '').slice(0, 40) : t('No gamepad found. Pair it, then press a button on it.')); if ($('#dlg').open) setTimeout(tick, 400); };
  dialog(t('Gamepad'), [p, dl], t('Close')); tick();
};

/* ---------- the hand in front of the camera (MediaPipe, runs on the phone) ---------- */
const MPV = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND = {on: false, busy: false, lm: null, stream: null, face: 'user', vt: -1, p: null, ref: null, pinch: false, fist: false, n: 0, freeze: 0, lost: 0};
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
// One Euro filter: smooths hard when the hand is still, follows quickly when it moves
const euro = (cut, beta) => { let x = null, dx = 0, t0 = 0; return {reset() { x = null; dx = 0; }, f(v, t) { if (x == null) { x = v; t0 = t; return v; } const dt = Math.max(.001, t - t0), al = c => 1 / (1 + 1 / (2 * Math.PI * c * dt)); t0 = t; dx += al(1) * ((v - x) / dt - dx); x += al(cut + beta * Math.abs(dx)) * (v - x); return x; }}; };
const HF = {x: euro(.8, 5), y: euro(.8, 5), s: euro(.4, 2)};
async function startHand(face) {
  if (HAND.busy) return; HAND.busy = true; const want = HAND.ask = {}; $('#cam').hidden = false; put($('#camTxt'), t('Loading, about 10 MB the first time')); $('#bHand').setAttribute('aria-pressed', true);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: face}, width: {ideal: 640}, height: {ideal: 480}}, audio: false});
    HAND.stream = stream; const v = $('#vid'); v.srcObject = stream; await v.play();
    if (!HAND.lm) {
      const V = await import(MPV + '/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(MPV + '/wasm');
      const o = d => ({baseOptions: {modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: d}, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .6, minHandPresenceConfidence: .6, minTrackingConfidence: .6});
      try { HAND.lm = await V.HandLandmarker.createFromOptions(fs, o('GPU')); } catch { HAND.lm = await V.HandLandmarker.createFromOptions(fs, o('CPU')); }
    }
    if (HAND.ask !== want) { HAND.busy = false; stopHand(); return; }
    Object.assign(HAND, {on: true, face, ref: null, p: null, vt: -1, fist: false, pinch: false}); for (const k in HF) HF[k].reset();
    $('#cam').classList.toggle('mirror', face === 'user'); byHand(); toast('Pinch closes, a fist pauses');
  } catch (e) { stopHand(); toast(e?.name === 'NotAllowedError' ? 'Allow the camera for this site and try again' : 'Hand tracking could not start'); }
  HAND.busy = false;
}
function stopHand() { HAND.on = false; HAND.ask = null; HAND.p = null; HAND.stream?.getTracks().forEach(x => x.stop()); HAND.stream = null; $('#cam').hidden = true; $('#bHand').setAttribute('aria-pressed', false); }
$('#bHand').onclick = () => HAND.on || HAND.busy ? stopHand() : may() && startHand('user');
function stepHand(dt) {
  if (!HAND.on) return; const v = $('#vid'), now = performance.now() / 1000;
  if (v.readyState >= 2 && v.currentTime !== HAND.vt) {
    HAND.vt = v.currentTime; let r; try { r = HAND.lm.detectForVideo(v, performance.now()); } catch { return; }
    const cv = $('#camCv'), g = cv.getContext('2d'); if (cv.width !== v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; }
    const W = cv.width, H = cv.height, ar = W / H, L = r.landmarks?.[0]; g.clearRect(0, 0, W, H);
    if (!L) { HAND.lost ||= now; if (now - HAND.lost > .4) { HAND.p = HAND.ref = null; for (const k in HF) HF[k].reset(); } put($('#camTxt'), t(HAND.p ? 'Moving' : 'No hand, the arm holds')); }
    else {
      HAND.lost = 0; const c = [0, 5, 9, 13, 17].reduce((a, i) => [a[0] + L[i].x / 5, a[1] + L[i].y / 5], [0, 0]), size = Math.max(.001, Math.hypot((L[0].x - L[9].x) * ar, L[0].y - L[9].y));
      const far = i => Math.hypot((L[i].x - c[0]) * ar, L[i].y - c[1]) / size, curl = (far(8) + far(12) + far(16) + far(20)) / 4, pin = Math.hypot((L[4].x - L[8].x) * ar, L[4].y - L[8].y, L[4].z - L[8].z) / size;
      if (!HAND.fist && curl < .95) HAND.fist = true; else if (HAND.fist && curl > 1.25) { HAND.fist = false; HAND.ref = null; }   // a fist lets you move your hand back
      const raw = !HAND.fist && (HAND.pinch ? pin < .5 : pin < .3 && far(12) > 1.15);
      if (raw !== HAND.pinch) { if (++HAND.n >= 3) { HAND.pinch = raw; HAND.n = 0; HAND.freeze = now + .18; } } else HAND.n = 0;
      g.strokeStyle = HAND.fist ? '#9a9da3' : '#ff6a2b'; g.lineWidth = 5; g.beginPath(); for (const [a, b] of BONES) { g.moveTo(L[a].x * W, L[a].y * H); g.lineTo(L[b].x * W, L[b].y * H); } g.stroke();
      HAND.p = {x: HF.x.f(c[0], now), y: HF.y.f(c[1], now), s: HF.s.f(size, now)}; put($('#camTxt'), t(HAND.fist ? 'Fist, paused' : HAND.pinch ? 'Gripper closed' : 'Moving'));
    }
  }
  if (!HAND.p || HAND.fist || st.stop || (LINK.kind === 'studio' && !RM.drive)) { HAND.ref = null; return; }
  if (st.mode) byHand();
  const h = HAND.p, c = VR.on ? VR.cam : camera, f = fk(st.tgt);
  if (!HAND.ref) { HAND.ref = {...h, tool: new THREE.Vector3(f.x, f.y, f.z)}; if (HAND.pinch === st.tgt.grip > .5) setGrip(!HAND.pinch); return; }
  const dz = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d), k = HAND.face === 'user' ? -1 : 1, dx = k * dz(h.x - HAND.ref.x, .012), dy = dz(HAND.ref.y - h.y, .012), dd = -k * dz(h.s / HAND.ref.s - 1, .07);
  if (HAND.pinch === st.tgt.grip > .5) setGrip(!HAND.pinch); if (now < HAND.freeze) return;
  const fw = c.getWorldDirection(new THREE.Vector3()); fw.y = 0; fw.normalize(); const p = HAND.ref.tool.clone().addScaledVector(new THREE.Vector3(-fw.z, 0, fw.x), dx * 4).addScaledVector(fw, dd * 2.4), a = 1 - Math.exp(-dt * 7), m = 2.4 * dt;
  const dYaw = clamp((clamp(Math.atan2(-p.z, p.x) / DEG, ...LIM.yaw) - st.tgt.yaw) * a, -120 * dt, 120 * dt), dR = clamp((clamp(Math.hypot(p.x, p.z), .7, 2.95) - f.r) * a, -m, m), dY = clamp((clamp(HAND.ref.tool.y + dy * 3.2, .12, 3.1) - f.y) * a, -m, m);
  if (Math.abs(dYaw) > .03 || Math.abs(dR) > .001 || Math.abs(dY) > .001) jog(dYaw, dR, dY);
}

/* ---------- VR box: two pictures side by side, the phone's gyroscope turns your head ---------- */
const VR = {on: false, cam: new THREE.PerspectiveCamera(80, 1, .03, 80), eyes: new THREE.StereoCamera(), ori: null, q: null, look: null, tap: 0, lock: null, drag: null};
VR.eyes.eyeSep = .1; const VPOS = new THREE.Vector3(3.5, 2.3, 3), VLOOK = new THREE.Vector3(1.25, .85, .1);
addEventListener('deviceorientation', e => { if (e.alpha != null) VR.ori = e; });
function head(q) {
  const o = VR.ori, a = ((screen.orientation?.angle ?? window.orientation) || 0) * DEG;
  return q.setFromEuler(new THREE.Euler(o.beta * DEG, o.alpha * DEG, -o.gamma * DEG, 'YXZ')).multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a));
}
function center() {
  const d = VLOOK.clone().sub(VPOS), yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); HAND.ref = null;
  if (!VR.ori) { VR.look = [pitch, yaw]; return; }
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(head(new THREE.Quaternion())), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw - Math.atan2(-f.x, -f.z));
  VR.q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), pitch - Math.asin(clamp(f.y, -1, 1))).multiply(turn);
}
function drawVR() {
  const c = VR.cam, w = fitW, h = fitH; c.position.copy(VPOS);
  if (VR.ori) { if (!VR.q) center(); head(c.quaternion).premultiply(VR.q); } else { if (!VR.look) center(); c.rotation.set(VR.look[0], VR.look[1], 0, 'YXZ'); }
  const off = Math.min(w / 4, 31 / (25.4 / 160)), vw = Math.min(w / 2, 2 * off);   // lenses 62 mm apart, about 160 CSS pixels an inch
  c.aspect = vw / Math.max(1, h); c.updateProjectionMatrix(); c.updateMatrixWorld(); VR.eyes.update(c);
  gl.setScissorTest(true);
  for (const [e, x] of [[VR.eyes.cameraL, w / 2 - off - vw / 2], [VR.eyes.cameraR, w / 2 + off - vw / 2]]) { gl.setScissor(x, 0, vw, h); gl.setViewport(x, 0, vw, h); gl.render(scene, e); }
  gl.setScissorTest(false); gl.setViewport(0, 0, w, h);
}
$('#bVR').onclick = async () => {
  const c = el('input', {type: 'checkbox', checked: CFG.hand}), ok = dialog(t('VR'), [el('p', {textContent: t('Put the phone in a VR box. The gamepad drives, or your hand.')}), el('label', {className: 'ck'}, c, t('Use my hand in VR'))], t('Start VR'), t('Cancel'));
  if (!await ok) return; CFG.hand = c.checked; keep();
  try { await DeviceOrientationEvent?.requestPermission?.(); } catch {}
  try { await document.documentElement.requestFullscreen?.({navigationUI: 'hide'}); } catch {}
  try { await screen.orientation?.lock?.('landscape'); } catch {}
  try { VR.lock = await navigator.wakeLock?.request('screen'); } catch {}
  VR.on = true; VR.q = VR.look = null; $('#vr').hidden = false; $('#vr').append(gl.domElement); controls.enabled = false; scene.background = new THREE.Color(0xe9ebef); floor.visible = true; fit(true);
  $('#vrTxt').classList.remove('off'); setTimeout(() => $('#vrTxt').classList.add('off'), 5000); if (HAND.on) stopHand(); if (CFG.hand) startHand('environment');
};
function leaveVR() {
  if (!VR.on) return; VR.on = false; $('#vr').hidden = true; scene.background = null; floor.visible = false; if (HAND.on || HAND.busy) stopHand();
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); try { screen.orientation?.unlock?.(); } catch {} try { VR.lock?.release(); } catch {} show(page);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leaveVR(); });
$('#vr').addEventListener('pointerdown', e => { const n = performance.now(); if (n - VR.tap < 350) { leaveVR(); return; } VR.tap = n; center(); if (VR.look) VR.drag = [e.clientX, e.clientY, ...VR.look]; });
$('#vr').addEventListener('pointermove', e => { const d = VR.drag; if (d && VR.look) VR.look = [clamp(d[2] + (e.clientY - d[1]) * .005, -1.4, 1.4), d[3] + (e.clientX - d[0]) * .005]; });
addEventListener('pointerup', () => VR.drag = null);
addEventListener('keydown', e => { if (e.key === 'Escape') leaveVR(); });

/* ---------- pages ---------- */
const PAGES = ['home', 'drive', 'sort', 'moves', 'connect']; let page = '';
function open(p) {
  if (!PAGES.includes(p)) p = 'home'; if (page === 'drive' && p !== 'drive' && HAND.on) stopHand();
  sticks.forEach(s => s.off()); page = p; PAGES.forEach(x => $('#' + x).hidden = x !== p); $$('nav a').forEach(a => a.dataset.go === p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  show(p); draw();
}
const go = p => { if (location.hash.slice(1) !== p) location.hash = p; else open(p); };
addEventListener('hashchange', () => open(location.hash.slice(1)));
function goHome() { if (!may()) return; endMode(); if (LINK.kind === 'studio') { RM.send({t: 'home'}); ctlT = -9; } else aim(HOME, true); if (st.held) st.tgt.grip = 0; }
const sorting = () => st.mode === 'sort' || RM.auto;
function endSort() { if (LINK.kind === 'studio') { if (may() && RM.auto) RM.send({t: 'cmd', a: 'auto'}); } else endMode(); }
$$('.tile').forEach(b => b.onclick = () => {
  const a = b.dataset.act; buzz(8);
  if (a === 'home') goHome();
  else if (a === 'cube') { if (!sim()) toggleGrip(); else if (may()) { go('drive'); pickOne(); } }
  else if (a === 'sort') { if (!sorting()) startSort(); go('sort'); }
  else if (a === 'play') { if (MV.length) play(sel); go('moves'); }
});
$('#sGo').onclick = () => sorting() ? endSort() : startSort();
$('#mGo').onclick = () => st.mode === 'play' ? endMode() : play(sel);
$('#mRep').onclick = () => { const m = MV[sel]; if (m) { m.loop = !m.loop; saveMV(); draw(); } };
$('#mRen').onclick = async () => { const m = MV[sel]; if (!m) return; const was = mvName(m), n = await askName(was); if (n && n !== was) { m.name = n; saveMV(); draw(); } };
$('#mDel').onclick = () => { const m = MV[sel], i = sel; if (!m) return; if (st.mode === 'play') endMode(); MV.splice(i, 1); sel = Math.max(0, Math.min(sel, MV.length - 1)); saveMV(); draw(); toast('Move deleted', 'Undo', () => { MV.splice(i, 0, m); sel = i; saveMV(); draw(); }); };
$('#wSim').onclick = () => { leaveStudio(); unlink(); };
$('#bBle').onclick = findBle;
$('#join').onsubmit = e => { e.preventDefault(); $('#code').blur(); RM.peer || RM.busy ? leaveStudio() : join($('#code').value); };
$('#spd').value = CFG.speed; $('#spd').oninput = e => { CFG.speed = +e.target.value; keep(); draw(); };
$$('#lang button').forEach(b => b.onclick = () => { CFG.lang = b.dataset.l; keep(); words(); drawList(); draw(); });
let ask = null; const installed = matchMedia('(display-mode:standalone)').matches || navigator.standalone; if (installed) $('#inst').hidden = true;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('#bInst').hidden = false; $('#instTxt').hidden = true; });
$('#bInst').onclick = async () => { if (!ask) return; ask.prompt(); const r = await ask.userChoice; ask = null; $('#bInst').hidden = true; if (r.outcome === 'accepted') $('#inst').hidden = true; else $('#instTxt').hidden = false; };

/* ---------- what the pages say ---------- */
let listKey = '';
function drawList() {
  const box = $('#list'); listKey = '';
  box.replaceChildren(...MV.map((m, i) => {
    if (i === sel) return null; const a = el('button', {type: 'button'}, el('b', {textContent: mvName(m)}), el('small', {textContent: many(m)})), p = el('button', {type: 'button', ariaLabel: t('Play') + ' ' + mvName(m)});
    p.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>';
    a.onclick = () => { if (st.mode === 'play') endMode(); sel = i; draw(); $('#moves').scrollTop = 0; }; p.onclick = () => { play(i); $('#moves').scrollTop = 0; }; return el('div', {className: 'card mv'}, a, p);
  }).filter(Boolean));
}
function draw() {
  const k = LINK.kind, watch = k === 'studio' && !RM.drive, move = !there(1.5) || !!st.mode;
  put($('#linkTxt'), t(st.stop ? 'Stopped' : k === 'ble' ? 'Bluetooth' : watch ? 'Watching' : k === 'studio' ? 'Studio' : 'Simulation')); $('#dot').className = st.stop ? 'bad' : k === 'sim' || watch ? '' : 'on';
  const s = $('#stop'); s.classList.toggle('on', st.stop); s.setAttribute('aria-pressed', st.stop); put(s.lastElementChild, t(st.stop ? 'Release' : 'Stop'));
  put($('#hT'), t(st.stop ? 'Nothing moves' : sorting() ? 'Sorting' : move ? 'Moving' : 'Ready to move'));
  put($('#hS'), t(st.stop ? 'Press Release to go on' : k === 'ble' ? 'Connected by Bluetooth' : watch ? 'The studio lets you watch only' : k === 'studio' ? 'Connected to the studio' : 'No real arm connected'));
  const f = fk(st.cur), V = {turn: Math.round(st.cur.yaw).toString().replace('-', '−').replace(/^−0$/, '0') + '°', reach: Math.round(f.r * 10) + ' cm', height: Math.round(f.y * 10) + ' cm', grip: t(st.tgt.grip > .5 ? 'Open' : 'Closed')};
  $$('[data-v]').forEach(e => put(e, V[e.dataset.v])); put($('#grip').lastElementChild, t(st.tgt.grip > .5 ? 'Close it' : 'Open it'));
  const c = $('[data-act=cube]'); put(c.querySelector('b'), t(sim() ? 'Pick up a cube' : 'Gripper')); put(c.querySelector('small'), t(sim() ? 'From the belt' : 'Open or close')); put($('[data-act=play] small'), MV[sel] ? mvName(MV[sel]) : t('Record a new move'));
  // sorting
  put($('#sT'), t(sorting() ? 'Sorting' : 'Ready to sort')); put($('#sS'), t(!sorting() ? 'Each cube to its box' : st.see >= 0 ? ['Red', 'Green', 'Blue'][st.see] + ' cube, to its box' : k === 'studio' ? 'Connected to the studio' : 'Waiting for a cube'));
  put($('#sGo'), t(sorting() ? 'Finish' : 'Start')); put($('#beltTxt'), t(st.belt ? 'Running' : sorting() ? 'Waits while the arm picks' : 'Off')); st.sorted.forEach((n, i) => put($(`[data-n=${'rgb'[i]}]`), String(n)));
  // moves
  const m = MV[sel], on = st.mode === 'play'; put($('#mN'), t('{n} saved', {n: MV.length})); $('.now').hidden = !m;
  if (m) {
    put($('#mT'), mvName(m)); put($('#mS'), on ? t('Step {a} of {b}', {a: P.i + 1, b: m.steps.length}) : many(m)); put($('#mGo'), t(on ? 'Pause' : 'Play')); $('#mRep').setAttribute('aria-pressed', !!m.loop);
    const g = $('#segs'); while (g.children.length > m.steps.length) g.lastChild.remove(); while (g.children.length < m.steps.length) g.append(el('i')); [...g.children].forEach((x, i) => x.className = !on ? '' : i < P.i ? 'd' : i === P.i ? 'c' : '');
  }
  const key = sel + JSON.stringify(MV.map(x => [x.name, x.loop, x.steps.length])) + CFG.lang; if (key !== listKey) { drawList(); listKey = key; }
  // links
  $('#wSim').classList.toggle('on', k === 'sim'); $('#wBle').classList.toggle('on', k === 'ble'); $('#wStu').classList.toggle('on', k === 'studio');
  put($('#bBle'), t(k === 'ble' ? 'Leave' : BLE.dev ? 'Looking…' : 'Find')); put($('#bJoin'), t(k === 'studio' ? 'Leave' : RM.busy || RM.peer ? 'Looking…' : 'Join')); $('#code').hidden = k === 'studio'; put($('#spdO'), CFG.speed + '%');
}

/* ---------- the loop ---------- */
let last = 0, uiT = 0;
function step(dt) {
  st.time += dt; const pad = gamepad(); let x = sticks[0].x, y = sticks[0].y, h = sticks[1].y;
  if (pad && (pad[0] || pad[1] || pad[2]) && !st.stop && !(LINK.kind === 'studio' && !RM.drive) && !(LINK.kind === 'ble' && !BLE.ready)) { byHand(); x += pad[0]; y += pad[1]; h += pad[2]; }
  if ((x || y || h) && !st.stop) jog(-x * 70 * speed() * dt, -y * 1.6 * speed() * dt, -h * 1.6 * speed() * dt);
  stepHand(dt);
  if (!st.stop) { if (st.mode === 'sort' && sim()) stepSort(dt); else if (st.mode === 'play') stepPlay(dt); else if (st.mode === 'pick') stepPick(dt); }
  if (LINK.kind === 'studio') stepStudio(dt); else if (!(LINK.kind === 'ble' && (st.mode === 'sort' || BLE.sync > 0))) servo(dt);
  A.applyPose(st.cur, !!st.held); A.arm.updateMatrixWorld(true);
  if (sim()) moveCubes(dt); stepBle(dt);
}
function render() {
  if (VR.on) { fit(); cell.cell.visible = true; st.cubes.forEach(c => c.m.visible = true); drawVR(); return; }
  if (!view) return; fit(); const all = cell.cell.visible = !!usesCell(); st.cubes.forEach(c => c.m.visible = all || c === st.held); RM.cubes.forEach(m => m.visible = all); gl.render(scene, camera);
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; step(dt);
  if (st.mode || st.belt || sticks.some(s => s.on) || !there(.02) || st.cubes.some(c => c.state === 'fall')) wake = Math.max(wake, .4);
  if (VR.on || wake > 0) { wake -= dt; render(); } else if (view) fit();    // nothing moves: save the battery
  uiT += dt; if (uiT > .12) { uiT = 0; draw(); }
}

/* ---------- start ---------- */
function start() {
  $('#login').remove(); $('#app').hidden = false; document.body.classList.remove('wait');
  try { make3D(); } catch { toast('Could not load the arm. Check the connection.'); return; }
  open(location.hash.slice(1)); recUI(); requestAnimationFrame(frame);
}
words();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ms-arm/sw.js').catch(() => {});
login.known().catch(() => false).then(ok => {
  if (ok) return start();
  document.body.classList.remove('wait'); const f = $('#login'), b = f.querySelector('.btn'); f.hidden = false;
  f.onsubmit = async e => {
    e.preventDefault(); if (b.disabled || !$('#pw').value) return; b.disabled = true; put($('#pwMsg'), '');
    try { if (await login.open($('#pw').value)) return start(); put($('#pwMsg'), t('Wrong password')); $('#pw').select(); } catch { put($('#pwMsg'), t('Check the connection and try again')); }
    b.disabled = false;
  };
});
if (location.hostname === 'localhost') window.__ms = {st, S, P, REC, BLE, RM, LINK, HAND, VR, MV, step, render, draw, heard, stop, play, startSort, endSort, pickOne, goHome, go, start, jog, fk};
