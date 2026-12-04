'use client'
// Drawing of the app screen (illustration only): installed, updates and usage.
import type { CSSProperties } from 'react'
import { itemColor, itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './MockApp.module.css'

const ROWS = [
  ['superpowers', '6.4.2', 'ok', true],
  ['frontend-design', '1.3.0', 'upd', true],
  ['context7', '2.1.0', 'ok', false],
  ['claude-hud', '0.9.4', 'stale', true],
  ['ollama', '0.12.6', 'ok', true],
] as const
const STATUS_LABEL = { ok: 'ab.pOk', upd: 'ab.pUpd', stale: 'ab.pStale' } as const
const USAGE = [['frontend-design', 34], ['superpowers', 21], ['claude-hud', 9]] as const

export function MockApp() {
  const T = useT()
  return (
    <div className={s.mock} role="img" aria-label={T.t('ab.mockAria')}>
      <div className={s.barra}>
        <i /><i /><i />
        <span>Specialist Agent</span>
      </div>
      <div className={s.abas}>
        <span className={s.on}>{T.t('ab.tabInst')}<b>12</b></span>
        <span>{T.t('ab.tabUpd')}<b>1</b></span>
        <span>{T.t('ab.tabUse')}</span>
        <em>{T.t('ab.updAll')}</em>
      </div>
      {ROWS.map(([id, version, st, on]) => {
        const m = itemById(id)
        if (!m) return null
        const name = T.name(m)
        return (
          <div key={id} className={[s.linha, !on && s.desligado].filter(Boolean).join(' ')}>
            <span className={s.icone} style={{ '--c': itemColor(m) } as CSSProperties}>{name.charAt(0).toUpperCase()}</span>
            <span className={s.nome}>
              <b>{name}</b>
              <small>{T.kindL(m.kind)} · v{version}</small>
            </span>
            <span className={[s.pilula, on ? st !== 'ok' && s[st] : s.off].filter(Boolean).join(' ')}>{T.t(on ? STATUS_LABEL[st] : 'ab.pOff')}</span>
            <span className={[s.chave, on && s.chaveOn].filter(Boolean).join(' ')} />
          </div>
        )
      })}
      <div className={s.uso}>
        <small>{T.t('ab.useH')}</small>
        {USAGE.map(([id, n]) => {
          const m = itemById(id)
          return m ? (
            <div key={id} className={s.barraUso}>
              <span>{T.name(m)}</span>
              <i style={{ '--w': `${Math.round((n / 34) * 100)}%` } as CSSProperties} />
              <b>{n}×</b>
            </div>
          ) : null
        })}
      </div>
    </div>
  )
}
