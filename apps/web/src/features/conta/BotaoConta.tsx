'use client'
import { useConta } from './ContaProvider'

/** Entrar com Google ou o menu da conta. Escondido quando o login não está configurado. */
export function BotaoConta({ className }: { className?: string }) {
  const conta = useConta()
  if (!conta.ligada) return null
  return <span className={className} />
}
