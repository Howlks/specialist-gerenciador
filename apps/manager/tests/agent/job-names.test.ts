// The title and the steps of a job name the item in the language of the window (install-update-toggle-remove.md).
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { createRpc } from '../../src/agent/rpc'
import { entryName } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const byId = {
  emil: { id: 'emil', name: 'Skills do Emil', en: { name: "Emil's skills" } },
  plain: { id: 'plain', name: 'Superpowers' },
}
const entry = (name: string, itemId: string | null): Entry => ({ key: 'skill:x', source: 'skill', id: 'x', itemId, kind: 'skill', name, enabled: true, can: { toggle: true, update: true, remove: true, open: true } })

test('the catalog name is translated, with what comes after it kept', () => {
  expect(entryName(entry('Skills do Emil', 'emil'), byId, 'en')).toBe("Emil's skills")
  expect(entryName(entry('Skills do Emil · animations', 'emil'), byId, 'en')).toBe("Emil's skills · animations")
  expect(entryName(entry('Skills do Emil', 'emil'), byId, 'pt')).toBe('Skills do Emil')
})

test('a name that is not the one of the catalog stays as it is', () => {
  expect(entryName(entry('emil-design-eng', 'emil'), byId, 'en')).toBe('emil-design-eng')
  expect(entryName(entry('Skills do Emiliano', 'emil'), byId, 'en')).toBe('Skills do Emiliano')
  expect(entryName(entry('Superpowers', 'plain'), byId, 'en')).toBe('Superpowers')
  expect(entryName(entry('mine', null), byId, 'en')).toBe('mine')
})

test.each([
  ['en', "Emil's skills"],
  ['pt', 'Skills do Emil'],
])('update, turn off and remove in %s', async (lang, name) => {
  const home = tempFolder('sa-job-names-')
  const e = entry('Skills do Emil', 'emil')
  const steps = (x: Entry) => [{ k: 'header', key: x.key, label: x.name }]
  const c = {
    index: { byId }, installedIndex: { byId },
    catalog: { items: [], packs: [] },
    hw: null,
    entryByKey: () => e,
    entries: [e],
    isPrivateEntry: () => false,
    statusInfo: () => null,
    ops: { updateSteps: steps, toggleSteps: steps, removeSteps: steps },
    versions: { beforeUpdate: async () => '', previous: () => null, unsaved: () => null },
    jobs: { add: (j: object) => j },
  }
  const ctx = { os: 'win', home, claudeDir: join(home, '.claude'), dataDir: join(home, 'data'), base: join(home, 'base'), env: {} }
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const call = (method: string, args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true } as never) as Promise<{ title: string; steps: { label: string }[] }>
  for (const job of [await call('update', [[e.key]]), await call('toggle', [e.key, false]), await call('remove', [e.key])]) {
    expect(job.title).toContain(name)
    expect(job.steps[0]!.label).toBe(name)
  }
  // The entry the window lists keeps the name the scan gave it.
  expect(e.name).toBe('Skills do Emil')
})
