import { securityLabel, type SecurityLabel } from '@specialist-agent/core/filters'
import { installedVersionOf } from '@specialist-agent/core/pinning'
import { packagesText } from '@specialist-agent/core/package-provenance'
import { readingText } from '@specialist-agent/core/security-reading'
import type { CatalogItem } from '../../../../shared/catalog'
import type { Entry } from '../../../../shared/types'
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

interface Finding {
  id: string
  level?: string
  file?: unknown
  line?: number
  excerpt?: string
  package?: unknown
  advisories?: unknown
}

/**
 * One finding, as on the site: the file, the package and up to 5 advisory ids. The line and the snippet come only from an
 * analysis made on this computer (analyze-in-the-window.md R5); the catalog has neither.
 */
export function SecurityFinding({ finding: x, limit }: { finding: Finding; limit: number }) {
  const { t, tl } = useI18n()
  const pkg = typeof x.package === 'string' ? x.package.trim() : ''
  const advisories = Array.isArray(x.advisories) ? x.advisories.filter((a): a is string => typeof a === 'string' && !!a.trim()).slice(0, 5) : []
  return (
    <div className={cx(s.finding, x.level === 'risk' && s.risk, x.level === 'info' && s.info)}>
      <Icon name={x.level === 'info' ? 'info' : 'alert'} label={x.level === 'risk' ? t('security.risk') : undefined} />
      <span>
        {tl('sega.' + x.id, limit)}
        {typeof x.file === 'string' && x.file && (
          <>
            {' '}
            <code>{x.line ? `${x.file}:${x.line}` : x.file}</code>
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
        {x.excerpt && <code className={s.excerpt}>{x.excerpt}</code>}
      </span>
    </div>
  )
}

/** The 8 checks. Each result has a name for the screen reader, not only the icon and its color (R12). */
export function SecurityChecks({ checks, limit }: { checks: readonly { id: string; ok: boolean | null }[]; limit: number }) {
  const { t, tl } = useI18n()
  return (
    <div className={s.securityGrid}>
      {checks.map((c) => (
        <div key={c.id} className={s.check}>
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
  )
}

/**
 * What the weekly security check found in the item. `installed` is the npm program on this computer: at another version than
 * the install takes (it updated itself, or the person updated it), it never shows as analyzed.
 */
export function SecuritySection({ item: m, installed }: { item: CatalogItem; installed?: Pick<Entry, 'npm' | 'version'> | null }) {
  const { t, en, fmtDay } = useI18n()
  const catalog = useUi((st) => st.catalog)
  // The new project alert and the popular point use the star threshold of the catalog.
  const limit = catalog?.starThreshold ?? 500
  const sg = m.security
  const n = securityLevel(m)
  const label = securityLabel(m)
  const ours = installed?.npm && installed.version ? installedVersionOf(m.i, installed.npm) : null
  const other = !!ours && ours !== installed!.version
  if (!sg || !n) return null
  const signals = sg.findings.filter((x) => x.level !== 'info')
  const info = sg.findings.filter((x) => x.level === 'info')
  // Never a snippet or a line, whatever the file of the catalog carries.
  const finding = ({ id, level, file, package: pkg, advisories }: Finding, i: number) => <SecurityFinding key={id + i} finding={{ id, level, file, package: pkg, advisories }} limit={limit} />
  const reading = readingText(sg, en ? 'en' : 'pt')
  const packages = packagesText(sg.packages, m.repo, en ? 'en' : 'pt')
  const note = sg.reviewed && ((en && sg.reviewed.noteEn) || sg.reviewed.note)
  return (
    <div>
      <h3>{t('security.title')}</h3>
      <div className={cx(s.security, TONE_CLASS[SECURITY_TONE[n]])}>
        <div className={s.securityTop}>
          {(!other || n !== 'ok') && <SecurityBadge item={m} />}
          {other && (
            <Pill tone="off" icon="shield">
              {t('security.otherVersion')}
            </Pill>
          )}
          {/* Risco and "Código não lido" have no second pill: the badge says them. */}
          {!other && label && label !== 'risk' && label !== 'not-analyzed' && (
            <Pill tone={LABEL_TONE[label]} bare title={t(`security.labelTip.${label}`)}>
              {t(`security.label.${label}`)}
            </Pill>
          )}
          <span className={s.small}>{sg.checkedAt ? t('security.when', fmtDay(sg.checkedAt), sg.commit?.slice(0, 7)) : '—'}</span>
        </div>
        {other && <div>{t('security.otherVersionTip', installed!.version!, ours)}</div>}
        <SecurityChecks checks={sg.checks} limit={limit} />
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
