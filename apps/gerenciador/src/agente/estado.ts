// O arquivo do agente (~/.specialist-agent/agente.json): o código secreto da sessão, a porta e o processo.
// Só o usuário lê (permissão 600). Quem consegue ler este arquivo já é o próprio usuário no computador.
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { writeText } from './files.ts'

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

// Temporário e troca de nome: quem lê (o terminal, o conector) nunca pega o arquivo pela metade. No Windows o modo
// não vale: a pasta do usuário já é só dele.
function gravar(arquivo: string, e: EstadoAgente) {
  mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
  writeText(arquivo, JSON.stringify(e, null, 2) + '\n', { mode: 0o600 })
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

/** O arquivo de trava do agente: só um agente por usuário. Fica ao lado do agente.json e guarda o pid de quem a tem. */
export const arquivoDaTrava = (arquivoEstado: string) => arquivoEstado + '.lock'

const vivo = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: o processo existe, só não é nosso
    return (e as NodeJS.ErrnoException)?.code === 'EPERM'
  }
}

/** O pid que segura a trava, se ele ainda estiver vivo (trava de um agente que morreu não conta). */
export function donoDaTrava(arquivoEstado: string): number | null {
  try {
    const pid = Number(readFileSync(arquivoDaTrava(arquivoEstado), 'utf8').trim())
    return Number.isInteger(pid) && pid > 0 && vivo(pid) ? pid : null
  } catch {
    return null
  }
}

/**
 * Pega a trava do agente deste usuário. Devolve null se pegou, ou o pid do agente que já a tem.
 * Vale também quando o agente.json está ilegível: dois agentes do mesmo usuário nunca sobem juntos.
 */
export function pegarTrava(arquivoEstado: string, pid: number): number | null {
  const arquivo = arquivoDaTrava(arquivoEstado)
  mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
  for (let i = 0; i < 3; i++) {
    try {
      writeFileSync(arquivo, String(pid), { flag: 'wx', mode: 0o600 })
      return null
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code !== 'EEXIST') throw e
    }
    const dono = donoDaTrava(arquivoEstado)
    if (dono !== null && dono !== pid) return dono
    // Trava de um agente que morreu: sai e tenta de novo.
    try {
      unlinkSync(arquivo)
    } catch {
      // outro agente acabou de tirá-la
    }
  }
  return donoDaTrava(arquivoEstado) ?? 0
}

/** Solta a trava, se ainda for deste processo. */
export function soltarTrava(arquivoEstado: string, pid: number) {
  try {
    if (Number(readFileSync(arquivoDaTrava(arquivoEstado), 'utf8').trim()) === pid) unlinkSync(arquivoDaTrava(arquivoEstado))
  } catch {
    // já saiu
  }
}
