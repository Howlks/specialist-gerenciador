'use client'
// Uso avançado: o aviso de risco de itens e packs marcados com "avancado" no catálogo.
// Aparece na gaveta do item, no cartão do pack e no painel de instalação do Meu setup, sempre antes de instalar.
import { Fragment } from 'react'
import { ehAvancado, itemAvancado, packsAvancadosDo, type Item, type Pack } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { Aviso } from '@/components/Aviso'
import { useGaveta } from '../gaveta/GavetaProvider'
import s from './AvisoAvancado.module.css'

/** O aviso completo de um item: o risco, a rede (quando ele abre uma porta), o dos packs de uso avançado e a regra. */
export function AvisoAvancado({ item }: { item: Item }) {
  const T = useT()
  const packs = packsAvancadosDo(item.id)
  if (!ehAvancado(item) && !packs.length) return null
  const rede = T.tx(item, 'rede')
  return (
    <Aviso tipo="no">
      <div className={s.corpo} role="note" aria-label={T.t('adv.h')}>
        <b>{T.t('adv.h')}</b>
        {ehAvancado(item) && <p>{T.tx(item, 'risco')}</p>}
        {packs.map((p) => (
          <p key={p.id}>
            <b>{T.tx(p, 'name')}:</b> {T.tx(p, 'risco')}
          </p>
        ))}
        {rede && (
          <p>
            <b>{T.t('adv.net')}</b> {rede}
          </p>
        )}
        <p className="note">{T.t('adv.foot')}</p>
      </div>
    </Aviso>
  )
}

function Links({ itens }: { itens: Item[] }) {
  const T = useT()
  const { abrirItem } = useGaveta()
  return itens.map((m, i) => (
    <Fragment key={m.id}>
      {i > 0 && ', '}
      <button type="button" className="link" onClick={() => abrirItem(m.id)}>
        {T.nome(m)}
      </button>
    </Fragment>
  ))
}

/** No cartão do pack: o risco do pack (quando ele é de uso avançado) e os itens marcados que ele tem. */
export function AvisoPackAvancado({ pack, itens }: { pack: Pack; itens: Item[] }) {
  const T = useT()
  const marcados = itens.filter(ehAvancado)
  if (!ehAvancado(pack) && !marcados.length) return null
  return (
    <Aviso tipo="no">
      <div className={s.corpo}>
        <b>{T.t('adv.h')}</b>
        {ehAvancado(pack) && <p>{T.tx(pack, 'risco')}</p>}
        {marcados.length > 0 && (
          <p>
            <Rico texto={T.t('adv.items')} pecas={{ x: <Links itens={marcados} /> }} />
          </p>
        )}
      </div>
    </Aviso>
  )
}

/** No painel de instalação do Meu setup: a lista dos itens de uso avançado, com o link para o aviso de cada um. */
export function AvisoSetupAvancado({ itens }: { itens: Item[] }) {
  const T = useT()
  const marcados = itens.filter(itemAvancado)
  if (!marcados.length) return null
  return (
    <Aviso tipo="no">
      <Rico texto={T.t('adv.setup')} pecas={{ x: <Links itens={marcados} /> }} />
    </Aviso>
  )
}
