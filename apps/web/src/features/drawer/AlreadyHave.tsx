'use client'
// "Já tenho": marking by hand what is already installed (the manager on the computer shows the full list).
import { itemById, type Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import s from './AlreadyHave.module.css'

export function AlreadyHave({ item }: { item: Item }) {
  const T = useT()
  const notify = useToast()
  const { have } = useAppState()
  const has = have.includes(item.id)
  const toggle = () => {
    const m = itemById(item.id)
    if (!m) return
    changeState((e) => ({ ...e, have: has ? e.have.filter((x) => x !== item.id) : [...e.have, item.id] }))
    notify(T.t(has ? 'toast.haveOff' : 'toast.haveOn', { x: T.nome(m) }))
  }
  return (
    <div className={[s.caixa, has && s.sim].filter(Boolean).join(' ')}>
      <div>
        <b>{T.t(has ? 'have.yes' : 'have.q')}</b>
        <span className="note">{T.t('have.note')}</span>
      </div>
      <Button tamanho="sm" icone={has ? 'check' : 'have'} aria-pressed={has} onClick={toggle}>
        {T.t('have.btn')}
      </Button>
    </div>
  )
}
