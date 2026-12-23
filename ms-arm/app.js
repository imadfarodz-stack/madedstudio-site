// MS ARM phone app: drives the arm on screen, the real one over Bluetooth, or the studio's arm over the internet.
// The arm model and its geometry come from the site's own arm-studio-model.js, so there is one arm everywhere.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildArm, buildCell, beltTex, mesh, BINS, BELT, CUBE, COLORS, DEG, fk, ik, jointsOk, surfaceAt, clamp, lerp } from '/arm-studio-model.js?v=6';
import { WORDS } from './words.js?v=11';
import { lighten } from './light.js?v=1';
import { bake } from './bake.js?v=1';
import { HandPilot, HandEye, chase } from '/arm-hand.js?v=3';
import * as login from './login.js?v=1';
import { native, hear } from './native.js?v=3';
import { calm, SOFT, POP, run, done, rect, enter, swap, digits, resize, glide, island, openFrom, closeTo } from './anim.js?v=3';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const buzz = p => { try { if (CFG.buzz) navigator.vibrate?.(p); } catch {} };
const TOOK = [22, 45, 60];                                     // the gripper closed on a cube

/* ---------- words ---------- */
const CFG = Object.assign({lang: '', speed: 60, hand: false, gfx: 'auto', fps: false, look: true, buzz: true}, read('msarm.phone.v1', {}));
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
  $$('#lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === CFG.lang)); gfxLater(); marks();
  $('nav .mid').setAttribute('aria-label', t('Drive the arm'));
  $('#stick').setAttribute('aria-label', t('Turn and reach'));
  $('#lift').setAttribute('aria-label', t('Height'));
  $('#gear').setAttribute('aria-label', t('Settings')); $('#code').setAttribute('aria-label', t('Studio code')); $('#bk').setAttribute('aria-label', t('Back'));
}
// the black markers under the menu and behind the language
const marks = () => { const a = $('nav a[aria-current]'); if (a) glide($('nav>div'), a, a.className ? [64] : [22]); $('nav').classList.toggle('m', !!a?.className); glide($('#lang'), $('#lang [aria-pressed=true]')); $$('.seg').forEach(segMark); };
const segMark = e => { const b = e.querySelector('[aria-pressed=true]'); if (!b?.offsetWidth) return; glide(e, b); e.classList.add('gl'); };
const gfxLater = () => queueMicrotask(() => gfxRow());
function toast(s, act, then) {
  const kids = [t(s)]; let close;
  if (act) kids.push(el('button', {type: 'button', textContent: t(act), onclick: () => { close(); then(); }}));
  close = island($('#toast'), kids, act ? 6000 : 3200);
}
let tapped = null; addEventListener('click', e => { tapped = e.target.closest?.('button,a'); tile = null; }, true);
// a small dialog; resolves to true when the person agrees. It opens out of the button that was tapped.
function dialog(title, body, ok, no) {
  const d = $('#dlg'); put($('#dT'), title); $('#dB').replaceChildren(...body);
  put($('#dOk'), ok); $('#dNo').hidden = !no; put($('#dNo'), no || '');
  const from = tapped; d.returnValue = ''; d.showModal(); openFrom(d, from); d.querySelectorAll('.seg').forEach(segMark);
  return new Promise(k => d.onclose = () => k(d.returnValue === 'ok'));
}
$('#dlg form').addEventListener('submit', () => closeTo($('#dlg'))); $('#dlg').addEventListener('cancel', () => closeTo($('#dlg')));
// Stop works through an open dialog too
const onStop = e => { const r = $('#stop').getBoundingClientRect(); return e.target === e.currentTarget && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
$('#dlg').addEventListener('pointerdown', e => { if (onStop(e)) stop(true); });
$('#dlg').addEventListener('click', e => { if (onStop(e)) { closeTo(e.target); e.target.close(); } });   // on the click, so it can't reach Stop itself and release it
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

/* ---------- light and dark ---------- */
const night = () => document.documentElement.classList.contains('night'), cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function bars() {                                             // the phone's own bars take the color of the page
  if (CTL.on) { const c = night() ? '#0a0b0d' : '#dfe3e9'; native?.look?.(c, c, night()); return; } const fly = page === 'drive', a = cssVar(fly ? '--sky1' : '--bg'), b = cssVar(fly ? '--sky2' : page === 'settings' ? '--bg' : '--card'); $('meta[name=theme-color]').content = a; native?.look?.(a, b, night());
}
function setNight(on) {
  document.documentElement.classList.toggle('night', on); bars(); if (!gl) return; if (SOFT3) SOFT3.back.material.uniforms.c.value.set(...GLOW[+on]); G.table.opacity = tableDark(); wake = 1;
}
const GLOW = [[.137, .149, .18, 1], [.62, .3, .16, .5]], tableDark = () => view === 'home' ? 0 : night() ? .5 : .16;     // behind the arm: a soft shadow by day, a soft light by night

/* ---------- 3D ---------- */
const scene = new THREE.Scene();
let READY = null, gl, A, controls, cell, view = '', wake = 2;
const FOV = 26, TAN = Math.tan(FOV * DEG / 2), camera = new THREE.PerspectiveCamera(FOV, 1, .4, 60);      // a near edge that isn't too near keeps thin things, like the servo labels, from flickering
// where each page looks from: direction, what it looks at, and how much must fit (half height, half width)
const CAMS = {
  home: {d: [4.2, 2.1, 7.6], t: [.86, 1.38, 0], h: 1.7, w: 1.8}, moves: {d: [4.2, 2.1, 7.6], t: [.86, 1.62, 0], h: 1.85, w: 2},
  drive: {d: [4.0, 3.6, 7.2], t: [1.2, .95, 0], h: 1.75, w: 2.05}, sort: {d: [3.8, 4.0, 6.9], t: [1.25, 1.05, 0], h: 1.95, w: 2.45}
};
const cubeGeo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 3, .03);
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({color: 0xd9dce1, roughness: .95}));
floor.rotation.x = -Math.PI / 2; floor.position.y = -.004; floor.visible = false; floor.receiveShadow = true;
function make3D() {
  gl = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = .8;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .7;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(3, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 18}); key.shadow.normalBias = .02; key.shadow.radius = 5; scene.add(key);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), G.table = new THREE.ShadowMaterial({opacity: .16})); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; G.sheet = g; G.key = key; scene.add(g, floor);
  A = buildArm('#f0560c', '/files/ms-parts.bin?v=2'); scene.add(A.arm); A.arm.visible = false; key.layers.enable(1);
  const place3 = A.arm.updateMatrixWorld; A.arm.updateMatrixWorld = function (all) { if (all) place3.call(this, true); };     // step() places the parts once in every picture; the drawing doesn't do it again
  READY = A.ready.then(() => { A.arm.visible = true; return warm(); }).then(() => { READY.done = true; }).catch(() => toast('Could not load the arm. Check the connection.'));
  cell = buildCell(); scene.add(cell.cell);
  controls = new OrbitControls(camera, gl.domElement);
  Object.assign(controls, {enablePan: false, minPolarAngle: .15, maxPolarAngle: 1.5, minDistance: 3, maxDistance: 22, enableDamping: false});
  controls.addEventListener('start', () => land()); controls.addEventListener('change', () => wake = 1);
}
const usesCell = () => !(LINK.kind === 'ble' && st.mode !== 'sort' && view !== 'sort') && (view === 'drive' || view === 'sort' || VR.on || (view === 'moves' && st.mode === 'play' && MV[sel]?.cube));
// the one picture moves to the page that is open, and the camera glides there from where it was
const G = {on: false, t: 0, ms: 0, a: null, b: null, x: 0, y: 0, cell: 0};
const eye = r => { const d = camera.position.clone().sub(controls.target), n = d.length(); return {d: d.divideScalar(n), t: controls.target.clone(), s: r.height / (2 * n * TAN), far: n, r, off: OFF}; };
// on the drive page the arm sits in the middle of what the buttons leave free: OFF is how far that is above the middle of the picture
let OFF = 0, FREE = 1;
const aside = (x, y) => x || y ? camera.setViewOffset(fitW, fitH, x, y, fitW, fitH) : camera.clearViewOffset();
function free(h) {
  OFF = 0; FREE = 1; if (view !== 'drive') return; const flat = innerWidth > innerHeight && innerHeight <= 520, a = $(flat || REC.on ? '#drive .stats' : '.ways').getBoundingClientRect().bottom, b = flat ? h - 26 : $('.pads').getBoundingClientRect().top; if (b - a < 80) return;
  OFF = (h - a - b) / 2; FREE = (b - a) / h;
}
function show(name, ms = 340) {
  const slot = $(`[data-view="${name}"]`), was = view && !VR.on && gl && gl.domElement.offsetWidth ? eye(gl.domElement.getBoundingClientRect()) : null; view = slot ? name : ''; land();
  if (!slot || !gl) return;
  slot.append(gl.domElement); const c = CAMS[name];
  camera.position.set(...c.d).add(new THREE.Vector3(...c.t)); controls.target.set(...c.t);
  controls.enabled = name === 'drive' || name === 'sort';
  gl.domElement.style.touchAction = controls.enabled ? 'none' : 'auto';
  fit(true);
  if (was && !calm && ms > 0) { const b = eye(slot.getBoundingClientRect()), a = was.r, r = b.r; Object.assign(G, {on: true, t: 0, ms, a: was, b, H: r.height, o0: [r.left + r.width / 2 - a.left - a.width / 2, r.top + r.height / 2 - a.top - a.height / 2 + was.off], o1: [0, OFF]}); }
  if (ms >= 0) render();                                       // at once, so the picture is never empty
}
const land = () => { if (G.on) { G.on = false; G.t = G.ms; place(1); lens(FOV); if (MO.on) MO.done(); } };
// position, target, size and distance share one eased time, so the arm never wobbles. The picture is larger on the way than on a page:
// the lens makes up for it, so the distance, and with it the look of the arm, is the same just before and just after the end.
const lens = f => { camera.fov = f; camera.updateProjectionMatrix(); };
function place(k) {
  const {a, b, H, o0, o1} = G, s = lerp(a.s, b.s, k), far = lerp(a.far, b.far, k), d = a.d.clone().lerp(b.d, k).normalize(); controls.target.copy(a.t).lerp(b.t, k); camera.fov = 2 * Math.atan(H / (2 * s * far)) / DEG;
  camera.position.copy(d).multiplyScalar(far).add(controls.target); camera.lookAt(controls.target);
  aside(lerp(o0[0], o1[0], k), lerp(o0[1], o1[1], k)); if (MO.on) MO.set(k);
}
function glideCam(dt) {
  if (G.on) { G.t += Math.min(dt, .034) * 1000; const x = 9.5 * G.t / G.ms; if (x >= 9.5) land(); else place(1 - Math.exp(-x) * (1 + x + x * x / 2)); wake = Math.max(wake, .2); }
  const want = usesCell() ? 1 : 0; if (G.cell === want) return;             // the belt and boxes rise from the table
  G.cell = calm || VR.on || Math.abs(want - G.cell) < .004 ? want : lerp(G.cell, want, 1 - Math.exp(-dt * (want ? 9 : MO.on ? 24 : 16))); wake = Math.max(wake, .2);
}
// everything that will ever be drawn is prepared before the page opens, so nothing stops later: the pieces are joined, every paint is made ready
async function warm() {
  await lighten(A.arm).catch(() => {}); await rest();
  cell.cell.visible = true; const at = (yaw, sh, el, grip) => () => A.applyPose({yaw, sh, el, grip}); try { bake(A.arm, [at(0, 90, 0, 1), at(20, 70, -30, 0), at(-15, 110, 15, .5)]); await rest(); const y = cell.cell.scale.y; bake(cell.cell, [() => cell.cell.scale.y = 1]); cell.cell.scale.y = y; } catch (e) { console.warn(e); }
  A.applyPose(st.cur, st.held); PAINT.ready = true; paint(); shade = ''; await rest();
  const c = mesh(cubeGeo, new THREE.MeshStandardMaterial({color: COLORS[0], roughness: .42})), y = cell.cell.scale.y, f = floor.visible; c.position.y = .2; scene.add(c); cell.cell.visible = floor.visible = true; cell.cell.scale.y = .001;
  const all = gl.compileAsync(scene, camera); scene.remove(c); floor.visible = f; await Promise.race([all.catch(() => {}), new Promise(k => setTimeout(k, 2500))]);
  cell.cell.visible = true; cell.cell.scale.y = .001; gl.shadowMap.needsUpdate = true; gl.render(scene, camera); cell.cell.scale.y = y; c.material.dispose(); wake = 2; render();
}
const rest = () => new Promise(k => setTimeout(k));            // lets the screen breathe between two heavy steps
// On a page: how sharp, simpler paint, shadows. Every choice under Graphics steps down by itself until the phone draws 90 pictures a second
// (or as many as its screen shows), and remembers the step for a week. Smooth also uses the simpler paint and no shadows; Best keeps the full paint longest.
const GFX = {
  auto: [[2, 0, 1], [1.6, 0, 1], [1.6, 1, 1], [1.25, 1, 1], [1, 1, 1], [.85, 1, 0]], smooth: [[1, 1, 0], [.8, 1, 0]],
  medium: [[1.5, 0, 1], [1.5, 1, 1], [1.2, 1, 1], [1, 1, 1]], best: [[2.5, 0, 1], [2.1, 0, 1], [1.8, 0, 1], [1.5, 0, 1], [1.5, 1, 1]]};
