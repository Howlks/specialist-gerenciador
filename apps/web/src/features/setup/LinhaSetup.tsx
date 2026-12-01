'use client'
// A My setup row: name, where it comes from, whether it runs on the PC, marks and "Mais detalhes".
import { itemPorId, type Item } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { BotaoFechar } from '@/components/BotaoFechar'
import { useGaveta } from '../gaveta/GavetaProvider'
import { comoUsar } from '../instalador/comum'
import { MarcasItem, NotaMarcas } from '../instalados/MarcasItem'
import { useInstalados } from '../instalados/useInstalados'
import { LinhaVeredito } from '../meu-pc/LinhaVeredito'
import { useVeredito } from '../meu-pc/usePC'
import { linkTutorial } from './youtube'
import { plataformaDoVideo, videosParaMostrar } from '@specialist-agent/core/midia'
import { useAcoesSetup } from './useSetup'
import s from './LinhaSetup.module.css'

function MaisDetalhes({ item }: { item: Item }) {
  const T = useT()
  const { os, pc } = useEstado()
  const { abrirItem } = useGaveta()
  const poderes = T.poderes(item)
  const uso = comoUsar(item, os === 'mac' ? 'mac' : 'win', { T, marca: pc.brand })
  const nota = T.tx(item, 'note')
  const tutorial = linkTutorial(videosParaMostrar(item.videos, T.lang).find((v) => plataformaDoVideo(v.url) === 'youtube')?.url, item.name)
  return (
    <details className={s.mais}>
      <summary>{T.t('set.detMore')}</summary>
      <div className={s.maisCorpo}>
        <div>
          <span className="lbl">{T.t('set.detPowers')}</span>
          {poderes.length ? (
            <ul className={s.poderes}>
              {poderes.map((x) => <li key={x}>{x}</li>)}
            </ul>
          ) : (
            <p>{T.tx(item, 'what')}</p>
          )}
        </div>
        {poderes.length > 0 && <p className="note">{T.tx(item, 'what')}</p>}
        {uso && (
          <div>
            <span className="lbl">{T.t('set.detHow')}</span>
            <p>{uso}</p>
          </div>
        )}
        {nota && (
          <div>
            <span className="lbl">{T.t('set.detNote')}</span>
            <p className="note">{nota}</p>
          </div>
        )}
        <div className="row-btns">
          <Botao tamanho="sm" icone="play" href={tutorial.url} externo>
            {T.t(tutorial.temVideo ? 'set.detVideo' : 'set.detSearch')}
          </Botao>
          <Botao tamanho="sm" onClick={() => abrirItem(item.id)}>
            {T.t('set.detAll')}
          </Botao>
        </div>
      </div>
    </details>
  )
}

export function LinhaSetup({ item, puxadoPor }: { item: Item; puxadoPor?: string }) {
  const T = useT()
  const { incl } = useEstado()
  const { abrirItem } = useGaveta()
  const { alternar } = useAcoesSetup()
  const instalado = useInstalados()(item.id)
  const v = useVeredito()(item)
  const pai = puxadoPor ? itemPorId(puxadoPor) : undefined
  return (
    <div className={s.linha}>
      <div className={s.corpo}>
        <button type="button" className={s.nome} onClick={() => abrirItem(item.id)}>
          {T.nome(item)}
        </button>
        <small>
          {T.kindL(item.kind)} · {item.repo}
          {pai && <> · <span className={s.dep}>{T.t('set.depOf', { x: T.nome(pai) })}</span></>}
        </small>
        <LinhaVeredito k={v.k} texto={v.t} dica={v.d} />
        <MarcasItem id={item.id} semSetup depois={instalado && !incl ? <NotaMarcas>{T.t('set.skippedShort')}</NotaMarcas> : undefined} />
        <MaisDetalhes item={item} />
      </div>
      {!pai && <BotaoFechar pequeno rotulo={T.t('card.unplugAria', { x: T.nome(item) })} aoClicar={() => alternar(item.id)} />}
    </div>
  )
}
