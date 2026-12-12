// Install plan: cases the real catalog does not have, with a small made-up catalog.
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { buildPlan, itemSteps, planNotices, planWarnings } from '../src/plan.ts'
import type { Catalog } from '../src/types.ts'

const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'

function fakeCatalog(items: Record<string, unknown>[]): Catalog {
  const base = { versao: 1, limiteEstrelas: 500, categorias: { codigo: 'Código' }, tipos: { app: 'Programa' }, ambientes: { app: { nome: 'Programa no PC', curto: 'Programa' } }, prerequisitos: {} }
  const full = { ...base, itens: items.map((m) => ({ name: String(m.id).toUpperCase(), repo: 'dono/' + m.id, kind: 'app', env: ['app'], cats: ['codigo'], gh: { estrelas: 1000 }, i: { t: 'info', msg: 'oi' }, ...m })), pacotes: [] }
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
    { id: 'arriscado', seg: { nivel: 'risco' } },
    { id: 'revisado', seg: { nivel: 'risco', revisado: { nivel: 'ok' } } },
    { id: 'pulado', seg: { nivel: 'risco' }, os: { win: 0 }, gh: { estrelas: 10 } },
    { id: 'meio-novo', gh: { estrelas: 150 } },
    { id: 'torch', i: { t: 'repo', url: 'https://github.com/dono/torch', dir: 'torch', all: ['uv sync --extra {TORCH}'] } },
    { id: 'pesado', req: { v: 8, r: 8, ram: 16 } },
    { id: 'skill', kind: 'plugin', env: ['ccpc'] },
  ])
  cat.limiteEstrelas = 200
  const index = indexCatalog(cat)
  const ids = cat.itens.map((m) => m.id)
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
  expect(planNotices(plan.items, cat, index, { pc: null, torch: 'cpu' }).map((n) => n.k)).toEqual(['risk', 'new', 'torch'])
  const unknownPc = planNotices(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })
  expect(unknownPc.find((n) => n.k === 'none')?.items.map((x) => x.m.id)).toEqual(['pesado'])
  expect(planWarnings(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })).toContain('Não sei se rodam no seu PC: PESADO. Veja com: specialist-agent pc')
})
it('the repo and skilldir clone says which address the existing folder must have to be reused', () => {
  const cat = fakeCatalog([
    { id: 'repo', i: { t: 'repo', url: 'https://github.com/dono/repo', dir: 'repo', all: ['npm i'] } },
    { id: 'skill', i: { t: 'skilldir', url: 'https://github.com/dono/skill', dir: 'skill' } },
  ])
  const ctx = { os: 'linux' as const, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), join }
  for (const m of cat.itens) {
    const clone = itemSteps(m, ctx).steps[0]!
    expect(clone.type === 'exec' && [clone.unlessExists, clone.cloneOf]).toEqual([m.id === 'repo' ? join(BASE, 'repo') : join(H, '.claude', 'skills', 'skill'), m.i.url])
  }
})
it('a blocked item has no steps, before any other check, in any AI (security-phase-2 R13)', () => {
  const blocked = { revisado: { bloqueado: true, nota: 'motivo' } }
  const cat = fakeCatalog([
    { id: 'repo', seg: blocked, i: { t: 'repo', url: 'https://github.com/dono/repo', dir: 'repo', all: ['npm i'] } },
    { id: 'so-mac', seg: blocked, os: { win: 0 } },
    { id: 'skill', kind: 'skill', env: ['ccpc'], seg: blocked, i: { t: 'skilldir', url: 'https://github.com/dono/skill', dir: 'skill' } },
  ])
  const ctx = { os: 'win' as const, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), join }
  for (const m of cat.itens) expect(itemSteps(m, ctx)).toMatchObject({ status: 'skip', reason: 'bloqueado pela curadoria', steps: [] })
  expect(itemSteps(cat.itens[2]!, { ...ctx, ai: 'cursor' })).toMatchObject({ status: 'skip', reason: 'bloqueado pela curadoria', steps: [] })
  expect(itemSteps(cat.itens[0]!, { ...ctx, tx: { blocked: 'blocked by curation' } }).reason).toBe('blocked by curation')
  // Not exactly true does not block.
  expect(itemSteps({ ...cat.itens[0]!, seg: { revisado: { bloqueado: 'sim' } } } as never, ctx).status).toBe('install')
})

it('a pack plan with a blocked item skips only that item, and it asks for no prerequisite and gives no notice', () => {
  const cat = fakeCatalog([
    { id: 'livre', need: ['git'], i: { t: 'cmd', c: ['git --version'] } },
    { id: 'barrado', need: ['node'], seg: { nivel: 'risco', revisado: { bloqueado: true } }, gh: { estrelas: 10 }, i: { t: 'cmd', c: ['npx -y foo@1.0.0'] } },
  ])
  cat.pacotes = [{ id: 'combo', name: 'Combo', mods: ['livre', 'barrado'] } as never]
  const plan = buildPlan(cat.pacotes[0]!.mods, cat, indexCatalog(cat), { os: 'win', base: BASE, home: H, join, hasPrereq: () => false, has: (x) => x === 'winget' })
  expect(plan.items.map((it) => [it.m.id, it.status, it.steps.length])).toEqual([['livre', 'install', 1], ['barrado', 'skip', 0]])
  expect(plan.items[1]!.reason).toBe('bloqueado pela curadoria')
  expect(plan.prereqs.map((p) => p.id)).toEqual(['git'])
  expect(plan.notices.flatMap((n) => n.items.map((x) => x.m.id))).not.toContain('barrado')
})
