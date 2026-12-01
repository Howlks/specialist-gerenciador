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
import { CARREGADOR, type Caminhos } from './caminhos.ts'
import {
  DESKTOP_LINK_LINUX,
  MARCA_PATH_MUDOU,
  MARCA_PATH_MUDOU_SEM_COPIA,
  MARCA_SEM_PASTA,
  MIME_PROTOCOLO,
  NOME,
  PASTAS_WINDOWS,
  type PastaWindows,
  ROTULO_MAC,
  appleScriptLinkMac,
  comandoUnix,
  comandoWindows,
  ehComandoUnixNosso,
  desktopAbrirLinux,
  desktopInicioLinux,
  desktopLinkLinux,
  executavelMac,
  infoPlistMac,
  launchAgentMac,
  plistLinkMac,
  scriptConfigurarWindows,
  scriptRemoverWindows,
  semProtocoloMimeapps,
} from './sistemas.ts'

export type Run = (cmd: string, args: string[]) => { status: number | null; stdout: string; stderr: string }

const rodar: Run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 120e3 })
  return { status: r.error ? -1 : r.status, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') }
}

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']

/** The lines a script wrote, without the empty ones. */
const linhasDe = (saida: string) => saida.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

/** Package folder (where dist/ and package.json are) from the dist folder in use. */
export const pacoteDe = (distDir: string) => dirname(distDir)

/** The installed version this dist folder belongs to (~/.specialist-agent/agente/versoes/x.y.z/dist), or null. */
export function versaoDaPasta(distDir: string, c: Caminhos): string | null {
  const pkg = resolve(pacoteDe(distDir))
  return dirname(pkg) === resolve(c.versoes) ? pkg.slice(resolve(c.versoes).length + 1) : null
}

function tamanhoKb(pasta: string): number {
  let total = 0
  const andar = (p: string) => {
    for (const n of readdirSync(p, { withFileTypes: true })) {
      const f = join(p, n.name)
      if (n.isDirectory()) andar(f)
      else total += statSync(f).size
    }
  }
  try {
    andar(pasta)
  } catch {
    // size is only informative
  }
  return total / 1024
}

/** Copies the package in use (npx or another folder) to versoes/x.y.z. */
export function copiarPacote(pkgDir: string, c: Caminhos, versao: string): string {
  const destino = join(c.versoes, versao)
  if (resolve(pkgDir) === resolve(destino)) return destino
  apagar(destino)
  mkdirSync(destino, { recursive: true })
  for (const item of ['dist', 'package.json', 'README.md', 'LICENSE']) {
    const de = join(pkgDir, item)
    // No fs.cpSync: on Windows it crashes the process when the home folder has an accent (see copiar.ts).
    if (existsSync(de)) copiarPasta(de, join(destino, item))
  }
  return destino
}

/** Writes the loader and points it to the version (keeping the previous one to go back to if the new one does not even open). Both via temporary file and rename. */
export function marcarVersao(c: Caminhos, versao: string) {
  mkdirSync(c.agente, { recursive: true })
  const anterior = versaoAtual(c.agente)
  gravarTexto(c.carregador, CARREGADOR)
  gravarTexto(c.atual, JSON.stringify(anterior && anterior !== versao ? { versao, anterior } : { versao }) + '\n')
}

/** What the user chose in `agente configurar` (--sem-inicio, --sem-atalho, --sem-protocolo). An update via npx respects this. */
export interface Preferencias {
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  protocolo: boolean
}

const arquivoPreferencias = (c: Caminhos) => join(c.agente, 'preferencias.json')

/** The saved choices, or null (first installation, old installation or a file that cannot be read). */
export function lerPreferencias(c: Caminhos): Preferencias | null {
  try {
    const j = JSON.parse(readFileSync(arquivoPreferencias(c), 'utf8')) as Partial<Preferencias>
    if (typeof j.inicioAutomatico !== 'boolean' || typeof j.areaDeTrabalho !== 'boolean') return null
    return { inicioAutomatico: j.inicioAutomatico, areaDeTrabalho: j.areaDeTrabalho, protocolo: j.protocolo !== false }
  } catch {
    return null
  }
}

function gravarPreferencias(c: Caminhos, p: Preferencias) {
  mkdirSync(c.agente, { recursive: true })
  writeFileSync(arquivoPreferencias(c), JSON.stringify(p) + '\n')
}

