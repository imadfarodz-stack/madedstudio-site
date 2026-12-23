// Motion for the phone app, from the computer version: springs that start fast, settle softly and can be cut short.
// Short on purpose, and almost only moves and fades, which a phone draws without repainting. Nothing here waits for anything or holds back a control. All of it is skipped when the phone asks for reduced motion.
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// a real damped spring as a CSS easing: bounce 0 = no overshoot
function spring(bounce, n = 40) {
  const z = 1 - bounce, w = 7 / z, wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z)), o = [];
  for (let i = 0; i <= n; i++) { const t = i / n; o.push(i === n ? 1 : +(1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t))).toFixed(4)); }
  return `linear(${o.join(',')})`;
}
const ok = CSS.supports?.('transition-timing-function', 'linear(0,1)');
export const SOFT = ok ? spring(.12) : 'cubic-bezier(.2,.8,.2,1)', POP = ok ? spring(.34) : 'cubic-bezier(.3,1.5,.5,1)';
document.documentElement.style.setProperty('--spr', SOFT); document.documentElement.style.setProperty('--pop', POP);
export const run = (e, k, ms, easing = SOFT, o = {}) => calm || !e ? {finished: Promise.resolve(), cancel() {}} : e.animate(k, {duration: ms, easing, fill: 'backwards', ...o});
export const done = (a, f) => a.finished.then(f, () => {});
export const rect = e => { const r = e.getBoundingClientRect(); return {left: r.left, top: r.top, width: r.width, height: r.height, rad: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0}; };
export const enter = (e, i = 0, wait = 0, y = 14) => run(e, [{opacity: 0, transform: `translateY(${Math.min(y, 26)}px)`}, {opacity: 1, transform: 'none'}], 300, SOFT, {delay: wait * .5 + Math.min(i, 5) * 16});

