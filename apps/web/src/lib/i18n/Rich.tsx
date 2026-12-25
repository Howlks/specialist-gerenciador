// Dictionary text with <b>, <em>, <code> and {placeholders} replaced by React elements, without innerHTML.
import { Fragment, type ReactNode } from 'react'

type Pieces = Record<string, ReactNode>

function markers(text: string, pieces: Pieces, key: string): ReactNode[] {
  return text.split(/(\{\w+\})/g).map((part, i) => {
    const m = part.match(/^\{(\w+)\}$/)
    if (m && Object.prototype.hasOwnProperty.call(pieces, m[1])) return <Fragment key={`${key}-${i}`}>{pieces[m[1]]}</Fragment>
    return part
  })
}

export function Rich({ text, parts: pieces = {} }: { text: string; parts?: Pieces }) {
  const parts = text.split(/(<b>[\s\S]*?<\/b>|<em>[\s\S]*?<\/em>|<code>[\s\S]*?<\/code>)/g)
  return (
    <>
      {parts.map((p, i) => {
        const b = p.match(/^<b>([\s\S]*)<\/b>$/)
        if (b) return <b key={i}>{markers(b[1], pieces, `b${i}`)}</b>
        const emphasis = p.match(/^<em>([\s\S]*)<\/em>$/)
        if (emphasis) return <em key={i}>{markers(emphasis[1], pieces, `e${i}`)}</em>
        const code = p.match(/^<code>([\s\S]*)<\/code>$/)
        if (code) return <code key={i}>{markers(code[1], pieces, `c${i}`)}</code>
        return <Fragment key={i}>{markers(p, pieces, `t${i}`)}</Fragment>
      })}
    </>
  )
}
