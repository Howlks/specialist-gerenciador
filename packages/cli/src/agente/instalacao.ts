// Instala, configura e remove o agente no computador do usuário (sem administrador).
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { IAS } from '@specialist-agent/core/controlador/tipos'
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

/** As linhas que um script escreveu, sem as vazias. */
const linhasDe = (saida: string) => saida.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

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
    // Sem fs.cpSync: no Windows ele derruba o processo quando a pasta do usuário tem acento (veja copiar.ts).
    if (existsSync(de)) copiarPasta(de, join(destino, item))
  }
  return destino
}

/** Escreve o carregador e aponta para a versão (guardando a anterior para voltar se a nova nem abrir). Os dois por temporário e troca de nome. */
export function marcarVersao(c: Caminhos, versao: string) {
  mkdirSync(c.agente, { recursive: true })
  const anterior = versaoAtual(c.agente)
  gravarTexto(c.carregador, CARREGADOR)
  gravarTexto(c.atual, JSON.stringify(anterior && anterior !== versao ? { versao, anterior } : { versao }) + '\n')
}

/** O que a pessoa escolheu em `agente configurar` (--sem-inicio, --sem-atalho, --sem-protocolo). Uma atualização pelo npx respeita isto. */
export interface Preferencias {
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  protocolo: boolean
}

const arquivoPreferencias = (c: Caminhos) => join(c.agente, 'preferencias.json')

/** As escolhas guardadas, ou null (primeira instalação, instalação antiga ou arquivo que não dá para ler). */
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

/** O arquivo do comando existe e é o que o agente gerou (não é link nem de outra ferramenta, como o npm i -g)? */
function comandoEhNosso(c: Caminhos): boolean {
  try {
    const st = lstatSync(c.comando)
    return st.isFile() && ehComandoUnixNosso(readFileSync(c.comando, 'utf8'), c.carregador)
  } catch {
    return false
  }
}

/** Linhas do `feito` que começam assim são avisos, não sucesso: quem imprime mostra com outro símbolo. */
export const PREFIXO_AVISO = 'aviso: '

/** As pastas especiais do Windows que o script não achou (uma linha SEM-PASTA para cada). */
const pastasAusentes = (linhas: string[]): PastaWindows[] => PASTAS_WINDOWS.filter((p) => linhas.includes(`${MARCA_SEM_PASTA} ${p}`))

const NOME_DA_PASTA: Record<PastaWindows, string> = { Programs: 'a pasta do menu Iniciar', Desktop: 'a pasta da área de trabalho', Startup: 'a pasta Inicializar' }

/** O aviso de pasta ausente. `faltou` diz o que deixou de ser criado; null quando o script só ia tirar o atalho de lá. */
const avisoSemPasta = (pasta: PastaWindows, faltou: string | null) => `${PREFIXO_AVISO}${NOME_DA_PASTA[pasta]} não foi encontrada` + (faltou ? `, então ${faltou}` : ': se havia um atalho lá, ele ficou')

