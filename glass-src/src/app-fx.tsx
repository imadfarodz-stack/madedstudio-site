// Outreach app (outreach.maded.studio): the Liquid Glass parts it uses, built once into public/fx/app-fx.js.
//   MGFX.sweep('blue' | 'purple' | 'green', fromEl?)  the kit's colour wave across the screen (Pro, Max, setup done)
//   MGFX.badge(hostEl, 'New')                         the kit's glass "New ▪ New" badge inside hostEl
// From Liquid Glass UI (MIT, Bilal Abdullah Gürşen, src/lg/LICENSE).
import { createRoot, type Root } from 'react-dom/client'
import { GlassBadge } from './lg/glass-badge'
import { SWEEP, sweepFrom, sweepPage } from './lg/glass-sweep'
import './app-fx.css'

// From the back of the wake to its front: deep, vivid, light, pale.
const COLORS: Record<string, string[]> = {
  blue: ['#0b2f8a', '#0a84ff', '#6cb6ff', '#dcecff'],
  purple: ['#3b0f86', '#7c3aed', '#b794ff', '#efe6ff'],
  green: ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc'],
}
SWEEP.from = 'left' 
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// The kit's own sweep (glass-sweep): a wave of colour crosses the screen from the left and the page turns
// behind it. `change` is what turns (the Max popup appearing, say). Where the wave can't play (no WebGL2),
// `change` runs at once and a light ring of the same colour plays instead.
function ring(c: string[], x: number, y: number) {
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.12
  const d = document.createElement('div')
  d.className = 'mgfx-ring'
  d.style.cssText = `left:${x - R}px;top:${y - R}px;width:${R * 2}px;height:${R * 2}px;background:radial-gradient(closest-side,${c[0]}00 58%,${c[0]}22 70%,${c[1]}66 80%,${c[2]}aa 88%,${c[3]}ee 93%,#ffffffcc 95.5%,${c[3]}00 100%)`
  document.body.append(d)
  d.animate([{ transform: 'scale(.02)', opacity: 1 }, { transform: 'scale(.72)', opacity: 1, offset: .62 }, { transform: 'scale(1)', opacity: 0 }], { duration: 1400, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'forwards' })
    .finished.then(() => d.remove(), () => d.remove())
}
function sweep(color = 'blue', from?: Element | null, change: () => void = () => {}) {
  const colors = COLORS[color] || COLORS.blue
  if (reduce()) { change(); return false }
  // phones: the light ring only (the kit's wave takes a picture of the whole page first, which is slow on a phone)
  if (matchMedia('(max-width: 820px), (pointer: coarse)').matches) {
    const rr = from && from.isConnected ? from.getBoundingClientRect() : null
    change(); ring(colors, rr && rr.width ? rr.left + rr.width / 2 : innerWidth / 2, rr && rr.width ? rr.top + rr.height / 2 : innerHeight * 0.45); return false
  }
  let el = from && from.isConnected && (from as HTMLElement).offsetWidth ? from : null
  let tmp: HTMLElement | null = null
  if (!el) {
    tmp = document.createElement('i')
    tmp.style.cssText = 'position:fixed;left:50%;top:45%;width:2px;height:2px;pointer-events:none'
    document.body.appendChild(tmp); el = tmp
  }
  const r = el.getBoundingClientRect()
  let ok = false
  try { ok = sweepPage({ ...sweepFrom(el, 'left'), colors, work: Promise.resolve(), change }) } catch { ok = false }
  if (!ok) { change(); ring(colors, r.left + r.width / 2, r.top + r.height / 2) }
  if (tmp) setTimeout(() => tmp && tmp.remove(), 6000)
  return ok
}

const roots = new WeakMap<Element, Root>()
function badge(host: Element, text = 'New') {
  if (!host || roots.has(host)) return
  const root = createRoot(host)
  roots.set(host, root)
  root.render(<GlassBadge>{text}</GlassBadge>)
}
function unbadge(host: Element) { const r = roots.get(host); if (r) { r.unmount(); roots.delete(host) } }

const w = window as unknown as { MGFX?: unknown; MGFX_READY?: () => void }
w.MGFX = { sweep, badge, unbadge }
if (typeof w.MGFX_READY === 'function') w.MGFX_READY()
