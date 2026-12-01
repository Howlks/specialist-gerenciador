import type { ReactNode } from 'react'
import { useActions, useUi } from '../state/context'

interface Props {
  href: string
  className?: string
  children: ReactNode
  title?: string
}

/** Link para fora: no app vai pelo open({url}) da API, que abre numa aba nova (window.open) do próprio navegador da janela; na demonstração, o link segue nativo, numa aba nova. */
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
