// specialist-agent agente <iniciar|parar|status|configurar|remover>: the local agent that serves the manager.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { iniciarAgente } from '@specialist-agent/gerenciador/agente'
import { FAIXA_DE_PORTAS, PORTA_PADRAO } from '@specialist-agent/gerenciador/agente/servidor'
import { type Flags, UsageError } from '../args.ts'
import { CARREGADOR, caminhos } from '../agente/caminhos.ts'
import { ErroRemocaoParcial, PREFIXO_AVISO, configurar, marcarVersao, recusaRemoverTudo, remover, versaoDaPasta } from '../agente/instalacao.ts'
import { agenteDoEstadoComPaciencia, agenteSemEstado, desligar, esperarAgente, ligarEmSegundoPlano } from '../agente/processo.ts'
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
  // This user's agent is the process the state names (pid). Another program on the port does not count.
  // A busy agent (the first read of the computer, for example) is slow to answer: waits a little before treating it as stopped.
  const doUsuario = () => agenteDoEstadoComPaciencia(cam.estado)

  if (acao === 'iniciar') {
    const noAr = await doUsuario()
    if (noAr) {
      say(`  O agente já está no ar (versão ${noAr.saude.versao}, http://127.0.0.1:${noAr.porta}).`)
      return 0
    }
    if (flags.fundo) {
      ligarEmSegundoPlano(process.argv[1]!, process.env, cam.home)
      const s = await esperarAgente(cam.estado)
      if (!s) {
        fail(`  O agente não ligou. Veja ${tilde(join(cam.logs, 'agente.log'))}`)
        return 1
      }
      say(c.green(`  ✓ Agente no ar em http://127.0.0.1:${s.porta}`))
      return 0
    }
    try {
      const a = await iniciarAgente({ versao: versaoPacote(), distDir: DIST, console: !!process.stderr.isTTY, carregador: CARREGADOR })
      say(c.green(`  ✓ ${BRAND} no ar em http://127.0.0.1:${a.porta}`) + c.dim(' · Ctrl+C para desligar'))
    } catch (e) {
      const codigo = (e as NodeJS.ErrnoException)?.code
      // A second agent of the same user does not start: the first one stays up, so it is not a failure.
      if (codigo === 'AGENTE_JA_NO_AR') {
        say(`  O agente já está no ar (${e instanceof Error ? e.message : ''}).`)
        return 0
      }
      const ocupada = codigo === 'EADDRINUSE' || codigo === 'EACCES'
      fail(ocupada ? `  As portas ${PORTA_PADRAO} a ${PORTA_PADRAO + FAIXA_DE_PORTAS - 1} estão ocupadas ou bloqueadas por outros programas.` : `  O agente não ligou: ${e instanceof Error ? e.message : String(e)}`)
      return 1
    }
    return 0
  }

  if (acao === 'parar') {
    const ag = await doUsuario()
    if (!ag) {
      const duvida = await agenteSemEstado(cam.estado)
      if (duvida) {
        fail(`  Não desliguei nada: ${duvida}.`)
        return 1
      }
      say('  O agente já está desligado.')
      return 0
    }
    if (await desligar(ag)) {
      say(c.green('  ✓ Agente desligado.'))
      return 0
    }
    fail('  Não consegui desligar o agente.')
    return 1
  }

  if (acao === 'status') {
    const noAr = await doUsuario()
    const instalada = existsSync(cam.carregador) ? versaoAtual(cam.agente) : null
    say(`  ${c.bold(BRAND)}`)
    say(`  Agente: ${noAr ? c.green(`no ar, versão ${noAr.saude.versao}, http://127.0.0.1:${noAr.porta}`) : c.dim('desligado')}`)
    say(`  Instalação: ${instalada ? `versão ${instalada} em ${tilde(cam.agente)}` : c.dim(`não instalado (instale com ${CLI} abrir)`)}`)
    say(`  Registro: ${tilde(join(cam.logs, 'agente.log'))}`)
    return 0
  }

  if (acao === 'configurar') {
    // Called by the installer after unpacking the package in versoes/x.y.z.
    const versao = versaoDaPasta(DIST, cam)
    if (!versao) {
      fail(`  Rode a partir da instalação (${tilde(cam.versoes)}/<versão>). Para instalar pelo npm: npx ${CLI} abrir`)
      return 1
    }
    marcarVersao(cam, versao)
    const feito = configurar({ os, c: cam, node: process.execPath, versao, distDir: join(cam.versoes, versao, 'dist'), inicioAutomatico: !flags.semInicio, areaDeTrabalho: os === 'win' && !flags.semAtalho, protocolo: !flags.semProtocolo })
    feito.forEach((f) => say(f.startsWith(PREFIXO_AVISO) ? c.yellow('  ! ') + f.slice(PREFIXO_AVISO.length) : c.green('  ✓ ') + f))
    return 0
  }

  // remove
  // With --tudo, the whole folder goes away: if it holds items or disabled ones, refuses before stopping the agent.
  const recusa = flags.tudo ? recusaRemoverTudo(cam) : null
  if (recusa) {
    fail(recusa)
    return 1
  }
  // Deleting the folder with the agent running leaves it orphaned: if it is up and does not stop, stop here.
  let desligou = false
  const ligado = await doUsuario()
  if (ligado) {
    if (!(await desligar(ligado))) {
      fail('  O agente está no ar e não consegui desligá-lo, então não removi nada. Feche-o pelo gerenciador e tente de novo.')
      return 1
    }
    desligou = true
  } else {
    const duvida = await agenteSemEstado(cam.estado)
    if (duvida) {
      fail(`  Não removi nada: ${duvida}. Desligue o agente e tente de novo.`)
      return 1
    }
  }
  let feito: string[]
  try {
    feito = remover({ os, c: cam, tudo: !!flags.tudo })
  } catch (e) {
    if (e instanceof ErroRemocaoParcial) {
      // Part of it already went away (shortcuts, connector): saying "não removi nada" would be a lie.
      fail(`  A remoção parou no meio${desligou ? ' (o agente foi desligado)' : ''}: ${e.message}`)
      e.feito.forEach((f) => say(f.startsWith(PREFIXO_AVISO) ? c.yellow('    ! ' + f.slice(PREFIXO_AVISO.length)) : c.dim('    · já saiu: ' + f)))
      return 1
    }
    fail(`  ${desligou ? 'O agente foi desligado, mas não removi nada' : 'Não removi nada'}: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
  say(c.green(`  ✓ ${BRAND} removido deste computador.`))
  feito.forEach((f) => say(f.startsWith(PREFIXO_AVISO) ? c.yellow('    ! ' + f.slice(PREFIXO_AVISO.length)) : c.dim('    · ' + f)))
  const tirou = feito.some((f) => f.includes(': tirei '))
  say(c.dim(flags.tudo ? `  O que ele instalou (skills, plugins, conectores e programas) continua no lugar${tirou ? '; só o conector e a skill do roteador do próprio Specialist Agent saíram das suas IAs.' : '.'}` : '  O que ele instalou (skills, plugins, conectores e programas) continua no lugar, e o conector do Specialist Agent segue nas suas IAs (remover --tudo tira).'))
  return 0
}
