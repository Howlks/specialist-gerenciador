import { configPublica } from '@/lib/dados.server'
import { resposta, robotsTxt } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(robotsTxt(configPublica().marca.url), 'text/plain; charset=utf-8')
}
