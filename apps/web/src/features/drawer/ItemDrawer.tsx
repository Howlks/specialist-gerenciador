'use client'
// The drawer with everything about an item. A fixed header (icon, name, owner, kind, seal and "Plugar") and tabs:
// overview, install, videos (only with videos), security and details. A tab, a section or a block with nothing to show
// does not exist: no empty placeholder.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { advancedItem, itemById, type Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { Button } from '@/components/Button'
import { CloseButton } from '@/components/CloseButton'
import { Drawer } from '@/components/Drawer'
import { Icon, type IconName } from '@/components/Icon'
import { Tag } from '@/components/Tag'
import { Tabs } from '@/components/Tabs'
import { videosToShow } from '@specialist-agent/core/media'
import { useHasApp } from '../app/useHasApp'
import { AppLinks } from '../app/AppLinks'
import { AdvancedNotice } from '../advanced/AdvancedNotice'
import { Cables } from '../catalog/Cables'
import { ItemMarks } from '../installed/ItemMarks'
import { useWindows } from '../windows/WindowsProvider'
import { VERDICT_COLOR } from '../my-pc/verdict'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySection } from '../security/SecuritySection'
import { SecuritySeal } from '../security/SecuritySeal'
import { useSetupActions } from '../setup/useSetup'
import { Videos } from '../media/VideoCard'
import { Preview } from '../media/Preview'
import { Affiliates } from './Affiliates'
import { Comments } from './Comments'
import { Trust } from './Trust'
import { HowToUse, ItemFacts } from './ItemFacts'
import { AlreadyHave } from './AlreadyHave'
import { ScriptItem } from './ScriptItem'
import { useDrawer } from './DrawerProvider'
import s from './ItemDrawer.module.css'

export type DrawerTab = 'overview' | 'install' | 'videos' | 'security' | 'details'

const PANEL = 'dr-panel'
const TAB_PREFIX = 'dr-tab-'

/** A drawing for each kind of item, for the header tile. */
const KIND_ICON: Record<string, IconName> = { plugin: 'plug', skill: 'bulb', mcp: 'link', cli: 'terminal', app: 'app', lib: 'chip', mod: 'spark' }

/** The tabs this item has, in order. "Vídeos" only exists with a video that can be shown. */
export function drawerTabs(item: Item, T: Translator): { id: DrawerTab; label: ReactNode }[] {
  const videos = videosToShow(item.videos, T.lang).length
  const tabs: { id: DrawerTab; label: ReactNode }[] = [
    { id: 'overview', label: T.t('dr.tab.overview') },
    { id: 'install', label: T.t('dr.tab.install') },
  ]
  if (videos)
    tabs.push({
      id: 'videos',
      label: (
        <>
          {T.t('dr.tab.videos')}
          <span className={s.count}>{videos}</span>
        </>
      ),
    })
  tabs.push({ id: 'security', label: T.t('dr.tab.security') }, { id: 'details', label: T.t('dr.tab.details') })
  return tabs
}

function Header({ item, onClose }: { item: Item; onClose: () => void }) {
  const T = useT()
  const { setup } = useAppState()
  const { toggle } = useSetupActions()
  const on = setup.includes(item.id)
  const [owner, ...rest] = item.repo.split('/')
  return (
    <>
      <div className={s.top}>
        <span className={s.icon} aria-hidden="true">
          <Icon name={KIND_ICON[item.kind] || 'spark'} />
        </span>
        <div className={s.id}>
          <h2 className={s.name}>{T.name(item)}</h2>
          <a className={s.repo} href={`https://github.com/${item.repo}`} target="_blank" rel="noopener" aria-label={T.t('dr.repoAria', { x: item.repo })}>
            <Icon name="github" />
            <span className={s.owner}>{owner}</span>
            <span className={s.slash}>/</span>
            <span className={s.repoName}>{rest.join('/')}</span>
          </a>
        </div>
        <CloseButton onClick={onClose} label={T.t('ui.close')} />
      </div>
      <div className={s.bar}>
        <div className={s.tags}>
          <Tag>{T.kindL(item.kind)}</Tag>
          <SecuritySeal item={item} />
          {/* A risk marker, not decoration: the full warning opens the overview. */}
          {advancedItem(item) && <Tag kind="advanced">{T.t('adv.tag')}</Tag>}
        </div>
        <Button className={s.plug} variant={on ? undefined : 'pri'} icon={on ? 'check' : 'plug'} aria-pressed={on} onClick={() => toggle(item.id)}>
          {T.t(on ? 'dr.plugged' : 'dr.plug')}
        </Button>
      </div>
    </>
  )
}

