'use client'
// The community page (docs/specs/site/community-hub.md): the showcase only with packs, otherwise the invitation to send
// the first one; the creators from the catalog videos; the shared packs always; the discussions, Discord and the
// contributors only when their config or data is there. Outside links only, no widget or script.
import Link from 'next/link'
import { ITEMS } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Section, SectionHeader } from '@/components/Section'
import { Community } from './Community'
import { Creators } from './Creators'
import { creatorsOf } from './creator-list'
import { COMMUNITY_PACKS, avatarSrc } from './data'
import { DISCUSSION_LINKS, discussionsUrl, type Contributor } from './hub'
import { SubmitButton } from './SubmitButton'
import s from './CommunityHub.module.css'

/** The creators of the catalog videos, read once at build time (R15). */
const CREATORS = creatorsOf(ITEMS)

/** Every outside link of the page: a new tab, no opener and no referrer (R11). */
const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const

function Contributors({ list }: { list: Contributor[] }) {
  const T = useT()
  return (
    <ul className={s.people}>
      {list.map((c) => (
        <li key={c.login}>
          <a className={s.person} href={`https://github.com/${c.login}`} {...OUT}>
            {c.avatar ? <img src={avatarSrc(c.avatar, 64)} alt="" width={32} height={32} loading="lazy" referrerPolicy="no-referrer" /> : <span className={s.noAvatar} aria-hidden="true" />}
            <span className={s.login}>{c.login}</span>{' '}
            <span className={s.roles}>
              {c.roles.map((r, i) => (
                <span key={r}>
                  {i > 0 && <span className="sr">, </span>}
                  {T.t(r === 'code' ? 'hub.role.code' : 'hub.role.pack')}
                </span>
              ))}
            </span>
            <span className="sr"> {T.t('hub.newTab')}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function CommunityHub() {
  const T = useT()
  const packs = COMMUNITY_PACKS.length
  const creators = CREATORS
  const config = useConfig()
  const discussions = config.comunidade.giscus.repo
  const discord = config.comunidade.discord
  const contributors = config.contributors
  return (
    <div className="screen">
      <SectionHeader title={T.t('hub.h')} sub={T.t('hub.sub')} primary />
      {packs > 0 && (
        <Section id="hubShowcase" title={T.t('hub.showcaseH')} sub={T.t('hub.showcaseSub')}>
          <Community />
        </Section>
      )}
      {creators.length > 0 && (
        <Section id="hubCreators" title={T.t('hub.crH')} sub={T.t('hub.crSub')}>
          <Creators list={creators} />
        </Section>
      )}
      {packs === 0 && (
        <Section id="hubSubmit" title={T.t('hub.submitH')} sub={T.t('hub.submitSub')}>
          <div className="row-btns">
            <SubmitButton pri />
            <span className="note">{T.t('comm.sendNote')}</span>
          </div>
        </Section>
      )}
      <Section id="hubShared" title={T.t('hub.sharedH')} sub={T.t('hub.sharedSub')}>
        <div className="row-btns">
          {/* The shared pack page (site/shared-pack.md): the code opens there, with its preview, before going into the setup. */}
          <Button href="/pack" variant="pri" icon="plug">
            {T.t('hub.sharedPaste')}
          </Button>
          <Link className="link" href="/setup">
            {T.t('hub.sharedOwn')}
          </Link>
        </div>
      </Section>
      {/* The profile showcase links from here, never from a new header entry (planned/profile-showcase.md R10). */}
      <Section id="hubProfiles" title={T.t('pf.linkH')} sub={T.t('pf.linkSub')}>
        <div className="row-btns">
          <Button href="/profiles" icon="list">
            {T.t('pf.linkBtn')}
          </Button>
        </div>
      </Section>
      {discussions && (
        <Section id="hubDiscussions" title={T.t('hub.discH')} sub={T.t('hub.discSub')}>
          <div className={s.links}>
            <Button href={discussionsUrl(discussions)} external rel={OUT.rel} variant="pri" icon="github">
              {T.t('hub.discOpen')}
              <span className="sr"> {T.t('hub.newTab')}</span>
            </Button>
            {DISCUSSION_LINKS.map((c) => (
              <a key={c.category} className={s.chip} href={discussionsUrl(discussions, config.discussions[c.category])} {...OUT}>
                {T.t(c.text)}
                <span className="sr"> {T.t('hub.newTab')}</span>
              </a>
            ))}
          </div>
        </Section>
      )}
      {discord && (
        <Section id="hubDiscord" title={T.t('hub.discordH')} sub={T.t('hub.discordSub')}>
          <div className={s.links}>
            <Button href={discord} external rel={OUT.rel} variant="pri" icon="people">
              {T.t('hub.discordJoin')}
              <span className="sr"> {T.t('hub.newTab')}</span>
            </Button>
          </div>
        </Section>
      )}
      {contributors && contributors.length > 0 && (
        <Section id="hubContributors" title={T.t('hub.contribH')} sub={T.t('hub.contribSub')}>
          <Contributors list={contributors} />
        </Section>
      )}
      {/* Later sections go here, in this order: tips (planned/community-tips.md), supporters (site/support.md) and numbers
          (operations/numbers-dashboard.md). The newsletter and the profile pages link from this page, not from the header. */}
    </div>
  )
}
