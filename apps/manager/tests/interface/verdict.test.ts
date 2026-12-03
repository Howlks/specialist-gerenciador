// The window's verdict is the core's: the same kind for every catalog item and PC, and a text in the window's language.
import { describe, expect, test } from 'vitest'
import { verdict as coreVerdict } from '@specialist-agent/core/hardware'
import catalogJson from '@repo/catalog/catalog.json'
import type { Catalog, CatalogItem } from '../../src/shared/catalog'
import type { PC } from '../../src/shared/types'
import { translator } from '../../src/interface/src/i18n'
import { verdict, verdictText } from '../../src/interface/src/lib/verdict'

const catalog = catalogJson as unknown as Catalog
const byId: Record<string, CatalogItem> = Object.fromEntries(catalog.itens.map((m) => [m.id, m]))
const pt = translator('pt').t
const en = translator('en').t

const pc = (over: Partial<PC>): PC => ({ os: 'linux', name: '', source: 'teste', brand: 'nvidia', vram: 8, ram: 16, ...over })
const PCS: (PC | null)[] = [
  null,
  pc({ brand: '', vram: null }),
  pc({ brand: 'nvidia', vram: 4, ram: 8 }),
  pc({ brand: 'nvidia', vram: 8, ram: 16 }),
  pc({ brand: 'nvidia', vram: 12, ram: 8 }),
  pc({ brand: 'nvidia', vram: 24, ram: 64, os: 'win' }),
  pc({ brand: 'amd', vram: 16, ram: 32 }),
  pc({ brand: 'intel', vram: 0, ram: 8, os: 'win' }),
  pc({ brand: 'none', vram: 0, ram: 16 }),
  pc({ brand: 'apple', vram: null, ram: null, os: 'mac' }),
  pc({ brand: 'apple', vram: null, ram: 8, os: 'mac' }),
  pc({ brand: 'apple', vram: null, ram: 64, os: 'mac' }),
]

/** Fake items that reach every path of the core's rule. */
const item = (id: string, req: CatalogItem['req'], over: Partial<CatalogItem> = {}): CatalogItem =>
  ({ id, name: id, env: ['app'], os: { win: 1, mac: 1, linux: 1 }, req, ...over }) as unknown as CatalogItem
const FAKES = [
  item('qualquer', {}),
  item('addon', {}, { env: ['ccpc'] }),
  item('so-win', { v: 4 }, { os: { win: 1 } as CatalogItem['os'] }),
  item('nvidia', { v: 6, r: 12, ram: 32, gpu: 'nvidia' }),
  item('nv-mac', { v: 6, r: 12, ram: 32, gpu: 'nv+apple' }),
  item('qualquer-placa', { v: 4, r: 8, ram: 16, gpu: 'any' }),
  item('cpu', { v: 4, r: 8, gpu: 'nvidia', cpu: true }),
  item('cpu-rapido', { v: 4, r: 8, gpu: 'nvidia', cpu: true, cpuFast: true }),
  item('sem-v', { r: 8, gpu: 'any' }),
]

describe('the window verdict follows the core (my-pc.md R14, discover-screen.md R11)', () => {
  test('every catalog item and fake item gives the core kind on every PC, with a text the window knows', () => {
    const all = { ...byId, ...Object.fromEntries(FAKES.map((m) => [m.id, m])) }
    const items = [...catalog.itens, ...FAKES]
    const titles = new Set<string>()
    for (const p of PCS)
      for (const m of items) {
        const core = coreVerdict(m, p, all)
        titles.add(core.t)
        const own = verdict(m, p, all, pt)
        expect(own.k, `${m.id} on ${JSON.stringify(p)}`).toBe(core.k)
        expect(verdictText(core.t, (m.req?.from && all[m.req.from]?.req) || m.req || {}, pt), `core title "${core.t}"`).not.toBeNull()
      }
    // The matrix reaches every reason of the core: a new reason there shows up here first.
    expect(titles.size).toBeGreaterThanOrEqual(13)
  })

  test('a Mac with an Apple chip and no RAM gives none and asks for the memory, as in the core (core R11)', () => {
    const m = item('pesado', { v: 6, r: 12, ram: 32, gpu: 'nv+apple' })
    const mac = pc({ brand: 'apple', vram: null, ram: null, os: 'mac' })
    expect(coreVerdict(m, mac, {}).k).toBe('none')
    expect(verdict(m, mac, {}, pt)).toEqual({ k: 'none', t: 'Informe a memória do Mac' })
    expect(verdict(m, mac, {}, en)).toEqual({ k: 'none', t: "Enter your Mac's memory" })
    // With the RAM, the shared memory decides.
    expect(verdict(m, { ...mac, ram: 64 }, {}, pt).k).toBe('ok')
  })

  test('an item with req.from takes the base item verdict and points to it, for "Depende do" (core R9)', () => {
    const base = item('base', { v: 8, r: 12, ram: 16, gpu: 'nvidia' })
    const child = item('filho', { from: 'base' }, { env: ['app'] })
    const ids = { base, filho: child }
    const small = pc({ brand: 'nvidia', vram: 4, ram: 16 })
    const v = verdict(child, small, ids, pt)
    expect(v).toEqual({ k: 'no', t: 'Pede pelo menos 8 GB de placa de vídeo', from: base })
    expect(coreVerdict(child, small, ids).d.startsWith('Depende do base.')).toBe(true)
    expect(pt('v.from', 'base')).toBe('Depende do base.')
    expect(en('v.from', 'base')).toBe('Depends on base.')
    // Without the base item in the catalog, the item is judged by itself.
    expect(verdict(child, small, {}, pt).from).toBeUndefined()
  })

  test('a title the window does not know falls back to the kind label, never to Portuguese in English', () => {
    expect(verdictText('Um texto novo do core', {}, en)).toBeNull()
    expect(verdictText('Sem versão para Linux', {}, en)).toBe('No version for your system')
  })
})
