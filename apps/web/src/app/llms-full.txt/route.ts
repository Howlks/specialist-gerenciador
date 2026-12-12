import { CATALOG, ITEMS, PACKS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { llmsFullTxt, response } from '@/features/files/public-files'

export const dynamic = 'force-static'

// Every pack and every item in plain text, for AI assistants (site/seo.md R21).
export function GET() {
  return response(llmsFullTxt(publicConfig().marca, PACKS, ITEMS, CATALOG.atualizadoEm), 'text/plain; charset=utf-8')
}
