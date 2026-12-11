'use client'
// Security tab of the drawer: the seal, the curation note, the warnings and the 8 checks. The tab names it: no heading here.
import type { CSSProperties } from 'react'
import type { SecurityFinding, Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Notice } from '@/components/Notice'
import { Icon } from '@/components/Icon'
import { SECURITY_COLOR, findings, orderedChecks, shortCommit, securityDate, checkStatus, findingLevel, securityLevel, reviewNote, findingText, summaryKey, labelOf } from './security'
import { usePanelScope } from '../drawer/panel-scope'
import s from './SecuritySection.module.css'

function FindingsList({ list }: { list: SecurityFinding[] }) {
  const T = useT()
  return (
    <ul className={s.findings}>
      {list.map((a, i) => {
        const nv = findingLevel(a)
        const file = typeof a.arquivo === 'string' ? a.arquivo.trim() : ''
        const pkg = typeof a.pacote === 'string' ? a.pacote.trim() : ''
        const advisories = Array.isArray(a.falhas) ? a.falhas.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 5) : []
        return (
          <li key={`${a.id}-${i}`} className={[s.finding, nv !== 'atencao' && s[nv]].filter(Boolean).join(' ')}>
            <span>
              <span className="sr">{T.t(`seg.nv.${nv}`)}: </span>
              {findingText(a, T)}
            </span>
            {file && <code>{file}</code>}
            {pkg && <code>{pkg}</code>}
            {advisories.length > 0 && (
              <span>
                {advisories.map((x, j) => (
                  <span key={x}>
                    {j > 0 && ', '}
                    <code>{x}</code>
                  </span>
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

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
  // The label next to the summary (security-phase-2 R13). Risco has none: the seal already says it.
  const label = labelOf(item)
  return (
    <div className={s.section}>
      <div className={s.box} style={{ '--vc': SECURITY_COLOR[k] } as CSSProperties}>
        <i aria-hidden="true">
          <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />
        </i>
        <div>
          <b>{T.t(summaryKey(item) || `seg.sum.${k}`)}</b>
          {label && label !== 'risco' && (
            <>
              <span className={[s.label, s[`label-${label}`]].filter(Boolean).join(' ')} data-label={label} title={T.t(`seg.labelTip.${label}` as 'seg.labelTip.fixado')}>
                {T.t(`seg.label.${label}` as 'seg.label.fixado')}
              </span>
              {/* The tooltip only shows to a mouse: a screen reader reads it here. */}
              <span className="sr">{T.t(`seg.labelTip.${label}` as 'seg.labelTip.fixado')}</span>
            </>
          )}
          {d && <span>{v ? T.t('seg.whenV', { d, v }) : T.t('seg.when', { d })}</span>}
        </div>
      </div>
      {note && (
        <Notice kind="house">
          <b>{T.t('seg.revH')}.</b> {note}
        </Notice>
      )}
      {strong.length > 0 && (
        <div className={s.group}>
          <H className={s.sub}>{T.t('seg.findingsH')}</H>
          <FindingsList list={strong} />
        </div>
      )}
      {info.length > 0 && (
        <div className={s.group}>
          <H className={s.sub}>{T.t('seg.infoH')}</H>
          <FindingsList list={info} />
        </div>
      )}
      {checks.length > 0 && (
        <div className={s.group}>
          <H className={s.sub} id={id('checks')}>
            {T.t('seg.checksH')}
          </H>
          <ul className={s.checks} aria-labelledby={id('checks')}>
            {checks.map((c) => {
              const st = checkStatus(c)
              return (
                <li key={c.id} className={[s.ck, st !== 'ok' && s[st]].filter(Boolean).join(' ')} title={T.t(`seg.cd.${c.id}` as 'seg.cd.origem')}>
                  <i aria-hidden="true">
                    <Icon name={st === 'ok' ? 'check' : st === 'no' ? 'x' : 'dash'} />
                  </i>
                  <span>
                    {T.t(`seg.c.${c.id}` as 'seg.c.origem')}
                    <span className="sr"> ({T.t(`seg.st.${st}`)})</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <a className={`link ${s.link}`} href={legalLink('security', T.lang)}>
        {T.t('seg.link')}
      </a>
    </div>
  )
}
