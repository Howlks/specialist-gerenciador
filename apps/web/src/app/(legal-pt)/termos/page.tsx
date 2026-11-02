import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('termos', 'pt')

export default function Page() {
  return <PaginaLegal pagina="termos" lang="pt" />
}
