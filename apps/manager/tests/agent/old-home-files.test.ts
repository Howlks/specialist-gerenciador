// The home folder files an older version saved, with Portuguese keys (english-names R25): the agent starts cleanly,
// reads none of it and starts empty. No migration. Everything in a temporary folder.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createLocalProfile } from '../../src/agent/account/local'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { readState } from '../../src/agent/state'
import { readStatuses } from '../../src/agent/status'
import { createRegistry, createSettings, DEFAULT_SETTINGS } from '../../src/agent/store'
import { createUsage } from '../../src/agent/usage'
import { tempFolder } from '../temp-folder'

const write = (file: string, data: unknown) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, JSON.stringify(data))
}

/** A home folder with every file as an older version wrote it. */
function oldHome() {
  const home = tempFolder('sa-old-home-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const at = '2026-12-01T10:00:00.000Z'
  write(ctx.agentStateFile, { token: 'a'.repeat(43), geracao: 2, porta: 47821, pid: 1, versao: '3.2.0', iniciadoEm: at })
  write(ctx.registryFile, { versao: 1, items: { ollama: { at, via: 'mark' } } })
  write(ctx.statusFile, { versao: 1, items: { 'skill:a': { status: 'atualizar', latest: '2.0.0' } } })
  write(join(ctx.data, 'versoes-anteriores.json'), { versao: 1, anteriores: { 'skill:a': [{ key: 'skill:a', commit: 'a'.repeat(40) }] }, ignoradas: { 'skill:a': '2.0.0' } })
  write(join(ctx.data, 'web.json'), { versao: 1, itens: { 'skill:a': { key: 'skill:a', name: 'a', itemId: null, files: [], at } } })
  write(ctx.settingsFile, { lang: 'en', placa: { gpu: 'nvidia', vram: 12 } })
  write(ctx.usageFile, { versao: 2, files: { [join(home, 'gone.jsonl')]: { offset: 10, days: { '2026-12-01': { 'skill:a': 3 } } } } })
  write(join(ctx.accountDir, 'perfil.json'), { versao: 1, atualizadoEm: at, escolhas: { ollama: { on: true, em: at } }, dispositivos: {}, web: {} })
  return { home, ctx }
}

describe('home folder files from an older version (english-names R25)', () => {
  test('every store reads them as empty, never throws, and keeps the valid English keys', () => {
    const { ctx } = oldHome()
    // `token` and `pid` kept their names; the rest is left out.
    expect(readState(ctx.agentStateFile)).toEqual({ token: 'a'.repeat(43), pid: 1 })
    expect(createRegistry(ctx).get()).toEqual({ version: 1, items: {} })
    expect(readStatuses(JSON.parse(readFileSync(ctx.statusFile, 'utf8')))).toEqual({})
    expect(createSettings(ctx).get()).toEqual({ ...DEFAULT_SETTINGS, lang: 'en' })
    const usage = createUsage(ctx)
    usage.refresh({ now: Date.parse('2026-12-02T10:00:00Z') })
    expect(usage.totals(30, Date.parse('2026-12-02T10:00:00Z')).count).toEqual({})
    expect(createLocalProfile(ctx.accountDir).read().choices).toEqual({})
  })

  test('a status of the new format is kept; an unknown status value is left out', () => {
    expect(readStatuses({ version: 1, items: { a: { status: 'update', latest: '2.0.0' }, b: { status: 'atualizado' }, c: null } })).toEqual({ a: { status: 'update', latest: '2.0.0' } })
    for (const raw of [null, 'x', [], { version: 1, items: [] }, { version: 2, items: {} }]) expect(readStatuses(raw)).toEqual({})
  })

  test('the controller starts with them: no status, no previous version, no web record', () => {
    const { ctx } = oldHome()
    const here = tempFolder('sa-old-home-threads-')
    const c = createController({ ctx, here, settings: createSettings(ctx), registry: createRegistry(ctx), lang: () => 'pt', version: '0.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('sem rede')), openUrl: () => undefined, trash: async () => false })
    const state = c.stateForWindow()
    expect(state.statuses).toEqual({})
    expect(state.previous).toEqual({})
    expect(c.versions.ignored()).toEqual({})
    expect(c.web.get('skill:a')).toBeNull()
  })
})
