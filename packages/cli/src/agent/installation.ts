// Installs, configures and removes the agent on the user's computer (without administrator).
import { spawnSync } from 'node:child_process'
import { chmodSync, closeSync, constants, copyFileSync, existsSync, fstatSync, ftruncateSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { MANAGER_ROUTER_NAME, createContextController } from '@specialist-agent/core/node/context-controller'
import type { OS } from '@specialist-agent/core/types'
import { AIS, AI_NAME, LIBRARY_FOLDER, MANIFEST_FILE, PROFILES_FILE, SETTINGS_STASH_FILE, TOOL_FILTERS_FILE, copyTree, readConfigJson, remove as removePath, settingsStashFromDisk, toolFiltersFromDisk, writeText } from 'specialist-context'
import { currentVersion } from '@specialist-agent/manager/agent/update'
import { psEncoded } from '@specialist-agent/manager/agent/system'
import { LOADER, type AgentPaths } from './paths.ts'
import {
  DESKTOP_LINK_LINUX,
  PATH_CHANGED_MARK,
  PATH_CHANGED_NO_COPY_MARK,
  NO_FOLDER_MARK,
  PROTOCOL_MIME,
  NAME,
  WINDOWS_FOLDERS,
  type WindowsFolder,
  MAC_LABEL,
  appleScriptLinkMac,
  unixCommand,
  windowsCommand,
  isOurUnixCommand,
  desktopOpenLinux,
  desktopAutostartLinux,
  desktopLinkLinux,
  macExecutable,
  infoPlistMac,
  launchAgentMac,
  plistLinkMac,
  windowsSetupScript,
  windowsRemoveScript,
  noProtocolMimeapps,
} from './systems.ts'
import { say as tx } from '../lang.ts'

export type Run = (cmd: string, args: string[]) => { status: number | null; stdout: string; stderr: string }

const runCommand: Run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 120e3 })
  return { status: r.error ? -1 : r.status, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') }
}

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']

/** The lines a script wrote, without the empty ones. */
const linesFrom = (output: string) => output.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

/** Package folder (where dist/ and package.json are) from the dist folder in use. */
export const packageOf = (distDir: string) => dirname(distDir)

/** The installed version this dist folder belongs to (~/.specialist-agent/agent/versions/x.y.z/dist), or null. */
export function folderVersion(distDir: string, c: AgentPaths): string | null {
  const pkg = resolve(packageOf(distDir))
  return dirname(pkg) === resolve(c.versions) ? pkg.slice(resolve(c.versions).length + 1) : null
}

function sizeKb(folder: string): number {
  let total = 0
  const walk = (p: string) => {
    for (const n of readdirSync(p, { withFileTypes: true })) {
      const f = join(p, n.name)
      if (n.isDirectory()) walk(f)
      else total += statSync(f).size
    }
  }
  try {
    walk(folder)
  } catch {
    // size is only informative
  }
  return total / 1024
}

/** Copies the package in use (npx or another folder) to versions/x.y.z. */
export function copyPackage(pkgDir: string, c: AgentPaths, version: string): string {
  const destination = join(c.versions, version)
  if (resolve(pkgDir) === resolve(destination)) return destination
  removePath(destination)
  mkdirSync(destination, { recursive: true })
  for (const item of ['dist', 'package.json', 'README.md', 'LICENSE']) {
    const from = join(pkgDir, item)
    // No fs.cpSync: on Windows it crashes the process when the home folder has an accent (see copyTree in specialist-context).
    if (existsSync(from)) copyTree(from, join(destination, item))
  }
  return destination
}

/** Writes the loader and points it to the version (keeping the previous one to go back to if the new one does not even open). Both via temporary file and rename. */
export function markVersion(c: AgentPaths, version: string) {
  mkdirSync(c.agent, { recursive: true })
  const previous = currentVersion(c.agent)
  writeText(c.launcher, LOADER)
  writeText(c.current, JSON.stringify(previous && previous !== version ? { version, previous } : { version }) + '\n')
}

/** What the user chose in `agent setup` (--no-autostart, --no-desktop, --no-protocol). An update via npx respects this. */
export interface Preferences {
  autoStart: boolean
  desktop: boolean
  protocol: boolean
}

const preferencesFile = (c: AgentPaths) => join(c.agent, 'preferences.json')

/** The saved choices, or null (first installation, old installation or a file that cannot be read). */
export function readPreferences(c: AgentPaths): Preferences | null {
  try {
    const j = JSON.parse(readFileSync(preferencesFile(c), 'utf8')) as Partial<Preferences>
    if (typeof j?.autoStart !== 'boolean' || typeof j.desktop !== 'boolean') return null
    return { autoStart: j.autoStart, desktop: j.desktop, protocol: j.protocol !== false }
  } catch {
    return null
  }
}

function writePreferences(c: AgentPaths, p: Preferences) {
  mkdirSync(c.agent, { recursive: true })
  writeFileSync(preferencesFile(c), JSON.stringify(p) + '\n')
}

