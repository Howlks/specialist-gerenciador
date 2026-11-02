import { CATALOGO } from '@/lib/catalogo'
import { configPublica } from '@/lib/dados.server'
import { resposta, sitemapXml } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(sitemapXml(configPublica().marca.url, CATALOGO.atualizadoEm), 'application/xml; charset=utf-8')
}
