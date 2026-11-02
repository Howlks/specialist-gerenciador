// Onde ficam as coisas no computador. Tudo passa por aqui para os testes poderem usar uma pasta falsa.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import type { OS } from '../shared/types.ts'

export type Env = Record<string, string | undefined>

export interface Ctx {
  home: string
  os: OS
  env: Env
  claudeDir: string
  claudeJson: string
  settingsJson: string
  skillsDir: string
  pluginsDir: string
  projectsDir: string
  data: string
  disabledSkills: string
  disabledMcp: string
  registryFile: string
  statusFile: string
  usageFile: string
  settingsFile: string
  feedCache: string
  catalogCache: string
  base: string
  /** Onde o agente fica instalado: o carregador, a versão atual e as anteriores. */
  agenteDir: string
  /** Porta, processo e o código secreto da sessão (só o usuário lê). */
  estadoAgente: string
  logsDir: string
  /** Pasta da conta Google (perfil, id do computador e o cofre). */
  contaDir: string
  /** Para onde vão as pastas removidas quando o sistema não tem lixeira acessível. */
  lixeira: string
}

export function createEnv({ home = homedir(), os = currentOS(process.platform), env = process.env, base }: { home?: string; os?: OS; env?: Env; base?: string } = {}): Ctx {
  const custom = env.CLAUDE_CONFIG_DIR
  const claudeDir = custom || join(home, '.claude')
  const data = join(home, '.specialist-agent')
  return {
    home,
    os,
    env,
    claudeDir,
    claudeJson: custom ? join(custom, '.claude.json') : join(home, '.claude.json'),
    settingsJson: join(claudeDir, 'settings.json'),
    skillsDir: join(claudeDir, 'skills'),
    pluginsDir: join(claudeDir, 'plugins'),
    projectsDir: join(claudeDir, 'projects'),
    data,
    disabledSkills: join(data, 'disabled', 'skills'),
    disabledMcp: join(data, 'disabled', 'mcp.json'),
    registryFile: join(data, 'registry.json'),
    statusFile: join(data, 'status.json'),
    usageFile: join(data, 'usage.json'),
    settingsFile: join(data, 'app-settings.json'),
    feedCache: join(data, 'app-feed.json'),
    catalogCache: join(data, 'catalog.json'),
    base: base || join(home, 'SpecialistAgent'),
    agenteDir: join(data, 'agente'),
    estadoAgente: join(data, 'agente.json'),
    logsDir: join(data, 'logs'),
    contaDir: join(data, 'conta'),
    lixeira: join(data, 'lixeira'),
  }
}
