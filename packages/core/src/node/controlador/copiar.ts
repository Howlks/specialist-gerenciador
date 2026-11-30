// Cópia de arquivo ou de pasta inteira, sem o fs.cpSync do Node.
// No Windows, o fs.cpSync do Node 22.18 e do 24.3 derruba o processo (sem erro que dê para tratar) quando o caminho tem
// letra fora do ASCII, como em C:\Users\João. A cópia aqui usa só mkdir, readdir e copyFile, que não têm esse defeito.
import { chmodSync, closeSync, copyFileSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readlinkSync, statSync, symlinkSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

function alvoEhPasta(link: string): boolean {
  try {
    return statSync(link).isDirectory()
  } catch {
    return false
  }
}

/**
 * Recria o atalho `de` em `para`, com o mesmo alvo, sem seguir. No Windows, atalho para pasta vira junção quando o
 * alvo é absoluto (junção não pede permissão de administrador). Alvo relativo tenta primeiro um atalho de pasta, que
 * guarda o caminho relativo; sem permissão, vira junção para o mesmo lugar visto da cópia.
 */
function copiarAtalho(de: string, para: string): void {
  const alvo = readlinkSync(de)
  mkdirSync(dirname(para), { recursive: true })
  if (process.platform !== 'win32') return symlinkSync(alvo, para)
  if (!alvoEhPasta(de)) return symlinkSync(alvo, para, 'file')
  if (isAbsolute(alvo)) return symlinkSync(alvo, para, 'junction')
  try {
    symlinkSync(alvo, para, 'dir')
  } catch {
    symlinkSync(resolve(dirname(para), alvo), para, 'junction')
  }
}

const codigo = (e: unknown) => (e as NodeJS.ErrnoException).code

function fsyncPor(caminho: string, flags: string): void {
  const fd = openSync(caminho, flags)
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}

/**
 * Manda o conteúdo do arquivo para o disco (`fsync`). No Windows o `fsync` só vale por um descritor de escrita: arquivo
 * somente leitura perde o atributo durante o `fsync` e o recebe de volta logo depois.
 */
export function fsyncArquivo(arquivo: string): void {
  if (process.platform !== 'win32') return fsyncPor(arquivo, 'r')
  try {
    return fsyncPor(arquivo, 'r+')
  } catch (e) {
    if (codigo(e) !== 'EPERM' && codigo(e) !== 'EACCES') throw e
  }
  const modo = statSync(arquivo).mode
  chmodSync(arquivo, modo | 0o200)
  try {
    fsyncPor(arquivo, 'r+')
  } finally {
    chmodSync(arquivo, modo)
  }
}

/**
 * Manda para o disco a lista de nomes da pasta (os arquivos criados nela e as trocas de nome). Só no Mac e no Linux: o
 * Windows não abre pasta para `fsync`. Sistema de arquivos que não faz `fsync` de pasta (EINVAL, ENOTSUP) fica sem.
 */
export function fsyncPasta(dir: string): void {
  if (process.platform === 'win32') return
  try {
    fsyncPor(dir, 'r')
  } catch (e) {
    if (codigo(e) !== 'EINVAL' && codigo(e) !== 'ENOTSUP') throw e
  }
}

export interface OpcoesCopiar {
  /** Manda cada arquivo copiado e cada pasta criada para o disco (`fsync`) antes de seguir. */
  fsync?: boolean
}

/**
 * Copia `de` para `para`: arquivo, pasta com tudo dentro, ou atalho (que vai como atalho, sem seguir). `para` não pode
 * existir quando `de` é arquivo ou atalho; pasta que já existe recebe o conteúdo por cima. Um erro no meio sobe e deixa
 * o que já foi copiado: quem chama decide se apaga.
 */
export function copiarPasta(de: string, para: string, opcoes: OpcoesCopiar = {}): void {
  const st = lstatSync(de)
  if (st.isSymbolicLink()) return copiarAtalho(de, para)
  if (!st.isDirectory()) {
    mkdirSync(dirname(para), { recursive: true })
    copyFileSync(de, para)
    if (opcoes.fsync) fsyncArquivo(para)
    return
  }
  mkdirSync(para, { recursive: true })
  for (const d of readdirSync(de)) copiarPasta(join(de, d), join(para, d), opcoes)
  if (opcoes.fsync) fsyncPasta(para)
}
