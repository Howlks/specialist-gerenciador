'use client'
// The logo cube in 3D, turning slowly (docs/specs/site/home-page.md R25). The still SVG logo is drawn first and stays
// with "reduce motion" or without WebGL; the WebGL code loads only after the first paint, when the cube comes near the
// screen, and stops drawing while it is off the screen or the tab is hidden.
import { useEffect, useRef, useState } from 'react'
import type { CubeHandle } from './cube-gl'
import { CubeParts } from './CubeParts'
import s from './LogoCube.module.css'

const PLAIN = { top: '', left: '', right: '', f1: '', f2: '' }

export function LogoCube({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || !canvas.current || typeof IntersectionObserver === 'undefined') return
    // "Reduce motion" is followed while the page is open: turned on, the cube stops and the still logo shows; turned
    // off, it turns again (or starts, if it never did).
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const still = () => !!motion?.matches
    let cube: CubeHandle | undefined
    let io: IntersectionObserver | undefined
    let gone = false
    let lost = false
    let idle = 0
    // Safari has no requestIdleCallback: a short timeout instead.
    const hasIdle = typeof window.requestIdleCallback === 'function'
    const start = () => {
      import('./cube-gl')
        .then(({ startCube }) => {
          if (gone || cube || !canvas.current) return
          // The GPU dropped the context: the still logo comes back, for good on this page.
          const made = startCube(canvas.current, el, () => {
            lost = true
            setLive(false)
          })
          if (!made) return
          cube = made
          if (still()) cube.pause(true)
          else setLive(true)
        })
        .catch(() => undefined)
    }
    const arm = () => {
      if (io || cube || lost) return
      io = new IntersectionObserver(
        ([e]) => {
          if (!e?.isIntersecting) return
          io?.disconnect()
          idle = hasIdle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 200)
        },
        { rootMargin: '240px' },
      )
      io.observe(el)
    }
    const onMotion = () => {
      if (still()) {
        cube?.pause(true)
        setLive(false)
      } else if (cube && !lost) {
        cube.pause(false)
        setLive(true)
      } else arm()
    }
    if (!still()) arm()
    motion?.addEventListener?.('change', onMotion)
    return () => {
      gone = true
      io?.disconnect()
      motion?.removeEventListener?.('change', onMotion)
      if (hasIdle) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
      cube?.stop()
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
