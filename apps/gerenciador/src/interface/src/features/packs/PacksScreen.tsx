import { useMemo } from 'react'
import type { Pack } from '../../../../shared/catalog'
import { Got, Tag, VerdictTag } from '../../components/Badges'
import { Bar } from '../../components/Blocks'
import { Button, linkButtonClass } from '../../components/Button'
import { Chip, Chips } from '../../components/Chip'
import { ExternalLink } from '../../components/ExternalLink'
import { Minis } from '../../components/Minis'
import { isAdvanced, securityLevel } from '../../lib/catalog'
import { cx } from '../../lib/format'
import { installedIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { AdvancedPackNotice } from '../advanced/AdvancedNotice'
import { TopBar } from '../shell/TopBar'
import s from './Packs.module.css'

export function PacksTop() {
  const { t } = useI18n()
  const total = useUi((st) => st.catalog.pacotes.length)
  return <TopBar title={t('nav.packs')} sub={t('packs.sub', total)} />
}

function PackCard({ p, have }: { p: Pack; have: Set<string> }) {
  const { t, tx, ptx, lab } = useI18n()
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
      <h3>{ptx(p, 'name')}</h3>
      {p.pitch && <p className={s.pitch}>{ptx(p, 'pitch')}</p>}
      <p className={s.goal}>{ptx(p, 'goal')}</p>
      {mods.some((id) => securityLevel(byId[id]) === 'risco') && <VerdictTag as="p" kind="no" label={t('seg.packRisk')} />}
      <AdvancedPackNotice pack={p} items={mods.map((id) => byId[id]!)} />
      <Minis items={mods.map((id) => ({ key: id, label: tx(byId[id], 'name'), done: have.has(id) }))} onPick={a.openItem} />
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

function ProCard() {
  const { t } = useI18n()
  const pro = useUi((st) => st.feed.pro)
  if (!pro?.proUrl) return null
  return (
    <article className={cx(s.pack, s.pro)}>
      <Tag>Pro</Tag>
      <h3>{pro.nome || 'Specialist Agent Pro'}</h3>
      <p className={s.pitch}>{t('pro.pitch')}</p>
      <p className={s.goal}>{t('pro.goal')}</p>
      <div className={s.foot}>
        {pro.proPreco && <span className={s.progress}>{pro.proPreco}</span>}
        <ExternalLink href={pro.proUrl} className={linkButtonClass('pri')}>
          {t('pro.btn')}
        </ExternalLink>
      </div>
    </article>
  )
}

export function PacksBody() {
  const { t, lab } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const entries = useUi((st) => st.scan.entries)
  const tema = useUi((st) => st.filters.packs.tema)
  const have = useMemo(() => installedIds(entries), [entries])
  const all = catalog.pacotes
  const count = (x: string) => all.filter((p) => p.tema === x).length
  const temas = Object.keys(catalog.temas || {}).filter(count)
  return (
    <>
      <Chips>
        <Chip pressed={tema === 'all'} count={all.length} onClick={() => a.setFilter('packs', { tema: 'all' })}>
          {t('f.all')}
        </Chip>
        {temas.map((x) => (
          <Chip key={x} pressed={tema === x} count={count(x)} onClick={() => a.setFilter('packs', { tema: x })}>
            {lab('temas', x)}
          </Chip>
        ))}
      </Chips>
      <div className={s.packs}>
        {all
          .filter((p) => tema === 'all' || p.tema === tema)
          .map((p) => (
            <PackCard key={p.id} p={p} have={have} />
          ))}
        <ProCard />
      </div>
    </>
  )
}
