import { PACKS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { llmsTxt, response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(llmsTxt(publicConfig().marca, PACKS), 'text/plain; charset=utf-8')
}
