// Idioma da página: ?lang= na URL, depois a escolha salva, depois automático
// (português se o navegador tiver qualquer idioma pt ou se o fuso for do Brasil; senão, inglês).
export type Idioma = 'pt' | 'en'

export const FUSOS_BRASIL = [
  'America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande',
  'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia',
  'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe',
  'America/Noronha',
] as const

export function normLang(v: unknown): Idioma | '' {
  const s = String(v ?? '').trim().toLowerCase().slice(0, 2)
  return s === 'pt' || s === 'en' ? s : ''
}

export interface PistasIdioma {
  param?: string | null
  saved?: string | null
  languages?: readonly string[]
  timeZone?: string
}

export function detectLang(o: PistasIdioma = {}): Idioma {
  const p = normLang(o.param)
  if (p) return p
  const s = normLang(o.saved)
  if (s) return s
  const ls = Array.isArray(o.languages) ? o.languages : []
  if (ls.some((l) => String(l || '').trim().toLowerCase().slice(0, 2) === 'pt')) return 'pt'
  if ((FUSOS_BRASIL as readonly string[]).includes(String(o.timeZone || ''))) return 'pt'
  return 'en'
}

/** Pistas do navegador atual (vazio fora do navegador). */
export function pistasDoNavegador(): PistasIdioma {
  const o: PistasIdioma = { param: '', languages: [], timeZone: '' }
  try {
    if (location.search) o.param = new URLSearchParams(location.search).get('lang') || ''
  } catch {
    // sem location
  }
  try {
    const ls = navigator.languages
    o.languages = ls && ls.length ? Array.from(ls) : navigator.language ? [navigator.language] : []
  } catch {
    // sem navigator
  }
  try {
    o.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    // sem Intl
  }
  return o
}
