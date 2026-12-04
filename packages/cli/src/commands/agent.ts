// specialist-agent agent <start|stop|status|setup|uninstall>: the local agent that serves the manager.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { currentVersion } from '@specialist-agent/manager/agent/update'
import { startAgent } from '@specialist-agent/manager/agent'
import { PORT_RANGE, DEFAULT_PORT } from '@specialist-agent/manager/agent/server'
import { type Flags, UsageError, lookUp } from '../args.ts'
import { LOADER, agentPaths } from '../agent/paths.ts'
import { PartialRemovalError, WARNING_PREFIX, configure, markVersion, refusesRemoveAll, remove, folderVersion } from '../agent/installation.ts'
import { agentFromStatePatiently, agentWithoutState, shutDown, waitForAgent, startInBackground } from '../agent/process.ts'
import { DIST, packageVersion } from '../context.ts'
import { LEGACY_AGENT_ACTIONS } from '../legacy-names.ts'
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'

export type AgentAction = 'start' | 'stop' | 'status' | 'setup' | 'uninstall'

/** The English actions (`remove` is an English alias of `uninstall`) and the hidden Portuguese ones. */
export const AGENT_ACTIONS: Readonly<Record<string, AgentAction>> = {
  ...LEGACY_AGENT_ACTIONS,
  start: 'start',
  stop: 'stop',
  status: 'status',
  setup: 'setup',
  uninstall: 'uninstall', remove: 'uninstall',
}

