'use client'
// Sinais públicos do GitHub: estrelas, contribuidores, datas, apoio e licença.
import { LIMITE_ESTRELAS, type Item } from '@/lib/catalogo'
import { diasDesde } from '@/lib/formato'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Aviso } from '@/components/Aviso'
import { licenca } from '../explorar/filtros'
import { nivelSeg } from '../seguranca/seguranca'
import s from './Confianca.module.css'
import g from './GavetaItem.module.css'

export function Confianca({ item }: { item: Item }) {
  const T = useT()
  const L = licenca(item.gh.licenca, T)
  // "projeto novo" e "parado" já aparecem na seção de segurança quando a checagem existe
  const temSeg = !!nivelSeg(item)
  const numeros: [string, string][] = [
    [T.num(item.gh.estrelas), T.t('dr.stars')],
    [String(item.gh.contribuidores), T.t('dr.contrib')],
    [T.rel(item.gh.push), T.t('dr.updated')],
    [T.rel(item.gh.criado), T.t('dr.created')],
    [item.gh.apoio ? T.t('ui.yes') : T.t('ui.no'), T.t('dr.funding')],
    [L.t, T.t('dr.license')],
  ]
  return (
    <div className={g.secao}>
      <h3 className="h4">{T.t('dr.trust')}</h3>
      <div className={s.grade}>
        {numeros.map(([v, rotulo]) => (
          <div key={rotulo} className={s.num}>
            <b>{v}</b>
            <span>{rotulo}</span>
          </div>
        ))}
      </div>
      <p className="note">{L.d}</p>
      {item.house ? <Aviso tipo="casa">{T.t('dr.house')}</Aviso> : null}
      {!temSeg && item.gh.estrelas < LIMITE_ESTRELAS && <Aviso>{T.t('dr.new')}</Aviso>}
      {!temSeg && diasDesde(item.gh.push, T.agora) > 365 && <Aviso>{T.t('dr.stale')}</Aviso>}
    </div>
  )
}
