// Cópia de arquivo ou de pasta inteira, sem o fs.cpSync do Node.
// No Windows, o fs.cpSync do Node 22.18 e do 24.3 derruba o processo (sem erro que dê para tratar) quando o caminho tem
// letra fora do ASCII, como em C:\Users\João. A cópia aqui usa só mkdir, readdir e copyFile, que não têm esse defeito.
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readlinkSync, statSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'

function alvoEhPasta(link: string): boolean {
  try {
    return statSync(link).isDirectory()
  } catch {
    return false
  }
}

/**
 * Copia `de` para `para`: arquivo, pasta com tudo dentro, ou atalho (que vai como atalho, sem seguir). `para` não pode
 * existir quando `de` é arquivo ou atalho; pasta que já existe recebe o conteúdo por cima. Um erro no meio sobe e deixa
 * o que já foi copiado: quem chama decide se apaga.
 */
export function copiarPasta(de: string, para: string): void {
  const st = lstatSync(de)
  if (st.isSymbolicLink()) {
    // No Windows o tipo do atalho tem de ser dito: junção para pasta não pede permissão de administrador.
    const tipo = process.platform === 'win32' ? (alvoEhPasta(de) ? 'junction' : 'file') : undefined
    mkdirSync(dirname(para), { recursive: true })
    symlinkSync(readlinkSync(de), para, tipo)
    return
  }
  if (!st.isDirectory()) {
    mkdirSync(dirname(para), { recursive: true })
    copyFileSync(de, para)
    return
  }
  mkdirSync(para, { recursive: true })
  for (const d of readdirSync(de)) copiarPasta(join(de, d), join(para, d))
}
