import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('transparencia', 'pt')

export default function Page() {
  return <LegalPage pagina="transparencia" lang="pt" />
}
