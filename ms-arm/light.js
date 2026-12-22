// Draws the arm with about a third of its triangles and without repeated corners, which looks the same at phone size.
// arm-light.bin says which triangles to keep (made by tools/arm-light.js). If it doesn't fit the model, the full arm stays.
import * as THREE from 'three';
export async function lighten(arm) {
  const r = await fetch('/ms-arm/arm-light.bin?v=1'); if (!r.ok) return false; const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), all = [];
  arm.traverse(o => o.isMesh && all.push(o)); if (all.length !== head.length || all.some((o, i) => o.geometry.attributes.position.count !== head[i][0])) return false;
  let at = 4 + n;
  all.forEach((o, i) => {
    const g = o.geometry, k = head[i][1]; g.computeBoundingSphere(); o.castShadow = g.boundingSphere.radius > 14; if (!k) return;   // screws are too small to throw a shadow here
    const I = new Uint16Array(buf, at, k), to = new Map(), idx = new Uint16Array(k), P = g.attributes.position.array, N = g.attributes.normal.array, p = [], m = []; at += k * 2;
    for (let j = 0; j < k; j++) { const a = I[j]; let b = to.get(a); if (b === undefined) { to.set(a, b = to.size); p.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]); m.push(N[a * 3], N[a * 3 + 1], N[a * 3 + 2]); } idx[j] = b; }
    const L = new THREE.BufferGeometry(); L.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); L.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); L.setIndex(new THREE.BufferAttribute(idx, 1));
    L.boundingBox = g.boundingBox; L.boundingSphere = g.boundingSphere; o.geometry = L; g.dispose();
  });
  return true;
}