// words melt into the next ones; textContent is always the new text
export function swap(e, s) {
  if (e._t === s) return; const old = e._t, n = document.createElement('span'); e._t = s; n.className = 'sw'; n.textContent = s;
  if (calm || !old || !e.offsetWidth) { e.replaceChildren(n); return; }
  const o = document.createElement('span'); o.className = 'sw old'; o.setAttribute('aria-hidden', 'true'); o.dataset.t = old; e.replaceChildren(n, o);
  done(run(o, [{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(-45%)'}], 120, 'ease-out', {fill: 'both'}), () => o.remove());
  run(n, [{opacity: 0, transform: 'translateY(50%)'}, {opacity: 1, transform: 'none'}], 260, SOFT, {delay: 30});
}
// numbers roll digit by digit
export function digits(e, v) {
  v = String(v); if (e._t === v) return false; const old = e._t || '', up = +v >= +old; e._t = v;
  e.replaceChildren(...[...v].map((c, i) => {
    const s = document.createElement('span'); s.className = 'dg'; s.textContent = c;
    if (old && e.offsetWidth && old[old.length - v.length + i] !== c) run(s, [{opacity: 0, transform: `translateY(${up ? 70 : -70}%) scale(.7)`}, {opacity: 1, transform: 'none'}], 320, POP);
    return s;
  }));
  return !!old && up;
}
// a button keeps its place and changes its width with what it says
export function resize(e, change) {
  const a = calm ? 0 : e.offsetWidth, r = a && getComputedStyle(e).borderTopLeftRadius; change(); const b = a && e.offsetWidth; if (!b || a === b) return;
  run(e, [{width: a + 'px', minWidth: 0, paddingInline: 0, borderRadius: r}, {width: b + 'px', minWidth: 0, paddingInline: 0, borderRadius: getComputedStyle(e).borderTopLeftRadius}], 300, POP);
}
// the black marker that slides between choices and stretches on the way, like a drop
export function glide(wrap, e, size) {
  let i = wrap.querySelector(':scope>.ind'); if (!e || !e.offsetWidth) return;
  const w = size?.[0] || e.offsetWidth, x = e.offsetLeft + (e.offsetWidth - w) / 2, was = wrap._g;
  if (!i) { i = document.createElement('i'); i.className = 'ind'; wrap.prepend(i); }
  i.style.width = w + 'px'; i.style.transform = `translateX(${x}px)`; wrap._g = {x, w}; if (!was || was.x === x || calm) return;
  const far = Math.abs(was.x - x), mid = (Math.min(was.x, x) + Math.max(was.x, x)) / 2;
  i.getAnimations().forEach(a => a.cancel());
  i.animate([{transform: `translateX(${was.x}px)`, easing: 'cubic-bezier(.4,0,.7,.6)'}, {transform: `translateX(${mid}px) scale(${1 + far / w * .8},.7)`, offset: .24, easing: POP}, {transform: `translateX(${x}px)`}], {duration: 340});
}

// short messages grow out of a small black drop at the top
let off = 0;
export function island(t, kids, ms) {
  const was = t.classList.contains('on') && t.offsetWidth; clearTimeout(off); t.getAnimations({subtree: true}).forEach(a => a.cancel());
  const s = document.createElement('div'); s.append(...kids); t.replaceChildren(s); t.classList.add('on');
  const w = t.offsetWidth, h = t.offsetHeight, side = Math.max(0, (w - (was || 44)) / 2), top = was ? 0 : (h - 44) / 2, small = `inset(${top}px ${side}px round 22px)`, full = 'inset(0 0 round 22px)', at = 'translate(-50%,0)', up = `translate(-50%,${-h - 70}px) scale(.5)`;
  run(t, was ? [{clipPath: small}, {clipPath: full}] : [{clipPath: small, transform: up}, {clipPath: small, transform: at, offset: .3, easing: POP}, {clipPath: full, transform: at}], was ? 280 : 460, was ? POP : 'ease-out');
  run(s, [{opacity: 0}, {opacity: 1}], 160, 'ease-out', {delay: was ? 30 : 170});
  const close = () => {
    clearTimeout(off); if (calm) { t.classList.remove('on'); return; }
    const end = `inset(${(h - 44) / 2}px ${(w - 44) / 2}px round 22px)`; run(s, [{opacity: 1}, {opacity: 0}], 140, 'ease-out', {fill: 'both'});
    done(run(t, [{clipPath: full, transform: at}, {clipPath: end, transform: at, offset: .55}, {clipPath: end, transform: up}], 300, 'ease-in-out', {fill: 'both'}), () => { t.classList.remove('on'); t.getAnimations({subtree: true}).forEach(a => a.cancel()); });
  };
  off = setTimeout(close, ms); return close;
}

// a dialog grows out of the button that asked for it, and goes back into it
const toward = (b, z) => { const a = b?.isConnected && b.offsetWidth ? b.getBoundingClientRect() : null; return a ? `translate(${(a.left + a.width / 2 - z.left - z.width / 2).toFixed()}px,${(a.top + a.height / 2 - z.top - z.height / 2).toFixed()}px) scale(${Math.min(.7, Math.max(.22, a.width / z.width)).toFixed(3)})` : 'scale(.86)'; };
export function openFrom(d, b) {
  if (calm) return; d._b = b || null; run(d, [{transform: toward(b, d.getBoundingClientRect())}, {transform: 'none'}], 420, SOFT); run(d, [{opacity: 0}, {opacity: 1}], 130, 'ease-out');
  [...d.querySelectorAll('h2,#dB>*,.dr>*')].forEach((e, i) => run(e, [{opacity: 0, transform: 'translateY(14px)'}, {transform: 'none'}], 340, SOFT, {delay: 90 + Math.min(i, 7) * 24}));
}
export function closeTo(d) {                                  // call just before the dialog closes
  if (calm || !d.open) return; const z = d.getBoundingClientRect(), g = document.createElement('div'), f = d.firstElementChild.cloneNode(true); g.className = 'dlgb'; f.inert = true;
  Object.assign(g.style, {left: z.left + 'px', top: z.top + 'px', width: z.width + 'px', height: z.height + 'px', borderRadius: '26px'}); g.append(f); document.body.append(g);
  run(g, [{opacity: 1, transform: 'none'}, {opacity: 0, transform: toward(d._b, z)}], 220, 'cubic-bezier(.5,0,.6,1)', {fill: 'both'}).finished.then(() => g.remove(), () => g.remove()); d._b = null;
}
