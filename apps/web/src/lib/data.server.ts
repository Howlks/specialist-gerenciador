// Data read at build time, only on the server. The raw config never goes to the browser:
// the screens get only the PublicConfig.
import config from '../../../../data/config.json'
import npm from '../../../../catalog/npm.json'
import repo from '../../../../catalog/repo.json'
import { buildPublicConfig } from './config'

export const RAW_CONFIG: unknown = config
export const publicConfig = () => buildPublicConfig(config, npm, repo)
