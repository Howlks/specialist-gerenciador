// specialist-agent abrir [itens...]: liga o agente local e abre o gerenciador numa janela do navegador.
// Na primeira vez (pelo npx), instala o agente na pasta do usuário, com atalhos e início automático.
import { currentOS } from '@specialist-agent/core/hardware'
import type { Flags } from '../args.ts'
import { abrirGerenciador } from '../agente/abrir.ts'
import { caminhos } from '../agente/caminhos.ts'
import { DIST, versaoPacote } from '../context.ts'
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'

export async function cmdAbrir(ids: string[], flags: Flags): Promise<number> {
  const os = currentOS(process.platform)
  const cam = caminhos(os)
  const ir = ids.length ? '/?instalar=' + ids.map(encodeURIComponent).join(',') : '/'
  say()
  const r = await abrirGerenciador({ os, c: cam, dist: DIST, versao: versaoPacote(), ir, janela: !flags.semJanela, semInstalar: !!process.env.SA_SEM_INSTALAR, dizer: (l) => say('  ' + l) })
  if (!r.ok) {
    if (r.motivo === 'sem-janela') fail(`  Este pacote não tem a janela do gerenciador. Gere com: npm run build -w ${CLI}`)
    else fail(`  O agente não ligou. Veja o registro em ${tilde(cam.logs)}/agente.log`)
    return 1
  }
  say(c.green(`  ✓ ${BRAND} no ar em ${r.url}`) + c.dim(flags.semJanela ? '' : ' · abrindo o gerenciador'))
  if (r.instalou) say(c.dim(`  Para abrir de novo, use o atalho ${BRAND} do computador ou ${CLI} abrir.`))
  return 0
}
