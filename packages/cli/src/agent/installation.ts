// Installs, configures and removes the agent on the user's computer (without administrator).
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { IAS } from '@specialist-agent/core/controlador/tipos'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import { gravarTexto, lerConfigJson } from '@specialist-agent/core/node/controlador/arquivos'
import { criarControlador } from '@specialist-agent/core/node/controlador/controlador'
import { copiarPasta } from '@specialist-agent/core/node/controlador/copiar'
import type { OS } from '@specialist-agent/core/types'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { psCodificado } from '@specialist-agent/gerenciador/agente/sistema'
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

/** The installed version this dist folder belongs to (~/.specialist-agent/agente/versoes/x.y.z/dist), or null. */
export function folderVersion(distDir: string, c: AgentPaths): string | null {
  const pkg = resolve(packageOf(distDir))
  return dirname(pkg) === resolve(c.versoes) ? pkg.slice(resolve(c.versoes).length + 1) : null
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

/** Copies the package in use (npx or another folder) to versoes/x.y.z. */
export function copyPackage(pkgDir: string, c: AgentPaths, version: string): string {
  const destination = join(c.versoes, version)
  if (resolve(pkgDir) === resolve(destination)) return destination
  apagar(destination)
  mkdirSync(destination, { recursive: true })
  for (const item of ['dist', 'package.json', 'README.md', 'LICENSE']) {
    const from = join(pkgDir, item)
    // No fs.cpSync: on Windows it crashes the process when the home folder has an accent (see copiar.ts).
    if (existsSync(from)) copiarPasta(from, join(destination, item))
  }
  return destination
}

/** Writes the loader and points it to the version (keeping the previous one to go back to if the new one does not even open). Both via temporary file and rename. */
export function markVersion(c: AgentPaths, versao: string) {
  mkdirSync(c.agente, { recursive: true })
  const anterior = versaoAtual(c.agente)
  gravarTexto(c.carregador, LOADER)
  gravarTexto(c.atual, JSON.stringify(anterior && anterior !== versao ? { versao, anterior } : { versao }) + '\n')
}

/** What the user chose in `agente configurar` (--sem-inicio, --sem-atalho, --sem-protocolo). An update via npx respects this. */
export interface Preferences {
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  protocolo: boolean
}

const preferencesFile = (c: AgentPaths) => join(c.agente, 'preferencias.json')

/** The saved choices, or null (first installation, old installation or a file that cannot be read). */
export function readPreferences(c: AgentPaths): Preferences | null {
  try {
    const j = JSON.parse(readFileSync(preferencesFile(c), 'utf8')) as Partial<Preferences>
    if (typeof j.inicioAutomatico !== 'boolean' || typeof j.areaDeTrabalho !== 'boolean') return null
    return { inicioAutomatico: j.inicioAutomatico, areaDeTrabalho: j.areaDeTrabalho, protocolo: j.protocolo !== false }
  } catch {
    return null
  }
}

function writePreferences(c: AgentPaths, p: Preferences) {
  mkdirSync(c.agente, { recursive: true })
  writeFileSync(preferencesFile(c), JSON.stringify(p) + '\n')
}

export interface Configuration {
  os: OS
  c: AgentPaths
  node: string
  versao: string
  /** dist folder of the version (where the icons come from). */
  distDir: string
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  /** Registers the site's specialist-agent:// links (default: yes). */
  protocolo?: boolean
  run?: Run
}

function writeExecutable(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  chmodSync(file, 0o755)
}

/** Does the command file exist and is it the one the agent generated (not a link and not from another tool, like npm i -g)? */
function isOurCommand(c: AgentPaths): boolean {
  try {
    const st = lstatSync(c.comando)
    return st.isFile() && isOurUnixCommand(readFileSync(c.comando, 'utf8'), c.carregador)
  } catch {
    return false
  }
}

/** Lines of `feito` that start like this are warnings, not success: whoever prints them shows another symbol. */
export const WARNING_PREFIX = 'aviso: '

/** The Windows special folders the script did not find (one SEM-PASTA line for each). */
const missingFolders = (lines: string[]): WindowsFolder[] => WINDOWS_FOLDERS.filter((p) => lines.includes(`${NO_FOLDER_MARK} ${p}`))

const FOLDER_NAME: Record<WindowsFolder, string> = { Programs: 'a pasta do menu Iniciar', Desktop: 'a pasta da área de trabalho', Startup: 'a pasta Inicializar' }

/** The missing-folder warning. `wasMissing` says what was not created; null when the script was only going to remove the shortcut from there. */
const noFolderWarning = (folder: WindowsFolder, wasMissing: string | null) => `${WARNING_PREFIX}${FOLDER_NAME[folder]} não foi encontrada` + (wasMissing ? `, então ${wasMissing}` : ': se havia um atalho lá, ele ficou')

/** Writes the terminal command (Mac and Linux) only if the spot is free or already ours. Returns the warning, or null if it wrote. */
function writeUnixCommand(c: AgentPaths, node: string): string | null {
  if (lstatSync(c.comando, { throwIfNoEntry: false }) && !isOurCommand(c)) return `${WARNING_PREFIX}o comando specialist-agent no terminal não foi criado: já existe outro arquivo em ${c.comando} (não mexi nele)`
  writeExecutable(c.comando, unixCommand(node, c.carregador))
  return null
}

/** Mac .icns icon from the PNG, with macOS's own tools (sips and iconutil). */
function macIcon(png: string, destination: string, run: Run) {
  const iconset = join(tmpdir(), `sa-icone-${process.pid}.iconset`)
  apagar(iconset)
  mkdirSync(iconset, { recursive: true })
  for (const n of [16, 32, 128, 256, 512]) {
    run('sips', ['-z', String(n), String(n), png, '--out', join(iconset, `icon_${n}x${n}.png`)])
    run('sips', ['-z', String(n * 2), String(n * 2), png, '--out', join(iconset, `icon_${n}x${n}@2x.png`)])
  }
  run('iconutil', ['-c', 'icns', iconset, '-o', destination])
  apagar(iconset)
}

const appMac = (c: AgentPaths) => join(c.home, 'Applications', `${NAME}.app`)
const launchAgentFile = (c: AgentPaths) => join(c.home, 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`)
const desktopLinux = (c: AgentPaths) => join(c.home, '.local', 'share', 'applications', 'specialist-agent.desktop')
const linuxAutostart = (c: AgentPaths) => join(c.home, '.config', 'autostart', 'specialist-agent-agente.desktop')
export const linkLinux = (c: AgentPaths) => join(c.home, '.local', 'share', 'applications', DESKTOP_LINK_LINUX)
export const mimeappsLinux = (c: AgentPaths) => join(c.home, '.config', 'mimeapps.list')
/** The app that receives the links on Mac lives inside the agent folder: it goes away when the agent goes away. */
export const appLinkMac = (c: AgentPaths) => join(c.agente, `${NAME} Link.app`)
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

/** Registers the specialist-agent:// links for this user only. Windows does it in the configure script (HKCU). */
function registerProtocol(o: Pick<Configuration, 'os' | 'c' | 'node'> & { run: Run }): boolean {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    apagar(app)
    const r = run('osacompile', ['-o', app, ...appleScriptLinkMac(o.node, c.carregador).flatMap((l) => ['-e', l])])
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
    writeFileSync(file, desktopLinkLinux({ node: o.node, carregador: c.carregador }))
    run('update-desktop-database', [dirname(file)])
    return run('xdg-mime', ['default', DESKTOP_LINK_LINUX, PROTOCOL_MIME]).status === 0
  }
  return true
}

/** Removes the links registration. On Windows, the remove script deletes the HKCU key. */
function removeProtocol(o: { os: OS; c: AgentPaths; run: Run }) {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    if (existsSync(app)) run(LSREGISTER, ['-u', app])
    apagar(app)
  } else if (o.os === 'linux') {
    apagar(linkLinux(c))
    const mime = mimeappsLinux(c)
    if (existsSync(mime)) {
      const before = readFileSync(mime, 'utf8')
      const after = noProtocolMimeapps(before)
      if (after !== before) writeFileSync(mime, after)
    }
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
  mkdirSync(c.agente, { recursive: true })
  for (const n of ['icone.png', 'icone.ico']) {
    const from = join(o.distDir, 'icones', n)
    if (existsSync(from)) copyFileSync(from, join(c.agente, n))
  }
  const protocolo = o.protocolo !== false
  const target = { node: o.node, carregador: c.carregador, versao: o.versao, agenteDir: c.agente, bin: c.bin, logs: c.logs, inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo }

  if (os === 'win') {
    mkdirSync(c.bin, { recursive: true })
    // %USERPROFILE% only works in the .cmd when the installation is really in the home folder (not in a test SA_HOME).
    const profile = process.env.USERPROFILE && resolve(process.env.USERPROFILE).toLowerCase() === resolve(c.home).toLowerCase() ? c.home : undefined
    writeFileSync(c.comando, windowsCommand(o.node, c.carregador, profile))
    const copiaDoPath = join(c.raiz, 'path-antes.txt')
    const script = windowsSetupScript({ ...target, icone: join(c.agente, 'icone.ico'), tamanhoKb: sizeKb(join(c.versoes, o.versao)), copiaDoPath })
    const r = run('powershell.exe', [...PS, psCodificado(script)])
    if (r.status !== 0) throw new Error(`não consegui criar os atalhos do Windows: ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    // The script markers match on the whole line: one is the start of the other.
    const lines = linesFrom(r.stdout)
    // Special folder that does not exist: the shortcut there was skipped. Only a shortcut that was created goes into `done`.
    const noFolder = missingFolders(lines)
    const shortcuts = [!noFolder.includes('Programs') && 'no menu Iniciar', o.areaDeTrabalho && !noFolder.includes('Desktop') && 'na área de trabalho'].filter(Boolean)
    if (shortcuts.length) done.push(`atalho ${shortcuts.join(' e ')}`)
    done.push('Specialist Agent em Configurações > Aplicativos (para desinstalar)')
    if (noFolder.includes('Programs')) done.push(noFolderWarning('Programs', 'o atalho de lá não foi criado'))
    if (noFolder.includes('Desktop')) done.push(noFolderWarning('Desktop', o.areaDeTrabalho ? 'o atalho de lá não foi criado' : null))
    if (noFolder.includes('Startup')) done.push(noFolderWarning('Startup', o.inicioAutomatico ? 'o agente não vai ligar sozinho quando você entrar no computador' : null))
    noAutostart = noFolder.includes('Startup')
    if (lines.includes(PATH_CHANGED_MARK)) done.push(`a pasta ${c.bin} entrou no PATH do seu usuário (o valor de antes ficou em ${copiaDoPath})`)
    else if (lines.includes(PATH_CHANGED_NO_COPY_MARK)) done.push(`a pasta ${c.bin} entrou no PATH do seu usuário (ele estava vazio antes)`)
  } else if (os === 'mac') {
    const app = appMac(c)
    apagar(app)
    mkdirSync(join(app, 'Contents', 'Resources'), { recursive: true })
    writeFileSync(join(app, 'Contents', 'Info.plist'), infoPlistMac(o.versao))
    writeExecutable(join(app, 'Contents', 'MacOS', 'specialist-agent'), macExecutable(o.node, c.carregador))
    const png = join(c.agente, 'icone.png')
    if (existsSync(png)) macIcon(png, join(app, 'Contents', 'Resources', 'icone.icns'), run)
    run('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', app])
    done.push(`o app ${NAME} em ~/Applications (Launchpad e Spotlight)`)
    mkdirSync(c.logs, { recursive: true })
    const plist = launchAgentFile(c)
    if (o.inicioAutomatico) {
      mkdirSync(dirname(plist), { recursive: true })
      writeFileSync(plist, launchAgentMac(target))
    } else apagar(plist)
    commandWarning = writeUnixCommand(c, o.node)
  } else {
    const icon = join(c.agente, 'icone.png')
    const shortcut = desktopLinux(c)
    mkdirSync(dirname(shortcut), { recursive: true })
    writeFileSync(shortcut, desktopOpenLinux(target, icon))
    run('update-desktop-database', [dirname(shortcut)])
    done.push(`${NAME} no menu de aplicativos`)
    const autostart = linuxAutostart(c)
    if (o.inicioAutomatico) {
      mkdirSync(dirname(autostart), { recursive: true })
      writeFileSync(autostart, desktopAutostartLinux(target))
    } else apagar(autostart)
    commandWarning = writeUnixCommand(c, o.node)
  }
  if (!protocolo) {
    if (os !== 'win') removeProtocol({ os, c, run })
  } else if (os === 'win' || registerProtocol({ os, c, node: o.node, run })) done.push('os botões Instalar e Remover do site abrem o gerenciador (links specialist-agent://, só para este usuário)')
  else done.push('os links specialist-agent:// não foram registrados; o site mostra o link de sempre')
  writePreferences(c, { inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo })
  if (o.inicioAutomatico && !noAutostart) done.push('o agente liga sozinho quando você entra no computador')
  done.push(commandWarning || `o comando specialist-agent no terminal (${c.comando})`)
  // The Node the installation brought (the agent's node/ folder) belongs to the agent only, even if a folder above has a version manager's name.
  if (!isInside(o.node, c.node, os) && managerNode(o.node)) done.push(`${WARNING_PREFIX}os atalhos usam o Node de um gerenciador de versões (${o.node}). Se essa versão sair ou mudar de lugar, eles param de abrir: rode "npx specialist-agent abrir" de novo, ou instale pelo site, que traz um Node só do agente`)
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

