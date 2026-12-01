'use client'
// "Enviar meu setup": opens a new GitHub issue with the code and the item list already filled in.
import { useRouter } from 'next/navigation'
import { setupCode } from '@/lib/codes'
import { useConfig } from '@/lib/config-context'
import { readState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { setupItems } from '../setup/resolve'
import { submitPackUrl } from './submit'

export function SubmitButton({ pri }: { pri?: boolean }) {
  const T = useT()
  const notify = useToast()
  const router = useRouter()
  const { comunidade, marca } = useConfig()
  const submit = () => {
    const { setup } = readState()
    if (!setup.length) {
      notify(T.t('comm.needItemsSend'))
      return router.push('/explorar')
    }
    const url = submitPackUrl(comunidade.repositorio, setupCode(setup, marca.prefixoCodigo), setupItems(setup).map((m) => m.name))
    window.open(url, '_blank', 'noopener')
  }
  return (
    <Button tamanho="sm" variante={pri ? 'pri' : undefined} icone="github" onClick={submit}>
      {T.t('comm.enviar')}
    </Button>
  )
}
