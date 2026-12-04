'use client'
// The drawer with everything about an item: what it does, whether it runs on the PC, security, GitHub signals, spec sheet and script.
import type { CSSProperties } from 'react'
import { itemById, type Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { CloseButton } from '@/components/CloseButton'
import { Drawer } from '@/components/Drawer'
import { useHasApp } from '../app/useHasApp'
import { AppLinks } from '../app/AppLinks'
import { AdvancedNotice } from '../advanced/AdvancedNotice'
import { Cables } from '../catalog/Cables'
import { ItemTags } from '../catalog/ItemCard'
import { ItemMarks } from '../installed/ItemMarks'
import { useWindows } from '../windows/WindowsProvider'
import { VERDICT_COLOR } from '../my-pc/verdict'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySection } from '../security/SecuritySection'
import { SecuritySeal } from '../security/SecuritySeal'
import { useSetupActions } from '../setup/useSetup'
import { videosToShow } from '@specialist-agent/core/media'
import { Videos } from '../media/VideoCard'
import { Preview } from '../media/Preview'
import { Affiliates } from './Affiliates'
import { Comments } from './Comments'
import { Trust } from './Trust'
import { ItemFacts } from './ItemFacts'
import { AlreadyHave } from './AlreadyHave'
import { ScriptItem } from './ScriptItem'
import { useDrawer } from './DrawerProvider'
import s from './ItemDrawer.module.css'

function Content({ item, onClose }: { item: Item; onClose: () => void }) {
  const T = useT()
  const { setup } = useAppState()
  const { open } = useWindows()
  const { toggle } = useSetupActions()
  const hasApp = useHasApp()
  const v = useVerdict()(item)
  const on = setup.includes(item.id)
  const powers = T.powers(item)
  return (
    <>
      <div className={s.cab}>
        <div>
          <div className={s.tags}>
            <ItemTags item={item} />
            <SecuritySeal item={item} />
          </div>
          <h2>{T.name(item)}</h2>
          <a className={s.repo} href={`https://github.com/${item.repo}`} target="_blank" rel="noopener">
            github.com/{item.repo}
          </a>
        </div>
        <CloseButton onClick={onClose} label={T.t('ui.close')} />
      </div>
      <span className={s.ribbon}>{T.tx(item, 'sub')}</span>
      <p>{T.tx(item, 'what')}</p>
      {powers.length > 0 && (
        <ul className={s.powers}>
          {powers.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      <Preview preview={item.previa} id={`preview-${item.id}`} summary={T.t('pv.emptyItem', { kind: T.kindL(item.kind), what: T.tx(item, 'what') })} />
      <Videos videos={videosToShow(item.videos, T.lang)} id={`videos-${item.id}`} />
      <AdvancedNotice item={item} />
      <Cables env={item.env} />
      <ItemMarks id={item.id} />
      <div className={s.box} style={{ '--vc': VERDICT_COLOR[v.k] } as CSSProperties}>
        <b>{v.t}</b>
        <span>{v.d}</span>
        {(item.env.includes('app') || item.req.from) && (
          <button type="button" className="link" onClick={() => open('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      <Affiliates item={item} v={v} />
      <div className="row-btns">
        <Button variant="pri" icon={on ? 'check' : 'plug'} onClick={() => toggle(item.id)}>
          {T.t(on ? 'dr.plugged' : 'dr.plug')}
        </Button>
        <Button icon="ext" href={`https://github.com/${item.repo}`} external>
          {T.t('dr.github')}
        </Button>
      </div>
      {hasApp && <AppLinks ids={[item.id]} ask remove={[item.id]} />}
      <AlreadyHave item={item} />
      <SecuritySection item={item} />
      <Trust item={item} />
      <ItemFacts item={item} />
      <ScriptItem item={item} />
      <Comments item={item} />
    </>
  )
}

export function ItemDrawer() {
  const T = useT()
  const { itemId, closeItem } = useDrawer()
  const item = itemId ? itemById(itemId) : undefined
  return (
    <Drawer open={!!item} onClose={closeItem} label={T.t('dr.aria')} contentKey={itemId || ''}>
      {item && <Content item={item} onClose={closeItem} />}
    </Drawer>
  )
}
