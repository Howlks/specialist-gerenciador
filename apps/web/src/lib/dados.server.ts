// Data read at build time, only on the server. The raw config never goes to the browser:
// the screens get only the ConfigPublica.
import config from '../../../../data/config.json'
import npm from '../../../../catalog/npm.json'
import { montarConfigPublica } from './config'

export const CONFIG_BRUTA: unknown = config
export const configPublica = () => montarConfigPublica(config, npm)
