// Plano de instalação: casos que o catálogo real não tem, com um catálogo pequeno e inventado.
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { buildPlan } from '../src/plan.ts'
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
