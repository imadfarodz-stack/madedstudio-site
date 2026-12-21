// madedstudio landing page: the "Slide to start free" control and the page turn from Liquid Glass UI
// (MIT, Bilal Abdullah Gürşen, src/lg/LICENSE), mounted on each [data-glass-start] placeholder.
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { GlassSlideToConfirm } from './lg/glass-slide-to-confirm'
import { GlassActionButton } from './lg/glass-action-button'
import { sweepFrom, sweepPage } from './lg/glass-sweep'
import './glass.css'

function splash() {
  // What the wave leaves behind: a plain page saying where we're going, while the app loads.
  const d = document.createElement('div')
  d.className = 'mg-splash'
  d.innerHTML = '<div><span class="lk"><span class="mk"></span><span class="wm"><span>maded</span><span>studio</span></span></span><span class="bar"><i></i></span></div>'
  document.body.appendChild(d)
}

// Light page turn (no page snapshot, no WebGL): a brand-blue circle opens from the slider, the
// "Opening" card fades in over it, and the app opens. Smooth on a mid-range phone.
function turnPage(from: Element | null | undefined, open: () => void) {
  const r = from?.getBoundingClientRect()
  const x = r ? r.left + r.width - r.height / 2 : innerWidth / 2
  const y = r ? r.top + r.height / 2 : innerHeight / 2
  const w = document.createElement('div')
  w.className = 'mg-wipe'
  w.style.clipPath = `circle(0px at ${x}px ${y}px)`
  document.body.appendChild(w)
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const anim = w.animate?.([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${end}px at ${x}px ${y}px)` }],
    { duration: reduce ? 1 : 420, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' })
  const then = () => { splash(); window.setTimeout(open, 120) }
  if (anim) anim.finished.then(then, then); else then()
}
// The page's own sign-up / log-in panel (outreach.html, #start). Returns false when the page has none,
// and the control then opens the app as before.
function panel(email = ''): boolean {
  const w = window as unknown as { mgStart?: (email?: string) => boolean }
  return typeof w.mgStart === 'function' ? !!w.mgStart(email) : false
}
function warm(href: string) {
  // the app starts loading while the thumb is still moving
  if (document.querySelector('link[data-mg-warm]')) return
  for (const [rel, h] of [['preconnect', new URL(href).origin], ['prefetch', href]]) {
    const l = document.createElement('link'); l.rel = rel; l.href = h; l.dataset.mgWarm = ''; document.head.appendChild(l)
  }
}

function slideHref(href: string) {
  const u = new URL(href, location.href)
  u.searchParams.set('via', 'slide')
  if (!u.searchParams.has('g')) u.searchParams.set('g', '1')
  return u.toString().replace('signup=&', 'signup&').replace(/signup=$/, 'signup')
}

function Start({ href, label }: { href: string; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const w = () => warm(href)
    el.addEventListener('pointerdown', w, { passive: true })
    el.addEventListener('focusin', w)
    // Back from the app with the browser's back button: no leftover cover.
    const back = () => document.querySelectorAll('.mg-splash,.mg-wipe').forEach((n) => n.remove())
    addEventListener('pageshow', back)
    return () => { el.removeEventListener('pointerdown', w); el.removeEventListener('focusin', w); removeEventListener('pageshow', back) }
  }, [href])
  const go = () => new Promise<void>((done) => {
    // straight into the platform: the blue circle fills the page and the platform opens out of the same blue
    // (no panel on this page). Signed-in people land in the app; new people land on its Create account page
    // with Google's one-tap sign-in already offered.
    turnPage(box.current?.querySelector('[role="slider"]'), () => { location.href = slideHref(href) })
    window.setTimeout(done, 300)
  })
  return (
    <div ref={box} data-sweep-keep="" className="mg-start">
      <GlassSlideToConfirm size="lg" pendingLabel="Opening" successLabel="Opening" resetAfter={900} onConfirm={go} hint>
        {label}
      </GlassSlideToConfirm>
    </div>
  )
}

// Phones: the same slider drawn with plain CSS (no WebGL glass), so scrolling past it stays smooth.
// It looks and behaves the same: drag the knob to the end (or press Enter) and the blue page turn opens the app.
function LiteStart({ href, label }: { href: string; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const el = box.current, k = knob.current
    if (!el || !k) return
    let x0 = 0, x = 0, max = 0, drag = false, pid = -1
    const fill = el.querySelector<HTMLElement>('.ls-f')!, txt = el.querySelector<HTMLElement>('.ls-t')!
    const put = (v: number, anim: boolean) => {
      x = Math.max(0, Math.min(max, v)); const t = anim ? 'transform .45s cubic-bezier(.22,1,.36,1)' : 'none'
      k.style.transition = t; fill.style.transition = anim ? 'clip-path .45s cubic-bezier(.22,1,.36,1)' : 'none'
      k.style.transform = `translate3d(${x}px,0,0)`
      // the blue trails the knob as a rounded pill (hidden at rest), like the desktop slider's fill
      fill.style.clipPath = `inset(0 ${x > 0 ? Math.max(0, el.clientWidth - x - k.offsetWidth - 4) : el.clientWidth}px 0 0 round 999px)`
      txt.style.opacity = String(Math.max(0, 1 - x / (max * .6 || 1)))
      el.setAttribute('aria-valuenow', String(Math.round(max ? x / max * 100 : 0)))
    }
    const done = () => {
      put(max, true); setBusy(true); warm(href)
      turnPage(k, () => { location.href = slideHref(href) })
    }
    const down = (e: PointerEvent) => { if (busy) return; drag = true; pid = e.pointerId; max = el.clientWidth - k.offsetWidth - 8; x0 = e.clientX - x; k.setPointerCapture(pid); warm(href) }
    const move = (e: PointerEvent) => { if (drag && e.pointerId === pid) put(e.clientX - x0, false) }
    const up = (e: PointerEvent) => { if (!drag || e.pointerId !== pid) return; drag = false; if (x > max * .82) done(); else put(0, true) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'End' || e.key === 'ArrowRight') { e.preventDefault(); max = el.clientWidth - k.offsetWidth - 8; done() } }
    k.addEventListener('pointerdown', down); k.addEventListener('pointermove', move); k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up)
    el.addEventListener('keydown', key)
    const back = () => { document.querySelectorAll('.mg-splash,.mg-wipe').forEach((n) => n.remove()); setBusy(false); max = el.clientWidth - k.offsetWidth - 8; put(0, false) }
    addEventListener('pageshow', back)
    return () => { k.removeEventListener('pointerdown', down); k.removeEventListener('pointermove', move); k.removeEventListener('pointerup', up); k.removeEventListener('pointercancel', up); el.removeEventListener('keydown', key); removeEventListener('pageshow', back) }
  }, [href, busy])
  return (
    <div ref={box} className={'ls' + (busy ? ' ls-busy' : '')} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
      <i className="ls-f" aria-hidden="true" />
      <span className="ls-t" aria-hidden="true">{busy ? 'Opening' : label}</span>
      <div ref={knob} className="ls-k" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg></div>
    </div>
  )
}
const LITE = matchMedia('(max-width: 820px), (pointer: coarse)').matches
document.querySelectorAll<HTMLElement>('[data-glass-start]').forEach((el) => {
  const href = el.dataset.href || 'https://outreach.maded.studio/'
  const label = el.dataset.label || 'Slide to start free'
  el.innerHTML = ''
  createRoot(el).render(LITE ? <LiteStart href={href} label={label} /> : <Start href={href} label={label} />)
})

// "Try it with your website": once something is typed, the kit's blue Action Button rises in at the
// end of the field (its arrow a droplet). Pressed, the droplet melts in, "Finding", the page leans
// in towards it and ripples (the kit's gather), and the form's own code starts the search.
const SITE = (v: string) => /^([a-z0-9-]+\.)+[a-z]{2,}(\/[a-z0-9._~-]+)*$/.test(
  v.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[?#\s]/)[0].replace(/\/+$/, '').toLowerCase())

// Phones: the kit's wave takes a picture of the whole page first, which is slow on a phone. There a light ring of
// the same colours opens from the button instead (no picture, no WebGL), so it stays smooth.
const BLUE4 = ['#0b2f8a', '#0a84ff', '#6cb6ff', '#dcecff']
const PHONE = () => matchMedia('(max-width: 820px), (pointer: coarse)').matches
function lightRing(from: Element, c: string[]) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.12
  const d = document.createElement('div')
  d.style.cssText = `position:fixed;z-index:2147482990;pointer-events:none;border-radius:50%;will-change:transform,opacity;left:${x - R}px;top:${y - R}px;width:${R * 2}px;height:${R * 2}px;background:radial-gradient(closest-side,${c[0]}00 58%,${c[0]}22 70%,${c[1]}66 80%,${c[2]}aa 88%,${c[3]}ee 93%,#ffffffcc 95.5%,${c[3]}00 100%)`
  document.body.appendChild(d)
  d.animate([{ transform: 'scale(.02)', opacity: 1 }, { transform: 'scale(.72)', opacity: 1, offset: .62 }, { transform: 'scale(1)', opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'forwards' })
    .finished.then(() => d.remove(), () => d.remove())
}
function TryGo({ form, input }: { form: HTMLFormElement; input: HTMLInputElement }) {
  const [on, setOn] = useState(input.value.trim() !== '')
  const btn = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sync = () => { const v = input.value.trim() !== ''; setOn(v); form.classList.toggle('mg-t-on', v) }
    input.addEventListener('input', sync); sync()
    return () => input.removeEventListener('input', sync)
  }, [form, input])
  const go = async () => {
    const ok = SITE(input.value)
    if (!ok) { form.requestSubmit(); throw new Error('not a website') }
    // the kit's blue sweep opens as a ring from under the button, and the search starts behind it
    const el = btn.current?.querySelector('button')
    let played = false
    if (el && PHONE()) { lightRing(el, BLUE4); form.requestSubmit(); await new Promise((d) => window.setTimeout(d, 900)); return }
    try {
      played = !!el && sweepPage({ ...sweepFrom(el, 'center'), colors: BLUE4, work: Promise.resolve(), change: () => form.requestSubmit() })
    } catch { played = false }
    if (!played) form.requestSubmit()
    await new Promise((d) => window.setTimeout(d, 900))
  }
  return (
    <div ref={btn} className="mg-tgo-in" aria-hidden={!on}>
      <GlassActionButton size="lg" material="tinted" className="bg-[#0a6cff] text-white" pendingLabel="Finding" successLabel="Finding"
        errorLabel="Check it" disabled={!on} tabIndex={on ? 0 : -1} resetAfter={1200} onAction={go}>
        Find
      </GlassActionButton>
    </div>
  )
}
document.querySelectorAll<HTMLFormElement>('form.mg-form').forEach((form) => {
  const input = form.querySelector('input')
  if (!input) return
  const host = document.createElement('div')
  host.className = 'mg-tgo'
  form.appendChild(host)
  form.classList.add('mg-gl')
  createRoot(host).render(<TryGo form={form} input={input} />)
})

// Bottom of the page: a small email field; once it holds an email, the kit's Action Button rises in
// beside it (its arrow a droplet). Pressed, the droplet melts in, "Opening", a blue ring of colour
// opens from the button, and sign-up opens with the email filled in.
const OK = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
function EmailStart({ href }: { href: string }) {
  const [email, setEmail] = useState('')
  const ready = OK(email)
  const btnRef = useRef<HTMLDivElement>(null)
  const go = () => new Promise<void>((done) => {
    if (panel(email.trim())) { window.setTimeout(done, 250); return }
    turnPage(btnRef.current?.querySelector('button'), () => open()); window.setTimeout(done, 300)
  })
  const open = () => { location.href = href + '#su=' + encodeURIComponent(email.trim()) }
  return (
    <form className={'mg-em' + (ready ? ' mg-em-on' : '')} onSubmit={(e) => { e.preventDefault(); if (ready) (e.currentTarget.querySelector('.mg-em-go button') as HTMLButtonElement | null)?.click() }}>
      <label className="sr-only" htmlFor="mgEmail">Your email</label>
      <input id="mgEmail" type="email" inputMode="email" autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div ref={btnRef} className="mg-em-go" aria-hidden={!ready}>
        <GlassActionButton size="lg" material="tinted" className="bg-[#0a6cff] text-white" pendingLabel="Opening" successLabel="Opening"
          disabled={!ready} tabIndex={ready ? 0 : -1} resetAfter={900} onAction={go}>
          Start free
        </GlassActionButton>
      </div>
    </form>
  )
}
document.querySelectorAll<HTMLElement>('[data-glass-email]').forEach((el) => {
  const href = el.dataset.href || 'https://outreach.maded.studio/'
  el.innerHTML = ''
  createRoot(el).render(<EmailStart href={href} />)
})
