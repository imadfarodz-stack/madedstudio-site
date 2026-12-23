// Hand control for the studio and the phone app: finding the hand (HandEye), reading it (HandState) and turning it into
// movements of the tool (HandPilot).

// What the hand in front of the camera is doing: 'open', 'pinch' (grip) or 'fist' (pause).
// Used by the studio and by the phone app, so both behave the same.
// Checked on photos of 108 pinches, 108 fists and 299 other hands (MediaPipe hand landmarker): all pinches and fists right.
//   P: the 21 landmarks in the picture, W: the 21 world landmarks (metres), ar: picture width / height
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function handShape(P, W, ar, pinched = false) {
  const flat = (a, b) => Math.hypot((a.x - b.x) * ar, a.y - b.y), size = Math.max(flat(P[0], P[9]), 1e-3);
  const palm = {x: 0, y: 0}; for (const i of [0, 5, 9, 13, 17]) { palm.x += P[i].x / 5; palm.y += P[i].y / 5; }
  // how far each fingertip is from the wrist, next to its middle joint: about 1.4 straight, 0.7 folded, for a hand turned any way
  const out = i => dist(W[i], W[0]) / Math.max(dist(W[i - 2], W[0]), 1e-3), index = out(8), rest = (out(12) + out(16) + out(20)) / 3;
  const spread = (flat(P[8], palm) + flat(P[12], palm) + flat(P[16], palm) + flat(P[20], palm)) / 4 / size;
  // thumb tip to index tip, in palm lengths: the mean of the picture and the 3D estimate
  const gap = (Math.hypot((P[4].x - P[8].x) * ar, P[4].y - P[8].y, P[4].z - P[8].z) / size + dist(W[4], W[8]) / Math.max(dist(W[0], W[9]), 1e-3)) / 2;
  if (gap < (pinched ? .55 : .38) && index > .8 && rest > .8 && spread > .5) return 'pinch';
  return (index + rest * 3) / 4 < .85 || spread < .42 ? 'fist' : 'open';
}

// Steady state: a new shape must last a moment before it counts. A fist takes longest, because closing
// or opening the hand passes through other shapes. A fist keeps the grip as it was.
const HOLD = {open: .08, pinch: .08, fist: .25};
export class HandState {
  constructor() { this.reset(); }
  reset() { this.pinch = false; this.fist = false; this.next = ''; this.since = 0; }
  // t in seconds; returns true when the state changed
  update(P, W, ar, t) {
    const now = this.fist ? 'fist' : this.pinch ? 'pinch' : 'open', s = handShape(P, W, ar, this.pinch && !this.fist);
    if (s === now) { this.next = ''; return false; }
    if (s !== this.next) { this.next = s; this.since = t; return false; }
    if (t - this.since < HOLD[s]) return false;
    this.next = ''; this.fist = s === 'fist'; if (!this.fist) this.pinch = s === 'pinch'; return true;
  }
}

// One Euro filter: smooths when the hand is still, follows quickly when it moves. dx is the filtered speed.
class Euro {
  constructor(cut, beta) { this.cut = cut; this.beta = beta; this.reset(); }
  reset() { this.x = null; this.dx = 0; this.t = 0; }
  f(v, t) {
    if (this.x == null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, t - this.t), a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt)); this.t = t;
    this.dx += a(2) * ((v - this.x) / dt - this.dx); return this.x += a(this.cut + this.beta * Math.abs(this.dx)) * (v - this.x);
  }
}

// Where the palm is (0..1 of the picture) and how near the hand is. Nearness compares the picture with the 3D hand,
// so tilting the hand or closing the fingers does not read as moving it nearer or further away.
export function palmOf(P, W, ar) {
  let x = 0, y = 0; for (const i of [0, 5, 9, 13, 17]) { x += P[i].x / 5; y += P[i].y / 5; }
  let mx = 0, my = 0, ux = 0, uy = 0, a = 0, b = 0;
  for (let i = 0; i < 21; i++) { mx += P[i].x * ar / 21; my += P[i].y / 21; ux += W[i].x / 21; uy += W[i].y / 21; }
  for (let i = 0; i < 21; i++) { a += (P[i].x * ar - mx) ** 2 + (P[i].y - my) ** 2; b += (W[i].x - ux) ** 2 + (W[i].y - uy) ** 2; }
  return {x, y, s: Math.sqrt(a / Math.max(b, 1e-9))};
}

