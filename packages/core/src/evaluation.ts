// The measured score of a skill (core/eval-score.md): the same task without and with it, how often it met the criteria and
// the tokens each run spent. The numbers come only from data/evaluations.json, through the build; nothing here measures.

export interface EvaluationSide {
  /** Criteria met, in %, average of the runs. */
  success: number
  /** Input plus output, average per run. */
  tokens: number
}

export interface Evaluation {
  task: string
  taskEn: string
  model: string
  /** AAAA-MM-DD. */
  evaluatedOn: string
  /** The commit of the skill that was measured. */
  commit: string
  runs: number
  without: EvaluationSide
  with: EvaluationSide
  /** `with.success` minus `without.success`, in points; the build writes it. */
  gain: number
}

const isSide = (v: unknown): v is EvaluationSide => {
  const s = v as EvaluationSide | null | undefined
  return !!s && typeof s === 'object' && Number.isFinite(s.success) && Number.isFinite(s.tokens) && s.tokens > 0
}

/** The item's evaluation, or null when it has none or it is malformed: a downloaded catalog only went through the core check. */
export function evaluationOf(item: object | null | undefined): Evaluation | null {
  const e = (item as { evaluation?: Evaluation | null } | null | undefined)?.evaluation
  if (!e || typeof e !== 'object' || !Number.isInteger(e.gain) || Math.abs(e.gain) > 100 || !isSide(e.without) || !isSide(e.with)) return null
  return [e.task, e.taskEn, e.model, e.evaluatedOn].every((x) => typeof x === 'string') && Number.isInteger(e.runs) ? e : null
}

const TEXTS = {
  title: ['Nota medida', 'Measured score'],
  without: ['Sem a skill', 'Without the skill'],
  with: ['Com a skill', 'With the skill'],
  success: ['Acerto', 'Success'],
  tokens: ['Tokens por rodada', 'Tokens per run'],
  missing: ['Ninguém mediu esta skill ainda. A nota só aparece depois de um teste de verdade, sem e com a skill.', 'Nobody has measured this skill yet. A score only shows after a real test, without and with the skill.'],
  stale: ['A skill mudou depois desta medida.', 'The skill changed after this measurement.'],
} as const satisfies Record<string, readonly [pt: string, en: string]>

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export interface EvaluationView {
  title: string
  task: string
  /** The column names, then the two lines, ready to show. */
  columns: { success: string; tokens: string }
  rows: { id: 'without' | 'with'; label: string; success: string; tokens: string }[]
  gain: string
  tokenChange: string
  source: string
  /** The measured commit is not the one the catalog analyzed. */
  stale: string | null
}

/** What the manager says of a skill without a measurement; null for a measured one and for the kinds that are never measured. */
export function evaluationMissing(item: { kind: string }, lang: 'pt' | 'en'): { title: string; text: string } | null {
  if (item.kind !== 'skill' || evaluationOf(item)) return null
  const i = lang === 'en' ? 1 : 0
  return { title: TEXTS.title[i], text: TEXTS.missing[i] }
}

/** What the site and the manager show of an evaluation, in the page's language; null without one. */
export function evaluationView(item: object | null | undefined, lang: 'pt' | 'en'): EvaluationView | null {
  const e = evaluationOf(item)
  if (!e) return null
  const en = lang === 'en'
  const text = (k: keyof typeof TEXTS) => TEXTS[k][en ? 1 : 0]
  const locale = en ? 'en' : 'pt-BR'
  const row = (id: 'without' | 'with') => ({ id, label: text(id), success: `${e[id].success}%`, tokens: e[id].tokens.toLocaleString(locale) })
  const change = Math.round(((e.with.tokens - e.without.tokens) / e.without.tokens) * 100)
  const commit = (item as { security?: { commit?: unknown } | null }).security?.commit
  const [y, m, d] = e.evaluatedOn.split('-')
  return {
    title: text('title'),
    task: en ? e.taskEn : e.task,
    columns: { success: text('success'), tokens: text('tokens') },
    rows: [row('without'), row('with')],
    gain: `${signed(e.gain)} ${en ? (Math.abs(e.gain) === 1 ? 'point' : 'points') : Math.abs(e.gain) === 1 ? 'ponto' : 'pontos'}`,
    tokenChange: `${signed(change)}% ${en ? 'tokens' : 'de tokens'}`,
    source: `${e.runs} ${en ? 'runs' : 'rodadas'}, ${e.model}, ${en ? e.evaluatedOn : `${d}/${m}/${y}`}`,
    stale: typeof commit === 'string' && commit && commit !== e.commit ? text('stale') : null,
  }
}
