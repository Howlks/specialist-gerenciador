// The security seal of a catalog item in the terminal, in the words of the site (site/security-and-seals.md R3): code
// nobody read never says "Analisado".
import { securityLevel } from '@specialist-agent/core/catalog'
import { sealMarks } from '@specialist-agent/core/filters'
import { sealWords } from '@specialist-agent/core/seal-texts'
import type { CatalogItem } from '@specialist-agent/core/types'
import { langOf, say as tx } from './lang.ts'
import { c } from './ui.ts'

const COLOR: Record<string, (s: string) => string> = { ok: c.green, warning: c.yellow, risk: c.red, 'not-analyzed': c.yellow }

/** The words of one mark: `ok`, `warning`, `risk`, `not-analyzed` or `none`. */
export const sealWord = (mark: string): string => sealWords(mark, langOf() === 'en' ? 1 : 0)[0] ?? tx('Sem selo', 'No seal')

/** The seal of an item, with its colors: "Analisado", "Revise antes · Código não lido", "Sem selo". */
export function sealText(m: CatalogItem | undefined): string {
  const marks = sealMarks(m as { security?: unknown } | undefined, securityLevel(m))
  return marks.length ? marks.map((mark) => (COLOR[mark] ?? c.dim)(sealWord(mark))).join(' · ') : c.dim(sealWord('none'))
}
