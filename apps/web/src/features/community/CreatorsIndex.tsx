'use client'
// /creators (docs/specs/site/creator-page.md R8, R9): every creator of the catalog videos, with a language filter, and
// the people who contributed, each with links to what they really have on the site. Build data only, nothing fetched.
import { useState } from 'react'
import Link from '@/components/SiteLink'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { itemById } from '@/lib/catalog'
import { setupCode } from '@/lib/codes'
import { itemRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { Chip, Chips } from '@/components/Chip'
import { Section, SectionHeader } from '@/components/Section'
import { TIPS } from '../drawer/CommunityTips'
import { COMMUNITY_PROFILES } from '../profiles/data'
import { packPath } from '../share/pack-link'
import { Creators } from './Creators'
import { CREATORS } from './creator-pages'
import { COMMUNITY_PACKS, avatarSrc } from './data'
import { communityPeople, type Person } from './people'
import { suggestVideoUrl } from './submit'
import s from './CommunityHub.module.css'

const LANGS = ['', 'pt', 'en'] as const

/** `people` defaults to the build data; the tests pass their own list. */
export function CreatorsIndex({ people: given }: { people?: readonly Person[] } = {}) {
  const T = useT()
  const config = useConfig()
  const [lang, setLang] = useState<(typeof LANGS)[number]>('')
  const people = given ?? communityPeople(config.contributors, { packs: COMMUNITY_PACKS, profiles: COMMUNITY_PROFILES, tips: TIPS.tips })
  const inLang = (l: string) => (l ? CREATORS.filter((c) => c.lang === l) : CREATORS)
  return (
    <div className="screen">
      <SectionHeader title={T.t('cr.h')} sub={T.t('cr.sub')} primary />
      <Section id="crVideos" title={T.t('hub.crH')} sub={T.t('hub.crSub')}>
        <Chips label={T.t('cr.langAria')}>
          {LANGS.map((l) => (
            <Chip key={l} active={lang === l} onClick={() => setLang(l)} count={inLang(l).length}>
              {T.t(l === 'pt' ? 'cr.pt' : l === 'en' ? 'cr.en' : 'cr.all')}
            </Chip>
          ))}
        </Chips>
        <Creators key={lang} list={inLang(lang)} everyone />
        <div className={s.invite}>
          <p>{T.t('cr.videoInvite')}</p>
          <Button icon="github" href={suggestVideoUrl(config.community.repository)} external rel="noopener noreferrer">
            {T.t('hub.part.video')}
            <span className="sr"> {T.t('hub.newTab')}</span>
          </Button>
        </div>
      </Section>
      <Section id="crPeople" title={T.t('hub.contribH')} sub={T.t('cr.peopleSub')}>
        {people.length > 0 && (
          <ul className={s.creators}>
            {people.map((p) => (
              <PersonCard key={p.login} person={p} />
            ))}
          </ul>
        )}
        <div className={s.invite}>
          <p>{T.t('cr.peopleInvite')}</p>
          <Button href="/community#hubTakePart" icon="people">
            {T.t('hub.partH')}
          </Button>
        </div>
      </Section>
    </div>
  )
}

function PersonCard({ person: p }: { person: Person }) {
  const T = useT()
  return (
    <li className={s.creator}>
      <a className={s.face} href={`https://github.com/${p.login}`} target="_blank" rel="noopener noreferrer">
        {p.avatar ? <img src={avatarSrc(p.avatar, 80)} alt="" width={40} height={40} loading="lazy" referrerPolicy="no-referrer" /> : <span className={s.noAvatar} aria-hidden="true" />}
        <span className={s.creatorName}>{p.login}</span>
        <span className="sr"> {T.t('hub.newTab')}</span>
      </a>
      <span className={s.creatorMeta}>{p.roles.map((r) => T.t(`hub.role.${r}`)).join(' · ')}</span>
      {p.packs.length + p.profiles.length + p.tips.length > 0 && (
        <ul className={s.work}>
          {p.packs.map((x) => (
            <li key={x.url}>
              {T.t('cr.pack')}{' '}
              <Link className="link" href={packPath(setupCode(x.items), x.title)}>
                {x.title}
              </Link>
            </li>
          ))}
          {p.profiles.map((x) => (
            <li key={x.url}>
              {T.t('cr.profile')}{' '}
              <Link className="link" href={packPath(x.code)}>
                {x.profile.name}
              </Link>
            </li>
          ))}
          {p.tips.map((x) => {
            const item = itemById(x.about.id)
            return (
              item && (
                <li key={x.url}>
                  {T.t('cr.tip')}{' '}
                  <Link className="link" href={itemRoute(item.id)}>
                    {T.name(item)}
                  </Link>
                </li>
              )
            )
          })}
        </ul>
      )}
    </li>
  )
}
