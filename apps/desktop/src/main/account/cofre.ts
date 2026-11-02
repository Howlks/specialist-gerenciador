// Cofre da conta: o refresh token fica num arquivo cifrado pelo sistema (safeStorage do Electron).
// Sem cifra de verdade disponível (Linux sem chaveiro), a sessão vale só enquanto o app está aberto.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Cofre } from '@specialist-agent/sync/node'

export interface SafeStorageLike {
  isAsyncEncryptionAvailable(): Promise<boolean>
  encryptStringAsync(text: string): Promise<Buffer>
  decryptStringAsync(data: Buffer): Promise<{ result: string; shouldReEncrypt: boolean }>
  getSelectedStorageBackend?(): string
}

/** Só vale cifrar quando o sistema guarda a chave (no Linux, "basic_text" é texto quase aberto). */
export async function canEncrypt(safe: SafeStorageLike, platform: string = process.platform) {
  if (!(await safe.isAsyncEncryptionAvailable())) return false
  const backend = platform === 'linux' ? safe.getSelectedStorageBackend?.() : undefined
  return backend !== 'basic_text' && backend !== 'unknown'
}

export function createCofre(file: string, safe: SafeStorageLike, platform: string = process.platform): Cofre {
  let memory: string | null = null
  let usable: Promise<boolean> | null = null
  // Decide na primeira vez que o cofre é usado (depois do app pronto, quando o sistema já respondeu).
  const persistent = () => (usable ||= canEncrypt(safe, platform).catch(() => false))

  async function gravar(v: string | null) {
    if (!(await persistent())) {
      memory = v
      return
    }
    if (v === null) {
      rmSync(file, { force: true })
      return
    }
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, await safe.encryptStringAsync(v), { mode: 0o600 })
  }

  async function ler() {
    if (!(await persistent())) return memory
    if (!existsSync(file)) return null
    try {
      const { result, shouldReEncrypt } = await safe.decryptStringAsync(readFileSync(file))
      if (shouldReEncrypt) await gravar(result)
      return result
    } catch {
      return null
    }
  }

  return { ler, gravar }
}
