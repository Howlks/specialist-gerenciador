'use client'
// The setup items split by where they work: Claude Code on the PC, programs, Claude in the browser and on the web.
import type { CSSProperties, ReactNode } from 'react'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { SetupRow } from './SetupRow'
import s from './MySetup.module.css'
import l from './SetupRow.module.css'

function Group({ cor, titulo, sub, children }: { cor: string; titulo: string; sub: string; children: ReactNode }) {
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

export function SetupGroups({ lista, porque }: { lista: Item[]; porque: Record<string, string> }) {
  const T = useT()
  const forClaude = lista.filter((m) => !m.env.includes('app'))
  const programs = lista.filter((m) => m.env.includes('app'))
  const chat = lista.filter((m) => m.env.includes('chat'))
  const web = lista.filter((m) => m.env.includes('ccweb'))
  return (
    <>
      {forClaude.length > 0 && (
        <Group cor="var(--e-ccpc)" titulo={T.t('set.gCcpc')} sub={T.t('set.gCcpcSub')}>
          {forClaude.map((m) => <SetupRow key={m.id} item={m} puxadoPor={porque[m.id]} />)}
        </Group>
      )}
      {programs.length > 0 && (
        <Group cor="var(--e-app)" titulo={T.t('set.gApp')} sub={T.t('set.gAppSub')}>
          {programs.map((m) => <SetupRow key={m.id} item={m} puxadoPor={porque[m.id]} />)}
        </Group>
      )}
      {chat.length > 0 && (
        <Group cor="var(--e-chat)" titulo={T.t('set.gChat')} sub={T.t('set.gChatSub')}>
          {chat.map((m) => (
            <div key={m.id} className={l.linha}>
              <div className={l.corpo}>
                <b>{T.nome(m)}</b>
                <small>
                  {m.chat === 'builtin' ? (
                    T.t('set.chatBuiltin')
                  ) : (
                    <Rich texto={T.t('set.chatZip')} pecas={{ link: <a href={`https://github.com/${m.repo}`} target="_blank" rel="noopener">github.com/{m.repo}</a> }} />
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
        </Group>
      )}
      {web.length > 0 && (
        <Group cor="var(--e-ccweb)" titulo={T.t('set.gWeb')} sub={T.t('set.gWebSub')}>
          <div className={s.mini}>
            {web.map((m) => (
              <span key={m.id}>
                <i />
                {T.nome(m)}
              </span>
            ))}
          </div>
        </Group>
      )}
    </>
  )
}
