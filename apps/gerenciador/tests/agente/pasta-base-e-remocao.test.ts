// Pasta base e remoção de itens (#132).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { criarRpc } from '../../src/agente/rpc'
import { criarSistema } from '../../src/agente/sistema'

/** Caminhos que estão "em outro disco": trocar o nome deles dá EXDEV, como entre dois HDs. */
const outroDisco = vi.hoisted(() => new Set<string>())
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const renameSync: typeof fs.renameSync = (de, para) => {
    if (outroDisco.has(String(de))) throw Object.assign(new Error(`EXDEV: ${de}`), { code: 'EXDEV' })
    return fs.renameSync(de, para)
  }
  return { ...fs, default: { ...fs, renameSync }, renameSync }
})
import { createSettings } from '../../src/agente/store'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-base-'))

describe('pasta base', () => {
  test('trocar a pasta base refaz a lista na hora; outro ajuste não', async () => {
    const settings = createSettings({ settingsFile: join(tmp(), 'app-settings.json') })
    let scans = 0
    const c = { rescan: async () => void scans++, stateForWindow: () => ({}) }
    const ctx = { base: '/antiga', home: '/casa' }
    const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao: { setAuto: () => undefined }, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<any>
    await janela('settings', { theme: 'dark' })
    expect(scans).toBe(0)
    const r = await janela('settings', { base: '/nova' })
    expect(ctx.base).toBe('/nova')
    expect(r.paths.base).toBe('/nova')
    expect(scans).toBe(1)
  })

  test('lixeira própria em outro disco: copia e tira a origem (Linux sem gio e Mac sem acesso à lixeira)', async () => {
    for (const os of ['linux', 'mac'] as const) {
      const casa = tmp()
      const propria = join(tmp(), 'lixeira')
      const alvo = join(tmp(), 'ollama')
      mkdirSync(join(alvo, 'modelos'), { recursive: true })
      writeFileSync(join(alvo, 'modelos', 'm.bin'), 'pesado')
      // Toda troca de nome da própria pasta cruza o disco (EXDEV), como num segundo HD.
      outroDisco.add(alvo)
      const s = criarSistema({ os, env: {}, home: casa, lixeiraPropria: propria, achar: () => null })
      expect(await s.lixeira(alvo)).toBe(true)
      expect(existsSync(alvo)).toBe(false)
      const [guardada] = readdirSync(propria)
      expect(readFileSync(join(propria, guardada!, 'modelos', 'm.bin'), 'utf8')).toBe('pesado')
    }
  })

  test('arquivo de ajustes editado à mão: valor inválido volta ao padrão', () => {
    const arq = join(tmp(), 'app-settings.json')
    writeFileSync(arq, JSON.stringify({ base: 42, notify: 'sim', lang: 'xx', theme: 'dark', autoCheck: false, autoUpdate: 1, lastCheck: { x: 1 }, extra: true }))
    const s = createSettings({ settingsFile: arq })
    expect(s.get()).toEqual({ lang: 'auto', theme: 'dark', base: '', autoCheck: false, notify: true, autoUpdate: false, lastCheck: null })
    // Gravar também só aceita valor válido.
    expect(s.set({ notify: 'não' as never, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })).toMatchObject({ notify: true, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })
  })
})
