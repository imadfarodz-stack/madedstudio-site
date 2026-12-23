// Makes the jury presentation one file that opens with a double click, without internet and without login.
//
//   node tools/talk-file.mjs OUT.html     from private/talk.html (run "node tools/lock.mjs open" first)
//
// The file is readable by anyone who has it, so it never goes in this repo or on the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2];
if (!out) { console.error('Give the name of the file to write.'); process.exit(1); }
if (resolve(out).startsWith(resolve(ROOT) + sep) && !resolve(out).startsWith(resolve(ROOT, 'private') + sep)) { console.error('Write it outside the repo.'); process.exit(1); }

const TYPE = { webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', js: 'text/javascript', bin: 'application/octet-stream' };
const text = p => readFileSync(join(ROOT, p.split('?')[0]), 'utf8');
const data = p => `data:${TYPE[p.split('?')[0].split('.').pop()]};base64,` + readFileSync(join(ROOT, p.split('?')[0])).toString('base64');
const put = (s, a, b) => { if (!s.includes(a)) { console.error('Not found: ' + a); process.exit(1); } return s.split(a).join(b); };
const inTag = js => js.replace(/<\/script/gi, '<\\/script');

// modules get plain names, because a module inside a data: address cannot point to a path
const NAMES = [['three/addons/environments/RoomEnvironment.js', 'vendor/three/addons/environments/RoomEnvironment.js'], ['three/addons/geometries/RoundedBoxGeometry.js', 'vendor/three/addons/geometries/RoundedBoxGeometry.js'],
  ['three', 'vendor/three/three.module.min.js'], ['arm-build', 'arm-build.js'], ['arm-math', 'arm-math.js'], ['arm-studio-model', 'arm-studio-model.js']];
const plain = js => js.replace(/(from\s*['"])\.?\/(arm-[a-z-]+)\.js(\?v=\d+)?(['"])/g, '$1$2$4');
const map = { imports: Object.fromEntries(NAMES.map(([n, f]) => [n, 'data:text/javascript;base64,' + Buffer.from(plain(text(f))).toString('base64')])) };
// style sheets with their fonts inside; only woff2 is kept
const css = p => text(p).replace(/src:\s*([^;}]+)/g, (m, s) => { const u = s.match(/url\(["']?([^"')]+\.woff2)["']?\)/); return u ? `src:url(${data(u[1].startsWith('/') ? u[1] : join(dirname(p), u[1]))}) format("woff2")` : m; });

let h = text('private/talk.html');
h = h.replace(/<script type="importmap">[^]*?<\/script>/, () => `<script type="importmap">${JSON.stringify(map)}</script>`);
h = h.replace(/<link[^>]+href="(\/vendor\/[^"]+\.css)"[^>]*>/g, (_, p) => `<style>${p.includes('plex') ? css(p).replace(/@font-face\s*{[^}]*(Sans|arabic)[^}]*}/gi, '') : css(p)}</style>`);
h = h.replace(/<script([^>]*) src="(\/vendor\/katex\/[^"]+)"([^>]*)><\/script>/, (_, a, p) => `<script>${inTag(text(p))}</script>`);
h = plain(h);
for (const p of [...new Set(h.match(/\/(?:images|fonts|files)\/[\w./-]+\.(?:webp|png|woff2|bin)(?:\?v=\d+)?/g))]) h = put(h, p, data(p));
const left = h.replace(/base64,[\w+/=]+/g, '').match(/(?:src|href)="\/[^"]+"|url\(\/[^)]+\)/g);
if (left) { console.error('Still outside the file: ' + left.join(', ')); process.exit(1); }
writeFileSync(out, h);
console.log(out, (h.length / 1e6).toFixed(1) + ' MB');
