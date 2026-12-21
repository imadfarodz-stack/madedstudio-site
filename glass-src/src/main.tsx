// madedstudio landing page: the "Slide to start free" control and the page turn from Liquid Glass UI
// (MIT, Bilal Abdullah Gürşen, src/lg/LICENSE), mounted on each [data-glass-start] placeholder.
import { createRoot } from 'react-dom/client'
import { useEffect, useRef } from 'react'
import { GlassSlideToConfirm } from './lg/glass-slide-to-confirm'
import { SWEEP, pullPage, sweepFrom, sweepPage } from './lg/glass-sweep'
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