export async function cmdAgent(rest: string[], flags: Flags): Promise<number> {
  const action = lookUp(AGENT_ACTIONS, String(rest[0] || 'status'))
  if (!action) throw new UsageError(`Ação desconhecida: ${rest[0]}. Use start, stop, status, setup ou uninstall.`)
  const os = currentOS(process.platform)
  const paths = agentPaths(os)
  // This user's agent is the process the state names (pid). Another program on the port does not count.
  // A busy agent (the first read of the computer, for example) is slow to answer: waits a little before treating it as stopped.
  const fromUser = () => agentFromStatePatiently(paths.estado)

  if (action === 'start') {
    const isUp = await fromUser()
    if (isUp) {
      say(`  O agente já está no ar (versão ${isUp.health.version}, http://127.0.0.1:${isUp.porta}).`)
      return 0
    }
    if (flags.background) {
      startInBackground(process.argv[1]!, process.env, paths.home)
      const s = await waitForAgent(paths.estado)
      if (!s) {
        fail(`  O agente não ligou. Veja ${tilde(join(paths.logs, 'agente.log'))}`)
        return 1
      }
      say(c.green(`  ✓ Agente no ar em http://127.0.0.1:${s.porta}`))
      return 0
    }
    try {
      const a = await startAgent({ versao: packageVersion(), distDir: DIST, console: !!process.stderr.isTTY, carregador: LOADER })
      say(c.green(`  ✓ ${BRAND} no ar em http://127.0.0.1:${a.porta}`) + c.dim(' · Ctrl+C para desligar'))
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code
      // A second agent of the same user does not start: the first one stays up, so it is not a failure.
      if (code === 'AGENTE_JA_NO_AR') {
        say(`  O agente já está no ar (${e instanceof Error ? e.message : ''}).`)
        return 0
      }
      const busy = code === 'EADDRINUSE' || code === 'EACCES'
      fail(busy ? `  As portas ${DEFAULT_PORT} a ${DEFAULT_PORT + PORT_RANGE - 1} estão ocupadas ou bloqueadas por outros programas.` : `  O agente não ligou: ${e instanceof Error ? e.message : String(e)}`)
      return 1
    }
    return 0
  }

  if (action === 'stop') {
    const ag = await fromUser()
    if (!ag) {
      const doubt = await agentWithoutState(paths.estado)
      if (doubt) {
        fail(`  Não desliguei nada: ${doubt}.`)
        return 1
      }
      say('  O agente já está desligado.')
      return 0
    }
    if (await shutDown(ag)) {
      say(c.green('  ✓ Agente desligado.'))
      return 0
    }
    fail('  Não consegui desligar o agente.')
    return 1
  }

  if (action === 'status') {
    const isUp = await fromUser()
    const installed = existsSync(paths.carregador) ? currentVersion(paths.agente) : null
    say(`  ${c.bold(BRAND)}`)
    say(`  Agente: ${isUp ? c.green(`no ar, versão ${isUp.health.version}, http://127.0.0.1:${isUp.porta}`) : c.dim('desligado')}`)
    say(`  Instalação: ${installed ? `versão ${installed} em ${tilde(paths.agente)}` : c.dim(`não instalado (instale com ${CLI} open)`)}`)
    say(`  Registro: ${tilde(join(paths.logs, 'agente.log'))}`)
    return 0
  }

  if (action === 'setup') {
    // Called by the installer after unpacking the package in versoes/x.y.z.
    const versao = folderVersion(DIST, paths)
    if (!versao) {
      fail(`  Rode a partir da instalação (${tilde(paths.versoes)}/<versão>). Para instalar pelo npm: npx ${CLI} open`)
      return 1
    }
    markVersion(paths, versao)
    const done = configure({ os, c: paths, node: process.execPath, versao, distDir: join(paths.versoes, versao, 'dist'), inicioAutomatico: !flags.noAutostart, areaDeTrabalho: os === 'win' && !flags.noDesktop, protocolo: !flags.noProtocol })
    done.forEach((f) => say(f.startsWith(WARNING_PREFIX) ? c.yellow('  ! ') + f.slice(WARNING_PREFIX.length) : c.green('  ✓ ') + f))
    return 0
  }

  // uninstall
  // With --all-data, the whole folder goes away: if it holds items or disabled ones, refuses before stopping the agent.
  const refusal = flags.allData ? refusesRemoveAll(paths) : null
  if (refusal) {
    fail(refusal)
    return 1
  }
  // Deleting the folder with the agent running leaves it orphaned: if it is up and does not stop, stop here.
  let stopped = false
  const running = await fromUser()
  if (running) {
    if (!(await shutDown(running))) {
      fail('  O agente está no ar e não consegui desligá-lo, então não removi nada. Feche-o pelo gerenciador e tente de novo.')
      return 1
    }
    stopped = true
  } else {
    const doubt = await agentWithoutState(paths.estado)
    if (doubt) {
      fail(`  Não removi nada: ${doubt}. Desligue o agente e tente de novo.`)
      return 1
    }
  }
  let done: string[]
  try {
    done = remove({ os, c: paths, tudo: !!flags.allData })
  } catch (e) {
    if (e instanceof PartialRemovalError) {
      // Part of it already went away (shortcuts, connector): saying "não removi nada" would be a lie.
      fail(`  A remoção parou no meio${stopped ? ' (o agente foi desligado)' : ''}: ${e.message}`)
      e.feito.forEach((f) => say(f.startsWith(WARNING_PREFIX) ? c.yellow('    ! ' + f.slice(WARNING_PREFIX.length)) : c.dim('    · já saiu: ' + f)))
      return 1
    }
    fail(`  ${stopped ? 'O agente foi desligado, mas não removi nada' : 'Não removi nada'}: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
  say(c.green(`  ✓ ${BRAND} removido deste computador.`))
  done.forEach((f) => say(f.startsWith(WARNING_PREFIX) ? c.yellow('    ! ' + f.slice(WARNING_PREFIX.length)) : c.dim('    · ' + f)))
  const removed = done.some((f) => f.includes(': tirei '))
  say(c.dim(flags.allData ? `  O que ele instalou (skills, plugins, conectores e programas) continua no lugar${removed ? '; só o conector e a skill do roteador do próprio Specialist Agent saíram das suas IAs.' : '.'}` : '  O que ele instalou (skills, plugins, conectores e programas) continua no lugar, e o conector do Specialist Agent segue nas suas IAs (uninstall --all-data tira).'))
  return 0
}
