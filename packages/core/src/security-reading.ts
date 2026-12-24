// What the security analysis read and what it left out (`security.reading`, operations/catalog-security.md R26), with the
// texts in both languages: the site, the manager and the terminal show the same lines.

/** The counters of what was not read, in the order they show. */
export const NOT_READ = ['large', 'overLimit', 'binaries', 'otherSource'] as const
export type NotRead = (typeof NOT_READ)[number]

export interface SecurityReading extends Record<NotRead, number> {
  read: number
  coverage: 'full' | 'partial' | 'none'
  /** `repo`: installs what is in the repository read; `outside`: installs something published elsewhere; null: not stated. */
  source: 'repo' | 'outside' | null
  /** Why nothing was read, when known. */
  reason: 'size' | 'clone' | null
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0)

/** `security.reading` with every field checked, or null when there is none or its coverage is unknown. */
export function readReading(value: unknown): SecurityReading | null {
  if (!value || typeof value !== 'object') return null
  const r = value as Record<string, unknown>
  if (r.coverage !== 'full' && r.coverage !== 'partial' && r.coverage !== 'none') return null
  return {
    read: count(r.read),
    large: count(r.large),
    overLimit: count(r.overLimit),
    binaries: count(r.binaries),
    otherSource: count(r.otherSource),
    coverage: r.coverage,
    source: r.source === 'repo' || r.source === 'outside' ? r.source : null,
    reason: r.reason === 'size' || r.reason === 'clone' ? r.reason : null,
  }
}

type Lang = 'pt' | 'en'
const number = (n: number, lang: Lang) => n.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US')
const plural = (n: number, lang: Lang, one: string, many: string) => `${number(n, lang)} ${n === 1 ? one : many}`

const LEFT_OUT: Record<NotRead, Record<Lang, readonly [string, string]>> = {
  large: {
    pt: ['arquivo com mais de 300 KB', 'arquivos com mais de 300 KB'],
    en: ['file over 300 KB', 'files over 300 KB'],
  },
  overLimit: {
    pt: ['arquivo além do limite de 1.500 por repositório', 'arquivos além do limite de 1.500 por repositório'],
    en: ['file past the limit of 1,500 per repository', 'files past the limit of 1,500 per repository'],
  },
  binaries: {
    pt: ['programa já compilado', 'programas já compilados'],
    en: ['compiled program', 'compiled programs'],
  },
  otherSource: {
    pt: ['arquivo de código numa linguagem que a análise não lê', 'arquivos de código em linguagens que a análise não lê'],
    en: ['code file in a language the analysis does not read', 'code files in languages the analysis does not read'],
  },
}

/** One line per counter above zero: "3 arquivos com mais de 300 KB". */
export const leftOutLines = (r: Pick<SecurityReading, NotRead>, lang: Lang): string[] =>
  NOT_READ.filter((k) => r[k] > 0).map((k) => plural(r[k], lang, ...LEFT_OUT[k][lang]))

export interface ReadingText {
  title: string
  coverage: string
  /** What stayed out, one line each; empty when nothing did. */
  leftOutTitle: string
  leftOut: string[]
  source: string
}

/** The "O que foi lido" block of an item, or null without `security.reading`. */
export function readingText(value: unknown, lang: Lang): ReadingText | null {
  const r = readReading(value)
  if (!r) return null
  const pt = lang === 'pt'
  const files = plural(r.read, lang, pt ? 'arquivo' : 'file', pt ? 'arquivos' : 'files')
  const coverage = {
    full: pt ? `Leitura completa: ${files}, tudo o que a análise lê neste repositório.` : `Full reading: ${files}, everything the analysis reads in this repository.`,
    partial: pt ? `Leitura parcial: ${files}.` : `Partial reading: ${files}.`,
    none:
      r.reason === 'size'
        ? pt ? 'O código não foi lido: o repositório é grande demais para a análise.' : 'The code was not read: the repository is too large for the analysis.'
        : r.reason === 'clone'
          ? pt ? 'O código não foi lido: não deu para baixar o repositório.' : 'The code was not read: the repository could not be downloaded.'
          : pt ? 'O código não foi lido.' : 'The code was not read.',
  }[r.coverage]
  const source =
    r.source === 'repo'
      ? pt ? 'A instalação usa os arquivos deste repositório.' : 'The install uses the files in this repository.'
      : r.source === 'outside'
        ? pt
          ? 'A instalação baixa um pacote, um programa pronto ou um script publicado em outro lugar. O repositório foi analisado só como referência.'
          : 'The install downloads a package, a ready-made program or a script published elsewhere. The repository was analyzed only as a reference.'
        : ''
  return {
    title: pt ? 'O que foi lido' : 'What was read',
    coverage,
    leftOutTitle: pt ? 'Ficou de fora:' : 'Left out:',
    leftOut: leftOutLines(r, lang),
    source,
  }
}

/** What the seal tip adds: "Leitura parcial." or "Código não lido."; empty with a full reading or without `security.reading`. */
export function readingTip(value: unknown, lang: Lang): string {
  const c = readReading(value)?.coverage
  if (c === 'partial') return lang === 'pt' ? 'Leitura parcial.' : 'Partial reading.'
  if (c === 'none') return lang === 'pt' ? 'Código não lido.' : 'Code not read.'
  return ''
}
