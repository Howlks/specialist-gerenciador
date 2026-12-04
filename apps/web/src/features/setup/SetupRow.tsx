'use client'
// A My setup row: name, where it comes from, whether it runs on the PC, marks and "Mais detalhes".
import { itemById, type Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { CloseButton } from '@/components/CloseButton'
import { useDrawer } from '../drawer/DrawerProvider'
import { howToUse } from '../installer/common'
import { ItemMarks, MarksNote } from '../installed/ItemMarks'
import { useInstalled } from '../installed/useInstalled'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { tutorialLink } from './youtube'
import { videoPlatform, videosToShow } from '@specialist-agent/core/media'
import { useSetupActions } from './useSetup'
import s from './SetupRow.module.css'

function MoreDetails({ item }: { item: Item }) {
  const T = useT()
  const { os, pc } = useAppState()
  const { openItem } = useDrawer()
  const powers = T.powers(item)
  const usage = howToUse(item, os === 'mac' ? 'mac' : 'win', { T, brand: pc.brand })
  const note = T.tx(item, 'note')
  const tutorial = tutorialLink(videosToShow(item.videos, T.lang).find((v) => videoPlatform(v.url) === 'youtube')?.url, item.name)
  return (
    <details className={s.mais}>
      <summary>{T.t('set.detMore')}</summary>
      <div className={s.maisCorpo}>
        <div>
          <span className="lbl">{T.t('set.detPowers')}</span>
          {powers.length ? (
            <ul className={s.poderes}>
              {powers.map((x) => <li key={x}>{x}</li>)}
            </ul>
          ) : (
            <p>{T.tx(item, 'what')}</p>
          )}
        </div>
        {powers.length > 0 && <p className="note">{T.tx(item, 'what')}</p>}
        {usage && (
          <div>
            <span className="lbl">{T.t('set.detHow')}</span>
            <p>{usage}</p>
          </div>
        )}
        {note && (
          <div>
            <span className="lbl">{T.t('set.detNote')}</span>
            <p className="note">{note}</p>
          </div>
        )}
        <div className="row-btns">
          <Button size="sm" icon="play" href={tutorial.url} external>
            {T.t(tutorial.hasVideo ? 'set.detVideo' : 'set.detSearch')}
          </Button>
          <Button size="sm" onClick={() => openItem(item.id)}>
            {T.t('set.detAll')}
          </Button>
        </div>
      </div>
    </details>
  )
}

export function SetupRow({ item, pulledBy }: { item: Item; pulledBy?: string }) {
  const T = useT()
  const { incl } = useAppState()
  const { openItem } = useDrawer()
  const { toggle } = useSetupActions()
  const installed = useInstalled()(item.id)
  const v = useVerdict()(item)
  const parent = pulledBy ? itemById(pulledBy) : undefined
  return (
    <div className={s.linha}>
      <div className={s.corpo}>
        <button type="button" className={s.nome} onClick={() => openItem(item.id)}>
          {T.name(item)}
        </button>
        <small>
          {T.kindL(item.kind)} · {item.repo}
          {parent && <> · <span className={s.dep}>{T.t('set.depOf', { x: T.name(parent) })}</span></>}
        </small>
        <VerdictRow k={v.k} text={v.t} hint={v.d} />
        <ItemMarks id={item.id} semSetup after={installed && !incl ? <MarksNote>{T.t('set.skippedShort')}</MarksNote> : undefined} />
        <MoreDetails item={item} />
      </div>
      {!parent && <CloseButton small label={T.t('card.unplugAria', { x: T.name(item) })} onClick={() => toggle(item.id)} />}
    </div>
  )
}
