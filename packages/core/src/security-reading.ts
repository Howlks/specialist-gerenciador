// What the security analysis read and what it left out (`security.reading`, operations/catalog-security.md R26), with the
// texts in both languages. The only source: the security section, the item's report, the seal tip, the item guide and the
// connector take their sentences from here, so they never say different things about one item.

/** The counters of what was not read, in the order they show. */
export const NOT_READ = ['large', 'overLimit', 'binaries', 'otherSource', 'links', 'submodules', 'lfs'] as const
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
    links: count(r.links),
    submodules: count(r.submodules),
    lfs: count(r.lfs),
    coverage: r.coverage,
    source: r.source === 'repo' || r.source === 'outside' ? r.source : null,
    reason: r.reason === 'size' || r.reason === 'clone' ? r.reason : null,
  }
}

export interface ReadState {
  reading: SecurityReading | null
  /** The last analysis read the code; without `reading`, what the `conteudo` check says. */
  codeRead: boolean
  /**
   * The last analysis did not read the code, but an earlier one did, and the findings, the commit and the hash shown come
   * from it: its commit, how many files and the date (catalog-security R25).
   */
  earlier: { commit: string; files: number; date: string | null } | null
}

/** The one answer to "was the code of this item read?", from `security`. */
export function readState(security: unknown): ReadState {
  const s = (security && typeof security === 'object' ? security : {}) as Record<string, unknown>
  const reading = readReading(s.reading)
  const checks = (Array.isArray(s.checks) ? s.checks : []) as ({ id?: unknown; ok?: unknown } | null)[]
  const codeRead = reading ? reading.coverage !== 'none' : checks.some((c) => c?.id === 'conteudo' && typeof c.ok === 'boolean')
  const commit = typeof s.commit === 'string' && /^[0-9a-f]{7,40}$/.test(s.commit) ? s.commit : null
  const files = count(s.files)
  return { reading, codeRead, earlier: reading && !codeRead && commit && files ? { commit, files, date: typeof s.checkedAt === 'string' ? s.checkedAt : null } : null }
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
  links: {
    pt: ['link que a análise não conseguiu seguir', 'links que a análise não conseguiu seguir'],
    en: ['link the analysis could not follow', 'links the analysis could not follow'],
  },
  submodules: {
    pt: ['repositório de outro projeto dentro deste (submódulo)', 'repositórios de outros projetos dentro deste (submódulos)'],
    en: ['repository of another project inside this one (submodule)', 'repositories of other projects inside this one (submodules)'],
  },
  lfs: {
    pt: ['arquivo guardado fora do repositório (Git LFS)', 'arquivos guardados fora do repositório (Git LFS)'],
    en: ['file stored outside the repository (Git LFS)', 'files stored outside the repository (Git LFS)'],
  },
}

/** One line per counter above zero: "3 arquivos com mais de 300 KB". A reading from before a counter existed has none. */
export const leftOutLines = (r: Partial<Pick<SecurityReading, NotRead>>, lang: Lang): string[] =>
  NOT_READ.filter((k) => count(r[k])).map((k) => plural(count(r[k]), lang, ...LEFT_OUT[k][lang]))

/** What no analysis of this catalog checks, whatever the item (`operations/catalog-security.md`). */
const NEVER_CHECKED: Record<Lang, readonly string[]> = {
  pt: [
    'Um pedido enganoso para a IA escrito em linguagem comum, sem nenhum sinal que o robô conheça',
    'O que um comando automático (hook) faz além dos padrões perigosos conhecidos',
    'Senhas e chaves esquecidas no código',
    'O conteúdo de arquivos binários',
  ],
  en: [
    'A trick request to the AI written in everyday language, with no sign the bot knows',
    'What an automatic command (hook) does beyond the known dangerous patterns',
    'Passwords and keys left in the code',
    'What is inside binary files',
  ],
}
export const neverChecked = (lang: Lang): string[] => [...NEVER_CHECKED[lang]]

/** How much of the code was read, in one or two sentences; null without `security.reading`. */
export function coverageText(security: unknown, lang: Lang): string | null {
  const { reading: r, earlier } = readState(security)
  if (!r) return null
  const pt = lang === 'pt'
  const files = (n: number) => plural(n, lang, pt ? 'arquivo' : 'file', pt ? 'arquivos' : 'files')
  if (r.coverage === 'full') return pt ? `Leitura completa: ${files(r.read)}, tudo o que a análise lê neste repositório.` : `Full reading: ${files(r.read)}, everything the analysis reads in this repository.`
  if (r.coverage === 'partial') return pt ? `Leitura parcial: ${files(r.read)}.` : `Partial reading: ${files(r.read)}.`
  const why =
    r.reason === 'size'
      ? pt ? ': o repositório é grande demais para a análise' : ': the repository is too large for the analysis'
      : r.reason === 'clone'
        ? pt ? ': não deu para baixar o repositório' : ': the repository could not be downloaded'
        : ''
  const line = readingTip(security, lang).slice(0, -1) + why + '.'
  if (!earlier) return line
  const from = `${earlier.commit.slice(0, 7)} (${files(earlier.files)})`
  return `${line} ${pt ? `O resultado mostrado vem de uma leitura anterior, do commit ${from}.` : `The result shown comes from an earlier reading, of commit ${from}.`}`
}

export interface ReadingText {
  title: string
  coverage: string
  /** What stayed out, one line each; empty when nothing did. */
  leftOutTitle: string
  leftOut: string[]
  source: string
  /** What the analysis checks in no item. */
  neverTitle: string
  never: string[]
}

/** The "O que foi lido" block of an item, or null without `security.reading`. */
export function readingText(security: unknown, lang: Lang): ReadingText | null {
  const { reading: r } = readState(security)
  const coverage = coverageText(security, lang)
  if (!r || !coverage) return null
  const pt = lang === 'pt'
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
    neverTitle: pt ? 'O que esta análise não confere, em nenhum item' : 'What this analysis does not check, in any item',
    never: neverChecked(lang),
  }
}

/** What the seal tip and the guide's summary add: a partial reading or a code that was not read; empty with a full reading. */
export function readingTip(security: unknown, lang: Lang): string {
  const { reading, codeRead, earlier } = readState(security)
  if (reading?.coverage === 'partial') return lang === 'pt' ? 'Leitura parcial.' : 'Partial reading.'
  if (codeRead) return ''
  if (earlier) return lang === 'pt' ? 'O código não foi lido na última análise.' : 'The code was not read in the latest analysis.'
  return lang === 'pt' ? 'O código não foi lido.' : 'The code was not read.'
}
