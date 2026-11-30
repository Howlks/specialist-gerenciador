// Apagar arquivo ou pasta inteira, conferindo depois que apagou.
// No Windows, o fs.rmSync do Node 24.3 não apaga caminho com letra fora do ASCII (C:\Users\João) e não dá erro nenhum,
// nem sem `force`. Por isso, depois do rmSync, o caminho é conferido: se ainda existe, sai item por item, com unlink e
// rmdir, que funcionam nesse caminho.
import { chmodSync, lstatSync, readdirSync, rmdirSync, rmSync, unlinkSync, type Stats } from 'node:fs'
import { join } from 'node:path'

const codigo = (e: unknown) => (e as NodeJS.ErrnoException).code

function estado(p: string): Stats | null {
  try {
    return lstatSync(p)
  } catch (e) {
    if (codigo(e) === 'ENOENT' || codigo(e) === 'ENOTDIR') return null
    throw e
  }
}

/** Apaga item por item. Atalho e junção saem como atalho: o que está do outro lado fica. */
function apagarItem(p: string): void {
  const st = estado(p)
  if (!st) return
  if (st.isDirectory()) {
    for (const n of readdirSync(p)) apagarItem(join(p, n))
    rmdirSync(p)
    return
  }
  try {
    unlinkSync(p)
  } catch (e) {
    if (codigo(e) === 'ENOENT') return
    // Junção ou atalho de pasta no Windows: sai como pasta vazia, sem entrar nela.
    if (st.isSymbolicLink()) return rmdirSync(p)
    // Arquivo somente leitura no Windows.
    if (codigo(e) === 'EPERM' || codigo(e) === 'EACCES') {
      chmodSync(p, 0o666)
      return unlinkSync(p)
    }
    throw e
  }
}

/**
 * Apaga o arquivo ou a pasta inteira, como `rmSync(p, { recursive: true, force: true })`: caminho que não existe não
 * é erro, e atalho sai como atalho. Diferente dele, confere que apagou; erro que impede apagar (arquivo em uso) sobe.
 * `rm` só muda nos testes, para simular o rmSync que não apaga.
 */
export function apagar(p: string, { rm = rmSync }: { rm?: typeof rmSync } = {}): void {
  rm(p, { recursive: true, force: true })
  if (estado(p)) apagarItem(p)
}