const PACE = read('msarm.phone.pace', {}), Q = {i: 0, n: 0, sum: 0, skip: 0, from: null, stuck: false, beat: 1000 / 60, idle: 0, quiet: 0, fresh: false};
const gsteps = () => GFX[CFG.gfx] || GFX.auto, gstep = () => gsteps()[Math.min(Q.i, gsteps().length - 1)];
function recall() { const k = PACE[CFG.gfx], old = k && k.day > Date.now() - 7 * 864e5; Object.assign(Q, {i: old ? k.i : CFG.gfx in GFX && CFG.gfx !== 'auto' ? 0 : 1, stuck: !!(old && k.stuck), from: null, n: 0, sum: 0}); }
function keepPace() { PACE[CFG.gfx] = {i: Q.i, stuck: Q.stuck, day: Date.now()}; save('msarm.phone.pace', PACE); }
recall();
// In VR: how sharp, and in how many screen pictures the arm is drawn anew (1: every one). It wants every picture of the screen on time,
// and finds the sharpest step that manages that by itself. The step is remembered for the next time.
const VSTEP = {auto: [[1.9, 1], [1.6, 1], [1.35, 1], [1.1, 1], [.9, 1], [.75, 1], [.9, 2]], smooth: [[.9, 1], [.75, 1], [.75, 2]], medium: [[1.2, 1], [1.05, 1], [.9, 1], [.9, 2]], best: [[2.4, 1], [2.1, 1], [1.8, 1], [1.55, 1], [1.35, 1], [1.2, 1], [1.2, 2]]};
const VQ = {i: 1, n: 0, sum: 0, late: 0, good: 0}, VGFX = read('msarm.phone.vr', {});
const vsteps = () => VSTEP[CFG.gfx] || VSTEP.auto, vstep = () => vsteps()[Math.min(VQ.i, vsteps().length - 1)], beat = () => native?.hz ? 1000 / native.hz : VQ.best || 1000 / 60;
function startPace() { Object.assign(VQ, {i: clamp(VGFX[CFG.gfx] ?? (CFG.gfx === 'smooth' ? 0 : 1), 0, vsteps().length - 1), n: 0, sum: 0, late: 0, good: 0, top: false, was: -1, from: null, stuck: false, best: 1000 / 60}); Q.skip = 40; }
function savePace() { VGFX[CFG.gfx] = VQ.i; save('msarm.phone.vr', VGFX); }
function paceVR(ms) {
  if (Q.skip > 0) { Q.skip--; return; } VQ.sum += Math.min(ms, 80); if (ms > 1.5 * beat()) VQ.late++; if (++VQ.n < 45) return;
  const mean = VQ.sum / VQ.n, late = VQ.late / VQ.n, i = VQ.i, end = vsteps().length - 1; VQ.n = VQ.sum = VQ.late = 0; VQ.best = Math.min(VQ.best, mean);
  if (late > .08 && mean > 1000 / 88) {
    VQ.good = 0; VQ.from ||= {i, mean}; if (i < end && !VQ.stuck) VQ.i = Math.min(end, i + (late > .4 ? 2 : 1));
    else if (!VQ.stuck && mean > VQ.from.mean * .92) { VQ.i = VQ.from.i; VQ.stuck = true; }                 // it doesn't help, so something else sets the pace: keep the better picture
  } else if (late > .03) VQ.good = 0; else if (++VQ.good > 5 && i > 0 && !VQ.top) { VQ.i--; VQ.good = 0; }
  if (i < VQ.i && VQ.was === VQ.i) VQ.top = true; if (i !== VQ.i) { VQ.was = i; Q.skip = 12; Q.fresh = true; }
}
function resting(ms) {                                       // nothing is drawn, so the time between two pictures is the screen's own
  if (ms > 40) { Q.idle = Q.quiet = 0; return; } Q.quiet += ms; if (++Q.idle < 30) return; Q.beat = Math.min(Q.beat, Q.quiet / Q.idle); Q.idle = Q.quiet = 0;
}
function pace(ms) {                                           // time between two drawn pictures
  if (VR.on) { paceVR(ms); return; }
  if (Q.skip > 0) { Q.skip--; return; }
  if (G.on || Q.stuck || ms > 70) { Q.n = Q.sum = 0; return; } Q.sum += ms; if (++Q.n < 30) return; const mean = Q.sum / Q.n, end = gsteps().length - 1, want = Math.max(1000 / 90, native?.hz ? 1000 / native.hz : Q.beat); Q.n = Q.sum = 0;
  if (mean < want * 1.12) { Q.from = null; return; } Q.from ||= {i: Q.i, mean};
  if (Q.i < end) Q.i++; else { Q.stuck = true; if (mean > Q.from.mean * .92) Q.i = Q.from.i; }     // it doesn't help, so something else sets the pace: keep the better picture
  Q.skip = 14; keepPace(); paint(); Q.fresh = true;
}
let fitW = 0, fitH = 0, fitR = 0; const ROOMY = {smooth: 4.5e5, medium: 1.1e6, best: 2.3e6};   // so many points at most, now that the arm fills the screen
let sized = true; const watchSize = new ResizeObserver(() => sized = true); $$('.view').concat($('#vr')).forEach(e => watchSize.observe(e));   // asking for the size in every picture is slow
function fit(force) {
  const box = VR.on ? $('#vr') : gl.domElement.parentElement; if (!box) return;
  if (!force && !sized) return; sized = false; const w = box.clientWidth, h = box.clientHeight; if (!w || !h || (!force && w === fitW && h === fitH)) return;
  if (!force) land(); const ratio = Math.min(devicePixelRatio, VR.on ? vstep()[0] : Math.min(gstep()[0], Math.sqrt((ROOMY[CFG.gfx] || 1.1e6) / (w * h)))); if (w !== fitW || h !== fitH || ratio !== fitR) { fitW = w; fitH = h; fitR = ratio; gl.setPixelRatio(ratio); gl.setSize(w, h); } wake = 1;
  if (VR.on || !CAMS[view]) return;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const c = CAMS[view], tan = TAN, dist = (free(h), aside(0, OFF), Math.max(c.h / tan / FREE, c.w / (tan * camera.aspect)));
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
  if (best) { best.state = 'held'; best.vy = 0; st.held = best; buzz(TOOK); }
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
let atEdge = false, edgeT = -9;
function edge(hit) { if (hit && !atEdge && st.time - edgeT > .4) { edgeT = st.time; buzz(35); } if (hit) atEdge = true; else if (st.time - edgeT > .15) atEdge = false; }   // one short knock when a joint reaches its end
function jog(dYaw, dR, dY) {                                  // move the tool, sliding along a limit when one way is blocked
  const f = fk(st.tgt);
  for (const [a, b, c] of [[dYaw, dR, dY], [dYaw, dR, 0], [dYaw, 0, dY], [0, dR, dY], [dYaw, 0, 0], [0, dR, 0], [0, 0, dY]]) {
    if (!a && !b && !c) continue;
    const j = ik(clamp(st.tgt.yaw + a, ...LIM.yaw), f.r + b, f.y + c), y0 = st.tgt.yaw;
    if (j && aim({...j, grip: st.tgt.grip})) { edge(a !== dYaw || b !== dR || c !== dY || (Math.abs(dYaw) > .02 && Math.abs(st.tgt.yaw - y0) < Math.abs(dYaw) * .3)); return true; }
  }
  edge(true); return false;
}
function servo(dt) {
  if (st.stop) { for (const k in st.vel) st.vel[k] = 0; return; }
  for (const k in VMAX) {
    const live = handLive() && k !== 'grip', top = VMAX[k] * (live && sim() ? Math.min(1, speed() / .6) : speed()), err = st.tgt[k] - st.cur[k];   // a hand may use all of the speed on the arm on the screen, never on a real one
    st.vel[k] += clamp((live ? chase(err, top, top * 5) : clamp(err * 5, -top, top)) - st.vel[k], -top * 5 * dt, top * 5 * dt);
    let n = st.cur[k] + st.vel[k] * dt;
    if ((err > 0 && n > st.tgt[k]) || (err < 0 && n < st.tgt[k])) { n = st.tgt[k]; st.vel[k] = 0; }
    st.cur[k] = n;
  }
  if (st.held) st.cur.grip = Math.max(st.cur.grip, (CUBE / 2 - .035) / .295);
}
const there = (tol = .8) => J3.every(k => Math.abs(st.tgt[k] - st.cur[k]) < tol) && (st.held || (LINK.kind === 'studio' && st.tgt.grip < .5 && st.cur.grip < .5) || Math.abs(st.tgt.grip - st.cur.grip) < .04);
function hold() { st.tgt = {...st.cur}; for (const k in st.vel) st.vel[k] = 0; }
// true when the person may move the arm now; says why not otherwise
function may() {
  if (st.stop) { toast('Release the stop first'); return false; }
  if (LINK.kind === 'studio' && !RM.drive) { toast('You can only watch for now'); return false; }
  return !(LINK.kind === 'ble' && !BLE.ready);
}
function byHand() { ROOM.mine = st.time; if (st.mode) endMode(); }                 // touching the controls ends sorting or a move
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
  const c = atPick() || addCube(Math.floor(Math.random() * 3), BELT.x, BELT.top + CUBE / 2, BELT.pickZ + .02); poses(pickPath(c.m.position));
}
// the poses to take a cube, and to put it in a box; null when the arm can't get there
const way = (yaw, r, list) => { const l = list.map(([h, grip, wait]) => { const j = ik(yaw, r, h); return j && jointsOk(j) && J3.every(k => j[k] >= LIM[k][0] - .01 && j[k] <= LIM[k][1] + .01) ? {...j, grip, wait} : null; }); return l.includes(null) ? null : l; };
function pickPath(p) { const y = p.y, a = [Math.atan2(-p.z, p.x) / DEG, Math.hypot(p.x, p.z)]; for (const up of [.9, .6, .35]) { const l = way(...a, [[y + Math.min(up, .6), 1, 0], [y, 1, .05], [y, 0, .45], [y + up, 0, 0]]); if (l) return l; } return null; }
const boxPath = b => way(b.yaw, b.r, [[b.h + .8, 0, 0], [b.h + .8, 1, .4]]);
function poses(list) { if (!list) return; st.mode = 'pick'; P.i = 0; P.wait = -1; P.list = list; aim(list[0], true); }
function stepPick(dt) {
  ctlT = st.time; const s = P.list[P.i], act = () => { if (!sim()) return; if (s.grip < .5) grab(); else if (st.held) letGo(); };
  if (P.wait < 0) { if (there(LINK.kind === 'studio' ? 2 : .5)) { P.wait = 0; act(); } return; }
  P.wait += dt; if (P.wait < s.wait) { act(); return; }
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
  const was = $('#rec').hidden; $('#rec').hidden = !REC.on; $('.ways').hidden = REC.on; if (!REC.on) { if (!was) [...$('.ways').children].forEach((e, i) => enter(e, i)); return; } if (was) [...$('#rec').children].forEach((e, i) => enter(e, i));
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
const BLE = {dev: null, chr: null, ready: false, q: [], next: '', last: '', busy: false, t: 0, hT: 0, sync: 0, slow: false, sum: false, tag: 0, wait: null, restT: 0, sure: true};
const LK = read('msarm.link.v1', {}), CAL = {B: {off: 90, dir: 1, min: 0, max: 180}, S: {off: 0, dir: 1, min: 15, max: 165}, E: {off: 90, dir: 1, min: 10, max: 170}};
for (const k in CAL) Object.assign(CAL[k], LK.cal?.[k]);     // the studio's servo calibration, when it was set in this browser
const GEAR = {B: 2, S: 1, E: 1}; let G0 = LK.gClosed ?? 80, G1 = LK.gOpen ?? 30;
const deg = (k, v) => Math.round(clamp(CAL[k].off + CAL[k].dir * GEAR[k] * v, CAL[k].min, CAL[k].max));
const joint = (k, d) => (d - CAL[k].off) / ((CAL[k].dir || 1) * GEAR[k]);
const pose = j => `B${deg('B', j.yaw)} S${deg('S', j.sh)} E${deg('E', j.el)} G${Math.round(lerp(G0, G1, clamp(j.grip, 0, 1)))}`;
// Checked lines, as in the studio: a CRC-16 at the end, and with one of TAGS the arm answers GOT. Only from MS ARM 4 on.
const TAGS = '#$%&=', crc16 = t => { let c = 0; for (const ch of new TextEncoder().encode(t)) { c ^= ch << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? c << 1 ^ 0x1021 : c << 1) & 0xFFFF; } return c; };
const sealed = (l, tag) => BLE.sum ? l + tag + crc16(l + tag) : l;
function unwait() { clearTimeout(BLE.wait?.to); BLE.wait = null; }
function ble(line) { if (line === 'X') { BLE.q.length = 0; BLE.next = ''; unwait(); } BLE.q.push(line); pump(); }
async function pump() {
  if (BLE.busy || !BLE.chr) return; BLE.busy = true;
  try {
    while (BLE.chr && (BLE.wait?.again || (BLE.wait ? BLE.wait.move && BLE.next : BLE.q.length || BLE.next))) {
      let w = BLE.wait, out;
      if (w?.again) { w.again = false; out = w.out; }
      else {
        unwait(); w = null; let l = BLE.q.shift(); const sure = l != null && l !== 'H'; if (l == null) { l = BLE.next; BLE.next = ''; }
        if (sure && BLE.sum) { const tag = TAGS[BLE.tag = (BLE.tag + 1) % TAGS.length]; out = sealed(l, tag); w = BLE.wait = {line: l, out, key: 'GOT ' + crc16(l + tag), n: 0, move: l === BLE.last}; }
        else out = sealed(l, '*');
      }
      const d = new TextEncoder().encode(out + '\n');
      for (let i = 0; i < d.length && BLE.chr; i += 20) { const c = BLE.chr, p = d.slice(i, i + 20); c.properties?.writeWithoutResponse || !c.writeValue ? await c.writeValueWithoutResponse(p) : await c.writeValue(p); }
      if (w && BLE.wait === w) { clearTimeout(w.to); w.to = setTimeout(sendAgain, 600, w); }
    }
  } catch { BLE.fail = (BLE.fail || 0) + 1; if (BLE.fail > 3) unlink(true); else if (BLE.wait) { clearTimeout(BLE.wait.to); BLE.wait.to = setTimeout(sendAgain, 600, BLE.wait); } }
  BLE.busy = false; if (BLE.chr && BLE.q.length) setTimeout(pump, 30);
}
// no answer, or the line arrived damaged: the same line once more. The arm runs it only once
function sendAgain(w) {
  clearTimeout(w.to); if (BLE.wait !== w) return;
  if (++w.n === 6) toast(w.line === 'X' ? 'The arm did not confirm Stop. Switch off its supply.' : 'The arm does not answer');
  if (w.n >= 6 && !(w.line === 'X' && st.stop)) unwait(); else w.again = true;
  pump();
}
// what the arm says about the lines it got; true when it was that
function gotRx(l) {
  if (BLE.wait && l === BLE.wait.key) { unwait(); pump(); return true; }
  if (/^GOT \d+$/.test(l)) return true;
  if (l !== 'BAD' && l !== 'BAD X') return false;
  if (l === 'BAD X' && !st.stop) stop(true);                 // the arm has stopped, so the app stops too
  else if (BLE.wait) sendAgain(BLE.wait);
  else BLE.last = '';                                        // the pose goes out again
  return true;
}
// "CAL" and 18 numbers: least, most and home angle of the four servos, then offset and direction of three
function takeCal(l) {
  const n = l.split(' ').slice(1).map(Number), abc = ['B', 'S', 'E'];
  if (n.length !== 18 || !n.every(Number.isFinite) || n.slice(0, 12).some(v => v < 0 || v > 180) || n.slice(12, 15).some(v => Math.abs(v) > 360) || n.slice(15).some(v => Math.abs(v) !== 1) || [0, 1, 2, 3].some(i => n[i] >= n[4 + i])) return;
  if (n.join(' ') === '0 15 10 20 180 165 170 100 90 100 80 30 90 0 90 1 1 1') return;     // never set on this arm
  abc.forEach((k, i) => { CAL[k] = {off: n[12 + i], dir: n[15 + i], min: n[i], max: n[4 + i]}; });
  G1 = n[11]; G0 = Math.abs(n[3] - G1) > Math.abs(n[7] - G1) ? n[3] : n[7];
}
function greet() { clearTimeout(BLE.calT); BLE.calT = 0; if (BLE.told || !BLE.chr) return; BLE.told = true; ble(st.stop ? 'X' : 'R'); ble('L0'); ble('A0'); ble('?'); }
function heard(l) {
  let m; BLE.fail = 0; if (gotRx(l)) return;
  if (l === 'READY') { unwait(); BLE.sum = false; } else if ((m = /^MS ARM (\d+) U/.exec(l))) BLE.sum = +m[1] >= 4;
  if ((m = /^P B(\d+) S(\d+) E(\d+) G(\d+)$/.exec(l))) {
    if (BLE.ready && st.mode !== 'sort' && !(BLE.sync > 0)) return;
    if (!BLE.told) return;
    st.cur = {yaw: joint('B', +m[1]), sh: joint('S', +m[2]), el: joint('E', +m[3]), grip: G0 === G1 ? 1 : clamp((m[4] - G0) / (G1 - G0), 0, 1)}; hold(); BLE.last = pose(st.cur); wake = 1;
    if (st.mode !== 'sort') BLE.sync = 0;
    if (!BLE.ready) { BLE.ready = true; LINK.kind = 'ble'; clearCubes(); toast('Connected'); buzz(20); draw(); }
  } else if (/^MS ARM \d+ U/.test(l)) { if (!BLE.told && !BLE.calT) { BLE.calT = setTimeout(greet, 1500); setTimeout(() => BLE.chr && ble('J12'), 250); } }   // first the calibration the arm keeps
  else if (BLE.calT && (l === 'BUSY' || l.startsWith('CAL '))) { takeCal(l); greet(); }
  else if ((m = /^SEE ([RGB])$/.exec(l))) st.see = 'RGB'.indexOf(m[1]);
  else if ((m = /^SORTED ([RGB])$/.exec(l))) { st.sorted['RGB'.indexOf(m[1])]++; st.see = -1; buzz(8); }
  else if ((m = /^BELT ([01])$/.exec(l))) st.belt = m[1] === '1';
  else if ((l === 'SORT 0' || l === 'LOST' || l === 'READY') && st.mode === 'sort') { st.mode = ''; st.belt = false; BLE.sync = 1.2; }
}
// in the Android app: what is near, the likely arms first. In Chrome the browser shows its own list.
if (native) navigator.bluetooth.pick = start => new Promise(ok => {
  const list = el('div', {className: 'near'}), note = el('p', {textContent: t('Looking for the arm')}); let got = null;
  start(d => { const b = el('button', {type: 'button', className: 'btn ' + (d.arm ? '' : 'lite'), textContent: d.name, onclick: () => { got = d; closeTo($('#dlg')); $('#dlg').close(); } }), was = [...list.children].find(x => x.dataset.id === d.id); b.dataset.id = d.id; was?.remove(); d.arm ? list.prepend(b) : list.append(b); put(note, t('Tap your arm')); });
  dialog(t('Bluetooth'), [note, list], t('Close')).then(() => ok(got));
});
async function findBle() {
  if (BLE.dev) { unlink(); return; }
  if (!navigator.bluetooth) { toast('No Bluetooth here. Use Chrome on Android.'); return; }
  let dev;
  try { dev = await navigator.bluetooth.requestDevice({filters: [{services: [HM10]}, {services: [NUS]}, {namePrefix: 'HM'}, {namePrefix: 'BT'}, {namePrefix: 'MLT'}, {namePrefix: 'MS'}], optionalServices: [HM10, NUS]}); }
  catch (e) { if (e.name !== 'NotFoundError') toast(native ? 'Allow Bluetooth for MS ARM and try again' : 'Could not connect. Try again next to the arm.'); return; }
  leaveStudio(); endMode(); clearTimeout(BLE.calT); Object.assign(BLE, {dev, calT: 0, ready: false, told: false, q: [], next: '', last: '', sync: 0, fail: 0, sum: false, sure: true}); unwait(); draw();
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
  Object.assign(BLE, {dev: null, chr: null, ready: false, q: [], next: ''}); unwait(); st.mode = ''; st.belt = false; if (LINK.kind === 'ble') LINK.kind = 'sim';
  hold(); try { d.gatt.disconnect(); } catch {}
  if (was) toast('The link closed'); draw();
}
function stepBle(dt) {
  if (LINK.kind !== 'ble') return;
  if (BLE.sync > 0) { BLE.sync -= dt; return; }
  if (st.mode === 'sort') { BLE.hT += dt; if (BLE.hT > 1) { BLE.hT = 0; ble('H'); } return; }   // the arm stops sorting by itself when these stop
  BLE.t += dt; if (st.stop || BLE.t < .07) return; BLE.t = 0;
  const l = pose(st.cur); if (l !== BLE.last) { BLE.last = BLE.next = l; BLE.restT = performance.now(); BLE.sure = false; pump(); }
  else if (!BLE.sure && performance.now() - BLE.restT > 200) { BLE.sure = true; if (BLE.sum) ble(l); else { BLE.next = l; pump(); } }   // the arm rests here: make sure this one arrived
}

