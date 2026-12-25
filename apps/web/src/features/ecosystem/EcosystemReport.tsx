'use client'
// The ecosystem report, /report and /report/<quarter> (operations/ecosystem-report.md R7 to R9): the written summary, the
// numbers, the fixed notice and the method with its limits. No project is named, here or in what the page receives.
import Link from '@/components/SiteLink'
import type { EcosystemReport } from '@specialist-agent/core/ecosystem-report'
import { Empty } from '@/components/Empty'
import { Notice } from '@/components/Notice'
import { SectionHeader } from '@/components/Section'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { legalLink } from '@/lib/pages'
import { reportRoute } from '@/lib/seo'
import { findingText } from '../security/security'
import s from './EcosystemReport.module.css'

/** "4º trimestre de 2026" */
export const quarterLabel = (T: Translator, quarter: string) => T.t('eco.quarter', { n: quarter.slice(6), y: quarter.slice(0, 4) })

export function EcosystemReportList({ quarters }: { quarters: readonly string[] }) {
  const T = useT()
  return (
    <div className={`screen ${s.page}`}>
      <SectionHeader title={T.t('eco.title')} sub={T.t('eco.sub')} primary />
      {quarters.length ? (
        <ul className={s.list}>
          {quarters.map((q) => (
            <li key={q}>
              <Link href={reportRoute(q)}>{quarterLabel(T, q)}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          <p>{T.t('eco.empty')}</p>
        </Empty>
      )}
    </div>
  )
}

const LEVELS = ['ok', 'warning', 'risk'] as const

export function EcosystemReportPage({ report: r }: { report: EcosystemReport }) {
  const T = useT()
  return (
    <article className={`screen ${s.page}`}>
      <header className={s.head}>
        <h1>
          {T.t('eco.title')}: {quarterLabel(T, r.quarter)}
        </h1>
        <p className="note">{r.rules.length === 1 ? T.t('eco.date', { d: T.data(r.dataDate), v: r.rules[0]!.version }) : T.t('eco.dateOnly', { d: T.data(r.dataDate) })}</p>
      </header>
      <p className={s.summary}>{T.en ? r.summaryEn : r.summary}</p>
      <Notice kind="house">{T.t('eco.notice')}</Notice>
      {r.rules.length > 1 && <p>{T.t('eco.mixedRules', { l: r.rules.map((v) => T.tn('eco.rulesOf', v.items, { v: v.version })).join('; ') })}</p>}

      <section className={s.part}>
        <h2>{T.t('eco.readH')}</h2>
        <p>{T.t('eco.read', { r: r.coverage.full + r.coverage.partial, n: r.items, f: r.coverage.full, p: r.coverage.partial })}</p>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">{T.t('eco.kind')}</th>
              <th scope="col" className={s.n}>{T.t('eco.kindItems')}</th>
              <th scope="col" className={s.n}>{T.t('eco.kindRead')}</th>
            </tr>
          </thead>
          <tbody>
            {r.kinds.map((k) => (
              <tr key={k.kind}>
                <th scope="row">{T.kindL(k.kind)}</th>
                <td className={s.n}>{k.items}</td>
                <td className={s.n}>{k.read}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={s.part}>
        <h2>{T.t('eco.levelsH')}</h2>
        <table className={s.table}>
          <tbody>
            {/* As on the cards: without an alert and with no code read, the seal is "Código não lido" (security-and-seals R3). */}
            {LEVELS.map((k) => (
              <tr key={k}>
                <th scope="row">{T.t(`security.b.${k}`)}</th>
                <td className={s.n}>{r.levels[k] - (k === 'ok' ? r.okUnread : 0)}</td>
              </tr>
            ))}
            {r.okUnread > 0 && (
              <tr>
                <th scope="row">{T.t('security.label.not-analyzed')}</th>
                <td className={s.n}>{r.okUnread}</td>
              </tr>
            )}
          </tbody>
        </table>
        {r.reviewed > 0 && <p>{T.tn('eco.reviewed', r.reviewed)}</p>}
        {r.loweredFromRisk > 0 && <p>{T.tn('eco.lowered', r.loweredFromRisk)}</p>}
      </section>

      <section className={s.part}>
        <h2>{T.t('eco.findingsH')}</h2>
        {r.findings.length ? (
          <>
            <p>{T.t('eco.findingsD')}</p>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{T.t('eco.pattern')}</th>
                  <th scope="col">{T.t('eco.level')}</th>
                  <th scope="col" className={s.n}>{T.t('eco.kindItems')}</th>
                </tr>
              </thead>
              <tbody>
                {r.findings.map((f) => (
                  <tr key={f.id + f.level}>
                    <th scope="row">{findingText(f, T)}</th>
                    <td>{T.t(`security.nv.${f.level}`)}</td>
                    <td className={s.n}>{f.items}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p>{T.t('eco.none')}</p>
        )}
        {r.packages.items > 0 && <p>{T.t('eco.packages', { n: r.packages.items, f: r.packages.flagged })}</p>}
      </section>

      {r.changes && (
        <section className={s.part}>
          <h2>{T.t('eco.changesH')}</h2>
          <p>{T.t('eco.changes', { n: r.changes.items, q: quarterLabel(T, r.changes.since), b: r.changes.better, w: r.changes.worse })}</p>
          {!r.changes.sameRules && <p>{T.t('eco.otherRules')}</p>}
        </section>
      )}

      <section className={s.part}>
        <h2>{T.t('eco.methodH')}</h2>
        <ul>
          <li>{T.t('eco.m1')}</li>
          <li>{T.t('eco.m2')}</li>
          <li>{T.t('eco.m3')}</li>
          <li>{T.t('eco.m4')}</li>
        </ul>
        <p>
          <a className="link" href={legalLink('security', T.lang)}>
            {T.t('eco.how')}
          </a>
        </p>
      </section>
    </article>
  )
}
