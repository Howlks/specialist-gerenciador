// Dictionary text with <b>, <em> and {placeholders} replaced by React elements, without innerHTML.
import { Fragment, type ReactNode } from 'react'

type Pecas = Record<string, ReactNode>

function marcadores(texto: string, pecas: Pecas, chave: string): ReactNode[] {
  return texto.split(/(\{\w+\})/g).map((parte, i) => {
    const m = parte.match(/^\{(\w+)\}$/)
    if (m && Object.prototype.hasOwnProperty.call(pecas, m[1])) return <Fragment key={`${chave}-${i}`}>{pecas[m[1]]}</Fragment>
    return parte
  })
}

export function Rico({ texto, pecas = {} }: { texto: string; pecas?: Pecas }) {
  const partes = texto.split(/(<b>[\s\S]*?<\/b>|<em>[\s\S]*?<\/em>)/g)
  return (
    <>
      {partes.map((p, i) => {
        const b = p.match(/^<b>([\s\S]*)<\/b>$/)
        if (b) return <b key={i}>{marcadores(b[1], pecas, `b${i}`)}</b>
        const em = p.match(/^<em>([\s\S]*)<\/em>$/)
        if (em) return <em key={i}>{marcadores(em[1], pecas, `e${i}`)}</em>
        return <Fragment key={i}>{marcadores(p, pecas, `t${i}`)}</Fragment>
      })}
    </>
  )
}
