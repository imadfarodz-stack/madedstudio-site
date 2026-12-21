// Outreach app (outreach.maded.studio): the Liquid Glass parts it uses, built once into public/fx/app-fx.js.
//   MGFX.sweep('blue' | 'purple' | 'green', fromEl?)  the kit's colour wave across the screen (Pro, Max, setup done)
//   MGFX.badge(hostEl, 'New')                         the kit's glass "New ▪ New" badge inside hostEl
// From Liquid Glass UI (MIT, Bilal Abdullah Gürşen, src/lg/LICENSE).
import { createRoot, type Root } from 'react-dom/client'
import { GlassBadge } from './lg/glass-badge'
import './app-fx.css'

const COLORS: Record<string, string[]> = {
  blue: ['#0b3fb8', '#0a6cff', '#5aa9ff', '#d6e9ff'],
  purple: ['#3b1a8f', '#7c3aed', '#a78bfa', '#ede4ff'],
  green: ['#0b4d24', '#16a34a', '#4ade80', '#dcfce7'],
}
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// The colour wave: a ring in the kit's four colours (pale front, vivid, light, deep wake) opens from the point and
// leaves the screen, over the real page (no picture of the page is taken, so nothing on it flickers or goes missing).
function sweep(color = 'blue', from?: Element | null) {
  if (reduce()) return false
  const c = COLORS[color] || COLORS.blue
  let x = innerWidth / 2, y = innerHeight * 0.42
  if (from && from.isConnected) { const r = from.getBoundingClientRect(); if (r.width) { x = r.left + r.width / 2; y = r.top + r.height / 2 } }
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.12
  const d = document.createElement('div')
  d.className = 'mgfx-ring'
  d.style.cssText = `left:${x - R}px;top:${y - R}px;width:${R * 2}px;height:${R * 2}px;background:radial-gradient(closest-side,${c[0]}00 58%,${c[0]}22 70%,${c[1]}66 80%,${c[2]}aa 88%,${c[3]}ee 93%,#ffffffcc 95.5%,${c[3]}00 100%)`
  const tint = document.createElement('div')
  tint.className = 'mgfx-tint'
  tint.style.background = `radial-gradient(circle at ${x}px ${y}px, ${c[2]}33, ${c[1]}14 45%, transparent 75%)`
  document.body.append(tint, d)
  const ease = 'cubic-bezier(.2,.75,.25,1)'
  d.animate([{ transform: 'scale(.02)', opacity: 1 }, { transform: 'scale(.72)', opacity: 1, offset: .62 }, { transform: 'scale(1)', opacity: 0 }], { duration: 1400, easing: ease, fill: 'forwards' })
    .finished.then(() => d.remove(), () => d.remove())
  tint.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 }], { duration: 1400, easing: 'ease-out', fill: 'forwards' })
    .finished.then(() => tint.remove(), () => tint.remove())
  return true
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
