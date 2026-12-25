// The AIs an item can be installed in, and their names: the one list behind the install paths, the "Works with" filter
// and every sentence of the site that names the AIs (core/filters-and-search.md R23). A new AI is its id in
// `INSTALL_AIS` and its name in `AI_LABEL`; then `ai-recipe.ts` says where its skills go and which servers it takes. The
// rest of the site follows. It imports nothing, so any module can read it.

/** The AIs an item can be installed in (`core/controller-adapters.md` R24 has the whole vocabulary). */
export const INSTALL_AIS = ['claude', 'cursor', 'codex', 'antigravity', 'vscode', 'gemini-cli', 'windsurf', 'opencode'] as const
export type InstallAi = (typeof INSTALL_AIS)[number]
export type OtherAi = Exclude<InstallAi, 'claude'>

export const AI_LABEL: Record<InstallAi, string> = {
  claude: 'Claude Code',
  cursor: 'Cursor',
  codex: 'Codex',
  antigravity: 'Antigravity',
  vscode: 'VS Code (Copilot)',
  'gemini-cli': 'Gemini CLI',
  windsurf: 'Windsurf (Devin Desktop)',
  opencode: 'OpenCode',
}

export const OTHER_AIS: readonly OtherAi[] = INSTALL_AIS.filter((a) => a !== 'claude')

/** The AIs whose own files turn off one tool of a connector at a time (`core/per-tool-profile.md` R5). In the others, it stays whole. */
export const canFilterTools = (ai: string): boolean => ai !== 'cursor' && ai !== 'windsurf'

const EXTRA_LABEL: Record<string, string> = { chatgpt: 'ChatGPT' }

/** The name of an AI by its id; the id itself when it has none. */
export const aiLabel = (id: string): string => (AI_LABEL as Record<string, string>)[id] ?? EXTRA_LABEL[id] ?? id

/** The name without what is in parentheses: "VS Code (Copilot)" is "VS Code". */
export const shortAiName = (id: string): string => aiLabel(id).replace(/\s*\([^)]*\)/g, '')

/** "Claude Code, Cursor and 3 more": the AIs of the list (or of `ids`) in a sentence, all of them or the first `max`. */
export function aiSentence(lang: 'pt' | 'en', max = Infinity, ids: readonly string[] = INSTALL_AIS): string {
  const all = ids.map(shortAiName)
  // One name more is shorter than "and 1 more".
  const shown = all.length > max + 1 ? all.slice(0, max) : all
  const rest = all.length - shown.length
  const last = rest ? (lang === 'en' ? `${rest} more` : `mais ${rest}`) : shown.pop()!
  return `${shown.join(', ')} ${lang === 'en' ? 'and' : 'e'} ${last}`
}

/** What does not work in every AI of the list, for each text that names them all. */
export const AI_LIMITS = {
  pt: 'Plugins, mods e agentes instalam só no Claude Code. No Antigravity, as skills vão para a pasta que a documentação dele indica, mas o próprio programa ainda não confirmou que as lê.',
  en: 'Plugins, mods and agents install only in Claude Code. In Antigravity, skills go to the folder its documentation names, but the program itself has not confirmed yet that it reads them.',
} as const

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ')

/** What a person types for each AI: its id, its name, the name without the parentheses, what is in them, and no final "CLI". */
const PHRASES: readonly (readonly [string, string])[] = [...OTHER_AIS, 'chatgpt'].flatMap((id) => {
  const label = aiLabel(id)
  const inside = /\(([^)]*)\)/.exec(label)?.[1] ?? ''
  const phrases = [id, label, shortAiName(id), inside, shortAiName(id).replace(/\s+CLI$/i, '')].map(words).filter(Boolean)
  return [...new Set(phrases)].map((p) => [p, id] as const)
})

/** The AIs a search names, with the words that name each one: "vs code" is VS Code, not the word "code". */
export function aisNamedIn(text: string): { id: string; words: string[] }[] {
  const q = ` ${words(text)} `
  const out = new Map<string, Set<string>>()
  for (const [phrase, id] of PHRASES) {
    if (!q.includes(` ${phrase} `)) continue
    const set = out.get(id) ?? new Set<string>()
    for (const w of phrase.split(' ')) set.add(w)
    out.set(id, set)
  }
  return [...out].map(([id, set]) => ({ id, words: [...set] }))
}
