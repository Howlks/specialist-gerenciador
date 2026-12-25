// The demo of the Git backup (manager/git-backup-screen.md R9): a sample repository, changed only in memory. No git, no network.
import type { SaCalls } from '../../../../shared/api'
import type { GitBackupInfo, GitPullView, GitPushView } from '../../../../shared/types'

type GitCalls = Pick<SaCalls, 'gitBackup' | 'gitPush' | 'gitPull'>

const wait = () => new Promise((r) => setTimeout(r, 500))
const mark = 'd'.repeat(64)
const skill = (name: string) => ({ id: `claude:skill:${name}`, ai: 'claude' })
const GITHUB = { id: 'claude:mcp:github', ai: 'claude' }

export function demoGit(): GitCalls {
  let remote: string | null = null
  let sent = false
  const commits: Extract<GitBackupInfo, { ok: true }>['commits'] = []

  const pushPlan = (to: string): GitPushView => ({
    remote: to,
    branch: 'main',
    privacy: 'private',
    added: sent ? [] : [GITHUB, skill('remotion-video'), { id: 'profiles.json', ai: '' }],
    removed: [],
    changed: [],
    leftOut: [{ ...skill('deploy-keys'), reason: 'secretFile' }],
    kept: [],
    profilesPrivate: 0,
    stripped: [{ ...GITHUB, fields: ['env.GITHUB_TOKEN'] }],
    files: [
      { path: 'library/claude/mcp/github.json', size: 212 },
      { path: 'library/claude/skills/remotion-video/SKILL.md', size: 3480 },
      { path: 'manifest.json', size: 1260 },
      { path: 'profiles.json', size: 540 },
    ],
    sent: { at: new Date().toISOString(), mark },
  })
  const pullPlan = (from: string, different: boolean): GitPullView => ({
    remote: from,
    branch: 'main',
    items: [{ ...skill('revisar-texto'), status: 'imported' }, { ...GITHUB, status: 'imported' }, { ...skill('frontend-ui'), status: 'exists' }, { ...skill('video-cuts'), status: different ? 'imported' : 'different' }],
    different,
    profiles: 'kept',
    refused: [],
    risk: [],
    connectors: [{ ...GITHUB, runs: 'npx -y @modelcontextprotocol/server-github', fill: ['env.GITHUB_TOKEN'] }],
    changes: true,
    mark,
  })

  return {
    gitBackup: async () => ({ ok: true, remote, commits: [...commits] }),
    gitPush: async (url, plan) => {
      await wait()
      const to = url ?? remote
      if (!to) return { ok: false, error: 'noUrl', detail: '' }
      const view = pushPlan(to)
      if (sent) return { ok: true, state: 'same', plan: view }
      if (!plan) return { ok: true, state: 'plan', plan: view }
      remote = to
      sent = true
      commits.unshift({ hash: '4c1f9ab', at: new Date().toISOString(), subject: 'backup: 2 items, 1 profile', lines: view.added.map((i) => `+ ${i.id}`) })
      return { ok: true, state: 'sent', commit: '4c1f9ab', items: 2, profiles: 1 }
    },
    gitPull: async (url, shown, different) => {
      await wait()
      const from = url ?? remote
      if (!from) return { ok: false, error: 'noUrl', detail: '' }
      if (!shown) return { ok: true, state: 'plan', plan: pullPlan(from, different) }
      remote = from
      return { ok: true, state: 'done', plan: pullPlan(from, different) }
    },
  }
}
