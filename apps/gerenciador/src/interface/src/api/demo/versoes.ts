// Voltar versão, ignorar versão e novidades na demonstração: dados de exemplo, só na memória.
import type { Changelog, Entry, Lang, PreviousInfo, StatusInfo } from '../../../../shared/types'

export function demoPrevious(entries: Entry[]): Record<string, PreviousInfo> {
  const out: Record<string, PreviousInfo> = {}
  const at = new Date(Date.now() - 3 * 864e5).toISOString()
  const skill = entries.find((e) => e.key === 'skill:roblox-game')
  if (skill) out[skill.key] = { key: skill.key, itemId: skill.itemId, name: skill.name, source: skill.source, version: null, commit: '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d', npm: null, repo: 'brockmartin/roblox-game-skill', at, code: 'SA-cm9ibG94', how: 'git' }
  const prog = entries.find((e) => e.key === 'program:yt-dlp')
  if (prog) out[prog.key] = { key: prog.key, itemId: prog.itemId, name: prog.name, source: prog.source, version: '2026.09.30', commit: null, npm: null, repo: 'yt-dlp/yt-dlp', at, code: 'SA-eXQtZGxw', how: 'pagina' }
  return out
}

export function demoChangelog(e: Entry | undefined, s: StatusInfo | undefined, lang: Lang): Changelog | null {
  if (!e) return null
  if (e.source === 'skill' || e.source === 'folder')
    return { repo: 'exemplo/' + e.id, from: (e.commit || '').slice(0, 7) || null, to: s?.latest || null, title: null, notes: null, url: null, compare: `https://github.com/exemplo/${e.id}/compare/${e.commit || 'HEAD'}...${s?.latest || 'HEAD'}`, lang }
  const notes =
    lang === 'en'
      ? '## What changed\n- Faster brainstorming\n- New skill: writing-tests\n- Fixed the plan step skipping files'
      : '## O que mudou\n- Brainstorm mais rápido\n- Skill nova: writing-tests\n- O passo do plano não pula mais arquivos'
  return { repo: 'obra/superpowers', from: e.version || null, to: s?.latest || null, title: s?.latest ? `v${s.latest}` : null, notes, url: 'https://github.com/obra/superpowers/releases', compare: null, lang }
}
