'use client'
// Vitrine da comunidade: packs enviados como issue no GitHub e aprovados pela curadoria.
import { itemPorId } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Vazio } from '@/components/Vazio'
import { useAcoesSetup } from '../setup/useSetup'
import { BotaoEnviar } from './BotaoEnviar'
import { PACKS_COMUNIDADE, type PackComunidade } from './dados'
import s from './Comunidade.module.css'

function CartaoComunidade({ pack }: { pack: PackComunidade }) {
  const T = useT()
  const { adicionar } = useAcoesSetup()
  const itens = pack.itens.flatMap((id) => itemPorId(id) ?? [])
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
        {itens.map((m) => <span key={m.id}>{T.nome(m)}</span>)}
      </div>
      <div className={s.acoes}>
        <Botao tamanho="sm" variante="pri" icone="plug" onClick={() => adicionar(pack.itens, pack.titulo)}>
          {T.t('comm.usar')}
        </Botao>
        <a className="link" href={pack.url} target="_blank" rel="noopener">
          {T.t('comm.verIssue')}
        </a>
      </div>
    </article>
  )
}

export function Comunidade({ limite }: { limite?: number }) {
  const T = useT()
  const lista = limite ? PACKS_COMUNIDADE.slice(0, limite) : PACKS_COMUNIDADE
  if (!lista.length) {
    return (
      <Vazio>
        <span>{T.t('comm.vazio')}</span>
        <span className="note">{T.t('comm.enviarNota')}</span>
        <div className="row-btns">
          <BotaoEnviar pri />
        </div>
      </Vazio>
    )
  }
  return (
    <>
      <div className={s.grade}>
        {lista.map((p) => <CartaoComunidade key={p.numero || p.url} pack={p} />)}
      </div>
      <div className="row-btns">
        <BotaoEnviar />
        <span className="note">{T.t('comm.enviarNota')}</span>
      </div>
    </>
  )
}
