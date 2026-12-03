'use client'
// Security section of the drawer: the seal, the curation note, the warnings and the 8 checks.
import type { CSSProperties } from 'react'
import type { SecurityFinding, Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Notice } from '@/components/Notice'
import { Icon } from '@/components/Icon'
import { SECURITY_COLOR, findings, orderedChecks, shortCommit, securityDate, checkStatus, findingLevel, securityLevel, reviewNote, findingText, summaryKey } from './security'
import s from './SecuritySection.module.css'

function FindingsList({ lista }: { lista: SecurityFinding[] }) {
  const T = useT()
  return (
    <ul className={s.achados}>
      {lista.map((a, i) => {
        const nv = findingLevel(a)
        const file = typeof a.arquivo === 'string' ? a.arquivo.trim() : ''
        const pkg = typeof a.pacote === 'string' ? a.pacote.trim() : ''
        const advisories = Array.isArray(a.falhas) ? a.falhas.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 5) : []
        return (
          <li key={`${a.id}-${i}`} className={[s.ach, nv !== 'atencao' && s[nv]].filter(Boolean).join(' ')}>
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
  const k = securityLevel(item)
  if (!k) return null
  const d = securityDate(item, T)
  const v = shortCommit(item)
  const note = reviewNote(item, T)
  const { fortes, info } = findings(item)
  const checks = orderedChecks(item)
  return (
    <div className={s.secao}>
      <h3 className="h4">{T.t('seg.h')}</h3>
      <div className={s.caixa} style={{ '--vc': SECURITY_COLOR[k] } as CSSProperties}>
        <b>{T.t(summaryKey(item) || `seg.sum.${k}`)}</b>
        {d && <span>{v ? T.t('seg.whenV', { d, v }) : T.t('seg.when', { d })}</span>}
      </div>
      {note && (
        <Notice tipo="casa">
          <b>{T.t('seg.revH')}.</b> {note}
        </Notice>
      )}
      {fortes.length > 0 && (
        <div>
          <span className="lbl">{T.t('seg.achadosH')}</span>
          <FindingsList lista={fortes} />
        </div>
      )}
      {info.length > 0 && (
        <div>
          <span className="lbl">{T.t('seg.infoH')}</span>
          <FindingsList lista={info} />
        </div>
      )}
      {checks.length > 0 && (
        <div>
          <span className="lbl" id="sgChecks">{T.t('seg.checksH')}</span>
          <ul className={s.checks} aria-labelledby="sgChecks">
            {checks.map((c) => {
              const st = checkStatus(c)
              return (
                <li key={c.id} className={[s.ck, st !== 'ok' && s[st]].filter(Boolean).join(' ')} title={T.t(`seg.cd.${c.id}` as 'seg.cd.origem')}>
                  <i aria-hidden="true">
                    <Icon nome={st === 'ok' ? 'check' : st === 'no' ? 'x' : 'dash'} />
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
      <a className={`link ${s.link}`} href={legalLink('seguranca', T.lang)}>
        {T.t('seg.link')}
      </a>
    </div>
  )
}
