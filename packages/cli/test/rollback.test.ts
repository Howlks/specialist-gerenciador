// specialist-agent rollback: shows which version it goes to and opens the manager at the confirmation (nothing runs without the click
// in the window). The agent and the window are fake: nothing really runs.
import { describe, expect, it } from 'vitest'
import { isRollbackKey } from '@specialist-agent/manager/shared/rollback-key'
import { findRollback, rollback } from '../src/commands/rollback.ts'

const SHA = '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d'
const entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab', can: { toggle: true, update: true, remove: true, open: true } }
const boot = { state: { entries: [entry], statuses: {}, scannedAt: null, claudeCli: true, checking: false, lastCheck: null, previous: { [entry.key]: { key: entry.key, itemId: 'roblox', name: 'Roblox', source: 'skill', version: null, commit: SHA, npm: null, repo: 'b/r', at: '2026-11-06T12:00:00Z', code: 'SA-cm9ibG94', how: 'git' } } } }

function fakes() {
  const chamadas: string[] = []
  const abertos: string[] = []
  return {
    chamadas,
    abertos,
    chamar: async (method: string) => (chamadas.push(method), method === 'boot' ? boot : null),
    abrir: async (goTo: string) => (abertos.push(goTo), 0),
  }
}

describe('roll back from the terminal', () => {
  it('finds by the catalog id or by the key', () => {
    expect(findRollback(boot as never, 'roblox')?.entry.key).toBe('skill:roblox-game')
    expect(findRollback(boot as never, 'skill:roblox-game')?.prev.commit).toBe(SHA)
    expect(findRollback(boot as never, 'ollama')).toBeNull()
  })

  it('shows the version and the plan code, and opens the confirmation in the manager without asking the agent for the change', async () => {
    const f = fakes()
    const lines: string[] = []
    expect(await rollback({ alvo: 'roblox', chamar: f.chamar, abrir: f.abrir, dizer: (l = '') => void lines.push(l) })).toBe(0)
    expect(f.chamadas).toEqual(['boot'])
    expect(f.abertos).toEqual(['/?voltar=skill%3Aroblox-game'])
    expect(lines.join('\n')).toContain('9f2c1ab → 4d1e0b7')
    expect(lines.join('\n')).toContain('SA-cm9ibG94')
  })

  it('a key with a space or an accent opens the confirmation; one the window would refuse fails here and opens nothing (R14)', async () => {
    const withKey = (key: string) => {
      const e = { ...entry, key, id: key.slice(6) }
      const prev = { ...boot.state.previous[entry.key], key }
      return { state: { ...boot.state, entries: [e], previous: { [key]: prev } } }
    }
    const run = async (key: string) => {
      const opened: string[] = []
      const lines: string[] = []
      const code = await rollback({ alvo: key, chamar: async () => withKey(key), abrir: async (goTo) => (opened.push(goTo), 0), dizer: (l = '') => void lines.push(l) })
      return { code, opened, lines }
    }
    const ok = await run('skill:Minha Skill de ação')
    expect(ok.code).toBe(0)
    expect(ok.opened).toEqual(['/?voltar=' + encodeURIComponent('skill:Minha Skill de ação')])
    expect(isRollbackKey(decodeURIComponent(ok.opened[0]!.slice('/?voltar='.length)))).toBe(true)
    const bad = await run('skill:a' + String.fromCharCode(27) + '[31mb')
    expect(bad.code).toBe(1)
    expect(bad.opened).toEqual([])
    // The key comes out escaped: the control character does not reach the terminal.
    expect(bad.lines.join('\n')).toContain(JSON.stringify('skill:a' + String.fromCharCode(27) + '[31mb'))
    expect(bad.lines.join('\n')).not.toContain(String.fromCharCode(27))
  })

  it('with no stored version, warns and opens nothing', async () => {
    const f = fakes()
    expect(await rollback({ alvo: 'ollama', chamar: f.chamar, abrir: f.abrir, dizer: () => undefined })).toBe(1)
    expect(f.abertos).toEqual([])
  })
})
