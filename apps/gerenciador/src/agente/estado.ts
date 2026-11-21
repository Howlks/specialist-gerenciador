// O arquivo do agente (~/.specialist-agent/agente.json): o código secreto da sessão, a porta e o processo.
// Só o usuário lê (permissão 600). Quem consegue ler este arquivo já é o próprio usuário no computador.
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * A geração do código secreto. Sobe quando muda o que sai dele (o cookie da janela passou a ser
 * derivado do código): o código antigo é trocado na primeira vez que o agente novo liga.
 */
export const GERACAO_DO_TOKEN = 2

export interface EstadoAgente {
  token: string
  geracao?: number
  porta?: number
  pid?: number
  versao?: string
  iniciadoEm?: string
}

export function lerEstado(arquivo: string): EstadoAgente | null {
  try {
    const e = JSON.parse(readFileSync(arquivo, 'utf8')) as EstadoAgente
    return typeof e?.token === 'string' && e.token.length >= 32 ? e : null
  } catch {
    return null
  }
}

function gravar(arquivo: string, e: EstadoAgente) {
  mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
  writeFileSync(arquivo, JSON.stringify(e, null, 2) + '\n', { mode: 0o600 })
  try {
    chmodSync(arquivo, 0o600)
  } catch {
    // Windows: a pasta do usuário já é só dele
  }
}

/** O código secreto: criado uma vez (256 bits aleatórios) e guardado. */
export function garantirToken(arquivo: string): string {
  const atual = lerEstado(arquivo)
  if (atual && atual.geracao === GERACAO_DO_TOKEN) return atual.token
  const token = randomBytes(32).toString('base64url')
  gravar(arquivo, { ...atual, token, geracao: GERACAO_DO_TOKEN })
  return token
}

export function gravarEstado(arquivo: string, patch: Partial<EstadoAgente>) {
  const atual = lerEstado(arquivo)
  if (!atual) return
  gravar(arquivo, { ...atual, ...patch })
}

/** Ao desligar: tira o processo do arquivo (se ainda for este). */
export function limparProcesso(arquivo: string, pid: number) {
  const atual = lerEstado(arquivo)
  if (!atual || atual.pid !== pid) return
  const { pid: _p, iniciadoEm: _i, ...resto } = atual
  gravar(arquivo, resto)
}
