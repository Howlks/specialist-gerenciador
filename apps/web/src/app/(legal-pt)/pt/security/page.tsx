import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('seguranca', 'pt')

export default function Page() {
  return <LegalPage pagina="seguranca" lang="pt" />
}
