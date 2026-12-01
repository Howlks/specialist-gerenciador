'use client'
// "Já tenho": marking by hand what is already installed (the manager on the computer shows the full list).
import { itemPorId, type Item } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import s from './JaTenho.module.css'

export function JaTenho({ item }: { item: Item }) {
  const T = useT()
  const avisar = useToast()
  const { have } = useEstado()
  const tem = have.includes(item.id)
  const alternar = () => {
    const m = itemPorId(item.id)
    if (!m) return
    mudarEstado((e) => ({ ...e, have: tem ? e.have.filter((x) => x !== item.id) : [...e.have, item.id] }))
    avisar(T.t(tem ? 'toast.haveOff' : 'toast.haveOn', { x: T.nome(m) }))
  }
  return (
    <div className={[s.caixa, tem && s.sim].filter(Boolean).join(' ')}>
      <div>
        <b>{T.t(tem ? 'have.yes' : 'have.q')}</b>
        <span className="note">{T.t('have.note')}</span>
      </div>
      <Botao tamanho="sm" icone={tem ? 'check' : 'have'} aria-pressed={tem} onClick={alternar}>
        {T.t('have.btn')}
      </Botao>
    </div>
  )
}
