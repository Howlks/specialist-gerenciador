import { hasAgent } from '@/features/app/links'
import { PACKS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { llmsTxt, response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  const config = publicConfig()
  return response(llmsTxt(config.brand, PACKS, { manager: hasAgent(config.app) }), 'text/plain; charset=utf-8')
}
