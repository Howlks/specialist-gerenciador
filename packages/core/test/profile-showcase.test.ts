// The profile showcase (site/profile-showcase.md): the check of the curated profiles (R2), the browser check (R11),
// the preview and the cost through the library (R13, R14), the command (R12) and the theme link (R19). A small fake
// catalog, so each rule has its own case.
import { describe, expect, it } from 'vitest'
import { decodeProfile, encodeProfile } from '../src/codes.ts'
import {
  PROFILE_TASKS,
  TAKEN_PROFILE_IDS,
  curatedProfileProblems,
  profileImportCommand,
  profilePreview,
  profileTaskOfTheme,
  readCommunityProfiles,
  readCuratedProfiles,
  refusedProfileItems,
} from '../src/profile-showcase.ts'

const item = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: `Name ${id}`, kind: 'skill', i: { t: 'cmd' }, deps: [], ...extra })
const catalog = {
  items: [
    item('web-skill', { tok: 1200, deps: ['base-skill'], security: { level: 'warning', reviewed: { level: 'ok' } } }),
    item('base-skill', { tok: 300, security: { level: 'ok' } }),
    item('no-tok', { security: { level: 'warning' } }),
    item('stashed-skill', { tok: 5000, deps: ['tool-app'], security: { level: 'ok' } }),
    item('tool-app', { kind: 'app', security: { level: 'ok' } }),
    item('adv-mcp', { kind: 'mcp', advanced: 1, tok: 50 }),
    item('risky', { security: { level: 'ok', reviewed: { level: 'risk' } } }),
  ],
  packs: [{ id: 'p', mods: ['web-skill'], theme: 'design' }],
}

const profile = (changes: Record<string, unknown> = {}) => ({
  task: 'web',
  id: 'web-curated',
  name: 'Sites',
  note: 'Para sites.',
  keywords: ['site'],
  categories: ['sites'],
  enabled: ['web-skill', 'adv-mcp'],
  stashed: ['stashed-skill'],
  en: { name: 'Sites', note: 'For websites.' },
  ...changes,
})
const file = (...profiles: unknown[]) => ({ version: 1, profiles })
const problems = (changes: Record<string, unknown>) => curatedProfileProblems(file(profile(changes)), catalog)

describe('community profiles: the check of the site and of the data build (R5, R11)', () => {
  const code = (enabled: string[], stashed: string[] = []) => encodeProfile({ version: 1, id: 'meu', name: 'Meu', note: 'Uma nota.', keywords: [], categories: [], enabled, stashed })
  const entry = (changes: Record<string, unknown> = {}) => ({
    number: 7,
    author: { login: 'ana', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' },
    url: 'https://github.com/o/r/issues/7',
    createdAt: '2026-12-20',
    task: 'web',
    code: code(['web-skill'], ['stashed-skill']),
    worked: { yes: 4, no: 1 },
    ...changes,
  })
  const readAll = (...profiles: unknown[]) => readCommunityProfiles({ version: 1, profiles }, catalog)

  it('a good entry comes with its profile read', () => {
    const [p] = readAll(entry())
    expect(p).toMatchObject({ number: 7, task: 'web', worked: { yes: 4, no: 1 }, author: { login: 'ana' } })
    expect(p!.profile).toMatchObject({ name: 'Meu', enabled: ['web-skill'], stashed: ['stashed-skill'] })
  })
  it('left out: a link outside GitHub, a bad code, an unknown item, a program and an item at risk', () => {
    expect(readAll(entry({ url: 'https://evil.example/7' }), entry({ code: 'SAP-x' }), entry({ code: code(['gone']) }), entry({ code: code(['tool-app']) }), entry({ code: code(['web-skill'], ['risky']) }), null, 'x')).toEqual([])
    for (const bad of [null, [], {}, { profiles: 'no' }]) expect(readCommunityProfiles(bad, catalog)).toEqual([])
  })
  it('an odd task becomes other; an odd login, avatar, date or vote becomes empty or 0', () => {
    expect(readAll(entry({ task: 'cooking', author: { login: '../x', avatar: 'https://evil.example/a.png' }, createdAt: 'today', worked: { yes: -1, no: '3' } }))[0]).toMatchObject({ task: 'other', author: { login: '', avatar: '' }, createdAt: '', worked: { yes: 0, no: 0 } })
  })
})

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
    expect(problems({ name: 'x'.repeat(41) })[0]).toMatch(/not a valid SAP- profile/)
    expect(problems({ enabled: [], stashed: [] })[0]).toMatch(/not a valid SAP- profile/)
    expect(problems({ keywords: ['two words'] })[0]).toMatch(/not a valid SAP- profile/)
  })
  it('a task outside the five, and the English text', () => {
    expect(problems({ task: 'jogos' })).toEqual(['web-curated: task "jogos" is not one of web, video, games, data, writing'])
    expect(problems({ en: { name: '', note: 'x' } })).toEqual(['web-curated: en.name must have 1 to 40 letters'])
    expect(problems({ en: { name: 'x', note: 'y'.repeat(281) } })).toEqual(['web-curated: en.note must have 1 to 280 letters'])
    expect(problems({ en: undefined })).toHaveLength(2)
  })
  it('the id: repeated, a default profile or a reserved word', () => {
    expect(curatedProfileProblems(file(profile(), profile({ task: 'video' })), catalog)).toEqual(['web-curated: the id repeats'])
    for (const id of ['video', 'games', 'data', 'reverse', 'pin', 'fixar', 'export', 'import']) {
      expect(TAKEN_PROFILE_IDS.has(id), id).toBe(true)
      expect(problems({ id }), id).toEqual([`${id}: the id is a default profile's or a reserved word`])
    }
  })
  it('an item outside the catalog (case counts), a program and a risk item; an advanced-use item may go in', () => {
    expect(problems({ stashed: ['gone'] })).toEqual(['web-curated: item "gone" is not in the catalog'])
    expect(problems({ stashed: ['Web-Skill'] })).toContain('web-curated: item "Web-Skill" is not in the catalog')
    expect(problems({ stashed: ['tool-app'] })).toEqual(['web-curated: item "tool-app" is a program (app), which a profile cannot enable or stash'])
    expect(problems({ enabled: ['risky'] })).toEqual(['web-curated: item "risky" has the seal risk'])
    expect(problems({ enabled: ['adv-mcp'] })).toEqual([])
  })
})

