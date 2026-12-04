'use client'
// "Seus computadores": each PC with the app, the system, when it was seen and what is installed.
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Dialog } from '@/components/Dialog'
import { useAccount } from './AccountProvider'
import s from './ComputersDialog.module.css'

export function ComputersDialog({ open, close }: { open: boolean; close: () => void }) {
  const T = useT()
  const account = useAccount()
  return (
    <Dialog aberto={open} aoFechar={close} titulo={T.t('account.computers')}>
      {account.devices.length === 0 && <p className="note">{T.t('account.noComputers')}</p>}
      <ul className={s.list}>
        {account.devices.map((d) => {
          const items = Object.values(d.instalados)
          return (
            <li key={d.id} className={s.pc}>
              <b>{d.nome}</b>
              <span className="note">
                {[T.t(`account.os.${d.so}`), T.t('account.seen', { x: T.rel(d.vistoEm) }), d.app ? T.t('account.appVersion', { v: d.app }) : ''].filter(Boolean).join(' · ')}
              </span>
              <details>
                <summary>{T.tn('account.items', items.length)}</summary>
                <ul className={s.items}>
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
