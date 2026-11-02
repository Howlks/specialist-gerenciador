// Dados lidos na hora do build, só no servidor. O config bruto nunca vai para o navegador:
// as telas recebem só a ConfigPublica.
import config from '../../../../data/config.json'
import npm from '../../../../catalog/npm.json'
import { montarConfigPublica } from './config'

export const CONFIG_BRUTA: unknown = config
export const configPublica = () => montarConfigPublica(config, npm)
