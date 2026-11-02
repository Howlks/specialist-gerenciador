// O catálogo público, o mesmo de catalog/catalog.json (o CLI e o app baixam este endereço).
import catalogo from '../../../../../catalog/catalog.json'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(JSON.stringify(catalogo, null, 1) + '\n', 'application/json; charset=utf-8')
}
