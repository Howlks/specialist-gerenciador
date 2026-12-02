'use client'
// Community showcase: packs sent as GitHub issues and approved by curation.
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Empty } from '@/components/Empty'
import { useSetupActions } from '../setup/useSetup'
import { SubmitButton } from './SubmitButton'
import { COMMUNITY_PACKS, type CommunityPack } from './data'
import s from './Community.module.css'

function CommunityCard({ pack }: { pack: CommunityPack }) {
  const T = useT()
  const { adicionar } = useSetupActions()
  const items = pack.itens.flatMap((id) => itemById(id) ?? [])
  return (
    <article className={s.pack}>
      <h3>{pack.titulo}</h3>
      <div className={s.autor}>
        {pack.autor.avatar && <img src={`${pack.autor.avatar}${pack.autor.avatar.includes('?') ? '&' : '?'}s=44`} alt="" width={22} height={22} loading="lazy" referrerPolicy="no-referrer" />}
        <span>
          {pack.autor.login && T.t('comm.por', { x: pack.autor.login })}
          {pack.criadoEm && ` · ${T.data(pack.criadoEm)}`}
        </span>
      </div>
      <div className={s.mini}>
        {items.map((m) => <span key={m.id}>{T.nome(m)}</span>)}
      </div>
      <div className={s.acoes}>
        <Button tamanho="sm" variante="pri" icone="plug" onClick={() => adicionar(pack.itens, pack.titulo)}>
          {T.t('comm.usar')}
        </Button>
        <a className="link" href={pack.url} target="_blank" rel="noopener">
          {T.t('comm.verIssue')}
        </a>
      </div>
    </article>
  )
}

export function Community({ limite }: { limite?: number }) {
  const T = useT()
  const list = limite ? COMMUNITY_PACKS.slice(0, limite) : COMMUNITY_PACKS
  if (!list.length) {
    return (
      <Empty>
        <span>{T.t('comm.vazio')}</span>
        <span className="note">{T.t('comm.enviarNota')}</span>
        <div className="row-btns">
          <SubmitButton pri />
        </div>
      </Empty>
    )
  }
  return (
    <>
      <div className={s.grade}>
        {list.map((p) => <CommunityCard key={p.numero || p.url} pack={p} />)}
      </div>
      <div className="row-btns">
        <SubmitButton />
        <span className="note">{T.t('comm.enviarNota')}</span>
      </div>
    </>
  )
}
