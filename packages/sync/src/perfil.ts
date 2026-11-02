// O perfil do usuário: o que ele escolheu no Meu setup e o que está instalado em cada computador.
// Fica num arquivo JSON na pasta oculta do app no Google Drive dele (appDataFolder). Nada passa por servidor nosso.
// A mesclagem é feita item a item e o que mudou por último vence, então site e app podem salvar em qualquer ordem.

export const PERFIL_VERSAO = 1
export type SistemaOperacional = 'win' | 'mac' | 'linux'
export type Idioma = 'pt' | 'en'

/** Uma escolha do Meu setup. `on: false` marca que o item saiu, para a remoção valer nos outros aparelhos. */
export interface Escolha {
  on: boolean
  em: string
}

/** Um item instalado num computador, como o app enxerga. */
export interface Instalado {
  /** Chave estável no aparelho, a mesma que o app usa (por exemplo `plugin:nome@marketplace`). */
  chave: string
  nome: string
  /** plugin, skill, mcp, mod, app… */
  tipo: string
  /** Id no catálogo, quando o item é conhecido. */
  itemId?: string
  versao?: string
  ativo: boolean
}

/** Resumo do computador para o site saber o que cabe nele. */
export interface ResumoPC {
  marca?: string
  gpu?: string
  vram?: number
  ram?: number
}

export interface Dispositivo {
  /** Aleatório, criado no primeiro uso do app. */
  id: string
  /** Nome do computador, como "PC de casa". */
  nome: string
  so: SistemaOperacional
  /** Versão do app nesse computador. */
  app?: string
  pc?: ResumoPC
  vistoEm: string
  instalados: Record<string, Instalado>
}

/** Uma skill preparada para o Claude.ai na tela "Na web" do app. */
export interface EnvioWeb {
  nome: string
  itemId?: string
  on: boolean
  em: string
}

export interface Perfil {
  versao: typeof PERFIL_VERSAO
  atualizadoEm: string
  /** itemId → escolha */
  escolhas: Record<string, Escolha>
  /** id do aparelho → aparelho */
  dispositivos: Record<string, Dispositivo>
  /** nome da skill → envio */
  web: Record<string, EnvioWeb>
  idioma?: { valor: Idioma; em: string }
}

// Limites para um arquivo estranho no Drive não travar o site nem o app.
export const LIMITES = { escolhas: 3000, dispositivos: 24, instalados: 3000, web: 600, texto: 200 } as const
/** Marcas de remoção mais velhas que isso somem na limpeza. */
export const DIAS_MARCA = 120

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const SOS: readonly SistemaOperacional[] = ['win', 'mac', 'linux']
const EPOCA = '1970-01-01T00:00:00.000Z'

const iso = (agora: Date = new Date()) => agora.toISOString()
const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown, max: number = LIMITES.texto): string | undefined =>
  typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined
const data = (x: unknown): string | undefined => {
  if (typeof x !== 'string') return undefined
  const t = Date.parse(x)
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined
}
const numero = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1e6 ? x : undefined)
const depois = (a: string, b: string) => Date.parse(a) > Date.parse(b)
const maisNova = (a: string, b: string) => (depois(b, a) ? b : a)

/** Confere se um texto é um id de item do catálogo. */
export const idValido = (id: unknown): id is string => typeof id === 'string' && ID_RE.test(id)

export function perfilVazio(agora: Date = new Date()): Perfil {
  return { versao: PERFIL_VERSAO, atualizadoEm: iso(agora), escolhas: {}, dispositivos: {}, web: {} }
}

function normalizarInstalado(chave: string, x: unknown): Instalado | null {
  if (!ehObjeto(x)) return null
  const nome = texto(x.nome)
  const tipo = texto(x.tipo, 24)
  if (!nome || !tipo) return null
  const item: Instalado = { chave: chave.slice(0, LIMITES.texto), nome, tipo, ativo: x.ativo !== false }
  if (idValido(x.itemId)) item.itemId = x.itemId
  const versao = texto(x.versao, 40)
  if (versao) item.versao = versao
  return item
}

function normalizarPC(x: unknown): ResumoPC | undefined {
  if (!ehObjeto(x)) return undefined
  const pc: ResumoPC = {}
  const marca = texto(x.marca, 24)
  const gpu = texto(x.gpu, 80)
  const vram = numero(x.vram)
  const ram = numero(x.ram)
  if (marca) pc.marca = marca
  if (gpu) pc.gpu = gpu
  if (vram !== undefined) pc.vram = vram
  if (ram !== undefined) pc.ram = ram
  return Object.keys(pc).length ? pc : undefined
}

