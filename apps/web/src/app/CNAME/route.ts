// Custom domain on GitHub Pages.
import { publicConfig } from '@/lib/data.server'
import { cname, response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(cname(publicConfig().brand.url), 'text/plain; charset=utf-8')
}
