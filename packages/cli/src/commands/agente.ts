// specialist-agent agente <iniciar|parar|status|configurar|remover>: o agente local que serve o gerenciador.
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
  // O agente deste usuário é o processo que o estado nomeia (pid). Outro programa na porta não conta.
  // Agente ocupado (a primeira leitura do computador, por exemplo) demora a responder: espera um pouco antes de dar por desligado.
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
      // O segundo agente do mesmo usuário não sobe: o primeiro segue no ar, então não é falha.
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
    // Chamado pelo instalador depois de abrir o pacote em versoes/x.y.z.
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

  // remover
  // Com --tudo, a pasta inteira vai embora: se ela guarda itens ou desligados, recusa antes de desligar o agente.
  const recusa = flags.tudo ? recusaRemoverTudo(cam) : null
  if (recusa) {
    fail(recusa)
    return 1
  }
  // Apagar a pasta com o agente rodando o deixa órfão: se está no ar e não desliga, para aqui.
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
      // Parte já saiu (atalhos, conector): dizer "não removi nada" seria mentira.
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
