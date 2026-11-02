import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('privacidade', 'pt')

export default function Page() {
  return <PaginaLegal pagina="privacidade" lang="pt" />
}
