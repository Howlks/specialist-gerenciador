import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('transparencia', 'pt')

export default function Page() {
  return <PaginaLegal pagina="transparencia" lang="pt" />
}
