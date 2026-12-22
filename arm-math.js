/* =========================================================================
   The math behind the Lab: kinematics, Jacobian, torques, moves and
   frequency response of the arm. Plain functions with no page code, so they
   can be tested on their own.

   Lengths in metres, masses in kg, angles in radians, torques in N·m.
   Frame: x forward, y to the left, z up, origin on the table under the base.

   Inside the math a pose is yaw (base), a (upper arm from the table) and b
   (forearm from the table), because the formulas are shortest that way. The
   servos turn yaw, a and b - a, which is also θ3 of the DH table. The wrist
   servo keeps the hand pointing straight down.
   ========================================================================= */
export const GEO = {H: 0.1182, L1: 0.1, L2: 0.095, L4: 0.085, C1: 0.05, C2: 0.036, C4: 0.04};
export const G0 = 9.81, KGCM = 0.0980665;   // 1 kg·cm in N·m
// C1, C2, C4: where the weight of the upper arm, forearm and hand sits, from its own joint
const {sin, cos, abs, sqrt, PI, hypot, atan2, min, max} = Math;
const clamp = (v, a, b) => max(a, min(b, v));

/* ---------- kinematics ---------- */
export function dhRows(yaw, a, b, g = GEO) {
  return [
    {th: yaw, d: g.H, a: 0, al: PI / 2},
    {th: a, d: 0, a: g.L1, al: 0},
    {th: b - a, d: 0, a: g.L2, al: 0},
    {th: -PI / 2 - b, d: 0, a: g.L4, al: 0}   // the wrist servo: hand straight down
  ];
}
export function dhMat({th, d, a, al}) {
  const c = cos(th), s = sin(th), ca = cos(al), sa = sin(al);
  return [[c, -s * ca, s * sa, a * c], [s, c * ca, -c * sa, a * s], [0, sa, ca, d], [0, 0, 0, 1]];
}
export const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
// frames 1 to 4 seen from the base; the tool point is frame 4
export function frames(yaw, a, b, g = GEO) {
  const out = [];
  let T = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (const r of dhRows(yaw, a, b, g)) { T = mul(T, dhMat(r)); out.push(T); }
  out.push(T);
  return out;
}
export function tool(yaw, a, b, g = GEO) {
  const r = g.L1 * cos(a) + g.L2 * cos(b);
  return {r, x: r * cos(yaw), y: r * sin(yaw), z: g.H + g.L1 * sin(a) + g.L2 * sin(b) - g.L4};
}
// both solutions, elbow up first; null when the point is further than the arm is long
export function inverse(x, y, z, g = GEO) {
  const yaw = atan2(y, x), r = hypot(x, y), wr = r, wz = z + g.L4 - g.H, D = hypot(wr, wz);
  if (D > g.L1 + g.L2 || D < abs(g.L1 - g.L2) || D < 1e-9) return {yaw, r, wr, wz, D, sols: null};
  const ga = atan2(wz, wr), be = Math.acos(clamp((g.L1 ** 2 + D * D - g.L2 ** 2) / (2 * g.L1 * D), -1, 1));
  const sols = [1, -1].map(s => {
    const a = ga + s * be;
    return {yaw, a, b: atan2(wz - g.L1 * sin(a), wr - g.L1 * cos(a))};
  });
  return {yaw, r, wr, wz, D, ga, be, sols};
}

