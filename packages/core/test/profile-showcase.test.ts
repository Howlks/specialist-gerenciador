// The profile showcase (planned/profile-showcase.md): the check of the curated profiles (R2), the browser check (R11),
// the preview and the cost through the library (R13, R14), the command (R12) and the theme link (R19). A small fake
// catalog, so each rule has its own case.
import { describe, expect, it } from 'vitest'
import { decodeProfile } from '../src/codes.ts'
import {
  PROFILE_TASKS,
  TAKEN_PROFILE_IDS,
  curatedProfileProblems,
  profileImportCommand,
  profilePreview,
  profileTaskOfTheme,
  readCuratedProfiles,
  refusedProfileItems,
} from '../src/profile-showcase.ts'

const item = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: `Name ${id}`, kind: 'skill', i: { t: 'cmd' }, deps: [], ...extra })
const catalog = {
  items: [
    item('web-skill', { tok: 1200, deps: ['base-skill'], security: { level: 'atencao', reviewed: { level: 'ok' } } }),
    item('base-skill', { tok: 300, security: { level: 'ok' } }),
    item('no-tok', { security: { level: 'atencao' } }),
    item('stashed-skill', { tok: 5000, deps: ['tool-app'], security: { level: 'ok' } }),
    item('tool-app', { kind: 'app', security: { level: 'ok' } }),
    item('adv-mcp', { kind: 'mcp', advanced: 1, tok: 50 }),
    item('risky', { security: { level: 'ok', reviewed: { level: 'risco' } } }),
  ],
  packs: [{ id: 'p', mods: ['web-skill'], theme: 'design' }],
}

const profile = (changes: Record<string, unknown> = {}) => ({
  task: 'web',
  id: 'web-curated',
  nome: 'Sites',
  nota: 'Para sites.',
  palavras: ['site'],
  categorias: ['sites'],
  ligados: ['web-skill', 'adv-mcp'],
  guardados: ['stashed-skill'],
  en: { name: 'Sites', note: 'For websites.' },
  ...changes,
})
const file = (...profiles: unknown[]) => ({ version: 1, profiles })
const problems = (changes: Record<string, unknown>) => curatedProfileProblems(file(profile(changes)), catalog)

describe('curated profiles: the build check (R1, R2)', () => {
  it('a valid file has no problem; the tasks are the five of the showcase', () => {
    expect(curatedProfileProblems(file(profile()), catalog)).toEqual([])
    expect(PROFILE_TASKS).toEqual(['web', 'video', 'games', 'data', 'writing'])
  })
  it('the file must be { version: 1, profiles: [...] }', () => {
    expect(curatedProfileProblems({ versao: 1, perfis: [] }, catalog)).toHaveLength(1)
    expect(curatedProfileProblems({ version: 2, profiles: [] }, catalog)).toHaveLength(1)
    expect(curatedProfileProblems(null, catalog)).toHaveLength(1)
  })
  it('a profile outside the SAP- limits (core/shared-profiles.md R3)', () => {
    expect(problems({ nome: 'x'.repeat(41) })[0]).toMatch(/not a valid SAP- profile/)
    expect(problems({ ligados: [], guardados: [] })[0]).toMatch(/not a valid SAP- profile/)
    expect(problems({ palavras: ['two words'] })[0]).toMatch(/not a valid SAP- profile/)
  })
  it('a task outside the five, and the English text', () => {
    expect(problems({ task: 'jogos' })).toEqual(['web-curated: task "jogos" is not one of web, video, games, data, writing'])
    expect(problems({ en: { name: '', note: 'x' } })).toEqual(['web-curated: en.name must have 1 to 40 letters'])
    expect(problems({ en: { name: 'x', note: 'y'.repeat(281) } })).toEqual(['web-curated: en.note must have 1 to 280 letters'])
    expect(problems({ en: undefined })).toHaveLength(2)
  })
  it('the id: repeated, a default profile, an English alias or a reserved word', () => {
    expect(curatedProfileProblems(file(profile(), profile({ task: 'video' })), catalog)).toEqual(['web-curated: the id repeats'])
    for (const id of ['video', 'jogos', 'games', 'data', 'pin', 'fixar', 'export', 'import']) {
      expect(TAKEN_PROFILE_IDS.has(id), id).toBe(true)
      expect(problems({ id }), id).toEqual([`${id}: the id is a default profile's, an alias or a reserved word`])
    }
  })
  it('an item outside the catalog (case counts), a program and a risco item; an advanced-use item may go in', () => {
    expect(problems({ guardados: ['gone'] })).toEqual(['web-curated: item "gone" is not in the catalog'])
    expect(problems({ guardados: ['Web-Skill'] })).toContain('web-curated: item "Web-Skill" is not in the catalog')
    expect(problems({ guardados: ['tool-app'] })).toEqual(['web-curated: item "tool-app" is a program (app), which a profile cannot enable or stash'])
    expect(problems({ ligados: ['risky'] })).toEqual(['web-curated: item "risky" has the seal risco'])
    expect(problems({ ligados: ['adv-mcp'] })).toEqual([])
  })
})