// Moves the tool with the hand, like a mouse: the movement counts, not the place. Times are in seconds.
const RAD = Math.PI / 180, LEAD = .035;                       // the filtered speed makes up for part of the camera's delay
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), dead = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);
const place = w => [w.r * Math.cos(w.yaw * RAD), w.y, -w.r * Math.sin(w.yaw * RAD)];
export class HandPilot {
  constructor() { this.shape = new HandState(); this.F = {x: new Euro(1.5, 14), y: new Euro(1.5, 14), s: new Euro(.7, 1.2), x2: new Euro(1.5, 14)}; this.reset(); }
  get pinch() { return this.shape.pinch; }
  get fist() { return this.shape.fist; }
  reset() { this.shape.reset(); this.drop(); }
  drop() { this.seen = this.ready = false; this.lost = 0; this.ref = this.h = this.want = null; this.freeze = 0; for (const k in this.F) this.F[k].reset(); }
  // no hand in this picture; a short gap changes nothing
  miss(t) { if (!this.seen) return; this.lost ||= t; if (t - this.lost > .4) this.drop(); }
  // hand: {P, W}; other: the palm x of a second hand that turns the base, or null
  see({P, W}, ar, t, other = null) {
    if (this.lost && t - this.lost > .4) this.drop();
    if (!this.seen) this.born = t; this.seen = true; this.lost = 0;
    const p = palmOf(P, W, ar), F = this.F, was = this.shape.pinch, held = this.shape.fist;
    if (this.shape.update(P, W, ar, t)) { if (held && !this.shape.fist) this.ref = null; if (was !== this.shape.pinch) this.freeze = t + .18; }
    if ((other == null) !== (this.h?.x2 == null)) { this.ref = null; F.x2.reset(); }
    const lead = k => F[k].f(p[k], t) + LEAD * F[k].dx;
    this.h = {x: lead('x'), y: lead('y'), s: F.s.f(p.s, t), x2: other == null ? null : F.x2.f(other, t)};
    // a hand that comes in from the edge first has to arrive: the arm starts from there, not from the edge
    this.ready ||= (t - this.born > .15 && Math.hypot(F.x.dx, F.y.dx) < .25) || t - this.born > .6;
  }
  // One step of the arm. o: {dt, t, tool() -> {x, y, z, r, yaw} of the target, ahead: degrees the target is in front of the arm,
  // side and fwd: [x, z] seen from the camera, gain, depth, mirror, yaw: [min, max], jog(dYaw, dR, dY)}
  step(o) {
    if (!this.seen || !this.ready || this.fist) { this.want = null; if (this.fist) this.ref = null; return; }
    if (o.t < this.freeze) { this.ref = null; return; }       // a pinch moves the palm a little: the arm ignores that
    const h = this.h, f = o.tool(), k = o.mirror ? -1 : 1, G = o.gain || 1;
    if (!this.ref) { const a = f.yaw * RAD; this.ref = {...h, at: [f.x, f.y, f.z], turn: Math.sign(o.side[0] * -Math.sin(a) + o.side[1] * -Math.cos(a)) || 1}; return; }
    const r = this.ref, dx = k * dead(h.x - r.x, .004), dy = dead(r.y - h.y, .004), near = o.depth ? (o.mirror ? 1 : -1) * dead(h.s / r.s - 1, .05) * 2.4 : 0;
    let want;
    if (h.x2 != null) {                                       // two hands: the other one turns the base, this one reaches sideways
      const y0 = Math.atan2(-r.at[2], r.at[0]) / RAD;
      want = {yaw: y0 + r.turn * k * dead(h.x2 - r.x2, .006) * 230 * G, r: Math.hypot(r.at[0], r.at[2]) + (o.depth ? near : dx * 3) * G, y: r.at[1] + dy * 3.2 * G};
    } else {
      const x = r.at[0] + (o.side[0] * dx * 4 + o.fwd[0] * near) * G, z = r.at[2] + (o.side[1] * dx * 4 + o.fwd[1] * near) * G;
      want = {yaw: Math.atan2(-z, x) / RAD, r: Math.hypot(x, z), y: r.at[1] + dy * 3.2 * G};
    }
    const raw = place(want); want.yaw = clamp(want.yaw, ...o.yaw); want.r = clamp(want.r, .7, 2.95); want.y = clamp(want.y, .12, 3.1);
    // the target goes to the hand almost at once, but waits when it is far in front of the arm, so the arm follows the same way
    const a = (1 - Math.exp(-o.dt * 25)) * clamp((24 - o.ahead) / 8, 0, 1), d = [(want.yaw - f.yaw) * a, (want.r - f.r) * a, (want.y - f.y) * a];
    if (Math.abs(d[0]) > .02 || Math.abs(d[1]) > .0006 || Math.abs(d[2]) > .0006) {
      o.jog(...d); const g = o.tool();                        // stopped by the table or a limit: let go there, so turning back works at once
      if (Math.abs(d[0]) > .05 && (g.yaw - f.yaw) / d[0] < .2) want.yaw = g.yaw;
      if (Math.abs(d[1]) > .002 && (g.r - f.r) / d[1] < .2) want.r = g.r;
      if (Math.abs(d[2]) > .002 && (g.y - f.y) / d[2] < .2) want.y = g.y;
    }
    const to = place(want); for (let i = 0; i < 3; i++) r.at[i] += to[i] - raw[i];
    this.want = want; this.at = to;
  }
}

