// Plano de instalação no agente: os avisos do núcleo e a atualização de programas.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { buildPlan, hasTorch } from '@specialist-agent/core/plan'
import { loadCatalog } from '../../src/agente/catalog'
import { createEnv } from '../../src/agente/env'
import type { ExecLike } from '../../src/agente/exec'
import { createOps } from '../../src/agente/ops'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, PC } from '../../src/shared/types'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-plano-'))
const ctxFor = (home: string) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))

const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

const nvidia = { os: 'linux', name: 'PC', source: 'teste', brand: 'nvidia', vram: 12, ram: 32 } as unknown as PC

function opsFor() {
  const ctx = ctxFor(tmp())
  return { ctx, ops: createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => true, registry: { unmark() {} } }) }
}

test('atualizar um programa com {TORCH} usa a roda da placa do PC, como o de pasta', () => {
  const { ops } = opsFor()
  const base = cat.itens[0]!
  const m = { ...base, id: 'prog-torch', os: { win: true, mac: true, linux: true }, i: { t: 'repo', url: 'https://github.com/x/y', dir: 'y', all: ['uv pip install torch --torch-backend={TORCH}'] } } as CatalogItem
  const e = { key: 'program:prog-torch', source: 'program', id: 'prog-torch', name: 'Prog', itemId: 'prog-torch' } as Entry
  const cmds = (pc: PC | null) => ops.updateSteps(e, m, { lang: 'pt', pc }).map((s) => s.cmd || '').join('\n')
  expect(cmds(nvidia)).toContain('--torch-backend=cuda')
  expect(cmds(null)).toContain('--torch-backend=cpu')
})

test('o plano entregue à janela leva os avisos do núcleo, com os ids de cada um', () => {
  const { ctx, ops } = opsFor()
  const index = indexCatalog(cat)
  const m = cat.itens.find((x) => x.os.linux && hasTorch(x))!
  const p = ops.installPlan([m.id], cat, index, { lang: 'en', pc: nvidia })
  const nucleo = buildPlan([m.id], cat, index, { os: ctx.os, base: ctx.base, home: ctx.home, pc: nvidia })
  expect(p.warnings).toEqual(nucleo.notices.map((n) => ({ k: n.k, ids: n.items.map((x) => x.m.id) })))
  expect(p.warnings.find((w) => w.k === 'torch')?.ids).toContain(m.id)
})