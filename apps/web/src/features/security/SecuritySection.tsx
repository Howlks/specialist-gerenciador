'use client'
// Security tab of the drawer: the seal, the curation note, the warnings, the 8 checks and the links to the item's report and
// to the security page. The tab names it: no heading here.
import type { CSSProperties } from 'react'
import { packagesText } from '@specialist-agent/core/package-provenance'
import { readingText } from '@specialist-agent/core/security-reading'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink, reportLink } from '@/lib/pages'
import { Notice } from '@/components/Notice'
import { Icon } from '@/components/Icon'
import { SECURITY_COLOR, findings, orderedChecks, shortCommit, securityDate, checkStatus, securityLevel, reviewNote, summaryKey, labelOf } from './security'
import { FindingList } from './FindingList'
import { usePanelScope } from '../drawer/panel-scope'
import s from './SecuritySection.module.css'

export function SecuritySection({ item }: { item: Item }) {
  const T = useT()
  const { id, H } = usePanelScope()
  const k = securityLevel(item)
  if (!k) return null
  const d = securityDate(item, T)
  const v = shortCommit(item)
  const note = reviewNote(item, T)
  const { strong, info } = findings(item)
  const checks = orderedChecks(item)
  // The label next to the summary (security-phase-2 R13). Risk has none: the seal already says it.
  const label = labelOf(item)
  const reading = readingText(item.security, T.lang)
  const packages = packagesText(item.security?.packages, item.repo, T.lang)
  return (
    <div className={s.section}>
      <div className={s.box} style={{ '--vc': SECURITY_COLOR[k] } as CSSProperties}>
        <i aria-hidden="true">
          <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />
        </i>
        <div>
          <b>{T.t(summaryKey(item) || `security.sum.${k}`)}</b>
          {label && label !== 'risk' && (
            <>
              <span className={[s.label, s[`label-${label}`]].filter(Boolean).join(' ')} data-label={label} title={T.t(`security.labelTip.${label}` as 'security.labelTip.pinned')}>
                {T.t(`security.label.${label}` as 'security.label.pinned')}
              </span>
              {/* The tooltip only shows to a mouse: a screen reader reads it here. */}
              <span className="sr">{T.t(`security.labelTip.${label}` as 'security.labelTip.pinned')}</span>
            </>
          )}
          {d && <span>{v ? T.t('security.whenV', { d, v }) : T.t('security.when', { d })}</span>}
        </div>
      </div>
      {note && (
        <Notice kind="house">
          <b>{T.t('security.revH')}.</b> {note}
        </Notice>
      )}
      {/* What was read and what stayed out (R5): the seal is worth what the reading covered. */}
      {reading && (
        <div className={s.group}>
          <H className={s.sub}>{reading.title}</H>
          <div className={s.reading}>
            <p>{reading.coverage}</p>
            {reading.leftOut.length > 0 && (
              <>
                <p>{reading.leftOutTitle}</p>
                <ul>
                  {reading.leftOut.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
            {reading.source && <p>{reading.source}</p>}
            <details>
              <summary>{reading.neverTitle}</summary>
              <ul>
                {reading.never.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      )}
      {packages && (
        <div className={s.group}>
          <H className={s.sub}>{packages.title}</H>
          <div className={s.reading}>
            <ul>
              {packages.lines.map((l) => (
                <li key={l.package}>
                  <code>{l.package}</code> {l.text}
                </li>
              ))}
            </ul>
            <p>{packages.note}</p>
          </div>
        </div>
      )}
      {strong.length > 0 && (
        <div className={s.group}>
          <H className={s.sub}>{T.t('security.findingsH')}</H>
          <FindingList list={strong} T={T} />
        </div>
      )}
      {info.length > 0 && (
        <div className={s.group}>
          <H className={s.sub}>{T.t('security.infoH')}</H>
          <FindingList list={info} T={T} />
        </div>
      )}
      {checks.length > 0 && (
        <div className={s.group}>
          <H className={s.sub} id={id('checks')}>
            {T.t('security.checksH')}
          </H>
          <ul className={s.checks} aria-labelledby={id('checks')}>
            {checks.map((c) => {
              const st = checkStatus(c)
              return (
                <li key={c.id} className={[s.ck, st !== 'ok' && s[st]].filter(Boolean).join(' ')} title={T.t(`security.cd.${c.id}` as 'security.cd.origem')}>
                  <i aria-hidden="true">
                    <Icon name={st === 'ok' ? 'check' : st === 'no' ? 'x' : 'dash'} />
                  </i>
                  <span>
                    {T.t(`security.c.${c.id}` as 'security.c.origem')}
                    <span className="sr"> ({T.t(`security.st.${st}`)})</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {/* The item's report (R20) and how the analysis works, both in the page language. */}
      <p className={s.links}>
        <a className="link" href={reportLink(item.id, T.lang)}>
          {T.t('security.reportLink')}
        </a>
        <a className="link" href={legalLink('security', T.lang)}>
          {T.t('security.link')}
        </a>
      </p>
    </div>
  )
}