function normalizarDispositivo(id: string, x: unknown): Dispositivo | null {
  if (!ehObjeto(x) || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null
  const so = SOS.includes(x.so as SistemaOperacional) ? (x.so as SistemaOperacional) : null
  const vistoEm = data(x.vistoEm)
  if (!so || !vistoEm) return null
  const instalados: Record<string, Instalado> = {}
  if (ehObjeto(x.instalados)) {
    for (const [chave, v] of Object.entries(x.instalados).slice(0, LIMITES.instalados)) {
      const item = normalizarInstalado(chave, v)
      if (item) instalados[item.chave] = item
    }
  }
  const d: Dispositivo = { id, nome: texto(x.nome, 60) || 'Computador', so, vistoEm, instalados }
  const app = texto(x.app, 40)
  if (app) d.app = app
  const pc = normalizarPC(x.pc)
  if (pc) d.pc = pc
  return d
}

/**
 * Valida o JSON que veio do Drive (ou de qualquer lugar) e devolve um perfil limpo.
 * O que não serve é descartado em silêncio: o arquivo é do usuário e pode ter sido mexido.
 */
export function normalizarPerfil(dado: unknown, agora: Date = new Date()): Perfil {
  const p = perfilVazio(agora)
  if (!ehObjeto(dado)) return p
  p.atualizadoEm = data(dado.atualizadoEm) || EPOCA
  const limite = agora.getTime() - DIAS_MARCA * 864e5
  if (ehObjeto(dado.escolhas)) {
    for (const [id, v] of Object.entries(dado.escolhas).slice(0, LIMITES.escolhas)) {
      if (!idValido(id) || !ehObjeto(v)) continue
      const em = data(v.em)
      if (!em) continue
      const on = v.on === true
      if (!on && Date.parse(em) < limite) continue
      p.escolhas[id] = { on, em }
    }
  }
  if (ehObjeto(dado.dispositivos)) {
    for (const [id, v] of Object.entries(dado.dispositivos).slice(0, LIMITES.dispositivos)) {
      const d = normalizarDispositivo(id, v)
      if (d) p.dispositivos[id] = d
    }
  }
  if (ehObjeto(dado.web)) {
    for (const [nome, v] of Object.entries(dado.web).slice(0, LIMITES.web)) {
      if (!ehObjeto(v) || !texto(nome)) continue
      const em = data(v.em)
      if (!em) continue
      const on = v.on !== false
      if (!on && Date.parse(em) < limite) continue
      const envio: EnvioWeb = { nome: texto(v.nome) || nome.slice(0, LIMITES.texto), on, em }
      if (idValido(v.itemId)) envio.itemId = v.itemId
      p.web[nome.slice(0, LIMITES.texto)] = envio
    }
  }
  if (ehObjeto(dado.idioma) && (dado.idioma.valor === 'pt' || dado.idioma.valor === 'en')) {
    const em = data(dado.idioma.em)
    if (em) p.idioma = { valor: dado.idioma.valor, em }
  }
  return p
}

// Último que mudou vence; no empate, quem liga ganha de quem desliga (o resultado não depende da ordem).
function venceEscolha<T extends { on: boolean; em: string }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b
  if (!b) return a
  if (depois(a.em, b.em)) return a
  if (depois(b.em, a.em)) return b
  if (a.on !== b.on) return a.on ? a : b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

function venceDispositivo(a: Dispositivo | undefined, b: Dispositivo | undefined): Dispositivo | undefined {
  if (!a) return b
  if (!b) return a
  if (depois(a.vistoEm, b.vistoEm)) return a
  if (depois(b.vistoEm, a.vistoEm)) return b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

function mesclarMapa<T>(a: Record<string, T>, b: Record<string, T>, vence: (x: T | undefined, y: T | undefined) => T | undefined) {
  const saida: Record<string, T> = {}
  for (const chave of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const v = vence(a[chave], b[chave])
    if (v) saida[chave] = v
  }
  return saida
}

/** Junta dois perfis. É comutativa e idempotente: mesclar(a, b) é igual a mesclar(b, a). */
export function mesclar(a: Perfil, b: Perfil): Perfil {
  const p: Perfil = {
    versao: PERFIL_VERSAO,
    atualizadoEm: maisNova(a.atualizadoEm, b.atualizadoEm),
    escolhas: mesclarMapa(a.escolhas, b.escolhas, venceEscolha),
    dispositivos: mesclarMapa(a.dispositivos, b.dispositivos, venceDispositivo),
    web: mesclarMapa(a.web, b.web, venceEscolha),
  }
  const idioma = venceIdioma(a.idioma, b.idioma)
  if (idioma) p.idioma = idioma
  return p
}

function venceIdioma(a: Perfil['idioma'], b: Perfil['idioma']): Perfil['idioma'] {
  if (!a) return b
  if (!b) return a
  if (depois(a.em, b.em)) return a
  if (depois(b.em, a.em)) return b
  return a.valor >= b.valor ? a : b
}

const tocar = (p: Perfil, agora: Date): Perfil => ({ ...p, atualizadoEm: maisNova(p.atualizadoEm, iso(agora)) })

/** Liga ou desliga itens do Meu setup. */
export function escolher(p: Perfil, itemIds: readonly string[], on: boolean, agora: Date = new Date()): Perfil {
  const escolhas = { ...p.escolhas }
  let mudou = false
  for (const id of itemIds) {
    if (!idValido(id)) continue
    if (escolhas[id]?.on === on) continue
    escolhas[id] = { on, em: iso(agora) }
    mudou = true
  }
  return mudou ? tocar({ ...p, escolhas }, agora) : p
}

/** Aplica a lista inteira do Meu setup: o que está nela fica ligado e o resto, desligado. */
export function comSetup(p: Perfil, ids: readonly string[], agora: Date = new Date()): Perfil {
  const quer = new Set(ids.filter(idValido))
  const sai = escolhidos(p).filter((id) => !quer.has(id))
  return escolher(escolher(p, [...quer], true, agora), sai, false, agora)
}

/** Ids escolhidos, do mais antigo para o mais novo (a ordem em que entraram no setup). */
export function escolhidos(p: Perfil): string[] {
  return Object.entries(p.escolhas)
    .filter(([, e]) => e.on)
    .sort((a, b) => Date.parse(a[1].em) - Date.parse(b[1].em) || a[0].localeCompare(b[0]))
    .map(([id]) => id)
}

/** Grava (ou troca) o retrato de um computador. */
export function salvarDispositivo(p: Perfil, d: Dispositivo, agora: Date = new Date()): Perfil {
  const limpo = normalizarDispositivo(d.id, d)
  if (!limpo) return p
  return tocar({ ...p, dispositivos: { ...p.dispositivos, [limpo.id]: limpo } }, agora)
}

/** Tira um computador do perfil (por exemplo, um PC que a pessoa não usa mais). */
export function esquecerDispositivo(p: Perfil, id: string, agora: Date = new Date()): Perfil {
  if (!p.dispositivos[id]) return p
  const dispositivos = { ...p.dispositivos }
  delete dispositivos[id]
  return tocar({ ...p, dispositivos }, agora)
}

/** Marca uma skill como enviada (ou retirada) do Claude.ai. */
export function salvarEnvioWeb(p: Perfil, nome: string, envio: { itemId?: string; on: boolean }, agora: Date = new Date()): Perfil {
  const chave = String(nome || '').trim().slice(0, LIMITES.texto)
  if (!chave) return p
  const atual = p.web[chave]
  if (atual && atual.on === envio.on && atual.itemId === envio.itemId) return p
  const novo: EnvioWeb = { nome: chave, on: envio.on, em: iso(agora) }
  if (idValido(envio.itemId)) novo.itemId = envio.itemId
  return tocar({ ...p, web: { ...p.web, [chave]: novo } }, agora)
}

export function comIdioma(p: Perfil, valor: Idioma, agora: Date = new Date()): Perfil {
  if (p.idioma?.valor === valor) return p
  return tocar({ ...p, idioma: { valor, em: iso(agora) } }, agora)
}

/** Em quais computadores cada item do catálogo está instalado. */
export function instaladosPorItem(p: Perfil): Map<string, Dispositivo[]> {
  const mapa = new Map<string, Dispositivo[]>()
  for (const d of Object.values(p.dispositivos)) {
    for (const item of Object.values(d.instalados)) {
      if (!item.itemId) continue
      const lista = mapa.get(item.itemId) || []
      if (!lista.includes(d)) lista.push(d)
      mapa.set(item.itemId, lista)
    }
  }
  return mapa
}

/** Computadores do mais recente para o mais antigo. */
export const dispositivos = (p: Perfil): Dispositivo[] =>
  Object.values(p.dispositivos).sort((a, b) => Date.parse(b.vistoEm) - Date.parse(a.vistoEm))

/** Compara o conteúdo, ignorando a data da última gravação. */
export function mesmoConteudo(a: Perfil, b: Perfil): boolean {
  const semData = (p: Perfil) => JSON.stringify({ ...ordenar(p), atualizadoEm: '' })
  return semData(a) === semData(b)
}

function ordenar(p: Perfil): Perfil {
  const ord = <T>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
  return { ...p, escolhas: ord(p.escolhas), dispositivos: ord(p.dispositivos), web: ord(p.web) }
}

/** Cria o id de um computador novo. */
export function novoIdDispositivo(aleatorio: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(aleatorio(12), (b) => b.toString(16).padStart(2, '0')).join('')
}