export interface Configuracao {
  os: OS
  c: Caminhos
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

function gravarExecutavel(arquivo: string, texto: string) {
  mkdirSync(dirname(arquivo), { recursive: true })
  writeFileSync(arquivo, texto)
  chmodSync(arquivo, 0o755)
}

/** Does the command file exist and is it the one the agent generated (not a link and not from another tool, like npm i -g)? */
function comandoEhNosso(c: Caminhos): boolean {
  try {
    const st = lstatSync(c.comando)
    return st.isFile() && ehComandoUnixNosso(readFileSync(c.comando, 'utf8'), c.carregador)
  } catch {
    return false
  }
}

/** Lines of `feito` that start like this are warnings, not success: whoever prints them shows another symbol. */
export const PREFIXO_AVISO = 'aviso: '

/** The Windows special folders the script did not find (one SEM-PASTA line for each). */
const pastasAusentes = (linhas: string[]): PastaWindows[] => PASTAS_WINDOWS.filter((p) => linhas.includes(`${MARCA_SEM_PASTA} ${p}`))

const NOME_DA_PASTA: Record<PastaWindows, string> = { Programs: 'a pasta do menu Iniciar', Desktop: 'a pasta da área de trabalho', Startup: 'a pasta Inicializar' }

/** The missing-folder warning. `faltou` says what was not created; null when the script was only going to remove the shortcut from there. */
const avisoSemPasta = (pasta: PastaWindows, faltou: string | null) => `${PREFIXO_AVISO}${NOME_DA_PASTA[pasta]} não foi encontrada` + (faltou ? `, então ${faltou}` : ': se havia um atalho lá, ele ficou')

/** Writes the terminal command (Mac and Linux) only if the spot is free or already ours. Returns the warning, or null if it wrote. */
function gravarComandoUnix(c: Caminhos, node: string): string | null {
  if (lstatSync(c.comando, { throwIfNoEntry: false }) && !comandoEhNosso(c)) return `${PREFIXO_AVISO}o comando specialist-agent no terminal não foi criado: já existe outro arquivo em ${c.comando} (não mexi nele)`
  gravarExecutavel(c.comando, comandoUnix(node, c.carregador))
  return null
}

/** Mac .icns icon from the PNG, with macOS's own tools (sips and iconutil). */
function iconeMac(png: string, destino: string, run: Run) {
  const conjunto = join(tmpdir(), `sa-icone-${process.pid}.iconset`)
  apagar(conjunto)
  mkdirSync(conjunto, { recursive: true })
  for (const n of [16, 32, 128, 256, 512]) {
    run('sips', ['-z', String(n), String(n), png, '--out', join(conjunto, `icon_${n}x${n}.png`)])
    run('sips', ['-z', String(n * 2), String(n * 2), png, '--out', join(conjunto, `icon_${n}x${n}@2x.png`)])
  }
  run('iconutil', ['-c', 'icns', conjunto, '-o', destino])
  apagar(conjunto)
}

const appMac = (c: Caminhos) => join(c.home, 'Applications', `${NOME}.app`)
const launchAgentArquivo = (c: Caminhos) => join(c.home, 'Library', 'LaunchAgents', `${ROTULO_MAC}.plist`)
const desktopLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', 'specialist-agent.desktop')
const inicioLinux = (c: Caminhos) => join(c.home, '.config', 'autostart', 'specialist-agent-agente.desktop')
export const linkLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', DESKTOP_LINK_LINUX)
export const mimeappsLinux = (c: Caminhos) => join(c.home, '.config', 'mimeapps.list')
/** The app that receives the links on Mac lives inside the agent folder: it goes away when the agent goes away. */
export const appLinkMac = (c: Caminhos) => join(c.agente, `${NOME} Link.app`)
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

/** Registers the specialist-agent:// links for this user only. Windows does it in the configure script (HKCU). */
function registrarProtocolo(o: Pick<Configuracao, 'os' | 'c' | 'node'> & { run: Run }): boolean {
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
    const arquivo = linkLinux(c)
    mkdirSync(dirname(arquivo), { recursive: true })
    writeFileSync(arquivo, desktopLinkLinux({ node: o.node, carregador: c.carregador }))
    run('update-desktop-database', [dirname(arquivo)])
    return run('xdg-mime', ['default', DESKTOP_LINK_LINUX, MIME_PROTOCOLO]).status === 0
  }
  return true
}

