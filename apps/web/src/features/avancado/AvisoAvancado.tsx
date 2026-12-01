'use client'
// Advanced use: the risk warning for items and packs marked "avancado" in the catalog.
// Shows in the item drawer, on the pack card and in the My setup install panel, always before installing.
import { Fragment } from 'react'
import { ehAvancado, itemAvancado, packsAvancadosDo, type Item, type Pack } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { Aviso } from '@/components/Aviso'
import { useGaveta } from '../gaveta/GavetaProvider'
import s from './AvisoAvancado.module.css'

/** The full warning for an item: the risk, the network (when it opens a port), the one for advanced-use packs and the rule. */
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

/** On the pack card: the pack's risk (when it is advanced use) and the marked items it has. */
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

/** In the My setup install panel: the list of advanced-use items, with the link to each one's warning. */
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