describe('curated profiles in the browser (R11, R12)', () => {
  it('keeps only the profiles without a problem, each with its SAP- code (task and English text stay out of the code)', () => {
    const list = readCuratedProfiles(file(profile(), profile({ id: 'bad', stashed: ['gone'] }), profile({ id: 'video-curated', task: 'video' })), catalog)
    expect(list.map((p) => p.id)).toEqual(['web-curated', 'video-curated'])
    const decoded = decodeProfile(list[0]!.code)
    expect(decoded).toEqual({ version: 1, id: 'web-curated', name: 'Sites', note: 'Para sites.', keywords: ['site'], categories: ['sites'], enabled: ['web-skill', 'adv-mcp'], stashed: ['stashed-skill'] })
    expect(list[0]!.en).toEqual({ name: 'Sites', note: 'For websites.' })
    expect(readCuratedProfiles({ version: 2, profiles: [profile()] }, catalog)).toEqual([])
  })
  it('a received profile: the ids profile import would refuse, outside the catalog or a program (R17)', () => {
    expect(refusedProfileItems({ enabled: ['web-skill'], stashed: ['stashed-skill'] }, catalog)).toEqual([])
    expect(refusedProfileItems({ enabled: ['web-skill', 'tool-app'], stashed: ['gone', 'Web-Skill'] }, catalog)).toEqual(['tool-app', 'gone', 'Web-Skill'])
  })
  it('the command is profile import with the code', () => {
    expect(profileImportCommand('SAP-abc')).toBe('npx specialist-agent profile import SAP-abc')
  })
})

describe('preview and cost through the library (R13, R14)', () => {
  it('the seals (the review wins), the advanced-use mark and the dependencies of the enabled ones', () => {
    const p = profilePreview({ enabled: ['web-skill', 'adv-mcp', 'no-tok'], stashed: ['stashed-skill'] }, catalog)
    expect(p.enabled.map((i) => [i.id, i.seal, i.advanced])).toEqual([
      ['web-skill', 'ok', false],
      ['adv-mcp', 'none', true],
      ['no-tok', 'warning', false],
    ])
    expect(p.enabled[0]!.name).toBe('Name web-skill')
    expect(p.dependencies.map((i) => i.id)).toEqual(['base-skill'])
    // A dependency of a stashed item stays on the stashed side.
    expect(p.stashed.map((i) => i.id)).toEqual(['tool-app', 'stashed-skill'])
    expect(p.seals).toEqual({ ok: 4, warning: 1, risk: 0, none: 1 })
  })
  it('the cost adds tok of what stays enabled, each id once; a stashed item weighs nothing; an item without tok is counted', () => {
    const p = profilePreview({ enabled: ['web-skill', 'base-skill', 'adv-mcp', 'no-tok'], stashed: ['stashed-skill'] }, catalog)
    expect(p.cost).toEqual({ tokens: 1550, withoutEstimate: ['no-tok'], estimated: true })
    expect(profilePreview({ enabled: ['no-tok'], stashed: [] }, catalog).cost).toEqual({ tokens: 0, withoutEstimate: ['no-tok'], estimated: false })
  })
  it('an id outside the catalog is missing', () => {
    expect(profilePreview({ enabled: ['web-skill', 'gone'], stashed: [] }, catalog).missing).toEqual(['gone'])
  })
})

describe('"Ache o seu pack" link (R19)', () => {
  it('design, media and games point to web, video and games; the other themes to none', () => {
    expect([profileTaskOfTheme('design'), profileTaskOfTheme('media'), profileTaskOfTheme('games')]).toEqual(['web', 'video', 'games'])
    expect([profileTaskOfTheme('dev'), profileTaskOfTheme(undefined), profileTaskOfTheme('constructor')]).toEqual([null, null, null])
  })
})
