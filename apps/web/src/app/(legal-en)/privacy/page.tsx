import { PaginaLegal, metadadosLegal } from '@/features/legal/PaginaLegal'

export const metadata = metadadosLegal('privacidade', 'en')

export default function Page() {
  return <PaginaLegal pagina="privacidade" lang="en" />
}
