import { useMemo, useState } from 'react'
import type { Pack } from '../../../../shared/catalog'
import { Got, PrivateTag, Tag, VerdictTag } from '../../components/Badges'
import { Bar, Empty } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Chip, Chips } from '../../components/Chip'
import { Minis } from '../../components/Minis'
import { isAdvanced, isBlocked, packCoverSrc, securityLevel } from '../../lib/catalog'
import { installedIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { AdvancedPackNotice } from '../advanced/AdvancedNotice'
import { packVideos } from '@specialist-agent/core/media'
import { referenceOfPack } from '@specialist-agent/core/reference-setup'
import { Preview, Videos } from '../media/Media'
import m from '../media/Media.module.css'
import { DestinationNote } from '../plan/Destination'
import { TopBar } from '../shell/TopBar'
import s from './Packs.module.css'

export function PacksTop() {
  const { t } = useI18n()
  const total = useUi((st) => st.catalog.packs.length)
  return <TopBar title={t('nav.packs')} sub={t('packs.sub', total)} />
}

/**
 * The cover, from the site, above the theme (R18): empty `alt` (the name is in the title), the 1200 by 630 size so the card
 * does not jump, loaded only near the screen, no referrer. Without network or with a broken file it leaves the card.
 */
function PackCover({ p }: { p: Pack }) {
  const [failed, setFailed] = useState(false)
  const src = packCoverSrc(p)
  if (!src || failed) return null
  return <img className={s.cover} src={src} alt="" width={1200} height={630} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

/**
 * The reference setup block (core/reference-setups.md R9, R10): curation's summary, the source as a plain link that the
 * browser opens in a new tab only on the click (no request to the agent, nothing fetched from the source), the day it was
 * checked, what the catalog lacks, the fixed note and, after 180 days, the stale warning. `today` is for the tests.
 */
export function ReferenceSource({ p, today = new Date() }: { p: Pack; today?: Date }) {
  const { t, lang, fmtDay } = useI18n()
  const ref = referenceOfPack(p, lang, today)
  if (!ref) return null
  return (
    <section className={s.reference} data-reference="" aria-label={t('ref.tag')}>
      {ref.summary && <p className={s.summary}>{ref.summary}</p>}
      <p>
        {t('ref.source')}{' '}
        <a href={ref.url} target="_blank" rel="noopener noreferrer" title={t('ref.newTab')}>
          {ref.author}, {ref.title ?? ref.host}
        </a>
      </p>
      <p>{t('ref.checked', fmtDay(ref.checked))}</p>
      {ref.missing.length > 0 && <p>{t('ref.missing', ref.missing.join(', '))}</p>}
      {ref.stale && (
        <p className={s.stale} data-stale="">
          {t('ref.stale')}
        </p>
      )}
      <p className={s.note}>{t('ref.note')}</p>
    </section>
  )
}

function PackCard({ p, have }: { p: Pack; have: Set<string> }) {
  const { t, tx, ptx, lab, lang } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const mods = p.mods.filter((id) => byId[id])
  const got = mods.filter((id) => have.has(id))
  const missing = mods.filter((id) => !have.has(id))
  // An item curation blocked stays out of the pack's install (security-phase-2 R13): the button installs the rest.
  const blocked = missing.filter((id) => isBlocked(byId[id]))
  const miss = missing.filter((id) => !isBlocked(byId[id]))
  const pct = Math.round((got.length / Math.max(1, mods.length)) * 100)
  // The visible text, and for the screen reader the same text with the pack's name (R5).
  const action = got.length || blocked.length ? t('a.completeN', miss.length) : t('a.installPack')
  return (
    <article className={s.pack}>
      <PackCover p={p} />
      <div className={s.row}>
        <Tag>{p.source ? t('ref.tag') : lab('themes', p.theme)}</Tag>
        <PrivateTag of={p} />
        {isAdvanced(p) || mods.some((id) => isAdvanced(byId[id])) ? <Tag tone="risk">{t('adv.tag')}</Tag> : null}
      </div>
      <h2>{ptx(p, 'name')}</h2>
      {p.pitch && <p className={s.pitch}>{ptx(p, 'pitch')}</p>}
      <p className={s.goal}>{ptx(p, 'goal')}</p>
      <ReferenceSource p={p} />
      {mods.some((id) => securityLevel(byId[id]) === 'risk') && <VerdictTag as="p" kind="no" label={t('security.packRisk')} />}
      <AdvancedPackNotice pack={p} items={mods.map((id) => byId[id]!)} />
      <Minis items={mods.map((id) => ({ key: id, label: tx(byId[id], 'name'), done: have.has(id) }))} doneLabel={t('got')} onPick={a.openItem} />
      <details className={m.more}>
        <summary>{t('pv.more')}</summary>
        <div className={m.moreBody}>
          <Preview preview={p.preview} summary={t('pv.emptyPack', mods.length, mods.map((id) => tx(byId[id], 'name')).join(', '), ptx(p, 'goal'))} />
          <Videos videos={packVideos(p, mods.map((id) => byId[id]!), lang)} />
        </div>
      </details>
      <Bar percent={pct} />
      <div className={s.foot}>
        <span className={s.progress}>{t('pack.progress', got.length, mods.length)}</span>
        {miss.length ? (
          <Button variant="pri" small aria-label={t('a.named', action, ptx(p, 'name'))} onClick={() => void a.openPlan(miss, 'app')}>
            {action}
          </Button>
        ) : blocked.length ? (
          <Button variant="pri" small disabled>
            {t('a.installPack')}
          </Button>
        ) : (
          <Got>{t('pack.done')}</Got>
        )}
      </div>
      {blocked.length > 0 && (
        <p className={s.goal} data-blocked="">
          {t('security.packBlocked', blocked.map((id) => tx(byId[id], 'name')).join(', '))}
        </p>
      )}
    </article>
  )
}

export function PacksBody() {
  const { t, lab } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const entries = useUi((st) => st.scan.entries)
  const destination = useUi((st) => st.destination)
  const stored = useUi((st) => st.filters.packs.theme)
  const have = useMemo(() => installedIds(entries, destination), [entries, destination])
  const all = catalog.packs
  const count = (x: string) => all.filter((p) => p.theme === x).length
  const themes = Object.keys(catalog.themes || {}).filter(count)
  // A stored theme with no pack left (the catalog changed) counts as "todos": never an empty list with no chip pressed (R2).
  const theme = themes.includes(stored) ? stored : 'all'
  const list = all.filter((p) => theme === 'all' || p.theme === theme)
  if (!all.length) return <Empty title={t('packs.none')} />
  return (
    <>
      <DestinationNote />
      <Chips label={t('f.byTheme')}>
        <Chip pressed={theme === 'all'} count={all.length} onClick={() => a.setFilter('packs', { theme: 'all' })}>
          {t('f.all')}
        </Chip>
        {themes.map((x) => (
          <Chip key={x} pressed={theme === x} count={count(x)} onClick={() => a.setFilter('packs', { theme: x })}>
            {lab('themes', x)}
          </Chip>
        ))}
      </Chips>
      <div className={s.packs}>
        {list.map((p) => (
          <PackCard key={p.id} p={p} have={have} />
        ))}
      </div>
    </>
  )
}
