'use client'
// The page of one official pack, /packs/<id> (site/pack-page.md): the header, then the tabs Instalar, Modo, Segurança,
// Aprender, Comunidade and Ajuda, each only with content. The open tab lives in ?tab=. The install data and actions come from the
// pack card's pieces; the item drawer opens over the page, so the tab and panel ids carry their own prefix (pk-).
import Link from '@/components/SiteLink'
import { useEffect, useState, type CSSProperties } from 'react'
import { itemColor, packById, type Item, type Pack } from '@/lib/catalog'
import { packRoute } from '@/lib/seo'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { Tabs } from '@/components/Tabs'
import { packVideos } from '@specialist-agent/core/media'
import { AdvancedPackNotice } from '../advanced/AdvancedNotice'
import { CommunityGrid } from '../community/Community'
import { COMMUNITY_PACKS } from '../community/data'
import { SubmitButton } from '../community/SubmitButton'
import { useDrawer } from '../drawer/DrawerProvider'
import { PackExample } from '../examples/PackExample'
import { useInstalled } from '../installed/useInstalled'
import { Preview } from '../media/Preview'
import { Videos } from '../media/VideoCard'
import { VerdictRow } from '../my-pc/VerdictRow'
import { ProfileCard } from '../profiles/ProfileCard'
import { profileOfTheme, type ShowcaseProfile } from '../profiles/data'
import { RelatedToPack } from '../recommended/Related'
import { ReportProblem } from '../share/ReportProblem'
import { WithShare } from '../share/ShareMenu'
import { findingCounts, labelOf, notRead, securityDate, securityLevel, shortCommit, type FindingLevel } from '../security/security'
import { InstallWithAI } from '../app/InstallWithAI'
import { PackActions, PackCover, PackOneClick, PackRisk, PackTags, usePackState } from './PackCard'
import { ReferenceSource } from './ReferenceSource'
import { COURSES, PACK_TABS, communityVariations, packCourses, packTabs, tabFromUrl, writeTabUrl, type PackCourse, type PackTab } from './pack-tabs'
import s from './PackPage.module.css'

const TAB_PREFIX = 'pk-tab-'
const PANEL = 'pk-panel'
const FINDING_LEVELS: readonly FindingLevel[] = ['risk', 'warning', 'info']

function InstallPanel({ pack, state }: { pack: Pack; state: ReturnType<typeof usePackState> }) {
  const T = useT()
  const { setup } = useAppState()
  const installed = useInstalled()
  const { openItem } = useDrawer()
  const { items, k } = state
  return (
    <>
      <section className={s.block} aria-labelledby="pk-items">
        <h2 id="pk-items" className="h4">
          {T.t('pp.itemsH')}
        </h2>
        <ul className={s.items}>
          {items.map((m) => {
            const inst = !!installed(m.id)
            const sel = setup.includes(m.id)
            return (
              <li key={m.id} className={inst ? s.inst : sel ? s.sel : undefined} style={{ '--c': itemColor(m) } as CSSProperties}>
                {inst ? <Icon name="check" /> : <i aria-hidden="true" />}
                <button type="button" className="link" onClick={() => openItem(m.id)}>
                  {T.name(m)}
                </button>
                {inst ? <span className="sr"> ({T.t('mk.inst')})</span> : sel ? <span className="sr"> ({T.t('mk.sel')})</span> : null}
                <span className={s.meta}>
                  {T.kindL(m.kind)} · {T.lvlL(m.lvl)}
                </span>
              </li>
            )
          })}
        </ul>
      </section>
      <VerdictRow k={k} text={T.t(`pk.${k}`)} />
      <PackExample packId={pack.id} />
      <AdvancedPackNotice pack={pack} items={items} />
      <PackRisk risk={state.risk} />
      {/* Without a preview, nothing: the items above already say what the pack brings (site/preview-and-videos.md R8). */}
      <Preview preview={pack.preview} id="pk-preview" level={2} />
      <PackActions pack={pack} state={state} />
      <InstallWithAI items={items} level={2} manager={<PackOneClick pack={pack} state={state} />} />
      <RelatedToPack pack={pack} items={items} />
    </>
  )
}

