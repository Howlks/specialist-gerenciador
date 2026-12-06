'use client'
// Community showcase: packs sent as GitHub issues and approved by curation.
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Empty } from '@/components/Empty'
import { useSetupActions } from '../setup/useSetup'
import { SubmitButton } from './SubmitButton'
import { COMMUNITY_PACKS, avatarSrc, type CommunityPack } from './data'
import s from './Community.module.css'

/** The showcase's grid of cards; the pack page's "Comunidade" tab uses it too (pack-page.md R6). */
export function CommunityGrid({ packs }: { packs: readonly CommunityPack[] }) {
  return (
    <div className={s.grid}>
      {packs.map((p) => <CommunityCard key={p.numero || p.url} pack={p} />)}
    </div>
  )
}

function CommunityCard({ pack }: { pack: CommunityPack }) {
  const T = useT()
  const { add } = useSetupActions()
  const items = pack.itens.flatMap((id) => itemById(id) ?? [])
  return (
    <article className={s.pack}>
      <h3>{pack.titulo}</h3>
      <div className={s.author}>
        {pack.autor.avatar && <img src={avatarSrc(pack.autor.avatar, 44)} alt="" width={22} height={22} loading="lazy" referrerPolicy="no-referrer" />}
        <span>
          {pack.autor.login && T.t('comm.by', { x: pack.autor.login })}
          {pack.criadoEm && ` · ${T.data(pack.criadoEm)}`}
        </span>
      </div>
      <div className={s.mini}>
        {items.map((m) => <span key={m.id}>{T.name(m)}</span>)}
      </div>
      <div className={s.actions}>
        <Button size="sm" variant="pri" icon="plug" onClick={() => add(pack.itens, pack.titulo)}>
          {T.t('comm.use')}
        </Button>
        <a className="link" href={pack.url} target="_blank" rel="noopener">
          {T.t('comm.seeIssue')}
        </a>
      </div>
    </article>
  )
}

export function Community({ limit }: { limit?: number }) {
  const T = useT()
  const list = limit ? COMMUNITY_PACKS.slice(0, limit) : COMMUNITY_PACKS
  if (!list.length) {
    return (
      <Empty>
        <span>{T.t('comm.empty')}</span>
        <span className="note">{T.t('comm.sendNote')}</span>
        <div className="row-btns">
          <SubmitButton pri lg />
        </div>
      </Empty>
    )
  }
  return (
    <>
      <CommunityGrid packs={list} />
      <div className="row-btns">
        <SubmitButton />
        <span className="note">{T.t('comm.sendNote')}</span>
      </div>
    </>
  )
}
