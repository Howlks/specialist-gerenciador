import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('termos', 'pt')

export default function Page() {
  return <LegalPage pagina="termos" lang="pt" />
}
