// The public catalog, the same as catalog/catalog.json (the CLI and the app download this address).
import catalog from '../../../../../catalog/catalog.json'
import { response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(JSON.stringify(catalog, null, 1) + '\n', 'application/json; charset=utf-8')
}
