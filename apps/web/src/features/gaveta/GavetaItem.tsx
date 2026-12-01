'use client'
// The drawer with everything about an item: what it does, whether it runs on the PC, security, GitHub signals, spec sheet and script.
import type { CSSProperties } from 'react'
import { itemPorId, type Item } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { BotaoFechar } from '@/components/BotaoFechar'
import { Gaveta } from '@/components/Gaveta'
import { useTemApp } from '../app/useTemApp'
import { LinksApp } from '../app/LinksApp'
import { AvisoAvancado } from '../avancado/AvisoAvancado'
import { Cabos } from '../catalogo/Cabos'
import { TagsItem } from '../catalogo/CartaoItem'
import { MarcasItem } from '../instalados/MarcasItem'
import { useJanelas } from '../janelas/JanelasProvider'
import { COR_VEREDITO } from '../meu-pc/veredito'
import { useVeredito } from '../meu-pc/usePC'
import { SecaoSeguranca } from '../seguranca/SecaoSeguranca'
import { SeloSeguranca } from '../seguranca/SeloSeguranca'
import { useAcoesSetup } from '../setup/useSetup'
import { videosParaMostrar } from '@specialist-agent/core/midia'
import { Videos } from '../midia/CartaoVideo'
import { Previa } from '../midia/Previa'
import { Afiliados } from './Afiliados'
import { Comentarios } from './Comentarios'
import { Confianca } from './Confianca'
import { FichaItem } from './FichaItem'
import { JaTenho } from './JaTenho'
import { ScriptItem } from './ScriptItem'
import { useGaveta } from './GavetaProvider'
import s from './GavetaItem.module.css'

function Conteudo({ item, fechar }: { item: Item; fechar: () => void }) {
  const T = useT()
  const { setup } = useEstado()
  const { abrir } = useJanelas()
  const { alternar } = useAcoesSetup()
  const temApp = useTemApp()
  const v = useVeredito()(item)
  const ligado = setup.includes(item.id)
  const poderes = T.poderes(item)
  return (
    <>
      <div className={s.cab}>
        <div>
          <div className={s.tags}>
            <TagsItem item={item} />
            <SeloSeguranca item={item} />
          </div>
          <h2>{T.nome(item)}</h2>
          <a className={s.repo} href={`https://github.com/${item.repo}`} target="_blank" rel="noopener">
            github.com/{item.repo}
          </a>
        </div>
        <BotaoFechar aoClicar={fechar} rotulo={T.t('ui.close')} />
      </div>
      <span className={s.fita}>{T.tx(item, 'sub')}</span>
      <p>{T.tx(item, 'what')}</p>
      {poderes.length > 0 && (
        <ul className={s.poderes}>
          {poderes.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      <Previa previa={item.previa} id={`previa-${item.id}`} resumo={T.t('pv.emptyItem', { tipo: T.kindL(item.kind), what: T.tx(item, 'what') })} />
      <Videos videos={videosParaMostrar(item.videos, T.lang)} id={`videos-${item.id}`} />
      <AvisoAvancado item={item} />
      <Cabos env={item.env} />
      <MarcasItem id={item.id} />
      <div className={s.caixa} style={{ '--vc': COR_VEREDITO[v.k] } as CSSProperties}>
        <b>{v.t}</b>
        <span>{v.d}</span>
        {(item.env.includes('app') || item.req.from) && (
          <button type="button" className="link" onClick={() => abrir('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      <Afiliados item={item} v={v} />
      <div className="row-btns">
        <Botao variante="pri" icone={ligado ? 'check' : 'plug'} onClick={() => alternar(item.id)}>
          {T.t(ligado ? 'dr.plugged' : 'dr.plug')}
        </Botao>
        <Botao icone="ext" href={`https://github.com/${item.repo}`} externo>
          {T.t('dr.github')}
        </Botao>
      </div>
      {temApp && <LinksApp ids={[item.id]} pergunta remover={[item.id]} />}
      <JaTenho item={item} />
      <SecaoSeguranca item={item} />
      <Confianca item={item} />
      <FichaItem item={item} />
      <ScriptItem item={item} />
      <Comentarios item={item} />
    </>
  )
}

export function GavetaItem() {
  const T = useT()
  const { itemId, fecharItem } = useGaveta()
  const item = itemId ? itemPorId(itemId) : undefined
  return (
    <Gaveta aberta={!!item} aoFechar={fecharItem} rotulo={T.t('dr.aria')} chave={itemId || ''}>
      {item && <Conteudo item={item} fechar={fecharItem} />}
    </Gaveta>
  )
}
