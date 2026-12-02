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
  const { abrirItem } = useDrawer()
  const powers = T.poderes(item)
  const usage = howToUse(item, os === 'mac' ? 'mac' : 'win', { T, marca: pc.brand })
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
          <Button tamanho="sm" icone="play" href={tutorial.url} externo>
            {T.t(tutorial.temVideo ? 'set.detVideo' : 'set.detSearch')}
          </Button>
          <Button tamanho="sm" onClick={() => abrirItem(item.id)}>
            {T.t('set.detAll')}
          </Button>
        </div>
      </div>
    </details>
  )
}

export function SetupRow({ item, puxadoPor }: { item: Item; puxadoPor?: string }) {
  const T = useT()
  const { incl } = useAppState()
  const { abrirItem } = useDrawer()
  const { alternar } = useSetupActions()
  const installed = useInstalled()(item.id)
  const v = useVerdict()(item)
  const parent = puxadoPor ? itemById(puxadoPor) : undefined
  return (
    <div className={s.linha}>
      <div className={s.corpo}>
        <button type="button" className={s.nome} onClick={() => abrirItem(item.id)}>
          {T.nome(item)}
        </button>
        <small>
          {T.kindL(item.kind)} · {item.repo}
          {parent && <> · <span className={s.dep}>{T.t('set.depOf', { x: T.nome(parent) })}</span></>}
        </small>
        <VerdictRow k={v.k} texto={v.t} dica={v.d} />
        <ItemMarks id={item.id} semSetup depois={installed && !incl ? <MarksNote>{T.t('set.skippedShort')}</MarksNote> : undefined} />
        <MoreDetails item={item} />
      </div>
      {!parent && <CloseButton pequeno rotulo={T.t('card.unplugAria', { x: T.nome(item) })} aoClicar={() => alternar(item.id)} />}
    </div>
  )
}
