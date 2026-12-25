// Install plan: cases the real catalog does not have, with a small made-up catalog.
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { buildPlan, itemSteps, planNotices, planWarnings, planWeight } from '../src/plan.ts'
import { installedVersionOf } from '../src/pinning.ts'
import type { Catalog } from '../src/types.ts'

const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'

function fakeCatalog(items: Record<string, unknown>[]): Catalog {
  const base = { version: 1, starThreshold: 500, categories: { codigo: 'Código' }, kinds: { app: 'Programa' }, environments: { app: { name: 'Programa no PC', short: 'Programa' } }, prerequisites: {} }
  const full = { ...base, items: items.map((m) => ({ name: String(m.id).toUpperCase(), repo: 'dono/' + m.id, kind: 'app', env: ['app'], cats: ['code'], gh: { stars: 1000 }, i: { t: 'info', msg: 'oi' }, ...m })), packs: [] }
  return normalizeCatalog(full as unknown as Catalog)
}

it('an item skipped for a missing command does not pull a prerequisite', () => {
  const cat = fakeCatalog([
    { id: 'so-mac', need: ['node', 'ffmpeg'], i: { t: 'one', mac: 'curl -fsSL https://x | sh' } },
    { id: 'todos', need: ['git'], i: { t: 'cmd', c: ['git --version'] } },
  ])
  const plan = buildPlan(['so-mac', 'todos'], cat, indexCatalog(cat), { os: 'win', base: BASE, home: H, join, hasPrereq: () => false, has: (x) => x === 'winget' })
  expect(plan.items.find((it) => it.m.id === 'so-mac')!.status).toBe('skip')
  expect(plan.prereqs.map((p) => p.id)).toEqual(['git'])
  expect(plan.prereqSteps.flatMap((s) => (s.type === 'exec' ? s.args : []))).not.toContain('OpenJS.NodeJS.LTS')
})

