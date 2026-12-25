'use client'
// "Enviar meu pack": opens a new GitHub issue with the code and the item list already filled in.
import { useSiteRouter } from '@/lib/i18n/site-path'
import { setupCode } from '@/lib/codes'
import { useConfig } from '@/lib/config-context'
import { readState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { setupItems } from '../setup/resolve'
import { submitPackUrl } from './submit'

/** lg: the main action of the empty showcase (community.md R9). */
export function SubmitButton({ pri, lg }: { pri?: boolean; lg?: boolean }) {
  const T = useT()
  const notify = useToast()
  const router = useSiteRouter()
  const { community } = useConfig()
  const submit = () => {
    const { setup } = readState()
    if (!setup.length) {
      notify(T.t('comm.needItemsSend'))
      return router.push('/explore')
    }
    const url = submitPackUrl(community.repository, setupCode(setup), setupItems(setup).map((m) => m.name))
    window.open(url, '_blank', 'noopener')
  }
  return (
    <Button size={lg ? 'lg' : 'sm'} variant={pri ? 'pri' : undefined} icon="github" onClick={submit}>
      {T.t('comm.send')}
    </Button>
  )
}
