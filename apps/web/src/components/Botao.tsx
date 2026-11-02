// Botão do site. Com href vira link (interno pelo next/link, externo em nova aba quando pedido).
import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icone, type NomeIcone } from './Icone'
import s from './Botao.module.css'

type Variante = 'pri' | 'feito' | undefined
type Tamanho = 'sm' | 'lg' | 'big' | undefined

interface Comum {
  variante?: Variante
  tamanho?: Tamanho
  icone?: NomeIcone
  /** Segunda linha menor, só no tamanho "big". */
  sub?: ReactNode
  className?: string
  children: ReactNode
}

type ComoBotao = Comum & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & { href?: undefined }
type ComoLink = Comum & { href: string; externo?: boolean; rel?: string; onClick?: () => void; 'aria-label'?: string }

export function classesBotao(variante?: Variante, tamanho?: Tamanho, extra?: string) {
  return [s.btn, variante && s[variante], tamanho && s[tamanho], extra].filter(Boolean).join(' ')
}

function Conteudo({ icone, sub, children }: Pick<Comum, 'icone' | 'sub' | 'children'>) {
  return (
    <>
      {icone && <Icone nome={icone} />}
      {sub ? (
        <span className={s.rotulo}>
          {children}
          <small>{sub}</small>
        </span>
      ) : (
        children
      )}
    </>
  )
}

export function Botao(props: ComoBotao | ComoLink) {
  const cls = classesBotao(props.variante, props.tamanho, props.className)
  if (props.href !== undefined) {
    const { href, externo, rel, onClick } = props
    const conteudo = <Conteudo icone={props.icone} sub={props.sub}>{props.children}</Conteudo>
    if (/^(https?:|mailto:|specialist-agent:)/.test(href)) {
      return (
        <a className={cls} href={href} target={externo ? '_blank' : undefined} rel={rel ?? (externo ? 'noopener' : undefined)} onClick={onClick} aria-label={props['aria-label']}>
          {conteudo}
        </a>
      )
    }
    return (
      <Link className={cls} href={href} onClick={onClick} aria-label={props['aria-label']}>
        {conteudo}
      </Link>
    )
  }
  const { variante: _v, tamanho: _t, icone, sub, className: _c, children, type, ...resto } = props
  return (
    <button type={type ?? 'button'} className={cls} {...resto}>
      <Conteudo icone={icone} sub={sub}>{children}</Conteudo>
    </button>
  )
}