export interface Configuration {
  os: OS
  c: AgentPaths
  node: string
  version: string
  /** dist folder of the version (where the icons come from). */
  distDir: string
  autoStart: boolean
  desktop: boolean
  /** Registers the site's specialist-agent:// links (default: yes). */
  protocol?: boolean
  run?: Run
}

function writeExecutable(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  chmodSync(file, 0o755)
}

/**
 * Does the command file exist and is it the one the agent generated (not a link and not from another tool, like npm i -g)?
 * It opens the file once and checks and reads that descriptor, so the file it checks is the file it reads.
 * O_NOFOLLOW refuses a link where the system has it; the lstat after opening covers Windows, which has no O_NOFOLLOW.
 */
function isOurCommand(c: AgentPaths): boolean {
  let fd: number | undefined
  try {
    fd = openSync(c.command, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    if (!fstatSync(fd).isFile() || lstatSync(c.command).isSymbolicLink()) return false
    return isOurUnixCommand(readFileSync(fd, 'utf8'), c.launcher)
  } catch {
    return false
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

/** Lines of `feito` that start like this are warnings, not success: whoever prints them shows another symbol. */
export const WARNING_PREFIX = 'aviso: '

/** The Windows special folders the script did not find (one SEM-PASTA line for each). */
const missingFolders = (lines: string[]): WindowsFolder[] => WINDOWS_FOLDERS.filter((p) => lines.includes(`${NO_FOLDER_MARK} ${p}`))

const FOLDER_NAME: Record<WindowsFolder, string> = { get Programs() { return tx('a pasta do menu Iniciar', 'the Start menu folder') }, get Desktop() { return tx('a pasta da área de trabalho', 'the desktop folder') }, get Startup() { return tx('a pasta Inicializar', 'the Startup folder') } }

/** The missing-folder warning. `wasMissing` says what was not created; null when the script was only going to remove the shortcut from there. */
const noFolderWarning = (folder: WindowsFolder, wasMissing: string | null) => tx(`${WARNING_PREFIX}${FOLDER_NAME[folder]} não foi encontrada`, `${WARNING_PREFIX}${FOLDER_NAME[folder]} was not found`) + (wasMissing ? tx(`, então ${wasMissing}`, `, so ${wasMissing}`) : tx(': se havia um atalho lá, ele ficou', ': if there was a shortcut there, it stayed'))

/** Writes the terminal command (Mac and Linux) only if the spot is free or already ours. Returns the warning, or null if it wrote. */
function writeUnixCommand(c: AgentPaths, node: string): string | null {
  if (lstatSync(c.command, { throwIfNoEntry: false }) && !isOurCommand(c)) return tx(`${WARNING_PREFIX}o comando specialist-agent no terminal não foi criado: já existe outro arquivo em ${c.command} (não mexi nele)`, `${WARNING_PREFIX}the specialist-agent command was not created in the terminal: there is already another file at ${c.command} (left as it is)`)
  writeExecutable(c.command, unixCommand(node, c.launcher))
  return null
}

/** Mac .icns icon from the PNG, with macOS's own tools (sips and iconutil). */
function macIcon(png: string, destination: string, run: Run) {
  const iconset = join(tmpdir(), `sa-icon-${process.pid}.iconset`)
  removePath(iconset)
  mkdirSync(iconset, { recursive: true })
  for (const n of [16, 32, 128, 256, 512]) {
    run('sips', ['-z', String(n), String(n), png, '--out', join(iconset, `icon_${n}x${n}.png`)])
    run('sips', ['-z', String(n * 2), String(n * 2), png, '--out', join(iconset, `icon_${n}x${n}@2x.png`)])
  }
  run('iconutil', ['-c', 'icns', iconset, '-o', destination])
  removePath(iconset)
}

const appMac = (c: AgentPaths) => join(c.home, 'Applications', `${NAME}.app`)
const launchAgentFile = (c: AgentPaths) => join(c.home, 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`)
const desktopLinux = (c: AgentPaths) => join(c.home, '.local', 'share', 'applications', 'specialist-agent.desktop')
const linuxAutostart = (c: AgentPaths) => join(c.home, '.config', 'autostart', 'specialist-agent-agente.desktop')
export const linkLinux = (c: AgentPaths) => join(c.home, '.local', 'share', 'applications', DESKTOP_LINK_LINUX)
export const mimeappsLinux = (c: AgentPaths) => join(c.home, '.config', 'mimeapps.list')
/** The app that receives the links on Mac lives inside the agent folder: it goes away when the agent goes away. */
export const appLinkMac = (c: AgentPaths) => join(c.agent, `${NAME} Link.app`)
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

/** Registers the specialist-agent:// links for this user only. Windows does it in the configure script (HKCU). */
function registerProtocol(o: Pick<Configuration, 'os' | 'c' | 'node'> & { run: Run }): boolean {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    removePath(app)
    const r = run('osacompile', ['-o', app, ...appleScriptLinkMac(o.node, c.launcher).flatMap((l) => ['-e', l])])
    if (r.status !== 0) return false
    const plist = join(app, 'Contents', 'Info.plist')
    for (const cmd of plistLinkMac()) run('/usr/libexec/PlistBuddy', ['-c', cmd, plist])
    // Info.plist changed: sign again (local signing), otherwise a Mac with Apple Silicon refuses to open it.
    run('codesign', ['--force', '--sign', '-', app])
    return run(LSREGISTER, ['-f', app]).status === 0
  }
  if (o.os === 'linux') {
    const file = linkLinux(c)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, desktopLinkLinux({ node: o.node, launcher: c.launcher }))
    run('update-desktop-database', [dirname(file)])
    return run('xdg-mime', ['default', DESKTOP_LINK_LINUX, PROTOCOL_MIME]).status === 0
  }
  return true
}

/** Takes our line out of the user's file. It is read and written through the same open file, so another one put in its place is not overwritten. */
function withoutProtocolLine(file: string) {
  let fd: number
  let empty = false
  try {
    fd = openSync(file, 'r+')
  } catch {
    return // no file, or not ours to write: there is nothing to undo
  }
  try {
    const before = readFileSync(fd, 'utf8')
    const after = noProtocolMimeapps(before)
    if (after === before) return
    ftruncateSync(fd, 0)
    // xdg-mime creates the file when there is none: with nothing else in it, it goes away too.
    if (/^[^[#\s]/m.test(after)) writeSync(fd, after, 0)
    else empty = true
  } finally {
    closeSync(fd)
  }
  if (empty) removePath(file)
}

/** Removes the links registration. On Windows, the remove script deletes the HKCU key. */
function removeProtocol(o: { os: OS; c: AgentPaths; run: Run }) {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    if (existsSync(app)) run(LSREGISTER, ['-u', app])
    removePath(app)
  } else if (o.os === 'linux') {
    removePath(linkLinux(c))
    withoutProtocolLine(mimeappsLinux(c))
    run('update-desktop-database', [dirname(linkLinux(c))])
  }
}

/** Shortcuts, autostart and the terminal command. Returns what was done, to show. */
export function configure(o: Configuration): string[] {
  const { c, os } = o
  const run = o.run || runCommand
  const done: string[] = []
  let commandWarning: string | null = null
  /** Windows without the Startup folder: the autostart shortcut was not created. */
  let noAutostart = false
  mkdirSync(c.agent, { recursive: true })
  for (const n of ['icon.png', 'icon.ico']) {
    const from = join(o.distDir, 'icons', n)
    if (existsSync(from)) copyFileSync(from, join(c.agent, n))
  }
  const protocol = o.protocol !== false
  const target = { node: o.node, launcher: c.launcher, version: o.version, agentDir: c.agent, bin: c.bin, logs: c.logs, autoStart: o.autoStart, desktop: o.desktop, protocol }

  if (os === 'win') {
    mkdirSync(c.bin, { recursive: true })
    // %USERPROFILE% only works in the .cmd when the installation is really in the home folder (not in a test SA_HOME).
    const profile = process.env.USERPROFILE && resolve(process.env.USERPROFILE).toLowerCase() === resolve(c.home).toLowerCase() ? c.home : undefined
    writeFileSync(c.command, windowsCommand(o.node, c.launcher, profile))
    const pathCopy = join(c.root, 'path-before.txt')
    const script = windowsSetupScript({ ...target, icon: join(c.agent, 'icon.ico'), sizeKb: sizeKb(join(c.versions, o.version)), pathCopy })
    const r = run('powershell.exe', [...PS, psEncoded(script)])
    if (r.status !== 0) throw new Error(tx(`não consegui criar os atalhos do Windows: ${(r.stderr || r.stdout).trim().slice(0, 300)}`, `could not create the Windows shortcuts: ${(r.stderr || r.stdout).trim().slice(0, 300)}`))
    // The script markers match on the whole line: one is the start of the other.
    const lines = linesFrom(r.stdout)
    // Special folder that does not exist: the shortcut there was skipped. Only a shortcut that was created goes into `done`.
    const noFolder = missingFolders(lines)
    const shortcuts = [!noFolder.includes('Programs') && tx('no menu Iniciar', 'in the Start menu'), o.desktop && !noFolder.includes('Desktop') && tx('na área de trabalho', 'on the desktop')].filter(Boolean)
    if (shortcuts.length) done.push(tx(`atalho ${shortcuts.join(' e ')}`, `shortcut ${shortcuts.join(' and ')}`))
    done.push(tx('Specialist Agent em Configurações > Aplicativos (para desinstalar)', 'Specialist Agent in Settings > Apps (to uninstall)'))
    if (noFolder.includes('Programs')) done.push(noFolderWarning('Programs', tx('o atalho de lá não foi criado', 'the shortcut there was not created')))
    if (noFolder.includes('Desktop')) done.push(noFolderWarning('Desktop', o.desktop ? tx('o atalho de lá não foi criado', 'the shortcut there was not created') : null))
    if (noFolder.includes('Startup')) done.push(noFolderWarning('Startup', o.autoStart ? tx('o agente não vai ligar sozinho quando você entrar no computador', 'the agent will not start on its own when you sign in to the computer') : null))
    noAutostart = noFolder.includes('Startup')
    if (lines.includes(PATH_CHANGED_MARK)) done.push(tx(`a pasta ${c.bin} entrou no PATH do seu usuário (o valor de antes ficou em ${pathCopy})`, `the folder ${c.bin} was added to your user PATH (the earlier value is in ${pathCopy})`))
    else if (lines.includes(PATH_CHANGED_NO_COPY_MARK)) done.push(tx(`a pasta ${c.bin} entrou no PATH do seu usuário (ele estava vazio antes)`, `the folder ${c.bin} was added to your user PATH (it was empty before)`))
  } else if (os === 'mac') {
    const app = appMac(c)
    removePath(app)
    mkdirSync(join(app, 'Contents', 'Resources'), { recursive: true })
    writeFileSync(join(app, 'Contents', 'Info.plist'), infoPlistMac(o.version))
    writeExecutable(join(app, 'Contents', 'MacOS', 'specialist-agent'), macExecutable(o.node, c.launcher))
    const png = join(c.agent, 'icon.png')
    if (existsSync(png)) macIcon(png, join(app, 'Contents', 'Resources', 'icon.icns'), run)
    run('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', app])
    done.push(tx(`o app ${NAME} em ~/Applications (Launchpad e Spotlight)`, `the ${NAME} app in ~/Applications (Launchpad and Spotlight)`))
    mkdirSync(c.logs, { recursive: true })
    const plist = launchAgentFile(c)
    if (o.autoStart) {
      mkdirSync(dirname(plist), { recursive: true })
      writeFileSync(plist, launchAgentMac(target))
    } else removePath(plist)
    commandWarning = writeUnixCommand(c, o.node)
  } else {
    const icon = join(c.agent, 'icon.png')
    const shortcut = desktopLinux(c)
    mkdirSync(dirname(shortcut), { recursive: true })
    writeFileSync(shortcut, desktopOpenLinux(target, icon))
    run('update-desktop-database', [dirname(shortcut)])
    done.push(tx(`${NAME} no menu de aplicativos`, `${NAME} in the applications menu`))
    const autostart = linuxAutostart(c)
    if (o.autoStart) {
      mkdirSync(dirname(autostart), { recursive: true })
      writeFileSync(autostart, desktopAutostartLinux(target))
    } else removePath(autostart)
    commandWarning = writeUnixCommand(c, o.node)
  }
  if (!protocol) {
    if (os !== 'win') removeProtocol({ os, c, run })
  } else if (os === 'win' || registerProtocol({ os, c, node: o.node, run })) done.push(tx('os botões Instalar e Remover do site abrem o gerenciador (links specialist-agent://, só para este usuário)', "the site's Install and Remove buttons open the manager (specialist-agent:// links, for this user only)"))
  else done.push(tx('os links specialist-agent:// não foram registrados; o site mostra o link de sempre', 'the specialist-agent:// links were not registered; the site shows the usual link'))
  writePreferences(c, { autoStart: o.autoStart, desktop: o.desktop, protocol })
  if (o.autoStart && !noAutostart) done.push(tx('o agente liga sozinho quando você entra no computador', 'the agent starts on its own when you sign in to the computer'))
  done.push(commandWarning || tx(`o comando specialist-agent no terminal (${c.command})`, `the specialist-agent command in the terminal (${c.command})`))
  // The Node the installation brought (the agent's node/ folder) belongs to the agent only, even if a folder above has a version manager's name.
  if (!isInside(o.node, c.node, os) && managerNode(o.node)) done.push(tx(`${WARNING_PREFIX}os atalhos usam o Node de um gerenciador de versões (${o.node}). Se essa versão sair ou mudar de lugar, eles param de abrir: rode "npx specialist-agent open" de novo, ou instale pelo site, que traz um Node só do agente`, `${WARNING_PREFIX}the shortcuts use the Node of a version manager (${o.node}). If that version is removed or moved, they stop opening: run "npx specialist-agent open" again, or install from the site, which brings a Node just for the agent`))
  return done
}

/**
 * Is Node in a version manager's folder (nvm, fnm, volta, mise, asdf...)? It moves or disappears on a
 * version change, and the shortcuts store the path. Also checks the link target (nvm for Windows uses one).
 */
export function managerNode(node: string, real: (p: string) => string = realpathSync.native): boolean {
  const seen = [node]
  try {
    seen.push(real(node))
  } catch {
    // path that does not exist here (tests, another system): only the text counts
  }
  return seen.some((p) => /[\\/](?:\.?nvm|nvm4w|\.?fnm|\.?volta|nodist|\.asdf|\.n|\.nodenv|mise|\.?nvs)[\\/]|fnm_multishells/i.test(p))
}

/** Is the path inside the folder? On Windows, case-insensitive. */
function isInside(filePath: string, folder: string, os: OS): boolean {
  const equal = (p: string) => (os === 'win' ? resolve(p).toLowerCase() : resolve(p))
  const rel = relative(equal(folder), equal(filePath))
  return !!rel && rel.split(/[\\/]/)[0] !== '..' && !isAbsolute(rel)
}

/** How many times the separate cmd tries to delete, about 2 seconds apart. */
export const DELETE_TRIES = 15

/**
 * cmd line that waits about 2 seconds (this process and the .cmd that called it exit) and deletes the folders. While one is
 * still there (a file in use: antivirus, a process still ending), it tries again every 2 seconds, `DELETE_TRIES` times in
 * all, and exits as soon as every folder is gone (`exit` ends the cmd, and the loop with it).
 */
export function deleteLaterLine(folders: string[]): string {
  const q = folders.map((p) => `"${p}"`)
  const gone = q.map((p) => `if not exist ${p} `).join('')
  return `"for /l %i in (1,1,${DELETE_TRIES}) do (ping -n 3 127.0.0.1 >nul & ${q.map((p) => `rmdir /s /q ${p}`).join(' & ')} & ${gone}exit)"`
}

/** The PowerShell that starts the cmd of `deleteLaterLine` with a hidden console (the line comes in `SA_DELETE_LINE`, so no
 *  path is quoted twice), as UTF-16 in base64 for `-EncodedCommand`. */
export const DELETE_LATER_LAUNCHER = psEncoded('Start-Process -FilePath $env:ComSpec -ArgumentList $env:SA_DELETE_LINE -WindowStyle Hidden -WorkingDirectory (Get-Location).Path')

/** On Windows, the Node in use is locked and the .cmd that called remove still reads its own file:
 *  deleting now breaks the terminal ("The system cannot find the path specified."). Deletes right after, separately, from the
 *  home folder: the terminal's current folder could be one of those being deleted, and the cmd would hold it. */
function deleteLater(folders: string[], cwd: string) {
  // A detached cmd has no console, so each `ping` it starts opened a console window of its own. A hidden PowerShell starts
  // the cmd with a hidden console instead (the cmd and its pings share it, and nothing shows) and ends at once. The cmd
  // outlives this process: Node lets a grandchild leave its job, and a detached Windows PowerShell would not run at all.
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', DELETE_LATER_LAUNCHER], {
    stdio: 'ignore',
    windowsHide: true,
    timeout: 30000,
    cwd,
    env: { ...process.env, SA_DELETE_LINE: '/d /s /c ' + deleteLaterLine(folders) },
  })
}

export interface Removal {
  os: OS
  c: AgentPaths
  /** Also deletes the settings, the registry and the logs (~/.specialist-agent). What was installed stays. */
  all: boolean
  run?: Run
  /** Renames the agent folder (tests pass one that fails, as with a file in use). */
  rename?: (from: string, to: string) => void
  /** Wait between rename attempts (tests pass one that does not wait). */
  wait?: (ms: number) => void
  /** Deletes the agent folder at the end, on Windows (tests pass one that fails, as with a file in use). */
  erase?: (folder: string) => void
  /** Deletes folders about 2 seconds later, trying again for about 30 s, on Windows (tests pass one that only records the list). */
  eraseLater?: (folders: string[]) => void
}

const sleep = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** Errors from a file held for a moment on Windows (antivirus, indexer, process that just exited). */
const STUCK = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'])

/**
 * Renames a folder patiently: on Windows the rename fails while any file inside is open,
 * and the antivirus opens files for a moment. Tries 8 times, over about 4 seconds, and only then returns the error.
 */
export function renamePatiently(from: string, to: string, rename: (from: string, to: string) => void = renameSync, wait: (ms: number) => void = sleep): void {
  for (let i = 0; ; i++) {
    try {
      rename(from, to)
      return
    } catch (e) {
      if (i >= 7 || !STUCK.has((e as NodeJS.ErrnoException).code || '')) throw e
      wait(100 * 2 ** Math.min(i, 3))
    }
  }
}

/** The removal stopped midway: `feito` holds what already went away and the message says what stayed. */
export class PartialRemovalError extends Error {
  done: string[]
  constructor(message: string, done: string[]) {
    super(message)
    this.name = 'PartialRemovalError'
    this.done = done
  }
}

export interface StoredItems {
  /** Items in the library (manifest.json). */
  stored: number
  /** Skills in disabled/skills and connectors in disabled/mcp.json: only the window enables them. */
  disabled: number
  /** Claude Code hooks and permission rules switched off in the window (saved-settings.json): their only copy. */
  settings: number
  /** AIs whose connectors have tools turned off by a profile (tool-filters.json): the only way back. */
  filters: number
  /** Files that could not be read: they count as full. */
  unreadable: string[]
  /** Other user data in the folder: profiles.json, trash/, removed/ and account/ (only those that exist and are not empty). */
  others: string[]
}

/** What the user stashed or disabled in ~/.specialist-agent that deleting the whole folder would lose. */
export function storedItems(c: AgentPaths): StoredItems {
  const r: StoredItems = { stored: 0, disabled: 0, settings: 0, filters: 0, unreadable: [], others: [] }
  const read = (file: string) => {
    if (!existsSync(file)) return null
    try {
      return readConfigJson(file)
    } catch {
      r.unreadable.push(file)
      return null
    }
  }
  const manifest = join(c.root, LIBRARY_FOLDER, MANIFEST_FILE)
  const m = read(manifest)
  if (m && m.version !== 1) r.unreadable.push(manifest)
  else if (m && Array.isArray(m.stored)) r.stored = m.stored.length
  const mcp = join(c.root, 'disabled', 'mcp.json')
  const off = read(mcp)
  if (off) r.disabled += Object.keys(off).length
  const skills = join(c.root, 'disabled', 'skills')
  try {
    r.disabled += readdirSync(skills, { withFileTypes: true }).filter((d) => !d.name.startsWith('.')).length
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.unreadable.push(skills)
  }
  // The stash is the only copy of a switched-off hook or rule: a note this version cannot read counts too.
  const stash = join(c.root, SETTINGS_STASH_FILE)
  const st = read(stash)
  if (st) {
    const s = settingsStashFromDisk(st)
    if (!s) r.unreadable.push(stash)
    else r.settings = s.stashed.length + (s.other?.length || 0)
  }
  const filters = join(c.root, TOOL_FILTERS_FILE)
  const tf = read(filters)
  if (tf) {
    const on = toolFiltersFromDisk(tf)
    if (on) r.filters = Object.keys(on).length
    else r.unreadable.push(filters)
  }
  if (existsSync(join(c.root, PROFILES_FILE))) r.others.push(PROFILES_FILE)
  for (const folder of ['trash', 'removed', 'account']) {
    try {
      if (readdirSync(join(c.root, folder)).length) r.others.push(folder + '/')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.unreadable.push(join(c.root, folder))
    }
  }
  return r
}

/** The refusal message for "uninstall --all-data", or null when nothing is stashed or disabled. */
export function refusesRemoveAll(c: AgentPaths): string | null {
  const g = storedItems(c)
  if (!g.stored && !g.disabled && !g.settings && !g.filters && !g.unreadable.length && !g.others.length) return null
  const n = (x: number) => `${x} ${x === 1 ? tx('item', 'item') : tx('itens', 'items')}`
  const lines = [tx('  Não apaguei nada: ~/.specialist-agent ainda guarda coisas suas.', '  Nothing was deleted: ~/.specialist-agent still keeps things of yours.')]
  if (g.stored) lines.push(tx(`    · ${n(g.stored)} guardado${g.stored === 1 ? '' : 's'} na biblioteca. Devolva com: specialist-agent library return --all`, `    · ${n(g.stored)} stored in the library. Return them with: specialist-agent library return --all`))
  if (g.disabled) lines.push(tx(`    · ${n(g.disabled)} desligado${g.disabled === 1 ? '' : 's'} no gerenciador (disabled/). O terminal não liga o que está lá: ligue na janela.`, `    · ${n(g.disabled)} turned off in the manager (disabled/). The terminal does not turn on what is there: turn it on in the window.`))
  if (g.settings)
    lines.push(tx(`    · ${g.settings} ${g.settings === 1 ? 'hook ou regra do Claude Code desligado' : 'hooks ou regras do Claude Code desligados'} no gerenciador (${SETTINGS_STASH_FILE}), a única cópia deles: ligue na janela, na aba Hooks e permissões.`, `    · ${g.settings} ${g.settings === 1 ? 'Claude Code hook or rule turned off' : 'Claude Code hooks or rules turned off'} in the manager (${SETTINGS_STASH_FILE}), their only copy: turn them on in the window, in the Hooks and permissions tab.`))
  if (g.filters) lines.push(tx(`    · Um perfil desligou ferramentas de conectores (${TOOL_FILTERS_FILE}). Volte antes com: specialist-agent profile --restore --ai all`, `    · A profile turned off tools of connectors (${TOOL_FILTERS_FILE}). Go back first with: specialist-agent profile --restore --ai all`))
  if (g.others.length) lines.push(tx(`    · Também guardam dados seus: ${g.others.join(', ')}. Salve uma cópia se quiser e apague à mão.`, `    · Also keep your data: ${g.others.join(', ')}. Save a copy if you want and delete them by hand.`))
  for (const file of g.unreadable) lines.push(tx(`    · Não consegui ler ${file}; por segurança conto como cheio. Conserte ou apague o arquivo à mão.`, `    · Could not read ${file}; to be safe it counts as full. Fix or delete the file by hand.`))
  lines.push(tx('  Sem --all-data, o uninstall tira só o agente e deixa os seus dados.', '  Without --all-data, uninstall removes only the agent and leaves your data.'))
  return lines.join('\n')
}

/**
 * What an uninstall without --all-data says of the router and the connector the controller created: they stay, also with
 * nothing stored. null: there is none. A manifest that cannot be read counts as none, because the command only informs.
 */
export function routerStays(c: AgentPaths, os: OS): string | null {
  let ais: string
  try {
    const { created } = createContextController({ home: c.home, project: null, os, catalog: null }).library.read()
    ais = AIS.filter((ai) => created.some((x) => x.ai === ai)).map((ai) => AI_NAME[ai]).join(', ')
  } catch {
    return null
  }
  return ais ? tx(`O roteador (a skill ${MANAGER_ROUTER_NAME}) e o conector do Specialist Agent seguem em: ${ais}. Para tirar os dois: npx specialist-agent agent uninstall --all-data`, `The router (the ${MANAGER_ROUTER_NAME} skill) and the Specialist Agent connector stay in: ${ais}. To take both out: npx specialist-agent agent uninstall --all-data`) : null
}

/** Removes from the AIs what the agent created (connector, router skill). What the user changed later stays. An unreadable file stops everything. */
function removeCreated(c: AgentPaths, os: OS): string[] {
  const ctl = createContextController({ home: c.home, project: null, os, catalog: null })
  const done: string[] = []
  // Checks all AIs before removing anything: an unreadable file in any of them stops everything, without changing anything.
  for (const ai of AIS) ctl.library.checkCreated(ai)
  for (const ai of AIS) {
    const r = ctl.library.removeCreated(ai)
    if (r.removed.length) done.push(tx(`${ai}: tirei ${r.removed.join(', ')}`, `${ai}: removed ${r.removed.join(', ')}`))
    for (const m of r.kept) done.push(tx(`${WARNING_PREFIX}${ai}: ${m} foi mudado por você e ficou no lugar`, `${WARNING_PREFIX}${ai}: ${m} was changed by you and stayed in place`))
  }
  return done
}

/**
 * The line that repeats remove through the loader, with the Node running the command: whoever installed from the site, without
 * Node on the system, has no npx. With nothing in the path that needs quotes, the line works in cmd and in PowerShell. With quotes,
 * only cmd understands it: in PowerShell, a line that starts with quotes is a string, not a command.
 */
export function retryRemovalLine(node: string, loader: string, all: boolean): { linha: string; soCmd: boolean } {
  const soCmd = [node, loader].some((p) => !/^[\p{L}\p{N}_.:\\/-]+$/u.test(p))
  const arg = (p: string) => (soCmd ? `"${p}"` : p)
  return { linha: `${arg(node)} ${arg(loader)} agent uninstall${all ? ' --all-data' : ''}`, soCmd }
}

/**
 * Windows, before removing anything: the agent folder is renamed and back, only as a proof. With a file in use
 * (antivirus, agent that did not exit) the rename fails here, with nothing changed; finding that out after the shortcuts left
 * the folder with no shortcut at all. The folder is not out of place while the rest runs: whoever interrupts the command midway
 * keeps the whole installation and can repeat remove.
 */
function proveFolderFree(o: Removal): void {
  const { c } = o
  const leaving = c.agent + '.leaving'
  const reason = (e: unknown) => (e as NodeJS.ErrnoException).code || (e as Error).message
  // How to repeat with the folder stuck at agent.leaving: the .cmd and the shortcuts point to agent/ and do not open. The
  // loader opens from wherever it is, and remove puts the folder back right at the start. npx stays as a second way out.
  const repeat = () => {
    const npx = `npx specialist-agent agent uninstall${o.all ? ' --all-data' : ''}`
    const loader = join(leaving, 'start.mjs')
    if (!existsSync(loader)) return tx(`Feche o Specialist Agent e rode: ${npx}`, `Close Specialist Agent and run: ${npx}`)
    const { linha, soCmd } = retryRemovalLine(process.execPath, loader, o.all)
    return tx(`Feche o Specialist Agent e rode${soCmd ? ' no Prompt de Comando (cmd)' : ''}:\n    ${linha}\n  Quem tem o Node.js instalado no computador também pode rodar: ${npx}`, `Close Specialist Agent and run${soCmd ? ' in Command Prompt (cmd)' : ''}:\n    ${linha}\n  If Node.js is installed on the computer, you can also run: ${npx}`)
  }
  // Removal interrupted right in the middle of the proof: the folder kept the exit name. Rename it back and continue.
  if (!existsSync(c.agent) && existsSync(leaving)) {
    try {
      renamePatiently(leaving, c.agent, o.rename, o.wait)
    } catch (e) {
      throw new Error(tx(`uma remoção anterior deixou a pasta do agente em ${leaving} e não consegui devolver ao nome certo (${reason(e)}). ${repeat()}`, `an earlier removal left the agent's folder at ${leaving} and it could not be given its right name back (${reason(e)}). ${repeat()}`))
    }
  }
  if (!existsSync(c.agent)) return
  try {
    // Leftover from an old removal: with it in the way, the rename would fail as if the folder were in use.
    removePath(leaving)
  } catch (e) {
    throw new Error(tx(`não consegui apagar a sobra de uma remoção anterior (${reason(e)}): ${leaving}. Apague essa pasta à mão e tente de novo`, `could not delete what was left of an earlier removal (${reason(e)}): ${leaving}. Delete that folder by hand and try again`))
  }
  try {
    renamePatiently(c.agent, leaving, o.rename, o.wait)
  } catch (e) {
    throw new Error(tx(`a pasta do agente está em uso (${reason(e)}): ${c.agent}. Feche o Specialist Agent e tente de novo`, `the agent's folder is in use (${reason(e)}): ${c.agent}. Close Specialist Agent and try again`))
  }
  try {
    renamePatiently(leaving, c.agent, o.rename, o.wait)
  } catch (e) {
    throw new Error(tx(`a pasta do agente ficou em ${leaving}: troquei o nome para conferir se ela estava livre e não consegui devolver (${reason(e)}). Os atalhos e o comando no terminal não abrem enquanto ela estiver lá. ${repeat()}`, `the agent's folder is now at ${leaving}: it was renamed to check that it was free and could not be renamed back (${reason(e)}). The shortcuts and the terminal command do not open while it is there. ${repeat()}`))
  }
}

export function remove(o: Removal): string[] {
  const { c, os } = o
  const run = o.run || runCommand
  const refusal = o.all ? refusesRemoveAll(c) : null
  if (refusal) throw new Error(refusal)
  const done: string[] = []
  if (os === 'win') proveFolderFree(o)
  // The manifest goes away with the folder: before that, removes from the AI configs the connector and the router skill the agent created.
  if (o.all) done.push(...removeCreated(c, os))
  if (os === 'win') {
    const r = run('powershell.exe', [...PS, psEncoded(windowsRemoveScript(c.bin, c.launcher))])
    const lines = linesFrom(r.stdout)
    // Special folder that does not exist: the script had no way to remove the shortcut there. Not a leftover, a warning.
    const noFolder = missingFolders(lines).map((p) => noFolderWarning(p, null))
    if (r.status !== 0) {
      // The script writes one line for each thing that did not go away. With no line at all, it did not even finish.
      const leftovers = lines.filter((l) => !l.startsWith(`${NO_FOLDER_MARK} `))
      const remained = leftovers.length ? tx(`ficou no Windows: ${leftovers.join(', ')}`, `left in Windows: ${leftovers.join(', ')}`) : tx('o PowerShell não terminou', 'PowerShell did not finish')
      throw new PartialRemovalError(tx(`não tirei tudo (${remained}). As pastas do agente continuam no lugar: rode o uninstall de novo.`, `not everything was removed (${remained}). The agent's folders are still in place: run uninstall again.`), [...done, ...noFolder])
    }
    done.push(tx('atalhos, início automático, os links specialist-agent:// e a entrada em Configurações > Aplicativos', 'shortcuts, automatic start, the specialist-agent:// links and the entry in Settings > Apps'), ...noFolder)
  } else if (os === 'mac') {
    removeProtocol({ os, c, run })
    const uid = typeof process.getuid === 'function' ? process.getuid() : 0
    run('launchctl', ['bootout', `gui/${uid}/${MAC_LABEL}`])
    removePath(launchAgentFile(c))
    removePath(appMac(c))
    done.push(tx(`o app ${NAME}, o início automático e os links specialist-agent://`, `the ${NAME} app, the automatic start and the specialist-agent:// links`))
  } else {
    removePath(desktopLinux(c))
    removePath(linuxAutostart(c))
    removeProtocol({ os, c, run })
    done.push(tx('o atalho e o início automático', 'the shortcut and the automatic start'))
  }
  if (os === 'win') {
    // The proof at the start passed, but a file may have been opened since then: if the folder does not delete now, it goes
    // with the others, right after.
    let remained = false
    try {
      ;(o.erase || removePath)(c.agent)
    } catch {
      remained = true
      done.push(tx(`${WARNING_PREFIX}a pasta ${c.agent} não apagou agora (arquivo em uso). Tento de novo em instantes; se ela continuar aí, apague à mão`, `${WARNING_PREFIX}the folder ${c.agent} could not be deleted now (file in use). It will be tried again shortly; if it is still there, delete it by hand`))
    }
    ;(o.eraseLater || ((folders) => deleteLater(folders, c.home)))(o.all ? [c.root] : [c.bin, c.node, ...(remained ? [c.agent] : [])])
  } else {
    removePath(c.agent)
    if (isOurCommand(c)) removePath(c.command)
    else if (lstatSync(c.command, { throwIfNoEntry: false })) done.push(tx(`${WARNING_PREFIX}o arquivo ${c.command} não é do agente e ficou no lugar`, `${WARNING_PREFIX}the file ${c.command} does not belong to the agent and stayed in place`))
    removePath(o.all ? c.root : c.node)
  }
  done.push(o.all ? tx('o agente e os dados dele (~/.specialist-agent)', 'the agent and its data (~/.specialist-agent)') : tx('o agente (os seus ajustes ficam em ~/.specialist-agent)', 'the agent (your settings stay in ~/.specialist-agent)'))
  return done
}
