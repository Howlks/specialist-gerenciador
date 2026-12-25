'use client'
// The drawer with everything about an item. A fixed header (icon, name, owner, kind, seal and "Adicionar ao setup") and tabs:
// overview, install, videos (only with videos), security and details (with the community tips). A tab, a section or a block with nothing to show
// does not exist: no empty placeholder. The item page (/items/<id>) shows the same header, tabs and panel.
import Link from '@/components/SiteLink'
import { useId, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { advancedItem, itemById, PACKS, type Item } from '@/lib/catalog'
import { itemRoute, packRoute } from '@/lib/seo'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { Button } from '@/components/Button'
import { CloseButton } from '@/components/CloseButton'
import { Drawer } from '@/components/Drawer'
import { Icon, KIND_ICON } from '@/components/Icon'
import { Tag } from '@/components/Tag'
import { Tabs } from '@/components/Tabs'
import { AI_KINDS } from '@specialist-agent/core/ai-recipe'
import { reviewedClaim } from '@specialist-agent/core/claim'
import { videosToShow } from '@specialist-agent/core/media'
import { useHasApp } from '../app/useHasApp'
import { AppLinks } from '../app/AppLinks'
import { InstallWithAI } from '../app/InstallWithAI'
import { AdvancedNotice } from '../advanced/AdvancedNotice'
import { Cables } from '../catalog/Cables'
import { ItemMarks } from '../installed/ItemMarks'
import { useWindows } from '../windows/WindowsProvider'
import { VERDICT_COLOR } from '../my-pc/verdict'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySection } from '../security/SecuritySection'
import { SecuritySeal } from '../security/SecuritySeal'
import { BlockedReason } from '../security/BlockedReason'
import { blockedReason, isBlocked } from '../security/security'
import { useSetupActions } from '../setup/useSetup'
import { Videos } from '../media/VideoCard'
import { Preview } from '../media/Preview'
import { Score } from '../media/Score'
import { RelatedToItem } from '../recommended/Related'
import { Comments } from './Comments'
import { CommunityTips } from './CommunityTips'
import { SocialLinks } from './SocialLinks'
import { ConnectorTools } from './ConnectorTools'
import { ItemGuide } from './ItemGuide'
import { Trust } from './Trust'
import { HowToUse, ItemFacts } from './ItemFacts'
import { AlreadyHave } from './AlreadyHave'
import { ScriptItem } from './ScriptItem'
import { useDrawer } from './DrawerProvider'
import { DRAWER_SCOPE, PanelScopeProvider, usePanelScope, type PanelScope } from './panel-scope'
import s from './ItemDrawer.module.css'

export type DrawerTab = 'overview' | 'install' | 'videos' | 'security' | 'details'

const PANEL = 'dr-panel'
const TAB_PREFIX = 'dr-tab-'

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

/** A left click with no modifier key: the link opens in this tab. */
const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

/**
 * The header of an item. In the drawer (with `onClose`): the name as an h2, the link to the item page and the close
 * button. On the item page (without it): the name as the page's h1, with no close button and no link to itself.
 * `onInstall` opens the install tab; without it (that tab is the one open) there is no "Instalar" button.
 */
