'use client'
// Side drawer: takes focus when it opens, traps Tab inside it, closes with Esc or a click outside
// and gives focus back to whoever opened it.
import { useEffect, useRef, type ReactNode } from 'react'
import s from './Gaveta.module.css'

const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])'

function prenderTab(e: KeyboardEvent, caixa: HTMLElement | null) {
  if (e.key !== 'Tab' || !caixa) return
  const lista = Array.from(caixa.querySelectorAll<HTMLElement>(FOCAVEIS))
  if (!lista.length) return
  const [primeiro, ultimo] = [lista[0], lista[lista.length - 1]]
  const atual = document.activeElement
  if (e.shiftKey && (atual === primeiro || atual === caixa)) {
    e.preventDefault()
    ultimo.focus()
  } else if (!e.shiftKey && atual === ultimo) {
    e.preventDefault()
    primeiro.focus()
  }
}

interface Props {
  aberta: boolean
  aoFechar: () => void
  rotulo: string
  /** Changes when the content changes (another item), to scroll back to the top. */
  chave?: string
  children: ReactNode
}

export function Gaveta({ aberta, aoFechar, rotulo, chave, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const quemAbriu = useRef<Element | null>(null)
  useEffect(() => {
    if (!aberta) return
    quemAbriu.current = document.activeElement
    document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar()
      else prenderTab(e, ref.current)
    }
    document.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', esc)
      const antes = quemAbriu.current
      if (antes instanceof HTMLElement && document.contains(antes)) antes.focus()
    }
  }, [aberta, aoFechar])
  useEffect(() => {
    const g = ref.current
    if (aberta && g) {
      g.scrollTop = 0
      g.focus()
    }
  }, [aberta, chave])
  if (!aberta) return null
  return (
    <>
      <div className={s.fundo} onClick={aoFechar} aria-hidden="true" />
      <aside ref={ref} className={s.gaveta} tabIndex={-1} aria-label={rotulo} role="dialog" aria-modal="true">
        {children}
      </aside>
    </>
  )
}