/* ---------- Jacobian: tool speed (m/s) from servo speeds (rad/s) ---------- */
function jacAbs(yaw, a, b, g) {                 // for the speeds of yaw, a and b
  const r = tool(yaw, a, b, g).r, c = cos(yaw), s = sin(yaw);
  return [
    [-r * s, -g.L1 * sin(a) * c, -g.L2 * sin(b) * c],
    [r * c, -g.L1 * sin(a) * s, -g.L2 * sin(b) * s],
    [0, g.L1 * cos(a), g.L2 * cos(b)]
  ];
}
// for the speeds of the three servos: turning the shoulder also turns the forearm
export function jacobian(yaw, a, b, g = GEO) {
  return jacAbs(yaw, a, b, g).map(([x, y, z]) => [x, y + z, z]);
}
export const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
export function solve3(m, v) {
  const d = det3(m);
  if (abs(d) < 1e-12) return null;
  return [0, 1, 2].map(k => det3(m.map((r, i) => r.map((x, j) => j === k ? v[i] : x))) / d);
}
// singular values, largest first (eigenvalues of JᵀJ, Jacobi rotations)
export function singular(J) {
  const n = 3, A = mul(J[0].map((_, i) => J.map(r => r[i])), J);
  for (let it = 0; it < 40; it++) {
    let p = 0, q = 1;
    for (const [i, j] of [[0, 2], [1, 2]]) if (abs(A[i][j]) > abs(A[p][q])) { p = i; q = j; }
    if (abs(A[p][q]) < 1e-15) break;
    const t = 0.5 * atan2(2 * A[p][q], A[q][q] - A[p][p]), c = cos(t), s = sin(t);
    for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
    for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
  }
  return [0, 1, 2].map(i => sqrt(max(0, A[i][i]))).sort((x, y) => y - x);
}
// 1 when the two arms are square to each other, 0 when they line up and the tool can't move in or out
export const dexterity = (a, b) => abs(sin(a - b));

/* ---------- dynamics ----------
   m: {m1, m2, mg, mL} upper arm, forearm with its two servos, hand, load.
   The hand always points down, so for the first two arms it is a point mass
   at the wrist. Forces on a and b become servo torques like this: the elbow
   servo sits between the two arms, so it carries b, and the shoulder carries
   a and b together. The wrist only has to swing the hand. */
export const BASE_J = 4e-4;                  // turntable, kg·m²
function inertia(a, b, m, g) {
  const c1 = g.C1, c2 = g.C2, mt = m.mg + m.mL;
  return {
    aa: m.m1 * (c1 * c1 + g.L1 ** 2 / 12) + (m.m2 + mt) * g.L1 ** 2,
    bb: m.m2 * (c2 * c2 + g.L2 ** 2 / 12) + mt * g.L2 ** 2,
    k: g.L1 * (m.m2 * c2 + mt * g.L2)
  };
}
function yawInertia(a, b, m, g) {              // and how it changes with a and b
  const c1 = g.C1, c2 = g.C2, ca = cos(a), cb = cos(b), sa = sin(a), sb = sin(b);
  const w = g.L1 * ca + g.L2 * cb, pts = [
    [m.m1, c1 * ca, -c1 * sa, 0], [m.m2, g.L1 * ca + c2 * cb, -g.L1 * sa, -c2 * sb],
    [m.mg + m.mL, w, -g.L1 * sa, -g.L2 * sb]];
  let J = BASE_J + m.m1 * (g.L1 * ca) ** 2 / 12 + m.m2 * (g.L2 * cb) ** 2 / 12;
  let Ja = -m.m1 * g.L1 ** 2 * 2 * ca * sa / 12, Jb = -m.m2 * g.L2 ** 2 * 2 * cb * sb / 12;
  for (const [k, r, ra, rb] of pts) { J += k * r * r; Ja += 2 * k * r * ra; Jb += 2 * k * r * rb; }
  return {J, Ja, Jb};
}
function weights(a, b, m, g) {                 // on a and on b
  const mt = m.mg + m.mL;
  return [G0 * cos(a) * (m.m1 * g.C1 + (m.m2 + mt) * g.L1), G0 * cos(b) * (m.m2 * g.C2 + mt * g.L2)];
}
// what the base, shoulder and elbow servos hold when nothing moves
export function gravity(a, b, m, g = GEO) {
  const [A, B] = weights(a, b, m, g);
  return [0, A + B, B];
}
// torque of the base, shoulder, elbow and wrist servos for a pose, the speeds v and accelerations w of yaw, a and b
export function torques([, a, b], v, w, m, g = GEO) {
  const M = inertia(a, b, m, g), Y = yawInertia(a, b, m, g), G = weights(a, b, m, g), c = cos(a - b), s = sin(a - b);
  const r = g.L1 * cos(a) + g.L2 * cos(b);
  const ax = -g.L1 * (sin(a) * w[1] + cos(a) * v[1] ** 2) - g.L2 * (sin(b) * w[2] + cos(b) * v[2] ** 2) - r * v[0] ** 2;
  const W = (m.mg * g.C4 + m.mL * g.L4) * ax;
  const A = M.aa * w[1] + M.k * c * w[2] + M.k * s * v[2] ** 2 - Y.Ja * v[0] ** 2 / 2 + G[0];
  const B = M.k * c * w[1] + M.bb * w[2] - M.k * s * v[1] ** 2 - Y.Jb * v[0] ** 2 / 2 + G[1];
  return [Y.J * w[0] + (Y.Ja * v[1] + Y.Jb * v[2]) * v[0], A + B + W, B + W, W];
}
export function energy([, a, b], v, m, g = GEO) {
  const M = inertia(a, b, m, g), Y = yawInertia(a, b, m, g), mt = m.mg + m.mL;
  return Y.J * v[0] ** 2 / 2 + M.aa * v[1] ** 2 / 2 + M.bb * v[2] ** 2 / 2 + M.k * cos(a - b) * v[1] * v[2]
    + G0 * (sin(a) * (m.m1 * g.C1 + (m.m2 + mt) * g.L1) + sin(b) * (m.m2 * g.C2 + mt * g.L2));
}
// heaviest load (kg) the servos can hold still in this pose with torque tmax each
export function maxLoad(a, b, m, tmax, g = GEO) {
  let best = Infinity;
  const e = gravity(a, b, {...m, mL: 0}, g), one = gravity(a, b, {...m, mL: 1}, g);
  for (const i of [1, 2]) {
    const k = one[i] - e[i];
    if (abs(e[i]) > tmax) return 0;
    if (abs(k) > 1e-9) best = min(best, (Math.sign(k) * tmax - e[i]) / k);
  }
  return max(0, best);
}

