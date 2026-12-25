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
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'
import { say as tx } from '../lang.ts'

export type AgentAction = 'start' | 'stop' | 'status' | 'setup' | 'uninstall'

/** The actions (`remove` is an alias of `uninstall`). */
export const AGENT_ACTIONS: Readonly<Record<string, AgentAction>> = {
  start: 'start',
  stop: 'stop',
  status: 'status',
  setup: 'setup',
  uninstall: 'uninstall', remove: 'uninstall',
}

export async function cmdAgent(rest: string[], flags: Flags): Promise<number> {
  const action = lookUp(AGENT_ACTIONS, String(rest[0] || 'status'))
  if (!action) throw new UsageError(tx(`Ação desconhecida: ${rest[0]}. Use start, stop, status, setup ou uninstall.`, `Unknown action: ${rest[0]}. Use start, stop, status, setup or uninstall.`))
  const os = currentOS(process.platform)
  const paths = agentPaths(os)
  // This user's agent is the process the state names (pid). Another program on the port does not count.
  // A busy agent (the first read of the computer, for example) is slow to answer: waits a little before treating it as stopped.
  const fromUser = () => agentFromStatePatiently(paths.state)

  if (action === 'start') {
    const isUp = await fromUser()
    if (isUp) {
      say(tx(`  O agente já está no ar (versão ${isUp.health.version}, http://127.0.0.1:${isUp.port}).`, `  The agent is already running (version ${isUp.health.version}, http://127.0.0.1:${isUp.port}).`))
      return 0
    }
    if (flags.background) {
      startInBackground(process.argv[1]!, process.env, paths.home)
      const s = await waitForAgent(paths.state)
      if (!s) {
        fail(tx(`  O agente não ligou. Veja ${tilde(join(paths.logs, 'agent.log'))}`, `  The agent did not start. See ${tilde(join(paths.logs, 'agent.log'))}`))
        return 1
      }
      say(c.green(tx(`  ✓ Agente no ar em http://127.0.0.1:${s.port}`, `  ✓ Agent running at http://127.0.0.1:${s.port}`)))
      return 0
    }
    try {
      const a = await startAgent({ version: packageVersion(), distDir: DIST, console: !!process.stderr.isTTY, launcher: LOADER })
      say(c.green(tx(`  ✓ ${BRAND} no ar em http://127.0.0.1:${a.port}`, `  ✓ ${BRAND} running at http://127.0.0.1:${a.port}`)) + c.dim(tx(' · Ctrl+C para desligar', ' · Ctrl+C to stop')))
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code
      // A second agent of the same user does not start: the first one stays up, so it is not a failure.
      if (code === 'AGENTE_JA_NO_AR') {
        say(tx(`  O agente já está no ar (${e instanceof Error ? e.message : ''}).`, `  The agent is already running (${e instanceof Error ? e.message : ''}).`))
        return 0
      }
      const busy = code === 'EADDRINUSE' || code === 'EACCES'
      fail(busy ? tx(`  As portas ${DEFAULT_PORT} a ${DEFAULT_PORT + PORT_RANGE - 1} estão ocupadas ou bloqueadas por outros programas.`, `  Ports ${DEFAULT_PORT} to ${DEFAULT_PORT + PORT_RANGE - 1} are taken or blocked by other programs.`) : tx(`  O agente não ligou: ${e instanceof Error ? e.message : String(e)}`, `  The agent did not start: ${e instanceof Error ? e.message : String(e)}`))
      return 1
    }
    return 0
  }

  if (action === 'stop') {
    const ag = await fromUser()
    if (!ag) {
      const doubt = await agentWithoutState(paths.state)
      if (doubt) {
        fail(tx(`  Não desliguei nada: ${doubt}.`, `  Nothing was stopped: ${doubt}.`))
        return 1
      }
      say(tx('  O agente já está desligado.', '  The agent is already stopped.'))
      return 0
    }
    if (await shutDown(ag)) {
      say(c.green(tx('  ✓ Agente desligado.', '  ✓ Agent stopped.')))
      return 0
    }
    fail(tx('  Não consegui desligar o agente.', '  Could not stop the agent.'))
    return 1
  }

  if (action === 'status') {
    const isUp = await fromUser()
    const installed = existsSync(paths.launcher) ? currentVersion(paths.agent) : null
    say(`  ${c.bold(BRAND)}`)
    say(tx(`  Agente: ${isUp ? c.green(`no ar, versão ${isUp.health.version}, http://127.0.0.1:${isUp.port}`) : c.dim('desligado')}`, `  Agent: ${isUp ? c.green(`running, version ${isUp.health.version}, http://127.0.0.1:${isUp.port}`) : c.dim('stopped')}`))
    say(tx(`  Instalação: ${installed ? `versão ${installed} em ${tilde(paths.agent)}` : c.dim(`não instalado (instale com ${CLI} open)`)}`, `  Install: ${installed ? `version ${installed} in ${tilde(paths.agent)}` : c.dim(`not installed (install it with ${CLI} open)`)}`))
    say(tx(`  Registro: ${tilde(join(paths.logs, 'agent.log'))}`, `  Log: ${tilde(join(paths.logs, 'agent.log'))}`))
    return 0
  }

  if (action === 'setup') {
    // Called by the installer after unpacking the package in versions/x.y.z.
    const version = folderVersion(DIST, paths)
    if (!version) {
      fail(tx(`  Rode a partir da instalação (${tilde(paths.versions)}/<versão>). Para instalar pelo npm: npx ${CLI} open`, `  Run it from the install folder (${tilde(paths.versions)}/<version>). To install through npm: npx ${CLI} open`))
      return 1
    }
    markVersion(paths, version)
    const done = configure({ os, c: paths, node: process.execPath, version, distDir: join(paths.versions, version, 'dist'), autoStart: !flags.noAutostart, desktop: os === 'win' && !flags.noDesktop, protocol: !flags.noProtocol })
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
      fail(tx('  O agente está no ar e não consegui desligá-lo, então não removi nada. Feche-o pelo gerenciador e tente de novo.', '  The agent is running and could not be stopped, so nothing was removed. Close it in the manager and try again.'))
      return 1
    }
    stopped = true
  } else {
    const doubt = await agentWithoutState(paths.state)
    if (doubt) {
      fail(tx(`  Não removi nada: ${doubt}. Desligue o agente e tente de novo.`, `  Nothing was removed: ${doubt}. Stop the agent and try again.`))
      return 1
    }
  }
  let done: string[]
  try {
    done = remove({ os, c: paths, all: !!flags.allData })
  } catch (e) {
    if (e instanceof PartialRemovalError) {
      // Part of it already went away (shortcuts, connector): saying "não removi nada" would be a lie.
      fail(tx(`  A remoção parou no meio${stopped ? ' (o agente foi desligado)' : ''}: ${e.message}`, `  The removal stopped halfway${stopped ? ' (the agent was stopped)' : ''}: ${e.message}`))
      e.done.forEach((f) => say(f.startsWith(WARNING_PREFIX) ? c.yellow('    ! ' + f.slice(WARNING_PREFIX.length)) : c.dim(tx('    · já saiu: ', '    · already gone: ') + f)))
      return 1
    }
    fail(`  ${stopped ? tx('O agente foi desligado, mas não removi nada', 'The agent was stopped, but nothing was removed') : tx('Não removi nada', 'Nothing was removed')}: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
  say(c.green(tx(`  ✓ ${BRAND} removido deste computador.`, `  ✓ ${BRAND} removed from this computer.`)))
  done.forEach((f) => say(f.startsWith(WARNING_PREFIX) ? c.yellow('    ! ' + f.slice(WARNING_PREFIX.length)) : c.dim('    · ' + f)))
  const removed = done.some((f) => f.includes(tx(': tirei ', ': removed ')))
  say(c.dim(flags.allData ? tx(`  O que ele instalou (skills, plugins, conectores e programas) continua no lugar${removed ? '; só o conector e a skill do roteador do próprio Specialist Agent saíram das suas IAs.' : '.'}`, `  What it installed (skills, plugins, connectors and programs) stays in place${removed ? "; only Specialist Agent's own connector and router skill left your AIs." : '.'}`) : tx('  O que ele instalou (skills, plugins, conectores e programas) continua no lugar, e o conector do Specialist Agent segue nas suas IAs (uninstall --all-data tira).', '  What it installed (skills, plugins, connectors and programs) stays in place, and the Specialist Agent connector stays in your AIs (uninstall --all-data removes it).')))
  return 0
}
