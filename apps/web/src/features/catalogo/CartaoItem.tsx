'use client'
// Cartão de um item do catálogo: clicar abre a gaveta de detalhes; "Plugar" põe no Meu setup.
import type { ReactNode } from 'react'
import { LIMITE_ESTRELAS, itemAvancado, type Item } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import { Tag } from '@/components/Tag'
import { useGaveta } from '../gaveta/GavetaProvider'
import { MarcasItem } from '../instalados/MarcasItem'
import { LinhaVeredito } from '../meu-pc/LinhaVeredito'
import { useVeredito } from '../meu-pc/usePC'
import { SeloSeguranca } from '../seguranca/SeloSeguranca'
import { useAcoesSetup } from '../setup/useSetup'
import { Cabos } from './Cabos'
import s from './CartaoItem.module.css'

export function TagsItem({ item }: { item: Item }) {
  const T = useT()
  return (
    <>
      <Tag>{T.kindL(item.kind)}</Tag>
      {item.official ? <Tag tipo="oficial">{T.t('tag.official')}</Tag> : null}
      {item.house ? <Tag tipo="casa">{T.t('tag.house')}</Tag> : null}
      {item.gh.estrelas < LIMITE_ESTRELAS && <Tag tipo="novo">{T.t('tag.new')}</Tag>}
      {itemAvancado(item) && <Tag tipo="avancado">{T.t('adv.tag')}</Tag>}
    </>
  )
}

export function CartaoItem({ item }: { item: Item }) {
  const T = useT()
  const { setup } = useEstado()
  const { abrirItem } = useGaveta()
  const { alternar } = useAcoesSetup()
  const v = useVeredito()(item)
  const ligado = setup.includes(item.id)
  const nome = T.nome(item)
  return (
    <article className={[s.cartao, ligado && s.ligado].filter(Boolean).join(' ')} onClick={() => abrirItem(item.id)}>
      <div className={s.topo}>
        <TagsItem item={item} />
        <button
          type="button"
          className={s.plug}
          aria-pressed={ligado}
          aria-label={T.t(ligado ? 'card.unplugAria' : 'card.plugAria', { x: nome })}
          onClick={(e) => {
            e.stopPropagation()
            alternar(item.id)
          }}
        >
          <Icone nome={ligado ? 'check' : 'plug'} />
          {T.t(ligado ? 'card.plugged' : 'card.plug')}
        </button>
      </div>
      <button type="button" className={s.nome} onClick={(e) => (e.stopPropagation(), abrirItem(item.id))}>
        {nome}
      </button>
      <div className={s.repo}>{item.repo}</div>
      <span className={s.fita}>{T.tx(item, 'sub')}</span>
      <p className={s.oque}>{T.tx(item, 'what')}</p>
      <Cabos env={item.env} />
      <div className={s.numeros}>
        <span title={T.t('st.stars')}>
          <Icone nome="star" />
          {T.num(item.gh.estrelas)}
        </span>
        <span title={T.t('st.contrib')}>
          <Icone nome="people" />
          {item.gh.contribuidores}
        </span>
        <span title={T.t('st.updated')}>
          <Icone nome="clock" />
          {T.rel(item.gh.push)}
        </span>
      </div>
      <div className={s.pe}>
        <LinhaVeredito k={v.k} texto={v.t} dica={v.d} />
        <SeloSeguranca item={item} />
      </div>
      <MarcasItem id={item.id} />
    </article>
  )
}

export function GradeItens({ children }: { children: ReactNode }) {
  return <div className={s.grade}>{children}</div>
}
