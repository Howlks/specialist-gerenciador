// Feed do app para o computador (versão, downloads, patrocínios…), gerado por scripts/dados.mjs.
import feed from '../../../../../catalog/app.json'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(JSON.stringify(feed, null, 1) + '\n', 'application/json; charset=utf-8')
}
