// madedstudio landing page: the "Slide to start free" control and the page turn from Liquid Glass UI
// (MIT, Bilal Abdullah Gürşen, src/lg/LICENSE), mounted on each [data-glass-start] placeholder.
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { GlassSlideToConfirm } from './lg/glass-slide-to-confirm'
import { GlassActionButton } from './lg/glass-action-button'
import { SWEEP, pullPage, sweepFrom, sweepPage } from './lg/glass-sweep'
import { gatherPage } from './lg/glass-gather'
import './glass.css'

function splash() {
  // What the wave leaves behind: a plain page saying where we're going, while the app loads.
  const d = document.createElement('div')
  d.className = 'mg-splash'
  d.innerHTML = '<div><b>Outreach</b><span>Opening…</span></div>'
  document.body.appendChild(d)
}

function Start({ href, label }: { href: string; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pill = box.current?.querySelector('[role="slider"]')
    if (pill) return pullPage(pill)
  }, [])
  useEffect(() => {
    // Back from the app with the browser's back button: no leftover splash.
    const back = () => document.querySelectorAll('.mg-splash').forEach((n) => n.remove())
    addEventListener('pageshow', back)
    return () => removeEventListener('pageshow', back)
  }, [])
  const go = () => {
    const work = new Promise<void>((done) => window.setTimeout(done, SWEEP.gather))
    const pressed = box.current?.querySelector('[role="slider"]')
    const open = () => { location.href = href }
    if (pressed && sweepPage({ ...sweepFrom(pressed), work, change: splash })) {
      work.then(() => window.setTimeout(open, SWEEP.snap + 900))
      return work
    }
    window.setTimeout(open, 350)
    return work
  }
  return (
    <div ref={box} data-sweep-keep="" className="mg-start">
      <GlassSlideToConfirm size="lg" pendingLabel="Opening" successLabel="Opening" resetAfter={0} onConfirm={go} hint>
        {label}
      </GlassSlideToConfirm>
    </div>
  )
}

document.querySelectorAll<HTMLElement>('[data-glass-start]').forEach((el) => {
  const href = el.dataset.href || 'https://outreach.maded.studio/?signup'
  const label = el.dataset.label || 'Slide to start free'
  el.innerHTML = ''
  createRoot(el).render(<Start href={href} label={label} />)
})

// The "Try it with your website" arrow: pressed, it turns blue, a blue ring leaves it, and the page
// leans in towards it and lets go in a ripple (the kit's gather). The form's own code still runs.
document.querySelectorAll<HTMLButtonElement>('.mg-form button[type=submit]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const form = btn.closest('form')
    if (form) { form.classList.remove('mg-press'); void form.offsetWidth; form.classList.add('mg-press'); window.setTimeout(() => form.classList.remove('mg-press'), 900) }
    const r = btn.getBoundingClientRect()
    try { gatherPage({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) } catch { /* no WebGL2: the blue ring alone */ }
  })
})

// Bottom of the page: a small email field; once it holds an email, the kit's Action Button rises in
// beside it (its arrow a droplet). Pressed, the droplet melts in, "Opening", a blue ring of colour
// opens from the button, and sign-up opens with the email filled in.
const BLUE = ['#0b3fb8', '#0a6cff', '#5aa9ff', '#d6e9ff']
const OK = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
function EmailStart({ href }: { href: string }) {
  const [email, setEmail] = useState('')
  const ready = OK(email)
  const go = () => new Promise<void>((done) => window.setTimeout(done, 900))
  const open = () => { location.href = href + '#su=' + encodeURIComponent(email.trim()) }
  return (
    <form className={'mg-em' + (ready ? ' mg-em-on' : '')} onSubmit={(e) => { e.preventDefault(); if (ready) (e.currentTarget.querySelector('.mg-em-go button') as HTMLButtonElement | null)?.click() }}>
      <label className="sr-only" htmlFor="mgEmail">Your email</label>
      <input id="mgEmail" type="email" inputMode="email" autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="mg-em-go" aria-hidden={!ready}>
        <GlassActionButton size="lg" material="tinted" className="bg-[#0a6cff] text-white" pendingLabel="Opening" successLabel="Opening"
          disabled={!ready} tabIndex={ready ? 0 : -1} onAction={go}
          sweep={{ from: 'center', colors: BLUE, change: () => { splash(); window.setTimeout(open, SWEEP.snap + 900) } }}>
          Start free
        </GlassActionButton>
      </div>
    </form>
  )
}
document.querySelectorAll<HTMLElement>('[data-glass-email]').forEach((el) => {
  const href = el.dataset.href || 'https://outreach.maded.studio/?signup'
  el.innerHTML = ''
  createRoot(el).render(<EmailStart href={href} />)
})
