// specialist-agent voltar: mostra para qual versão vai e só pede ao agente depois da confirmação (ou com --sim).
// O agente é falso: nada roda de verdade.
import { describe, expect, it } from 'vitest'
import { acharVolta, voltar } from '../src/commands/voltar.ts'

const SHA = '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d'
const entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab', can: { toggle: true, update: true, remove: true, open: true } }
const boot = { state: { entries: [entry], statuses: {}, scannedAt: null, claudeCli: true, checking: false, lastCheck: null, previous: { [entry.key]: { key: entry.key, itemId: 'roblox', name: 'Roblox', source: 'skill', version: null, commit: SHA, npm: null, repo: 'b/r', at: '2026-11-06T12:00:00Z', code: 'SA-cm9ibG94', how: 'git' } } } }

function agenteFalso() {
  const chamadas: [string, unknown[]][] = []
  const chamar = async (metodo: string, args: unknown[]) => {
    chamadas.push([metodo, args])
    return metodo === 'boot' ? boot : metodo === 'rollback' ? { id: '1', title: 'Voltar Roblox' } : null
  }
  return { chamar, chamadas }
}

const base = (o: Partial<Parameters<typeof voltar>[0]>) => {
  const linhas: string[] = []
  return { linhas, o: { alvo: 'roblox', sim: false, interativo: true, perguntar: async () => 's', dizer: (l = '') => void linhas.push(l), ...o } as Parameters<typeof voltar>[0] }
}

describe('voltar pelo terminal', () => {
  it('acha pelo id do catálogo ou pela chave', () => {
    expect(acharVolta(boot as never, 'roblox')?.entry.key).toBe('skill:roblox-game')
    expect(acharVolta(boot as never, 'skill:roblox-game')?.prev.commit).toBe(SHA)
    expect(acharVolta(boot as never, 'ollama')).toBeNull()
  })

  it('pergunta antes; "não" não chama o agente', async () => {
    const a = agenteFalso()
    const { o, linhas } = base({ chamar: a.chamar, perguntar: async () => 'n' })
    expect(await voltar(o)).toBe(0)
    expect(a.chamadas.map((c) => c[0])).toEqual(['boot'])
    expect(linhas.join('\n')).toContain('9f2c1ab → 4d1e0b7')
    expect(linhas.join('\n')).toContain('SA-cm9ibG94')
  })

  it('sem terminal interativo, só com --sim', async () => {
    const a = agenteFalso()
    expect(await voltar(base({ chamar: a.chamar, interativo: false }).o)).toBe(1)
    expect(a.chamadas.map((c) => c[0])).toEqual(['boot'])
    const b = agenteFalso()
    expect(await voltar(base({ chamar: b.chamar, interativo: false, sim: true }).o)).toBe(0)
    expect(b.chamadas).toEqual([['boot', []], ['rollback', ['skill:roblox-game']]])
  })

  it('sem versão guardada, avisa e não chama nada', async () => {
    const a = agenteFalso()
    expect(await voltar(base({ chamar: a.chamar, alvo: 'ollama', sim: true }).o)).toBe(1)
    expect(a.chamadas.map((c) => c[0])).toEqual(['boot'])
  })
})