/** One line of the "Segurança" tab (R3); exported for the tests, which render it with a fixed `security`. */
export function SecurityLine({ item }: { item: Item }) {
  const T = useT()
  const { openItem } = useDrawer()
  const unread = notRead(item)
  const k = securityLevel(item)
  const d = securityDate(item, T)
  const v = shortCommit(item)
  const counts = findingCounts(item)
  const shown = FINDING_LEVELS.filter((l) => counts[l] > 0)
  // The label of the drawer (security-phase-2 R13): none for risk, which the seal says, nor for "Não lido".
  const label = unread ? null : labelOf(item)
  return (
    <li>
      <button type="button" className={s.line} onClick={() => openItem(item.id)}>
        <span className={s.lineName}>{T.name(item)}</span>
        {unread || !k ? (
          <span className={`${s.seal} ${s.unread}`}>{T.t('pp.notRead')}</span>
        ) : (
          <span className={[s.seal, k !== 'ok' && s[k]].filter(Boolean).join(' ')}>
            <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />
            {T.t(`security.b.${k}`)}
          </span>
        )}
        <span className={s.lineMeta}>
          {label && label !== 'risk' && (
            <span className={s.lineLabel} data-label={label} title={T.t(`security.labelTip.${label}` as 'security.labelTip.pinned')}>
              {T.t(`security.label.${label}` as 'security.label.pinned')}
            </span>
          )}
          {unread ? T.t('pp.notReadNote') : d ? (v ? T.t('security.whenV', { d, v }) : T.t('security.when', { d })) : null}
          {!unread && (
            <span className={s.counts}>{shown.length ? shown.map((l) => `${T.t(`security.nv.${l}`)}: ${counts[l]}`).join(' · ') : T.t('pp.noFindings')}</span>
          )}
        </span>
      </button>
    </li>
  )
}

function SecurityPanel({ items }: { items: readonly Item[] }) {
  const T = useT()
  return (
    <>
      <p className="note">{T.t('pp.secIntro')}</p>
      <ul className={s.lines}>
        {items.map((m) => (
          <SecurityLine key={m.id} item={m} />
        ))}
      </ul>
    </>
  )
}

function courseText(c: PackCourse, field: 'title' | 'subtitle' | 'level', en: boolean): string {
  return (en && c.en?.[field]) || c[field]
}

