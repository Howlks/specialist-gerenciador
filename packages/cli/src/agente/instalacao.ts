// Instala, configura e remove o agente no computador do usuário (sem administrador).
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { psCodificado } from '@specialist-agent/gerenciador/agente/sistema'
import { CARREGADOR, type Caminhos } from './caminhos.ts'
import {
  DESKTOP_LINK_LINUX,
  MIME_PROTOCOLO,
  NOME,
  ROTULO_MAC,
  appleScriptLinkMac,
  comandoUnix,
  comandoWindows,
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

export const rodar: Run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 120e3 })
  return { status: r.error ? -1 : r.status, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') }
}

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']

/** Pasta do pacote (onde estão dist/ e package.json) a partir da pasta dist em uso. */
export const pacoteDe = (distDir: string) => dirname(distDir)

/** A versão instalada a que esta pasta dist pertence (~/.specialist-agent/agente/versoes/x.y.z/dist), ou null. */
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
    // tamanho é só informativo
  }
  return total / 1024
}

/** Copia o pacote em uso (npx ou outra pasta) para versoes/x.y.z. */
export function copiarPacote(pkgDir: string, c: Caminhos, versao: string): string {
  const destino = join(c.versoes, versao)
  if (resolve(pkgDir) === resolve(destino)) return destino
  rmSync(destino, { recursive: true, force: true })
  mkdirSync(destino, { recursive: true })
  for (const item of ['dist', 'package.json', 'README.md', 'LICENSE']) {
    const de = join(pkgDir, item)
    if (existsSync(de)) cpSync(de, join(destino, item), { recursive: true })
  }
  return destino
}

/** Escreve o carregador e aponta para a versão (guardando a anterior para voltar se a nova nem abrir). */
export function marcarVersao(c: Caminhos, versao: string) {
  mkdirSync(c.agente, { recursive: true })
  const anterior = versaoAtual(c.agente)
  writeFileSync(c.carregador, CARREGADOR)
  writeFileSync(c.atual, JSON.stringify(anterior && anterior !== versao ? { versao, anterior } : { versao }) + '\n')
}

export interface Configuracao {
  os: OS
  c: Caminhos
  node: string
  versao: string
  /** Pasta dist da versão (de onde vêm os ícones). */
  distDir: string
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  /** Registra os links specialist-agent:// do site (padrão: sim). */
  protocolo?: boolean
  run?: Run
}

function gravarExecutavel(arquivo: string, texto: string) {
  mkdirSync(dirname(arquivo), { recursive: true })
  writeFileSync(arquivo, texto)
  chmodSync(arquivo, 0o755)
}

/** Ícone .icns do Mac a partir do PNG, com as ferramentas do próprio macOS (sips e iconutil). */
function iconeMac(png: string, destino: string, run: Run) {
  const conjunto = join(tmpdir(), `sa-icone-${process.pid}.iconset`)
  rmSync(conjunto, { recursive: true, force: true })
  mkdirSync(conjunto, { recursive: true })
  for (const n of [16, 32, 128, 256, 512]) {
    run('sips', ['-z', String(n), String(n), png, '--out', join(conjunto, `icon_${n}x${n}.png`)])
    run('sips', ['-z', String(n * 2), String(n * 2), png, '--out', join(conjunto, `icon_${n}x${n}@2x.png`)])
  }
  run('iconutil', ['-c', 'icns', conjunto, '-o', destino])
  rmSync(conjunto, { recursive: true, force: true })
}

export const appMac = (c: Caminhos) => join(c.home, 'Applications', `${NOME}.app`)
export const launchAgentArquivo = (c: Caminhos) => join(c.home, 'Library', 'LaunchAgents', `${ROTULO_MAC}.plist`)
export const desktopLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', 'specialist-agent.desktop')
export const inicioLinux = (c: Caminhos) => join(c.home, '.config', 'autostart', 'specialist-agent-agente.desktop')
export const linkLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', DESKTOP_LINK_LINUX)
export const mimeappsLinux = (c: Caminhos) => join(c.home, '.config', 'mimeapps.list')
/** O app que recebe os links no Mac fica dentro da pasta do agente: sai junto quando o agente sai. */
export const appLinkMac = (c: Caminhos) => join(c.agente, `${NOME} Link.app`)
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

