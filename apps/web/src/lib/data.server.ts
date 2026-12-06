// Data read at build time, only on the server. The raw config never goes to the browser:
// the screens get only the PublicConfig.
import config from '../../../../data/config.json'
import npm from '../../../../catalog/npm.json'
import repo from '../../../../catalog/repo.json'
import { buildPublicConfig } from './config'

export const RAW_CONFIG: unknown = config
// The Picker browser key comes only from the build environment (repository variable SA_GOOGLE_PICKER_KEY, site/drive-share.md R1).
export const publicConfig = () => buildPublicConfig(config, npm, repo, { SA_GOOGLE_PICKER_KEY: process.env.SA_GOOGLE_PICKER_KEY })
