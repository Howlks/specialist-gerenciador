'use client'
// A person's picture from another site (GitHub, Google). It may not come: no network, a blocker, a deleted account. Then the
// `fallback` takes its place, never the browser's broken picture (docs/specs/site/community-hub.md R10).
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  src: string | undefined
  /** Width and height on the screen, in pixels. Without it, the CSS around it decides. */
  size?: number
  lazy?: boolean
  fallback?: ReactNode
}

export function Avatar({ src, size, lazy = false, fallback = null }: Props) {
  const img = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState('')
  // In a static page the picture can fail before React is there to hear `error`.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setFailed(src ?? '')
  }, [src])
  if (!src || failed === src) return fallback
  return <img ref={img} src={src} alt="" width={size} height={size} loading={lazy ? 'lazy' : undefined} referrerPolicy="no-referrer" onError={() => setFailed(src)} />
}
