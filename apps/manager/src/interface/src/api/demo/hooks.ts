// Demo: sample Claude Code hooks and permission rules (hooks-and-permissions.md R10), in the shape the agent sends: paths
// with ~, secrets already masked. Switching off and on changes only this memory; no file is read or written.
import type { HookView, HooksView, PermissionView, StashedView } from '../../../../shared/types'

export function createDemoHooks() {
  const hooks: HookView[] = [
    { id: 'hook:user:a1b2c3d4:PreToolUse:0.0:11aa22bb', source: 'user', file: '~/.claude/settings.json', event: 'PreToolUse', matcher: 'Bash', run: { type: 'command', command: 'node ~/.claude/hooks/guard-bash.js' }, enabled: true, stashable: true, addsToContext: true, plainSecret: false },
    { id: 'hook:user:a1b2c3d4:Stop:0.0:33cc44dd', source: 'user', file: '~/.claude/settings.json', event: 'Stop', run: { type: 'http', url: 'https://hooks.example.com/notify?token=***' }, enabled: true, stashable: true, addsToContext: true, plainSecret: true },
    { id: 'hook:project:e5f6a7b8:PostToolUse:0.0:55ee66ff', source: 'project', file: '~/dev/loja/.claude/settings.json', project: '~/dev/loja', event: 'PostToolUse', matcher: 'Write|Edit', run: { type: 'command', command: 'npx prettier --write "$CLAUDE_FILE_PATHS"' }, enabled: true, stashable: true, addsToContext: true, plainSecret: false },
    { id: 'hook:plugin:c9d0e1f2:SessionStart:0.0:77aa88bb', source: 'plugin', file: '~/.claude/plugins/cache/claude-plugins-official/superpowers/6.3.1/hooks/hooks.json', owner: { kind: 'plugin', name: 'superpowers@claude-plugins-official' }, event: 'SessionStart', run: { type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/hooks/session-start.sh' }, enabled: true, stashable: false, addsToContext: true, plainSecret: false },
    { id: 'hook:skill:0a1b2c3d:PreToolUse:0.0:99cc00dd', source: 'skill', file: '~/.claude/skills/commit-helper/SKILL.md', owner: { kind: 'skill', name: 'commit-helper' }, event: 'PreToolUse', matcher: 'Bash', run: { type: 'mcp_tool', server: 'github', tool: 'list_commits' }, enabled: true, stashable: false, addsToContext: true, plainSecret: false },
    { id: 'hook:agent:5c6d7e8f:SubagentStop:0.0:ab12cd34', source: 'agent', file: '~/.claude/agents/revisor.md', owner: { kind: 'agent', name: 'revisor' }, event: 'SubagentStop', run: { type: 'agent', prompt: 'Confira se os testes rodaram antes de terminar.' }, enabled: true, stashable: false, addsToContext: true, plainSecret: false },
    { id: 'hook:managed:4e5f6a7b:UserPromptSubmit:0.0:12ab34cd', source: 'managed', file: '/etc/claude-code/managed-settings.json', event: 'UserPromptSubmit', run: { type: 'prompt', prompt: 'Lembre a política de dados da empresa antes de responder.' }, enabled: true, stashable: false, addsToContext: true, plainSecret: false },
  ]
  const permissions: PermissionView[] = [
    { id: 'permission:user:a1b2c3d4:allow:0:aa11bb22', source: 'user', file: '~/.claude/settings.json', list: 'allow', rule: 'Bash', stashable: true, broad: true },
    { id: 'permission:user:a1b2c3d4:allow:1:cc33dd44', source: 'user', file: '~/.claude/settings.json', list: 'allow', rule: 'Read(./src/**)', stashable: true, broad: false },
    { id: 'permission:local:f0e1d2c3:allow:0:ee55ff66', source: 'local', file: '~/dev/loja/.claude/settings.local.json', project: '~/dev/loja', list: 'allow', rule: 'WebFetch(domain:api.example.com)', stashable: true, broad: false },
    { id: 'permission:project:e5f6a7b8:deny:0:2b3c4d5e', source: 'project', file: '~/dev/loja/.claude/settings.json', project: '~/dev/loja', list: 'deny', rule: 'Read(./secrets/**)', stashable: true, broad: false },
    { id: 'permission:managed:4e5f6a7b:deny:0:1a2b3c4d', source: 'managed', file: '/etc/claude-code/managed-settings.json', list: 'deny', rule: 'Read(./.env)', stashable: false, broad: false },
  ]
  const stashed: StashedView[] = [
    { id: 'permission:user:a1b2c3d4:allow:2:5e6f7a8b', kind: 'permission', source: 'user', file: '~/.claude/settings.json', list: 'allow', rule: 'Bash(rm:*)', at: new Date(Date.now() - 3 * 864e5).toISOString() },
  ]
  const bad = '~/dev/antigo/.claude/settings.json'
  const view = (en: boolean): HooksView => ({
    hooks: [...hooks],
    permissions: [...permissions],
    modes: [{ source: 'user', file: '~/.claude/settings.json', mode: 'bypassPermissions', bypass: true }],
    stashed: [...stashed],
    unreadable: [{ file: bad, error: en ? `Could not read ${bad} (invalid JSON). I changed nothing in it.` : `Não consegui ler ${bad} (JSON inválido). Não mudei nada nele.` }],
    projects: 3,
  })

  /** Takes the entry out of the lists into the stash; null when it is not switchable. */
  function off(id: string): string | null {
    const h = hooks.findIndex((x) => x.id === id && x.stashable)
    if (h >= 0) {
      const [x] = hooks.splice(h, 1)
      stashed.push({ id, kind: 'hook', source: x!.source as StashedView['source'], file: x!.file, ...(x!.project ? { project: x!.project } : {}), event: x!.event, ...(x!.matcher ? { matcher: x!.matcher } : {}), run: x!.run, at: new Date().toISOString() })
      return x!.event
    }
    const p = permissions.findIndex((x) => x.id === id && x.stashable)
    if (p < 0) return null
    const [x] = permissions.splice(p, 1)
    stashed.push({ id, kind: 'permission', source: x!.source as StashedView['source'], file: x!.file, ...(x!.project ? { project: x!.project } : {}), list: x!.list, rule: x!.rule, at: new Date().toISOString() })
    return x!.rule
  }

  /** Puts the stashed entry back in its list; null when it is not stashed. */
  function on(id: string): string | null {
    const i = stashed.findIndex((x) => x.id === id)
    if (i < 0) return null
    const [x] = stashed.splice(i, 1)
    const where = { file: x!.file, ...(x!.project ? { project: x!.project } : {}) }
    if (x!.kind === 'hook') {
      hooks.push({ id, source: x!.source, ...where, event: x!.event || '', ...(x!.matcher ? { matcher: x!.matcher } : {}), run: x!.run || { type: 'command' }, enabled: true, stashable: true, addsToContext: true, plainSecret: false })
      return x!.event || id
    }
    permissions.push({ id, source: x!.source, ...where, list: x!.list || 'allow', rule: x!.rule || '', stashable: true, broad: false })
    return x!.rule || id
  }

  return { view, off, on }
}
