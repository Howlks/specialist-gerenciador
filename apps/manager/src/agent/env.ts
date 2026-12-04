// Where things live on the computer. Everything goes through here so the tests can use a fake folder.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { BASE_DIR_NAME } from '@specialist-agent/core/plan'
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
  /** Where the agent is installed: the loader, the current version and the previous ones. */
  agentDir: string
  /** Port, process and the session secret code (only the user reads it). */
  agentStateFile: string
  logsDir: string
  /** Google account folder (profile, computer id and the vault). */
  accountDir: string
  /** Where removed folders go when the system has no accessible trash. */
  trashDir: string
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
    base: base || join(home, BASE_DIR_NAME),
    agentDir: join(data, 'agente'),
    agentStateFile: join(data, 'agente.json'),
    logsDir: join(data, 'logs'),
    accountDir: join(data, 'conta'),
    trashDir: join(data, 'lixeira'),
  }
}
