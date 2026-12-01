// The public catalog, the same as catalog/catalog.json (the CLI and the app download this address).
import catalogo from '../../../../../catalog/catalog.json'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(JSON.stringify(catalogo, null, 1) + '\n', 'application/json; charset=utf-8')
}
