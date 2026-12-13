// profile import --update through cmdProfile (core/shared-profiles.md R12): the downloaded catalog reaches both the
// controller and the preview. getCatalog and the terminal's catalog are fakes, and the controller is the real one over
// a fake home folder: the real ~/.claude and ~/.specialist-agent are never touched and nothing is downloaded.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { join } from 'node:path'
import { normalizeCatalog } from '@specialist-agent/core/catalog'
import { encodeProfile } from '@specialist-agent/core/codes'
import type { Catalog } from '@specialist-agent/core/types'
import { createFakeHome, skill, snapshot, write } from '../../core/test/fake-home.ts'

const state = vi.hoisted(() => ({
  home: '',
  project: '',
  local: null as unknown,
  downloaded: null as unknown,
  /** The catalog each controller was opened with. */
  opened: [] as unknown[],
  downloads: 0,
}))

// The real controller, always over the fake home, with no environment variable of this machine.
vi.mock('@specialist-agent/core/node/context-controller', async (importOriginal) => {
  const real = await importOriginal<typeof import('@specialist-agent/core/node/context-controller')>()
  return {
    ...real,
    createContextController: (options: Parameters<typeof real.createContextController>[0] = {}) => {
      state.opened.push(options.catalog)
      return real.createContextController({ ...options, home: state.home, project: state.project, env: {}, os: 'linux' })
    },
  }
})

// The terminal's catalog is the local copy; --update "downloads" the newer one.
vi.mock('../src/context.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/context.ts')>()
  return {
    ...real,
    loadCliCatalog: () => ({ catalog: state.local }),
    getCatalog: async () => {
      state.downloads++
      return { catalog: state.downloaded }
    },
  }
})

const { cmdProfile } = await import('../src/commands/profile.ts')

const skillItem = (id: string) => ({
  id,
  name: id.toUpperCase(),
  repo: 'dono/' + id,
  kind: 'skill',
  env: ['ccpc'],
  cats: ['video'],
  gh: { stars: 1000 },
  security: { level: 'ok' },
  i: { t: 'cmd', c: [`npx -y skills@1.9.1 add dono/${id} -a claude-code -g -y`] },
})

function fakeCatalog(ids: string[]): Catalog {
  const full = {
    version: 1,
    starThreshold: 500,
    categories: { video: 'Vídeo' },
    kinds: { skill: 'Skill' },
    environments: { ccpc: { name: 'Claude Code no PC', short: 'Code no PC' } },
    prerequisites: { claude: 'Claude Code', node: 'Node.js' },
    items: ids.map(skillItem),
    packs: [],
  }
  return normalizeCatalog(full as unknown as Catalog)
}

const network = vi.fn(async () => {
  throw new Error('no network in this test')
})

let lines: string[] = []
const text = () => lines.join('\n').replace(/[ \n]+/g, ' ')

beforeEach(() => {
  lines = []
  const store = (...a: unknown[]) => void lines.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(store)
  vi.spyOn(console, 'error').mockImplementation(store)
  vi.stubGlobal('fetch', network)
})

afterEach(() => {
  expect(network).not.toHaveBeenCalled()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  network.mockClear()
})

describe('profile import --update', { timeout: 30000 }, () => {
  it('the downloaded catalog reaches the controller and the preview (R12)', async () => {
    const fakeHome = createFakeHome()
    state.home = fakeHome.home
    state.project = fakeHome.projeto
    // fresh-skill is already in Claude Code, but only the newer catalog knows it.
    write(join(fakeHome.home, '.claude', 'skills', 'fresh-skill', 'SKILL.md'), skill('fresh-skill', 'A skill only the newer catalog knows.'))
    const local = fakeCatalog(['remotion-video', 'frontend-ui'])
    const downloaded = fakeCatalog(['remotion-video', 'frontend-ui', 'fresh-skill'])
    state.local = local
    state.downloaded = downloaded
    const before = snapshot(fakeHome.raiz)
    const code = encodeProfile({ versao: 1, id: 'novo', nome: 'Novo', nota: 'Com um item novo', palavras: [], categorias: [], ligados: ['fresh-skill', 'remotion-video'], guardados: ['frontend-ui'] })

    // Without --update: the local copy, which does not know fresh-skill.
    state.opened = []
    expect(await cmdProfile(['import', code], { dryRun: true })).toBe(1)
    expect(state.downloads).toBe(0)
    expect(state.opened).toEqual([local])
    expect(text()).toMatch(/fresh-skill[\s\S]*--update/)

    // With --update: one download, and the same catalog in the controller and in the preview. The controller
    // matches the installed fresh-skill by its catalog id, so the preview has nothing to install.
    lines = []
    state.opened = []
    expect(await cmdProfile(['import', code], { update: true, dryRun: true })).toBe(0)
    expect(state.downloads).toBe(1)
    expect(state.opened).toHaveLength(1)
    expect(state.opened[0]).toBe(downloaded)
    expect(text()).toMatch(/Nada: tudo o que o perfil usa já está instalado/)
    expect(text()).not.toMatch(/Plano de instalação/)
    expect(text()).toMatch(/Simulação: nada mudou/)
    expect(snapshot(fakeHome.raiz)).toEqual(before)
  })
})
