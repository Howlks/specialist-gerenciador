// "Da comunidade" and "Em alta esta semana" above the Discover list (community.md R5 to R9). Everything comes from the
// agent: the packs from /community.json, the weekly gain from the catalog. No avatar and no request to GitHub (R12).
import { useMemo, type ReactNode } from 'react'
import { readCommunityFeed, type CommunityFeedPack } from '@specialist-agent/core/community'
import { emptyFilter, filterEntries, type Entry, type FilterContext } from '@specialist-agent/core/filters'
import type { CatalogItem } from '../../../../shared/catalog'
import { Got, Kind, Tag, VerdictTag } from '../../components/Badges'
import { Bar } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { ItemCard } from '../../components/ItemCard'
import { SecurityBadge } from '../../components/SecurityBadge'
import { blockedReason, isAdvanced, isAdvancedItem, isBlocked, securityLevel } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Community.module.css'

/** At most this many packs and trending items (R5, R8). */
export const COMMUNITY_MAX = 6

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className={s.section} aria-labelledby={id}>
      <h2 id={id} className={s.title}>
        {title}
      </h2>
      <p className={s.sub}>{sub}</p>
      {children}
    </section>
  )
}

function PackCard({ p, have }: { p: CommunityFeedPack; have: Set<string> }) {
  const { t, tx } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const packs = useUi((st) => st.catalog.packs)
  const items = p.items.map((id) => byId[id]).filter((m): m is CatalogItem => !!m)
  const missing = items.filter((m) => !have.has(m.id))
  // Curation blocked it (security-phase-2 R13): it stays out of the install, and the card says so.
  const blocked = missing.filter((m) => isBlocked(m))
  const miss = missing.filter((m) => !isBlocked(m)).map((m) => m.id)
  const got = items.length - missing.length
  return (
    <article className={s.pack} aria-label={p.title}>
      <div className={s.row}>
        {p.author.login && <span className={s.author}>{t('comm.by', p.author.login)}</span>}
        {items.some((m) => isAdvanced(m) || isAdvancedItem(m, packs)) ? <Tag tone="risk">{t('adv.tag')}</Tag> : null}
      </div>
      <h3 className={s.packTitle}>{p.title}</h3>
      {items.some((m) => securityLevel(m) === 'risco') && <VerdictTag as="p" kind="no" label={t('security.packRisk')} />}
      <ul className={s.items}>
        {items.map((m) => (
          <li key={m.id}>
            <button type="button" className={s.item} onClick={() => a.openItem(m.id)}>
              {have.has(m.id) ? <Icon name="check" /> : <Kind kind={m.kind} label="" />}
              {tx(m, 'name')}
            </button>
            <SecurityBadge item={m} />
          </li>
        ))}
      </ul>
      {blocked.length ? <p className={s.sub}>{t('security.packBlocked', blocked.map((m) => tx(m, 'name')).join(', '))}</p> : null}
      <Bar percent={Math.round((got / Math.max(1, items.length)) * 100)} />
      <div className={s.foot}>
        <span className={s.progress}>{t('pack.progress', got, items.length)}</span>
        <ExternalLink href={p.url} className={s.link}>
          <Icon name="gh" />
          {t('comm.github')}
        </ExternalLink>
        {miss.length ? (
          <Button variant="pri" small onClick={() => void a.openPlan(miss, 'app')}>
            {t('a.completeN', miss.length)}
          </Button>
        ) : blocked.length ? null : (
          <Got>{t('pack.done')}</Got>
        )}
      </div>
    </article>
  )
}

/** The community packs with the window's own catalog check: unknown ids dropped, a pack left empty hidden (R5). */
export function useCommunityPacks(): CommunityFeedPack[] {
  const community = useUi((st) => st.community)
  const byId = useUi((st) => st.byId)
  return useMemo(() => (readCommunityFeed(community, (id) => !!byId[id])?.packs || []).slice(0, COMMUNITY_MAX), [community, byId])
}

export function CommunityPacks({ have }: { have: Set<string> }) {
  const { t } = useI18n()
  const packs = useCommunityPacks()
  if (!packs.length) return null
  return (
    <Section id="disc-community" title={t('comm.title')} sub={t('comm.sub')}>
      <div className={s.packs}>
        {packs.map((p) => (
          <PackCard key={p.number + p.url} p={p} have={have} />
        ))}
      </div>
    </Section>
  )
}

/** The items with the biggest weekly gain, in the order of the core's `trending` sort (R8). */
export function trendingTop(entries: readonly Entry[], ctx: FilterContext, max = COMMUNITY_MAX): Entry[] {
  return filterEntries(entries, { ...emptyFilter(), order: 'trending' }, ctx)
    .list.filter((e) => (e.attrs.trending ?? 0) > 0)
    .slice(0, max)
}

export function Trending({ entries, ctx, have }: { entries: readonly Entry[]; ctx: FilterContext; have: Set<string> }) {
  const { t, tx, lab, fmtNum, lang } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const top = useMemo(() => trendingTop(entries, ctx), [entries, ctx])
  if (!top.length) return null
  return (
    <Section id="disc-trending" title={t('trend.title')} sub={t('trend.sub')}>
      <div className={s.trend}>
        {top.flatMap((e) => {
          const m = byId[e.id]
          if (!m) return []
          const gain = e.attrs.trending ?? 0
          const blocked = blockedReason(m, t('security.label.bloqueado'), lang)
          return [
            <ItemCard
              key={m.id}
              id={m.id}
              level={3}
              title={tx(m, 'name')}
              meta={
                <>
                  <Kind kind={m.kind} label={lab('kinds', m.kind)} />
                  <SecurityBadge item={m} />
                </>
              }
              text={
                <span className={s.gain}>
                  <Icon name="up" />
                  {t('trend.gain', gain, fmtNum(gain))}
                </span>
              }
              foot={
                have.has(m.id) ? (
                  <Got>{t('got')}</Got>
                ) : (
                  <Button
                    small
                    aria-label={blocked ? `: ${blocked}` : undefined}
                    title={blocked || undefined}
                    disabled={!!blocked}
                    onClick={(ev) => (ev.stopPropagation(), void a.openPlan([m.id], 'app'))}
                  >
                    {blocked ? t('security.label.bloqueado') : t('a.install')}
                  </Button>
                )
              }
            />,
          ]
        })}
      </div>
    </Section>
  )
}
