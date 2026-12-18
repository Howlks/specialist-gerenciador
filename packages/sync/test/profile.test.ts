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
  capProfile,
  LIMITS,
  type Device,
} from '../src/profile.ts'

const t = (s: number) => new Date(Date.UTC(2026, 10, 1, 12, 0, s))
const pc = (id: string, s: number, itemIds: string[]): Device => ({
  id,
  name: 'PC ' + id,
  os: 'win',
  seenAt: t(s).toISOString(),
  installed: Object.fromEntries(itemIds.map((i) => [`skill:${i}`, { key: `skill:${i}`, name: i, kind: 'skill', itemId: i, enabled: true }])),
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
    expect(p.choices.a1).toEqual({ on: false, at: t(2).toISOString() })
  })

  it('devices: each one keeps the newest snapshot', () => {
    const a = saveDevice(emptyProfile(t(0)), pc('casa1234', 5, ['ollama']), t(5))
    const b = saveDevice(emptyProfile(t(0)), pc('casa1234', 9, ['ollama', 'comfyui']), t(9))
    const c = saveDevice(emptyProfile(t(0)), pc('trab5678', 7, ['ollama']), t(7))
    const merged = merge(merge(a, b), c)
    expect(Object.keys(merged.devices).sort()).toEqual(['casa1234', 'trab5678'])
    expect(Object.keys(merged.devices.casa1234!.installed)).toHaveLength(2)
    expect(installedByItem(merged).get('ollama')?.map((d) => d.id).sort()).toEqual(['casa1234', 'trab5678'])
  })

  it('normalize discards what does not fit and cleans old marks', () => {
    const p = normalizeProfile(
      {
        updatedAt: 'ontem',
        choices: { ok1: { on: true, at: t(1).toISOString() }, 'NAO VALE': { on: true, at: t(1).toISOString() }, velho: { on: false, at: '2020-01-01T00:00:00Z' } },
        devices: { x: { os: 'win', seenAt: t(1).toISOString() }, abcdef12: { os: 'dos', seenAt: t(1).toISOString() }, casa1234: { os: 'mac', seenAt: t(1).toISOString(), installed: { k: { name: 'n', kind: 'skill', itemId: 'Ruim!' } } } },
        web: { 'skill:minha/minha': { on: true, at: t(1).toISOString(), itemId: 'ok1' }, antiga: { on: true, at: t(1).toISOString() } },
      },
      t(10),
    )
    expect(Object.keys(p.choices)).toEqual(['ok1'])
    expect(Object.keys(p.devices)).toEqual(['casa1234'])
    expect(p.devices.casa1234!.installed.k!.itemId).toBeUndefined()
    expect(p.web['skill:minha/minha']!.itemId).toBe('ok1')
    // an old record, keyed only by the skill name, is dropped
    expect(Object.keys(p.web)).toEqual(['skill:minha/minha'])
    expect(normalizeProfile('lixo').choices).toEqual({})
  })

  it('a profile an older version saved (Portuguese keys) reads as empty and is written back in the new format only', () => {
    const old = {
      versao: 1,
      atualizadoEm: t(1).toISOString(),
      escolhas: { ollama: { on: true, em: t(1).toISOString() } },
      dispositivos: { casa1234: { id: 'casa1234', nome: 'PC', so: 'win', vistoEm: t(1).toISOString(), instalados: {} } },
      web: { 'skill:a/a': { nome: 'a', on: true, em: t(1).toISOString() } },
      idioma: { valor: 'pt', em: t(1).toISOString() },
    }
    const p = normalizeProfile(old, t(10))
    expect(p).toEqual({ ...emptyProfile(t(10)), updatedAt: '1970-01-01T00:00:00.000Z' })
    const written = merge(p, choose(emptyProfile(t(2)), ['comfyui'], true, t(2)))
    expect(Object.keys(written).sort()).toEqual(['choices', 'devices', 'updatedAt', 'version', 'web'])
    expect(chosenIds(written)).toEqual(['comfyui'])
  })

  it('merge keeps the count limits: the newest devices and every enabled choice', () => {
    const many = (prefix: string, base: number) => {
      let p = emptyProfile(t(0))
      for (let i = 0; i < 20; i++) p = saveDevice(p, pc(`${prefix}${String(i).padStart(4, '0')}`, base + i, []), t(base + i))
      return p
    }
    const a = many('casa', 0)
    const b = many('trab', 30)
    const merged = merge(a, b)
    expect(Object.keys(merged.devices)).toHaveLength(24)
    // all 20 of `b` are newer; only the 4 newest of `a` stay
    expect(Object.keys(merged.devices).filter((id) => id.startsWith('casa')).sort()).toEqual(['casa0016', 'casa0017', 'casa0018', 'casa0019'])
    expect(sameContent(merged, merge(b, a))).toBe(true)

    const ids = Array.from({ length: LIMITS.choices + 1 }, (_, i) => `i${i}`)
    const on = choose(emptyProfile(t(0)), ids.slice(0, 2000), true, t(1))
    const marks = withSetup(choose(emptyProfile(t(0)), ids.slice(2000), true, t(1)), [], t(2))
    const both = merge(on, marks)
    expect(Object.keys(both.choices)).toHaveLength(LIMITS.choices)
    expect(chosenIds(both)).toHaveLength(2000)
    expect(sameContent(both, merge(marks, on))).toBe(true)
  })

  it('a local change never goes past the limits either', () => {
    const ids = Array.from({ length: LIMITS.choices + 5 }, (_, i) => `i${i}`)
    const p = choose(emptyProfile(t(0)), ids, true, t(1))
    expect(Object.keys(p.choices)).toHaveLength(LIMITS.choices)
    expect(capProfile(p)).toBe(p)
  })

  it('web upload records and does not write again for nothing', () => {
    const key = 'plugin:pdf@m/pdf-tools'
    const a = saveWebUpload(emptyProfile(t(0)), key, { itemId: 'pdf', on: true }, t(1))
    expect(saveWebUpload(a, key, { itemId: 'pdf', on: true }, t(2))).toBe(a)
    expect(saveWebUpload(a, key, { itemId: 'pdf', on: false }, t(3)).web[key]!.on).toBe(false)
    // the old format, keyed only by the skill name, is not written
    expect(saveWebUpload(a, 'pdf-tools', { itemId: 'pdf', on: true }, t(4))).toBe(a)
  })
})