it('notices: risk in the security analysis, only items not skipped, PyTorch, verdict none and the catalog star threshold', () => {
  const cat = fakeCatalog([
    { id: 'arriscado', security: { level: 'risk' } },
    { id: 'revisado', security: { level: 'risk', reviewed: { level: 'ok' } } },
    { id: 'pulado', security: { level: 'risk' }, os: { win: 0 }, gh: { stars: 10 } },
    { id: 'meio-novo', gh: { stars: 150 } },
    { id: 'torch', i: { t: 'repo', url: 'https://github.com/dono/torch', dir: 'torch', all: ['uv sync --extra {TORCH}'] } },
    { id: 'pesado', req: { v: 8, r: 8, ram: 16 } },
    { id: 'skill', kind: 'plugin', env: ['ccpc'] },
  ])
  cat.starThreshold = 200
  const index = indexCatalog(cat)
  const ids = cat.items.map((m) => m.id)
  const plan = buildPlan(ids, cat, index, { os: 'win', base: BASE, home: H, join, pc: { os: 'win', brand: 'nvidia', vram: 8, ram: 16 } })
  const idsFor = (k: string) => plan.notices.find((n) => n.k === k)?.items.map((x) => x.m.id)
  expect(idsFor('risk')).toEqual(['arriscado'])
  expect(idsFor('new')).toEqual(['meio-novo'])
  expect(idsFor('torch')).toEqual(['torch'])
  expect(plan.notices.flatMap((n) => n.items.map((x) => x.m.id))).not.toContain('pulado')
  expect(plan.warnings[0]).toBe('A análise de segurança achou risco em: ARRISCADO. Leia os alertas do item antes de instalar.')
  expect(plan.warnings).toContain('Projetos novos, com menos de 200 estrelas: MEIO-NOVO. Confira o código antes de instalar.')
  expect(plan.warnings).toContain('Programas com PyTorch vão usar a versão para placa NVIDIA (cuda).')
  // Without a PC, no verdict. With an unknown PC, the program that asks for a GPU goes to "não sei"; what is not a program stays out.
  expect(planNotices(plan.items, cat, index, { pc: null, torch: 'cpu' }).map((n) => n.k)).toEqual(['risk', 'new', 'torch', 'newest'])
  const unknownPc = planNotices(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })
  expect(unknownPc.find((n) => n.k === 'none')?.items.map((x) => x.m.id)).toEqual(['pesado'])
  expect(planWarnings(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })).toContain('Não sei se rodam no seu PC: PESADO. Veja com: specialist-agent pc')
})
it('a program that updates itself is told with its own note, one warning per item, in both languages', () => {
  const cat = fakeCatalog([
    { id: 'sobe', selfUpdate: 1, note: 'Se atualiza sozinho. O app instala a 1.2.3.', en: { note: 'It updates itself. The app installs 1.2.3.' }, i: { t: 'cmd', c: ['npm install -g sobe@1.2.3'] } },
    { id: 'demora', installNote: 1, note: 'Demora muito no Windows.', en: { note: 'Takes long on Windows.' }, i: { t: 'cmd', c: ['npm install -g demora@1.0.0'] } },
    { id: 'quieto', note: 'Nada a dizer.', i: { t: 'cmd', c: ['npm install -g quieto@1.0.0'] } },
  ])
  const index = indexCatalog(cat)
  const items = cat.items.map((m) => ({ m, status: 'install' as const }))
  expect(planNotices(items, cat, index, { pc: null, torch: 'cpu' }).filter((n) => n.k === 'updates').map((n) => n.items.map((x) => x.m.id))).toEqual([['sobe'], ['demora']])
  expect(planWarnings(items, cat, index, { pc: null, torch: 'cpu' })).toContain('SOBE: Se atualiza sozinho. O app instala a 1.2.3.')
  expect(planWarnings(items, cat, index, { pc: null, torch: 'cpu', lang: 'en' })).toContain('SOBE: It updates itself. The app installs 1.2.3.')
  expect(planWarnings(items, cat, index, { pc: null, torch: 'cpu' })).toContain('DEMORA: Demora muito no Windows.')
  expect(planWarnings(items, cat, index, { pc: null, torch: 'cpu', lang: 'en' })).toContain('DEMORA: Takes long on Windows.')
  expect(planNotices([{ m: cat.items[0]!, status: 'skip' }], cat, index, { pc: null, torch: 'cpu' })).toEqual([])
  expect(installedVersionOf(cat.items[0]!.i, 'sobe')).toBe('1.2.3')
  expect(installedVersionOf(cat.items[0]!.i, 'sob')).toBeNull()
  expect(installedVersionOf({ c: ['npm install -g sobe'] }, 'sobe')).toBeNull()
  expect(installedVersionOf({ c: ['npm install -g @a/b@2.0.0-rc.1'] }, '@a/b')).toBe('2.0.0-rc.1')
})
it('the plan tells what installs the newest version there is: one line for all, and the own note of an item that has one (R15)', () => {
  const commit = 'a'.repeat(40)
  const clone = (id: string) => ({ t: 'repo', url: 'https://github.com/dono/' + id, dir: id, all: ['npm install'] })
  const cat = fakeCatalog([
    { id: 'solto', i: { t: 'cmd', c: ['claude plugin marketplace add dono/solto', 'claude plugin install solto@m'] } },
    { id: 'fixo', i: { t: 'cmd', c: ['npm install -g fixo@1.0.0'] } },
    { id: 'lido', security: { commit }, i: clone('lido') },
    { id: 'naolido', i: clone('naolido') },
    { id: 'conta', unpinnedNote: 1, note: 'Baixa o mais novo no primeiro uso.', en: { note: 'Downloads the newest on first use.' }, i: { t: 'cmd', c: ['npx -y conta@1.0.0'] } },
    { id: 'pagina', i: { t: 'open', win: 'https://x.dev', mac: 'https://x.dev' } },
  ])
  const index = indexCatalog(cat)
  const items = cat.items.map((m) => ({ m, status: 'install' as const }))
  const by = (k: string) => planNotices(items, cat, index, { pc: null, torch: 'cpu' }).filter((n) => n.k === k).map((n) => n.items.map((x) => x.m.id))
  expect(by('newest')).toEqual([['solto', 'naolido']])
  expect(by('updates')).toEqual([['conta']])
  const pt = planWarnings(items, cat, index, { pc: null, torch: 'cpu' })
  expect(pt).toContain('Instalam a versão mais nova que houver na hora, que pode ser mais nova que a analisada: SOLTO, NAOLIDO.')
  expect(pt).toContain('CONTA: Baixa o mais novo no primeiro uso.')
  const en = planWarnings(items, cat, index, { pc: null, torch: 'cpu', lang: 'en' })
  expect(en).toContain('Install the newest version there is at that moment, which can be newer than the one analyzed: SOLTO, NAOLIDO.')
  expect(en).toContain('CONTA: Downloads the newest on first use.')
})
it('the repo and skilldir clone says which address the existing folder must have to be reused', () => {
  const cat = fakeCatalog([
    { id: 'repo', i: { t: 'repo', url: 'https://github.com/dono/repo', dir: 'repo', all: ['npm i'] } },
    { id: 'skill', i: { t: 'skilldir', url: 'https://github.com/dono/skill', dir: 'skill' } },
  ])
  const ctx = { os: 'linux' as const, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), join }
  for (const m of cat.items) {
    const clone = itemSteps(m, ctx).steps[0]!
    expect(clone.type === 'exec' && [clone.unlessExists, clone.cloneOf]).toEqual([m.id === 'repo' ? join(BASE, 'repo') : join(H, '.claude', 'skills', 'skill'), m.i.url])
  }
})
it('a blocked item has no steps, before any other check, in any AI (security-phase-2 R13)', () => {
  const blocked = { reviewed: { blocked: true, note: 'motivo' } }
  const cat = fakeCatalog([
    { id: 'repo', security: blocked, i: { t: 'repo', url: 'https://github.com/dono/repo', dir: 'repo', all: ['npm i'] } },
    { id: 'so-mac', security: blocked, os: { win: 0 } },
    { id: 'skill', kind: 'skill', env: ['ccpc'], security: blocked, i: { t: 'skilldir', url: 'https://github.com/dono/skill', dir: 'skill' } },
  ])
  const ctx = { os: 'win' as const, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), join }
  for (const m of cat.items) expect(itemSteps(m, ctx)).toMatchObject({ status: 'skip', reason: 'bloqueado pela curadoria', steps: [] })
  expect(itemSteps(cat.items[2]!, { ...ctx, ai: 'cursor' })).toMatchObject({ status: 'skip', reason: 'bloqueado pela curadoria', steps: [] })
  expect(itemSteps(cat.items[0]!, { ...ctx, tx: { blocked: 'blocked by curation' } }).reason).toBe('blocked by curation')
  // Not exactly true does not block.
  expect(itemSteps({ ...cat.items[0]!, security: { reviewed: { blocked: 'sim' } } } as never, ctx).status).toBe('install')
})

