// Open the manager: installs the agent in the home folder if needed, starts the agent and opens the window.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { currentVersion } from '@specialist-agent/manager/agent/update'
import { readState } from '@specialist-agent/manager/agent/state'
import { createSystem } from '@specialist-agent/manager/agent/system'
import { cmpVersion } from '@specialist-agent/manager/agent/status'
import { ROUTES } from '@specialist-agent/manager/shared/routes'
import type { ProfileRequest } from '@specialist-agent/manager/shared/types'
import { type AgentPaths } from './paths.ts'
import { WARNING_PREFIX, type Run, configure, copyPackage, readPreferences, markVersion, packageOf, folderVersion } from './installation.ts'
import { type StateAgent, agentFromState, callAgent, postAgent, shutDown, waitForAgent, startInBackground } from './process.ts'
import { say as tx } from '../lang.ts'

export interface Opening {
  os: OS
  c: AgentPaths
  /** dist folder of the package in use (npx, installation or repository). */
  dist: string
  version: string
  /** Where the window goes after entering (for example the install plan; core/window-parameters.ts names the parameters). */
  goTo: string
  window: boolean
  /** Without installing (development and tests): runs the agent from this package. */
  noInstall: boolean
  say: (line: string) => void
  /** Runs the system programs (tests pass a fake one, so the real configuration is not touched). */
  run?: Run
}

export type Result = { ok: true; port: number; installed: boolean; url: string } | { ok: false; reason: 'no-window' | 'not-started' | 'not-stopped' }

/** Ensures the installation: the first time (or with a newer package via npx), copies this package to the agent folder. */
function ensureInstallation(o: Opening): { entry: string; installed: boolean; changed: boolean } {
  const { c } = o
  if (o.noInstall || folderVersion(o.dist, o.c)) return { entry: existsSync(c.launcher) && !o.noInstall ? c.launcher : process.argv[1]!, installed: false, changed: false }
  const installed = existsSync(c.launcher) ? currentVersion(c.agent) : null
  if (installed && cmpVersion(o.version, installed) <= 0) return { entry: c.launcher, installed: false, changed: false }
  o.say(installed ? tx(`Atualizando o agente de ${installed} para ${o.version}...`, `Updating the agent from ${installed} to ${o.version}...`) : tx('Instalando o Specialist Agent na sua pasta de usuário (sem administrador)...', 'Installing Specialist Agent in your user folder (no administrator)...'))
  copyPackage(packageOf(o.dist), c, o.version)
  markVersion(c, o.version)
  // On a version change, what the user chose before applies (--no-autostart, --no-desktop, --no-protocol); on the first copy, the default.
  const pref = installed ? readPreferences(c) : null
  const done = configure({ os: o.os, c, node: process.execPath, version: o.version, distDir: join(c.versions, o.version, 'dist'), autoStart: pref ? pref.autoStart : true, desktop: pref ? pref.desktop : o.os === 'win', protocol: pref ? pref.protocol : true, run: o.run })
  done.forEach((f) => o.say(f.startsWith(WARNING_PREFIX) ? `  ! ${f.slice(WARNING_PREFIX.length)}` : `  ✓ ${f}`))
  return { entry: c.launcher, installed: !installed, changed: !!installed }
}

export async function openManager(o: Opening): Promise<Result> {
  if (!existsSync(join(o.dist, 'interface', 'index.html')) && !folderVersion(o.dist, o.c) && !existsSync(o.c.launcher)) return { ok: false, reason: 'no-window' }
  const { entry, installed } = ensureInstallation(o)
  // Only the process the state names is the agent: another program on the default port does not get the secret code.
  let isUp = await agentFromState(o.c.state)
  // The running version is older than the installed one (just installed or updated): restarts on the new one.
  if (isUp && !o.noInstall && cmpVersion(isUp.health.version, o.version) < 0) {
    // If the agent does not stop, it stays on the port: do not pretend the new version was opened.
    if (!(await shutDown(isUp))) return { ok: false, reason: 'not-stopped' }
    isUp = null
  }
  if (!isUp) {
    startInBackground(entry, process.env, o.c.home)
    // The port may not be the default one (taken by another program): the state says which it is.
    isUp = await waitForAgent(o.c.state)
  }
  if (!isUp) return { ok: false, reason: 'not-started' }
  const { port } = isUp
  const url = `http://127.0.0.1:${port}`
  if (o.window) {
    // Single-use entry code: the secret code never goes in the URL.
    const r = await postAgent(port, isUp.token, ROUTES.entry, {})
    const code = r.ok && typeof r.json?.code === 'string' ? r.json.code : null
    const system = createSystem({ os: o.os, env: process.env, home: o.c.home, ownTrash: join(o.c.root, 'trash') })
    if (!code || !system.openWindow(`${url}${ROUTES.enter}?c=${code}&to=${encodeURIComponent(o.goTo)}`)) o.say(tx(`Abra no navegador: ${url}`, `Open in the browser: ${url}`))
  }
  return { ok: true, port, installed, url }
}

/**
 * Profile request for the manager (core/profile-requests.md R3): true when an open window shows it, and the user confirms
 * there. An agent that is stopped, without such a window or that does not know the profile gives false, and nothing is kept.
 */
export async function askProfile(c: Pick<AgentPaths, 'state'>, request: ProfileRequest, find: (state: string) => Promise<StateAgent | null> = agentFromState): Promise<boolean> {
  const ag = await find(c.state)
  if (!ag) return false
  try {
    const r = await postAgent(ag.port, ag.token, ROUTES.request, request)
    return r.ok && r.json?.window === true
  } catch {
    return false
  }
}

/** Install request for the manager (the MCP connector uses it): the window shows the plan and the user confirms. */
export async function askAgent(c: AgentPaths, ids: string[]): Promise<boolean> {
  const ag = await agentFromState(c.state)
  if (!ag) return false
  try {
    return await callAgent(ag, ROUTES.request, { ids })
  } catch {
    return false
  }
}

