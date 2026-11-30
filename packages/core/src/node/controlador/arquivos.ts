// Arquivos do controlador: JSON e texto gravados de forma atômica, mover sem apagar e listar pastas.
import { chmodSync, closeSync, copyFileSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { copiarPasta, fsyncPasta } from './copiar.ts'

export function lerTexto(arquivo: string): string | null {
  try {
    return readFileSync(arquivo, 'utf8')
  } catch {
    return null
  }
}

const tirarBom = (t: string) => t.replace(/^﻿/, '')

export function lerJson<T>(arquivo: string, padrao: T): T {
  const t = lerTexto(arquivo)
  if (t === null) return padrao
  try {
    return JSON.parse(tirarBom(t)) as T
  } catch {
    return padrao
  }
}

/** Erro de um arquivo que não deu para ler ou que não vale regravar. A mensagem cita o caminho. */
export class ErroArquivo extends Error {
  userInput = true
  constructor(message: string) {
    super(message)
    this.name = 'ErroArquivo'
  }
}

/** O texto do arquivo. Ausente (ENOENT) vale null; qualquer outro erro de leitura para, com o caminho no erro. */
export function lerTextoEstrito(arquivo: string): string | null {
  try {
    return readFileSync(arquivo, 'utf8')
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw new ErroArquivo(`Não consegui ler ${arquivo} (${code || (e as Error).message}). Não mudei nada nele.`)
  }
}

/**
 * O JSON de um arquivo de configuração que vai ser regravado. Ausente vale vazio ({}). Erro de leitura, JSON que o
 * JSON.parse recusa (comentário e vírgula sobrando inclusive) e topo que não é objeto param com o caminho no erro:
 * regravar a partir de um padrão apagaria a configuração da pessoa. Com `lido`, usa o texto já lido (null: ausente).
 */
export function lerConfigJson(arquivo: string, lido?: string | null): Record<string, unknown> {
  const t = lido === undefined ? lerTextoEstrito(arquivo) : lido
  if (t === null) return {}
  let dados: unknown
  try {
    dados = JSON.parse(tirarBom(t))
  } catch (e) {
    throw new ErroArquivo(`O JSON de ${arquivo} não é válido (${(e as Error).message}). Não mudei nada nele; conserte o arquivo e tente de novo.`)
  }
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new ErroArquivo(`O JSON de ${arquivo} não é um objeto. Não mudei nada nele.`)
  return dados as Record<string, unknown>
}

const comModo = process.platform !== 'win32'

function modoDe(arquivo: string): number | null {
  try {
    return statSync(arquivo).mode & 0o777
  } catch {
    return null
  }
}

/** Temporário mais velho que isto é de um processo que caiu antes de trocar o nome: uma gravação leva milissegundos. */
const TEMPORARIO_VELHO_MS = 60_000

/** Apaga os temporários órfãos de um arquivo: `<arquivo>.<pid>.sa-tmp` e `<arquivo>.<pid>.tmp` (o nome que o gerenciador usava). */
function limparTemporarios(arquivo: string): void {
  const dir = dirname(arquivo)
  const base = basename(arquivo) + '.'
  let nomes: string[]
  try {
    nomes = readdirSync(dir)
  } catch {
    return
  }
  for (const n of nomes) {
    if (!n.startsWith(base) || !/^\d+\.(?:sa-)?tmp$/.test(n.slice(base.length))) continue
    try {
      const p = join(dir, n)
      if (Date.now() - statSync(p).mtimeMs > TEMPORARIO_VELHO_MS) rmSync(p, { force: true })
    } catch {
      // em uso ou já apagado por outro processo: fica para a próxima gravação
    }
  }
}

/**
 * Grava num temporário, manda para o disco (fsync) e troca de nome: nunca deixa o arquivo pela metade, nem numa
 * queda de energia. Mantém o modo do arquivo (ou usa o pedido). Se a gravação falha, o temporário sai. O temporário
 * que um processo caído deixou sai na gravação seguinte do arquivo. Com `esperado`, confere logo antes da troca de
 * nome que o arquivo ainda tem o texto lido (`ErroMudouNoMeio` se não).
 */
export function gravarTexto(arquivo: string, texto: string, { modo, esperado }: OpcoesGravar = {}): void {
  mkdirSync(dirname(arquivo), { recursive: true })
  limparTemporarios(arquivo)
  const tmp = `${arquivo}.${process.pid}.sa-tmp`
  const m = modo ?? modoDe(arquivo)
  try {
    // O modo vale desde a criação: um arquivo com segredo não passa nem um instante aberto aos outros.
    const fd = openSync(tmp, 'w', m !== null && comModo ? m : 0o666)
    try {
      writeFileSync(fd, texto)
      // O texto vai para o disco antes da troca de nome: numa queda de energia, o arquivo novo não aparece vazio.
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    if (m !== null && comModo) chmodSync(tmp, m)
    if (esperado !== undefined) conferirNaoMudou(arquivo, esperado)
    renameSync(tmp, arquivo)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
}

/** Os arquivos que já tiveram a cópia .sa-bak feita na operação em curso. */
export type CopiasDaOperacao = Set<string>

/**
 * Grava um arquivo de configuração de outra ferramenta. Na primeira gravação do arquivo na operação, guarda
 * <arquivo>.sa-bak com o conteúdo de antes e o mesmo modo, trocando a cópia da operação anterior. Arquivo que não
 * existia não tem cópia. Com `esperado` (o texto lido), arquivo que outro programa regravou no meio não é tocado.
 */
export function gravarConfig(arquivo: string, texto: string, copias: CopiasDaOperacao, { esperado }: Pick<OpcoesGravar, 'esperado'> = {}): void {
  if (esperado !== undefined) conferirNaoMudou(arquivo, esperado)
  if (!copias.has(arquivo)) {
    copias.add(arquivo)
    const modo = modoDe(arquivo)
    if (modo !== null) {
      const bak = arquivo + '.sa-bak'
      copyFileSync(arquivo, bak)
      if (comModo) chmodSync(bak, modo)
    }
  }
  gravarTexto(arquivo, texto, { esperado })
}

export const gravarJson = (arquivo: string, dados: unknown, opcoes?: OpcoesGravar) => gravarTexto(arquivo, JSON.stringify(dados, null, 2) + '\n', opcoes)

export function ehPasta(p: string): boolean {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

export function existe(p: string): boolean {
  try {
    lstatSync(p)
    return true
  } catch {
    return false
  }
}

/** Pastas (e atalhos para pastas) dentro de dir, sem as ocultas. */
export function listarPastas(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && (d.isDirectory() || (d.isSymbolicLink() && ehPasta(join(dir, d.name)))))
      .map((d) => d.name)
      .sort()
  } catch {
    return []
  }
}

/** Arquivos com a extensão, procurando nas subpastas (caminhos completos). */
export function listarArquivos(dir: string, ext: string, recursivo = true, nivel = 0): string[] {
  let entradas
  try {
    entradas = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const out: string[] = []
  for (const d of entradas.sort((a, b) => a.name.localeCompare(b.name))) {
    if (d.name.startsWith('.')) continue
    const p = join(dir, d.name)
    if (d.isFile() && extname(d.name).toLowerCase() === ext) out.push(p)
    else if (recursivo && nivel < 4 && (d.isDirectory() || (d.isSymbolicLink() && ehPasta(p)))) out.push(...listarArquivos(p, ext, true, nivel + 1))
  }
  return out
}

/** Um caminho que ainda não existe: o próprio, ou com -2, -3... antes da extensão. */
export function caminhoLivre(p: string): string {
  if (!existe(p)) return p
  const ext = extname(p)
  const base = p.slice(0, p.length - ext.length)
  for (let n = 2; ; n++) if (!existe(`${base}-${n}${ext}`)) return `${base}-${n}${ext}`
}

/** As operações de disco de `mover`. Os testes trocam para simular outro disco, uma cópia que falha e uma origem presa. */
export interface OpsMover {
  renomear?: (de: string, para: string) => void
  copiar?: (de: string, para: string) => void
  /** Apaga a origem, depois que o destino está completo. */
  apagarOrigem?: (de: string) => void
}

/**
 * O movimento para outro disco aconteceu (o destino está completo), mas a origem não saiu inteira: outro programa usa a
 * pasta (um terminal aberto nela, por exemplo). Sobrou o que não deu para apagar em `origem`, para apagar à mão.
 */
export class ErroOrigemFicou extends ErroArquivo {
  readonly origem: string
  readonly destino: string
  readonly causa: string
  constructor(origem: string, destino: string, causa: string) {
    super(`Movi ${origem} para ${destino}, mas ${origem} não saiu inteira (${causa}); outro programa pode estar usando a pasta. O item inteiro está em ${destino}: feche o que usa a pasta e apague ${origem} à mão.`)
    this.name = 'ErroOrigemFicou'
    this.origem = origem
    this.destino = destino
    this.causa = causa
  }
}

const processoVivo = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: o processo existe, só não é nosso
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Conta as cópias deste processo: cada `mover` em outro disco tem a sua pasta parcial. */
let copiasParciais = 0

/**
 * Apaga as cópias parciais (`.<nome>.<pid>.<n>.sa-movendo`) que um processo deixou ao cair no meio de um `mover`
 * para este destino. A de um processo que ainda existe fica: pode ser uma cópia em andamento.
 */
function limparCopiasParciais(para: string): void {
  const dir = dirname(para)
  const base = `.${basename(para)}.`
  let nomes: string[]
  try {
    nomes = readdirSync(dir)
  } catch {
    return
  }
  for (const n of nomes) {
    const m = n.startsWith(base) ? /^([1-9]\d*)\.\d+\.sa-movendo$/.exec(n.slice(base.length)) : null
    if (!m || processoVivo(Number(m[1]))) continue
    try {
      rmSync(join(dir, n), { recursive: true, force: true })
    } catch {
      // em uso ou já apagada por outro processo: fica para a próxima tentativa
    }
  }
}

/**
 * Move arquivo ou pasta (atalho vai como atalho). Em outro disco, copia para `.<nome>.<pid>.<n>.sa-movendo` na pasta
 * do destino, troca o nome para o destino e só então tira a origem: o destino nunca aparece pela metade. O nome da
 * cópia parcial é de cada processo (dois processos no mesmo destino não mexem na cópia um do outro) e começa com
 * ponto (as listagens de pastas não a mostram). Se a cópia falha, a parte copiada sai e a origem fica inteira; a
 * sobra de um processo que caiu no meio sai na tentativa seguinte para o mesmo destino. A cópia vai para o disco
 * (`fsync`) antes de a origem sair: numa queda de energia, o item não fica vazio nos dois discos. Se a origem não sai
 * (pasta em uso), o movimento valeu e o erro é ErroOrigemFicou.
 */
export function mover(de: string, para: string, ops: OpsMover = {}): void {
  if (existe(para)) throw new Error(`já existe: ${para}`)
  mkdirSync(dirname(para), { recursive: true })
  const renomear = ops.renomear ?? renameSync
  try {
    renomear(de, para)
    return
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
  }
  limparCopiasParciais(para)
  const parcial = join(dirname(para), `.${basename(para)}.${process.pid}.${++copiasParciais}.sa-movendo`)
  try {
    if (ops.copiar) ops.copiar(de, parcial)
    else copiarPasta(de, parcial, { fsync: true })
    // Outro processo pode ter terminado o mesmo mover enquanto este copiava: o destino dele não é trocado.
    if (existe(para)) throw new Error(`já existe: ${para}`)
    renomear(parcial, para)
  } catch (e) {
    rmSync(parcial, { recursive: true, force: true })
    throw e
  }
  try {
    // A troca de nome também vai para o disco antes de a origem sair (no Windows, só os arquivos vão).
    fsyncPasta(dirname(para))
    if (ops.apagarOrigem) ops.apagarOrigem(de)
    else rmSync(de, { recursive: true, force: true })
  } catch (e) {
    throw new ErroOrigemFicou(de, para, (e as NodeJS.ErrnoException).code || (e as Error).message)
  }
}

export const nomeSeguro = (s: string) => basename(s).replace(/[^\w.@-]+/g, '_').slice(0, 120) || 'item'

/** O arquivo mudou entre a leitura e a gravação: outro programa gravou nele. Nada foi gravado. */
export class ErroMudouNoMeio extends ErroArquivo {
  constructor(arquivo: string) {
    super(`${arquivo} mudou enquanto eu preparava a mudança (outro programa gravou nele). Não mudei nada nele; tente de novo.`)
    this.name = 'ErroMudouNoMeio'
  }
}

/** Para se o arquivo já não tem o texto que foi lido (`esperado`; null: não existia). */
export function conferirNaoMudou(arquivo: string, esperado: string | null): void {
  if (lerTextoEstrito(arquivo) !== esperado) throw new ErroMudouNoMeio(arquivo)
}

export interface OpcoesGravar {
  modo?: number
  /** O texto que o arquivo tinha quando foi lido (null: não existia). Se já não é esse, nada é gravado. */
  esperado?: string | null
}