it('a pack plan with a blocked item skips only that item, and it asks for no prerequisite and gives no notice', () => {
  const cat = fakeCatalog([
    { id: 'livre', need: ['git'], i: { t: 'cmd', c: ['git --version'] } },
    { id: 'barrado', need: ['node'], security: { level: 'risk', reviewed: { blocked: true } }, gh: { stars: 10 }, i: { t: 'cmd', c: ['npx -y foo@1.0.0'] } },
  ])
  cat.packs = [{ id: 'combo', name: 'Combo', mods: ['livre', 'barrado'] } as never]
  const plan = buildPlan(cat.packs[0]!.mods, cat, indexCatalog(cat), { os: 'win', base: BASE, home: H, join, hasPrereq: () => false, has: (x) => x === 'winget' })
  expect(plan.items.map((it) => [it.m.id, it.status, it.steps.length])).toEqual([['livre', 'install', 1], ['barrado', 'skip', 0]])
  expect(plan.items[1]!.reason).toBe('bloqueado pela curadoria')
  expect(plan.prereqs.map((p) => p.id)).toEqual(['git'])
  expect(plan.notices.flatMap((n) => n.items.map((x) => x.m.id))).not.toContain('barrado')
})

it('the weight in the conversation: the estimates of the active items, and how many have none (R28)', () => {
  const cat = fakeCatalog([{ id: 'a', tok: 120 }, { id: 'b', tok: 0 }, { id: 'c' }, { id: 'pulado', tok: 900, os: { win: 0 } }])
  const plan = buildPlan(['a', 'b', 'c', 'pulado'], cat, indexCatalog(cat), { os: 'win', base: BASE, home: H, join })
  expect(planWeight(plan.items)).toEqual({ tokens: 120, unknown: 1 })
  expect(planWeight([])).toEqual({ tokens: 0, unknown: 0 })
})
