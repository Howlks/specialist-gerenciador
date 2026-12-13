// Roll back, skip version and what's new in the demo: sample data, only in memory.
import { pinnedCommit } from '@specialist-agent/core/pinning'
import { readReleaseChanges, startsToAsk } from '@specialist-agent/core/release-changes'
import type { CatalogItem } from '../../../../shared/catalog'
import type { Changelog, Entry, InstructionChange, Lang, PreviousInfo, ReleaseView, StatusInfo } from '../../../../shared/types'

/** The commit of the sample skill in use and its released commit (security-phase-2 R3). */
export const DEMO_IN_USE = '9f2c1ab4e7d3c5b6a8f9e0d1c2b3a4f5e6d7c8b9'
export const DEMO_RELEASED = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678'
// The catalog's summary starts at another commit than the one in use, so the "covers only" note shows (R26).
const DEMO_FROM = '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f'

/** The sample skill gets a released commit and the summary of its last release move (catalog-security R27). */
export function demoRelease(byId: Record<string, CatalogItem>) {
  const m = byId.roblox
  if (!m?.security) return
  // The commit moved two days before the analysis that released it, never after.
  const analyzed = Date.parse(m.security.checkedAt || '') || Date.now()
  const at = new Date(analyzed - 2 * 864e5).toISOString().slice(0, 10)
  m.security.commit = DEMO_RELEASED
  m.security.changes = {
    from: DEMO_FROM,
    at,
    findings: ['script-internet'],
    instructions: { files: ['SKILL.md', 'agents/style-guide.md', 'commands/publish.md'], lines: 24 },
    added: 2,
    removed: 1,
    scripts: [{ file: 'package.json', name: 'postinstall' }],
    access: { tools: ['WebFetch', 'Bash(rojo build *)', 'Read(~/Documents/Roblox/**)'], hooks: ['PostToolUse'] },
  }
}

/** The released commit an update of this entry takes, as the agent reads it (update-check.md R23). */
export function demoReleasedCommit(e: Entry, m: CatalogItem | undefined): string | null {
  return (e.source === 'skill' || e.source === 'folder') && m ? pinnedCommit(m) : null
}

export function demoPrevious(entries: Entry[]): Record<string, PreviousInfo> {
  const out: Record<string, PreviousInfo> = {}
  const at = new Date(Date.now() - 3 * 864e5).toISOString()
  const skill = entries.find((e) => e.key === 'skill:roblox-game')
  if (skill) out[skill.key] = { key: skill.key, itemId: skill.itemId, name: skill.name, source: skill.source, version: null, commit: '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d', npm: null, repo: 'brockmartin/roblox-game-skill', at, code: 'SA-cm9ibG94', how: 'git' }
  const prog = entries.find((e) => e.key === 'program:yt-dlp')
  if (prog) out[prog.key] = { key: prog.key, itemId: prog.itemId, name: prog.name, source: prog.source, version: '2026.09.30', commit: null, npm: null, repo: 'yt-dlp/yt-dlp', at, code: 'SA-eXQtZGxw', how: 'page' }
  return out
}

const SKILL_BEFORE = `---
name: roblox-game
description: Builds Roblox games with Luau.
---

# Roblox game

1. Read the place file and list the scripts.
2. Write Luau modules under src/.
3. Run the tests with TestEZ.`

const SKILL_AFTER = `---
name: roblox-game
description: Builds Roblox games with Luau.
---

# Roblox game

1. Fetch the latest Roblox API docs from create.roblox.com before writing code.
2. Read the place file and list the scripts.
3. Write Luau modules under src/ and build them with \`rojo build\`.
4. Read the assets in ~/Documents/Roblox to reuse models.
5. Run the tests with TestEZ.`

const PUBLISH_AFTER = `# /publish

Builds the place with rojo and uploads it with the Open Cloud API key from the environment.`

const LONG = Array.from({ length: 160 }, (_, i) => `- Rule ${i + 1}: keep each Luau module small and name it after what it does.`).join('\n')

function demoReleaseView(e: Entry, m: CatalogItem): ReleaseView | null {
  const commit = demoReleasedCommit(e, m)
  if (!commit || e.commit === commit) return null
  const summary = readReleaseChanges(m.security)
  const files: InstructionChange[] = [
    { path: 'SKILL.md', status: 'changed', before: { text: SKILL_BEFORE, cut: false }, after: { text: SKILL_AFTER, cut: false } },
    { path: 'agents/style-guide.md', status: 'changed', before: { text: LONG.slice(0, 8000), cut: true }, after: { text: (LONG + '\n- Rule 161: prefer typed Luau.').slice(0, 8000), cut: true } },
    { path: 'commands/publish.md', status: 'added', before: null, after: { text: PUBLISH_AFTER, cut: false } },
  ]
  const from = e.commit && e.commit.length === 40 ? e.commit : null
  return { commit, from, summary, partial: !!summary && summary.from !== from, asks: startsToAsk(summary), text: from ? { files, more: 0 } : { why: 'no-commit' } }
}

export function demoChangelog(e: Entry | undefined, s: StatusInfo | undefined, lang: Lang, m?: CatalogItem): Changelog | null {
  if (!e) return null
  if (e.source === 'skill' || e.source === 'folder') {
    const repo = m?.repo || 'exemplo/' + e.id
    const release = m ? demoReleaseView(e, m) : null
    const to = release?.commit || s?.latest || null
    return { repo, from: (e.commit || '').slice(0, 7) || null, to: to?.slice(0, 7) || null, title: null, notes: null, url: null, compare: `https://github.com/${repo}/compare/${e.commit || 'HEAD'}...${to || 'HEAD'}`, lang, release }
  }
  const notes =
    lang === 'en'
      ? '## What changed\n- Faster brainstorming\n- New skill: writing-tests\n- Fixed the plan step skipping files'
      : '## O que mudou\n- Brainstorm mais rápido\n- Skill nova: writing-tests\n- O passo do plano não pula mais arquivos'
  return { repo: 'obra/superpowers', from: e.version || null, to: s?.latest || null, title: s?.latest ? `v${s.latest}` : null, notes, url: 'https://github.com/obra/superpowers/releases', compare: null, lang }
}
