'use client'
// Pack card: theme, items (marking what is already installed or in the setup), whether it runs on the PC and plug in.
import { Fragment, type CSSProperties } from 'react'
import { CATALOGO, corItem, corTema, ehAvancado, itemPorId, type Pack } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { Aviso } from '@/components/Aviso'
import { Botao, classesBotao } from '@/components/Botao'
import { Icone } from '@/components/Icone'
import { Tag, TagTema } from '@/components/Tag'
import { AvisoPackAvancado } from '../avancado/AvisoAvancado'
import { LinksApp } from '../app/LinksApp'
import { useTemApp } from '../app/useTemApp'
import { useGaveta } from '../gaveta/GavetaProvider'
import { useInstalados } from '../instalados/useInstalados'
import { LinhaVeredito } from '../meu-pc/LinhaVeredito'
import { useVeredito } from '../meu-pc/usePC'
import { vereditoPack } from '../meu-pc/veredito'
import { comRisco } from '../seguranca/seguranca'
import { useAcoesSetup } from '../setup/useSetup'
import { videosDoPack } from '@specialist-agent/core/midia'
import { Videos } from '../midia/CartaoVideo'
import { Previa } from '../midia/Previa'
import m from '../midia/Midia.module.css'
import s from './CartaoPack.module.css'

function Progresso({ n, total }: { n: number; total: number }) {
  const T = useT()
  const rotulo = T.t('pk.prog', { n, tot: total })
  return (
    <div className={s.progresso}>
      <div className={s.barra} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n} aria-label={rotulo}>
        <i style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }} />
      </div>
      <span>{rotulo}</span>
    </div>
  )
}

/** nivel: the pack title is h3 below an h2, or h4 inside a group by theme (h3). */
export function CartaoPack({ pack, nivel = 3 }: { pack: Pack; nivel?: 3 | 4 }) {
  const H = `h${nivel}` as const
  const filho = (nivel + 1) as 4 | 5
  const T = useT()
  const { setup } = useEstado()
  const instalado = useInstalados()
  const vered = useVeredito()
  const temApp = useTemApp()
  const { abrirItem } = useGaveta()
  const { adicionar } = useAcoesSetup()
  const itens = pack.mods.flatMap((id) => itemPorId(id) ?? [])
  const faltam = itens.filter((m) => !instalado(m.id))
  const nInst = itens.length - faltam.length
  const k = vereditoPack(itens.map((m) => vered(m).k))
  const risco = comRisco(itens)
  const fazer = (faltam.length ? faltam : itens).map((m) => m.id)
  const frase = T.tx(pack, 'pitch')
  const nome = T.tx(pack, 'name')
  return (
    <article className={s.pack} id={`pack-${pack.id}`}>
      <div className={s.topo}>
        {CATALOGO.temas[pack.tema] && <TagTema cor={corTema(pack.tema)}>{T.temaL(pack.tema)}</TagTema>}
        {pack.house ? <Tag tipo="casa">{T.t('tag.housePack')}</Tag> : null}
        {ehAvancado(pack) || itens.some(ehAvancado) ? <Tag tipo="avancado">{T.t('adv.tag')}</Tag> : null}
      </div>
      <H className={s.nome}>{nome}</H>
      {frase && <p className={s.frase}>{frase}</p>}
      <p className={`note ${s.objetivo}`}>{T.tx(pack, 'goal')}</p>
      <div className={s.mini}>
        {itens.map((m) => {
          const inst = !!instalado(m.id)
          const sel = setup.includes(m.id)
          return (
            <span key={m.id} className={inst ? s.inst : sel ? s.sel : undefined} style={{ '--c': corItem(m) } as CSSProperties}>
              {inst ? <Icone nome="check" /> : <i />}
              {T.nome(m)}
              {inst ? <span className="sr"> ({T.t('mk.inst')})</span> : sel ? <span className="sr"> ({T.t('mk.sel')})</span> : null}
            </span>
          )
        })}
      </div>
      <LinhaVeredito k={k} texto={T.t(`pk.${k}`)} />
      <AvisoPackAvancado pack={pack} itens={itens} />
      {risco.length > 0 && (
        <Aviso tipo="no">
          <Rico
            texto={T.t('seg.packRisk')}
            pecas={{
              x: risco.map((m, i) => (
                <Fragment key={m.id}>
                  {i > 0 && ', '}
                  <button type="button" className="link" onClick={() => abrirItem(m.id)}>
                    {T.nome(m)}
                  </button>
                </Fragment>
              )),
            }}
          />
        </Aviso>
      )}
      <details className={m.mais}>
        <summary>{T.t('pv.more')}</summary>
        <div className={m.maisCorpo}>
          <Previa
            previa={pack.previa}
            id={`previa-pack-${pack.id}`}
            nivel={filho}
            resumo={T.t('pv.emptyPack', { n: itens.length, lista: itens.map((x) => T.nome(x)).join(', '), goal: T.tx(pack, 'goal') })}
          />
          <Videos videos={videosDoPack(pack, itens, T.lang)} id={`videos-pack-${pack.id}`} nivel={filho} />
        </div>
      </details>
      {nInst > 0 && <Progresso n={nInst} total={itens.length} />}
      <div className={s.acoes}>
        {!faltam.length ? (
          <span className={classesBotao('feito', 'sm')}>
            <Icone nome="check" />
            {T.t('pk.allInst')}
          </span>
        ) : (
          <Botao tamanho="sm" variante="pri" icone="plug" onClick={() => adicionar(faltam.map((m) => m.id), nome)}>
            {nInst ? T.tn('pk.addMiss', faltam.length) : T.t('pk.plug')}
          </Botao>
        )}
      </div>
      {temApp && (
        <LinksApp
          ids={faltam.length ? fazer : []}
          combo={faltam.length === itens.length ? pack.id : undefined}
          remover={nInst ? itens.filter((m) => instalado(m.id)).map((m) => m.id) : undefined}
        />
      )}
    </article>
  )
}