// Speed for one joint on its way to a target that keeps moving: as fast as allowed, and just slow enough to stop on it
export const chase = (err, vmax, amax) => Math.sign(err) * Math.min(vmax, Math.abs(err) * 14, Math.sqrt(1.4 * amax * Math.abs(err)));

// Finds hands in the camera picture, beside the page, so the 3D picture and the arm never wait for it. The files are on this
// site and no picture leaves the device. see(landmarks[], worldLandmarks[]) is called for every picture that was searched.
const FILES = '/vendor/hand';
// The Android app holds these itself and answers for these addresses, so there the hand works without internet too.
const INSIDE = {load: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', wasm: '/wasm', model: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'};
export class HandEye {
  // fetches the files ahead of time; the page's offline worker keeps them, so the hand also works without internet
  static async keep() { for (const f of ['vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'hand_landmarker.task']) try { await (await fetch(FILES + '/' + f)).arrayBuffer(); } catch { return; } }
  static async open({hands = 1, slow = 22, worker = '/arm-hand-worker.js?v=2', app = false} = {}) {
    const e = new HandEye(); e.see = () => {}; e.busy = false; e.hands = hands; e.ms = 0;
    const options = {baseOptions: {modelAssetPath: FILES + '/hand_landmarker.task'}, runningMode: 'VIDEO', numHands: hands, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5};
    try { await e.beside(worker, options, slow, app); } catch {     // an old browser: in the page
      const V = await import(FILES + '/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(FILES);
      const make = delegate => V.HandLandmarker.createFromOptions(fs, {...options, baseOptions: {...options.baseOptions, delegate}});
      try { e.lm = await make('GPU'); } catch { e.lm = await make('CPU'); }
    }
    return e;
  }
  beside(url, options, slow, app) {
    return new Promise((ok, no) => {
      if (!window.createImageBitmap) return no();
      const w = new Worker(url), fail = () => { clearTimeout(end); w.terminate(); no(); }, end = setTimeout(fail, 120000);
      w.onerror = fail;
      w.onmessage = ({data: d}) => {
        if (d.ready) { clearTimeout(end); this.worker = w; this.on = d.ready; w.onerror = () => { this.busy = false; }; ok(); }
        else if (d.fail) fail();
        else { this.busy = false; this.ms += ((d.ms || 0) - this.ms) * .1; if (!d.bad) this.see(d.L, d.W); }
      };
      w.postMessage({load: new URL(FILES, location.href).href, options: {...options, baseOptions: {modelAssetPath: new URL(options.baseOptions.modelAssetPath, location.href).href}}, slow, spare: app ? INSIDE : null});
    });
  }
  count(n) { if (n === this.hands) return; this.hands = n; if (this.worker) this.worker.postMessage({hands: n}); else this.lm.setOptions({numHands: n}); }
  // looks at the newest picture of the video, unless it is still busy with the one before
  look(v, small = 0) {
    if (this.busy || v.readyState < 2) return false; const t = performance.now();
    if (!this.worker) { let r; try { r = this.lm.detectForVideo(v, t); } catch { return true; } this.see(r.landmarks, r.worldLandmarks); return true; }
    this.busy = true;
    createImageBitmap(v, ...(small ? [{resizeWidth: small, resizeHeight: Math.round(small * v.videoHeight / v.videoWidth), resizeQuality: 'low'}] : []))
      .then(frame => this.worker.postMessage({frame, t}, [frame])).catch(() => { this.busy = false; });
    return true;
  }
}