/* ---------- the studio's arm over the internet (PeerJS, same messages as the studio's own remote) ---------- */
const RM = {peer: null, conn: null, drive: false, last: null, rx: 0, auto: false, t: 0, shut: null, ask: 0, ms: null, cubes: [], sent: '', send(m) { try { if (this.conn?.open) this.conn.send(m); } catch {} }};
const pack = j => [+j.yaw.toFixed(2), +j.sh.toFixed(2), +j.el.toFixed(2), +j.grip.toFixed(3)], unpack = a => ({yaw: +a[0], sh: +a[1], el: +a[2], grip: +a[3]});
const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = el('script', {src: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', onload: ok, onerror: no}); document.head.append(s); });
async function join(code) {
  code = code.trim().toUpperCase(); if (!/^[A-Z0-9]{4}$/.test(code)) { toast('Type the 4 letters of the room'); return; } CTL.code = code;
  closeRoom(); leaveStudio(); await unlink(); endMode(); RM.busy = true; draw();
  try { await loadPeer(); } catch { RM.busy = false; draw(); toast('Check the connection and try again'); return; }
  const p = RM.peer = new window.Peer(), fail = m => { if (RM.peer !== p) return; leaveStudio(); toast(m); if (m === 'No room is open with this code') { CTL.tries = 0; CTL.ask = CTL.on; draw(); } else again(); };
  const late = setTimeout(() => { if (!RM.conn?.open) fail('Check the connection and try again'); }, 15000);
  p.on('error', e => { clearTimeout(late); fail(e.type === 'peer-unavailable' ? 'No room is open with this code' : 'Check the connection and try again'); });
  p.on('open', () => {
    const c = RM.conn = p.connect('madedstudio-arm-' + code, {serialization: 'json', metadata: {phone: ME}});
    c.on('open', () => { clearTimeout(late); RM.busy = false; RM.rx = performance.now(); LINK.kind = 'studio'; st.stop = false; clearCubes(); toast('Connected'); buzz(20); draw(); });
    c.on('data', fromStudio); c.on('close', () => fail('The link closed'));
  });
}
// where this phone looks from, so the computer can show the same view: only these numbers are sent, the computer draws the picture
const SEEN = {n: 0};
function sayView(send) {
  if (CTL.on || !gl || (!VR.on && (++SEEN.n % 3 || !view))) return; const c = VR.on ? VR.cam : camera, r = (a, d) => a.toArray().map(x => +x.toFixed(d));
  send({t: 'view', p: r(c.position, 3), q: r(c.quaternion, 4), f: c.fov, vr: VR.on ? 1 : 0});
}
function leaveStudio() {
  const p = RM.peer; RM.busy = false; if (!p) return;
  try { RM.conn?.close(); } catch {} try { p.destroy(); } catch {}
  RM.cubes.forEach(m => { scene.remove(m); m.material.dispose(); });
  Object.assign(RM, {peer: null, conn: null, drive: false, last: null, auto: false, cubes: [], sent: '', ms: null, shut: null});
  if (LINK.kind === 'studio') { LINK.kind = 'sim'; st.mode = ''; st.belt = false; st.stop = false; hold(); } draw();
}
function fromStudio(m) {
  if (!m || typeof m !== 'object') return; RM.rx = performance.now();
  if (m.t === 'ping') RM.send({t: 'pong', ts: m.ts});
  else if (m.t === 'pong') RM.ms = performance.now() - m.ts;
  else if (m.t === 'perm') { RM.drive = !!m.drive; CTL.tries = 0; if (m.pad && m.drive) openCtl(); toast(RM.drive ? 'You can drive the arm now' : 'You can only watch for now'); draw(); }
  else if (m.t === 's' && Array.isArray(m.cur) && Array.isArray(m.tgt) && m.cur.every(isFinite) && m.tgt.every(isFinite)) {
    RM.last = m; RM.drive = !!m.dr; st.belt = !!m.b; if (!!m.e !== st.stop && st.time - (RM.stopT || -9) > .8) { st.stop = !!m.e; if (st.stop) st.mode = ''; draw(); }
    if (st.time - ctlT > .6) { st.tgt = unpack(m.tgt); RM.sent = ''; }      // forget what was sent, so the same place can be asked for again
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
  if (m) { const c = unpack(m.meas && m.meas.every(isFinite) ? m.meas : m.cur); for (const k in c) st.cur[k] = lerp(st.cur[k], c[k], a); const shut = c.grip < .5; if (shut && RM.shut === false && nearTool()) buzz(TOOK); RM.shut = shut; }      // the computer's arm took a cube
  if (performance.now() - RM.rx > (CTL.on ? 4000 : 8000)) { leaveStudio(); toast('The link closed'); again(); return; }
  RM.ask += dt; if (RM.ask > 1) { RM.ask = 0; RM.send({t: 'ping', ts: performance.now()}); }
  RM.t += dt; if (RM.t < 1 / 30) return; RM.t = 0; RM.send({t: 'hb'});      // the studio holds the arm when these stop
  sayView(m => RM.send(m));
  const s = JSON.stringify(pack(st.tgt));
  if (RM.drive && !st.stop && st.time - ctlT < .6 && s !== RM.sent) { RM.sent = s; RM.send({t: 'tgt', j: pack(st.tgt)}); }
}

/* ---------- a room on this phone: others join with its code and see this arm, and drive it when allowed ----------
   Same messages as the studio's Share, so a phone or the studio on a computer can join. */
const ROOM = {peer: null, code: '', busy: false, allow: false, who: [], t: 0, ping: 0, mine: -9, by: null, byT: -9, held: false, lock: null};
const roomSay = m => ROOM.who.forEach(w => { try { if (w.c.open) w.c.send(m); } catch {} });
async function openRoom(tries = 0) {
  if (ROOM.peer || (ROOM.busy && !tries)) return; leaveStudio(); ROOM.busy = true; draw(); const bad = () => { closeRoom(); toast('Check the connection and try again'); };
  try { await loadPeer(); } catch { bad(); return; }
  if (!ROOM.busy) return;
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint32Array(4))].map(n => abc[n % abc.length]).join(''), p = ROOM.peer = new window.Peer('madedstudio-arm-' + code);
  const late = setTimeout(() => { if (ROOM.peer === p && ROOM.busy) bad(); }, 15000);
  p.on('open', () => { clearTimeout(late); if (ROOM.peer !== p || !ROOM.busy) return; Object.assign(ROOM, {busy: false, code}); awake(); toast('The room is open'); buzz(20); draw(); });
  p.on('connection', c => { if (ROOM.who.length >= 6) { c.on('open', () => c.close()); return; } c.on('open', () => arrive(c)); });
  p.on('error', e => {
    if (ROOM.peer !== p) return; clearTimeout(late);
    if (e.type === 'unavailable-id' && tries < 3) { ROOM.peer = null; p.destroy(); openRoom(tries + 1); } else if (ROOM.busy) bad();
  });
  p.on('disconnected', () => { if (ROOM.peer === p) setTimeout(() => { try { if (ROOM.peer === p) p.reconnect(); } catch {} }, 1000); });
}
async function awake() { try { if (ROOM.peer && !document.hidden) ROOM.lock = await navigator.wakeLock?.request('screen'); } catch {} }   // a dark screen would freeze the room
function arrive(c) {
  const w = {c, rx: performance.now()}; ROOM.who.push(w); c.on('data', m => fromGuest(w, m)); c.on('close', () => part(w)); c.send({t: 'perm', drive: ROOM.allow}); buzz(20); draw();
  if (ROOM.allow) toast('Someone joined'); else toast('Someone joined', 'Let them drive', () => allow(true));
}
function part(w) {
  if (!ROOM.who.includes(w)) return; ROOM.who = ROOM.who.filter(x => x !== w); try { w.c.close(); } catch {}
  if (ROOM.by === w) { if (st.time - ROOM.byT < 3) { endMode(); hold(); } ROOM.by = null; } if (ROOM.peer) toast('Someone left'); draw();
}
function allow(on) { if (!ROOM.peer) return; ROOM.allow = on; if (!on && ROOM.by) { if (st.time - ROOM.byT < 3) { endMode(); hold(); } ROOM.by = null; } roomSay({t: 'perm', drive: on}); draw(); }
function closeRoom() {
  const p = ROOM.peer, who = ROOM.who; if (ROOM.by && st.time - ROOM.byT < 3) { endMode(); hold(); }
  try { ROOM.lock?.release(); } catch {} Object.assign(ROOM, {peer: null, code: '', busy: false, allow: false, who: [], by: null, held: false, lock: null}); who.forEach(w => { try { w.c.close(); } catch {} }); try { p?.destroy(); } catch {} draw();
}
function fromGuest(w, m) {
  if (!m || typeof m !== 'object' || !ROOM.who.includes(w)) return; w.rx = performance.now();
  if (m.t === 'ping') { try { w.c.send({t: 'pong', ts: m.ts}); } catch {} return; }
  if ((m.t === 'estop' && m.on) || (m.t === 'cmd' && m.a === 'stop' && !st.stop)) { stop(true, w); return; }   // anyone may stop the arm
  if (!ROOM.allow) return;
  if (m.t === 'estop' || (m.t === 'cmd' && m.a === 'stop')) { if (st.stop && ROOM.stopBy) stop(false, w); return; }   // your own Stop is only released here
  if (st.stop || (LINK.kind === 'ble' && !BLE.ready) || !['tgt', 'home', 'cmd'].includes(m.t)) return;
  if (st.time - ROOM.mine < 1 || sticks.some(s => s.on) || (ROOM.by && ROOM.by !== w && st.time - ROOM.byT < 1)) return;      // one at a time, and you come first
  if (m.t === 'tgt') {
    if (!Array.isArray(m.j) || m.j.length < 4 || !m.j.slice(0, 4).every(Number.isFinite)) return; const j = unpack(m.j); for (const k of J3) j[k] = clamp(j[k], ...LIM[k]); if (!jointsOk(j)) return;
    if (st.mode) endMode(); const shut = st.tgt.grip < .5; aim({yaw: j.yaw, sh: j.sh, el: j.el}, true); if (j.grip < .5 !== shut) setGrip(shut); else st.tgt.grip = clamp(j.grip, 0, 1);
  } else if (m.t === 'home') goHome();
  else if (m.a === 'grip') { if (st.mode) endMode(); setGrip(st.tgt.grip < .5); } else if (m.a === 'home') goHome(); else if (m.a === 'auto') sorting() ? endSort() : startSort(); else return;
  ROOM.by = w; ROOM.byT = st.time; ROOM.held = false; draw();
}
function stepRoom(dt) {
  if (!ROOM.who.length) return; const now = performance.now(), b = ROOM.by;
  if (b && !ROOM.held && now - b.rx > 600 && st.time - ROOM.byT < 3 && !st.mode) { hold(); ROOM.held = true; toast('Their link went quiet, the arm holds'); }   // the driver's phone stopped answering
  ROOM.who.filter(w => now - w.rx > 8000).forEach(part);
  ROOM.ping += dt; if (ROOM.ping > 1) { ROOM.ping = 0; roomSay({t: 'ping', ts: now}); }
  ROOM.t += dt; if (ROOM.t < 1 / 25) return; ROOM.t = 0; sayView(roomSay); const cur = pack(st.cur);
  roomSay({t: 's', dr: ROOM.allow ? 1 : 0, dp: [0, 0, 0, 0, 0, 0], cur, meas: cur, tgt: pack(st.tgt), r: [0, 0, 0], e: st.stop ? 1 : 0, b: st.belt ? 1 : 0, a: st.mode === 'sort' ? 1 : 0, n: st.sorted, inj: '', f: null,
    c: st.cubes.slice(-24).map(({m}) => [+m.position.x.toFixed(3), +m.position.y.toFixed(3), +m.position.z.toFixed(3), +m.rotation.y.toFixed(2), m.material.color.getHex()])});
}
$('#rNew').onclick = () => openRoom(); $('#rEnd').onclick = closeRoom; $('#rAll').onchange = e => allow(e.target.checked);
$('#rShare').onclick = async () => {
  const url = 'https://maded.studio/ms-arm/?join=' + ROOM.code;
  try { if (navigator.share) await navigator.share({title: 'MS ARM', text: t('Join my arm with the code {c}', {c: ROOM.code}), url}); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch {}
};
addEventListener('pagehide', closeRoom);

/* ---------- the phone as a controller: only sticks and buttons, the arm is on the computer (or in front of you) ---------- */
const ME = read('msarm.phone.id') || (() => { const n = [...crypto.getRandomValues(new Uint32Array(2))].map(x => x.toString(36)).join(''); save('msarm.phone.id', n); return n; })();       // so the computer knows this phone when the link comes back
const SKINS = ['white', 'black', 'orange'], CTL = {skin: read('msarm.phone.pad', ''), ask: false, on: false, code: '', tries: 0, wait: false, lock: null, full: false};
const reach = () => LINK.kind !== 'sim' || !!ROOM.code;      // is there an arm to drive somewhere else than on this screen?
function again() { if (!CTL.on || !CTL.code || CTL.tries >= 2) { CTL.ask = CTL.on && !!CTL.code; return; } CTL.tries++; CTL.wait = true; setTimeout(() => { CTL.wait = false; if (CTL.on && !reach() && !RM.peer) join(CTL.code); }, 900); }
async function wide() {                                       // a browser allows this only after a tap
  if (native?.side) { native.side(true); return; }
  try { await document.documentElement.requestFullscreen?.({navigationUI: 'hide'}); CTL.full = !!document.fullscreenElement; } catch {}
  try { await screen.orientation?.lock?.('landscape'); } catch {}
}
async function openCtl(ask = false) {
  if (CTL.on) return; upright(); CTL.ask = ask === true && !reach(); if (VR.on) leaveVR(); if (HAND.on) stopHand(); if ($('#dlg').open) $('#dlg').close(); sticks.forEach(s => s.off());
  CTL.on = true; CTL.tries = 0; document.body.classList.add('ctl'); $('#ctl').hidden = false; const cover = () => { if (CTL.on) $('#app').style.visibility = 'hidden'; }; if (calm) cover(); $('#cCode').value = CTL.code; draw(); if (!calm) { const from = $(page === 'connect' ? '#wCtl' : '#bPad'), q = from.offsetWidth ? rect(from) : null; done(run($('#ctl'), q ? [{clipPath: `inset(${q.top}px ${innerWidth - q.left - q.width}px ${innerHeight - q.top - q.height}px ${q.left}px round 24px)`}, {clipPath: 'inset(0px 0px 0px 0px round 0px)'}] : [{opacity: 0}, {opacity: 1}], q ? 420 : 180, q ? SOFT : 'ease-out'), cover); run($('.gp'), [{transform: 'translateY(38%) scale(.9)'}, {transform: 'none'}], 620, SOFT); $$('.gp .k,#cMS').forEach((e, i) => run(e, [{scale: .4, opacity: 0}, {scale: 1}], 420, POP, {delay: 130 + i * 22})); }
  bars(); wide(); try { const l = await navigator.wakeLock?.request('screen'); if (CTL.on) CTL.lock = l; else l?.release(); } catch {}
}
function leaveCtl() {
  if (!CTL.on) return; CTL.on = CTL.full = false; sticks.forEach(s => s.off()); if (LINK.kind === 'studio') RM.sent = ''; document.body.classList.remove('ctl'); $('#ctl').hidden = true; $('#app').style.visibility = ''; if (!calm) run($('#app'), [{opacity: 0, transform: 'scale(.94)'}, {transform: 'none'}], 380);
  bars(); if (native?.side) native.side(false); else { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); try { screen.orientation?.unlock?.(); } catch {} } try { CTL.lock?.release(); } catch {} CTL.lock = null; sized = true; wake = 1; lies(); draw();
}
function drawCtl() {
  const k = LINK.kind, busy = RM.busy || (!!RM.peer && k !== 'studio') || (CTL.tries > 0 && CTL.tries < 3 && CTL.wait && !!CTL.code && !reach()), watch = k === 'studio' && !RM.drive, s = $('#cState');
  if (reach()) CTL.ask = false; $('#cJoin').hidden = !CTL.ask; $('.gp').classList.toggle('off', watch || st.stop); $('#ctl').dataset.skin = CTL.skin || (night() ? 'black' : 'white');
  put(s.lastElementChild, t(st.stop ? 'Stopped' : busy ? 'Looking…' : !reach() ? 'Simulation' : watch ? 'Allow this phone on the computer' : k === 'ble' ? 'Bluetooth' : 'Room {c}', {c: ROOM.code || CTL.code}) + (k === 'studio' && !watch && !st.stop && RM.ms != null ? ' · ' + Math.round(RM.ms) + ' ms' : ''));
  s.className = st.stop ? 'bad' : reach() && !watch ? 'on' : ''; $('#cMS').style.setProperty('--lit', st.stop ? '#ff3b26' : reach() && !watch ? '#3ddc84' : '#ff6a1f');
  const b = $('#cStop'); b.classList.toggle('on', st.stop); b.setAttribute('aria-pressed', st.stop); put(b.lastElementChild, t(st.stop ? 'Release' : 'Stop'));
  put($('#cGrip small'), t(st.tgt.grip > .5 ? 'Close it' : 'Open it')); put($('#cSort small'), t(sorting() ? 'Finish' : 'Sort')); put($('#cPlay small'), t(st.mode === 'play' ? 'Pause' : 'Play')); put($('#cSpd'), t('Speed') + ' ' + CFG.speed + '%');
  put($('#cJoin label'), t('Type the code from the computer')); put($('#cJoin small'), t('On the computer: Drive, Room, Use a phone as controller')); put($('#cGo'), t(busy ? 'Looking…' : 'Join')); $('#cNo').setAttribute('aria-label', t('Close'));
}
const faster = n => { CFG.speed = clamp(Math.round(CFG.speed / 10) * 10 + n, 20, 100); $('#spd').value = CFG.speed; keep(); draw(); };
const grips = open => { if ((st.tgt.grip > .5) !== open) toggleGrip(); };
// what each button does, with its number on a real gamepad: the one on the screen and a real one do the same
const KEYS = [['#cGrip', 0, () => toggleGrip()], ['#cHome', 1, () => goHome()], ['#cSort', 2, () => sorting() ? endSort() : startSort()], ['#cPlay', 3, () => st.mode === 'play' ? endMode() : play(sel)],
  ['#cLB', 4, () => faster(-10)], ['#cRB', 5, () => faster(10)], ['#cLT', 6, () => grips(true)], ['#cRT', 7, () => grips(false)],
  ['#cSkin', 8, () => { save('msarm.phone.pad', CTL.skin = SKINS[(SKINS.indexOf($('#ctl').dataset.skin) + 1) % 3]); draw(); if (!calm) run($('.shell'), [{opacity: .2}, {opacity: 1}], 320, 'ease-out'); }], ['#cMS', 16, () => { if (!reach()) { CTL.ask = !CTL.ask; draw(); if (CTL.ask && !calm) run($('#cJoin'), [{opacity: 0, transform: 'translateY(-60%) scale(.92)'}, {transform: 'none'}], 380, SOFT); } }]];
for (const [q, , act] of KEYS) {                              // at once under the thumb; a keyboard still works
  const b = $(q), off = () => b.classList.remove('on'); b.addEventListener('pointerdown', e => { if (e.button) return; b.classList.add('on'); buzz(8); act(); draw(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, off);
  b.onclick = e => { if (!e.detail) act(); }; b.addEventListener('contextmenu', e => e.preventDefault());
}
$('#wCtl').onclick = () => openCtl(true); $('#bPad').onclick = () => openCtl(); $('#cState').onclick = () => { if (!reach()) { CTL.ask = true; draw(); } }; $('#cOut').onclick = $('#cOut2').onclick = leaveCtl; $('#cStop').onclick = () => stop(); $('#cNo').onclick = () => { CTL.ask = false; draw(); };
$('#cJoin').onsubmit = e => { e.preventDefault(); CTL.tries = 0; $('#cCode').blur(); join($('#cCode').value); };
$('#ctl').addEventListener('click', () => { if (!native && !document.fullscreenElement && !CTL.full) wide(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && CTL.on && CTL.full) leaveCtl(); });

/* ---------- Stop ---------- */
function stop(on = !st.stop, guest = null) {
  if (on && !(st.stop && !ROOM.stopBy)) ROOM.stopBy = guest;
  st.stop = on; if (on) { st.mode = ''; st.belt = false; hold(); buzz([40, 40, 40]); }
  if (BLE.chr) { if (on) BLE.sync = 1.2; ble(on ? 'X' : 'R'); }
  if (LINK.kind === 'studio') { RM.stopT = st.time; RM.send({t: 'estop', on}); }
  if (on) toast('Stopped. Press Release to go on.'); wake = 1; draw();
}
$('#stop').onclick = () => stop();
document.addEventListener('visibilitychange', () => { if (document.hidden) { sticks.forEach(s => s.off()); dragOff(); if (st.mode) endMode(); hold(); if (HAND.on) stopHand(); } else { awake(); if (CTL.on) navigator.wakeLock?.request('screen').then(l => CTL.lock = l, () => {}); } wake = 1; });

/* ---------- touch controls ---------- */
const sticks = [stick($('#stick'), 1), stick($('#lift'), 0), stick($('#cStick'), 1), stick($('#cLift'), 1), cross($('#cPad'))];
function stick(b, both) {
  const far = +b.dataset.far || 1, k = b.firstElementChild, s = {x: 0, y: 0, on: false, off() { s.x = s.y = 0; s.on = false; b.classList.remove('on'); k.style.setProperty('--x', '0px'); k.style.setProperty('--y', '0px'); }};
  const move = e => {
    const r = b.getBoundingClientRect(), R = far > 1 ? r.height * .17 : (r.height - k.offsetHeight) / 2 - 6; let x = both ? (e.clientX - r.left - r.width / 2) / far : 0, y = (e.clientY - r.top - r.height / 2) / far;      // a cap that only leans: the thumb goes further than it does
    const d = Math.hypot(x, y); if (d > R) { x *= R / d; y *= R / d; }
    k.style.setProperty('--x', x + 'px'); k.style.setProperty('--y', y + 'px');
    const n = v => Math.abs(v) < .1 ? 0 : Math.sign(v) * ((Math.abs(v) - .1) / .9) ** 1.5; s.x = n(x / R); s.y = n(y / R);
  };
  b.addEventListener('pointerdown', e => { if (!may()) return; byHand(); b.setPointerCapture(e.pointerId); s.on = true; b.classList.add('on'); buzz(8); move(e); });
  b.addEventListener('pointermove', e => { if (s.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, s.off);
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { const d = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[e.key]; if (d && (both || d[1]) && may()) { e.preventDefault(); byHand(); s.on = true; [s.x, s.y] = d; } });
  b.addEventListener('keyup', s.off); b.addEventListener('blur', s.off);
  return s;
}
// the arrows on the controller screen: slow and exact, held down as long as the thumb stays
function cross(b) {
  const k = b.firstElementChild, s = {x: 0, y: 0, on: false, off() { s.x = s.y = 0; s.on = false; k.style.setProperty('--x', 0); k.style.setProperty('--y', 0); }};
  const move = e => { const r = b.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y), far = d > r.width * .1, nx = far ? Math.round(x / d * .9) : 0, ny = far ? Math.round(y / d * .9) : 0; if ((nx || ny) && (nx !== s.x || ny !== s.y)) buzz(8); s.x = nx; s.y = ny; k.style.setProperty('--x', nx); k.style.setProperty('--y', -ny); };
  b.addEventListener('pointerdown', e => { if (!may()) return; byHand(); b.setPointerCapture(e.pointerId); s.on = true; move(e); }); b.addEventListener('pointermove', e => { if (s.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'keyup']) b.addEventListener(n, s.off); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { const d = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[e.key]; if (d && may()) { e.preventDefault(); byHand(); s.on = true; [s.x, s.y] = d; } });
  return s;
}
function toggleGrip() { if (!may()) return; byHand(); setGrip(st.tgt.grip < .5); draw(); }
$('#grip').onclick = toggleGrip;

/* ---------- touch the arm: the gripper follows the finger, as if it lay on a pane of glass that faces you ---------- */
const DRAG = {on: false, id: 0, p: new THREE.Vector3(), off: new THREE.Vector3(), n: new THREE.Vector3(), pane: new THREE.Plane(), ray: new THREE.Raycaster(), v: new THREE.Vector2(), tap: 0, used: read('msarm.phone.drag', false)}, TIP = $('#tip');
const canDrag = () => page === 'drive' && !VR.on && !CTL.on && !st.stop && !HAND.on && !(LINK.kind === 'studio' && !RM.drive) && !(LINK.kind === 'ble' && !BLE.ready);
const spotTool = () => { const p = tcp().project(camera); return [(p.x + 1) / 2 * fitW, (1 - p.y) / 2 * fitH]; };
function reachOf(e) { const r = gl.domElement.getBoundingClientRect(); DRAG.v.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); DRAG.ray.setFromCamera(DRAG.v, camera); return DRAG.ray.ray.intersectPlane(DRAG.pane, DRAG.n); }
function dragOff() { if (!DRAG.on) return; DRAG.on = false; TIP.classList.remove('on'); if (!DRAG.used) save('msarm.phone.drag', DRAG.used = true); wake = 1; tip(); }
{
  const box = $('[data-view=drive]');
  box.addEventListener('pointerdown', e => {                  // before the camera's own fingers get it
    if (!gl || page !== 'drive') return; if (DRAG.on) { e.stopPropagation(); return; } land(); const r = gl.domElement.getBoundingClientRect(), [x, y] = spotTool(), n = performance.now();
    if (Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) > 52) { if (n - DRAG.tap < 300) { DRAG.tap = 0; e.stopPropagation(); show('drive'); } else DRAG.tap = n; return; }      // two taps beside it: the first view again
    e.stopPropagation(); if (!canDrag()) { may(); return; } byHand(); const f = fk(st.tgt), d = camera.getWorldDirection(new THREE.Vector3()); d.y = 0; d.normalize(); DRAG.p.set(f.x, f.y, f.z); DRAG.pane.setFromNormalAndCoplanarPoint(d, DRAG.p);
    const q = reachOf(e); if (!q) return; DRAG.off.copy(DRAG.p).sub(q); DRAG.on = true; DRAG.id = e.pointerId; box.setPointerCapture(e.pointerId); TIP.classList.add('on'); buzz(8); wake = 1;
  }, true);
  box.addEventListener('pointermove', e => { if (!DRAG.on || e.pointerId !== DRAG.id) return; const q = reachOf(e); if (q) DRAG.p.copy(q).add(DRAG.off); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(n, e => { if (e.pointerId === DRAG.id) dragOff(); });
}
// moves the arm's goal towards a point in the room, no faster than the arm can follow
function towards(p, a, dt) {
  const f = fk(st.tgt), m = 2.4 * dt, dYaw = clamp((clamp(Math.atan2(-p.z, p.x) / DEG, ...LIM.yaw) - st.tgt.yaw) * a, -120 * dt, 120 * dt), dR = clamp((clamp(Math.hypot(p.x, p.z), .7, 2.95) - f.r) * a, -m, m), dY = clamp((clamp(p.y, .12, 3.1) - f.y) * a, -m, m);
  if (Math.abs(dYaw) > .03 || Math.abs(dR) > .001 || Math.abs(dY) > .001) jog(dYaw, dR, dY);
}
function stepDrag(dt) { if (!DRAG.on) return; if (!canDrag()) { dragOff(); return; } if (st.mode) byHand(); ROOM.mine = st.time; towards(DRAG.p, 1 - Math.exp(-dt * 14), dt); }
function tip() {                                              // the ring on the gripper: there until it was used once, then only under the finger
  const on = page === 'drive' && view === 'drive' && !G.on && !VR.on && (DRAG.on || (!DRAG.used && canDrag())); if (TIP.hidden === on) TIP.hidden = !on; if (on) { const [x, y] = spotTool(); TIP.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
}

/* ---------- the first page lives: now and then the arm on the screen does something small ----------
   Only a picture. st.cur and st.tgt never change, so nothing is ever sent to a real arm or to a room, and it runs only in the simulation. */
const LIFE = {on: false, pose: {...HOME}, a: null, b: null, t: 0, list: null, i: 0, n: 0, idle: 0, hold: false, cube: null, side: 0};
const shown = () => LIFE.on ? LIFE.pose : st.cur, K4 = ['yaw', 'sh', 'el', 'grip'];
const ACTS = [
  () => [[.9, {yaw: -20, sh: 112, el: 26}], [.35, {grip: .15}], [.3, {grip: 1}], [.35, {grip: .15}], [.3, {grip: 1}], [1, null]],
  () => { const at = s => ({yaw: s ? 38 : 6, r: 2.42}), a = at(LIFE.side), b = at(1 - LIFE.side), y = CUBE / 2 + .01, l = [[a, .55, 1], [a, 0, 1], [a, 0, .2], [a, .7, .2], [b, .7, .2], [b, 0, .2], [b, 0, 1], [b, .6, 1]].map(([p, up, grip]) => { const j = ik(p.yaw, p.r, y + up); return j && {...j, grip}; }); if (l.includes(null)) return null;
    lifeCube(a, y); LIFE.side = 1 - LIFE.side; return [[1, l[0]], [.6, l[1]], [.35, l[2], true], [.6, l[3]], [1.2, l[4]], [.6, l[5]], [.3, l[6], false], [.6, l[7]], [1, null]]; },
  () => [[1, {yaw: 34, sh: 96, el: 12}], [.5, {el: 22}], [1.5, {yaw: -34, el: 6}], [.5, {el: 20}], [1.1, null]],
  () => [[.8, {sh: 82, el: -26}], [.7, {sh: 118, el: 8}], [.8, null]]
];
function lifeCube(a, y) {
  let c = LIFE.cube; if (!c) { c = LIFE.cube = mesh(cubeGeo, new THREE.MeshStandardMaterial({color: COLORS[1], roughness: .42})); scene.add(c); LIFE.n && c.material.color.set(COLORS[LIFE.n % 3]); c.scale.setScalar(.001); }
  c.position.set(Math.cos(a.yaw * DEG) * a.r, y, -Math.sin(a.yaw * DEG) * a.r); c.rotation.y = a.yaw * DEG; c.visible = true;
}
const lifeOk = () => page === 'home' && view === 'home' && sim() && !calm && !st.mode && !st.belt && !st.held && !st.stop && !ROOM.code && !RM.peer && !CTL.on && !VR.on && !$('#dlg').open && !document.hidden && there(.05);
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { LIFE.idle = 0; LIFE.list = null; }, true); $('#home').addEventListener('scroll', () => { LIFE.idle = 0; LIFE.list = null; }, {passive: true});
function stepLife(dt) {
  const ok = lifeOk(), c = LIFE.cube; if (!ok) { LIFE.idle = 0; LIFE.list = null; } else LIFE.idle += dt;
  if (LIFE.list) {
    LIFE.t += dt; const s = LIFE.list[LIFE.i], x = Math.min(1, LIFE.t / s[0]), k = x * x * (3 - 2 * x); for (const j of K4) LIFE.pose[j] = lerp(LIFE.a[j], LIFE.b[j], k);
    if (x === 1) { if (s[2] != null) LIFE.hold = s[2]; if (++LIFE.i < LIFE.list.length) lifeGo(); else { LIFE.list = null; LIFE.on = false; LIFE.idle = 0; } }
  } else if (LIFE.on) {                                       // touched: back to the real pose at once
    const k = 1 - Math.exp(-dt * 14); LIFE.hold = false; let far = 0; for (const j of K4) { LIFE.pose[j] = lerp(LIFE.pose[j], st.cur[j], k); far = Math.max(far, Math.abs(LIFE.pose[j] - st.cur[j]) * (j === 'grip' ? 40 : 1)); } if (far < .3) LIFE.on = false; wake = Math.max(wake, .1);
  } else if (ok && READY.done && LIFE.idle > (LIFE.n === 0 ? 2.5 : LIFE.n < 6 ? 5 : 20)) {      // after a while it rests longer, for the battery
    const l = ACTS[LIFE.n++ % ACTS.length](); LIFE.idle = 0; if (l) { Object.assign(LIFE.pose, st.cur); LIFE.list = l; LIFE.i = 0; LIFE.on = true; lifeGo(); }
  }
  if (LIFE.on) wake = Math.max(wake, .1);
  if (c?.visible) { const want = LIFE.list && LIFE.list.length > 8 && LIFE.i < LIFE.list.length - 1 ? 1 : 0, k = lerp(c.scale.x, want, 1 - Math.exp(-dt * 12)); if (!want && k < .02) c.visible = false; c.scale.setScalar(Math.max(k, .001)); wake = Math.max(wake, .1); }
}
function lifeGo() { LIFE.t = 0; LIFE.a = {...LIFE.pose}; LIFE.b = {...LIFE.pose, ...(LIFE.list[LIFE.i][1] || st.cur)}; }

/* ---------- small moving pictures of the saved moves ----------
   Each move is drawn once, 24 pictures in a row, one with every picture of the screen while the page rests. After that the phone only shifts the strip. */
const REEL = {done: new Map(), todo: [], cam: null, n: 24, w: 128, h: 112, t: 0};
function reelLine(m) {                                        // when the arm is where, from the speed of its joints
  const S = m.steps, L = []; let t = 0; S.forEach((s, i) => { const a = S[(i || S.length) - 1]; t += Math.max(.12, ...J3.map(k => Math.abs(s[k] - a[k]) / VMAX[k]), Math.abs(s.grip - a.grip) / 3); L.push([t, s]); t += Math.min(s.wait || 0, .6); L.push([t, s]); }); return {L, t, last: S[S.length - 1]};
}
function reelPose(l, t) { let a = [0, l.last]; for (const b of l.L) { if (t <= b[0]) { const x = clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1), k = x * x * (3 - 2 * x), o = {}; for (const j of K4) o[j] = lerp(+a[1][j], +b[1][j], k); return o; } a = b; } return {...l.last}; }
function reel(m) {
  const box = el('i', {className: 'reel'}), key = packMove({...m, name: '', loop: false}), it = REEL.done.get(key); box.setAttribute('aria-hidden', 'true');
  if (it && !it.used) { it.used = true; box.append(it.c); } else if (it) { const c = it.c.cloneNode(); c.getContext('2d').drawImage(it.c, 0, 0); box.append(c); } else REEL.todo.push({m, key, box, i: 0}); return box;
}
function reelStep(dt) {
  const j = REEL.todo[0]; if (!j || view !== 'moves' || page !== 'moves' || G.on || st.mode || VR.on || CTL.on || !READY.done || !there(.05)) { REEL.t = 0; return; } if ((REEL.t += dt) < .45) return;       // not while something moves
  const {w, h, n} = REEL, dom = gl.domElement; if (dom.width < w || dom.height < h) return;
  if (!j.c) { j.c = el('canvas', {width: w * n, height: h}); j.g = j.c.getContext('2d'); j.l = reelLine(j.m); j.c.style.setProperty('--t', clamp(j.l.t * .8, 1.8, 5).toFixed(2) + 's'); }
  if (!REEL.cam) { const c = REEL.cam = new THREE.PerspectiveCamera(26, w / h, .1, 60); c.position.set(5.4, 2.1, 6.6).setLength(7.6).add(new THREE.Vector3(.95, 1.36, 0)); c.lookAt(.95, 1.36, 0); }
  A.applyPose(reelPose(j.l, j.l.t * j.i / n), false); A.arm.updateMatrixWorld(true); const hid = [cell.cell, G.sheet, ...st.cubes.map(c => c.m), ...(SOFT3 ? [SOFT3.back] : [])].map(o => [o, o.visible]); hid.forEach(([o]) => o.visible = false);
  gl.setViewport(0, 0, w / fitR, h / fitR); gl.setScissor(0, 0, w / fitR, h / fitR); gl.setScissorTest(true); gl.render(scene, REEL.cam); j.g.drawImage(dom, 0, dom.height - h, w, h, j.i * w, 0, w, h);
  gl.setScissorTest(false); gl.setViewport(0, 0, fitW, fitH); hid.forEach(([o, v]) => o.visible = v); A.applyPose(st.cur, !!st.held); A.arm.updateMatrixWorld(true); render(); Q.skip = 8;
  if (++j.i < n) return; REEL.todo.shift(); REEL.done.set(j.key, {c: j.c, used: true}); if (REEL.done.size > 40) REEL.done.delete(REEL.done.keys().next().value); j.box.append(j.c); run(j.c, [{opacity: 0}, {opacity: 1}], 220, 'ease-out');
}

/* ---------- gamepad: same buttons as in the studio. On the controller screen it has all the buttons of that screen, and they light up there ---------- */
const PAD = {was: [], name: '', id: ''}, DP = {x: 0, y: 0, h: 0, back: false};
// of several gamepads, the one that was touched last
function thePad() {
  const all = [...(navigator.getGamepads?.() || [])].filter(Boolean), busy = all.find(g => g.buttons.some(b => b.pressed)); if (busy) PAD.id = busy.id + busy.index;
  return all.find(g => g.id + g.index === PAD.id) || all.find(g => g.mapping === 'standard') || all[0];
}
function gamepad() {
  const g = thePad(); DP.x = DP.y = DP.h = 0; if (!g) { PAD.name = ''; if (PAD.was.length && CTL.on) mirror([], []); PAD.was = []; return null; }
  PAD.name = g.id; const b = g.buttons.map(x => x.pressed || x.value > .5), hit = i => b[i] && !PAD.was[i], first = !PAD.was.length, a = g.axes;
  // some phones report the arrows as axes: 6 and 7, or eight directions on axis 9
  if (g.mapping !== 'standard' && a.length > 7) { const h = a.length > 9 && a[9] && Math.abs(a[9]) < 1.02 ? Math.round((a[9] + 1) * 3.5) : -1; b[12] ||= a[7] < -.5 || [7, 0, 1].includes(h); b[13] ||= a[7] > .5 || [3, 4, 5].includes(h); b[14] ||= a[6] < -.5 || [5, 6, 7].includes(h); b[15] ||= a[6] > .5 || [1, 2, 3].includes(h); }
  DP.x = !!b[15] - !!b[14]; DP.y = !!b[12] - !!b[13]; DP.h = !!b[5] - !!b[4];
  if (!first) { if (hit(11)) stop(); if (hit(9)) sorting() ? endSort() : startSort(); if (CTL.on) { for (const [, n, act] of KEYS) if (n !== 8 && hit(n)) act(); } else { if (hit(0)) toggleGrip(); if (hit(1)) goHome(); } if (VR.on && hit(8)) VR.to = true; }
  const z = v => Math.abs(v || 0) < .15 ? 0 : v, r = [z(a[0]), z(a[1]), z(a[3])]; if (CTL.on) { mirror(b, [r[0], r[1], z(a[2]), r[2]]); r[0] += DP.x * .35; r[1] -= DP.y * .35; } PAD.was = b; return r;
}
function mirror(b, a) {
  for (const [q, n] of KEYS) if (!!b[n] !== !!PAD.was[n]) $(q).classList.toggle('on', !!b[n]);
  [['#cStick', 2, 0], ['#cLift', 3, 2]].forEach(([q, i, j]) => { if (sticks[i].on) return; const k = $(q).firstElementChild, R = $(q).offsetHeight * .17; k.style.setProperty('--x', (a[j] || 0) * R + 'px'); k.style.setProperty('--y', (a[j + 1] || 0) * R + 'px'); });
  if (!sticks[4].on) { const k = $('#cPad').firstElementChild; k.style.setProperty('--x', DP.x); k.style.setProperty('--y', DP.y); }
}

/* ---------- the hand in front of the camera (MediaPipe, runs on the phone) ---------- */
const HP = new HandPilot(), HAND = {on: false, busy: false, eye: null, stream: null, face: 'user', vt: -1, at: 0};
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
async function startHand(face) {
  if (HAND.busy) return; HAND.busy = true; const want = HAND.ask = {}; $('#cam').hidden = false; put($('#camTxt'), t(native ? 'Loading' : 'Loading, about 17 MB the first time')); $('#bHand').setAttribute('aria-pressed', true);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: face}, width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 60}}, audio: false});
    HAND.stream = stream; const v = $('#vid'); v.srcObject = stream; await v.play();
    if (!HAND.eye) HAND.eye = await HandEye.open({slow: 40, worker: '/ms-arm/hand-worker.js?v=3', app: !!native});   // the graphics chip is for the arm: use it only when the processor is slow
    HAND.eye.see = sawHand;
    if (HAND.ask !== want) { HAND.busy = false; stopHand(); return; }
    Object.assign(HAND, {on: true, face, vt: -1}); HP.reset();
    $('#cam').classList.toggle('mirror', face === 'user'); byHand(); toast('Pinch closes, a fist pauses');
  } catch (e) { stopHand(); toast(e?.name === 'NotAllowedError' ? 'Allow the camera and try again' : 'Hand tracking could not start'); }
  HAND.busy = false;
}
function stopHand() { HAND.on = false; HAND.ask = null; HP.reset(); HAND.stream?.getTracks().forEach(x => x.stop()); HAND.stream = null; $('#cam').hidden = true; $('#bHand').setAttribute('aria-pressed', false); }
$('#bHand').onclick = () => HAND.on || HAND.busy ? stopHand() : may() && startHand('user');
const handLive = () => HAND.on && HP.seen && !st.stop;
function stepHand(dt) {
  if (!HAND.on) return; const v = $('#vid'), now = performance.now() / 1000;
  // in VR about 15 small pictures a second are searched, the rest of the phone is for the view
  if (v.readyState > 1 && v.currentTime !== HAND.vt && !(VR.on && now - HAND.at < .06) && HAND.eye.look(v, VR.on ? 320 : 0)) { HAND.vt = v.currentTime; HAND.at = now; }
  if (!handLive() || HP.fist || !HP.ready || (LINK.kind === 'studio' && !RM.drive)) { HP.ref = null; return; }
  if (st.mode) byHand();
  if (HP.pinch === st.tgt.grip > .5) setGrip(!HP.pinch);
  const fw = (VR.on ? VR.cam : camera).getWorldDirection(new THREE.Vector3()); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(1, 0, 0); fw.normalize();
  HP.step({dt, t: now, tool: () => ({...fk(st.tgt), yaw: st.tgt.yaw}), ahead: LINK.kind === 'studio' ? 0 : Math.max(...J3.map(k => Math.abs(st.tgt[k] - st.cur[k]))),
    side: [-fw.z, fw.x], fwd: [fw.x, fw.z], depth: true, mirror: HAND.face === 'user', yaw: LIM.yaw, jog});
}
function sawHand(Ls, Ws) {
  if (!HAND.on) return; const L = Ls[0], v = $('#vid'), now = performance.now() / 1000, cv = $('#camCv'), g = cv.getContext('2d'); if (cv.width !== v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; }
  const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  if (!L) { HP.miss(now); put($('#camTxt'), t(HP.seen ? 'Moving' : 'No hand, the arm holds')); return; }
  HP.see({P: L, W: Ws[0]}, W / H, now);                       // a fist lets you move your hand back
  if (!VR.on) { g.strokeStyle = HP.fist ? '#9a9da3' : '#ff6a2b'; g.lineWidth = 5; g.beginPath(); for (const [a, b] of BONES) { g.moveTo(L[a].x * W, L[a].y * H); g.lineTo(L[b].x * W, L[b].y * H); } g.stroke(); }
  put($('#camTxt'), t(HP.fist ? 'Fist, paused' : HP.pinch ? 'Gripper closed' : 'Moving'));
}

