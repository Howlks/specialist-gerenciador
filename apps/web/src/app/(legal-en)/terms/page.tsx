import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('termos', 'en')

export default function Page() {
  return <PaginaLegal pagina="termos" lang="en" />
}