/** Removes the links registration. On Windows, the remove script deletes the HKCU key. */
function tirarProtocolo(o: { os: OS; c: Caminhos; run: Run }) {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    if (existsSync(app)) run(LSREGISTER, ['-u', app])
    apagar(app)
  } else if (o.os === 'linux') {
    apagar(linkLinux(c))
    const mime = mimeappsLinux(c)
    if (existsSync(mime)) {
      const antes = readFileSync(mime, 'utf8')
      const depois = semProtocoloMimeapps(antes)
      if (depois !== antes) writeFileSync(mime, depois)
    }
    run('update-desktop-database', [dirname(linkLinux(c))])
  }
}

/** Shortcuts, autostart and the terminal command. Returns what was done, to show. */
export function configurar(o: Configuracao): string[] {
  const { c, os } = o
  const run = o.run || rodar
  const feito: string[] = []
  let avisoComando: string | null = null
  /** Windows without the Startup folder: the autostart shortcut was not created. */
  let semInicio = false
  mkdirSync(c.agente, { recursive: true })
  for (const n of ['icone.png', 'icone.ico']) {
    const de = join(o.distDir, 'icones', n)
    if (existsSync(de)) copyFileSync(de, join(c.agente, n))
  }
  const protocolo = o.protocolo !== false
  const alvo = { node: o.node, carregador: c.carregador, versao: o.versao, agenteDir: c.agente, bin: c.bin, logs: c.logs, inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo }

  if (os === 'win') {
    mkdirSync(c.bin, { recursive: true })
    // %USERPROFILE% only works in the .cmd when the installation is really in the home folder (not in a test SA_HOME).
    const perfil = process.env.USERPROFILE && resolve(process.env.USERPROFILE).toLowerCase() === resolve(c.home).toLowerCase() ? c.home : undefined
    writeFileSync(c.comando, comandoWindows(o.node, c.carregador, perfil))
    const copiaDoPath = join(c.raiz, 'path-antes.txt')
    const script = scriptConfigurarWindows({ ...alvo, icone: join(c.agente, 'icone.ico'), tamanhoKb: tamanhoKb(join(c.versoes, o.versao)), copiaDoPath })
    const r = run('powershell.exe', [...PS, psCodificado(script)])
    if (r.status !== 0) throw new Error(`não consegui criar os atalhos do Windows: ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    // The script markers match on the whole line: one is the start of the other.
    const linhas = linhasDe(r.stdout)
    // Special folder that does not exist: the shortcut there was skipped. Only a shortcut that was created goes into `feito`.
    const semPasta = pastasAusentes(linhas)
    const atalhos = [!semPasta.includes('Programs') && 'no menu Iniciar', o.areaDeTrabalho && !semPasta.includes('Desktop') && 'na área de trabalho'].filter(Boolean)
    if (atalhos.length) feito.push(`atalho ${atalhos.join(' e ')}`)
    feito.push('Specialist Agent em Configurações > Aplicativos (para desinstalar)')
    if (semPasta.includes('Programs')) feito.push(avisoSemPasta('Programs', 'o atalho de lá não foi criado'))
    if (semPasta.includes('Desktop')) feito.push(avisoSemPasta('Desktop', o.areaDeTrabalho ? 'o atalho de lá não foi criado' : null))
    if (semPasta.includes('Startup')) feito.push(avisoSemPasta('Startup', o.inicioAutomatico ? 'o agente não vai ligar sozinho quando você entrar no computador' : null))
    semInicio = semPasta.includes('Startup')
    if (linhas.includes(MARCA_PATH_MUDOU)) feito.push(`a pasta ${c.bin} entrou no PATH do seu usuário (o valor de antes ficou em ${copiaDoPath})`)
    else if (linhas.includes(MARCA_PATH_MUDOU_SEM_COPIA)) feito.push(`a pasta ${c.bin} entrou no PATH do seu usuário (ele estava vazio antes)`)
  } else if (os === 'mac') {
    const app = appMac(c)
    apagar(app)
    mkdirSync(join(app, 'Contents', 'Resources'), { recursive: true })
    writeFileSync(join(app, 'Contents', 'Info.plist'), infoPlistMac(o.versao))
    gravarExecutavel(join(app, 'Contents', 'MacOS', 'specialist-agent'), executavelMac(o.node, c.carregador))
    const png = join(c.agente, 'icone.png')
    if (existsSync(png)) iconeMac(png, join(app, 'Contents', 'Resources', 'icone.icns'), run)
    run('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', app])
    feito.push(`o app ${NOME} em ~/Applications (Launchpad e Spotlight)`)
    mkdirSync(c.logs, { recursive: true })
    const plist = launchAgentArquivo(c)
    if (o.inicioAutomatico) {
      mkdirSync(dirname(plist), { recursive: true })
      writeFileSync(plist, launchAgentMac(alvo))
    } else apagar(plist)
    avisoComando = gravarComandoUnix(c, o.node)
  } else {
    const icone = join(c.agente, 'icone.png')
    const atalho = desktopLinux(c)
    mkdirSync(dirname(atalho), { recursive: true })
    writeFileSync(atalho, desktopAbrirLinux(alvo, icone))
    run('update-desktop-database', [dirname(atalho)])
    feito.push(`${NOME} no menu de aplicativos`)
    const inicio = inicioLinux(c)
    if (o.inicioAutomatico) {
      mkdirSync(dirname(inicio), { recursive: true })
      writeFileSync(inicio, desktopInicioLinux(alvo))
    } else apagar(inicio)
    avisoComando = gravarComandoUnix(c, o.node)
  }
  if (!protocolo) {
    if (os !== 'win') tirarProtocolo({ os, c, run })
  } else if (os === 'win' || registrarProtocolo({ os, c, node: o.node, run })) feito.push('os botões Instalar e Remover do site abrem o gerenciador (links specialist-agent://, só para este usuário)')
  else feito.push('os links specialist-agent:// não foram registrados; o site mostra o link de sempre')
  gravarPreferencias(c, { inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo })
  if (o.inicioAutomatico && !semInicio) feito.push('o agente liga sozinho quando você entra no computador')
  feito.push(avisoComando || `o comando specialist-agent no terminal (${c.comando})`)
  // The Node the installation brought (the agent's node/ folder) belongs to the agent only, even if a folder above has a version manager's name.
  if (!dentroDe(o.node, c.node, os) && nodeDeGerenciador(o.node)) feito.push(`${PREFIXO_AVISO}os atalhos usam o Node de um gerenciador de versões (${o.node}). Se essa versão sair ou mudar de lugar, eles param de abrir: rode "npx specialist-agent abrir" de novo, ou instale pelo site, que traz um Node só do agente`)
  return feito
}

/**
 * Is Node in a version manager's folder (nvm, fnm, volta, mise, asdf...)? It moves or disappears on a
 * version change, and the shortcuts store the path. Also checks the link target (nvm for Windows uses one).
 */
export function nodeDeGerenciador(node: string, real: (p: string) => string = realpathSync.native): boolean {
  const vistos = [node]
  try {
    vistos.push(real(node))
  } catch {
    // path that does not exist here (tests, another system): only the text counts
  }
  return vistos.some((p) => /[\\/](?:\.?nvm|nvm4w|\.?fnm|\.?volta|nodist|\.asdf|\.n|\.nodenv|mise|\.?nvs)[\\/]|fnm_multishells/i.test(p))
}

/** Is the path inside the folder? On Windows, case-insensitive. */
function dentroDe(caminho: string, pasta: string, os: OS): boolean {
  const igual = (p: string) => (os === 'win' ? resolve(p).toLowerCase() : resolve(p))
  const rel = relative(igual(pasta), igual(caminho))
  return !!rel && rel.split(/[\\/]/)[0] !== '..' && !isAbsolute(rel)
}

/** cmd line that waits about 2 seconds (this process and the .cmd that called it exit) and deletes the folders. */
export function linhaApagarDepois(pastas: string[]): string {
  return `"ping -n 3 127.0.0.1 >nul & ${pastas.map((p) => `rmdir /s /q "${p}"`).join(' & ')}"`
}

/** On Windows, the Node in use is locked and the .cmd that called remove still reads its own file:
 *  deleting now breaks the terminal ("The system cannot find the path specified."). Deletes right after, separately. */
function apagarDepois(pastas: string[]) {
  const p = spawn('cmd.exe', ['/d', '/s', '/c', linhaApagarDepois(pastas)], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
  p.on('error', () => undefined)
  p.unref()
}

export interface Remocao {
  os: OS
  c: Caminhos
  /** Also deletes the settings, the registry and the logs (~/.specialist-agent). What was installed stays. */
  tudo: boolean
  run?: Run
  /** Renames the agent folder (tests pass one that fails, as with a file in use). */
  renomear?: (de: string, para: string) => void
  /** Wait between rename attempts (tests pass one that does not wait). */
  esperar?: (ms: number) => void
  /** Deletes the agent folder at the end, on Windows (tests pass one that fails, as with a file in use). */
  apagar?: (pasta: string) => void
  /** Deletes folders about 2 seconds later, on Windows (tests pass one that only records the list). */
  apagarDepois?: (pastas: string[]) => void
}

const dormir = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** Errors from a file held for a moment on Windows (antivirus, indexer, process that just exited). */
const PRESO = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'])

/**
 * Renames a folder patiently: on Windows the rename fails while any file inside is open,
 * and the antivirus opens files for a moment. Tries 8 times, over about 4 seconds, and only then returns the error.
 */
export function renomearComPaciencia(de: string, para: string, renomear: (de: string, para: string) => void = renameSync, esperar: (ms: number) => void = dormir): void {
  for (let i = 0; ; i++) {
    try {
      renomear(de, para)
      return
    } catch (e) {
      if (i >= 7 || !PRESO.has((e as NodeJS.ErrnoException).code || '')) throw e
      esperar(100 * 2 ** Math.min(i, 3))
    }
  }
}

/** The removal stopped midway: `feito` holds what already went away and the message says what stayed. */
export class ErroRemocaoParcial extends Error {
  feito: string[]
  constructor(message: string, feito: string[]) {
    super(message)
    this.name = 'ErroRemocaoParcial'
    this.feito = feito
  }
}

export interface ItensGuardados {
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
export function itensGuardados(c: Caminhos): ItensGuardados {
  const r: ItensGuardados = { guardados: 0, desligados: 0, ilegiveis: [], outros: [] }
  const ler = (arquivo: string) => {
    if (!existsSync(arquivo)) return null
    try {
      return lerConfigJson(arquivo)
    } catch {
      r.ilegiveis.push(arquivo)
      return null
    }
  }
  const manifesto = join(c.raiz, 'biblioteca', 'manifesto.json')
  const m = ler(manifesto)
  if (m && m.versao !== 1) r.ilegiveis.push(manifesto)
  else if (m && Array.isArray(m.guardados)) r.guardados = m.guardados.length
  const mcp = join(c.raiz, 'disabled', 'mcp.json')
  const off = ler(mcp)
  if (off) r.desligados += Object.keys(off).length
  const skills = join(c.raiz, 'disabled', 'skills')
  try {
    r.desligados += readdirSync(skills, { withFileTypes: true }).filter((d) => !d.name.startsWith('.')).length
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.ilegiveis.push(skills)
  }
  if (existsSync(join(c.raiz, 'perfis.json'))) r.outros.push('perfis.json')
  for (const pasta of ['lixeira', 'conta']) {
    try {
      if (readdirSync(join(c.raiz, pasta)).length) r.outros.push(pasta + '/')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && (e as NodeJS.ErrnoException).code !== 'ENOTDIR') r.ilegiveis.push(join(c.raiz, pasta))
    }
  }
  return r
}

/** The refusal message for "remover --tudo", or null when nothing is stashed or disabled. */
export function recusaRemoverTudo(c: Caminhos): string | null {
  const g = itensGuardados(c)
  if (!g.guardados && !g.desligados && !g.ilegiveis.length && !g.outros.length) return null
  const n = (x: number) => `${x} ${x === 1 ? 'item' : 'itens'}`
  const linhas = ['  Não apaguei nada: ~/.specialist-agent ainda guarda coisas suas.']
  if (g.guardados) linhas.push(`    · ${n(g.guardados)} guardado${g.guardados === 1 ? '' : 's'} na biblioteca. Devolva com: specialist-agent biblioteca devolver --todos`)
  if (g.desligados) linhas.push(`    · ${n(g.desligados)} desligado${g.desligados === 1 ? '' : 's'} no gerenciador (disabled/). O terminal não liga o que está lá: ligue na janela.`)
  if (g.outros.length) linhas.push(`    · Também guardam dados seus: ${g.outros.join(', ')}. Salve uma cópia se quiser e apague à mão.`)
  for (const arquivo of g.ilegiveis) linhas.push(`    · Não consegui ler ${arquivo}; por segurança conto como cheio. Conserte ou apague o arquivo à mão.`)
  linhas.push('  Sem --tudo, o remover tira só o agente e deixa os seus dados.')
  return linhas.join('\n')
}

/** Removes from the AIs what the agent created (connector, router skill). What the user changed later stays. An unreadable file stops everything. */
function tirarCriados(c: Caminhos, os: OS): string[] {
  const ctl = criarControlador({ home: c.home, projeto: null, os, catalog: null })
  const feito: string[] = []
  // Checks all AIs before removing anything: an unreadable file in any of them stops everything, without changing anything.
  for (const ia of IAS) ctl.biblioteca.conferirCriados(ia)
  for (const ia of IAS) {
    const r = ctl.biblioteca.removerCriados(ia)
    if (r.removidos.length) feito.push(`${ia}: tirei ${r.removidos.join(', ')}`)
    for (const m of r.mantidos) feito.push(`${PREFIXO_AVISO}${ia}: ${m} foi mudado por você e ficou no lugar`)
  }
  return feito
}

/**
 * The line that repeats remove through the loader, with the Node running the command: whoever installed from the site, without
 * Node on the system, has no npx. With nothing in the path that needs quotes, the line works in cmd and in PowerShell. With quotes,
 * only cmd understands it: in PowerShell, a line that starts with quotes is a string, not a command.
 */
export function linhaRepetirRemocao(node: string, carregador: string, tudo: boolean): { linha: string; soCmd: boolean } {
  const soCmd = [node, carregador].some((p) => !/^[\p{L}\p{N}_.:\\/-]+$/u.test(p))
  const arg = (p: string) => (soCmd ? `"${p}"` : p)
  return { linha: `${arg(node)} ${arg(carregador)} agente remover${tudo ? ' --tudo' : ''}`, soCmd }
}

/**
 * Windows, before removing anything: the agent folder is renamed and back, only as a proof. With a file in use
 * (antivirus, agent that did not exit) the rename fails here, with nothing changed; finding that out after the shortcuts left
 * the folder with no shortcut at all. The folder is not out of place while the rest runs: whoever interrupts the command midway
 * keeps the whole installation and can repeat remove.
 */
function provarPastaLivre(o: Remocao): void {
  const { c } = o
  const saindo = c.agente + '.saindo'
  const motivo = (e: unknown) => (e as NodeJS.ErrnoException).code || (e as Error).message
  // How to repeat with the folder stuck at agente.saindo: the .cmd and the shortcuts point to agente/ and do not open. The
  // loader opens from wherever it is, and remove puts the folder back right at the start. npx stays as a second way out.
  const repetir = () => {
    const npx = `npx specialist-agent agente remover${o.tudo ? ' --tudo' : ''}`
    const carregador = join(saindo, 'iniciar.mjs')
    if (!existsSync(carregador)) return `Feche o Specialist Agent e rode: ${npx}`
    const { linha, soCmd } = linhaRepetirRemocao(process.execPath, carregador, o.tudo)
    return `Feche o Specialist Agent e rode${soCmd ? ' no Prompt de Comando (cmd)' : ''}:\n    ${linha}\n  Quem tem o Node.js instalado no computador também pode rodar: ${npx}`
  }
  // Removal interrupted right in the middle of the proof: the folder kept the exit name. Rename it back and continue.
  if (!existsSync(c.agente) && existsSync(saindo)) {
    try {
      renomearComPaciencia(saindo, c.agente, o.renomear, o.esperar)
    } catch (e) {
      throw new Error(`uma remoção anterior deixou a pasta do agente em ${saindo} e não consegui devolver ao nome certo (${motivo(e)}). ${repetir()}`)
    }
  }
  if (!existsSync(c.agente)) return
  try {
    // Leftover from an old removal: with it in the way, the rename would fail as if the folder were in use.
    apagar(saindo)
  } catch (e) {
    throw new Error(`não consegui apagar a sobra de uma remoção anterior (${motivo(e)}): ${saindo}. Apague essa pasta à mão e tente de novo`)
  }
  try {
    renomearComPaciencia(c.agente, saindo, o.renomear, o.esperar)
  } catch (e) {
    throw new Error(`a pasta do agente está em uso (${motivo(e)}): ${c.agente}. Feche o Specialist Agent e tente de novo`)
  }
  try {
    renomearComPaciencia(saindo, c.agente, o.renomear, o.esperar)
  } catch (e) {
    throw new Error(`a pasta do agente ficou em ${saindo}: troquei o nome para conferir se ela estava livre e não consegui devolver (${motivo(e)}). Os atalhos e o comando no terminal não abrem enquanto ela estiver lá. ${repetir()}`)
  }
}

export function remover(o: Remocao): string[] {
  const { c, os } = o
  const run = o.run || rodar
  const recusa = o.tudo ? recusaRemoverTudo(c) : null
  if (recusa) throw new Error(recusa)
  const feito: string[] = []
  if (os === 'win') provarPastaLivre(o)
  // The manifest goes away with the folder: before that, removes from the AI configs the connector and the router skill the agent created.
  if (o.tudo) feito.push(...tirarCriados(c, os))
  if (os === 'win') {
    const r = run('powershell.exe', [...PS, psCodificado(scriptRemoverWindows(c.bin))])
    const linhas = linhasDe(r.stdout)
    // Special folder that does not exist: the script had no way to remove the shortcut there. Not a leftover, a warning.
    const semPasta = pastasAusentes(linhas).map((p) => avisoSemPasta(p, null))
    if (r.status !== 0) {
      // The script writes one line for each thing that did not go away. With no line at all, it did not even finish.
      const sobras = linhas.filter((l) => !l.startsWith(`${MARCA_SEM_PASTA} `))
      const ficou = sobras.length ? `ficou no Windows: ${sobras.join(', ')}` : 'o PowerShell não terminou'
      throw new ErroRemocaoParcial(`não tirei tudo (${ficou}). As pastas do agente continuam no lugar: rode o remover de novo.`, [...feito, ...semPasta])
    }
    feito.push('atalhos, início automático, os links specialist-agent:// e a entrada em Configurações > Aplicativos', ...semPasta)
  } else if (os === 'mac') {
    tirarProtocolo({ os, c, run })
    const uid = typeof process.getuid === 'function' ? process.getuid() : 0
    run('launchctl', ['bootout', `gui/${uid}/${ROTULO_MAC}`])
    apagar(launchAgentArquivo(c))
    apagar(appMac(c))
    feito.push(`o app ${NOME}, o início automático e os links specialist-agent://`)
  } else {
    apagar(desktopLinux(c))
    apagar(inicioLinux(c))
    tirarProtocolo({ os, c, run })
    feito.push('o atalho e o início automático')
  }
  if (os === 'win') {
    // The proof at the start passed, but a file may have been opened since then: if the folder does not delete now, it goes
    // with the others, right after.
    let ficou = false
    try {
      ;(o.apagar || apagar)(c.agente)
    } catch {
      ficou = true
      feito.push(`${PREFIXO_AVISO}a pasta ${c.agente} não apagou agora (arquivo em uso). Tento de novo em instantes; se ela continuar aí, apague à mão`)
    }
    ;(o.apagarDepois || apagarDepois)(o.tudo ? [c.raiz] : [c.bin, c.node, ...(ficou ? [c.agente] : [])])
  } else {
    apagar(c.agente)
    if (comandoEhNosso(c)) apagar(c.comando)
    else if (lstatSync(c.comando, { throwIfNoEntry: false })) feito.push(`${PREFIXO_AVISO}o arquivo ${c.comando} não é do agente e ficou no lugar`)
    apagar(o.tudo ? c.raiz : c.node)
  }
  feito.push(o.tudo ? 'o agente e os dados dele (~/.specialist-agent)' : 'o agente (os seus ajustes ficam em ~/.specialist-agent)')
  return feito
}
