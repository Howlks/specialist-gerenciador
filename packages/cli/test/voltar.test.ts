// specialist-agent voltar: shows which version it goes to and opens the manager at the confirmation (nothing runs without the click
// in the window). The agent and the window are fake: nothing really runs.
import { describe, expect, it } from 'vitest'
import { acharVolta, voltar } from '../src/commands/voltar.ts'

const SHA = '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d'
const entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab', can: { toggle: true, update: true, remove: true, open: true } }
const boot = { state: { entries: [entry], statuses: {}, scannedAt: null, claudeCli: true, checking: false, lastCheck: null, previous: { [entry.key]: { key: entry.key, itemId: 'roblox', name: 'Roblox', source: 'skill', version: null, commit: SHA, npm: null, repo: 'b/r', at: '2026-11-06T12:00:00Z', code: 'SA-cm9ibG94', how: 'git' } } } }

function falsos() {
  const chamadas: string[] = []
  const abertos: string[] = []
  return {
    chamadas,
    abertos,
    chamar: async (metodo: string) => (chamadas.push(metodo), metodo === 'boot' ? boot : null),
    abrir: async (ir: string) => (abertos.push(ir), 0),
  }
}

describe('voltar pelo terminal', () => {
  it('acha pelo id do catálogo ou pela chave', () => {
    expect(acharVolta(boot as never, 'roblox')?.entry.key).toBe('skill:roblox-game')
    expect(acharVolta(boot as never, 'skill:roblox-game')?.prev.commit).toBe(SHA)
    expect(acharVolta(boot as never, 'ollama')).toBeNull()
  })

  it('mostra a versão e o código do plano, e abre a confirmação no gerenciador sem pedir a mudança ao agente', async () => {
    const f = falsos()
    const linhas: string[] = []
    expect(await voltar({ alvo: 'roblox', chamar: f.chamar, abrir: f.abrir, dizer: (l = '') => void linhas.push(l) })).toBe(0)
    expect(f.chamadas).toEqual(['boot'])
    expect(f.abertos).toEqual(['/?voltar=skill%3Aroblox-game'])
    expect(linhas.join('\n')).toContain('9f2c1ab → 4d1e0b7')
    expect(linhas.join('\n')).toContain('SA-cm9ibG94')
  })

  it('sem versão guardada, avisa e não abre nada', async () => {
    const f = falsos()
    expect(await voltar({ alvo: 'ollama', chamar: f.chamar, abrir: f.abrir, dizer: () => undefined })).toBe(1)
    expect(f.abertos).toEqual([])
  })
})
