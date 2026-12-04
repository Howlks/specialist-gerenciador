// Open the manager: installs the agent in the home folder if needed, starts the agent and opens the window.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { entryAddress } from '@specialist-agent/manager/agent/legacy-api'
import { currentVersion } from '@specialist-agent/manager/agent/update'
import { readState } from '@specialist-agent/manager/agent/state'
import { createSystem } from '@specialist-agent/manager/agent/system'
import { cmpVersion } from '@specialist-agent/manager/agent/status'
import { ROUTES } from '@specialist-agent/manager/shared/routes'
import { type AgentPaths } from './paths.ts'
import { WARNING_PREFIX, type Run, configure, copyPackage, readPreferences, markVersion, packageOf, folderVersion } from './installation.ts'
import { agentFromState, callAgent, postAgent, shutDown, waitForAgent, startInBackground } from './process.ts'

export interface Opening {
  os: OS
  c: AgentPaths
  /** dist folder of the package in use (npx, installation or repository). */
  dist: string
  versao: string
  /** Where the window goes after entering (for example the install plan; core/window-parameters.ts names the parameters). */
  ir: string
  janela: boolean
  /** Without installing (development and tests): runs the agent from this package. */
  semInstalar: boolean
  dizer: (line: string) => void
  /** Runs the system programs (tests pass a fake one, so the real configuration is not touched). */
  run?: Run
}

export type Result = { ok: true; porta: number; instalou: boolean; url: string } | { ok: false; motivo: 'sem-janela' | 'nao-ligou' |'nao-desligou' }

/** Ensures the installation: the first time (or with a newer package via npx), copies this package to the agent folder. */
function ensureInstallation(o: Opening): { entrada: string; instalou: boolean; trocou: boolean } {
  const { c } = o
  if (o.semInstalar || folderVersion(o.dist, o.c)) return { entrada: existsSync(c.carregador) && !o.semInstalar ? c.carregador : process.argv[1]!, instalou: false, trocou: false }
  const installed = existsSync(c.carregador) ? currentVersion(c.agente) : null
  if (installed && cmpVersion(o.versao, installed) <= 0) return { entrada: c.carregador, instalou: false, trocou: false }
  o.dizer(installed ? `Atualizando o agente de ${installed} para ${o.versao}...` : 'Instalando o Specialist Agent na sua pasta de usuário (sem administrador)...')
  copyPackage(packageOf(o.dist), c, o.versao)
  markVersion(c, o.versao)
  // On a version change, what the user chose before applies (--no-autostart, --no-desktop, --no-protocol); on the first copy, the default.
  const pref = installed ? readPreferences(c) : null
  const done = configure({ os: o.os, c, node: process.execPath, versao: o.versao, distDir: join(c.versoes, o.versao, 'dist'), inicioAutomatico: pref ? pref.inicioAutomatico : true, areaDeTrabalho: pref ? pref.areaDeTrabalho : o.os === 'win', protocolo: pref ? pref.protocolo : true, run: o.run })
  done.forEach((f) => o.dizer(f.startsWith(WARNING_PREFIX) ? `  ! ${f.slice(WARNING_PREFIX.length)}` : `  ✓ ${f}`))
  return { entrada: c.carregador, instalou: !installed, trocou: !!installed }
}

export async function openManager(o: Opening): Promise<Result> {
  if (!existsSync(join(o.dist, 'interface', 'index.html')) && !folderVersion(o.dist, o.c) && !existsSync(o.c.carregador)) return { ok: false, motivo: 'sem-janela' }
  const { entrada, instalou } = ensureInstallation(o)
  // Only the process the state names is the agent: another program on the default port does not get the secret code.
  let isUp = await agentFromState(o.c.estado)
  // The running version is older than the installed one (just installed or updated): restarts on the new one.
  if (isUp && !o.semInstalar && cmpVersion(isUp.health.version, o.versao) < 0) {
    // If the agent does not stop, it stays on the port: do not pretend the new version was opened.
    if (!(await shutDown(isUp))) return { ok: false, motivo: 'nao-desligou' }
    isUp = null
  }
  if (!isUp) {
    startInBackground(entrada, process.env, o.c.home)
    // The port may not be the default one (taken by another program): the state says which it is.
    isUp = await waitForAgent(o.c.estado)
  }
  if (!isUp) return { ok: false, motivo: 'nao-ligou' }
  const { porta } = isUp
  const url = `http://127.0.0.1:${porta}`
  if (o.janela) {
    // Single-use entry code: the secret code never goes in the URL. An agent older than the English paths gets its old entry path.
    const r = await postAgent(porta, isUp.token, ROUTES.entry, {})
    const code = r.ok && typeof r.json?.code === 'string' ? r.json.code : null
    const system = createSystem({ os: o.os, env: process.env, home: o.c.home, lixeiraPropria: join(o.c.raiz, 'lixeira') })
    if (!code || !system.abrirJanela(entryAddress(url, code, o.ir, r.legacy))) o.dizer(`Abra no navegador: ${url}`)
  }
  return { ok: true, porta, instalou, url }
}

/** Install request for the manager (the MCP connector uses it): the window shows the plan and the user confirms. */
export async function askAgent(c: AgentPaths, ids: string[]): Promise<boolean> {
  const ag = await agentFromState(c.estado)
  if (!ag) return false
  try {
    return await callAgent(ag, ROUTES.request, { ids })
  } catch {
    return false
  }
}

