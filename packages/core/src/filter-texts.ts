// Names of the filter groups and values, in Portuguese and in English: the same on the site and in the manager.
// Type, category and environment use the catalog's own names.
import { UNKNOWN, type Facet, type SortOrder } from './filters.ts'

type Pair = readonly [pt: string, en: string]
export type Lang = 'pt' | 'en'

const pick = (p: Pair, lang: Lang) => (lang === 'en' ? p[1] : p[0])

const GROUPS: Record<Facet, Pair> = {
  estado: ['No meu computador', 'On my computer'],
  tipo: ['Tipo', 'Kind'],
  alvo: ['Funciona com', 'Works with'],
  uso: ['Para que serve', 'Use case'],
  env: ['Onde funciona', 'Where it runs'],
  cat: ['Categoria', 'Category'],
  so: ['Sistema', 'Operating system'],
  gpu: ['Placa de vídeo', 'Graphics card'],
  seg: ['Segurança', 'Security'],
  midia: ['Vídeo e prévia', 'Video and preview'],
  licenca: ['Licença', 'License'],
  linguagem: ['Linguagem do código', 'Code language'],
  tamanho: ['Tamanho para baixar', 'Download size'],
  rede: ['Internet', 'Internet'],
  acesso: ['Conta ou chave', 'Account or key'],
}

const VALUE_LABELS: Partial<Record<Facet, Record<string, Pair>>> = {
  estado: { instalado: ['Instalado', 'Installed'], nao: ['Não instalado', 'Not installed'], atualizar: ['Com atualização', 'Update available'] },
  alvo: {
    'claude-code': ['Claude Code', 'Claude Code'],
    'claude-app': ['Claude no navegador', 'Claude in the browser'],
    cursor: ['Cursor', 'Cursor'],
    codex: ['Codex', 'Codex'],
    chatgpt: ['ChatGPT', 'ChatGPT'],
    outra: ['Sozinho ou com outra IA', 'On its own or another AI'],
  },
  uso: {
    codigo: ['Programação', 'Coding'],
    web: ['Sites e design', 'Web and design'],
    video: ['Vídeo', 'Video'],
    imagem: ['Imagem', 'Image'],
    audio: ['Voz e música', 'Voice and music'],
    dados: ['Dados e documentos', 'Data and documents'],
    jogos: ['Jogos', 'Games'],
    local: ['IA no PC', 'Local AI'],
    seguranca: ['Segurança', 'Security'],
    automacao: ['Automação', 'Automation'],
  },
  so: { win: ['Windows', 'Windows'], mac: ['Mac', 'Mac'], linux: ['Linux', 'Linux'] },
  gpu: {
    nvidia: ['NVIDIA', 'NVIDIA'],
    amd: ['AMD', 'AMD'],
    intel: ['Intel', 'Intel'],
    apple: ['Chip Apple', 'Apple chip'],
    cpu: ['Roda sem placa', 'Runs without a GPU'],
    nenhuma: ['Não usa placa', 'No GPU needed'],
  },
  seg: { ok: ['Analisado', 'Analyzed'], atencao: ['Atenção', 'Caution'], risco: ['Risco', 'Risk'] },
  midia: { video: ['Tem vídeo', 'Has a video'], 'video-pt': ['Vídeo em português', 'Video in Portuguese'], 'video-en': ['Vídeo em inglês', 'Video in English'], previa: ['Tem prévia', 'Has a preview'] },
  licenca: { NOASSERTION: ['Outra licença', 'Other license'] },
  tamanho: { ate10: ['Até 10 MB', 'Up to 10 MB'], ate100: ['10 a 100 MB', '10 to 100 MB'], ate1g: ['100 MB a 1 GB', '100 MB to 1 GB'], mais1g: ['Mais de 1 GB', 'Over 1 GB'] },
  rede: { online: ['Precisa de internet', 'Needs internet'], offline: ['Funciona sem internet', 'Works offline'] },
  acesso: {
    livre: ['Sem conta', 'No account'],
    claude: ['Só a conta do Claude', 'Only a Claude account'],
    conta: ['Pede outra conta', 'Needs another account'],
    chave: ['Pede chave de API', 'Needs an API key'],
    pago: ['Pede programa pago', 'Needs paid software'],
  },
}

const ORDER_LABELS: Record<SortOrder, Pair> = {
  relevancia: ['Relevância', 'Relevance'],
  estrelas: ['Mais estrelas', 'Most stars'],
  atualizado: ['Atualizados há pouco', 'Recently updated'],
  tamanho: ['Menores primeiro', 'Smallest first'],
  nome: ['Nome (A a Z)', 'Name (A to Z)'],
  contrib: ['Mais contribuidores', 'Most contributors'],
  novos: ['Mais novos', 'Newest'],
}

const TEXTS = {
  filtros: ['Filtros', 'Filters'],
  limpar: ['Limpar tudo', 'Clear all'],
  copiar: ['Copiar link do filtro', 'Copy filter link'],
  copiado: ['Link do filtro copiado', 'Filter link copied'],
  ordem: ['Ordenar por', 'Sort by'],
  cabe: ['Roda no meu PC', 'Runs on my PC'],
  cabeDica: ['Memória, placa de vídeo e espaço em disco', 'Memory, graphics card and disk space'],
  apoio: ['Aceita apoio', 'Accepts donations'],
  novos: ['Mostrar projetos novos', 'Show new projects'],
  estrelas: ['Estrelas', 'Stars'],
  de: ['De', 'From'],
  ate: ['Até', 'Up to'],
  qualquer: ['Qualquer', 'Any'],
  contrib: ['Contribuidores', 'Contributors'],
  dias: ['Atualizado', 'Updated'],
  qualquerData: ['Qualquer data', 'Any time'],
  mais: ['Mais filtros', 'More filters'],
  nenhum: ['Nada com esses filtros.', 'Nothing matches these filters.'],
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
  if (!d) return filterText('qualquerData', lang)
  if (d === 365) return lang === 'en' ? 'Last year' : 'Último ano'
  return lang === 'en' ? `Last ${d} days` : `Últimos ${d} dias`
}

/** Every value with its own name has Portuguese and English (the test checks). */
export const _forTests = { GRUPOS: GROUPS, VALORES: VALUE_LABELS, ORDENS: ORDER_LABELS, TEXTOS: TEXTS }