/** Grava o comando do terminal (Mac e Linux) só se o lugar está livre ou já é nosso. Devolve o aviso, ou null se gravou. */
function gravarComandoUnix(c: Caminhos, node: string): string | null {
  if (lstatSync(c.comando, { throwIfNoEntry: false }) && !comandoEhNosso(c)) return `${PREFIXO_AVISO}o comando specialist-agent no terminal não foi criado: já existe outro arquivo em ${c.comando} (não mexi nele)`
  gravarExecutavel(c.comando, comandoUnix(node, c.carregador))
  return null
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

const appMac = (c: Caminhos) => join(c.home, 'Applications', `${NOME}.app`)
const launchAgentArquivo = (c: Caminhos) => join(c.home, 'Library', 'LaunchAgents', `${ROTULO_MAC}.plist`)
const desktopLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', 'specialist-agent.desktop')
const inicioLinux = (c: Caminhos) => join(c.home, '.config', 'autostart', 'specialist-agent-agente.desktop')
export const linkLinux = (c: Caminhos) => join(c.home, '.local', 'share', 'applications', DESKTOP_LINK_LINUX)
export const mimeappsLinux = (c: Caminhos) => join(c.home, '.config', 'mimeapps.list')
/** O app que recebe os links no Mac fica dentro da pasta do agente: sai junto quando o agente sai. */
export const appLinkMac = (c: Caminhos) => join(c.agente, `${NOME} Link.app`)
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

/** Registra os links specialist-agent:// só para este usuário. Windows fica no script de configurar (HKCU). */
function registrarProtocolo(o: Pick<Configuracao, 'os' | 'c' | 'node'> & { run: Run }): boolean {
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
function tirarProtocolo(o: { os: OS; c: Caminhos; run: Run }) {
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
  let avisoComando: string | null = null
  /** Windows sem a pasta Inicializar: o atalho do início automático não foi criado. */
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
    // %USERPROFILE% só vale no .cmd quando a instalação está na pasta do usuário de verdade (não num SA_HOME de teste).
    const perfil = process.env.USERPROFILE && resolve(process.env.USERPROFILE).toLowerCase() === resolve(c.home).toLowerCase() ? c.home : undefined
    writeFileSync(c.comando, comandoWindows(o.node, c.carregador, perfil))
    const copiaDoPath = join(c.raiz, 'path-antes.txt')
    const script = scriptConfigurarWindows({ ...alvo, icone: join(c.agente, 'icone.ico'), tamanhoKb: tamanhoKb(join(c.versoes, o.versao)), copiaDoPath })
    const r = run('powershell.exe', [...PS, psCodificado(script)])
    if (r.status !== 0) throw new Error(`não consegui criar os atalhos do Windows: ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    // As marcas do script valem pela linha inteira: uma é o começo da outra.
    const linhas = linhasDe(r.stdout)
    // Pasta especial que não existe: o atalho de lá foi pulado. Só entra em `feito` o atalho que foi criado.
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
    } else rmSync(inicio, { force: true })
    avisoComando = gravarComandoUnix(c, o.node)
  }
  if (!protocolo) {
    if (os !== 'win') tirarProtocolo({ os, c, run })
  } else if (os === 'win' || registrarProtocolo({ os, c, node: o.node, run })) feito.push('os botões Instalar e Remover do site abrem o gerenciador (links specialist-agent://, só para este usuário)')
  else feito.push('os links specialist-agent:// não foram registrados; o site mostra o link de sempre')
  gravarPreferencias(c, { inicioAutomatico: o.inicioAutomatico, areaDeTrabalho: o.areaDeTrabalho, protocolo })
  if (o.inicioAutomatico && !semInicio) feito.push('o agente liga sozinho quando você entra no computador')
  feito.push(avisoComando || `o comando specialist-agent no terminal (${c.comando})`)
  // O Node que a instalação trouxe (pasta node/ do agente) é só do agente, ainda que uma pasta acima tenha nome de gerenciador.
  if (!dentroDe(o.node, c.node, os) && nodeDeGerenciador(o.node)) feito.push(`${PREFIXO_AVISO}os atalhos usam o Node de um gerenciador de versões (${o.node}). Se essa versão sair ou mudar de lugar, eles param de abrir: rode "npx specialist-agent abrir" de novo, ou instale pelo site, que traz um Node só do agente`)
  return feito
}

/**
 * O Node está na pasta de um gerenciador de versões (nvm, fnm, volta, mise, asdf...)? Ela muda de lugar ou some na
 * troca de versão, e os atalhos guardam o caminho. Olha também o destino do link (o nvm do Windows usa um).
 */
export function nodeDeGerenciador(node: string, real: (p: string) => string = realpathSync.native): boolean {
  const vistos = [node]
  try {
    vistos.push(real(node))
  } catch {
    // caminho que não existe aqui (testes, outro sistema): vale só o texto
  }
  return vistos.some((p) => /[\\/](?:\.?nvm|nvm4w|\.?fnm|\.?volta|nodist|\.asdf|\.n|\.nodenv|mise|\.?nvs)[\\/]|fnm_multishells/i.test(p))
}

/** O caminho fica dentro da pasta? No Windows, sem diferenciar maiúsculas de minúsculas. */
function dentroDe(caminho: string, pasta: string, os: OS): boolean {
  const igual = (p: string) => (os === 'win' ? resolve(p).toLowerCase() : resolve(p))
  const rel = relative(igual(pasta), igual(caminho))
  return !!rel && rel.split(/[\\/]/)[0] !== '..' && !isAbsolute(rel)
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
  /** Troca o nome da pasta do agente (os testes passam uma que falha, como com arquivo em uso). */
  renomear?: (de: string, para: string) => void
  /** Espera entre as tentativas de trocar o nome (os testes passam uma que não espera). */
  esperar?: (ms: number) => void
  /** Apaga a pasta do agente no fim, no Windows (os testes passam uma que falha, como com arquivo em uso). */
  apagar?: (pasta: string) => void
  /** Apaga pastas uns 2 segundos depois, no Windows (os testes passam uma que só anota a lista). */
  apagarDepois?: (pastas: string[]) => void
}

const dormir = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** Erros de arquivo preso por instantes no Windows (antivírus, indexador, processo que acabou de sair). */
const PRESO = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'])

/**
 * Troca o nome de uma pasta com paciência: no Windows a troca falha enquanto qualquer arquivo de dentro está aberto,
 * e o antivírus abre os arquivos por instantes. Tenta 8 vezes, em cerca de 4 segundos, e só então devolve o erro.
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

/** A remoção parou no meio: `feito` traz o que já saiu e a mensagem diz o que ficou. */
export class ErroRemocaoParcial extends Error {
  feito: string[]
  constructor(message: string, feito: string[]) {
    super(message)
    this.name = 'ErroRemocaoParcial'
    this.feito = feito
  }
}

export interface ItensGuardados {
  /** Itens na biblioteca (manifesto.json). */
  guardados: number
  /** Skills em disabled/skills e conectores em disabled/mcp.json: só a janela liga. */
  desligados: number
  /** Arquivos que não deu para ler: contam como cheios. */
  ilegiveis: string[]
  /** Outros dados da pessoa na pasta: perfis.json, lixeira/ e conta/ (só os que existem e não estão vazios). */
  outros: string[]
}

/** O que a pessoa guardou ou desligou em ~/.specialist-agent e que apagar a pasta inteira perderia. */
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

/** A mensagem de recusa do "remover --tudo", ou null quando não há nada guardado nem desligado. */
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

/** Tira das IAs o que o agente criou (conector, skill do roteador). O que a pessoa mudou depois fica. Arquivo ilegível para tudo. */
function tirarCriados(c: Caminhos, os: OS): string[] {
  const ctl = criarControlador({ home: c.home, projeto: null, os, catalog: null })
  const feito: string[] = []
  // Confere todas as IAs antes de tirar qualquer coisa: um arquivo ilegível em qualquer uma para tudo, sem mudar nada.
  for (const ia of IAS) ctl.biblioteca.conferirCriados(ia)
  for (const ia of IAS) {
    const r = ctl.biblioteca.removerCriados(ia)
    if (r.removidos.length) feito.push(`${ia}: tirei ${r.removidos.join(', ')}`)
    for (const m of r.mantidos) feito.push(`${PREFIXO_AVISO}${ia}: ${m} foi mudado por você e ficou no lugar`)
  }
  return feito
}

const apagarPasta = (pasta: string) => rmSync(pasta, { recursive: true, force: true })

/**
 * A linha que repete o remover pelo carregador, com o Node que está rodando o comando: quem instalou pelo site, sem
 * Node no sistema, não tem npx. Sem nada no caminho que peça aspas, a linha serve no cmd e no PowerShell. Com aspas,
 * só o cmd a entende: no PowerShell, uma linha que começa com aspas é um texto, não um comando.
 */
export function linhaRepetirRemocao(node: string, carregador: string, tudo: boolean): { linha: string; soCmd: boolean } {
  const soCmd = [node, carregador].some((p) => !/^[\p{L}\p{N}_.:\\/-]+$/u.test(p))
  const arg = (p: string) => (soCmd ? `"${p}"` : p)
  return { linha: `${arg(node)} ${arg(carregador)} agente remover${tudo ? ' --tudo' : ''}`, soCmd }
}

/**
 * Windows, antes de tirar qualquer coisa: a pasta do agente muda de nome e volta, só como prova. Com arquivo em uso
 * (antivírus, agente que não saiu) a troca falha aqui, sem nada ter mudado; descobrir isso depois dos atalhos deixava
 * a pasta sem atalho nenhum. A pasta não fica fora do lugar enquanto o resto roda: quem interrompe o comando no meio
 * continua com a instalação inteira e pode repetir o remover.
 */
function provarPastaLivre(o: Remocao): void {
  const { c } = o
  const saindo = c.agente + '.saindo'
  const motivo = (e: unknown) => (e as NodeJS.ErrnoException).code || (e as Error).message
  // Como repetir com a pasta parada em agente.saindo: o .cmd e os atalhos apontam para agente/ e não abrem. O
  // carregador abre de onde estiver, e o remover devolve a pasta logo no começo. O npx fica como segunda saída.
  const repetir = () => {
    const npx = `npx specialist-agent agente remover${o.tudo ? ' --tudo' : ''}`
    const carregador = join(saindo, 'iniciar.mjs')
    if (!existsSync(carregador)) return `Feche o Specialist Agent e rode: ${npx}`
    const { linha, soCmd } = linhaRepetirRemocao(process.execPath, carregador, o.tudo)
    return `Feche o Specialist Agent e rode${soCmd ? ' no Prompt de Comando (cmd)' : ''}:\n    ${linha}\n  Quem tem o Node.js instalado no computador também pode rodar: ${npx}`
  }
  // Remoção interrompida bem no meio da prova: a pasta ficou com o nome de saída. Volta ao nome certo e segue.
  if (!existsSync(c.agente) && existsSync(saindo)) {
    try {
      renomearComPaciencia(saindo, c.agente, o.renomear, o.esperar)
    } catch (e) {
      throw new Error(`uma remoção anterior deixou a pasta do agente em ${saindo} e não consegui devolver ao nome certo (${motivo(e)}). ${repetir()}`)
    }
  }
  if (!existsSync(c.agente)) return
  try {
    // Sobra de uma remoção antiga: com ela no caminho, a troca de nome falharia como se a pasta estivesse em uso.
    apagarPasta(saindo)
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
  // O manifesto some com a pasta: antes, tira das configs das IAs o conector e a skill do roteador que o agente criou.
  if (o.tudo) feito.push(...tirarCriados(c, os))
  if (os === 'win') {
    const r = run('powershell.exe', [...PS, psCodificado(scriptRemoverWindows(c.bin))])
    const linhas = linhasDe(r.stdout)
    // Pasta especial que não existe: o script não tinha como tirar o atalho de lá. Não é sobra, é aviso.
    const semPasta = pastasAusentes(linhas).map((p) => avisoSemPasta(p, null))
    if (r.status !== 0) {
      // O script escreve uma linha para cada coisa que não saiu. Sem linha nenhuma, ele nem terminou.
      const sobras = linhas.filter((l) => !l.startsWith(`${MARCA_SEM_PASTA} `))
      const ficou = sobras.length ? `ficou no Windows: ${sobras.join(', ')}` : 'o PowerShell não terminou'
      throw new ErroRemocaoParcial(`não tirei tudo (${ficou}). As pastas do agente continuam no lugar: rode o remover de novo.`, [...feito, ...semPasta])
    }
    feito.push('atalhos, início automático, os links specialist-agent:// e a entrada em Configurações > Aplicativos', ...semPasta)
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
  if (os === 'win') {
    // A prova do começo passou, mas um arquivo pode ter sido aberto de lá para cá: se a pasta não apagar agora, vai
    // com as outras, logo depois.
    let ficou = false
    try {
      ;(o.apagar || apagarPasta)(c.agente)
    } catch {
      ficou = true
      feito.push(`${PREFIXO_AVISO}a pasta ${c.agente} não apagou agora (arquivo em uso). Tento de novo em instantes; se ela continuar aí, apague à mão`)
    }
    ;(o.apagarDepois || apagarDepois)(o.tudo ? [c.raiz] : [c.bin, c.node, ...(ficou ? [c.agente] : [])])
  } else {
    rmSync(c.agente, { recursive: true, force: true })
    if (comandoEhNosso(c)) rmSync(c.comando, { force: true })
    else if (lstatSync(c.comando, { throwIfNoEntry: false })) feito.push(`${PREFIXO_AVISO}o arquivo ${c.comando} não é do agente e ficou no lugar`)
    rmSync(o.tudo ? c.raiz : c.node, { recursive: true, force: true })
  }
  feito.push(o.tudo ? 'o agente e os dados dele (~/.specialist-agent)' : 'o agente (os seus ajustes ficam em ~/.specialist-agent)')
  return feito
}
