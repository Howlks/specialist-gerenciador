'use client'
// The setup items split by where they work: Claude Code on the PC, programs, Claude in the browser and on the web.
import type { CSSProperties, ReactNode } from 'react'
import type { Item } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { LinhaSetup } from './LinhaSetup'
import s from './MeuSetup.module.css'
import l from './LinhaSetup.module.css'

function Grupo({ cor, titulo, sub, children }: { cor: string; titulo: string; sub: string; children: ReactNode }) {
  return (
    <div className={s.grupo} style={{ '--c': cor } as CSSProperties}>
      <div className={s.grupoCab}>
        <b>{titulo}</b>
        <small className="note">{sub}</small>
      </div>
      {children}
    </div>
  )
}

export function GruposSetup({ lista, porque }: { lista: Item[]; porque: Record<string, string> }) {
  const T = useT()
  const doClaude = lista.filter((m) => !m.env.includes('app'))
  const programas = lista.filter((m) => m.env.includes('app'))
  const chat = lista.filter((m) => m.env.includes('chat'))
  const web = lista.filter((m) => m.env.includes('ccweb'))
  return (
    <>
      {doClaude.length > 0 && (
        <Grupo cor="var(--e-ccpc)" titulo={T.t('set.gCcpc')} sub={T.t('set.gCcpcSub')}>
          {doClaude.map((m) => <LinhaSetup key={m.id} item={m} puxadoPor={porque[m.id]} />)}
        </Grupo>
      )}
      {programas.length > 0 && (
        <Grupo cor="var(--e-app)" titulo={T.t('set.gApp')} sub={T.t('set.gAppSub')}>
          {programas.map((m) => <LinhaSetup key={m.id} item={m} puxadoPor={porque[m.id]} />)}
        </Grupo>
      )}
      {chat.length > 0 && (
        <Grupo cor="var(--e-chat)" titulo={T.t('set.gChat')} sub={T.t('set.gChatSub')}>
          {chat.map((m) => (
            <div key={m.id} className={l.linha}>
              <div className={l.corpo}>
                <b>{T.nome(m)}</b>
                <small>
                  {m.chat === 'builtin' ? (
                    T.t('set.chatBuiltin')
                  ) : (
                    <Rico texto={T.t('set.chatZip')} pecas={{ link: <a href={`https://github.com/${m.repo}`} target="_blank" rel="noopener">github.com/{m.repo}</a> }} />
                  )}
                </small>
              </div>
            </div>
          ))}
          <ol className={s.passos}>
            <li>{T.t('set.chat1')}</li>
            <li>{T.t('set.chat2')}</li>
            <li>{T.t('set.chat3')}</li>
          </ol>
        </Grupo>
      )}
      {web.length > 0 && (
        <Grupo cor="var(--e-ccweb)" titulo={T.t('set.gWeb')} sub={T.t('set.gWebSub')}>
          <div className={s.mini}>
            {web.map((m) => (
              <span key={m.id}>
                <i />
                {T.nome(m)}
              </span>
            ))}
          </div>
        </Grupo>
      )}
    </>
  )
}
