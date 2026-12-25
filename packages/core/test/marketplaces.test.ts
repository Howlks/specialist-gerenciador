// The marketplaces our installs brought (core/cli-update-and-list.md R11): only one we added, still from the same source and with no
// other plugin of it anywhere, may leave with its last plugin.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { forgetMarketplace, knownMarketplaces, lonelyMarketplace, pluginInstalled, watchMarketplaces } from '../src/node/marketplaces.ts'
import { write } from './fake-home.ts'
import { tempFolder } from './temp-folder.ts'

function setup() {
  const root = tempFolder('sa-marketplaces-')
  const place = { pluginsDir: join(root, 'plugins'), settingsJson: join(root, 'settings.json'), data: join(root, 'data') }
  const known = (repos: Record<string, string>) => write(join(place.pluginsDir, 'known_marketplaces.json'), Object.fromEntries(Object.entries(repos).map(([name, repo]) => [name, { source: { source: 'github', repo } }])))
  const installed = (...ids: string[]) => write(join(place.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: Object.fromEntries(ids.map((id) => [id, [{ scope: 'user' }]])) })
  return { place, known, installed, record: join(place.data, 'marketplaces.json') }
}

describe('marketplaces of our installs', () => {
  it('records only what an install added', () => {
    const { place, known, record } = setup()
    known({ theirs: 'b/theirs' })
    watchMarketplaces(place)()
    expect(existsSync(record)).toBe(false)
    const done = watchMarketplaces(place)
    known({ theirs: 'b/theirs', ours: 'a/ours' })
    done()
    expect(JSON.parse(readFileSync(record, 'utf8'))).toEqual({ version: 1, marketplaces: { ours: 'a/ours' } })
    expect(knownMarketplaces(place)).toEqual({ theirs: 'b/theirs', ours: 'a/ours' })
  })

  it('is lonely only when it is ours, from the same source and nothing else uses it', () => {
    const { place, known, installed } = setup()
    const done = watchMarketplaces(place)
    known({ ours: 'a/ours', theirs: 'b/theirs' })
    write(join(place.data, 'marketplaces.json'), { version: 1, marketplaces: { ours: 'a/ours' } })
    installed('x@ours', 'z@theirs')
    expect(lonelyMarketplace(place, 'x@ours')).toBe('ours')
    expect(lonelyMarketplace(place, 'z@theirs')).toBeNull()
    expect(lonelyMarketplace(place, 'x')).toBeNull()
    expect([pluginInstalled(place, 'x@ours'), pluginInstalled(place, 'y@ours')]).toEqual([true, false])
    installed('x@ours', 'y@ours')
    expect(lonelyMarketplace(place, 'x@ours')).toBeNull()
    installed('x@ours')
    // Named in the settings, even turned off: the person still has it.
    write(place.settingsJson, { enabledPlugins: { 'y@ours': false } })
    expect(lonelyMarketplace(place, 'x@ours')).toBeNull()
    write(place.settingsJson, {})
    // The person put another source under the same name.
    known({ ours: 'c/other' })
    expect(lonelyMarketplace(place, 'x@ours')).toBeNull()
    known({ ours: 'a/ours' })
    forgetMarketplace(place, 'ours')
    expect(lonelyMarketplace(place, 'x@ours')).toBeNull()
    done()
  })

  it('a broken file counts as empty', () => {
    const { place } = setup()
    write(join(place.pluginsDir, 'known_marketplaces.json'), '{')
    write(join(place.data, 'marketplaces.json'), '[]')
    expect([knownMarketplaces(place), lonelyMarketplace(place, 'x@ours')]).toEqual([{}, null])
  })
})
