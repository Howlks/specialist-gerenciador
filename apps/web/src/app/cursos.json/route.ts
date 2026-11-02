// Cursos públicos (só títulos e vídeos de prévia), gerados por scripts/dados.mjs. O CLI e o app leem.
import cursos from '../../../../../catalog/cursos.json'
import { resposta } from '@/features/arquivos/publicos'

export const dynamic = 'force-static'

export function GET() {
  return resposta(JSON.stringify(cursos, null, 1) + '\n', 'application/json; charset=utf-8')
}
