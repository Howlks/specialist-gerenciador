'use client'
// Drawing of the app screen (illustration only): installed, updates and usage.
import type { CSSProperties } from 'react'
import { corItem, itemPorId } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import s from './MockApp.module.css'

const LINHAS = [
  ['superpowers', '6.4.2', 'ok', true],
  ['frontend-design', '1.3.0', 'upd', true],
  ['context7', '2.1.0', 'ok', false],
  ['claude-hud', '0.9.4', 'stale', true],
  ['ollama', '0.12.6', 'ok', true],
] as const
const ESTADO = { ok: 'ab.pOk', upd: 'ab.pUpd', stale: 'ab.pStale' } as const
const USO = [['frontend-design', 34], ['superpowers', 21], ['claude-hud', 9]] as const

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
      {LINHAS.map(([id, versao, st, on]) => {
        const m = itemPorId(id)
        if (!m) return null
        const nome = T.nome(m)
        return (
          <div key={id} className={[s.linha, !on && s.desligado].filter(Boolean).join(' ')}>
            <span className={s.icone} style={{ '--c': corItem(m) } as CSSProperties}>{nome.charAt(0).toUpperCase()}</span>
            <span className={s.nome}>
              <b>{nome}</b>
              <small>{T.kindL(m.kind)} · v{versao}</small>
            </span>
            <span className={[s.pilula, on ? st !== 'ok' && s[st] : s.off].filter(Boolean).join(' ')}>{T.t(on ? ESTADO[st] : 'ab.pOff')}</span>
            <span className={[s.chave, on && s.chaveOn].filter(Boolean).join(' ')} />
          </div>
        )
      })}
      <div className={s.uso}>
        <small>{T.t('ab.useH')}</small>
        {USO.map(([id, n]) => {
          const m = itemPorId(id)
          return m ? (
            <div key={id} className={s.barraUso}>
              <span>{T.nome(m)}</span>
              <i style={{ '--w': `${Math.round((n / 34) * 100)}%` } as CSSProperties} />
              <b>{n}×</b>
            </div>
          ) : null
        })}
      </div>
    </div>
  )
}
