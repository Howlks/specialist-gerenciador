// The one link between what is on the computer and the catalog (core/team-policy.md R19), over the controller's items:
// a stashed or listed thing is found by the same names the manager's list uses, on a fake home.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { createContextController } from '../src/node/context-controller.ts'
import type { Catalog } from '../src/types.ts'

const homes: string[] = []
afterEach(() => {
  for (const h of homes.splice(0)) rmSync(h, { recursive: true, force: true })
})

const cmd = (id: string, repo: string, c: string[]) => ({ id, name: id, kind: 'skill', repo, deps: [], i: { t: 'cmd', c } })
const catalog = {
  items: [
    cmd('captions-pack', 'one/captions', ['npx skills add one/captions --skill auto-captions -g']),
    cmd('cloned', 'two/cloned', ['git clone https://github.com/two/cloned']),
    cmd('database', 'three/db', ['claude mcp add --scope user pg-tools -- npx -y pg-tools']),
    cmd('twin-a', 'four/twins', ['npx skills add four/twins --skill twin']),
    cmd('twin-b', 'four/twins', ['npx skills add four/twins --skill twin']),
  ],
  packs: [],
  categories: [],
} as unknown as Catalog

function computer(from: Catalog = catalog, servers: object = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sa-links-'))
  homes.push(root)
  const home = join(root, 'home')
  const put = (file: string, text: string) => {
    const path = join(home, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  }
  for (const name of ['auto-captions', 'my-clone', 'twin', 'own']) put(`.claude/skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: A skill.\n---\n\nText.\n`)
  put('.claude/skills/my-clone/.git/config', '[remote "origin"]\n\turl = https://github.com/Two/Cloned.git\n')
  put('.claude/skills/my-clone/.git/HEAD', 'ref: refs/heads/main\n')
  put('.claude.json', JSON.stringify({ mcpServers: { 'pg-tools': { command: 'npx', args: ['-y', 'pg-tools'] }, ...servers } }))
  mkdirSync(join(root, 'project'), { recursive: true })
  return createContextController({ home, project: join(root, 'project'), env: {}, os: 'linux', catalog: from })
}

test('an item is linked by its --skill folder, its clone address or its connector name; two answers link to none', () => {
  const byName = Object.fromEntries(computer().items('claude').map((i) => [i.name, i.catalogId ?? null]))
  expect(byName).toMatchObject({ 'auto-captions': 'captions-pack', 'my-clone': 'cloned', 'pg-tools': 'database', twin: null, own: null })
})

test('a stashed item keeps its link', () => {
  const ctl = computer()
  ctl.store(['auto-captions', 'my-clone', 'pg-tools'], { ai: 'claude' })
  const stored = ctl.items('claude').filter((i) => i.inLibrary)
  expect(Object.fromEntries(stored.map((i) => [i.name, i.catalogId]))).toEqual({ 'auto-captions': 'captions-pack', 'my-clone': 'cloned', 'pg-tools': 'database' })
})
test('what only a newer app installs keeps its link, and a connector that runs it under another name says so (catalog-validate-download.md R26)', () => {
  // As `setNewerAside` leaves an item this version never knew: a type with no command to run, and the lines that recognize it.
  const aside = (id: string) => ({ ...catalog.items.find((m) => m.id === id)!, newer: true as const })
  const inert = (id: string) => ({ ...aside(id), i: { ...aside(id).i, t: 'info' as const, msg: '' } })
  const newer = { ...catalog, items: catalog.items.filter((m) => m.id !== 'database' && m.id !== 'captions-pack'), newer: [inert('database'), inert('captions-pack')] } as Catalog
  const ctl = computer(newer, { mine: { command: 'npx', args: ['-y', 'pg-tools'] } })
  const items = Object.fromEntries(ctl.items('claude').map((i) => [i.name, i]))
  expect([items['auto-captions']!.catalogId, items['pg-tools']!.catalogId]).toEqual(['captions-pack', 'database'])
  expect([items.mine!.catalogId ?? null, (items.mine as { runs?: string[] }).runs]).toEqual([null, ['database']])
})
