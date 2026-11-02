// Feed do agente local (versão e pacote do agente com o sha256, patrocínios, afiliados…), gerado por scripts/dados.mjs.
// O instalador do site e a atualização do agente leem daqui.
import feed from '../../../../../catalog/app.json'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(JSON.stringify(feed, null, 1) + '\n', 'application/json; charset=utf-8')
}
