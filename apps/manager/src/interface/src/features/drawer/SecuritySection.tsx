import { securityLabel, type SecurityLabel } from '@specialist-agent/core/filters'
import { packagesText } from '@specialist-agent/core/package-provenance'
import { readingText } from '@specialist-agent/core/security-reading'
import type { CatalogItem } from '../../../../shared/catalog'
import { Pill, type Tone } from '../../components/Badges'
import { linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { SecurityBadge } from '../../components/SecurityBadge'
import { SECURITY_TONE, securityLevel, siteUrl } from '../../lib/catalog'
import { cx } from '../../lib/format'
import { useI18n, useUi } from '../../state/context'
import s from './Details.module.css'

const TONE_CLASS = { ok: s.ok, stale: s.stale, dead: s.dead }
// The label next to the seal (security-phase-2 R13). Risk has none: the seal already says it.
const LABEL_TONE: Record<Exclude<SecurityLabel, 'risk' | 'not-analyzed'>, Tone> = { blocked: 'dead', pinned: 'ok', analyzed: '' }

/** What the weekly security check found in the item. */
export function SecuritySection({ item: m }: { item: CatalogItem }) {
  const { t, tl, en, fmtDay } = useI18n()
  const catalog = useUi((st) => st.catalog)
  // The new project alert and the popular point use the star threshold of the catalog.
  const limit = catalog?.starThreshold ?? 500
  const sg = m.security
  const n = securityLevel(m)
  const label = securityLabel(m)
  if (!sg || !n) return null
  const signals = sg.findings.filter((x) => x.level !== 'info')
  const info = sg.findings.filter((x) => x.level === 'info')
  const finding = (x: (typeof sg.findings)[number], i: number) => {
    // As on the site: the file, the package and up to 5 advisory ids, never a snippet or a line.
    const pkg = typeof x.package === 'string' ? x.package.trim() : ''
    const advisories = Array.isArray(x.advisories) ? x.advisories.filter((a): a is string => typeof a === 'string' && !!a.trim()).slice(0, 5) : []
    return (
      <div key={x.id + i} className={cx(s.finding, x.level === 'risk' && s.risk, x.level === 'info' && s.info)}>
        <Icon name={x.level === 'info' ? 'info' : 'alert'} label={x.level === 'risk' ? t('security.risk') : undefined} />
        <span>
          {tl('sega.' + x.id, limit)}
          {x.file && (
            <>
              {' '}
              <code>{x.file}</code>
            </>
          )}
          {pkg && (
            <>
              {' '}
              <code>{pkg}</code>
            </>
          )}
          {advisories.length > 0 && (
            <>
              {' ('}
              {advisories.map((a, j) => (
                <span key={a + j}>
                  {j > 0 && ', '}
                  <code>{a}</code>
                </span>
              ))}
              {')'}
            </>
          )}
        </span>
      </div>
    )
  }
  const reading = readingText(sg, en ? 'en' : 'pt')
  const packages = packagesText(sg.packages, m.repo, en ? 'en' : 'pt')
  const note = sg.reviewed && ((en && sg.reviewed.noteEn) || sg.reviewed.note)
  return (
    <div>
      <h3>{t('security.title')}</h3>
      <div className={cx(s.security, TONE_CLASS[SECURITY_TONE[n]])}>
        <div className={s.securityTop}>
          <SecurityBadge item={m} />
          {/* Risco and "Código não lido" have no second pill: the badge says them. */}
          {label && label !== 'risk' && label !== 'not-analyzed' && (
            <Pill tone={LABEL_TONE[label]} bare title={t(`security.labelTip.${label}`)}>
              {t(`security.label.${label}`)}
            </Pill>
          )}
          <span className={s.small}>{sg.checkedAt ? t('security.when', fmtDay(sg.checkedAt), sg.commit?.slice(0, 7)) : '—'}</span>
        </div>
        <div className={s.securityGrid}>
          {sg.checks.map((c) => (
            <div key={c.id} className={s.check}>
              {/* Each result has a name for the screen reader, not only the icon and its color (R12). */}
              {c.ok === true ? (
                <span className={s.yes}>
                  <Icon name="check" label={t('security.pass')} />
                </span>
              ) : c.ok === false ? (
                <span className={s.no}>
                  <Icon name="x" label={t('security.fail')} />
                </span>
              ) : (
                <span className={s.unknown} role="img" aria-label={t('security.noData')}>
                  —
                </span>
              )}
              <span>{tl('segc.' + c.id, limit)}</span>
            </div>
          ))}
        </div>
        {reading && (
          <div className={s.goodToKnow}>
            <span>{reading.title}</span>
            <div className={s.small}>
              {reading.coverage}
              {reading.leftOut.length > 0 && ` ${reading.leftOutTitle} ${reading.leftOut.join('; ')}.`}
            </div>
            {reading.source && <div className={s.small}>{reading.source}</div>}
            <details className={s.never}>
              <summary>{reading.neverTitle}</summary>
              <ul>
                {reading.never.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          </div>
        )}
        {packages && (
          <div className={s.goodToKnow}>
            <span>{packages.title}</span>
            {packages.lines.map((l) => (
              <div key={l.package} className={s.small}>
                <code>{l.package}</code> {l.text}
              </div>
            ))}
            <div className={s.small}>{packages.note}</div>
          </div>
        )}
        {signals.map(finding)}
        {info.length > 0 && (
          <div className={s.goodToKnow}>
            <span>{t('security.goodToKnow')}</span>
            {info.map(finding)}
          </div>
        )}
        {note && (
          <div className={s.review}>
            <b>{t('security.reviewed')}</b> {note}
          </div>
        )}
        <div>
          <ExternalLink href={siteUrl(catalog) + (en ? '/security' : '/pt/security')} className={linkButtonClass('ghost')}>
            {t('security.how')}
          </ExternalLink>
        </div>
      </div>
    </div>
  )
}
