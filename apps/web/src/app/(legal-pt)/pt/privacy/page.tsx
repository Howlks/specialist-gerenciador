import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('privacidade', 'pt')

export default function Page() {
  return <LegalPage pagina="privacidade" lang="pt" />
}
