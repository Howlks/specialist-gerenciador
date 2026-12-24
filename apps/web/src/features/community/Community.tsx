'use client'
// Community showcase: packs sent as GitHub issues and approved by curation.
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { setupCode } from '@/lib/codes'
import { Button } from '@/components/Button'
import { packPath } from '../share/pack-link'
import { SubmitButton } from './SubmitButton'
import { COMMUNITY_PACKS, avatarSrc, type CommunityPack } from './data'
import s from './Community.module.css'

/** The showcase's grid of cards; the pack page's "Comunidade" tab uses it too (pack-page.md R6). */
export function CommunityGrid({ packs }: { packs: readonly CommunityPack[] }) {
  return (
    <div className={s.grid}>
      {packs.map((p) => <CommunityCard key={p.number || p.url} pack={p} />)}
    </div>
  )
}

function CommunityCard({ pack }: { pack: CommunityPack }) {
  const T = useT()
  const items = pack.items.flatMap((id) => itemById(id) ?? [])
  return (
    <article className={s.pack}>
      <h3>{pack.title}</h3>
      <div className={s.author}>
        {pack.author.avatar && <img src={avatarSrc(pack.author.avatar, 44)} alt="" width={22} height={22} loading="lazy" referrerPolicy="no-referrer" />}
        <span>
          {pack.author.login && T.t('comm.by', { x: pack.author.login })}
          {pack.createdAt && ` · ${T.data(pack.createdAt)}`}
        </span>
      </div>
      <div className={s.mini}>
        {items.map((m) => <span key={m.id}>{T.name(m)}</span>)}
      </div>
      <div className={s.actions}>
        {/* Opens the shared pack page: the seals, the items left out, the install and "make it mine" are there. */}
        <Button size="sm" variant="pri" icon="plug" href={packPath(setupCode(pack.items), pack.title)}>
          {T.t('comm.use')}
        </Button>
        <a className="link" href={pack.url} target="_blank" rel="noopener">
          {T.t('comm.seeIssue')}
        </a>
      </div>
    </article>
  )
}

/** The showcase with every approved pack; its pages show it only when there is one (community.md R8, R9). */
export function Community() {
  const T = useT()
  return (
    <>
      <CommunityGrid packs={COMMUNITY_PACKS} />
      <div className="row-btns">
        <SubmitButton />
        <span className="note">{T.t('comm.sendNote')}</span>
      </div>
    </>
  )
}