function Overview({ item }: { item: Item }) {
  const T = useT()
  const { open } = useWindows()
  const v = useVerdict()(item)
  const powers = T.powers(item)
  const sub = T.tx(item, 'sub')
  return (
    <>
      <div className={s.intro}>
        {sub && <p className={s.lead}>{sub}</p>}
        <p className={s.what}>{T.tx(item, 'what')}</p>
      </div>
      {powers.length > 0 && (
        <ul className={s.powers} aria-label={T.t('dr.powers')}>
          {powers.map((x) => (
            <li key={x}>
              <Icon name="check" />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      )}
      <AdvancedNotice item={item} />
      <dl className={s.fit}>
        <div>
          <dt>{T.t('dr.worksWith')}</dt>
          <dd>
            <Cables env={item.env} />
          </dd>
        </div>
        <div className={s.verdict} style={{ '--vc': VERDICT_COLOR[v.k] } as CSSProperties}>
          <dt>{T.t('dr.onYourPc')}</dt>
          <dd>
            <b>
              <i aria-hidden="true" />
              {v.t}
            </b>
            <span>{v.d}</span>
            {(item.env.includes('app') || item.req.from) && (
              <button type="button" className="link" onClick={() => open('pc')}>
                {T.t('pcs.adjust')}
              </button>
            )}
          </dd>
        </div>
        <div>
          <dt>{T.t('dr.onGithub')}</dt>
          <dd className={s.github}>
            <Icon name="star" />
            {T.t('dr.ghLine', { s: T.num(item.gh.estrelas), u: T.rel(item.gh.push) })}
          </dd>
        </div>
      </dl>
      <Affiliates item={item} v={v} />
      <Preview preview={item.previa} id={`preview-${item.id}`} headingClass={s.h} />
    </>
  )
}

function Install({ item }: { item: Item }) {
  const hasApp = useHasApp()
  return (
    <>
      <ItemMarks id={item.id} semSetup />
      {hasApp && (
        <div className={s.oneClick}>
          <AppLinks ids={[item.id]} ask remove={[item.id]} />
        </div>
      )}
      <ScriptItem item={item} />
      <HowToUse item={item} className={s.block} />
      <AlreadyHave item={item} />
    </>
  )
}

function Panel({ item, tab }: { item: Item; tab: DrawerTab }) {
  const T = useT()
  if (tab === 'install') return <Install item={item} />
  if (tab === 'videos') return <Videos videos={videosToShow(item.videos, T.lang)} id={`videos-${item.id}`} heading={false} />
  if (tab === 'security')
    return (
      <>
        <SecuritySection item={item} />
        <Trust item={item} />
      </>
    )
  if (tab === 'details')
    return (
      <>
        <ItemFacts item={item} />
        <Comments item={item} />
      </>
    )
  return <Overview item={item} />
}

export function ItemDrawer() {
  const T = useT()
  const { itemId, closeItem } = useDrawer()
  const item = itemId ? itemById(itemId) : undefined
  // The tab belongs to the item: another item opens on the overview.
  const [picked, setPicked] = useState<{ id: string; tab: DrawerTab }>({ id: '', tab: 'overview' })
  const tabs = item ? drawerTabs(item, T) : []
  const wanted = item && picked.id === item.id ? picked.tab : 'overview'
  const tab = tabs.some((t) => t.id === wanted) ? wanted : 'overview'
  return (
    <Drawer
      open={!!item}
      onClose={closeItem}
      label={item ? `${T.t('dr.aria')}: ${T.name(item)}` : T.t('dr.aria')}
      contentKey={itemId || ''}
      scrollKey={tab}
      header={
        item && (
          <>
            <Header item={item} onClose={closeItem} />
            <Tabs label={T.t('dr.tabs')} tabs={tabs} active={tab} onPick={(t) => setPicked({ id: item.id, tab: t })} idPrefix={TAB_PREFIX} panelId={PANEL} className={s.tabs} />
          </>
        )
      }
    >
      {item && (
        <div id={PANEL} role="tabpanel" aria-labelledby={`${TAB_PREFIX}${tab}`} tabIndex={0} className={s.panel} key={`${item.id}:${tab}`}>
          <Panel item={item} tab={tab} />
        </div>
      )}
    </Drawer>
  )
}
