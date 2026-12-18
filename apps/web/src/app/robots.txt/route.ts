import { publicConfig } from '@/lib/data.server'
import { response, robotsTxt } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(robotsTxt(publicConfig().brand.url), 'text/plain; charset=utf-8')
}
