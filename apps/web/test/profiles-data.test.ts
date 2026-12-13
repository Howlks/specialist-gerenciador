// The curated profiles of /profiles (planned/profile-showcase.md R1, R2): the real data/profiles.json passes the build
// check against the real public catalog, and the data build stops on a broken profile. The rule itself has one case
// per error in packages/core/test/profile-showcase.test.ts; here are the ones the spec names, on the real catalog.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeProfile } from '@specialist-agent/core/codes'
import { PROFILE_TASKS, readCuratedProfiles } from '@specialist-agent/core/profile-showcase'
import { generateData, readInputs } from '../../../scripts/data.mjs'
import { checkProfiles } from '../../../scripts/profiles.mjs'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const real = read('data/profiles.json')
const inputs = { catalogo: read('data/catalog.json'), estatisticas: read('data/stats.json'), config: read('data/config.json'), cursos: read('data/courses.json') }
const publicCatalog = generateData(inputs).catalogo
const withFirst = (changes: Record<string, unknown>) => ({ ...real, profiles: [{ ...real.profiles[0], ...changes }, ...real.profiles.slice(1)] })

describe('data/profiles.json (R1, R2)', () => {
  it('the real file passes, with one profile per task and the id <task>-curated', () => {
    expect(checkProfiles(real, publicCatalog)).toEqual([])
    expect(real.profiles.map((p: { task: string }) => p.task)).toEqual([...PROFILE_TASKS])
    expect(real.profiles.map((p: { id: string }) => p.id)).toEqual(PROFILE_TASKS.map((t) => `${t}-curated`))
    const shown = readCuratedProfiles(real, publicCatalog)
    expect(shown).toHaveLength(5)
    for (const p of shown) expect(decodeProfile(p.code)).not.toHaveProperty('error')
  })
  it('readInputs reads it and the data build runs the check after the public catalog', () => {
    expect(readInputs(ROOT).profiles).toEqual(real)
    expect(() => generateData({ ...inputs, profiles: real })).not.toThrow()
    expect(() => generateData({ ...inputs, profiles: withFirst({ id: 'video' }) })).toThrow(/profiles: video: the id is a default profile's/)
  })
  it('a missing item, a program and an item at risco stop the build', () => {
    expect(checkProfiles(withFirst({ guardados: ['nao-existe'] }), publicCatalog)).toEqual(['profiles: web-curated: item "nao-existe" is not in the catalog'])
    expect(checkProfiles(withFirst({ guardados: ['ollama'] }), publicCatalog)).toEqual(['profiles: web-curated: item "ollama" is a program (app), which a profile cannot enable or stash'])
    const atRisk = { ...publicCatalog, items: publicCatalog.items.map((m: { id: string; security?: object }) => (m.id === 'context7' ? { ...m, security: { ...m.security, reviewed: { level: 'risco' } } } : m)) }
    expect(checkProfiles(real, atRisk)).toEqual(['profiles: web-curated: item "context7" has the seal risco', 'profiles: data-curated: item "context7" has the seal risco'])
  })
  it('without the file there is nothing to check', () => {
    expect(checkProfiles(undefined, publicCatalog)).toEqual([])
  })
})
