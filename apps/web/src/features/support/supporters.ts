// The public supporters list (site/supporters.md): data/supporters.json, read at build time with the core's rule (R3).
import supportersData from '../../../../../data/supporters.json'
import { readSupporters, type Supporter } from '@specialist-agent/core/supporters'

export type { Supporter }

/** The build day, `AAAA-MM-DD`: an entry whose month is after it does not show. */
const BUILD_DAY = new Date().toISOString().slice(0, 10)

/** The supporters that pass, in the file's order. */
export const SUPPORTERS: readonly Supporter[] = readSupporters(supportersData, BUILD_DAY)

/** The supporter form on GitHub (`.github/ISSUE_TEMPLATE/supporter.yml`). */
export const supporterFormUrl = (repository: string) => `https://github.com/${repository}/issues/new?template=supporter.yml`
