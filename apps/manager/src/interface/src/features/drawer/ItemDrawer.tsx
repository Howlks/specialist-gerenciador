// Details drawer of an installed thing (key) or of a catalog item (id), organized like the site's drawer
// (drawer-and-media.md R22 to R26): a fixed header and the tabs "Visão geral", "Instalar", "Vídeos", "Segurança" and
// "Detalhes". A tab with nothing to show does not exist; by key with a catalog item, each tab shows the installed part
// first and then the catalog part.
import { useEffect, useState } from 'react'
import { videosToShow } from '@specialist-agent/core/media'
import type { CatalogItem } from '../../../../shared/catalog'
import { type Entry, type Lang, type ScanState, canAnalyze } from '../../../../shared/types'
import { Kind, PrivateTag, Stars, Tag } from '../../components/Badges'
import { BlockedNote, BlockedTag } from '../../components/Blocked'
import { Drawer } from '../../components/Drawer'
import { Tabs, type TabItem } from '../../components/Tabs'
import type { TextKey } from '../../i18n'
import { isAdvancedItem, securityLevel } from '../../lib/catalog'
import { installedIds, isInAi, nameOf, policyIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { AddressDrawer, EntryAnalysis } from '../analysis/Analysis'
import { Videos } from '../media/Media'
import { CatalogFacts, CatalogInstall, CatalogOverview } from './CatalogDetails'
import { EntryFacts, EntryInstall, EntryOverview, hasEntryInstallPart } from './EntryDetails'
import { SecuritySection } from './SecuritySection'
import { PolicyNote, PolicyTag } from '../team/Policy'

export type DrawerTab = 'overview' | 'install' | 'videos' | 'security' | 'details'

const PANEL = 'dr-panel'
const TAB_PREFIX = 'dr-tab-'

/**
 * The tabs of what is open, in the site's order (R23). "Vídeos" only with a video R17 keeps, "Segurança" only with the
 * section R12 shows or, outside the catalog, with something to analyze here (analyze-in-the-window.md R3), "Instalar" only
 * with something to do (R26). `judged` has the analysis to show: the item, or the one only a newer app installs
 * (core/catalog-validate-download.md R26).
 */
export function drawerTabs(o: { entry: Entry | null; item: CatalogItem | null; judged?: CatalogItem | null; lang: Lang; scan: Pick<ScanState, 'previous' | 'statuses'> }): { id: DrawerTab; count?: number }[] {
  const { entry: e, item: m, judged = m } = o
  const videos = m ? videosToShow(m.videos, o.lang).length : 0
  const tabs: { id: DrawerTab; count?: number }[] = [{ id: 'overview' }]
  if (m || (e && hasEntryInstallPart(e, o.scan))) tabs.push({ id: 'install' })
  if (videos) tabs.push({ id: 'videos', count: videos })
  if (judged ? judged.security && securityLevel(judged) : e && canAnalyze(e)) tabs.push({ id: 'security' })
  tabs.push({ id: 'details' })
  return tabs
}

const TAB_LABEL: Record<DrawerTab, TextKey> = { overview: 'dr.tab.overview', install: 'dr.tab.install', videos: 'dr.tab.videos', security: 'dr.tab.security', details: 'dr.tab.details' }

function Panel({ tab, entry: e, item: m, judged, name, installed, manageEntry }: { tab: DrawerTab; entry: Entry | null; item: CatalogItem | null; judged: CatalogItem | null; name: string; installed: boolean; manageEntry: Entry | null }) {
  const manageKey = manageEntry?.key || null
  const { lang } = useI18n()
  if (tab === 'install')
    return (
      <>
        {e && <EntryInstall entry={e} />}
        {m && <CatalogInstall item={m} installed={installed} manageKey={manageKey} />}
      </>
    )
  if (tab === 'videos') return m ? <Videos videos={videosToShow(m.videos, lang)} /> : null
  if (tab === 'security') return judged ? <SecuritySection item={judged} installed={e || manageEntry} /> : e && <EntryAnalysis entry={e} name={name} />
  if (tab === 'details')
    return (
      <>
        {e && <EntryFacts entry={e} />}
        {m && <CatalogFacts item={m} />}
      </>
    )
  return (
    <>
      {e && <EntryOverview entry={e} hasItem={!!m} />}
      {e && <BlockedNote ids={policyIds(e)} />}
      {(e || m) && <PolicyNote ids={e ? policyIds(e) : [m!.id]} />}
      {m && <CatalogOverview item={m} measured={e ? e.measured : manageEntry?.measured} />}
    </>
  )
}

export function ItemDrawer() {
  const target = useUi((s) => s.drawer)
  if (!target) return null
  if ('analyze' in target) return <AddressDrawer />
  // The tab state lives in a child keyed by what is open: closing unmounts it, so every opening (the same thing again
  // or another key or id) starts on "Visão geral" (R24).
  const targetKey = 'key' in target ? 'key:' + target.key : 'id:' + target.id
  return <OpenDrawer key={targetKey} target={target} />
}

/** The entry that was opened: turning it on or off changes its key, and another one may take the old key, so the mark decides. */
export function openedEntry(entries: readonly Entry[], target: { key: string; mark?: string }): Entry | null {
  const byKey = entries.find((x) => x.key === target.key)
  if (!target.mark || byKey?.mark === target.mark) return byKey ?? null
  return entries.find((x) => x.mark === target.mark) ?? null
}

function OpenDrawer({ target }: { target: { key: string; mark?: string } | { id: string } }) {
  const i18n = useI18n()
  const { t, tx, lab, fmtNum, lang } = i18n
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const byId = useUi((s) => s.byId)
  const catalog = useUi((s) => s.catalog)
  const destination = useUi((s) => s.destination)
  const [picked, setPicked] = useState<DrawerTab>('overview')
  const entries = scan.entries
  const e = 'key' in target ? openedEntry(entries, target) : null
  const m = byId['id' in target ? target.id : e?.itemId || ''] || null
  // What was open left the list: closed for good, so it does not open again by itself later.
  const left = !e && !m
  const close = a.closeDrawer
  useEffect(() => {
    if (left) close()
  }, [left, close])
  if (!e && !m) return null
  const judged = m ?? (e?.newer ? catalog.newer?.find((x) => x.id === e.itemId) : null) ?? null
  const name = e ? nameOf(e, entries, byId, i18n) : tx(m, 'name')
  const kind = e ? e.kind : m!.kind
  const installed = !!m && installedIds(entries, destination).has(m.id)
  // Opened by id on an installed item: the installed entry gives the "Gerenciar" key and its measurement (connector-tools.md R7).
  // The one in the AI the window installs into comes first (manage-cursor-and-codex.md R17).
  const same = !e && m ? entries.filter((x) => x.itemId === m.id) : []
  const manageEntry = same.find((x) => isInAi(x, destination)) || same[0] || null
  const tabs: TabItem<DrawerTab>[] = drawerTabs({ entry: e, item: m, judged, lang, scan }).map((x) => ({ ...x, label: t(TAB_LABEL[x.id]) }))
  const tab = tabs.some((x) => x.id === picked) ? picked : 'overview'
  return (
    <Drawer
      title={name}
      closeLabel={t('a.close')}
      onClose={a.closeDrawer}
      tags={
        <>
          <Kind kind={kind} label={kind === 'folder' ? t('k.folder') : lab('kinds', kind)} />
          {m?.official ? <Tag tone="official">{t('official')}</Tag> : null}
          <PrivateTag of={m} />
          <BlockedTag ids={e ? policyIds(e) : [m!.id]} />
          <PolicyTag ids={e ? policyIds(e) : [m!.id]} />
          {isAdvancedItem(m, catalog.packs) ? <Tag tone="risk">{t('adv.tag')}</Tag> : null}
          {e?.enabled === false && <Tag tone="off">{t('off')}</Tag>}
          {m && <Stars count={m.gh?.stars || 0} text={fmtNum(m.gh?.stars)} />}
        </>
      }
      nav={<Tabs label={t('dr.tabs')} tabs={tabs} active={tab} onPick={setPicked} idPrefix={TAB_PREFIX} panelId={PANEL} />}
      bodyProps={{ id: PANEL, role: 'tabpanel', 'aria-labelledby': TAB_PREFIX + tab, tabIndex: 0 }}
      scrollKey={tab}
    >
      <Panel tab={tab} entry={e} item={m} judged={judged} name={name} installed={installed} manageEntry={manageEntry} />
    </Drawer>
  )
}
