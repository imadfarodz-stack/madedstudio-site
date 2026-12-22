// Validation math for MS ARM Studio: servo model and its identification,
// accuracy and repeatability (after ISO 9283), success rate, and an .xlsx writer.
// No page code here. Angles in degrees, times in seconds.

const {abs, sqrt, min, max, hypot} = Math;
const clamp = (v, a, b) => min(b, max(a, v));
export const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const sd = a => { if (a.length < 2) return 0; const m = mean(a); return sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };

/* ---------- a hobby servo: waits d, then closes the gap with lag tau, never faster than vmax ---------- */
export function servo(cmd, ts, {d, tau, vmax}, y0) {
  const h = 0.001, out = []; let y = y0, t = 0;
  for (const T of ts) {
    for (; t < T - 1e-9; t += h) y += clamp((cmd(t - d) - y) / tau, -vmax, vmax) * h;
    out.push(y);
  }
  return out;
}
// the command the Arduino follows: at once (move = 0) or an eased cubic
export const command = (a, b, start, move) => t => {
  const u = move ? clamp((t - start) / move, 0, 1) : t >= start ? 1 : 0;
  return a + (b - a) * u * u * (3 - 2 * u);
};
export function compare(y, m) {
  const e = y.map((v, i) => v - m[i]), my = mean(y), den = sqrt(y.reduce((s, v) => s + (v - my) ** 2, 0));
  return {err: e, rms: sqrt(mean(e.map(v => v * v))), max: max(...e.map(abs)), fit: den ? max(0, 100 * (1 - sqrt(e.reduce((s, v) => s + v * v, 0)) / den)) : 0};
}
// delay, lag and top speed that make the model follow a recorded step best (Nelder–Mead from the best points of a grid)
export function identify(ts, y, start) {
  const pre = y.filter((_, i) => ts[i] < start), end = y.slice(-Math.round(y.length / 5));
  const a = mean(pre), b = mean(end), cmd = command(a, b, start, 0), span = abs(b - a);
  if (span < 5) return null;
  const par = p => ({d: clamp(p[0], 0, 0.3), tau: clamp(p[1], 0.005, 0.6), vmax: clamp(p[2] * 1000, 5, 1500)});
  const cost = p => { const m = servo(cmd, ts, par(p), a); let s = 0; for (let i = 0; i < y.length; i++) s += (y[i] - m[i]) ** 2;
    return s + 1e4 * (max(0, -p[0]) + max(0, 0.005 - p[1]) + max(0, 0.005 - p[2])); };
  const mix = (p, q, k) => p.map((v, i) => v + k * (q[i] - v));
  const descend = p0 => {
    let S = [p0, ...[0, 1, 2].map(i => p0.map((v, k) => k === i ? v * 1.35 + 0.006 : v))].map(p => ({p, c: cost(p)}));
    for (let n = 0; n < 160; n++) {
      S.sort((p, q) => p.c - q.c);
      if (S[3].c - S[0].c < 1e-9 * (1 + S[0].c)) break;
      const c0 = [0, 1, 2].map(i => (S[0].p[i] + S[1].p[i] + S[2].p[i]) / 3), at = k => { const p = mix(c0, S[3].p, k); return {p, c: cost(p)}; };
      const r = at(-1);
      if (r.c < S[0].c) { const e = at(-2); S[3] = e.c < r.c ? e : r; }
      else if (r.c < S[2].c) S[3] = r;
      else { const k = at(r.c < S[3].c ? -0.5 : 0.5); if (k.c < min(r.c, S[3].c)) S[3] = k; else S = S.map((s, i) => { if (!i) return s; const p = mix(S[0].p, s.p, 0.5); return {p, c: cost(p)}; }); }
    }
    return S.sort((p, q) => p.c - q.c)[0];
  };
  const grid = [];
  for (const d of [0.01, 0.03, 0.06, 0.12]) for (const t of [0.03, 0.06, 0.12, 0.2]) for (const v of [0.06, 0.1, 0.18, 0.3, 0.6]) grid.push({p: [d, t, v], c: cost([d, t, v])});
  let best = grid.sort((p, q) => p.c - q.c).slice(0, 5).map(g => descend(g.p)).sort((p, q) => p.c - q.c)[0];
  best = [best, descend(best.p)].sort((p, q) => p.c - q.c)[0];                 // a fresh start shakes it out of a dead end
  const m = par(best.p), sim = servo(cmd, ts, m, a), q = compare(y, sim);
  const v = max(...y.slice(2).map((s, i) => abs(s - y[i]) / (ts[i + 2] - ts[i])));
  return {...m, slewed: v > 0.85 * m.vmax, from: a, to: b, sim, fit: q.fit, rms: q.rms};
}

/* ---------- accuracy and repeatability of one point: pts and goal are [x, y] or [x, y, z] ---------- */
export function pose(pts, goal) {
  const c = goal.map((_, k) => mean(pts.map(p => p[k]))), l = pts.map(p => hypot(...p.map((v, k) => v - c[k])));
  return {n: pts.length, center: c, ap: hypot(...c.map((v, k) => v - goal[k])), rp: mean(l) + 3 * sd(l), worst: max(...pts.map(p => hypot(...p.map((v, k) => v - goal[k]))))};
}
// success rate with its 95 % interval (Wilson), in %
export function rate(k, n) {
  if (!n) return null;
  const z = 1.96, p = k / n, q = 1 + z * z / n, c = (p + z * z / (2 * n)) / q, w = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / q;
  return {p: p * 100, lo: max(0, c - w) * 100, hi: min(1, c + w) * 100};
}

/* ---------- a small .xlsx writer: sheets = [{name, rows}], rows hold numbers and text ---------- */
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t.push(c >>> 0); } return t; })();
const crc = b => { let c = 0xFFFFFFFF; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const rec = (sig, f) => { const b = new Uint8Array(f.reduce((s, x) => s + x[1], 4)), v = new DataView(b.buffer); v.setUint32(0, sig, true); let o = 4; for (const [x, n] of f) { n === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true); o += n; } return b; };
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), c = crc(d);
    const base = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const h = rec(0x04034b50, base);
    dir.push(rec(0x02014b50, [[20, 2], ...base, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n);
    parts.push(h, n, d); at += h.length + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0);
  return [...parts, ...dir, rec(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])];
}
export function xlsx(sheets) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const sheet = ({rows}) => {
    const w = []; rows.forEach(r => r.forEach((v, i) => { w[i] = min(46, max(w[i] || 9, String(v ?? '').length + 2)); }));
    return `${X}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${w.map((v, i) => `<col min="${i + 1}" max="${i + 1}" width="${v || 9}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => v == null || v === '' ? '' : typeof v === 'number' && isFinite(v) ? `<c r="${col(x)}${y + 1}"><v>${v}</v></c>` : `<c r="${col(x)}${y + 1}" t="inlineStr"${r.head ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  };
  const N = 'http://schemas.openxmlformats.org', R = `${N}/officeDocument/2006/relationships`, T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return new Blob(zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${N}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${N}/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${N}/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${N}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${N}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" applyFont="1" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)])]), {type: `${T}.sheet`});
}
