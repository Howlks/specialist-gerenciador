'use client'
// Help: where to read, where to ask and what to try when an install stops (docs/specs/site/help-page.md).
import Link from '@/components/SiteLink'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { legalLink } from '@/lib/pages'
import { Button } from '@/components/Button'
import type { IconName } from '@/components/Icon'
import { Section, SectionHeader } from '@/components/Section'
import { discussionsUrl } from '../community/hub'
import { Faq } from '../home/Faq'
import s from './Help.module.css'

/** What people hit when installing; each answer is what the program itself does or says (R3). */
export const PROBLEMS: readonly { q: Key; a: Key; link?: { href: string; label: Key } }[] = [
  { q: 'help.nodeQ', a: 'help.nodeA' },
  { q: 'help.pathQ', a: 'help.pathA' },
  { q: 'help.linkQ', a: 'help.linkA', link: { href: '/#instalar', label: 'help.linkL' } },
  { q: 'help.agentQ', a: 'help.agentA' },
  { q: 'help.pcQ', a: 'help.pcA' },
]

export function Help() {
  const T = useT()
  const { community } = useConfig()
  const repo = `https://github.com/${community.repository}`
  const routes: { id: string; t: Key; d: Key; l: Key; href: string; icon: IconName }[] = [
    { id: 'docs', t: 'help.docsT', d: 'help.docsD', l: 'help.docsL', href: `${repo}/blob/v3/docs/${T.en ? 'APP.md' : 'APP.pt-BR.md'}`, icon: 'ext' },
    { id: 'ask', t: 'help.askT', d: 'help.askD', l: 'help.askL', href: discussionsUrl(community.repository), icon: 'github' },
    { id: 'bug', t: 'help.bugT', d: 'help.bugD', l: 'help.bugL', href: `${repo}/issues/new?template=bug.yml`, icon: 'github' },
    { id: 'security', t: 'help.secT', d: 'help.secD', l: 'help.secL', href: `${repo}/security/advisories/new`, icon: 'github' },
  ]
  return (
    <div className="screen">
      <SectionHeader title={T.t('help.title')} sub={T.t('help.sub')} primary />
      <Section id="helpAsk" title={T.t('help.askH')}>
        <ul className={s.routes}>
          {routes.map((r) => (
            <li key={r.id}>
              <h3>{T.t(r.t)}</h3>
              <p>{T.t(r.d)}</p>
              <Button icon={r.icon} href={r.href} external>
                {T.t(r.l)}
                <span className="sr"> {T.t('help.newTab')}</span>
              </Button>
              {r.id === 'security' && (
                <a className="link" href={legalLink('security', T.lang)}>
                  {T.t('help.secMore')}
                </a>
              )}
            </li>
          ))}
        </ul>
      </Section>
      <Section id="helpFix" title={T.t('help.fixH')}>
        <div className={s.problems}>
          {PROBLEMS.map((x) => (
            <details key={x.q}>
              <summary>{T.t(x.q)}</summary>
              <p>{T.t(x.a)}</p>
              {x.link && (
                <Link className="link" href={x.link.href}>
                  {T.t(x.link.label)}
                </Link>
              )}
            </details>
          ))}
        </div>
      </Section>
      <Faq />
    </div>
  )
}