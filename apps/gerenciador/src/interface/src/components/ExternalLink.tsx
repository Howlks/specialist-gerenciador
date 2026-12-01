import type { ReactNode } from 'react'
import { useActions, useUi } from '../state/context'

interface Props {
  href: string
  className?: string
  children: ReactNode
  title?: string
}

/** External link: in the app it goes through the API open({url}), which opens a new tab (window.open) in the browser of the window itself; in the demo, the link stays native, in a new tab. */
export function ExternalLink({ href, className, children, title }: Props) {
  const demo = useUi((s) => s.demo)
  const { open } = useActions()
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener"
      title={title}
      onClick={(e) => {
        e.stopPropagation()
        if (demo) return
        e.preventDefault()
        open({ url: href })
      }}
    >
      {children}
    </a>
  )
}