/* ---------- VR box: two pictures side by side, the phone's gyroscope turns your head ---------- */
const VR = {on: false, cam: new THREE.PerspectiveCamera(80, 1, .03, 80), eyes: new THREE.StereoCamera(), ori: null, q: null, look: null, tap: 0, lock: null, drag: null, now: null, at: 0, turn: new THREE.Vector3()};
VR.eyes.eyeSep = .1; const VPOS = new THREE.Vector3(3.5, 2.3, 3), VLOOK = new THREE.Vector3(1.25, .85, .1);
addEventListener('deviceorientation', e => {
  if (e.alpha == null) return; VR.ori = e; if (!VR.on) return; const n = performance.now(), q = read3(new THREE.Quaternion()), dt = n - VR.at;
  // how fast the head turns, smoothed: the picture is drawn for where the head will be when it is shown
  if (VR.now && dt > 4 && dt < 120) { const d = VR.now.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); VR.turn.lerp(new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(2 / dt), .5); } else VR.turn.set(0, 0, 0);
  VR.now = q; VR.at = n;
});
// from when the sensor measured to when this picture is on the screen, counted from the screen's own clock, so it is the same in every picture
const ahead = at => clamp((VR.t || performance.now()) + 2 * beat() - at, 0, 45);
const TURN = new THREE.Vector3(), AHEAD = new THREE.Quaternion(), UP = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), ASIDE = new THREE.Quaternion(), ZED = new THREE.Vector3(0, 0, 1);
function head(q) {                                             // null on a device without these sensors
  const h = native?.head?.();                                 // the Android app: the phone's own sensors, 200 times a second, not rounded
  if (h) {
    q.set(h[0], h[1], h[2], h[3]); const v = TURN.set(h[4], h[5], h[6]).length(), a = v * clamp((v - .03) / .1, 0, 1) * ahead(performance.now() - h[7]) / 1000;
    if (a > 1e-5) q.multiply(AHEAD.setFromAxisAngle(TURN.divideScalar(v), a));
    return q.premultiply(UP).multiply(ASIDE.setFromAxisAngle(ZED, -((screen.orientation?.angle ?? window.orientation) || 0) * DEG));
  }
  if (!VR.ori) return null;
  if (!VR.on || !VR.now) return read3(q); const v = VR.turn.length(), go = clamp((v - .00012) / .0004, 0, 1) * ahead(VR.at), a = v * go;   // radians a millisecond; nothing is added while the head is still
  q.copy(VR.now); return a > 1e-5 ? q.multiply(new THREE.Quaternion().setFromAxisAngle(VR.turn.clone().divideScalar(v), a)) : q;
}
function read3(q) {
  const o = VR.ori, a = ((screen.orientation?.angle ?? window.orientation) || 0) * DEG;
  return q.setFromEuler(new THREE.Euler(o.beta * DEG, o.alpha * DEG, -o.gamma * DEG, 'YXZ')).multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a));
}
// The arrows of a gamepad move you: forward and back where you look, sideways, LB and RB down and up; Back takes you to the start.
// In a room the gamepad on the computer does it too. Same speed and limits as in the studio.
VR.go = new THREE.Vector3(); VR.vel = new THREE.Vector3(); VR.to = false; const WALK = {want: new THREE.Vector3(), side: new THREE.Vector3(), back: false};
function stepWalk(dt) {
  if (!VR.on) return; const far = LINK.kind === 'studio' ? RM.last?.dp : null, x = DP.x || far?.[0] || 0, y = DP.y || far?.[1] || 0, h = DP.h || far?.[2] || 0, {want, side} = WALK, p = VR.go;
  if (far && !!far[3] !== WALK.back) { WALK.back = !!far[3]; if (WALK.back) VR.to = true; } if (VR.to) { VR.to = false; p.set(0, 0, 0); VR.vel.set(0, 0, 0); center(); return; }
  VR.cam.getWorldDirection(want); side.set(-want.z, 0, want.x); if (side.lengthSq() > 1e-6) side.normalize(); want.multiplyScalar(y).addScaledVector(side, x); want.y += h; if (want.lengthSq() > 1) want.normalize();
  VR.vel.lerp(want.multiplyScalar(2.4), 1 - Math.exp(-dt * 9)); if (VR.vel.lengthSq() < 1e-4) { VR.vel.set(0, 0, 0); return; }
  p.addScaledVector(VR.vel, dt).add(VPOS); p.y = clamp(p.y, .15, 7); const d = Math.hypot(p.x, p.z); if (d > 10) { p.x *= 10 / d; p.z *= 10 / d; } p.sub(VPOS);
}
function center() {
  const d = VLOOK.clone().sub(VPOS), yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); HP.ref = null;
  const h = head(new THREE.Quaternion()); if (!h) { VR.look = [pitch, yaw]; return; }
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(h), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw - Math.atan2(-f.x, -f.z));
  VR.q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), pitch - Math.asin(clamp(f.y, -1, 1))).multiply(turn);
}
// Both eyes are drawn in one go: every piece is drawn twice by the graphics chip itself, once for each half of the screen.
// That costs the processor no more than one eye, so the arm is new in every picture, for both eyes at the same moment.
const ST = {A: {value: 1}, O: {value: 0}, S: {value: .05}}, DRESS = {on: false, list: [], mats: new Map(), geos: new WeakMap()};
// The shadow on the floor: the arm, the belt and the boxes are pressed flat along the light into a small picture, blurred once, and painted on the floor.
// It is made again only when something moved, and costs one look at a picture for each point instead of about 30.
let DUSK = null;
function duskMake() {
  const rt = n => new THREE.WebGLRenderTarget(n, n, {depthBuffer: false}), a = rt(320), b = rt(192), r = 4.4, x = 1.5, z = (BELT.z0 + BELT.z1) / 2, L = G.key.position;
  const flat = new THREE.ShaderMaterial({side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: {l: {value: new THREE.Vector2(L.x / L.y, L.z / L.y)}, at: {value: new THREE.Vector3(x, z, r)}},
    vertexShader: 'uniform vec2 l; uniform vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.); gl_Position = vec4((w.xz - l * max(w.y, 0.) - at.xy) / at.z, 0., 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }'});
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const blur = new THREE.ShaderMaterial({depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: {t: {value: a.texture}}, vertexShader: 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { float s = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture2D(t, u + vec2(x, y) * 1.7 / 320.).r * (2. - abs(float(x))) * (2. - abs(float(y))); gl_FragColor = vec4(s / 16.); }'});
  const q = new THREE.Mesh(tri, blur), one = new THREE.Scene(); q.frustumCulled = false; one.add(q);
  // light falls on a flat floor the same everywhere, so its color is worked out once here
  const c = floor.material.color.clone().multiplyScalar((L.y / L.length() * G.key.intensity + 2.6) / Math.PI), ground = new THREE.MeshBasicMaterial({color: c}); ground.userData.dusk = {tex: {value: b.texture}, at: flat.uniforms.at, dark: {value: .22}};
  const cam = new THREE.OrthographicCamera(-60, 60, 60, -60, .1, 200); cam.position.set(0, 100, 0); cam.lookAt(0, 0, 0); cam.layers.set(2); cam.updateMatrixWorld(); return DUSK = {day: c.clone(), a, b, flat, one, ground, cam, none: new THREE.Camera()};
}
function duskDraw(back) {
  const {a, b, flat, one, cam, none} = DUSK, bg = scene.background; DRESS.list.forEach(d => d[0].geometry.instanceCount = 1); scene.background = null; scene.overrideMaterial = flat; gl.setRenderTarget(a); gl.render(scene, cam);
  scene.overrideMaterial = null; scene.background = bg; gl.setRenderTarget(b); gl.render(one, none); gl.setRenderTarget(back); DRESS.list.forEach(d => d[0].geometry.instanceCount = 2);
}
function stereo(m) {                                          // the same paint, for both eyes
  let c = DRESS.mats.get(m); if (c) return c; const o = {map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, depthTest: m.depthTest};
  c = m.isMeshBasicMaterial ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o); c.color = m.color; if (m.emissive && !m.isMeshBasicMaterial) { c.emissive = m.emissive; c.emissiveIntensity = m.emissiveIntensity; }
  c.onBeforeCompile = h => {
    Object.assign(h.uniforms, {eA: ST.A, eO: ST.O, eS: ST.S});
    h.vertexShader = 'uniform float eA, eO, eS; varying float eCut;\n' + h.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      float eye = float(gl_InstanceID & 1) * 2. - 1.; gl_Position.x = eA * (mvPosition.x - eye * eS) + eye * eO * mvPosition.z; eCut = gl_Position.w + eye * gl_Position.x; gl_Position.x = .5 * (gl_Position.x + eye * gl_Position.w);`);
    h.fragmentShader = 'varying float eCut;\n' + h.fragmentShader.replace('void main() {', 'void main() {\nif (eCut < 0.) discard;');
    const k = m.userData.dusk; if (!k) return; Object.assign(h.uniforms, {dT: k.tex, dAt: k.at, dK: k.dark}); h.vertexShader = 'uniform vec3 dAt; varying vec2 dU;\n' + h.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ndU = ((modelMatrix * vec4(transformed, 1.)).xz - dAt.xy) / dAt.z * .5 + .5;');
    h.fragmentShader = 'uniform sampler2D dT; uniform float dK; varying vec2 dU;\n' + h.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1. - dK * texture2D(dT, dU).r;');
  };
  c.customProgramCacheKey = () => m.userData.dusk ? 'ground' : 'both'; DRESS.mats.set(m, c); return c;
}
function twice(g) { let t = DRESS.geos.get(g); if (!t) { t = new THREE.InstancedBufferGeometry(); t.index = g.index; t.attributes = g.attributes; g.boundingSphere || g.computeBoundingSphere(); t.boundingSphere = g.boundingSphere; t.instanceCount = 2; DRESS.geos.set(g, t); } return t; }
const wear = o => { DRESS.list.push([o, o.material, o.geometry, o.receiveShadow]); o.receiveShadow = false; if (o.castShadow) o.layers.enable(2); o.material = stereo(o.material); o.geometry = twice(o.geometry); };
function dress(on) {
  if (on === DRESS.on) return; DRESS.on = on;
  if (!on) { DRESS.list.forEach(([o, m, g, r]) => { o.material = m; o.geometry = g; o.receiveShadow = r; }); DRESS.list = []; DRESS.mats.forEach(m => m.dispose()); DRESS.mats.clear(); return; }
  if (!DUSK) duskMake(); DUSK.ground.userData.dusk.dark.value = G.key.castShadow ? .22 : 0; const was = floor.material; floor.material = DUSK.ground; scene.traverse(o => { if (o.isMesh && (o.material.isMeshStandardMaterial || o.material.isMeshLambertMaterial || o.material.isMeshBasicMaterial)) wear(o); }); DRESS.list.find(d => d[0] === floor)[1] = was;
}
// Only a phone that can't draw the arm in time for every picture gets this: the arm is drawn in every second one, a little wider than what is seen,
// and in between that picture is turned to where the head is now, which is exact for a turning head.
let WARP = null;
function warp() {
  if (WARP) return WARP; const t = new THREE.WebGLRenderTarget(4, 4, {samples: 2, colorSpace: THREE.SRGBColorSpace}); t.texture.internalFormat = 'RGBA8'; t.isXRRenderTarget = true;      // finished colors, as on the screen
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.ShaderMaterial({uniforms: {t: {value: null}, to: {value: new THREE.Matrix3()}, side: {value: 0}}, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'uniform mat3 to; varying vec3 u; void main() { u = to * vec3(position.xy, 1.); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float side; varying vec3 u; void main() { vec2 p = u.xy / u.z; gl_FragColor = vec4(texture2D(t, vec2((clamp(p.x, .002, .998) + side) * .5, p.y)).rgb, 1.); }'});
  const mesh = new THREE.Mesh(tri, m), one = new THREE.Scene(); mesh.frustumCulled = false; one.add(mesh); return WARP = {t, m, one, cam: new THREE.Camera(), q: new THREE.Quaternion(), n: 9, size: ''};
}
const WIDE = 1.16, NEAR = {q: new THREE.Quaternion(), a: new THREE.Matrix4(), b: new THREE.Matrix3(), c: new THREE.Matrix3()};
let dusk = '';
function look(L, wide) {                                       // draws the arm for both eyes
  const c = VR.cam, k = wide ? 1 / WIDE : 1, seen = shadows();
  for (const l of [st.cubes.map(x => x.m), RM.cubes]) for (const m of l) if (!m.geometry.isInstancedBufferGeometry) wear(m);
  if (G.key.castShadow && seen !== dusk) { dusk = seen; duskDraw(wide ? WARP.t : null); }
  ST.A.value = L.a * k; ST.O.value = L.o * k; const e = c.projectionMatrix.elements; e[0] = L.all * k; e[5] = L.y * k; e[8] = e[9] = 0; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); gl.render(scene, c);
}
function drawVR() {
  const c = VR.cam, w = fitW, h = fitH; c.position.copy(VPOS).add(VR.go);
  if (head(c.quaternion)) { if (!VR.q) center(); c.quaternion.premultiply(VR.q); } else { if (!VR.look) center(); c.rotation.set(VR.look[0], VR.look[1], 0, 'YXZ'); }
  c.updateMatrixWorld(); showLook(c);
  // the lenses are 62 mm apart, about 160 CSS pixels an inch; each eye's picture reaches from the middle to the very edge of the screen
  const off = Math.min(w / 4, 31 / (25.4 / 160)), tan = Math.tan(c.fov * DEG / 2) / (h / 2), a = 4 / (w * tan), meet = .005, L = {a, o: 1 - 4 * off / w - a * meet, y: 2 / (h * tan), all: .95 / (Math.max(off, w / 2 - off) * tan + .02)};
  const every = vstep()[1]; VR.fresh = true; if (every === 1) { look(L); return; }
  const W = warp(), tw = Math.round(w * fitR * WIDE), th = Math.round(h * fitR * WIDE), size = tw + 'x' + th; if (size !== W.size) { W.size = size; W.t.setSize(tw, th); W.n = 9; }
  if (++W.n >= every || VR.vel.lengthSq() > 1e-4 || 2 * Math.acos(Math.min(1, Math.abs(W.q.dot(c.quaternion)))) / DEG > 4.3) { W.n = 0; W.q.copy(c.quaternion); gl.setRenderTarget(W.t); look(L, true); gl.setRenderTarget(null); } else VR.fresh = false;
  // a point on the screen, to its direction now, to its direction in the picture, to its place there
  NEAR.b.setFromMatrix4(NEAR.a.makeRotationFromQuaternion(NEAR.q.copy(W.q).invert().multiply(c.quaternion))); gl.setScissorTest(true); W.m.uniforms.t.value = W.t.texture;
  for (const i of [0, 1]) {
    const o = i ? -L.o : L.o, k = .5 / WIDE; W.m.uniforms.side.value = i;
    W.m.uniforms.to.value.set(k * a, 0, -k * o - .5, 0, k * L.y, -.5, 0, 0, -1).multiply(NEAR.b).multiply(NEAR.c.set(1 / a, 0, -o / a, 0, 1 / L.y, 0, 0, 0, -1));
    gl.setScissor(i * w / 2, 0, w / 2, h); gl.setViewport(i * w / 2, 0, w / 2, h); gl.render(W.one, W.cam);
  }
  gl.setScissorTest(false); gl.setViewport(0, 0, w, h);
}
/* ---------- look to pick: look at a cube for two seconds and the arm takes it, then at a box and it goes in ---------- */
const LOOK = {t: 0, on: null, off: 0, rest: 0, ring: null, dot: null, add: 0, dir: new THREE.Vector3(), v: new THREE.Vector3(), far: 4}, HOLD = 2;
const allCubes = () => LINK.kind === 'studio' ? RM.cubes : st.cubes.filter(c => c.state === 'belt' || c.state === 'table').map(c => c.m);
const nearTool = () => { const p = tcp(); return RM.cubes.some(({position: q}) => Math.hypot(q.x - p.x, q.z - p.z) < .24 && Math.abs(q.y - p.y) < .24); };
const holding = () => LINK.kind === 'studio' ? st.tgt.grip < .5 && nearTool() : !!st.held;
function lookSet() {                                          // the ring that fills, and the dot in the middle of the view
  if (LOOK.ring) return; const m = (color, opacity) => new THREE.MeshBasicMaterial({color, opacity, transparent: true, depthTest: false, depthWrite: false}), add = (g, c, o, n) => { const q = new THREE.Mesh(g, m(c, o)); q.renderOrder = n; q.frustumCulled = false; q.visible = false; scene.add(q); return q; };
  LOOK.back = add(new THREE.RingGeometry(.027, .036, 40), 0x0c0d0f, .28, 20); LOOK.ring = add(new THREE.RingGeometry(.027, .036, 60, 1, Math.PI / 2, -Math.PI * 2), 0xf0560c, 1, 21); LOOK.ring.material.side = THREE.DoubleSide; LOOK.dot = add(new THREE.CircleGeometry(.006, 16), 0x0c0d0f, .75, 22);
}
const looks = () => VR.on && CFG.look && LINK.kind !== 'ble' && !st.stop && !st.mode && !st.belt && !(LINK.kind === 'studio' && (!RM.drive || RM.auto));
function lookCubes() {                                        // something to look at: three cubes in reach on the belt
  if (!sim() || !CFG.look || st.mode || st.belt || st.held) return; const has = st.cubes.filter(c => (c.state === 'belt' || c.state === 'table') && pickPath(c.m.position)); if (has.length) return;
  [.85, .38, -.1].forEach((z, i) => { if (!st.cubes.some(c => c.state === 'belt' && Math.abs(c.m.position.z - z) < CUBE + .03)) addCube(i, BELT.x - .1, BELT.top + CUBE / 2, z); });
}
function stepLook(dt) {
  if (!VR.on || !CFG.look) return; LOOK.rest = Math.max(0, LOOK.rest - dt); if (!looks() || LOOK.rest > 0) { LOOK.t = 0; LOOK.on = null; if (!st.mode) LOOK.add = 0; return; }
  if ((LOOK.add += dt) > 1.2) { LOOK.add = 0; lookCubes(); }
  const c = VR.cam, d = c.getWorldDirection(LOOK.dir), v = LOOK.v; let best = null, near = 1, far = 4;
  const see = (o, x, y, z, size) => { v.set(x, y, z).sub(c.position); const n = v.length(), a = v.divideScalar(n).angleTo(d) / (Math.atan(size / n) + .022 + (LOOK.on === o ? .02 : 0)); if (a < near) { near = a; best = o; far = n; } };     // a little wider than the thing itself, and wider still once it is chosen
  if (holding()) for (const b of BINS) see(b, b.x, b.h * .6, b.z, .34); else for (const m of allCubes()) see(m, m.position.x, m.position.y, m.position.z, CUBE * .6);
  if (best !== LOOK.on) { if (LOOK.on && !best && (LOOK.off += dt) < .25) return; LOOK.on = best; LOOK.t = 0; LOOK.off = 0; LOOK.path = best && (best.isMesh ? pickPath(best.position) : boxPath(best)); if (LOOK.path) buzz(8); }
  LOOK.off = 0; LOOK.far = lerp(LOOK.far, best ? far - .25 : 4, 1 - Math.exp(-dt * 10)); if (!LOOK.path || !best) { LOOK.t = 0; return; }
  if ((LOOK.t += dt) < HOLD) return;
  const path = best.isMesh ? pickPath(best.position) : boxPath(best); LOOK.t = 0; LOOK.on = null; LOOK.rest = .8; if (!path) return; buzz(15); ROOM.mine = st.time; poses(path);
}
function showLook(c) {
  if (!LOOK.ring) return; const on = looks(), n = LOOK.far, s = n, full = Math.min(1, LOOK.t / HOLD), can = on && LOOK.on && LOOK.path;
  LOOK.dot.visible = on; LOOK.back.visible = LOOK.ring.visible = !!can; for (const q of [LOOK.dot, LOOK.back, LOOK.ring]) if (q.visible) { q.position.copy(c.position).addScaledVector(c.getWorldDirection(LOOK.dir), n); q.quaternion.copy(c.quaternion); q.scale.setScalar(s); q.updateMatrixWorld(); }
  if (can) LOOK.ring.geometry.setDrawRange(0, Math.round(full * 60) * 6);
}
$('#bVR').onclick = async () => {
  const c = el('input', {type: 'checkbox', checked: CFG.hand}), f = el('input', {type: 'checkbox', checked: CFG.fps}), k = el('input', {type: 'checkbox', checked: CFG.look}), ok = dialog(t('VR'), [el('p', {textContent: t('Put the phone in a VR box. The gamepad drives, or your hand.') + ' ' + t('The arrows of a gamepad move you around.')}), el('label', {className: 'ck'}, k, t('Look at a cube to pick it up')), el('label', {className: 'ck'}, c, t('Use my hand in VR')), el('label', {className: 'ck'}, f, t('Show FPS')), gfxPick()], t('Start VR'), t('Cancel'));
  if (!await ok) return; CFG.hand = c.checked; CFG.fps = f.checked; CFG.look = k.checked; keep(); showFps();
  try { await DeviceOrientationEvent?.requestPermission?.(); } catch {}
  try { await document.documentElement.requestFullscreen?.({navigationUI: 'hide'}); } catch {}
  try { await screen.orientation?.lock?.('landscape'); } catch {}
  try { VR.lock = await navigator.wakeLock?.request('screen'); } catch {}
  upright(); land(); VR.on = true; VR.q = VR.look = VR.now = null; VR.turn.set(0, 0, 0); VR.go.set(0, 0, 0); VR.vel.set(0, 0, 0); VR.to = false; startPace(); lookSet(); lookCubes(); Object.assign(LOOK, {t: 0, on: null, rest: 1.5, add: 0}); paint(); dress(true); $('#app').style.visibility = 'hidden'; $('#vr').hidden = false; $('#vr').append(gl.domElement); controls.enabled = false; scene.background = new THREE.Color(night() ? 0x0b0c0e : 0xe9ebef); DUSK.ground.color.copy(DUSK.day).multiplyScalar(night() ? .07 : 1); LOOK.dot.material.color.set(night() ? 0xffffff : 0x0c0d0f); LOOK.back.material.color.set(night() ? 0xffffff : 0x0c0d0f); floor.visible = true; fit(true);
  $('#vrTxt').classList.remove('off'); setTimeout(() => $('#vrTxt').classList.add('off'), 5000); if (HAND.on) stopHand(); if (CFG.hand) startHand('environment');
};
// simpler paint: nearly the same look for about half the work of the graphics chip
const PAINT = {on: false, list: null, sky: null};
function paint() {
  if (!A || !gl || !PAINT.ready) return; const on = VR.on || !!gstep()[1], dark = CFG.gfx === 'smooth' || (!VR.on && !gstep()[2]);
  dusk = ''; G.key.castShadow = !dark; G.sheet.visible = !VR.on && !dark; shade = ''; if (on === PAINT.on) return; PAINT.on = on;
  if (!PAINT.list) {
    PAINT.list = []; const made = new Map(), plain = m => { if (!made.has(m)) made.set(m, new THREE.MeshLambertMaterial({polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity})); return made.get(m); };
    for (const root of [A.arm, cell.cell, floor]) root.traverse(o => { const m = o.material; if (o.isMesh && m.isMeshStandardMaterial && !m.emissive.getHex() && m !== cell.led?.material) PAINT.list.push([o, m, plain(m), o.receiveShadow, root !== A.arm && o.receiveShadow]); });
    PAINT.sky = new THREE.HemisphereLight(0xffffff, 0xf2f3f5, 2.6); PAINT.sky.layers.enable(1);        // the glow sees the same lights, or every material would be checked again in each picture
  }
  for (const [o, m, p, r0, r1] of PAINT.list) { if (on) p.color.copy(m.color); o.material = on ? p : m; o.receiveShadow = on ? r1 : r0; }
  on ? scene.add(PAINT.sky) : scene.remove(PAINT.sky);
}
function leaveVR() {
  if (!VR.on) return; VR.on = false; SEEN.n = 2; VR.now = null; dress(false); LOOK.dot.visible = LOOK.back.visible = LOOK.ring.visible = false; savePace(); paint(); $('#app').style.visibility = ''; $('#vr').hidden = true; if (!calm) run($('#app'), [{opacity: 0, transform: 'scale(.94)'}, {transform: 'none'}], 380); scene.background = null; floor.visible = false; if (HAND.on || HAND.busy) stopHand();
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); try { screen.orientation?.unlock?.(); } catch {} try { VR.lock?.release(); } catch {} show(page, 0);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leaveVR(); });
$('#vr').addEventListener('pointerdown', e => { const n = performance.now(); if (n - VR.tap < 350) { leaveVR(); return; } VR.tap = n; center(); if (VR.look) VR.drag = [e.clientX, e.clientY, ...VR.look]; });
$('#vr').addEventListener('pointermove', e => { const d = VR.drag; if (d && VR.look) VR.look = [clamp(d[2] + (e.clientY - d[1]) * .005, -1.4, 1.4), d[3] + (e.clientX - d[0]) * .005]; });
addEventListener('pointerup', () => VR.drag = null);
addEventListener('keydown', e => { if (e.key === 'Escape') leaveVR(); });

/* ---------- pages ---------- */
const PAGES = ['home', 'drive', 'sort', 'moves', 'connect', 'settings']; let page = '', tile = null, clean = () => {};
/* All pages are one card in different shapes. It changes its size, corners and color from page to page while the arm glides to its place in it;
   on Drive it is the whole screen, on Connect the row that is in use. The button of one page becomes the button of the next, a tile of Home becomes the button of the page it opens,
   and the round button of the menu becomes the knob of the stick.
   One clock moves all of it: place() draws the arm and MO.set the shapes in the same picture, so nothing can drift apart.
   Meanwhile the live picture lies on a stage as large as the screen. A tap in the middle goes on from where everything is. */
const MO = {
  on: false, to: '', k: 0, ms: 660, was: {}, now: null, a: null, b: null, bits: [],
  part: p => (MO.to === p ? MO.k : 0) + (MO.was[p] || 0) * (1 - MO.k),
  set(k) {
    MO.k = k; const [c, g, s] = MO.now = MO.a.map((r, i) => r.map((v, j) => lerp(v, MO.b[i][j], k))), {R, stage, wash, skins, grip, knob} = MO, move = (e, q) => { e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; e.style.width = q[2].toFixed(1) + 'px'; e.style.height = q[3].toFixed(1) + 'px'; e.style.borderRadius = q[4].toFixed(1) + 'px'; };
    stage.style.clipPath = `inset(${c[1].toFixed(1)}px ${(R.width - c[0] - c[2]).toFixed(1)}px ${(R.height - c[1] - c[3]).toFixed(1)}px ${c[0].toFixed(1)}px round ${Math.max(0, c[4]).toFixed(1)}px)`;
    move(grip, g); grip.style.background = `rgba(${g.slice(5, 8).map(Math.round)},${g[8].toFixed(3)})`; if (knob) move(knob, s);
    wash.style.opacity = clamp(1 - k * 1.5, 0, 1); const out = clamp(1 - k * 3.2, 0, 1), come = clamp(k * 2.6 - 1.6, 0, 1);
    skins.forEach((e, i) => { if (!e) return; const h = i ? MO.b[0] : MO.h0; e.style.opacity = i ? come : out; e.style.transform = `translate(${(c[0] - h[0]).toFixed(1)}px,${(c[1] + c[3] - h[1] - h[3]).toFixed(1)}px)`; });
    for (const q of [grip, knob]) if (q) { q.firstChild.style.opacity = out; q.lastChild.style.opacity = come; }
    gl.domElement.style.opacity = clamp(1 - MO.part('connect') * 1.25, 0, 1);
  },
  strip() { MO.on = false; MO.bits.forEach(f => f()); MO.bits = []; gl.domElement.style.opacity = ''; },
  done() { MO.strip(); show(MO.to, 0); if (!view) $('[data-view=home]').append(gl.domElement); clean(); }
};
const HASVIEW = ['home', 'drive', 'sort', 'moves'], cardOf = p => p === 'drive' ? $('#drive') : $({home: '#home .hero', sort: '#sort .hero', moves: '#moves .now', connect: '#connect .way.on'}[p]), btnOf = p => $({home: '#home .hero .btn', sort: '#sGo', moves: '#mGo', drive: '#grip', connect: '#connect .way.on>i'}[p]);
// what is on a page besides the card, in the order it comes in
const pieces = p => p === 'drive' ? [$('#drive .stats'), ...$$('.ways button'), $('#stick'), $('#lift'), ...$$('.pads small'), $('#rec')].filter(e => !e.closest('[hidden]')) : [...$('#' + p).children].flatMap(e => e.className === 'tiles' || e.className === 'boxes' || e.id === 'list' ? [...e.children] : e).filter(e => !e.hidden && e !== cardOf(p));
const canMorph = (a, b) => a && a !== b && !calm && gl && READY.done && !VR.on && !CTL.on && [a, b].every(p => p !== 'settings') && !([a, b].includes('moves') && !MV[sel]) && [a, b].every(p => cardOf(p) && btnOf(p));
// a copy that is only looked at
const bare = e => { e.querySelectorAll('#sGo,#mGo').forEach(b => (b.classList.contains('go') ? b.firstElementChild : b.lastElementChild)?.remove()); e.removeAttribute('id'); e.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); e.querySelectorAll('.sw.old').forEach(x => x.remove()); e.inert = true; e.setAttribute('aria-hidden', 'true'); return e; };
function morph(p) {
  const from = page, A = $('#' + from), B = $('#' + p), app = $('#app'), mid = $('nav .mid span'), byTile = from === 'home' ? tile : null, whoWas = rect($('.who p')), flew = from === 'drive', dom = gl.domElement;
  // where the camera and the shapes are now
  let start, live = null, was = {[page]: 1}; const mix = (g, k) => ({d: g.a.d.clone().lerp(g.b.d, k).normalize(), t: g.a.t.clone().lerp(g.b.t, k), s: lerp(g.a.s, g.b.s, k), far: lerp(g.a.far, g.b.far, k), at: [lerp(g.o0[0], g.o1[0], k), lerp(g.o0[1], g.o1[1], k)]});
  if (MO.on) { live = MO.now; start = mix(G, MO.k); start.o = start.at; was = Object.fromEntries(PAGES.map(q => [q, MO.part(q)])); G.on = false; lens(FOV); MO.strip(); }
  else if (HASVIEW.includes(from) && dom.offsetWidth) { land(); const q = dom.getBoundingClientRect(), e = eye(q); start = {...e, c: [q.left + q.width / 2, q.top + q.height / 2 - e.off]}; }
  clean(); sticks.forEach(x => x.off()); if (HAND.on) stopHand(); tile = null; LIFE.list = null;
  const top = A.offsetTop, high = A.offsetHeight, one = rect(app), rel = (e, rad) => { const q = rect(e); return [q.left - one.left, q.top - one.top, q.width, q.height, rad ?? q.rad]; };
  const ink = e => { const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return [c[0], c[1], c[2], c[3] ?? 1]; }, fly0 = $('body').classList.contains('fly');
  // one page is measured, then the other: each of them at rest
  const midAt = () => { const o = [0, 0]; for (let e = mid; e && e !== app; e = e.offsetParent) { o[0] += e.offsetLeft; o[1] += e.offsetTop; } return [o[0], o[1], mid.offsetWidth, mid.offsetHeight, mid.offsetWidth / 2]; }, knobI = $('#stick i');
  const measure = q => { const card = cardOf(q), b = q === 'home' && byTile || btnOf(q); return {h: q === 'drive' ? [0, 0, one.width, one.height, 0] : rel(card), set: [q === 'drive' ? [0, 0, one.width, one.height, 0] : rel(card), [...rel(b), ...ink(b)], q === 'drive' ? rel(knobI, knobI.offsetWidth / 2) : midAt()], slot: HASVIEW.includes(q) ? rect($(`[data-view=${q}]`)) : null, face: q === 'sort' ? rel($('#sort .face')) : null, bg: q === 'drive' ? 'var(--sky)' : getComputedStyle(card).backgroundColor}; };
  const copy = q => { if (q === 'drive') return null; const h = q === from ? m0.h : m1.h, e = bare(cardOf(q).cloneNode(true)); e.classList.add('skin'); e.querySelector('.mark')?.remove(); e.querySelector('.view')?.replaceChildren(); const b = e.querySelector(q === 'connect' ? ':scope>i' : '.btn'); if (b && !(q === 'home' && byTile)) b.style.visibility = 'hidden'; Object.assign(e.style, {left: h[0] + 'px', top: h[1] + 'px', width: h[2] + 'px', height: h[3] + 'px'}); return e; };
  const side = e => { const q = el('span'), c = getComputedStyle(e); q.append(...[...e.childNodes].filter(x => !(e.id === 'sGo' || e.id === 'mGo') || (x.tagName === 'SPAN') !== e.classList.contains('go')).map(x => x.cloneNode(true))); q.style.color = c.color; if (e.id === 'grip') q.className = 'col'; else if (e.classList.contains('tile')) q.className = 'tl2'; else if (e.classList.contains('go')) q.className = 'btn go'; return bare(q); };
  // the back side of the card on a page: its colors, and the large letters on Home
  const back = (q, m) => { const w = el('div', {className: 'wash'}); w.style.background = m.bg; if (m.face) { const f = el('div'); Object.assign(f.style, {position: 'absolute', left: 0, right: 0, top: 0, height: m.face[1] + m.face[3] + 'px', background: 'var(--sky)'}); w.append(f); } if (q === 'home') { const k = $('#home .mark').cloneNode(true); Object.assign(k.style, {left: m.h[0] + 'px', right: 'auto', width: m.h[2] + 'px', top: m.h[1] + 2 + 'px'}); w.append(k); } return w; };
  const m0 = measure(from), side0 = side(from === 'home' && byTile || btnOf(from)), skin0 = copy(from), bg0 = back(from, m0);
  turnTo(p); draw(); view = HASVIEW.includes(p) ? p : ''; const m1 = measure(p), side1 = side(btnOf(p)), skin1 = copy(p), bg1 = back(p, m1), hideB = [cardOf(p), btnOf(p)];
  A.hidden = false; A.inert = true; A.classList.add('out'); if (!flew) Object.assign(A.style, {top: top + 'px', height: high + 'px'});
  // the stage
  const stage = el('div', {className: 'stage'}); stage.append(bg1, bg0, dom); $('#drive').before(stage); controls.enabled = false; dom.style.touchAction = 'auto'; fit(true); camera.aspect = fitW / fitH; camera.updateProjectionMatrix();
  const mc = [one.left + one.width / 2, one.top + one.height / 2], tan = TAN;
  const camOf = (q, m) => {
    if (q === 'connect') { const i = m.set[1], c = CAMS.home; return {d: new THREE.Vector3(...c.d).normalize(), t: new THREE.Vector3(...c.t), s: i[2] / 4.4, far: c.h / tan, o: [mc[0] - one.left - i[0] - i[2] / 2, mc[1] - one.top - i[1] - i[3] / 2]}; }
    const c = CAMS[q], r = m.slot; let off = 0, fr = 1; if (q === 'drive') { free(r.height); off = OFF; fr = FREE; } const dist = Math.max(c.h / tan / fr, c.w / (tan * r.width / r.height)), d = new THREE.Vector3(...c.d).normalize();
    return {d, t: new THREE.Vector3(...c.t), s: r.height / (2 * dist * tan), far: dist, o: [mc[0] - r.left - r.width / 2, mc[1] - r.top - r.height / 2 + off]};
  };
  if (start?.c) start.o = [mc[0] - start.c[0], mc[1] - start.c[1]]; const a = start || camOf(from, m0), b = camOf(p, m1); Object.assign(G, {on: true, t: 0, ms: MO.ms, a, b, H: fitH, o0: a.o, o1: b.o});
  // the pieces that travel
  const ghost = (x, y) => el('div', {className: 'ghost'}, x, y), grip = ghost(side0, side1), rides = from === 'drive' || p === 'drive', knob = rides ? ghost(from === 'drive' ? el('span') : side(mid), p === 'drive' ? el('span') : side(mid)) : null; if (knob) knob.style.background = 'var(--fill)';
  stage.after(...[skin0, skin1].filter(Boolean)); app.append(grip); if (knob) app.append(knob);
  const hide = [...new Set([p === 'drive' ? null : hideB[0], from === 'drive' ? null : cardOf(from), hideB[1], btnOf(from), byTile, ...(rides ? [knobI, mid] : [])].filter(Boolean))], had = hide.map(e => e.style.opacity); hide.forEach(e => { e.style.transition = 'none'; e.style.opacity = 0; }); const face = $('#drive .face'); face.style.background = 'none';
  MO.bits = [() => { stage.remove(); skin0?.remove(); skin1?.remove(); grip.remove(); knob?.remove(); face.style.background = ''; hide.forEach((e, i) => { e.style.opacity = had[i]; e.style.transition = ''; }); }];
  clean = () => { clean = () => {}; if (MO.on) MO.strip(); A.classList.remove('out'); A.style.top = A.style.height = ''; A.inert = false; A.hidden = page !== A.id; };
  const home = p === 'home' ? m1 : from === 'home' ? m0 : null; Object.assign(MO, {on: true, foot: home ? [home.h[1] + home.h[3] - (home.slot.top + home.slot.height - one.top), home.slot.height] : MO.foot || [190, 200], was, to: p, R: one, h0: m0.h, stage, wash: bg0, skins: [skin0, skin1], grip, knob, a: live || m0.set, b: m1.set}); place(0); render();
  // what only comes or goes: moves and fades, run by the phone's graphics chip
  const go1 = (e, k, ms, delay, ease) => { const q = run(e, k, ms, ease, {fill: 'both', delay}); MO.bits.push(() => q.cancel?.()); }, order = ['home', 'moves', 'drive', 'sort', 'connect'], way = Math.sign(order.indexOf(p) - order.indexOf(from)) * (CFG.lang === 'ar' ? -1 : 1), slip = from === 'drive' || p === 'drive' ? 0 : way * 26;
  const pill = $('#drive .stats'), base = e => e === pill ? 'translate(-50%,0) ' : '', far = (e, i) => e === pill ? 'translate(-50%,-14px) scale(.9)' : e.closest('.ways') ? 'translateY(-16px) scale(.86)' : e.closest('.pads') ? e.tagName === 'SMALL' ? 'none' : 'translateY(46px) scale(.6)' : `translate(${slip}px,${26 + Math.min(i, 6) * 7}px) scale(.94)`;
  pieces(from).filter(e => !hide.includes(e)).forEach(e => go1(e, [{transform: base(e) || 'none'}, {opacity: 0, transform: from === 'drive' ? far(e, 0) : `translate(${-slip}px,0) scale(.95)`}], 150, 0, 'cubic-bezier(.4,0,1,1)'));
  pieces(p).filter(e => !hide.includes(e)).forEach((e, i) => go1(e, [{opacity: 0, transform: far(e, i)}, {transform: base(e) || 'none'}], 440, 90 + Math.min(i, 8) * 26, SOFT));
  const dx = whoWas.left - rect($('.who p')).left; if (Math.abs(dx) > 1) run($('.who p'), [{transform: `translateX(${dx}px)`}, {transform: 'none'}], 420); if (p === 'drive') run($('#bk'), [{opacity: 0, transform: 'scale(.4)'}, {opacity: 1, transform: 'none'}], 380); else if (flew) run($('.logo'), [{opacity: 0, transform: 'scale(.7)'}, {opacity: 1, transform: 'none'}], 320);
}
function turnTo(p) {
  page = p; lies(); document.body.classList.toggle('fly', p === 'drive'); if (p !== 'drive') upright(); bars(); PAGES.forEach(x => $('#' + x).hidden = x !== p); $$('nav a').forEach(x => x.dataset.go === p ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')); $('nav').classList.toggle('none', p === 'settings'); $('#gear').setAttribute('aria-pressed', p === 'settings'); marks();
}
// a round window that opens from a button, or closes into it
const round = (e, b, ms = 460, o) => { const r = rect(e), q = rect(b), x = q.left + q.width / 2 - r.left, y = q.top + q.height / 2 - r.top, R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)), at = ` at ${x.toFixed(1)}px ${y.toFixed(1)}px)`, k = [{clipPath: `circle(${(q.width / 2).toFixed(1)}px${at}`}, {clipPath: `circle(${R.toFixed(1)}px${at}`}]; return run(e, o ? k.reverse() : k, ms, o ? 'cubic-bezier(.5,0,.3,1)' : 'cubic-bezier(.3,.1,.2,1)', {fill: 'both'}); };
function open(p) {
  if (!PAGES.includes(p)) p = 'home'; const from = page; if (canMorph(from, p)) { morph(p); return; }
  if (MO.on) land(); clean(); if (from === 'drive' && p !== 'drive' && HAND.on) stopHand(); sticks.forEach(s => s.off()); tile = null; const a = from && $('#' + from), b = $('#' + p), top = a?.offsetTop, high = a?.offsetHeight;
  turnTo(p); draw(); show(p, 0); if (!a || a === b || calm) return;
  if (from !== 'settings' && p !== 'settings') { pieces(p).concat(cardOf(p) || []).forEach((e, i) => enter(e, i)); return; }
  // Settings opens out of its button and goes back into it
  a.hidden = false; a.inert = true; a.classList.add('out'); a.style.top = top + 'px'; a.style.height = p === 'settings' ? high + 'px' : Math.max(high, b.offsetHeight) + 'px'; const lid = p === 'settings' ? b : a; lid.classList.add('lid');
  const w = round(lid, $('#gear'), p === 'settings' ? 460 : 360, p !== 'settings'), fin = clean = () => { clean = () => {}; w.cancel?.(); lid.classList.remove('lid'); a.classList.remove('out'); a.style.top = a.style.height = ''; a.inert = false; a.hidden = page !== a.id; };
  done(w, () => { if (clean === fin) clean(); }); if (p === 'settings') $$('#settings h1,#settings .list>*').filter(e => !e.hidden).forEach((e, i) => enter(e, Math.min(i, 5) * 2, 50)); else run(b, [{transform: 'scale(.95)'}, {transform: 'none'}], 380);
}
const go = p => { if (page !== p) open(p); if (location.hash.slice(1) !== p) location.hash = p; };
// the menu answers when the finger lands, not when it leaves
$$('nav a').forEach(a => a.addEventListener('pointerdown', e => { if (e.button) return; tile = null; go(a.dataset.go); }));
$('#bk').onclick = () => go('home');
// Sideways: lies the page on its side without the phone's bars, for a phone whose turning is locked
const SIDE = {on: false};
async function sideways() {
  if (SIDE.on) { upright(); return; } SIDE.on = true; $('#bSide').setAttribute('aria-pressed', true); if (native?.side) { native.side(true); return; }
  try { await document.documentElement.requestFullscreen?.({navigationUI: 'hide'}); } catch {} try { await screen.orientation.lock('landscape'); } catch { if (!SIDE.on) return; upright(); toast('Turn your phone sideways'); }
}
function upright() {
  if (!SIDE.on) return; SIDE.on = false; $('#bSide').setAttribute('aria-pressed', false); if (native?.side) { native.side(false); return; }
  if (VR.on) return; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); try { screen.orientation?.unlock?.(); } catch {}
}
$('#bSide').onclick = sideways; document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !native && SIDE.on && !VR.on) upright(); });
// the pages are made for a phone held upright. The app and an installed page can't turn; in a browser a note asks to turn it back. Drive and the controller also work on their side.
const lies = () => document.body.classList.toggle('lying', page !== 'drive' && !VR.on && !CTL.on && matchMedia('(pointer:coarse)').matches && innerHeight <= 520 && (screen.orientation?.type || (innerWidth > innerHeight ? 'landscape' : '')).startsWith('landscape'));
addEventListener('resize', lies); screen.orientation?.addEventListener?.('change', lies); setTimeout(lies);
let before = 'home'; $('#gear').onclick = () => { if (page === 'settings') go(before); else { before = page; go('settings'); } };
addEventListener('hashchange', () => { const p = location.hash.slice(1); if (p !== page) open(p); });
function goHome() { if (!may()) return; endMode(); if (LINK.kind === 'studio') { RM.send({t: 'home'}); ctlT = -9; } else aim(HOME, true); if (st.held) st.tgt.grip = 0; }
const sorting = () => st.mode === 'sort' || RM.auto;
function endSort() { if (LINK.kind === 'studio') { if (may() && RM.auto) RM.send({t: 'cmd', a: 'auto'}); } else endMode(); }
$$('.tile').forEach(b => b.onclick = () => {
  const a = b.dataset.act; buzz(8); tile = a === 'home' || (a === 'cube' && !sim()) ? null : b;
  if (a === 'home') goHome();
  else if (a === 'cube') { if (!sim()) toggleGrip(); else if (may()) { go('drive'); pickOne(); } }
  else if (a === 'sort') { if (!sorting()) startSort(); go('sort'); }
  else if (a === 'play') { if (MV.length) play(sel); go('moves'); }
});
$('#sGo').onclick = () => sorting() ? endSort() : startSort();
$('#mGo').onclick = () => st.mode === 'play' ? endMode() : play(sel);
$('#mRep').onclick = () => { const m = MV[sel]; if (m) { m.loop = !m.loop; saveMV(); draw(); } };
$('#mRen').onclick = async () => { const m = MV[sel]; if (!m) return; const was = mvName(m), n = await askName(was); if (n && n !== was) { m.name = n; saveMV(); draw(); } };
/* ---------- a move for another phone: the whole move is in the link, so it needs no server ---------- */
// one move as bytes: version, repeats and cube, name, then 7 bytes a step (three angles in hundredths of a degree, gripper and wait together)
function packMove(m) {
  const name = new TextEncoder().encode(m.name.slice(0, 28)), b = new Uint8Array(3 + name.length + m.steps.length * 7), d = new DataView(b.buffer); b.set([1, (m.loop ? 1 : 0) | (m.cube ? 2 : 0), name.length]); b.set(name, 3);
  m.steps.forEach((s, i) => { const at = 3 + name.length + i * 7; J3.forEach((k, n) => d.setInt16(at + n * 2, Math.round(s[k] * 100))); b[at + 6] = (s.grip > .5 ? 128 : 0) | Math.min(127, Math.round((s.wait || 0) * 20)); });
  let t = ''; b.forEach(x => t += String.fromCharCode(x)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackMove(t) {                                      // null when it isn't a move this arm can do
  try {
    if (!/^[\w-]{14,4000}$/.test(t)) return null; const b = Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), d = new DataView(b.buffer), n = b[2], at = 3 + n, c = (b.length - at) / 7;
    if (b[0] !== 1 || c < 1 || c % 1) return null; const name = new TextDecoder('utf-8', {fatal: true}).decode(b.subarray(3, at)).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 28) || 'Move 1', steps = [];
    for (let i = 0; i < c; i++) { const s = {}; J3.forEach((k, j) => s[k] = d.getInt16(at + i * 7 + j * 2) / 100); if (J3.some(k => s[k] < LIM[k][0] - .5 || s[k] > LIM[k][1] + .5)) return null; J3.forEach(k => s[k] = clamp(s[k], ...LIM[k])); const g = b[at + i * 7 + 6]; steps.push({...s, grip: g & 128 ? 1 : 0, wait: (g & 127) / 20}); }
    return {name, loop: !!(b[1] & 1), ...(b[1] & 2 ? {cube: true} : {}), steps};
  } catch { return null; }
}
$('#mSh').onclick = async () => {
  const m = MV[sel]; if (!m) return; buzz(8); const url = 'https://maded.studio/ms-arm/?move=' + packMove(m), body = [];
  if (url.length < 1100) try {                               // longer than that is too fine for a camera
    const {default: qrcode} = await import('/vendor/qrcode/qrcode.js'), q = qrcode(0, 'L'); q.addData(url); q.make(); const n = q.getModuleCount(), k = Math.max(3, Math.floor(1100 / (n + 8))), c = el('canvas', {className: 'qr', width: (n + 8) * k, height: (n + 8) * k}), g = c.getContext('2d');
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', t('Code with this move')); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.width); g.fillStyle = '#0c0d0f'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * k, (y + 4) * k, k, k); body.push(c);
  } catch {}
  body.push(el('p', {textContent: t(body.length ? 'Scan this with the camera of the other phone.' : 'This move is long, so send it as a link.')}));
  if (!await dialog(mvName(m), body, t('Send link'), t('Close'))) return;
  try { if (navigator.share) await navigator.share({title: 'MS ARM', text: t('A move for the MS arm: {n}', {n: mvName(m)}), url}); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch {}
};
async function gotMove(code) {
  const m = unpackMove(code); if (!m) { toast('This code holds no move for this arm'); return; } go('moves'); const same = MV.findIndex(x => packMove(x) === packMove(m)); if (same >= 0) { sel = same; draw(); toast('You already have this move'); return; }
  if (!await dialog(t('A move for you'), [el('p', {}, el('b', {textContent: mvName(m)}), el('br'), many(m))], t('Save it'), t('Cancel'))) return;
  MV.push(m); sel = MV.length - 1; saveMV(); draw(); toast('Move saved');
}
$('#mDel').onclick = () => { const m = MV[sel], i = sel; if (!m) return; if (st.mode === 'play') endMode(); MV.splice(i, 1); sel = Math.max(0, Math.min(sel, MV.length - 1)); saveMV(); draw(); toast('Move deleted', 'Undo', () => { MV.splice(i, 0, m); sel = i; saveMV(); draw(); }); };
$('#wSim').onclick = () => { leaveStudio(); unlink(); };
$('#bBle').onclick = findBle;
$('#join').onsubmit = e => { e.preventDefault(); $('#code').blur(); RM.peer || RM.busy ? leaveStudio() : join($('#code').value); };
$('#spd').value = CFG.speed; $('#spd').oninput = e => { CFG.speed = +e.target.value; keep(); draw(); };
$$('#lang button').forEach(b => b.onclick = () => { CFG.lang = b.dataset.l; keep(); words(); drawList(); draw(); });
/* graphics: on Connect and again before VR starts */
const LOOKS = ['auto', 'smooth', 'medium', 'best'], LOOKSAY = {auto: 'Picks the best your phone can keep smooth', smooth: 'Fastest, simple colors, no shadows', medium: 'Clear picture and shadows', best: 'Sharpest, needs a strong phone'};
function gfxPick() {
  const seg = el('p', {className: 'seg'}), say = el('small'), box = el('div', {className: 'gfx'}, el('span', {textContent: t('Graphics')}), say, seg); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', t('Graphics'));
  const show = () => { [...seg.children].forEach(b => b.dataset.g && b.setAttribute('aria-pressed', b.dataset.g === CFG.gfx)); put(say, t(LOOKSAY[CFG.gfx] || LOOKSAY.auto)); segMark(seg); };
  LOOKS.forEach(k => { const b = el('button', {type: 'button', textContent: t(k[0].toUpperCase() + k.slice(1)), onclick: () => { CFG.gfx = k; keep(); show(); recall(); Object.assign(VQ, {i: 1, n: 0, sum: 0, good: 0, top: false}); paint(); if (gl) fit(true); } }); b.dataset.g = k; seg.append(b); }); show(); return box;
}
const gfxRow = () => $('#gfx').replaceChildren(gfxPick());
$('#buzzOn').checked = CFG.buzz; $('#buzzOn').onchange = e => { CFG.buzz = e.target.checked; keep(); buzz(TOOK); };
$('#darkOn').checked = night(); $('#darkOn').onchange = e => {
  CFG.dark = e.target.checked; keep(); if (calm || !document.startViewTransition) { setNight(CFG.dark); return; }
  const q = rect(e.target), x = q.left + q.width / 2, y = q.top + q.height / 2, R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)), v = document.startViewTransition(() => setNight(CFG.dark));      // the new color spreads from the switch over the whole screen
  v.ready.then(() => document.documentElement.animate({clipPath: [`circle(12px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`]}, {duration: 520, easing: 'cubic-bezier(.3,.1,.2,1)', pseudoElement: '::view-transition-new(root)'}), () => {});
};
function showFps() { $('#fpsOn').checked = CFG.fps; $('#fps').hidden = !CFG.fps; } $('#fpsOn').onchange = e => { CFG.fps = e.target.checked; keep(); showFps(); }; showFps();
const FPS = {n: 0, t: 0};
function countFps(gap) {
  if (!CFG.fps) { FPS.n = 0; return; } FPS.t += gap; if (FPS.t < 1000) return;
  $('#fps').textContent = Math.round(FPS.n * 1000 / FPS.t) + ' FPS' + (native?.hz ? ' · ' + native.hz + ' Hz' : ''); FPS.n = FPS.t = 0;
}
let ask = null; const installed = matchMedia('(display-mode:standalone)').matches || navigator.standalone; if (native || (installed && !/Android/.test(navigator.userAgent))) $('#inst').hidden = true;
const APK = 'https://maded.studio/files/MS_ARM.apk';           // the full Android app, offered to Android phones that are still in a browser
if (!native && /Android/.test(navigator.userAgent)) { $('#inst').hidden = true; $('#apk').hidden = false; }
if (native) { $('#ver').hidden = false; put($('#ver b'), native.version + ' · ' + native.site); }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('#bInst').hidden = false; $('#instTxt').hidden = true; });
$('#bInst').onclick = async () => { if (!ask) return; ask.prompt(); const r = await ask.userChoice; ask = null; $('#bInst').hidden = true; if (r.outcome === 'accepted') $('#inst').hidden = true; else $('#instTxt').hidden = false; };

// Start melts into a round pause button, and back
const PAUSE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.200" height="14" rx="1.500"/><rect x="13.800" y="5" width="4.200" height="14" rx="1.500"/></svg>';
function melt(b, on, stopWord, word) {
  const say = t(on ? stopWord : word); if (b.ariaLabel === say) return;
  if (!b.lastElementChild) b.innerHTML = '<span></span>' + PAUSE;
  resize(b, () => { b.classList.toggle('go', on); swap(b.firstElementChild, on ? '' : say); }); b.setAttribute('aria-label', say);
}

/* ---------- what the pages say ---------- */
let listKey = '';
function rowGrows(q, pic, say, was) {
  const now = $('.now'), z = rect(now), one = rect($('#app')), g = el('div', {className: 'grown'}, pic, say), c0 = cssVar('--card'), c1 = cssVar('--blk'), box = (r, rad) => ({left: r.left - one.left + 'px', top: r.top - one.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: rad});
  $('#app').append(g); Object.assign(was.style, {position: 'absolute', zIndex: 1, margin: 0, boxShadow: 'none', background: 'none', pointerEvents: 'none', left: z.left - one.left + 'px', top: z.top - one.top + 'px', width: z.width + 'px', height: z.height + 'px'}); g.before(was); done(run(was, [{opacity: 1}, {opacity: 0}], 170, 'ease-out', {fill: 'both'}), () => was.remove()); run(say, [{opacity: 1}, {opacity: 0, transform: 'translateY(-10px)'}], 130, 'ease-out', {fill: 'both'}); const t0 = `translate(8px,${(q.height - 56) / 2}px)`, k = 2.6; run(pic, [{transform: t0, opacity: 1}, {transform: `translate(${(z.width - 64 * k) / 2}px,${z.height * .12}px) scale(${k})`, opacity: 0}], 420, SOFT, {fill: 'both'});
  done(run(g, [{...box(q, '20px'), background: c0, opacity: 1}, {background: c1, opacity: 1, offset: .4}, {...box(z, '26px'), background: c1, opacity: 0}], 460, 'cubic-bezier(.25,.9,.3,1)', {fill: 'both'}), () => g.remove());
  [...now.children].slice(1).forEach((e, i) => run(e, [{opacity: 0, transform: 'translateY(18px)'}, {transform: 'none'}], 380, SOFT, {delay: 130 + i * 30}));
}
function drawList() {
  const box = $('#list'); listKey = ''; REEL.todo = []; REEL.done.forEach(x => x.used = false);
  box.replaceChildren(...MV.map((m, i) => {
    if (i === sel) return null; const a = el('button', {type: 'button'}, reel(m), el('p', {}, el('b', {textContent: mvName(m)}), el('small', {textContent: many(m)}))), p = el('button', {type: 'button', ariaLabel: t('Play') + ' ' + mvName(m)});
    p.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>';
    const pick = f => { const row = a.parentElement, q = !calm && rect(row), pic = a.firstChild.cloneNode(true), say = a.lastChild.cloneNode(true), c = pic.querySelector('canvas'); if (c) c.getContext('2d').drawImage(a.firstChild.querySelector('canvas'), 0, 0); const was = bare($('.now').cloneNode(true)); was.querySelector('.view')?.replaceChildren(); f(); $('#moves').scrollTop = 0; if (q) rowGrows(q, pic, say, was); }; a.onclick = () => pick(() => { if (st.mode === 'play') endMode(); sel = i; draw(); }); p.onclick = () => pick(() => play(i)); return el('div', {className: 'card mv'}, a, p);
  }).filter(Boolean));
}
function draw() {
  if (CTL.on) drawCtl();
  const k = LINK.kind, watch = k === 'studio' && !RM.drive, move = !there(1.5) || !!st.mode;
  put($('#linkTxt'), t(st.stop ? 'Stopped' : k === 'ble' ? 'Bluetooth' : watch ? 'Watching' : k === 'studio' ? 'In a room' : 'Simulation') + (ROOM.code ? ' · ' + ROOM.code : '')); $('#dot').className = st.stop ? 'bad' : k === 'sim' || watch ? '' : 'on';
  const s = $('#stop'); s.classList.toggle('on', st.stop); $('#app').classList.toggle('halt', st.stop); s.setAttribute('aria-pressed', st.stop); put(s.lastElementChild, t(st.stop ? 'Release' : 'Stop'));
  swap($('#hT'), t(st.stop ? 'Nothing moves' : sorting() ? 'Sorting' : move ? 'Moving' : 'Ready to move'));
  swap($('#hS'), t(st.stop ? 'Press Release to go on' : k === 'ble' ? 'Connected by Bluetooth' : watch ? 'You can only watch for now' : k === 'studio' ? 'In a room' : 'No real arm connected'));
  const f = fk(shown()), V = {turn: Math.round(shown().yaw).toString().replace('-', '−').replace(/^−0$/, '0') + '°', reach: Math.round(f.r * 10) + ' cm', height: Math.round(f.y * 10) + ' cm', grip: t((LIFE.on ? LIFE.pose : st.tgt).grip > .5 ? 'Open' : 'Closed')};
  $$('[data-v]').forEach(e => put(e, V[e.dataset.v])); swap($('#grip').lastElementChild, t(st.tgt.grip > .5 ? 'Close it' : 'Open it'));
  const c = $('[data-act=cube]'); put(c.querySelector('b'), t(sim() ? 'Pick up a cube' : 'Gripper')); put(c.querySelector('small'), t(sim() ? 'From the belt' : 'Open or close')); put($('[data-act=play] small'), MV[sel] ? mvName(MV[sel]) : t('Record a new move'));
  // sorting
  swap($('#sT'), t(sorting() ? 'Sorting' : 'Ready to sort')); swap($('#sS'), t(!sorting() ? 'Each cube to its box' : st.see >= 0 ? ['Red', 'Green', 'Blue'][st.see] + ' cube, to its box' : k === 'studio' ? 'In a room' : 'Waiting for a cube'));
  melt($('#sGo'), sorting(), 'Finish', 'Start'); put($('#beltTxt'), t(st.belt ? 'Running' : sorting() ? 'Waits while the arm picks' : 'Off')); st.sorted.forEach((n, i) => { const e = $(`[data-n=${'rgb'[i]}]`); if (digits(e, n)) run(e.closest('.box'), [{transform: 'none'}, {transform: 'scale(1.06)', offset: .25}, {transform: 'none'}], 520, 'ease-out'); });
  // moves
  const m = MV[sel], on = st.mode === 'play'; put($('#mN'), t('{n} saved', {n: MV.length})); $('.now').hidden = !m;
  if (m) {
    swap($('#mT'), mvName(m)); swap($('#mS'), on ? t('Step {a} of {b}', {a: P.i + 1, b: m.steps.length}) : many(m)); melt($('#mGo'), on, 'Pause', 'Play'); $('#mRep').setAttribute('aria-pressed', !!m.loop);
    const g = $('#segs'); while (g.children.length > m.steps.length) g.lastChild.remove(); while (g.children.length < m.steps.length) g.append(el('i')); [...g.children].forEach((x, i) => x.className = !on ? '' : i < P.i ? 'd' : i === P.i ? 'c' : '');
  }
  const key = sel + JSON.stringify(MV.map(x => [x.name, x.loop, x.steps.length])) + CFG.lang; if (key !== listKey) { const old = listKey; drawList(); listKey = key; if (old && page === 'moves') [...$('#list').children].forEach((e, i) => enter(e, i)); }
  // links
  $('#wSim').classList.toggle('on', k === 'sim'); $('#wBle').classList.toggle('on', k === 'ble'); $('#wStu').classList.toggle('on', k === 'studio');
  put($('#bBle'), t(k === 'ble' ? 'Leave' : BLE.dev ? 'Looking…' : 'Find')); put($('#bJoin'), t(k === 'studio' ? 'Leave' : RM.busy || RM.peer ? 'Looking…' : 'Join')); $('#code').hidden = k === 'studio';
  const host = !!ROOM.code, n = ROOM.who.length; $('#room').hidden = !host; $('#join').hidden = host; $('#rNew').hidden = host || k === 'studio' || !!RM.peer || RM.busy; put($('#rNew').lastElementChild, t(ROOM.busy ? 'Opening…' : 'Create a room'));
  put($('#wStu small'), t(host ? n === 0 ? 'Waiting for someone to join' : n === 1 ? '1 person is here' : '{n} people are here' : watch ? 'You can only watch for now' : k === 'studio' ? 'You see and drive the arm of this room' : 'See and drive one arm together, from anywhere', {n})); if (host) { swap($('#rCode'), ROOM.code); $('#rAll').checked = ROOM.allow; } put($('#spdO'), CFG.speed + '%');
}

/* ---------- the loop ---------- */
let last = 0, uiT = 0, drew = false;
function step(dt) {
  st.time += dt; const pad = gamepad(); const s = sticks; let x = s[0].x || s[2].x || s[4].x * .35, y = s[0].y || s[2].y || s[4].y * .35, h = s[1].y || s[3].y;
  if (pad && (pad[0] || pad[1] || pad[2]) && !st.stop && !(LINK.kind === 'studio' && !RM.drive) && !(LINK.kind === 'ble' && !BLE.ready)) { byHand(); x += pad[0]; y += pad[1]; h += pad[2]; }
  if ((x || y || h) && !st.stop) jog(-x * 70 * speed() * dt, -y * 1.6 * speed() * dt, -h * 1.6 * speed() * dt); else if (!HAND.on && !DRAG.on) atEdge = false;
  stepHand(dt); stepDrag(dt); stepLife(dt);
  if (!st.stop) { if (st.mode === 'sort' && sim()) stepSort(dt); else if (st.mode === 'play') stepPlay(dt); else if (st.mode === 'pick') stepPick(dt); }
  stepWalk(dt); stepLook(dt); if (LINK.kind === 'studio') stepStudio(dt); else if (!(LINK.kind === 'ble' && (st.mode === 'sort' || BLE.sync > 0))) servo(dt);
  A.applyPose(shown(), !!st.held || LIFE.hold); A.arm.updateMatrixWorld(true); if (LIFE.hold) { LIFE.cube.position.copy(tcp()); LIFE.cube.rotation.y = LIFE.pose.yaw * DEG; }
  if (sim()) moveCubes(dt); stepBle(dt); stepRoom(dt);
}
let shade = '';
// On the first page and in Moves the arm turns a little with the phone, as if you looked around it.
const LEANS = ['home', 'moves'], leans = () => MO.on ? MO.part('home') + MO.part('moves') : LEANS.includes(view) ? 1 : 0;
const TILT = {q: null, ref: null, x: 0, y: 0, gx: 0, gy: 0, d: new THREE.Quaternion(), at: 0, p: new THREE.Vector3(), o: new THREE.Vector3(), s: new THREE.Spherical()};
addEventListener('deviceorientation', e => {
  if (e.alpha == null || VR.on || CTL.on || !LEANS.includes(view) || calm || document.hidden) return; const n = performance.now(), dt = Math.min(.1, (n - TILT.at) / 1000), q = read3(TILT.q ||= new THREE.Quaternion()); if (!TILT.ref || n - TILT.at > 1500) TILT.ref = q.clone(); TILT.at = n;
  TILT.ref.slerp(q, 1 - Math.exp(-dt / 5)); const d = TILT.d.copy(TILT.ref).invert().multiply(q), s = d.w < 0 ? -2 : 2, ease = v => .5 * Math.tanh(v / .5);    // the resting place follows slowly, so any way of holding the phone works
  TILT.gy = ease(s * d.y) * .95; TILT.gx = ease(s * d.x) * .55; if (Math.abs(TILT.gx - TILT.x) + Math.abs(TILT.gy - TILT.y) > .0025) wake = Math.max(wake, .15);
});
function lean(dt) { const a = 1 - Math.exp(-dt * 11); TILT.x += (TILT.gx - TILT.x) * a; TILT.y += (TILT.gy - TILT.y) * a; }
function leaning(draw) {                                      // draws with the camera moved around the arm, then puts it back
  const w = leans(); if (w * (Math.abs(TILT.x) + Math.abs(TILT.y)) < 1e-4) { draw(); return; } const {p, o, s} = TILT; p.copy(camera.position); o.copy(p).sub(controls.target); s.setFromVector3(o); s.theta -= TILT.y * w; s.phi = clamp(s.phi - TILT.x * w, .7, 1.5);
  camera.position.setFromSpherical(s).add(controls.target); camera.lookAt(controls.target); draw(); camera.position.copy(p); camera.lookAt(controls.target);
}
// The wide soft shadow behind the arm on the first page: its own outline, drawn tiny, blurred once and laid behind it.
// All on the graphics chip, so nothing has to be copied back and forth.
let SOFT3 = null;
function soften(glow = 1) {
  if (!SOFT3) {
    const rt = () => new THREE.WebGLRenderTarget(112, 92, {depthBuffer: false}), a = rt(), b = rt(), c = rt(), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const vert = 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', o = {vertexShader: vert, depthTest: false, depthWrite: false, blending: THREE.NoBlending};
    const blur = go => new THREE.ShaderMaterial({...o, uniforms: {t: {value: null}, px: {value: new THREE.Vector2()}, foot: {value: new THREE.Vector2()}}, fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec2 px, foot;
      vec4 soft(vec2 c, float r) { vec4 s = vec4(0.); float w = 0.; for (int i = -9; i <= 9; i++) { float f = float(i) / 9., k = exp(-2.6 * f * f); s += k * texture2D(t, c + vec2(${go}) * f * r * px); w += k; } return s / w; }
      ` + (go === '1., 0.' ? 'void main() { gl_FragColor = vec4(soft(u, 44.).a, soft(u, 19.).a, 0., 1.); }'
        : 'void main() { float w = .46 * soft(u + vec2(-2., 27.) * px, 44.).r, n = .2 * soft(u + vec2(0., 11.) * px, 19.).g; gl_FragColor = vec4(0., 0., 0., (n + w * (1. - n)) * smoothstep(foot.x, foot.y, u.y)); }')});
    const lay = new THREE.ShaderMaterial({...o, uniforms: {t: {value: b.texture}, c: {value: new THREE.Vector4(...GLOW[+night()])}}, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec4 c; void main() { float a = texture2D(t, u).a * c.a; gl_FragColor = vec4(c.rgb * a, a); }'});
    const mesh2 = m => { const q = new THREE.Mesh(tri, m); q.frustumCulled = false; q.renderOrder = -10; return q; }, one = new THREE.Scene(), q = mesh2(null), h = blur('1., 0.'), v = blur('0., 1.'); h.uniforms.t.value = a.texture; v.uniforms.t.value = c.texture; one.add(q); SOFT3 = {a, b, c, h, v, q, one, back: mesh2(lay), black: new THREE.MeshBasicMaterial({color: 0})}; scene.add(SOFT3.back);
  }
  const s = SOFT3, need = gl.shadowMap.needsUpdate, tone = gl.toneMapping; gl.shadowMap.needsUpdate = false; s.back.visible = false; for (const m of [s.h, s.v]) m.uniforms.px.value.set(1 / fitW, 1 / fitH); if (MO.on) { const y = 1 - (MO.now[0][1] + MO.now[0][3] - MO.foot[0]) / fitH; s.v.uniforms.foot.value.set(y, y + .13 * MO.foot[1] / fitH); } else s.v.uniforms.foot.value.set(0, .13);   // it ends softly above the words
  if (!s.set) { A.arm.traverse(o => o.layers.enable(1)); s.set = READY.done; } scene.matrixWorldAutoUpdate = false; camera.layers.set(1); scene.overrideMaterial = s.black; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(s.a); gl.render(scene, camera); scene.matrixWorldAutoUpdate = true;
  scene.overrideMaterial = null; camera.layers.set(0); s.q.material = s.h; gl.setRenderTarget(s.c); gl.render(s.one, camera); s.q.material = s.v; gl.setRenderTarget(s.b); gl.render(s.one, camera); gl.setRenderTarget(null); gl.toneMapping = tone; gl.shadowMap.needsUpdate = need; s.back.visible = true; s.back.material.uniforms.c.value.w = GLOW[+night()][3] * glow;
}
function shadows(turn) {                                        // the shadow is drawn again only when the arm or a cube moved
  const c = shown(), k = [c.yaw.toFixed(2), c.sh.toFixed(2), c.el.toFixed(2), c.grip.toFixed(2), G.cell.toFixed(2), st.cubes.length, ...st.cubes.concat(RM.cubes.map(m => ({m}))).map(({m}) => (m.position.x + m.position.y * 7 + m.position.z * 49).toFixed(2)), VR.on || view === 'drive' || view === 'sort'].join();
  if (VR.on) return shade = k; if (k === shade) return false; 
  if (turn && G.lit) { wake = Math.max(wake, .05); return false; }                    // on the first page the shadow and the glow take turns
  gl.shadowMap.needsUpdate = G.lit = true; shade = k; return true;
}
function render() {
  if (Q.fresh) { Q.fresh = false; fit(true); }
  if (VR.on) { fit(); cell.cell.visible = true; cell.cell.scale.y = G.cell = 1; st.cubes.forEach(c => c.m.visible = true); RM.cubes.forEach(m => m.visible = true); if (SOFT3) SOFT3.back.visible = false; drawVR(); return; }
  if (!view && !MO.on) return; fit(); cell.cell.visible = G.cell > .04; cell.cell.scale.y = Math.max(G.cell, .001); const all = G.cell > .96 && usesCell(); st.cubes.forEach(c => c.m.visible = all || c === st.held); RM.cubes.forEach(m => m.visible = all); G.table.opacity = MO.on ? (night() ? .5 : .16) * (1 - MO.part('home') - MO.part('connect')) : tableDark(); const glow = MO.on ? MO.part('home') : view === 'home' ? 1 : 0; const busy = shadows(glow > .02 && G.odd); G.odd = !G.odd; leaning(() => { if (glow > .02) { if (busy && SOFT3) { SOFT3.back.visible = true; SOFT3.back.material.uniforms.c.value.w = GLOW[+night()][3] * glow; wake = Math.max(wake, .05); } else soften(glow); } else if (SOFT3) SOFT3.back.visible = false; gl.render(scene, camera); });
}
function frame(now) {
  requestAnimationFrame(frame); const gap = now - last, dt = Math.min(.05, gap / 1000 || 0); last = VR.t = now; if (!VR.on || VR.fresh) FPS.n++; countFps(gap); step(dt); glideCam(dt); lean(dt);
  if (st.mode || st.belt || sticks.some(s => s.on) || DRAG.on || !there(.02) || st.cubes.some(c => c.state === 'fall')) wake = Math.max(wake, .4);
  if (CTL.on) { uiT += dt; if (uiT > .12) { uiT = 0; draw(); } return; }                 // the controller needs no picture of the arm
  if (VR.on || wake > 0) { wake -= dt; render(); if (drew) pace(gap); drew = true; } else if (view) { drew = false; resting(gap); fit(); if (wake > 0) render(); }    // nothing moves: save the battery
  if (!VR.on) { tip(); reelStep(dt); }
  uiT += dt; if (uiT > .12 && !VR.on) { uiT = 0; draw(); }
}

/* ---------- start ---------- */
async function start() {
  const l = $('#login'), was = !l.hidden && rect(l.querySelector('.logo svg')); l.remove(); $('#app').hidden = false; document.body.classList.remove('wait');
  let bad; try { make3D(); } catch { bad = true; }
  open(location.hash.slice(1)); recUI(); marks(); if (bad) toast('Could not load the arm. Check the connection.'); else requestAnimationFrame(frame);
  const j = new URLSearchParams(location.search).get('join'); if (j) { history.replaceState(null, '', location.pathname + '#connect'); if (!bad) { if (page !== 'connect') open('connect'); $('#code').value = j.slice(0, 4).toUpperCase(); join(j); } }
  // the logo keeps drawing itself until the arm is ready, so the page opens in one smooth move with the arm already there
  if (READY && $('#intro') && !calm) $('header .logo svg').style.opacity = 0;
  if (READY && $('#intro')) await Promise.race([READY, new Promise(k => setTimeout(k, 6000))]); else READY?.then(() => { if (!calm) run(gl.domElement, [{opacity: 0}, {opacity: 1}], 300, 'ease-out'); });
  const mv = new URLSearchParams(location.search).get('move'); if (mv) { history.replaceState(null, '', location.pathname + '#moves'); setTimeout(gotMove, 900, mv); }
  opening($('header .logo svg'), was); const k = [...$('#' + page).children].filter(e => !e.hidden).flatMap(e => e.className === 'tiles' ? [...e.children] : e);
  if (!calm) { k.forEach((e, i) => enter(e, i * 1.6, 160, 46)); run($('nav'), [{transform: 'translateY(100%)'}, {transform: 'none'}], 800, SOFT, {delay: 200}); run($('.mark'), [{opacity: 0, transform: 'scale(1.25)'}, {opacity: 1, transform: 'none'}], 1300, SOFT, {delay: 450}); }
}
// the logo has been drawing itself since the page opened; now it flies to its place. Stop is above it the whole time.
function opening(to, was) {
  const o = $('#intro'), l = o?.querySelector('svg'); if (!o && !was) return; if (calm) { o?.remove(); return; }
  const b = to.getBoundingClientRect(), fly = (e, a) => run(e, [{transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`}, {transform: 'none'}], 900, SOFT, {delay: o ? 140 : 0});
  if (!o) { fly(to, was); return; }
  const a = l.getBoundingClientRect(); l.classList.add('full'); to.style.opacity = 0;
  done(run(l, [{transform: 'none'}, {transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`}], 900, SOFT, {fill: 'both', delay: 140}), () => { to.style.opacity = ''; o.remove(); });
  run(o.firstElementChild, [{opacity: 1}, {opacity: 0}], 420, 'ease-out', {fill: 'both', delay: 100});
}
words();
if (native) {                                                 // the Android app fetches a new version itself and waits for a tap
  hear('update', what => what === 'app' ? toast('A new Android app is ready', 'Get it', () => native.web(APK)) : toast('A new version is ready', 'Open it', () => native.update()));
  window.__back = () => { if (VR.on) { leaveVR(); return true; } if (CTL.on) { leaveCtl(); return true; } const d = $('#dlg'); if (d.open) { closeTo(d); d.close(); return true; } if (SIDE.on) { upright(); return true; } if (!$('#app').hidden && page !== 'home') { go('home'); return true; } return false; };
} else if ('serviceWorker' in navigator) {                           // a new version loads by itself and waits for a tap
  const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('/ms-arm/sw.js').catch(() => {});
  if (had) navigator.serviceWorker.addEventListener('controllerchange', () => toast('A new version is ready', 'Open it', () => location.reload()), {once: true});
}
login.known().catch(() => false).then(ok => {
  native?.ready();
  if (ok) return start();
  document.body.classList.remove('wait'); const f = $('#login'), b = f.querySelector('.btn'); f.hidden = false; opening(f.querySelector('.logo svg')); [...f.children].slice(1).forEach((e, i) => enter(e, i, 180, 40));
  f.onsubmit = async e => {
    e.preventDefault(); if (b.disabled || !$('#pw').value) return; b.disabled = true; put($('#pwMsg'), '');
    try { if (await login.open($('#pw').value)) return start(); put($('#pwMsg'), t('Wrong password')); run($('#pw'), [0, -9, 8, -6, 4, 0].map(x => ({transform: `translateX(${x}px)`})), 380, 'ease-out'); $('#pw').select(); } catch { put($('#pwMsg'), t('Check the connection and try again')); }
    b.disabled = false;
  };
});
if (location.hostname === 'localhost') window.__ms = {pace, resting, gstep, recall, CFG, ROOM, CTL, openCtl, leaveCtl, join, openRoom, closeRoom, allow, st, S, P, REC, BLE, RM, LINK, HAND, VR, VQ, MV, step, render, draw, heard, stop, play, startSort, endSort, pickOne, goHome, go, start, jog, fk, G, gl: () => gl, glideCam, TILT, camera, Q, scene, drawVR, paceVR, LOOK, stepLook, pickPath, boxPath, packMove, unpackMove, gotMove, HOLD, vstep, ST, startPace, MO, LIFE, DRAG, REEL, DP, stepWalk, VPOS, setNight, spotTool, tip, sideways, get OFF() { return OFF; }, get WARP() { return WARP; }};