/* ---------- moves: s runs from 0 to 1 while u = t/T does ----------
   returns [s, s', s''] with respect to u */
export const PROFILES = {
  trap(u) {                                    // a third speeding up, a third steady, a third slowing down
    if (u < 1 / 3) return [2.25 * u * u, 4.5 * u, 4.5];
    if (u <= 2 / 3) return [0.25 + 1.5 * (u - 1 / 3), 1.5, 0];
    return [1 - 2.25 * (1 - u) ** 2, 4.5 * (1 - u), -4.5];
  },
  cubic: u => [3 * u * u - 2 * u ** 3, 6 * u - 6 * u * u, 6 - 12 * u],
  quintic: u => [10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5, 30 * u * u - 60 * u ** 3 + 30 * u ** 4, 60 * u - 180 * u * u + 120 * u ** 3]
};
export const PEAK = {trap: [1.5, 4.5], cubic: [1.5, 6], quintic: [1.875, 10 / sqrt(3)]};
// from and to: [yaw, a, b] in radians. line: keep the tool on a straight line.
// returns {t, q, v, w, tau, ok}: q as yaw, a, b; v, w and tau per servo; ok is false where the line leaves the reach zone
export function plan({from, to, T, prof, line, m, n = 120, allowed = () => true, g = GEO}) {
  const P = PROFILES[prof], q = [], t = [], v = [], w = [];
  const A = tool(...from, g), B = tool(...to, g);
  let ok = true;
  const at = u => {
    const s = P(clamp(u, 0, 1))[0];
    if (!line) return from.map((x, i) => x + (to[i] - x) * s);
    const r = inverse(A.x + (B.x - A.x) * s, A.y + (B.y - A.y) * s, A.z + (B.z - A.z) * s, g);
    return r.sols ? [r.sols[0].yaw, r.sols[0].a, r.sols[0].b] : null;
  };
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = at(u);
    if (!x || !allowed(x)) { ok = false; break; }
    t.push(u * T); q.push(x);
    if (!line) { const [, s1, s2] = P(u); v.push(from.map((f, k) => (to[k] - f) * s1 / T)); w.push(from.map((f, k) => (to[k] - f) * s2 / T / T)); }
  }
  if (line && ok) {                            // speed of the line, turned into servo speeds by the Jacobian
    const d = [B.x - A.x, B.y - A.y, B.z - A.z];
    for (let i = 0; i <= n; i++) {
      const [, s1, s2] = P(i / n), J = jacAbs(...q[i], g), qd = solve3(J, d.map(x => x * s1 / T));
      if (!qd) { ok = false; break; }
      const h = 1e-5, J2 = jacAbs(...q[i].map((x, k) => x + qd[k] * h), g), rhs = d.map((x, r) => x * s2 / T / T - qd.reduce((c, k, j) => c + (J2[r][j] - J[r][j]) / h * k, 0));
      v.push(qd); w.push(solve3(J, rhs));
    }
  }
  const servo = r => [r[0], r[1], r[2] - r[1]];   // speeds and accelerations as the servos turn
  return {t, q, v: v.map(servo), w: w.map(servo), ok, at, tau: ok ? q.map((x, i) => torques(x, v[i], w[i], m, g)) : []};
}

