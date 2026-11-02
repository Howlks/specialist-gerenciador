'use client'
// Menu da conta: quem entrou, última sincronização, computadores, sair e apagar os dados do Drive
// (com confirmação na própria página).
import { useState } from 'react'
import { hora } from '@/lib/formato'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useConta } from './ContaProvider'
import s from './BotaoConta.module.css'

export function MenuConta({ id, fechar, verComputadores }: { id: string; fechar: () => void; verComputadores: () => void }) {
  const T = useT()
  const conta = useConta()
  const [confirmando, setConfirmando] = useState(false)
  const u = conta.usuario
  return (
    <div id={id} className={s.menu} role="group" aria-label={T.t('conta.menuAria', { x: u?.email || '' })}>
      <div className={s.quem}>
        <b>{u?.nome}</b>
        <span className="note">{u?.email}</span>
        <span className="note">{conta.ultimaSinc ? T.t('conta.sincronizado', { h: hora(conta.ultimaSinc, T.lang) }) : T.t('conta.nuncaSinc')}</span>
      </div>
      <div className={s.acoes}>
        <Botao tamanho="sm" icone="refresh" disabled={conta.sincronizando} onClick={() => (conta.ativa ? void conta.sincronizar() : conta.entrar())}>
          {T.t(conta.sincronizando ? 'conta.sincronizando' : 'conta.sincronizar')}
        </Botao>
        <Botao tamanho="sm" icone="app" onClick={verComputadores}>
          {T.t('conta.computadores')}
        </Botao>
        <Botao tamanho="sm" icone="entrar" onClick={() => void conta.sair().then(fechar)}>
          {T.t('conta.sair')}
        </Botao>
        {!confirmando ? (
          <Botao tamanho="sm" icone="x" className={s.perigo} onClick={() => setConfirmando(true)}>
            {T.t('conta.apagar')}
          </Botao>
        ) : (
          <div className={s.confirmar} role="alert">
            <span>{T.t('conta.apagarQ')}</span>
            <div className="row-btns">
              <Botao tamanho="sm" variante="pri" onClick={() => void conta.apagar().then((ok) => ok && (setConfirmando(false), fechar()))}>
                {T.t('conta.apagarSim')}
              </Botao>
              <Botao tamanho="sm" onClick={() => setConfirmando(false)} autoFocus>
                {T.t('ui.cancel')}
              </Botao>
            </div>
          </div>
        )}
      </div>
      <p className="note">{T.t('conta.nota')}</p>
    </div>
  )
}
