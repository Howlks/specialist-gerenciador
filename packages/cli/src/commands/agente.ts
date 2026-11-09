// specialist-agent agente <iniciar|parar|status|configurar|remover>: o agente local que serve o gerenciador.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { iniciarAgente } from '@specialist-agent/gerenciador/agente'
import { type Flags, UsageError } from '../args.ts'
import { caminhos } from '../agente/caminhos.ts'
import { configurar, marcarVersao, remover, versaoDaPasta } from '../agente/instalacao.ts'
import { desligar, esperarNoAr, ligarEmSegundoPlano, portaDoAgente, saude } from '../agente/processo.ts'
import { DIST, versaoPacote } from '../context.ts'
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'

const ACOES: Record<string, 'iniciar' | 'parar' | 'status' | 'configurar' | 'remover'> = {
  iniciar: 'iniciar', start: 'iniciar', ligar: 'iniciar',
  parar: 'parar', stop: 'parar', desligar: 'parar',
  status: 'status', estado: 'status',
  configurar: 'configurar', setup: 'configurar',
  remover: 'remover', desinstalar: 'remover', uninstall: 'remover',
}

export async function cmdAgente(rest: string[], flags: Flags): Promise<number> {
  const acao = ACOES[String(rest[0] || 'status').toLowerCase()]
  if (!acao) throw new UsageError(`Ação desconhecida: ${rest[0]}. Use iniciar, parar, status, configurar ou remover.`)
  const os = currentOS(process.platform)
  const cam = caminhos(os)
  const porta = portaDoAgente(cam.estado)

  if (acao === 'iniciar') {
    const noAr = await saude(porta)
    if (noAr) {
      say(`  O agente já está no ar (versão ${noAr.versao}, http://127.0.0.1:${porta}).`)
      return 0
    }
    if (flags.fundo) {
      ligarEmSegundoPlano(process.argv[1]!, process.env, cam.home)
      const s = await esperarNoAr(porta)
      if (!s) {
        fail(`  O agente não ligou. Veja ${tilde(join(cam.logs, 'agente.log'))}`)
        return 1
      }
      say(c.green(`  ✓ Agente no ar em http://127.0.0.1:${porta}`))
      return 0
    }
    try {
      const a = await iniciarAgente({ versao: versaoPacote(), distDir: DIST, console: !!process.stderr.isTTY })
      say(c.green(`  ✓ ${BRAND} no ar em http://127.0.0.1:${a.porta}`) + c.dim(' · Ctrl+C para desligar'))
    } catch (e) {
      const ocupada = (e as NodeJS.ErrnoException)?.code === 'EADDRINUSE'
      fail(ocupada ? `  A porta ${porta} está ocupada por outro programa.` : `  O agente não ligou: ${e instanceof Error ? e.message : String(e)}`)
      return 1
    }
    return 0
  }

  if (acao === 'parar') {
    const est = lerEstado(cam.estado)
    if (!(await saude(porta)) || !est) {
      say('  O agente já está desligado.')
      return 0
    }
    if (await desligar(porta, est.token)) {
      say(c.green('  ✓ Agente desligado.'))
      return 0
    }
    fail('  Não consegui desligar o agente.')
    return 1
  }

  if (acao === 'status') {
    const noAr = await saude(porta)
    const instalada = existsSync(cam.carregador) ? versaoAtual(cam.agente) : null
    say(`  ${c.bold(BRAND)}`)
    say(`  Agente: ${noAr ? c.green(`no ar, versão ${noAr.versao}, http://127.0.0.1:${porta}`) : c.dim('desligado')}`)
    say(`  Instalação: ${instalada ? `versão ${instalada} em ${tilde(cam.agente)}` : c.dim(`não instalado (instale com ${CLI} abrir)`)}`)
    say(`  Registro: ${tilde(join(cam.logs, 'agente.log'))}`)
    return 0
  }

  if (acao === 'configurar') {
    // Chamado pelo instalador depois de abrir o pacote em versoes/x.y.z.
    const versao = versaoDaPasta(DIST, cam)
    if (!versao) {
      fail(`  Rode a partir da instalação (${tilde(cam.versoes)}/<versão>). Para instalar pelo npm: npx ${CLI} abrir`)
      return 1
    }
    marcarVersao(cam, versao)
    const feito = configurar({ os, c: cam, node: process.execPath, versao, distDir: join(cam.versoes, versao, 'dist'), inicioAutomatico: !flags.semInicio, areaDeTrabalho: os === 'win' && !flags.semAtalho, protocolo: !flags.semProtocolo })
    feito.forEach((f) => say(c.green('  ✓ ') + f))
    return 0
  }

  // remover
  const est = lerEstado(cam.estado)
  if (est && (await saude(porta))) await desligar(porta, est.token)
  const feito = remover({ os, c: cam, tudo: !!flags.tudo })
  say(c.green(`  ✓ ${BRAND} removido deste computador.`))
  feito.forEach((f) => say(c.dim('    · ' + f)))
  say(c.dim('  O que ele instalou (skills, plugins, conectores e programas) continua no lugar.'))
  return 0
}
