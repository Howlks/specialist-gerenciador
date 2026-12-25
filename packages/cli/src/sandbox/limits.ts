// The limits as the person types them, in `install --sandbox` and in `sandbox`, and the words that show them.
import { LIMIT_PROBLEMS, splitList, type LimitProblem, type Limits } from '@specialist-agent/core/sandbox'
import { checkLimits } from '@specialist-agent/core/node/sandbox'
import { flagText, UsageError, type Flags } from '../args.ts'
import { say as tx } from '../lang.ts'
import { protectedPaths } from './ready.ts'

export const problemText = (p: LimitProblem): string => `${p.value}: ${tx(LIMIT_PROBLEMS[p.code].pt, LIMIT_PROBLEMS[p.code].en)}`

/** Reads the three lists and refuses with every problem at once (R5). `exact`: only real paths, for the launcher. */
export function readLimits(flags: Flags, { exact = false }: { exact?: boolean } = {}): Limits {
  const asked = { network: splitList(flagText(flags, 'network')), folders: splitList(flagText(flags, 'folder')), env: splitList(flagText(flags, 'env')) }
  const { limits, problems } = checkLimits(asked, { protect: protectedPaths(), exact })
  if (problems.length) throw new UsageError([tx('Não dá para usar estes limites:', 'These limits cannot be used:'), ...problems.map((p) => '    - ' + problemText(p))].join('\n'))
  return limits
}
