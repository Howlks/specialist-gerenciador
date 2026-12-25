// Where things live on the computer. Everything goes through here so the tests can use a fake folder.
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { BASE_DIR_NAME } from '@specialist-agent/core/plan'
import { claudePaths } from 'specialist-context'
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
  /** The community packs downloaded from the site (community.md R2). */
  communityCache: string
  /** The community tips downloaded from the site (operations/community-tips.md R17). */
  tipsCache: string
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
  /** The open project, whose policy also counts (team-policy.md R2). Only the terminal has one. */
  policyFolder?: string
}

export function createEnv({ home = homedir(), os = currentOS(process.platform), env = process.env, base }: { home?: string; os?: OS; env?: Env; base?: string } = {}): Ctx {
  // Claude Code's folders (CLAUDE_CONFIG_DIR included) are the specialist-context adapter's, so the scan and the
  // context controller read the same files.
  const claude = claudePaths({ home, project: null, env, os })
  const data = join(home, '.specialist-agent')
  return {
    home,
    os,
    env,
    claudeDir: claude.dir,
    claudeJson: claude.json,
    settingsJson: claude.settings,
    skillsDir: claude.skills,
    pluginsDir: dirname(claude.plugins),
    projectsDir: join(claude.dir, 'projects'),
    data,
    disabledSkills: join(data, 'disabled', 'skills'),
    disabledMcp: join(data, 'disabled', 'mcp.json'),
    registryFile: join(data, 'registry.json'),
    statusFile: join(data, 'status.json'),
    usageFile: join(data, 'usage.json'),
    settingsFile: join(data, 'app-settings.json'),
    feedCache: join(data, 'app-feed.json'),
    communityCache: join(data, 'community.json'),
    tipsCache: join(data, 'tips.json'),
    catalogCache: join(data, 'catalog.json'),
    base: base || join(home, BASE_DIR_NAME),
    agentDir: join(data, 'agent'),
    agentStateFile: join(data, 'agent.json'),
    logsDir: join(data, 'logs'),
    accountDir: join(data, 'account'),
    trashDir: join(data, 'trash'),
  }
}
