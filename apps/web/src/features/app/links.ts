// The manager runs on the user's computer (the local agent, at 127.0.0.1). The site does not talk to it:
// it only opens links, and it is the manager that shows the install plan and waits for confirmation. Installing is one command per system.
import type { OperatingSystem } from '@/lib/catalog'
import { setupCode } from '@/lib/codes'

export const managerAddress = (port: number) => `http://127.0.0.1:${port}/`
export const installLink = (ids: readonly string[], port: number) => managerAddress(port) + '?instalar=' + ids.map(encodeURIComponent).join(',')
export const setupLink = (ids: readonly string[], prefix: string, port: number) => managerAddress(port) + '?codigo=' + encodeURIComponent(setupCode(ids, prefix))
/** The usual path to remove or disable: the manager shows the confirmation. */
export const actionLink = (action: 'remover' | 'desligar', ids: readonly string[], port: number) => managerAddress(port) + `?${action}=` + ids.map(encodeURIComponent).join(',')

/** The install command for each system, the same as the way Claude Code is installed. */
export function installCommand(os: OperatingSystem, site: string) {
  const base = (site || 'https://specialistagent.com.br').replace(/\/$/, '')
  return os === 'win' ? `irm ${base}/instalar.ps1 | iex` : `curl -fsSL ${base}/instalar.sh | sh`
}

export const INSTALLER_SOURCE = 'https://github.com/Howlks/specialist-gerenciador/tree/v3/apps/web/public'

/** The agent package is already published in a Release (it is what the command downloads). */
export const hasAgent = (app: { agente: { url: string } }) => !!app.agente.url
