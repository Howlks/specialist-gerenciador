// Peças comuns dos scripts do instalador (Windows e Mac). Tudo sai em ASCII, sem aspas tipográficas.
import { neededPrereqs } from '@specialist-agent/core/prereqs'
import type { Instalacao, Item, SistemaOperacional } from '@/lib/catalogo'
import type { MarcaGPU } from '@/lib/estado'
import { ascii } from '@/lib/formato'
import type { Tradutor } from '@/lib/i18n/traduzir'

export interface ContextoScript {
  T: Tradutor
  /** Marca da placa de vídeo: no Windows com NVIDIA, o PyTorch vem com CUDA. */
  marca: MarcaGPU
  /** Data impressa no cabeçalho (fica fixa nos testes). */
  data: string
}

export const psq = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`]/g, '')
export const shq = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`\\]/g, '')
export const torch = (os: SistemaOperacional, marca: MarcaGPU) => (os === 'win' && marca === 'nvidia' ? 'cuda' : 'cpu')
export const comoUsar = (m: Item, os: SistemaOperacional, c: Pick<ContextoScript, 'T' | 'marca'>) =>
  String(c.T.tx(m, 'run')).replace(/\{TORCH\}/g, torch(os, c.marca))

/** Abrir página, só mensagem, ou clonar e seguir o README contam como passo manual. */
export const ehManual = (i: Instalacao) =>
  i.t === 'open' || i.t === 'info' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))

/** Git, uv, Node.js... na ordem certa, só para os itens que têm versão para o sistema (regra do pacote core). */
export const preRequisitos = (lista: readonly Item[], os: SistemaOperacional): string[] => neededPrereqs(lista, os)

/** Mensagem do passo manual no idioma da página (o inglês fica em m.en). */
export function mensagem(m: Item, os: SistemaOperacional | '', T: Tradutor): string {
  const e = T.en && m.en ? m.en : {}
  const i = m.i
  const k = os === 'win' ? 'msgWin' : os === 'mac' ? 'msgMac' : ''
  const ok = (x: unknown) => (typeof x === 'string' && x.trim() ? x : '')
  return (k && ok(e[k])) || ok(e.msg) || (k && ok(i[k])) || ok(i.msg) || ''
}

/** "claude plugin marketplace add" só uma vez: 0 = outro comando, 1 = primeira vez, 2 = repetido. */
export function marketplace(c: string, vistos: Set<string>): 0 | 1 | 2 {
  if (!/^claude plugin marketplace add /.test(c)) return 0
  if (vistos.has(c)) return 2
  vistos.add(c)
  return 1
}

/** No Windows, conector MCP que roda com npx precisa do "cmd /c" na frente (recomendação do Claude Code, igual ao CLI). */
export const winMcp = (c: string) => String(c).replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

export interface NomesArquivos {
  dir: string
  zip: string
  bat: string
  ps1: string
  sh: string
  cmd: string
  readme: string
  log: string
}

export const nomesArquivos = (T: Tradutor): NomesArquivos =>
  T.en
    ? { dir: 'specialist-agent-installer', zip: 'specialist-agent-installer.zip', bat: 'INSTALL-WINDOWS.bat', ps1: 'install-windows.ps1', sh: 'install-mac.sh', cmd: 'INSTALL-MAC.command', readme: 'README.txt', log: 'install.log' }
    : { dir: 'specialist-agent-instalador', zip: 'specialist-agent-instalador.zip', bat: 'INSTALAR-WINDOWS.bat', ps1: 'instalar-windows.ps1', sh: 'instalar-mac.sh', cmd: 'INSTALAR-MAC.command', readme: 'LEIA-ME.txt', log: 'instalacao.log' }
