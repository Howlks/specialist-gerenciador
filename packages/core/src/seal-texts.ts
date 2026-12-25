// The words of a security seal, Portuguese and then English: the same on the site, in the newsletter, in the feed and in
// the terminal (site/security-and-seals.md R3). "Analisado", never "seguro": the reading helps, it does not guarantee.
export const SEAL_WORDS = {
  ok: ['Analisado', 'Analyzed'],
  warning: ['Revise antes', 'Review first'],
  risk: ['Risco', 'Risk'],
  'not-analyzed': ['Código não lido', 'Code not read'],
} as const

/**
 * The words of a seal as the cards show it. `seal` is what `sealMarks` (filters.ts) gives, joined with "+": a level,
 * `not-analyzed`, or a level and `not-analyzed`. Empty for a seal that does not exist.
 */
export function sealWords(seal: string | null | undefined, lang: 0 | 1): string[] {
  return String(seal ?? '')
    .split('+')
    .flatMap((mark) => (Object.hasOwn(SEAL_WORDS, mark) ? [SEAL_WORDS[mark as keyof typeof SEAL_WORDS][lang]] : []))
}
