'use client'
// The setup items split by where they work: Claude Code on the PC, programs, Claude in the browser and on the web.
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { isOfferable, type SkillZip } from '@specialist-agent/core/web-install'
import { PACKS, type Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { useSkillIndex } from '../app/skill-index'
import { SecuritySeal } from '../security/SecuritySeal'
import { SetupRow } from './SetupRow'
import s from './MySetup.module.css'
import l from './SetupRow.module.css'

function Group({ color, title, sub, children }: { color: string; title: string; sub: string; children: ReactNode }) {
  return (
    <div className={s.group} style={{ '--c': color } as CSSProperties}>
      <div className={s.groupHead}>
        <b>{title}</b>
        <small className="note">{sub}</small>
      </div>
      {children}
    </div>
  )
}

/** The `.zip` files the site has for a skill (site/install-with-ai.md R15), with the seal of what was read. */
function ReadyZips({ item, zips }: { item: Item; zips: readonly SkillZip[] }) {
  const T = useT()
  const files = zips.map((z, i) => {
    const name = z.file.slice(z.file.lastIndexOf('/') + 1)
    return (
      <Fragment key={z.file}>
        {i > 0 && ', '}
        <a href={`/${z.file}`} download={name} aria-label={T.t('iwa.downloadAria', { x: name })}>
          {name}
        </a>
      </Fragment>
    )
  })
  return (
    <>
      <Rich text={T.t('set.chatFile')} parts={{ files }} /> <SecuritySeal item={item} />
    </>
  )
}

export function SetupGroups({ list, reason }: { list: Item[]; reason: Record<string, string> }) {
  const T = useT()
  const forClaude = list.filter((m) => !m.env.includes('app'))
  const programs = list.filter((m) => m.env.includes('app'))
  const chat = list.filter((m) => m.env.includes('chat'))
  const zips = useSkillIndex(chat.some((m) => m.chat !== 'builtin'))
  const zipsOf = (m: Item) => (isOfferable(m, PACKS) ? (zips.get(m.id) ?? []) : [])
  const web = list.filter((m) => m.env.includes('ccweb'))
  return (
    <>
      {forClaude.length > 0 && (
        <Group color="var(--e-ccpc)" title={T.t('set.gCcpc')} sub={T.t('set.gCcpcSub')}>
          {forClaude.map((m) => <SetupRow key={m.id} item={m} pulledBy={reason[m.id]} />)}
        </Group>
      )}
      {programs.length > 0 && (
        <Group color="var(--e-app)" title={T.t('set.gApp')} sub={T.t('set.gAppSub')}>
          {programs.map((m) => <SetupRow key={m.id} item={m} pulledBy={reason[m.id]} />)}
        </Group>
      )}
      {chat.length > 0 && (
        <Group color="var(--e-chat)" title={T.t('set.gChat')} sub={T.t('set.gChatSub')}>
          {chat.map((m) => (
            <div key={m.id} className={l.row}>
              <div className={l.body}>
                <b>{T.name(m)}</b>
                <small>
                  {m.chat === 'builtin' ? (
                    T.t('set.chatBuiltin')
                  ) : zipsOf(m).length > 0 ? (
                    <ReadyZips item={m} zips={zipsOf(m)} />
                  ) : (
                    <Rich text={T.t('set.chatZip')} parts={{ link: <a href={`https://github.com/${m.repo}`} target="_blank" rel="noopener">github.com/{m.repo}</a> }} />
                  )}
                </small>
              </div>
            </div>
          ))}
          <ol className={s.steps}>
            <li>{T.t('set.chat1')}</li>
            <li>{T.t('set.chat2')}</li>
            <li>{T.t('set.chat3')}</li>
          </ol>
        </Group>
      )}
      {web.length > 0 && (
        <Group color="var(--e-ccweb)" title={T.t('set.gWeb')} sub={T.t('set.gWebSub')}>
          <div className={s.mini}>
            {web.map((m) => (
              <span key={m.id}>
                <i />
                {T.name(m)}
              </span>
            ))}
          </div>
        </Group>
      )}
    </>
  )
}
