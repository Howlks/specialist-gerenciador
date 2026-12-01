// A fake home folder with Claude Code, Cursor and Codex, for the controller tests.
// Nothing here touches the real ~/.claude, ~/.cursor or ~/.codex.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

export function write(file: string, text: string | object): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text, null, 2))
}

export const skill = (name: string, description: string, extra = '') => `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n\nInstruções de ${name}.\n`

/** All the files (relative path -> content), to prove nothing disappeared. */
export function snapshot(root: string, ignore: (rel: string) => boolean = () => false): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n)
      const rel = relative(root, p).replace(/\\/g, '/')
      if (ignore(rel)) continue
      if (statSync(p).isDirectory()) walk(p)
      else out[rel] = readFileSync(p, 'utf8')
    }
  }
  walk(root)
  return out
}

export function createFakeHome() {
  const raiz = mkdtempSync(join(tmpdir(), 'sa-controlador-'))
  const home = join(raiz, 'home')
  const projeto = join(raiz, 'projeto')
  const cache = join(home, 'plugcache')

  // Claude Code
  write(join(home, '.claude', 'skills', 'remotion-video', 'SKILL.md'), skill('remotion-video', 'Create videos with Remotion and React: animation, rendering and captions.'))
  write(join(home, '.claude', 'skills', 'remotion-video', 'rules', 'timing.md'), 'Use frames, not seconds.')
  write(join(home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), skill('frontend-ui', 'Build web pages and UI components with React and Tailwind.'))
  write(join(home, '.claude', 'skills', 'sql-helper', 'SKILL.md'), skill('sql-helper', 'Write SQL queries for Postgres databases and data analysis.'))
  write(join(home, '.claude', 'skills', 'manual-only', 'SKILL.md'), skill('manual-only', 'Only when the user types /manual-only.', 'disable-model-invocation: true\n'))
  write(join(home, '.claude', 'skills', 'caveman', 'SKILL.md'), skill('caveman', 'Terse answers that save tokens.'))
  write(join(home, '.claude', 'agents', 'game-designer.md'), '---\nname: game-designer\ndescription: Designs Godot game levels and mechanics.\ntools: Read, Write\n---\n\nYou design games.\n')
  write(join(home, '.claude', 'commands', 'deploy.md'), '---\ndescription: Deploy the app to production\n---\n\nRun the deploy.\n')
  write(join(home, '.claude', 'CLAUDE.md'), '# Regras\n\nResponda em português.\n')
  write(join(home, '.claude', 'settings.json'), { enabledPlugins: { 'vid@mkt': true, 'hooky@mkt': true }, theme: 'dark' })
  write(join(home, '.claude', 'plugins', 'installed_plugins.json'), {
    version: 2,
    plugins: {
      'vid@mkt': [{ scope: 'user', installPath: join(cache, 'vid'), version: '1.0.0' }],
      'hooky@mkt': [{ scope: 'user', installPath: join(cache, 'hooky'), version: '2.0.0' }],
    },
  })
  write(join(cache, 'vid', '.claude-plugin', 'plugin.json'), { name: 'vid', description: 'Video tools' })
  write(join(cache, 'vid', 'skills', 'subtitles', 'SKILL.md'), skill('subtitles', 'Add subtitles and captions to video files with ffmpeg.'))
  write(join(cache, 'vid', 'agents', 'editor.md'), '---\nname: editor\ndescription: Edits video timelines.\n---\n\nEdit.\n')
  write(join(cache, 'hooky', '.claude-plugin', 'plugin.json'), { name: 'hooky', description: 'Lint on save' })
  write(join(cache, 'hooky', 'hooks', 'hooks.json'), { hooks: {} })
  write(join(cache, 'hooky', 'skills', 'lint', 'SKILL.md'), skill('lint', 'Lint TypeScript code.'))
  write(join(home, '.claude.json'), {
    numStartups: 3,
    mcpServers: {
      playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] },
      postgres: { type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'] },
    },
    projects: { [projeto.replace(/\\/g, '/')]: { mcpServers: { local1: { command: 'node', args: ['x.js'] } } } },
  })

  // Cursor
  write(join(home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } })
  write(join(home, '.cursor', 'skills', 'cursor-web', 'SKILL.md'), skill('cursor-web', 'Tailwind landing pages.'))

  // Codex
  write(
    join(home, '.codex', 'config.toml'),
    [
      'model = "gpt-5"',
      '',
      '# conectores',
      '[mcp_servers.blender]',
      'command = "uvx"',
      'args = ["blender-mcp"]',
      '',
      '[mcp_servers.parado]',
      'command = "npx"',
      'args = ["parado"]',
      'enabled = false',
      '',
      '[[skills.config]]',
      'name = "skill-desligada"',
      'enabled = false',
      '',
    ].join('\n'),
  )
  write(join(home, '.codex', 'AGENTS.md'), '# Codex\n\nSempre rode os testes.\n')
  write(join(home, '.agents', 'skills', 'codex-data', 'SKILL.md'), skill('codex-data', 'Pandas and CSV data analysis.'))
  write(join(home, '.agents', 'skills', 'skill-desligada', 'SKILL.md'), skill('skill-desligada', 'Never loaded.'))

  // Open project
  write(join(projeto, '.claude', 'skills', 'proj-skill', 'SKILL.md'), skill('proj-skill', 'Project helper.'))
  write(join(projeto, '.cursor', 'rules', 'sempre.mdc'), '---\ndescription: Estilo\nalwaysApply: true\n---\n\n' + 'Use TypeScript estrito. '.repeat(20))
  write(join(projeto, '.cursor', 'rules', 'pela-ia.mdc'), '---\ndescription: Regras de banco de dados\nalwaysApply: false\n---\n\nUse migrations.\n')
  write(join(projeto, '.cursor', 'rules', 'por-arquivo.mdc'), '---\nglobs: "*.tsx"\nalwaysApply: false\n---\n\nUse componentes.\n')
  write(join(projeto, 'AGENTS.md'), '# Projeto\n\nRode npm test.\n')
  write(join(projeto, '.mcp.json'), { mcpServers: { compartilhado: { command: 'npx', args: ['shared'] } } })

  return { raiz, home, projeto, cache, env: {} as Record<string, string | undefined> }
}