describe('curated profiles in the browser (R11, R12)', () => {
  it('keeps only the profiles without a problem, each with its SAP- code (task and English text stay out of the code)', () => {
    const list = readCuratedProfiles(file(profile(), profile({ id: 'bad', guardados: ['gone'] }), profile({ id: 'video-curated', task: 'video' })), catalog)
    expect(list.map((p) => p.id)).toEqual(['web-curated', 'video-curated'])
    const decoded = decodeProfile(list[0]!.code)
    expect(decoded).toEqual({ versao: 1, id: 'web-curated', nome: 'Sites', nota: 'Para sites.', palavras: ['site'], categorias: ['sites'], ligados: ['web-skill', 'adv-mcp'], guardados: ['stashed-skill'] })
    expect(list[0]!.en).toEqual({ name: 'Sites', note: 'For websites.' })
    expect(readCuratedProfiles({ version: 2, profiles: [profile()] }, catalog)).toEqual([])
  })
  it('a received profile: the ids profile import would refuse, outside the catalog or a program (R17)', () => {
    expect(refusedProfileItems({ ligados: ['web-skill'], guardados: ['stashed-skill'] }, catalog)).toEqual([])
    expect(refusedProfileItems({ ligados: ['web-skill', 'tool-app'], guardados: ['gone', 'Web-Skill'] }, catalog)).toEqual(['tool-app', 'gone', 'Web-Skill'])
  })
  it('the command is profile import with the code', () => {
    expect(profileImportCommand('SAP-abc')).toBe('npx specialist-agent profile import SAP-abc')
  })
})

describe('preview and cost through the library (R13, R14)', () => {
  it('the seals (the review wins), the advanced-use mark and the dependencies of the enabled ones', () => {
    const p = profilePreview({ ligados: ['web-skill', 'adv-mcp', 'no-tok'], guardados: ['stashed-skill'] }, catalog)
    expect(p.enabled.map((i) => [i.id, i.seal, i.advanced])).toEqual([
      ['web-skill', 'ok', false],
      ['adv-mcp', 'none', true],
      ['no-tok', 'atencao', false],
    ])
    expect(p.enabled[0]!.name).toBe('Name web-skill')
    expect(p.dependencies.map((i) => i.id)).toEqual(['base-skill'])
    // A dependency of a stashed item stays on the stashed side.
    expect(p.stashed.map((i) => i.id)).toEqual(['tool-app', 'stashed-skill'])
    expect(p.seals).toEqual({ ok: 4, atencao: 1, risco: 0, none: 1 })
  })
  it('the cost adds tok of what stays enabled, each id once; a stashed item weighs nothing; an item without tok is counted', () => {
    const p = profilePreview({ ligados: ['web-skill', 'base-skill', 'adv-mcp', 'no-tok'], guardados: ['stashed-skill'] }, catalog)
    expect(p.cost).toEqual({ tokens: 1550, withoutEstimate: ['no-tok'], estimated: true })
    expect(profilePreview({ ligados: ['no-tok'], guardados: [] }, catalog).cost).toEqual({ tokens: 0, withoutEstimate: ['no-tok'], estimated: false })
  })
  it('an id outside the catalog is missing', () => {
    expect(profilePreview({ ligados: ['web-skill', 'gone'], guardados: [] }, catalog).missing).toEqual(['gone'])
  })
})

describe('"Ache o seu pack" link (R19)', () => {
  it('design, midia and jogos point to web, video and games; the other themes to none', () => {
    expect([profileTaskOfTheme('design'), profileTaskOfTheme('midia'), profileTaskOfTheme('jogos')]).toEqual(['web', 'video', 'games'])
    expect([profileTaskOfTheme('dev'), profileTaskOfTheme(undefined), profileTaskOfTheme('constructor')]).toEqual([null, null, null])
  })
})
