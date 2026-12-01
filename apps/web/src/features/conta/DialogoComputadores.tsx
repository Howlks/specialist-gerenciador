'use client'
// "Seus computadores": each PC with the app, the system, when it was seen and what is installed.
import { itemPorId } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Dialogo } from '@/components/Dialogo'
import { useConta } from './ContaProvider'
import s from './DialogoComputadores.module.css'

export function DialogoComputadores({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const T = useT()
  const conta = useConta()
  return (
    <Dialogo aberto={aberto} aoFechar={fechar} titulo={T.t('conta.computadores')}>
      {conta.dispositivos.length === 0 && <p className="note">{T.t('conta.semComputador')}</p>}
      <ul className={s.lista}>
        {conta.dispositivos.map((d) => {
          const itens = Object.values(d.instalados)
          return (
            <li key={d.id} className={s.pc}>
              <b>{d.nome}</b>
              <span className="note">
                {[T.t(`conta.so.${d.so}`), T.t('conta.visto', { x: T.rel(d.vistoEm) }), d.app ? T.t('conta.versaoApp', { v: d.app }) : ''].filter(Boolean).join(' · ')}
              </span>
              <details>
                <summary>{T.tn('conta.itens', itens.length)}</summary>
                <ul className={s.itens}>
                  {itens.map((x) => {
                    const m = x.itemId ? itemPorId(x.itemId) : undefined
                    return <li key={x.chave}>{(m ? T.nome(m) : x.nome) + (x.versao ? ` · ${x.versao}` : '') + (x.ativo ? '' : ` (${T.t('mk.st.off')})`)}</li>
                  })}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>
    </Dialogo>
  )
}