export function ItemHeader({ item, onClose, onInstall }: { item: Item; onClose?: () => void; onInstall?: () => void }) {
  const T = useT()
  const { setup } = useAppState()
  const { toggle } = useSetupActions()
  const on = setup.includes(item.id)
  // Curation blocked it (security-phase-2 R13): it cannot go in; one already in the setup can still come out.
  const blocked = isBlocked(item)
  const reasonId = useId()
  const [owner, ...rest] = item.repo.split('/')
  const Title = onClose ? 'h2' : 'h1'
  return (
    <>
      <div className={s.top}>
        <span className={s.icon} aria-hidden="true">
          <Icon name={KIND_ICON[item.kind] || 'spark'} />
        </span>
        <div className={s.id}>
          <Title className={s.name}>{T.name(item)}</Title>
          <a className={s.repo} href={`https://github.com/${item.repo}`} target="_blank" rel="noopener" aria-label={T.t('dr.repoAria', { x: item.repo })}>
            <Icon name="github" />
            <span className={s.owner}>{owner}</span>
            <span className={s.slash}>/</span>
            <span className={s.repoName}>{rest.join('/')}</span>
          </a>
          <AuthorMark item={item} />
          {onClose && (
            // A plain click closes the drawer first, so the page opens without the drawer over it. A click that opens a
            // new tab or window (Ctrl, Cmd, Shift, Alt or another button) leaves this drawer open.
            <Link className={s.pageLink} href={itemRoute(item.id)} onClick={(e) => plainClick(e) && onClose()} aria-label={T.t('dr.pageAria', { x: T.name(item) })}>
              {T.t('dr.page')}
              <Icon name="chevron" />
            </Link>
          )}
        </div>
        {onClose && <CloseButton onClick={onClose} label={T.t('ui.close')} />}
      </div>
      <div className={s.bar}>
        <div className={s.tags}>
          <Tag>{T.kindL(item.kind)}</Tag>
          <SecuritySeal item={item} />
          {/* A risk marker, not decoration: the full warning opens the overview. */}
          {advancedItem(item) && <Tag kind="advanced">{T.t('adv.tag')}</Tag>}
        </div>
        <div className={s.go}>
          {onInstall && !blocked && (
            <Button variant="pri" icon="dl" aria-label={T.t('dr.installAria', { x: T.name(item) })} onClick={onInstall}>
              {T.t('dr.tab.install')}
            </Button>
          )}
          <Button
            variant={on || (onInstall && !blocked) ? undefined : 'pri'}
            icon={on ? 'check' : 'plug'}
            aria-pressed={on}
            disabled={blocked && !on}
            aria-describedby={blocked ? reasonId : undefined}
            onClick={() => toggle(item.id)}
          >
            {T.t(on ? 'dr.plugged' : 'dr.plug')}
          </Button>
        </div>
      </div>
      {blocked && <BlockedReason item={item} id={reasonId} />}
    </>
  )
}

/** "O autor revisou" with the login, only after curation merged a change the author proposed (author-claim R7). */
function AuthorMark({ item }: { item: Item }) {
  const T = useT()
  const claim = reviewedClaim(item)
  if (!claim) return null
  return (
    <p className={s.claim}>
      <Icon name="check" />
      <span>{T.t('dr.claim')}</span>
      <a href={`https://github.com/${claim.login}`} target="_blank" rel="noopener" aria-label={T.t('dr.claimAria', { x: `@${claim.login}` })}>
        @{claim.login}
      </a>
    </p>
  )
}

function Overview({ item }: { item: Item }) {
  const T = useT()
  const { open } = useWindows()
  const v = useVerdict()(item)
  const powers = T.powers(item)
  const sub = T.tx(item, 'sub')
  const { id, level } = usePanelScope()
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
      <ItemGuide item={item} />
      <ConnectorTools item={item} />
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
            {T.t('dr.ghLine', { s: T.num(item.gh.stars), u: T.rel(item.gh.push) })}
          </dd>
        </div>
        <InPacks item={item} />
      </dl>
      <RelatedToItem item={item} v={v} />
      <Preview preview={item.preview} id={id(`preview-${item.id}`)} level={level} headingClass={s.h} />
      <Score item={item} id={id(`score-${item.id}`)} level={level} headingClass={s.h} />
    </>
  )
}

/** The packs that bring this item, each a link to its page. No row when no pack has it. */
export function packsWith(id: string) {
  return PACKS.filter((p) => p.mods.includes(id))
}

function InPacks({ item }: { item: Item }) {
  const T = useT()
  const packs = packsWith(item.id)
  if (!packs.length) return null
  return (
    <div>
      <dt>{T.t('dr.inPacks')}</dt>
      <dd>
        <ul className={s.inPacks}>
          {packs.map((p) => (
            <li key={p.id}>
              <Link href={packRoute(p.id)}>{T.tx(p, 'name') || p.name}</Link>
            </li>
          ))}
        </ul>
      </dd>
    </div>
  )
}