/** cmd line that waits about 2 seconds (this process and the .cmd that called it exit) and deletes the folders. */
export function deleteLaterLine(folders: string[]): string {
  return `"ping -n 3 127.0.0.1 >nul & ${folders.map((p) => `rmdir /s /q "${p}"`).join(' & ')}"`
}

/** On Windows, the Node in use is locked and the .cmd that called remove still reads its own file:
 *  deleting now breaks the terminal ("The system cannot find the path specified."). Deletes right after, separately. */
function deleteLater(folders: string[]) {
  const p = spawn('cmd.exe', ['/d', '/s', '/c', deleteLaterLine(folders)], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
  p.on('error', () => undefined)
  p.unref()
}

export interface Removal {
  os: OS
  c: AgentPaths
  /** Also deletes the settings, the registry and the logs (~/.specialist-agent). What was installed stays. */
  tudo: boolean
  run?: Run
  /** Renames the agent folder (tests pass one that fails, as with a file in use). */
  renomear?: (from: string, to: string) => void
  /** Wait between rename attempts (tests pass one that does not wait). */
  esperar?: (ms: number) => void
  /** Deletes the agent folder at the end, on Windows (tests pass one that fails, as with a file in use). */
  apagar?: (folder: string) => void
  /** Deletes folders about 2 seconds later, on Windows (tests pass one that only records the list). */
  apagarDepois?: (folders: string[]) => void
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
  feito: string[]
  constructor(message: string, done: string[]) {
    super(message)
    this.name = 'ErroRemocaoParcial'
    this.feito = done
  }
}

export interface StoredItems {
  /** Items in the library (manifesto.json). */
  guardados: number
  /** Skills in disabled/skills and connectors in disabled/mcp.json: only the window enables them. */
  desligados: number
  /** Files that could not be read: they count as full. */
  ilegiveis: string[]
  /** Other user data in the folder: perfis.json, lixeira/ and conta/ (only those that exist and are not empty). */
  outros: string[]
}

/** What the user stashed or disabled in ~/.specialist-agent that deleting the whole folder would lose. */
export function storedItems(c: AgentPaths): StoredItems {
  const r: StoredItems = { guardados: 0, desligados: 0, ilegiveis: [], outros: [] }
  const read = (file: string) => {
    if (!existsSync(file)) return null
    try {
      return lerConfigJson(file)
    } catch {
      r.ilegiveis.push(file)
      return null
    }
  }
  const manifest = join(c.raiz, 'biblioteca', 'manifesto.json')
  const m = read(manifest)
  if (m && m.versao !== 1) r.ilegiveis.push(manifest)
  else if (m && Array.isArray(m.guardados)) r.guardados = m.guardados.length
  const mcp = join(c.raiz, 'disabled', 'mcp.json')
  const off = read(mcp)
  if (off) r.desligados += Object.keys(off).length
  const skills = join(c.raiz, 'disabled', 'skills')
  try {
    r.desligados += readdirSync(skills, { withFileTypes: true }).filter((d) => !d.name.startsWith('.')).length
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.ilegiveis.push(skills)
  }
  if (existsSync(join(c.raiz, 'perfis.json'))) r.outros.push('perfis.json')
  for (const folder of ['lixeira', 'conta']) {
    try {
      if (readdirSync(join(c.raiz, folder)).length) r.outros.push(folder + '/')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.ilegiveis.push(join(c.raiz, folder))
    }
  }
  return r
}

/** The refusal message for "remover --tudo", or null when nothing is stashed or disabled. */
export function refusesRemoveAll(c: AgentPaths): string | null {
  const g = storedItems(c)
  if (!g.guardados && !g.desligados && !g.ilegiveis.length && !g.outros.length) return null
  const n = (x: number) => `${x} ${x === 1 ? 'item' : 'itens'}`
  const lines = ['  Não apaguei nada: ~/.specialist-agent ainda guarda coisas suas.']
  if (g.guardados) lines.push(`    · ${n(g.guardados)} guardado${g.guardados === 1 ? '' : 's'} na biblioteca. Devolva com: specialist-agent biblioteca devolver --todos`)
  if (g.desligados) lines.push(`    · ${n(g.desligados)} desligado${g.desligados === 1 ? '' : 's'} no gerenciador (disabled/). O terminal não liga o que está lá: ligue na janela.`)
  if (g.outros.length) lines.push(`    · Também guardam dados seus: ${g.outros.join(', ')}. Salve uma cópia se quiser e apague à mão.`)
  for (const file of g.ilegiveis) lines.push(`    · Não consegui ler ${file}; por segurança conto como cheio. Conserte ou apague o arquivo à mão.`)
  lines.push('  Sem --tudo, o remover tira só o agente e deixa os seus dados.')
  return lines.join('\n')
}

/** Removes from the AIs what the agent created (connector, router skill). What the user changed later stays. An unreadable file stops everything. */
function removeCreated(c: AgentPaths, os: OS): string[] {
  const ctl = criarControlador({ home: c.home, projeto: null, os, catalog: null })
  const done: string[] = []
  // Checks all AIs before removing anything: an unreadable file in any of them stops everything, without changing anything.
  for (const ai of IAS) ctl.biblioteca.conferirCriados(ai)
  for (const ai of IAS) {
    const r = ctl.biblioteca.removerCriados(ai)
    if (r.removidos.length) done.push(`${ai}: tirei ${r.removidos.join(', ')}`)
    for (const m of r.mantidos) done.push(`${WARNING_PREFIX}${ai}: ${m} foi mudado por você e ficou no lugar`)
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
  return { linha: `${arg(node)} ${arg(loader)} agente remover${all ? ' --tudo' : ''}`, soCmd }
}

/**
 * Windows, before removing anything: the agent folder is renamed and back, only as a proof. With a file in use
 * (antivirus, agent that did not exit) the rename fails here, with nothing changed; finding that out after the shortcuts left
 * the folder with no shortcut at all. The folder is not out of place while the rest runs: whoever interrupts the command midway
 * keeps the whole installation and can repeat remove.
 */
function proveFolderFree(o: Removal): void {
  const { c } = o
  const leaving = c.agente + '.saindo'
  const reason = (e: unknown) => (e as NodeJS.ErrnoException).code || (e as Error).message
  // How to repeat with the folder stuck at agente.saindo: the .cmd and the shortcuts point to agente/ and do not open. The
  // loader opens from wherever it is, and remove puts the folder back right at the start. npx stays as a second way out.
  const repeat = () => {
    const npx = `npx specialist-agent agente remover${o.tudo ? ' --tudo' : ''}`
    const loader = join(leaving, 'iniciar.mjs')
    if (!existsSync(loader)) return `Feche o Specialist Agent e rode: ${npx}`
    const { linha, soCmd } = retryRemovalLine(process.execPath, loader, o.tudo)
    return `Feche o Specialist Agent e rode${soCmd ? ' no Prompt de Comando (cmd)' : ''}:\n    ${linha}\n  Quem tem o Node.js instalado no computador também pode rodar: ${npx}`
  }
  // Removal interrupted right in the middle of the proof: the folder kept the exit name. Rename it back and continue.
  if (!existsSync(c.agente) && existsSync(leaving)) {
    try {
      renamePatiently(leaving, c.agente, o.renomear, o.esperar)
    } catch (e) {
      throw new Error(`uma remoção anterior deixou a pasta do agente em ${leaving} e não consegui devolver ao nome certo (${reason(e)}). ${repeat()}`)
    }
  }
  if (!existsSync(c.agente)) return
  try {
    // Leftover from an old removal: with it in the way, the rename would fail as if the folder were in use.
    apagar(leaving)
  } catch (e) {
    throw new Error(`não consegui apagar a sobra de uma remoção anterior (${reason(e)}): ${leaving}. Apague essa pasta à mão e tente de novo`)
  }
  try {
    renamePatiently(c.agente, leaving, o.renomear, o.esperar)
  } catch (e) {
    throw new Error(`a pasta do agente está em uso (${reason(e)}): ${c.agente}. Feche o Specialist Agent e tente de novo`)
  }
  try {
    renamePatiently(leaving, c.agente, o.renomear, o.esperar)
  } catch (e) {
    throw new Error(`a pasta do agente ficou em ${leaving}: troquei o nome para conferir se ela estava livre e não consegui devolver (${reason(e)}). Os atalhos e o comando no terminal não abrem enquanto ela estiver lá. ${repeat()}`)
  }
}

export function remove(o: Removal): string[] {
  const { c, os } = o
  const run = o.run || runCommand
  const refusal = o.tudo ? refusesRemoveAll(c) : null
  if (refusal) throw new Error(refusal)
  const done: string[] = []
  if (os === 'win') proveFolderFree(o)
  // The manifest goes away with the folder: before that, removes from the AI configs the connector and the router skill the agent created.
  if (o.tudo) done.push(...removeCreated(c, os))
  if (os === 'win') {
    const r = run('powershell.exe', [...PS, psCodificado(windowsRemoveScript(c.bin, c.carregador))])
    const lines = linesFrom(r.stdout)
    // Special folder that does not exist: the script had no way to remove the shortcut there. Not a leftover, a warning.
    const noFolder = missingFolders(lines).map((p) => noFolderWarning(p, null))
    if (r.status !== 0) {
      // The script writes one line for each thing that did not go away. With no line at all, it did not even finish.
      const leftovers = lines.filter((l) => !l.startsWith(`${NO_FOLDER_MARK} `))
      const remained = leftovers.length ? `ficou no Windows: ${leftovers.join(', ')}` : 'o PowerShell não terminou'
      throw new PartialRemovalError(`não tirei tudo (${remained}). As pastas do agente continuam no lugar: rode o remover de novo.`, [...done, ...noFolder])
    }
    done.push('atalhos, início automático, os links specialist-agent:// e a entrada em Configurações > Aplicativos', ...noFolder)
  } else if (os === 'mac') {
    removeProtocol({ os, c, run })
    const uid = typeof process.getuid === 'function' ? process.getuid() : 0
    run('launchctl', ['bootout', `gui/${uid}/${MAC_LABEL}`])
    apagar(launchAgentFile(c))
    apagar(appMac(c))
    done.push(`o app ${NAME}, o início automático e os links specialist-agent://`)
  } else {
    apagar(desktopLinux(c))
    apagar(linuxAutostart(c))
    removeProtocol({ os, c, run })
    done.push('o atalho e o início automático')
  }
  if (os === 'win') {
    // The proof at the start passed, but a file may have been opened since then: if the folder does not delete now, it goes
    // with the others, right after.
    let remained = false
    try {
      ;(o.apagar || apagar)(c.agente)
    } catch {
      remained = true
      done.push(`${WARNING_PREFIX}a pasta ${c.agente} não apagou agora (arquivo em uso). Tento de novo em instantes; se ela continuar aí, apague à mão`)
    }
    ;(o.apagarDepois || deleteLater)(o.tudo ? [c.raiz] : [c.bin, c.node, ...(remained ? [c.agente] : [])])
  } else {
    apagar(c.agente)
    if (isOurCommand(c)) apagar(c.comando)
    else if (lstatSync(c.comando, { throwIfNoEntry: false })) done.push(`${WARNING_PREFIX}o arquivo ${c.comando} não é do agente e ficou no lugar`)
    apagar(o.tudo ? c.raiz : c.node)
  }
  done.push(o.tudo ? 'o agente e os dados dele (~/.specialist-agent)' : 'o agente (os seus ajustes ficam em ~/.specialist-agent)')
  return done
}
