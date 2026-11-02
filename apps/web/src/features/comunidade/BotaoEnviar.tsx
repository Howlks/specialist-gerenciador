'use client'
// "Enviar meu setup": abre uma issue nova no GitHub com o código e a lista de itens já preenchidos.
import { useRouter } from 'next/navigation'
import { codigoDoSetup } from '@/lib/codigos'
import { useConfig } from '@/lib/config-contexto'
import { lerEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import { itensDoSetup } from '../setup/resolver'
import { urlEnviarPack } from './enviar'

export function BotaoEnviar({ pri }: { pri?: boolean }) {
  const T = useT()
  const avisar = useToast()
  const router = useRouter()
  const { comunidade, marca } = useConfig()
  const enviar = () => {
    const { setup } = lerEstado()
    if (!setup.length) {
      avisar(T.t('comm.needItemsSend'))
      return router.push('/explorar')
    }
    const url = urlEnviarPack(comunidade.repositorio, codigoDoSetup(setup, marca.prefixoCodigo), itensDoSetup(setup).map((m) => m.name))
    window.open(url, '_blank', 'noopener')
  }
  return (
    <Botao tamanho="sm" variante={pri ? 'pri' : undefined} icone="github" onClick={enviar}>
      {T.t('comm.enviar')}
    </Botao>
  )
}
