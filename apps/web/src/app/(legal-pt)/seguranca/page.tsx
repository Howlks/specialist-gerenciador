import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('seguranca', 'pt')

export default function Page() {
  return <PaginaLegal pagina="seguranca" lang="pt" />
}
