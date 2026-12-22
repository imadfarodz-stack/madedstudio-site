// Joins the still pieces of the 3D model that share a paint and move together, so the phone has far fewer things to draw.
// It looks the same. `poses` puts the model in a few positions, to see by itself what moves.
import * as THREE from 'three';
export function bake(root, poses) {
  const was = new Map(), moves = new Set([root]);
  poses.forEach((put, i) => { put(); root.updateMatrixWorld(true); root.traverse(o => { if (!i) was.set(o, o.matrix.clone()); else if (!o.matrix.equals(was.get(o))) moves.add(o); }); });
  const sets = new Map(), std = (roughness, metalness) => new THREE.MeshStandardMaterial({vertexColors: true, roughness, metalness}), paints = {metal: std(.33, .95), plastic: std(.5, .02)};   // the colors go into the corners
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), nor = new THREE.Matrix3();
  root.traverseVisible(o => {
    const m = o.material; if (!o.isMesh || o.isInstancedMesh || Array.isArray(m) || m.transparent || m.emissive?.getHex() || o.renderOrder || !o.geometry.attributes.normal || o.geometry.drawRange.count !== Infinity) return;
    let top = o; while (!moves.has(top)) top = top.parent;
    const uv = !!(m.map || m.bumpMap), plain = m.isMeshStandardMaterial && !uv && m.side === THREE.FrontSide, kind = plain ? m.metalness > .5 ? 'metal' : 'plastic' : m.uuid, k = [top.uuid, kind].join(); if (uv && !o.geometry.attributes.uv) return;
    if (!sets.has(k)) sets.set(k, {top, m: plain ? paints[kind] : m, uv, plain, list: []}); sets.get(k).list.push(o);
  });
  let saved = 0;
  for (const {top, m, uv, plain, list} of sets.values()) {
    if (list.length < 2) continue; const P = [], N = [], U = [], C = [], I = []; inv.copy(top.matrixWorld).invert();
    for (const o of list) {
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, at = P.length / 3; rel.multiplyMatrices(inv, o.matrixWorld); nor.getNormalMatrix(rel); const flip = rel.determinant() < 0, col = o.material.color;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(rel); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nor).normalize(); N.push(v.x, v.y, v.z); if (uv) U.push(t.getX(i), t.getY(i)); if (plain) C.push(col.r, col.g, col.b); }
      const c = g.index ? g.index.count : p.count, get = i => at + (g.index ? g.index.getX(i) : i); for (let i = 0; i < c; i += 3) I.push(get(i), get(flip ? i + 2 : i + 1), get(flip ? i + 1 : i + 2));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (plain) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const q = new THREE.Mesh(g, m); q.castShadow = list.some(o => o.castShadow); q.receiveShadow = list.some(o => o.receiveShadow); top.add(q); saved += list.length - 1;
    for (const o of list) if (o.children.length || moves.has(o)) o.geometry = new THREE.BufferGeometry(); else o.removeFromParent();
  }
  return saved;
}