/** Registra os links specialist-agent:// só para este usuário. Windows fica no script de configurar (HKCU). */
export function registrarProtocolo(o: Pick<Configuracao, 'os' | 'c' | 'node'> & { run: Run }): boolean {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    rmSync(app, { recursive: true, force: true })
    const r = run('osacompile', ['-o', app, ...appleScriptLinkMac(o.node, c.carregador).flatMap((l) => ['-e', l])])
    if (r.status !== 0) return false
    const plist = join(app, 'Contents', 'Info.plist')
    for (const cmd of plistLinkMac()) run('/usr/libexec/PlistBuddy', ['-c', cmd, plist])
    // O Info.plist mudou: assina de novo (assinatura local), senão o Mac com Apple Silicon recusa abrir.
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

/** Tira o registro dos links. No Windows, o script de remover apaga a chave do HKCU. */
export function tirarProtocolo(o: { os: OS; c: Caminhos; run: Run }) {
  const { c, run } = o
  if (o.os === 'mac') {
    const app = appLinkMac(c)
    if (existsSync(app)) run(LSREGISTER, ['-u', app])
    rmSync(app, { recursive: true, force: true })
  } else if (o.os === 'linux') {
    rmSync(linkLinux(c), { force: true })
    const mime = mimeappsLinux(c)
    if (existsSync(mime)) {
      const antes = readFileSync(mime, 'utf8')
      const depois = semProtocoloMimeapps(antes)
      if (depois !== antes) writeFileSync(mime, depois)
    }
    run('update-desktop-database', [dirname(linkLinux(c))])
  }
}

/** Atalhos, início automático e o comando no terminal. Devolve o que foi feito, para mostrar. */
export function configurar(o: Configuracao): string[] {
  const { c, os } = o
  const run = o.run || rodar
  const feito: string[] = []
  mkdirSync(c.agente, { recursive: true })
  for (const n of ['icone.png', 'icone.ico']) {
    const de = join(o.distDir, 'icones', n)
    if (existsSync(de)) copyFileSync(de, join(c.agente, n))
  }
  const protocolo = o.protocolo !== false
  const alvo = { node: o.node, carregador: c.carregador, versao: o.versao, agenteDir: c.agente, bin: c.bin, logs: c.logs, inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo }

  if (os === 'win') {
    mkdirSync(c.bin, { recursive: true })
    writeFileSync(c.comando, comandoWindows(o.node, c.carregador))
    const script = scriptConfigurarWindows({ ...alvo, icone: join(c.agente, 'icone.ico'), tamanhoKb: tamanhoKb(join(c.versoes, o.versao)) })
    const r = run('powershell.exe', [...PS, psCodificado(script)])
    if (r.status !== 0) throw new Error(`não consegui criar os atalhos do Windows: ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    feito.push('atalho no menu Iniciar' + (o.areaDeTrabalho ? ' e na área de trabalho' : ''), 'Specialist Agent em Configurações > Aplicativos (para desinstalar)')
  } else if (os === 'mac') {
    const app = appMac(c)
    rmSync(app, { recursive: true, force: true })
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
    } else rmSync(plist, { force: true })
    gravarExecutavel(c.comando, comandoUnix(o.node, c.carregador))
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
    } else rmSync(inicio, { force: true })
    gravarExecutavel(c.comando, comandoUnix(o.node, c.carregador))
  }
  if (!protocolo) {
    if (os !== 'win') tirarProtocolo({ os, c, run })
  } else if (os === 'win' || registrarProtocolo({ os, c, node: o.node, run })) feito.push('os botões Instalar e Remover do site abrem o gerenciador (links specialist-agent://, só para este usuário)')
  else feito.push('os links specialist-agent:// não foram registrados; o site mostra o link de sempre')
  if (o.inicioAutomatico) feito.push('o agente liga sozinho quando você entra no computador')
  feito.push(`o comando specialist-agent no terminal (${c.comando})`)
  return feito
}

/** Linha do cmd que espera uns 2 segundos (este processo e o .cmd que o chamou terminam) e apaga as pastas. */
export function linhaApagarDepois(pastas: string[]): string {
  return `"ping -n 3 127.0.0.1 >nul & ${pastas.map((p) => `rmdir /s /q "${p}"`).join(' & ')}"`
}

/** No Windows, o Node em uso fica travado e o .cmd que chamou o remover ainda lê o próprio arquivo:
 *  apagar agora quebra o terminal ("The system cannot find the path specified."). Apaga logo depois, à parte. */
function apagarDepois(pastas: string[]) {
  const p = spawn('cmd.exe', ['/d', '/s', '/c', linhaApagarDepois(pastas)], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
  p.on('error', () => undefined)
  p.unref()
}

export interface Remocao {
  os: OS
  c: Caminhos
  /** Também apaga os ajustes, o registro e os logs (~/.specialist-agent). O que foi instalado continua. */
  tudo: boolean
  run?: Run
}

export function remover(o: Remocao): string[] {
  const { c, os } = o
  const run = o.run || rodar
  const feito: string[] = []
  if (os === 'win') {
    run('powershell.exe', [...PS, psCodificado(scriptRemoverWindows(c.bin))])
    feito.push('atalhos, início automático, os links specialist-agent:// e a entrada em Configurações > Aplicativos')
  } else if (os === 'mac') {
    tirarProtocolo({ os, c, run })
    const uid = typeof process.getuid === 'function' ? process.getuid() : 0
    run('launchctl', ['bootout', `gui/${uid}/${ROTULO_MAC}`])
    rmSync(launchAgentArquivo(c), { force: true })
    rmSync(appMac(c), { recursive: true, force: true })
    feito.push(`o app ${NOME}, o início automático e os links specialist-agent://`)
  } else {
    rmSync(desktopLinux(c), { force: true })
    rmSync(inicioLinux(c), { force: true })
    tirarProtocolo({ os, c, run })
    feito.push('o atalho e o início automático')
  }
  rmSync(c.agente, { recursive: true, force: true })
  if (os === 'win') apagarDepois(o.tudo ? [c.raiz] : [c.bin, c.node])
  else {
    rmSync(c.comando, { force: true })
    rmSync(o.tudo ? c.raiz : c.node, { recursive: true, force: true })
  }
  feito.push(o.tudo ? 'o agente e os dados dele (~/.specialist-agent)' : 'o agente (os seus ajustes ficam em ~/.specialist-agent)')
  return feito
}