function LearnPanel({ videos, courses }: { videos: ReturnType<typeof packVideos>; courses: readonly PackCourse[] }) {
  const T = useT()
  return (
    <>
      <Videos videos={videos} id="pk-videos" level={2} />
      {courses.length > 0 && (
        <section className={s.block} aria-labelledby="pk-courses">
          <h2 id="pk-courses" className="h4">
            {T.t('pp.coursesH')}
          </h2>
          <ul className={s.courses}>
            {courses.map((c) => (
              <li key={c.id}>
                <b>{courseText(c, 'title', T.en)}</b>
                {courseText(c, 'subtitle', T.en) && <span className="note">{courseText(c, 'subtitle', T.en)}</span>}
                {courseText(c, 'level', T.en) && <span className={s.meta}>{courseText(c, 'level', T.en)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function CommunityPanel({ pack }: { pack: Pack }) {
  const T = useT()
  const list = communityVariations(pack, COMMUNITY_PACKS)
  return (
    <section className={s.block} aria-labelledby="pk-community">
      <h2 id="pk-community" className="h4">
        {T.t('pp.commH')}
      </h2>
      <p className="note">{T.t('pp.commIntro')}</p>
      <CommunityGrid packs={list} />
      <div className="row-btns">
        <SubmitButton />
        <span className="note">{T.t('comm.sendNote')}</span>
      </div>
    </section>
  )
}

/** "Modo": the curated profile of the pack's theme, with the profile page's card (R13). */
function ModePanel({ profile }: { profile: ShowcaseProfile }) {
  const T = useT()
  const task = T.t(`pf.task.${profile.task}`)
  return (
    <section className={s.block} aria-labelledby="pk-mode">
      <h2 id="pk-mode" className="h4">
        {T.t('pp.modeH')}
      </h2>
      <p className="note">{T.t('pp.modeIntro', { x: task })}</p>
      <ProfileCard profile={profile} level={3} />
      <p className="note">
        <Link className="link" href={`/profiles?task=${profile.task}`}>
          {T.t('pp.modeAll', { x: task })}
        </Link>
      </p>
    </section>
  )
}

function HelpPanel({ url }: { url: string }) {
  const T = useT()
  return (
    <>
      <p>{T.t('pp.helpText')}</p>
      <p>
        <a className={s.help} href={url} target="_blank" rel="noopener noreferrer">
          {T.t('pp.helpLink')}
          <Icon name="ext" />
        </a>
      </p>
    </>
  )
}

/** `courses` defaults to the public `catalog/courses.json`; the tests pass their own list. */
export function PackPage({ id, courses = COURSES }: { id: string; courses?: readonly PackCourse[] }) {
  const pack = packById(id)
  return pack ? <PackView pack={pack} allCourses={courses} /> : null
}

function PackView({ pack, allCourses }: { pack: Pack; allCourses: readonly PackCourse[] }) {
  const T = useT()
  const { help } = useConfig()
  const state = usePackState(pack)
  const videos = packVideos(pack, state.items, T.lang)
  const courses = packCourses(pack.id, allCourses)
  const profile = profileOfTheme(pack.theme)
  const tabs = packTabs({ videos: videos.length, courses: courses.length, helpUrl: help.url, community: communityVariations(pack, COMMUNITY_PACKS).length, mode: !!profile })
  const [picked, setPicked] = useState<PackTab>('install')
  // The tab from the address, after the page opens (the static HTML always shows "Instalar").
  useEffect(() => {
    setPicked(tabFromUrl(location.search, PACK_TABS))
  }, [])
  const tab = tabs.includes(picked) ? picked : 'install'
  const pick = (t: PackTab) => {
    setPicked(t)
    writeTabUrl(t)
  }
  const phrase = T.tx(pack, 'pitch')
  const name = T.tx(pack, 'name')
  return (
    <article className={`screen ${s.page}`}>
      <WithShare path={packRoute(pack.id)} name={name}>
        <nav className={s.trail} aria-label={T.t('ip.trail')}>
          <Link href="/packs">{T.t('nav.packs')}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{name}</span>
        </nav>
      </WithShare>
      <header className={s.head}>
        <PackCover pack={pack} className={s.cover} first sizes="(max-width: 900px) 94vw, 880px" />
        <PackTags pack={pack} items={state.items} className={s.tags} />
        <h1>{name}</h1>
        {phrase && <p className={s.tagline}>{phrase}</p>}
        <p className="note">{T.tx(pack, 'goal')}</p>
        {pack.added && <p className="note">{T.t('catalog.since', { date: T.data(pack.added) })}</p>}
        <ReferenceSource pack={pack} />
        <Tabs
          label={T.t('pp.tabs')}
          tabs={tabs.map((t) => ({ id: t, label: T.t(`pp.t.${t}`) }))}
          active={tab}
          onPick={pick}
          idPrefix={TAB_PREFIX}
          panelId={PANEL}
          className={s.tabs}
        />
      </header>
      <div id={PANEL} role="tabpanel" aria-labelledby={`${TAB_PREFIX}${tab}`} tabIndex={0} className={s.panel} key={tab}>
        {tab === 'mode' && profile ? (
          <ModePanel profile={profile} />
        ) : tab === 'security' ? (
          <SecurityPanel items={state.items} />
        ) : tab === 'learn' ? (
          <LearnPanel videos={videos} courses={courses} />
        ) : tab === 'community' ? (
          <CommunityPanel pack={pack} />
        ) : tab === 'help' ? (
          <HelpPanel url={help.url} />
        ) : (
          <InstallPanel pack={pack} state={state} />
        )}
      </div>
      <ReportProblem kind="pack" path={packRoute(pack.id)} name={pack.name} />
    </article>
  )
}
