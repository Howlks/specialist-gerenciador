'use client'
// "Ache o seu pack" in the home page hero: the user says what they want to do and the result opens in a window.
import { useState } from 'react'
import { itemById, packById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { useToast } from '@/components/Toast'
import { useDrawer } from '../drawer/DrawerProvider'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { PackCard } from '../packs/PackCard'
import { SecuritySeal } from '../security/SecuritySeal'
import { useSetupActions } from '../setup/useSetup'
import { findPack, type FindResult } from './find'
import s from './FindBox.module.css'

const IDEAS = ['assist.ideaS1', 'assist.ideaS2', 'assist.ideaS3', 'assist.ideaS4'] as const

function Result({ r, fechar }: { r: FindResult; fechar: () => void }) {
  const T = useT()
  const verdictOf = useVerdict()
  const { abrirItem } = useDrawer()
  const { adicionar } = useSetupActions()
  const pack = r.pack ? packById(r.pack) : undefined
  const items = r.ids.flatMap((id) => itemById(id) ?? [])
  return (
    <div className={s.resultado}>
      {pack && (
        <>
          <span className="lbl">{T.t('assist.packH')}</span>
          <PackCard pack={pack} />
        </>
      )}
      {items.length > 0 && (
        <>
          <span className="lbl">{T.t(pack ? 'assist.alsoH' : 'assist.itemsH')}</span>
          <ul className={s.escolhas}>
            {items.map((m) => {
              const v = verdictOf(m)
              return (
                <li key={m.id}>
                  <button type="button" className={s.nome} onClick={() => (fechar(), abrirItem(m.id))}>
                    {T.nome(m)}
                  </button>
                  <span className="note">{T.tx(m, 'sub')}</span>
                  <div className={s.estado}>
                    <VerdictRow k={v.k} texto={v.t} dica={v.d} />
                    <SecuritySeal item={m} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="row-btns">
            <Button variante={pack ? undefined : 'pri'} icone="plug" onClick={() => (fechar(), adicionar(r.ids, T.t('toast.setupPick')))}>
              {T.tn('assist.plugN', items.length)}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

export function FindBox() {
  const T = useT()
  const notify = useToast()
  const verdictOf = useVerdict()
  const [goal, setGoal] = useState('')
  const [finding, setFinding] = useState<(FindResult & { objetivo: string }) | null>(null)
  const [nothing, setNothing] = useState(false)
  const [open, setOpen] = useState(false)
  const search = (text: string) => {
    const t = text.trim()
    if (t.length < 3) return notify(T.t('assist.short'))
    const r = findPack(t, T, (m) => verdictOf(m).k)
    if (!r.pack && !r.ids.length) {
      setFinding(null)
      return setNothing(true)
    }
    setNothing(false)
    setFinding({ ...r, objetivo: t })
    setOpen(true)
  }
  return (
    <div className={s.box}>
      <label className={s.label} htmlFor="goal">
        <Icon nome="search" />
        {T.t('assist.heroLabel')}
      </label>
      <form className={s.linha} onSubmit={(e) => (e.preventDefault(), search(goal))}>
        <input id="goal" type="text" autoComplete="off" placeholder={T.t('assist.phShort')} value={goal} onChange={(e) => setGoal(e.target.value)} />
        <Button type="submit" variante="pri">
          {T.t('assist.btn')}
        </Button>
      </form>
      <div className={s.ideias}>
        <span className="note">{T.t('assist.try')}</span>
        {IDEAS.map((k) => (
          <button key={k} type="button" className={s.ideia} onClick={() => (setGoal(T.t(k)), search(T.t(k)))}>
            {T.t(k)}
          </button>
        ))}
      </div>
      <p className={`note ${s.pe}`}>{T.t('assist.noteShort')}</p>
      <div aria-live="polite">
        {nothing && <Notice>{T.t('assist.none')}</Notice>}
        {finding && !open && (
          <button type="button" className={`link ${s.denovo}`} onClick={() => setOpen(true)}>
            <Icon nome="spark" />
            {T.t('assist.again')}
          </button>
        )}
      </div>
      <Dialog aberto={open && !!finding} aoFechar={() => setOpen(false)} titulo={T.t('assist.resH')} largo>
        <p className={`note ${s.pedido}`}>{T.t('assist.for', { x: finding?.objetivo || '' })}</p>
        {finding && <Result r={finding} fechar={() => setOpen(false)} />}
      </Dialog>
    </div>
  )
}
