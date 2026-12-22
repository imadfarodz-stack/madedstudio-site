// Makes ms-arm/arm-light.bin, the short triangle list the phone app draws the arm with. Needed again only when arm-build.js
// or files/ms-parts.bin change; until then an outdated list is ignored by the app, which then draws the full arm.
// Use: serve the site on localhost, open /arm-studio, and in the console:
//   const {bake} = await import('/tools/arm-light.js'); await bake();   then save the download as ms-arm/arm-light.bin
import { buildArm } from '/arm-studio-model.js?v=6';
export async function make(S, error = .25) {                  // error: how far a surface may move, in millimeters
  await S.ready; const A = buildArm('#f0560c', '/files/ms-parts.bin?v=2'); await A.ready; const head = [], out = []; let size = 0;
  A.arm.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, count = p.length / 3; if (o.material.map || g.index || count > 65535) { head.push([count, 0]); return; }
    const map = new Map(), idx = new Uint32Array(count), from = []; for (let i = 0; i < count; i++) { const k = [0, 1, 2].map(q => Math.round(p[i * 3 + q] * 500)) + ',' + [0, 1, 2].map(q => Math.round(n[i * 3 + q] * 12)); if (!map.has(k)) { map.set(k, from.length); from.push(i); } idx[i] = map.get(k); }
    const P = new Float32Array(from.flatMap(i => [...p.subarray(i * 3, i * 3 + 3)])), N = new Float32Array(from.flatMap(i => [...n.subarray(i * 3, i * 3 + 3)]));
    const I = Uint16Array.from(count > 300 ? S.simplifyWithAttributes(idx, P, 3, N, 3, [.25, .25, .25], null, Math.floor(count * .12 / 3) * 3, error, ['ErrorAbsolute'])[0] : idx, i => from[i]); head.push([count, I.length]); out.push(I); size += I.length;
  });
  const h = new TextEncoder().encode(JSON.stringify(head)), pad = h.length % 2, b = new Uint8Array(4 + h.length + pad + size * 2); new DataView(b.buffer).setUint32(0, h.length + pad, true); b.set(h, 4); if (pad) b[4 + h.length] = 32;
  let at = 4 + h.length + pad; for (const I of out) { b.set(new Uint8Array(I.buffer), at); at += I.length * 2; } return b;
}
export async function bake() {
  const {MeshoptSimplifier: S} = await import('https://cdn.jsdelivr.net/npm/meshoptimizer@1.3.0/meshopt_simplifier.js'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await make(S)])); a.download = 'arm-light.bin'; a.click();
}
