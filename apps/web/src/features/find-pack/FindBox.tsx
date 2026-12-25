'use client'
// "Ache o seu pack" in the home page packs section: the user says what they want to do and the result opens in a window.
// It is word matching in the browser (the core's findPack): no AI, and the text goes nowhere. The line under the field says so.
import Link from '@/components/SiteLink'
import { useState } from 'react'
import { profileTaskOfTheme } from '@specialist-agent/core/profile-showcase'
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

function Result({ r, onClose }: { r: FindResult; onClose: () => void }) {
  const T = useT()
  const verdictOf = useVerdict()
  const { openItem } = useDrawer()
  const { add } = useSetupActions()
  const pack = r.pack ? packById(r.pack) : undefined
  const task = profileTaskOfTheme(pack?.theme)
  const items = r.ids.flatMap((id) => itemById(id) ?? [])
  return (
    <div className={s.result}>
      {pack && (
        <>
          <span className="lbl">{T.t('assist.packH')}</span>
          <PackCard pack={pack} />
          {/* A design, media or games pack also points to the profiles of its task (site/profile-showcase.md R19). */}
          {task && (
            <Link className="link" href={`/profiles?task=${task}`} onClick={onClose}>
              {T.t('pf.see', { x: T.t(`pf.task.${task}`).toLowerCase() })}
            </Link>
          )}
        </>
      )}
      {items.length > 0 && (
        <>
          <span className="lbl">{T.t(pack ? 'assist.alsoH' : 'assist.itemsH')}</span>
          <ul className={s.choices}>
            {items.map((m) => {
              const v = verdictOf(m)
              return (
                <li key={m.id}>
                  <button type="button" className={s.name} onClick={() => (onClose(), openItem(m.id))}>
                    {T.name(m)}
                  </button>
                  <span className="note">{T.tx(m, 'sub')}</span>
                  <div className={s.status}>
                    <VerdictRow k={v.k} text={v.t} hint={v.d} />
                    <SecuritySeal item={m} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="row-btns">
            <Button variant={pack ? undefined : 'pri'} icon="plug" onClick={() => (onClose(), add(r.ids, T.t('toast.setupPick')))}>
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
  const [finding, setFinding] = useState<(FindResult & { goal: string }) | null>(null)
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
    setFinding({ ...r, goal: t })
    setOpen(true)
  }
  return (
    <div className={s.box}>
      <label className={s.label} htmlFor="goal">
        <Icon name="search" />
        {T.t('assist.heroLabel')}
      </label>
      <form className={s.row} onSubmit={(e) => (e.preventDefault(), search(goal))}>
        <input id="goal" type="text" autoComplete="off" placeholder={T.t('assist.phShort')} value={goal} aria-describedby="goalHow" onChange={(e) => setGoal(e.target.value)} />
        <Button type="submit" variant="pri">
          {T.t('assist.btn')}
        </Button>
      </form>
      <p id="goalHow" className={`note ${s.pe}`}>
        {T.t('assist.how')}
      </p>
      <div className={s.ideas}>
        <span className="note">{T.t('assist.try')}</span>
        {IDEAS.map((k) => (
          <button key={k} type="button" className={s.idea} onClick={() => (setGoal(T.t(k)), search(T.t(k)))}>
            {T.t(k)}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {nothing && <Notice>{T.t('assist.none')}</Notice>}
        {finding && !open && (
          <button type="button" className={`link ${s.again}`} onClick={() => setOpen(true)}>
            <Icon name="spark" />
            {T.t('assist.again')}
          </button>
        )}
      </div>
      <Dialog open={open && !!finding} onClose={() => setOpen(false)} title={T.t('assist.resH')} wide>
        <p className={`note ${s.request}`}>{T.t('assist.for', { x: finding?.goal || '' })}</p>
        {finding && <Result r={finding} onClose={() => setOpen(false)} />}
      </Dialog>
    </div>
  )
}
