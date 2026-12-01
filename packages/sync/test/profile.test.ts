import { describe, expect, it } from 'vitest'
import {
  withSetup,
  choose,
  chosenIds,
  installedByItem,
  merge,
  sameContent,
  normalizeProfile,
  emptyProfile,
  saveDevice,
  saveWebUpload,
  type Device,
} from '../src/profile.ts'

const t = (s: number) => new Date(Date.UTC(2026, 10, 1, 12, 0, s))
const pc = (id: string, s: number, itemIds: string[]): Device => ({
  id,
  nome: 'PC ' + id,
  so: 'win',
  vistoEm: t(s).toISOString(),
  instalados: Object.fromEntries(itemIds.map((i) => [`skill:${i}`, { chave: `skill:${i}`, nome: i, tipo: 'skill', itemId: i, ativo: true }])),
})

describe('profile', () => {
  it('choices: the last change wins, in both directions', () => {
    const base = emptyProfile(t(0))
    const site = choose(base, ['ollama', 'comfyui'], true, t(1))
    const app = choose(choose(base, ['ollama'], true, t(2)), ['ollama'], false, t(3))
    const a = merge(site, app)
    const b = merge(app, site)
    expect(chosenIds(a)).toEqual(['comfyui'])
    expect(sameContent(a, b)).toBe(true)
    expect(sameContent(merge(a, a), a)).toBe(true)
  })

  it('withSetup marks what left the list', () => {
    const p = withSetup(withSetup(emptyProfile(t(0)), ['a1', 'b2', 'c3'], t(1)), ['b2'], t(2))
    expect(chosenIds(p)).toEqual(['b2'])
    expect(p.escolhas.a1).toEqual({ on: false, em: t(2).toISOString() })
  })

  it('devices: each one keeps the newest snapshot', () => {
    const a = saveDevice(emptyProfile(t(0)), pc('casa1234', 5, ['ollama']), t(5))
    const b = saveDevice(emptyProfile(t(0)), pc('casa1234', 9, ['ollama', 'comfyui']), t(9))
    const c = saveDevice(emptyProfile(t(0)), pc('trab5678', 7, ['ollama']), t(7))
    const merged = merge(merge(a, b), c)
    expect(Object.keys(merged.dispositivos).sort()).toEqual(['casa1234', 'trab5678'])
    expect(Object.keys(merged.dispositivos.casa1234!.instalados)).toHaveLength(2)
    expect(installedByItem(merged).get('ollama')?.map((d) => d.id).sort()).toEqual(['casa1234', 'trab5678'])
  })

  it('normalize discards what does not fit and cleans old marks', () => {
    const p = normalizeProfile(
      {
        atualizadoEm: 'ontem',
        escolhas: { ok1: { on: true, em: t(1).toISOString() }, 'NAO VALE': { on: true, em: t(1).toISOString() }, velho: { on: false, em: '2020-01-01T00:00:00Z' } },
        dispositivos: { x: { so: 'win', vistoEm: t(1).toISOString() }, abcdef12: { so: 'dos', vistoEm: t(1).toISOString() }, casa1234: { so: 'mac', vistoEm: t(1).toISOString(), instalados: { k: { nome: 'n', tipo: 'skill', itemId: 'Ruim!' } } } },
        web: { minha: { on: true, em: t(1).toISOString(), itemId: 'ok1' } },
        idioma: { valor: 'fr', em: t(1).toISOString() },
      },
      t(10),
    )
    expect(Object.keys(p.escolhas)).toEqual(['ok1'])
    expect(Object.keys(p.dispositivos)).toEqual(['casa1234'])
    expect(p.dispositivos.casa1234!.instalados.k!.itemId).toBeUndefined()
    expect(p.web.minha!.itemId).toBe('ok1')
    expect(p.idioma).toBeUndefined()
    expect(normalizeProfile('lixo').escolhas).toEqual({})
  })

  it('web upload records and does not write again for nothing', () => {
    const a = saveWebUpload(emptyProfile(t(0)), 'pdf-tools', { itemId: 'pdf', on: true }, t(1))
    expect(saveWebUpload(a, 'pdf-tools', { itemId: 'pdf', on: true }, t(2))).toBe(a)
    expect(saveWebUpload(a, 'pdf-tools', { itemId: 'pdf', on: false }, t(3)).web['pdf-tools']!.on).toBe(false)
  })
})
