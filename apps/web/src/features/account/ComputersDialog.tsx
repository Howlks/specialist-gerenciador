'use client'
// "Seus computadores": each PC with the app, the system, when it was seen and what is installed.
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Dialog } from '@/components/Dialog'
import { useAccount } from './AccountProvider'
import s from './ComputersDialog.module.css'

export function ComputersDialog({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const T = useT()
  const account = useAccount()
  return (
    <Dialog aberto={aberto} aoFechar={fechar} titulo={T.t('account.computadores')}>
      {account.dispositivos.length === 0 && <p className="note">{T.t('account.semComputador')}</p>}
      <ul className={s.lista}>
        {account.dispositivos.map((d) => {
          const items = Object.values(d.instalados)
          return (
            <li key={d.id} className={s.pc}>
              <b>{d.nome}</b>
              <span className="note">
                {[T.t(`account.so.${d.so}`), T.t('account.visto', { x: T.rel(d.vistoEm) }), d.app ? T.t('account.versaoApp', { v: d.app }) : ''].filter(Boolean).join(' · ')}
              </span>
              <details>
                <summary>{T.tn('account.itens', items.length)}</summary>
                <ul className={s.itens}>
                  {items.map((x) => {
                    const m = x.itemId ? itemById(x.itemId) : undefined
                    return <li key={x.chave}>{(m ? T.nome(m) : x.nome) + (x.versao ? ` · ${x.versao}` : '') + (x.ativo ? '' : ` (${T.t('mk.st.off')})`)}</li>
                  })}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
