import { useLayoutEffect, useRef } from 'react'
import s from './Activity.module.css'

/** Live log: stays pinned to the end while the user does not scroll up. It takes the focus to scroll, so it carries a name (job-queue.md R31). */
export function JobLog({ lines, label }: { lines: string[]; label?: string }) {
  const ref = useRef<HTMLPreElement>(null)
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && atEnd.current) el.scrollTop = el.scrollHeight
  }, [lines])
  return (
    <pre
      ref={ref}
      className={s.log}
      tabIndex={0}
      role="region"
      aria-label={label}
      onScroll={(e) => {
        const el = e.currentTarget
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
      }}
    >
      {lines.join('\n')}
    </pre>
  )
}
