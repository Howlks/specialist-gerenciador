'use client'
// As linhas do script de instalação deste item, no Windows ou no Mac.
import type { Item } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { ascii, dataCurta } from '@/lib/formato'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Segmentado } from '@/components/Segmentado'
import { linhasMac } from '../instalador/mac'
import { linhasWin } from '../instalador/windows'
import s from './GavetaItem.module.css'

export function SeletorSistema() {
  const T = useT()
  const { os: salvo } = useEstado()
  return (
    <Segmentado
      rotulo={T.t('set.os')}
      valor={salvo === 'mac' ? 'mac' : 'win'}
      opcoes={[
        { valor: 'win', rotulo: 'Windows' },
        { valor: 'mac', rotulo: 'Mac' },
      ]}
      aoMudar={(os) => mudarEstado((e) => ({ ...e, os }))}
    />
  )
}

export function ScriptItem({ item }: { item: Item }) {
  const T = useT()
  const { os: salvo, pc } = useEstado()
  const ctx = { T, marca: pc.brand, data: dataCurta(T.lang) }
  const linhas = salvo === 'mac' ? linhasMac(item, ctx) : linhasWin(item, ctx)
  return (
    <div>
      <div className={s.codigoCab}>
        <h3 className="h4">{T.t('dr.script')}</h3>
        <SeletorSistema />
      </div>
      <pre>{ascii(linhas.join('\n'))}</pre>
      <p className="note" style={{ marginTop: 6 }}>
        {T.t('dr.scriptNote')}
      </p>
    </div>
  )
}
