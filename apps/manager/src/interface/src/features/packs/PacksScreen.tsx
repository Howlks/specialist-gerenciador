import { useMemo } from 'react'
import type { Pack } from '../../../../shared/catalog'
import { Got, Tag, VerdictTag } from '../../components/Badges'
import { Bar } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Chip, Chips } from '../../components/Chip'
import { Minis } from '../../components/Minis'
import { isAdvanced, securityLevel } from '../../lib/catalog'
import { installedIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { AdvancedPackNotice } from '../advanced/AdvancedNotice'
import { packVideos } from '@specialist-agent/core/media'
import { Preview, Videos } from '../media/Media'
import m from '../media/Media.module.css'
import { TopBar } from '../shell/TopBar'
import s from './Packs.module.css'

export function PacksTop() {
  const { t } = useI18n()
  const total = useUi((st) => st.catalog.pacotes.length)
  return <TopBar title={t('nav.packs')} sub={t('packs.sub', total)} />
}

function PackCard({ p, have }: { p: Pack; have: Set<string> }) {
  const { t, tx, ptx, lab, lang } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const mods = p.mods.filter((id) => byId[id])
  const got = mods.filter((id) => have.has(id))
  const miss = mods.filter((id) => !have.has(id))
  const pct = Math.round((got.length / Math.max(1, mods.length)) * 100)
  return (
    <article className={s.pack}>
      <div className={s.row}>
        <Tag>{lab('temas', p.tema)}</Tag>
        {isAdvanced(p) || mods.some((id) => isAdvanced(byId[id])) ? <Tag tone="risk">{t('adv.tag')}</Tag> : null}
      </div>
      <h2>{ptx(p, 'name')}</h2>
      {p.pitch && <p className={s.pitch}>{ptx(p, 'pitch')}</p>}
      <p className={s.goal}>{ptx(p, 'goal')}</p>
      {mods.some((id) => securityLevel(byId[id]) === 'risco') && <VerdictTag as="p" kind="no" label={t('seg.packRisk')} />}
      <AdvancedPackNotice pack={p} items={mods.map((id) => byId[id]!)} />
      <Minis items={mods.map((id) => ({ key: id, label: tx(byId[id], 'name'), done: have.has(id) }))} onPick={a.openItem} />
      <details className={m.more}>
        <summary>{t('pv.more')}</summary>
        <div className={m.moreBody}>
          <Preview preview={p.previa} summary={t('pv.emptyPack', mods.length, mods.map((id) => tx(byId[id], 'name')).join(', '), ptx(p, 'goal'))} />
          <Videos videos={packVideos(p, mods.map((id) => byId[id]!), lang)} />
        </div>
      </details>
      <Bar percent={pct} />
      <div className={s.foot}>
        <span className={s.progress}>{t('pack.progress', got.length, mods.length)}</span>
        {miss.length ? (
          <Button variant="pri" small onClick={() => void a.openPlan(miss, 'app')}>
            {got.length ? t('a.completeN', miss.length) : t('a.installPack')}
          </Button>
        ) : (
          <Got>{t('pack.done')}</Got>
        )}
      </div>
    </article>
  )
}

export function PacksBody() {
  const { t, lab } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const entries = useUi((st) => st.scan.entries)
  const theme = useUi((st) => st.filters.packs.theme)
  const have = useMemo(() => installedIds(entries), [entries])
  const all = catalog.pacotes
  const count = (x: string) => all.filter((p) => p.tema === x).length
  const themes = Object.keys(catalog.temas || {}).filter(count)
  return (
    <>
      <Chips>
        <Chip pressed={theme === 'all'} count={all.length} onClick={() => a.setFilter('packs', { theme: 'all' })}>
          {t('f.all')}
        </Chip>
        {themes.map((x) => (
          <Chip key={x} pressed={theme === x} count={count(x)} onClick={() => a.setFilter('packs', { theme: x })}>
            {lab('temas', x)}
          </Chip>
        ))}
      </Chips>
      <div className={s.packs}>
        {all
          .filter((p) => theme === 'all' || p.tema === theme)
          .map((p) => (
            <PackCard key={p.id} p={p} have={have} />
          ))}
      </div>
    </>
  )
}
