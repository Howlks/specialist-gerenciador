// Names of the filter groups and values, in Portuguese and in English: the same on the site and in the manager.
// Type, category and environment use the catalog's own names.
import { OTHER_AIS, aiLabel } from './ais.ts'
import { UNKNOWN, type Facet, type SortOrder } from './filters.ts'

type Pair = readonly [pt: string, en: string]
export type Lang = 'pt' | 'en'

const pick = (p: Pair, lang: Lang) => (lang === 'en' ? p[1] : p[0])

const GROUPS: Record<Facet, Pair> = {
  status: ['No meu computador', 'On my computer'],
  kind: ['Tipo', 'Kind'],
  target: ['Funciona com', 'Works with'],
  use: ['Para que serve', 'Use case'],
  env: ['Onde funciona', 'Where it runs'],
  cat: ['Categoria', 'Category'],
  os: ['Sistema', 'Operating system'],
  gpu: ['Placa de vídeo', 'Graphics card'],
  security: ['Segurança', 'Security'],
  media: ['Vídeo e prévia', 'Video and preview'],
  license: ['Licença', 'License'],
  language: ['Linguagem do código', 'Code language'],
  size: ['Tamanho para baixar', 'Download size'],
  network: ['Internet', 'Internet'],
  access: ['Conta ou chave', 'Account or key'],
}

const VALUE_LABELS: Partial<Record<Facet, Record<string, Pair>>> = {
  status: { installed: ['Instalado', 'Installed'], 'not-installed': ['Não instalado', 'Not installed'], update: ['Com atualização', 'Update available'] },
  target: {
    'claude-code': ['Claude Code', 'Claude Code'],
    'claude-app': ['Claude no navegador', 'Claude in the browser'],
    ...Object.fromEntries([...OTHER_AIS, 'chatgpt'].map((id): [string, Pair] => [id, [aiLabel(id), aiLabel(id)]])),
    other: ['Sozinho ou com outra IA', 'On its own or another AI'],
  },
  use: {
    code: ['Programação', 'Coding'],
    web: ['Sites e design', 'Web and design'],
    video: ['Vídeo', 'Video'],
    image: ['Imagem', 'Image'],
    audio: ['Voz e música', 'Voice and music'],
    data: ['Dados e documentos', 'Data and documents'],
    games: ['Jogos', 'Games'],
    local: ['IA no PC', 'Local AI'],
    security: ['Segurança', 'Security'],
    automation: ['Automação', 'Automation'],
  },
  os: { win: ['Windows', 'Windows'], mac: ['Mac', 'Mac'], linux: ['Linux', 'Linux'] },
  gpu: {
    nvidia: ['NVIDIA', 'NVIDIA'],
    amd: ['AMD', 'AMD'],
    intel: ['Intel', 'Intel'],
    apple: ['Chip Apple', 'Apple chip'],
    cpu: ['Roda sem placa', 'Runs without a GPU'],
    none: ['Não usa placa', 'No GPU needed'],
  },
  security: { ok: ['Analisado', 'Analyzed'], warning: ['Atenção', 'Caution'], risk: ['Risco', 'Risk'] },
  media: { video: ['Tem vídeo', 'Has a video'], 'video-pt': ['Vídeo em português', 'Video in Portuguese'], 'video-en': ['Vídeo em inglês', 'Video in English'], preview: ['Tem prévia', 'Has a preview'] },
  license: { NOASSERTION: ['Outra licença', 'Other license'] },
  size: { upto10: ['Até 10 MB', 'Up to 10 MB'], upto100: ['10 a 100 MB', '10 to 100 MB'], upto1g: ['100 MB a 1 GB', '100 MB to 1 GB'], over1g: ['Mais de 1 GB', 'Over 1 GB'] },
  network: { online: ['Precisa de internet', 'Needs internet'], offline: ['Funciona sem internet', 'Works offline'] },
  access: {
    free: ['Sem conta', 'No account'],
    claude: ['Só a conta do Claude', 'Only a Claude account'],
    account: ['Pede outra conta', 'Needs another account'],
    key: ['Pede chave de API', 'Needs an API key'],
    paid: ['Pede programa pago', 'Needs paid software'],
  },
}

const ORDER_LABELS: Record<SortOrder, Pair> = {
  relevance: ['Relevância', 'Relevance'],
  stars: ['Mais estrelas', 'Most stars'],
  trending: ['Em alta na semana', 'Trending this week'],
  updated: ['Atualizados há pouco', 'Recently updated'],
  size: ['Menores primeiro', 'Smallest first'],
  name: ['Nome (A a Z)', 'Name (A to Z)'],
  contrib: ['Mais contribuidores', 'Most contributors'],
  newest: ['Mais novos', 'Newest'],
  score: ['Maior nota', 'Highest score'],
}

const TEXTS = {
  filters: ['Filtros', 'Filters'],
  clear: ['Limpar tudo', 'Clear all'],
  copy: ['Copiar link do filtro', 'Copy filter link'],
  copied: ['Link do filtro copiado', 'Filter link copied'],
  order: ['Ordenar por', 'Sort by'],
  fits: ['Roda no meu PC', 'Runs on my PC'],
  fitsHint: ['Memória, placa de vídeo e espaço em disco', 'Memory, graphics card and disk space'],
  funding: ['Aceita apoio', 'Accepts donations'],
  newProjects: ['Mostrar projetos novos', 'Show new projects'],
  stars: ['Estrelas', 'Stars'],
  from: ['De', 'From'],
  upTo: ['Até', 'Up to'],
  any: ['Qualquer', 'Any'],
  contrib: ['Contribuidores', 'Contributors'],
  days: ['Atualizado', 'Updated'],
  score: ['Nota medida', 'Measured score'],
  anyTime: ['Qualquer data', 'Any time'],
  more: ['Mais filtros', 'More filters'],
  none: ['Nada com esses filtros.', 'Nothing matches these filters.'],
} as const satisfies Record<string, Pair>

export type FilterText = keyof typeof TEXTS

/** Name of a filter group. */
export const groupLabel = (k: Facet, lang: Lang) => pick(GROUPS[k], lang)

/** Name of a value; without its own name, the value as it came (license and language), and "não informado" for what is missing. */
export function valueLabel(k: Facet, v: string, lang: Lang): string {
  if (v === UNKNOWN) return lang === 'en' ? 'Not stated' : 'Não informado'
  const p = VALUE_LABELS[k]?.[v]
  return p ? pick(p, lang) : v
}

export const orderLabel = (o: SortOrder, lang: Lang) => pick(ORDER_LABELS[o], lang)

export const filterText = (k: FilterText, lang: Lang) => pick(TEXTS[k], lang)

/** "Últimos 30 dias", "Último ano". */
export function daysLabel(d: number, lang: Lang): string {
  if (!d) return filterText('anyTime', lang)
  if (d === 365) return lang === 'en' ? 'Last year' : 'Último ano'
  return lang === 'en' ? `Last ${d} days` : `Últimos ${d} dias`
}

/** "+10 pontos ou mais": the least gain of a measured skill. */
export function scoreLabel(n: number, lang: Lang): string {
  if (!n) return filterText('any', lang)
  return lang === 'en' ? `+${n} points or more` : `+${n} pontos ou mais`
}

/** Every value with its own name has Portuguese and English (the test checks). */
export const _forTests = { GROUPS: GROUPS, VALUES: VALUE_LABELS, ORDERS: ORDER_LABELS, TEXTS: TEXTS }
