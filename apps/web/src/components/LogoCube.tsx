'use client'
// The logo cube in 3D, turning slowly (docs/specs/site/home-page.md R25). The still SVG logo is drawn first and stays
// with "reduce motion" or without WebGL; the WebGL code loads only after the first paint, when the cube comes near the
// screen, and stops drawing while it is off the screen or the tab is hidden.
import { useEffect, useRef, useState } from 'react'
import { CubeParts } from './Logo'
import s from './LogoCube.module.css'

const PLAIN = { top: '', left: '', right: '', f1: '', f2: '' }

export function LogoCube({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || !canvas.current || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let stop: (() => void) | undefined
    let gone = false
    let idle = 0
    // Safari has no requestIdleCallback: a short timeout instead.
    const hasIdle = typeof window.requestIdleCallback === 'function'
    const start = () => {
      import('./cube-gl')
        .then(({ startCube }) => {
          if (gone || !canvas.current) return
          const cube = startCube(canvas.current, el)
          if (!cube) return
          stop = cube.stop
          setLive(true)
        })
        .catch(() => undefined)
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return
        io.disconnect()
        idle = hasIdle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 200)
      },
      { rootMargin: '240px' },
    )
    io.observe(el)
    return () => {
      gone = true
      io.disconnect()
      if (hasIdle) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
      stop?.()
    }
  }, [])
  return (
    <div ref={box} className={[s.cube, className].filter(Boolean).join(' ')} data-live={live || undefined} aria-hidden="true">
      <svg className={s.still} viewBox="5 10.9 54 54">
        <CubeParts cls={PLAIN} />
      </svg>
      <canvas ref={canvas} className={s.gl} />
    </div>
  )
}
