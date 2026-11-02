'use client'
// "Já tenho": marcar à mão o que já está instalado, ou o que o app conectado informa.
import { itemPorId, type Item } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import { usePonte } from '../app-ponte/PonteProvider'
import { rotuloInstalado } from '../instalados/MarcasItem'
import s from './JaTenho.module.css'

export function JaTenho({ item }: { item: Item }) {
  const T = useT()
  const avisar = useToast()
  const ponte = usePonte()
  const { have } = useEstado()
  const doApp = ponte.on ? ponte.itens[item.id] : undefined
  if (doApp) {
    const info = { src: 'app' as const, st: doApp.status, on: doApp.ativo, v: doApp.versao }
    return (
      <div className={`${s.caixa} ${s.sim}`}>
        <div>
          <b>{rotuloInstalado(info, T)}</b>
          <span className="note">{T.t('have.fromApp') + (doApp.versao ? ' · ' + T.t('mk.ver', { v: doApp.versao }) : '')}</span>
        </div>
        {doApp.status === 'atualizar' && (
          <Botao tamanho="sm" variante="pri" icone="refresh" onClick={() => void ponte.enviar([item.id])}>
            {T.t('app.update')}
          </Botao>
        )}
      </div>
    )
  }
  const tem = have.includes(item.id)
  const alternar = () => {
    const m = itemPorId(item.id)
    if (!m) return
    mudarEstado((e) => ({ ...e, have: tem ? e.have.filter((x) => x !== item.id) : [...e.have, item.id] }))
    avisar(T.t(tem ? 'toast.haveOff' : 'toast.haveOn', { x: T.nome(m) }))
  }
  return (
    <div className={[s.caixa, tem && s.sim].filter(Boolean).join(' ')}>
      <div>
        <b>{T.t(tem ? 'have.yes' : 'have.q')}</b>
        <span className="note">{T.t('have.note')}</span>
      </div>
      <Botao tamanho="sm" icone={tem ? 'check' : 'have'} aria-pressed={tem} onClick={alternar}>
        {T.t('have.btn')}
      </Botao>
    </div>
  )
}
