// Plano de instalação: casos que o catálogo real não tem, com um catálogo pequeno e inventado.
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { buildPlan, itemSteps, planNotices, planWarnings } from '../src/plan.ts'
import type { Catalog } from '../src/types.ts'

const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'

function fakeCatalog(itens: Record<string, unknown>[]): Catalog {
  const base = { versao: 1, limiteEstrelas: 500, categorias: { codigo: 'Código' }, tipos: { app: 'Programa' }, ambientes: { app: { nome: 'Programa no PC', curto: 'Programa' } }, prerequisitos: {} }
  const full = { ...base, itens: itens.map((m) => ({ name: String(m.id).toUpperCase(), repo: 'dono/' + m.id, kind: 'app', env: ['app'], cats: ['codigo'], gh: { estrelas: 1000 }, i: { t: 'info', msg: 'oi' }, ...m })), pacotes: [] }
  return normalizeCatalog(full as unknown as Catalog)
}

it('item pulado por falta de comando não puxa pré-requisito', () => {
  const cat = fakeCatalog([
    { id: 'so-mac', need: ['node', 'ffmpeg'], i: { t: 'one', mac: 'curl -fsSL https://x | sh' } },
    { id: 'todos', need: ['git'], i: { t: 'cmd', c: ['git --version'] } },
  ])
  const plan = buildPlan(['so-mac', 'todos'], cat, indexCatalog(cat), { os: 'win', base: BASE, home: H, join, hasPrereq: () => false, has: (x) => x === 'winget' })
  expect(plan.items.find((it) => it.m.id === 'so-mac')!.status).toBe('skip')
  expect(plan.prereqs.map((p) => p.id)).toEqual(['git'])
  expect(plan.prereqSteps.flatMap((s) => (s.type === 'exec' ? s.args : []))).not.toContain('OpenJS.NodeJS.LTS')
})

it('avisos: risco na análise de segurança, só itens não pulados, PyTorch, veredito none e o limite de estrelas do catálogo', () => {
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
  const por = (k: string) => plan.notices.find((n) => n.k === k)?.items.map((x) => x.m.id)
  expect(por('risco')).toEqual(['arriscado'])
  expect(por('new')).toEqual(['meio-novo'])
  expect(por('torch')).toEqual(['torch'])
  expect(plan.notices.flatMap((n) => n.items.map((x) => x.m.id))).not.toContain('pulado')
  expect(plan.warnings[0]).toBe('A análise de segurança achou risco em: ARRISCADO. Leia os alertas do item antes de instalar.')
  expect(plan.warnings).toContain('Projetos novos, com menos de 200 estrelas: MEIO-NOVO. Confira o código antes de instalar.')
  expect(plan.warnings).toContain('Programas com PyTorch vão usar a versão para placa NVIDIA (cuda).')
  // Sem PC, nenhum veredito. Com PC desconhecido, o programa que pede placa sai em "não sei"; o que não é programa fica fora.
  expect(planNotices(plan.items, cat, index, { pc: null, torch: 'cpu' }).map((n) => n.k)).toEqual(['risco', 'new', 'torch'])
  const vagos = planNotices(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })
  expect(vagos.find((n) => n.k === 'none')?.items.map((x) => x.m.id)).toEqual(['pesado'])
  expect(planWarnings(plan.items, cat, index, { pc: { os: 'win' }, torch: 'cpu' })).toContain('Não sei se rodam no seu PC: PESADO. Veja com: specialist-agent pc')
})
it('o clone de repo e de skilldir diz de que endereço a pasta existente tem de ser para ser reaproveitada', () => {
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