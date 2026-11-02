// Domínio próprio no GitHub Pages.
import { configPublica } from '@/lib/dados.server'
import { cname, resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(cname(configPublica().marca.url), 'text/plain; charset=utf-8')
}
