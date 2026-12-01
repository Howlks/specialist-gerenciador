// Contact for anyone who finds a security problem, in the standard format (RFC 9116).
import { CONFIG_BRUTA } from '@/lib/dados.server'
import type { ConfigLegal } from '@/features/legal/comum'
import { montarSecurityTxt } from '@/features/legal/security-txt'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(montarSecurityTxt({ cfg: CONFIG_BRUTA as ConfigLegal }), 'text/plain; charset=utf-8')
}