function Install({ item }: { item: Item }) {
  const T = useT()
  const hasApp = useHasApp()
  const { level } = usePanelScope()
  const { ia } = useAppState()
  return (
    <>
      <ItemMarks id={item.id} semSetup />
      <InstallWithAI
        items={[item]}
        level={level}
        manager={
          hasApp && (
            <div className={s.oneClick}>
              <AppLinks ids={[item.id]} ask remove={[item.id]} blocked={blockedReason(item, T)} />
            </div>
          )
        }
      />
      {/* The script of a skill, plugin, mod or connector installs in Claude Code: it does not show under another AI. */}
      {(!ia || ia === 'gerenciador' || ia === 'claude' || !AI_KINDS.includes(item.kind)) && <ScriptItem item={item} />}
      <HowToUse item={item} className={s.block} />
      <AlreadyHave item={item} />
    </>
  )
}

function PanelContent({ item, tab }: { item: Item; tab: DrawerTab }) {
  const T = useT()
  const { id } = usePanelScope()
  if (tab === 'install') return <Install item={item} />
  if (tab === 'videos') return <Videos videos={videosToShow(item.videos, T.lang)} id={id(`videos-${item.id}`)} heading={false} />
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
        <SocialLinks item={item} />
        <CommunityTips item={item} />
        <Comments item={item} />
      </>
    )
  return <Overview item={item} />
}

/** The tab to show: the wanted one when the item has it (videos depend on the language), otherwise the overview. */
export const shownTab = (tabs: readonly { id: DrawerTab }[], wanted: DrawerTab): DrawerTab => (tabs.some((t) => t.id === wanted) ? wanted : 'overview')

/**
 * What the header's "Instalar" does: opens the install tab and puts the focus on it, since the button leaves the
 * screen. Undefined with that tab open.
 */
export const installAction = (tab: DrawerTab, onPick: (t: DrawerTab) => void, idPrefix: string) =>
  tab === 'install'
    ? undefined
    : () => {
        onPick('install')
        document.getElementById(`${idPrefix}install`)?.focus()
      }

interface TabIds {
  /** Element id of each tab: `${idPrefix}${tab}`. */
  idPrefix: string
  panelId: string
}

/** The item's tab list (drawer and item page). */
export function ItemTabs({ item, tab, onPick, idPrefix, panelId }: { item: Item; tab: DrawerTab; onPick: (t: DrawerTab) => void } & TabIds) {
  const T = useT()
  return <Tabs label={T.t('dr.tabs')} tabs={drawerTabs(item, T)} active={tab} onPick={onPick} idPrefix={idPrefix} panelId={panelId} className={s.tabs} />
}

/**
 * The selected tab's panel (drawer and item page); a new item or tab mounts it again. `scope` gives the ids inside the
 * panel their prefix and the section headings their level (`panel-scope.ts`).
 */
export function ItemPanel({ item, tab, idPrefix, panelId, scope = DRAWER_SCOPE }: { item: Item; tab: DrawerTab; scope?: PanelScope } & TabIds) {
  return (
    <div id={panelId} role="tabpanel" aria-labelledby={`${idPrefix}${tab}`} tabIndex={0} className={s.panel} key={`${item.id}:${tab}`}>
      <PanelScopeProvider value={scope}>
        <PanelContent item={item} tab={tab} />
      </PanelScopeProvider>
    </div>
  )
}

export function ItemDrawer() {
  const T = useT()
  const { itemId, closeItem } = useDrawer()
  const item = itemId ? itemById(itemId) : undefined
  // The tab belongs to the item: another item opens on the overview.
  const [picked, setPicked] = useState<{ id: string; tab: DrawerTab }>({ id: '', tab: 'overview' })
  const wanted = item && picked.id === item.id ? picked.tab : 'overview'
  const tab = item ? shownTab(drawerTabs(item, T), wanted) : 'overview'
  const pick = (t: DrawerTab) => item && setPicked({ id: item.id, tab: t })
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
            <ItemHeader item={item} onClose={closeItem} onInstall={installAction(tab, pick, TAB_PREFIX)} />
            <ItemTabs item={item} tab={tab} onPick={pick} idPrefix={TAB_PREFIX} panelId={PANEL} />
          </>
        )
      }
    >
      {item && <ItemPanel item={item} tab={tab} idPrefix={TAB_PREFIX} panelId={PANEL} />}
    </Drawer>
  )
}