/* ---------- one joint in the loop ----------
   L(s) = (Kp + Ki/s + Kd s) e^(-sTd) / (s (tau s + 1)) */
export function loopAt(w, {kp, ki, kd, tau, td = 0}) {
  const cr = kp, ci = kd * w - ki / w, dr = -tau * w * w, di = w, dd = dr * dr + di * di;
  let re = (cr * dr + ci * di) / dd, im = (ci * dr - cr * di) / dd;
  const c = cos(w * td), s = sin(w * td);
  return [re * c + im * s, im * c - re * s];
}
export function bode(p, w0 = 0.1, w1 = 1000, n = 400) {
  const o = [];
  let last = null;
  for (let i = 0; i <= n; i++) {
    const w = w0 * (w1 / w0) ** (i / n), [re, im] = loopAt(w, p);
    let ph = atan2(im, re) * 180 / PI;
    if (last == null) { if (ph > 0) ph -= 360; } else ph += 360 * Math.round((last - ph) / 360);
    last = ph;
    o.push({w, re, im, db: 20 * Math.log10(hypot(re, im)), ph});
  }
  return o;
}
export function margins(p) {
  const B = bode(p, 0.01, 1e4, 4000), mod = x => ((x % 360) + 360) % 360, lerp = (a, b, k) => a + (b - a) * k;
  let gm = Infinity, wg = null, low = 0, pm = null, wc = null, dm = Infinity, ms = 0, bw = null;
  for (let i = 0; i < B.length; i++) {
    const x = B[i], y = B[i - 1], q = 1 / hypot(1 + x.re, x.im), T = hypot(x.re, x.im) * q;
    ms = max(ms, q);
    if (T >= Math.SQRT1_2) bw = x.w;
    if (!y) continue;
    if ((y.db > 0) !== (x.db > 0)) {
      const k = y.db / (y.db - x.db), w = y.w * (x.w / y.w) ** k, f = lerp(y.ph, x.ph, k), m = mod(f + 180);
      if (m / w < dm * 180 / PI) dm = m * PI / 180 / w;
      const signed = m > 180 ? m - 360 : m;
      if (pm == null || abs(signed) < abs(pm)) { pm = signed; wc = w; }
    }
    const fy = Math.floor((y.ph + 180) / 360), fx = Math.floor((x.ph + 180) / 360);
    if (fy !== fx) {
      const lim = max(fy, fx) * 360 - 180, k = (lim - y.ph) / (x.ph - y.ph), db = lerp(y.db, x.db, k);
      if (db < 0 && -db < gm) { gm = -db; wg = y.w * (x.w / y.w) ** k; }
      if (db > 0) low = low ? min(low, db) : db;
    }
  }
  return {gm, wg, low, pm, wc, dm, ms, bw};
}
// the loop is stable with the delay when it is stable without it and the delay is shorter than the delay margin
export const stableNoDelay = ({kp, ki, kd, tau}) => kp > 0 && ki >= 0 && (1 + kd) * kp > tau * ki;
export function stable(p) { return stableNoDelay(p) && (!p.td || p.td < margins({...p, td: 0}).dm); }
