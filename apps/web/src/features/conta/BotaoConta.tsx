'use client'
// No topo: "Entrar com Google" ou a foto da conta com o menu. Com o acesso vencido, um "Sincronizar" discreto.
// Escondido quando o login não está configurado.
import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useConta } from './ContaProvider'
import { DialogoComputadores } from './DialogoComputadores'
import { MenuConta } from './MenuConta'
import s from './BotaoConta.module.css'

export function BotaoConta({ className }: { className?: string }) {
  const T = useT()
  const conta = useConta()
  const [aberto, setAberto] = useState(false)
  const [pcs, setPcs] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])
  if (!conta.ligada) return null
  const u = conta.usuario
  if (!u) {
    return (
      <Botao tamanho="sm" icone="entrar" className={className} onClick={conta.entrar} aria-label={T.t('conta.entrar')}>
        <span className={s.longo}>{T.t('conta.entrar')}</span>
        <span className={s.curto}>{T.t('conta.entrarCurto')}</span>
      </Botao>
    )
  }
  return (
    <div ref={caixa} className={[s.conta, className].filter(Boolean).join(' ')}>
      {!conta.ativa && (
        <Botao tamanho="sm" icone="refresh" onClick={conta.entrar} aria-label={T.t('conta.vencidoAria')}>
          {T.t('conta.vencido')}
        </Botao>
      )}
      <button type="button" className={[s.avatar, !conta.ativa && s.vencida].filter(Boolean).join(' ')} aria-expanded={aberto} aria-controls={id} aria-label={T.t('conta.menuAria', { x: u.email })} onClick={() => setAberto((a) => !a)}>
        {u.foto ? <img src={u.foto} alt="" referrerPolicy="no-referrer" /> : (u.nome || u.email).charAt(0).toUpperCase()}
      </button>
      {aberto && <MenuConta id={id} fechar={() => setAberto(false)} verComputadores={() => (setAberto(false), setPcs(true))} />}
      <DialogoComputadores aberto={pcs} fechar={() => setPcs(false)} />
    </div>
  )
}
