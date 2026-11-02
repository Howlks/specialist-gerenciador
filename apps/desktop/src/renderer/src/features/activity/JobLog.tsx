import { useLayoutEffect, useRef } from 'react'
import s from './Activity.module.css'

/** Log ao vivo: fica grudado no fim enquanto a pessoa não rola para cima. */
export function JobLog({ lines }: { lines: string[] }) {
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
      onScroll={(e) => {
        const el = e.currentTarget
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
      }}
    >
      {lines.join('\n')}
    </pre>
  )
}
