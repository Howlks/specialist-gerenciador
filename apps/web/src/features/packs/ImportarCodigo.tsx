'use client'
// "Recebeu um código de setup?": paste the SA-... and the items go into the setup.
import { useState } from 'react'
import { idsDoCodigo } from '@/lib/codigos'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import { useAcoesSetup } from '../setup/useSetup'
import s from './Packs.module.css'

export function ImportarCodigo() {
  const T = useT()
  const avisar = useToast()
  const { adicionar } = useAcoesSetup()
  const [codigo, setCodigo] = useState('')
  const carregar = () => {
    const ids = idsDoCodigo(codigo)
    if (!ids.length) return avisar(T.t('import.bad'))
    setCodigo('')
    adicionar(ids, T.t('toast.setupCode'))
  }
  return (
    <div className={s.importar}>
      <label htmlFor="codigo">{T.t('pk.codeL')}</label>
      <form onSubmit={(e) => (e.preventDefault(), carregar())}>
        <input id="codigo" placeholder="SA-..." autoComplete="off" spellCheck={false} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        <Botao type="submit">{T.t('pk.codeBtn')}</Botao>
      </form>
    </div>
  )
}
