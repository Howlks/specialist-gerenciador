'use client'
// Account menu: who signed in, last sync, computers, sign out and delete the Drive data
// (with confirmation on the page itself).
import { useState } from 'react'
import { time } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useAccount } from './AccountProvider'
import s from './AccountButton.module.css'

export function AccountMenu({ id, fechar, verComputadores }: { id: string; fechar: () => void; verComputadores: () => void }) {
  const T = useT()
  const account = useAccount()
  const [confirming, setConfirming] = useState(false)
  const u = account.usuario
  return (
    <div id={id} className={s.menu} role="group" aria-label={T.t('conta.menuAria', { x: u?.email || '' })}>
      <div className={s.quem}>
        <b>{u?.nome}</b>
        <span className="note">{u?.email}</span>
        <span className="note">{account.ultimaSinc ? T.t('conta.sincronizado', { h: time(account.ultimaSinc, T.lang) }) : T.t('conta.nuncaSinc')}</span>
      </div>
      <div className={s.acoes}>
        <Button tamanho="sm" icone="refresh" disabled={account.sincronizando} onClick={() => (account.ativa ? void account.sincronizar() : account.entrar())}>
          {T.t(account.sincronizando ? 'conta.sincronizando' : 'conta.sincronizar')}
        </Button>
        <Button tamanho="sm" icone="app" onClick={verComputadores}>
          {T.t('conta.computadores')}
        </Button>
        <Button tamanho="sm" icone="entrar" onClick={() => void account.sair().then(fechar)}>
          {T.t('conta.sair')}
        </Button>
        {!confirming ? (
          <Button tamanho="sm" icone="x" className={s.perigo} onClick={() => setConfirming(true)}>
            {T.t('conta.apagar')}
          </Button>
        ) : (
          <div className={s.confirmar} role="alert">
            <span>{T.t('conta.apagarQ')}</span>
            <div className="row-btns">
              <Button tamanho="sm" variante="pri" onClick={() => void account.apagar().then((ok) => ok && (setConfirming(false), fechar()))}>
                {T.t('conta.apagarSim')}
              </Button>
              <Button tamanho="sm" onClick={() => setConfirming(false)} autoFocus>
                {T.t('ui.cancel')}
              </Button>
            </div>
          </div>
        )}
      </div>
      <p className="note">{T.t('conta.nota')}</p>
    </div>
  )
}
