import { useEffect, useState } from 'react'
import { EVENTO_CONEXAO } from '../../api/http'
import { useI18n } from '../../state/context'
import s from './Layout.module.css'

/** Faixa no topo quando a conexão com o agente cai (ele reiniciou, atualizou ou foi desligado). */
export function ConexaoAgente() {
  const { t } = useI18n()
  const [caiu, setCaiu] = useState(false)
  useEffect(() => {
    const fn = (e: Event) => setCaiu(!!(e as CustomEvent<boolean>).detail)
    window.addEventListener(EVENTO_CONEXAO, fn)
    return () => window.removeEventListener(EVENTO_CONEXAO, fn)
  }, [])
  if (!caiu) return null
  return (
    <div className={s.conexao} role="status">
      {t('conn.lost')}
    </div>
  )
}
