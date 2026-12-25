// Two Claude Code connectors or skills with the same name, one of them turned off (claude-connectors.md R1 to R4, install-update-toggle-remove.md R10):
// no stored configuration is ever replaced or lost, and each row of Installed acts on its own. Through the real controller and rpc.
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { readRemovals } from '@specialist-agent/core/node/removals'
import { installedMap } from '../../src/agent/account/snapshot'
import type { Entry } from '../../src/shared/types'
import { type Config, claudeHome as setup, conn, json, put } from '../claude-home'

// What happens around the write of ~/.claude.json: `before` runs between the store and it, `after` right after it.
const edit: { before?: () => void; after?: () => void } = {}
vi.mock('../../src/agent/files', async (original) => {
  const files = await original<typeof import('../../src/agent/files')>()
  return { ...files, editConfig: (...args: Parameters<typeof files.editConfig>) => (edit.before?.(), files.editConfig(...args), edit.after?.()) }
})

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => {
  delete edit.before
  delete edit.after
  vi.unstubAllEnvs()
})

const [A, B, C] = [conn('first'), conn('second'), conn('third')]
const STORED = 'mcp:docs@~/.specialist-agent/disabled/mcp.json#'
const shown = (list: Entry[]) => list.map((e) => [e.key.replace(/#[0-9a-f]{12}$/, '#'), e.enabled, e.description])
const rowOf = (list: Entry[], x: Config) => list.find((e) => e.description === x.url)!

describe.each([true, false])('with the claude command: %s', (command) => {
  test('turning off a second and a third one with the same name keeps every configuration, and the one clicked comes back whole', async () => {
    const s = setup({ command })
    // Fields the claude command does not know, and drops, come back too.
    const all = [A, { ...B, extra: { kept: true }, disabled: false }, C]
    for (const x of all) {
      s.live({ docs: x })
      await s.entries()
      expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
      expect(s.live()).toEqual({})
    }
    expect(all.map(s.kept)).toEqual([1, 1, 1])
    const list = await s.entries()
    expect(shown(list)).toEqual(all.map((x) => [STORED, false, x.url]))
    expect(new Set(list.map((e) => e.key)).size).toBe(3)
    expect((await s.act('toggle', rowOf(list, B).key, true)).ok).toBe(true)
    expect(s.live()).toEqual({ docs: all[1] })
    expect(all.map(s.kept)).toEqual([1, 1, 1])
    const after = await s.entries()
    expect(shown(after)).toEqual([['mcp:docs', true, B.url], [STORED, false, A.url], [STORED, false, C.url]])
    // The keys of the others did not change, and the one that came back is still itself.
    for (const x of [A, C]) expect(rowOf(after, x).key).toBe(rowOf(list, x).key)
    expect(rowOf(after, B).mark).toBe(rowOf(list, B).mark)
  })

  test('the key of a connector that left never passes to another: the action is refused, and nothing changes', async () => {
    const s = setup({ command })
    put(s.ctx.disabledMcp, { docs: A })
    s.live({ docs: B })
    const [live, a] = await s.entries()
    expect((await s.act('toggle', live!.key, false)).ok).toBe(true)
    const off = await s.entries()
    expect(shown(off)).toEqual([[STORED, false, A.url], [STORED, false, B.url]])
    // The old key of B, now of nobody.
    for (const [method, ...rest] of [['remove'], ['toggle', true], ['toggle', false]] as const) expect(await s.call(method, [live!.key, ...rest])).toBeNull()
    expect((await s.act('toggle', rowOf(off, B).key, true)).ok).toBe(true)
    expect(s.live()).toEqual({ docs: B })
    // The key of a stored one that was removed is of nobody too, even when another takes its place in the file.
    await s.entries()
    expect((await s.act('remove', a!.key)).ok).toBe(true)
    await s.entries()
    expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: B })
    await s.entries()
    expect(await s.call('remove', [a!.key])).toBeNull()
  })

  test('the same configuration turned off again is stored once', async () => {
    const s = setup({ command })
    put(s.ctx.disabledMcp, { docs: A })
    // Another order of the keys is still the same configuration.
    s.live({ docs: Object.fromEntries(Object.entries(A).reverse()) })
    await s.entries()
    expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
  })

  test('turning on is refused while another with the name is on, in both languages', async () => {
    for (const [lang, text] of [['en', 'A connector named docs is already on.'], ['pt', 'Já existe um conector ligado com o nome docs.']] as const) {
      const s = setup({ command, lang })
      put(s.ctx.disabledMcp, { docs: A })
      s.live({ docs: B })
      const list = await s.entries()
      expect(shown(list)).toEqual([['mcp:docs', true, B.url], [STORED, false, A.url]])
      const r = await s.act('toggle', list[1]!.key, true)
      expect(r.ok).toBe(false)
      expect(r.log).toContain(text)
      expect(s.calls).toEqual([])
      expect(s.live()).toEqual({ docs: B })
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
    }
  })

  test('removing acts on the row that was clicked, the others stay, and each one leaves a copy and comes back to where it was', async () => {
    for (const [lang, text] of [['en', 'cancel the key at its service'], ['pt', 'cancele a chave no serviço dela']] as const) {
      const s = setup({ command, lang })
      put(s.ctx.disabledMcp, { docs: A, 'docs-same-name-aaaaaaaa': B })
      s.live({ docs: C })
      const list = await s.entries()
      const r = await s.act('remove', rowOf(list, B).key)
      expect([r.ok, r.log.includes(text), r.log.includes('~/.claude.json.sa-bak')]).toEqual([true, true, true])
      expect([A, B, C].map(s.kept)).toEqual([1, 0, 1])
      expect(s.calls).toEqual([])
      expect((await s.act('remove', 'mcp:docs')).ok).toBe(true)
      expect(s.live()).toEqual({})
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
      expect((await s.act('remove', rowOf(list, A).key)).ok).toBe(true)
      expect(json(s.ctx.disabledMcp)).toEqual({})
      expect(s.inTrash().map((x) => x.url).sort()).toEqual([A, B, C].map((x) => x.url))
      // Each record says the very place, so remove --undo never puts one in the place of another.
      expect(readRemovals(s.home).flatMap((b) => b.items).map((x) => [x.name, x.kind === 'connector' && 'key' in x.lever ? x.lever.key : null])).toEqual([['docs', ['docs']], ['docs', ['mcpServers', 'docs']], ['docs', ['docs-same-name-aaaaaaaa']]])
    }
  })

  test('a connector that another program changed after the list was read is neither turned off nor removed', async () => {
    const s = setup({ command })
    s.live({ docs: B })
    const [e] = await s.entries()
    s.live({ docs: C })
    for (const r of [await s.act('toggle', e!.key, false), await (s.live({ docs: B }), s.entries()).then(() => (s.live({ docs: C }), s.act('remove', e!.key)))]) {
      expect(r.ok).toBe(false)
      expect(r.log).toContain('docs changed in Claude Code since the last read')
    }
    expect(s.live()).toEqual({ docs: C })
    expect(s.inTrash()).toEqual([])
  })

  test('a window older than the list of the agent: the row that was clicked goes with its mark, and the connector that has the key now stays', async () => {
    const s = setup({ command })
    put(s.ctx.disabledMcp, { docs: A })
    s.live({ docs: B })
    const shownB = (await s.entries())[0]!
    s.live({ docs: C })
    const now = (await s.entries())[0]!
    expect([now.key, now.mark === shownB.mark]).toEqual([shownB.key, false])
    expect(await s.call('remove', [shownB.key, null, shownB.mark])).toBeNull()
    expect(await s.call('toggle', [shownB.key, false, null, shownB.mark])).toBeNull()
    expect(s.live()).toEqual({ docs: C })
    expect((await s.act('toggle', now.key, false, null, now.mark)).ok).toBe(true)
    expect(Object.values(json(s.ctx.disabledMcp))).toEqual([A, C])
  })

  test('odd names come back whole and go off again, and the one beside them stays', async () => {
    // JSON.parse makes `__proto__` a name like any other; an assignment does not.
    const servers = (name: string, x: Config) => JSON.parse(`{${JSON.stringify(name)}:${JSON.stringify(x)}}`) as Record<string, Config>
    for (const name of ['__proto__', 'constructor', 'a#b @c', 'á/é']) {
      const s = setup({ command })
      put(s.ctx.disabledMcp, servers(name, B))
      s.live({ docs: A })
      const off = rowOf(await s.entries(), B)
      expect((await s.act('toggle', off.key, true)).ok).toBe(true)
      expect(Object.entries(s.live())).toEqual([['docs', A], [name, B]])
      expect(json(s.ctx.disabledMcp)).toEqual({})
      expect((await s.direct.setMcp('docs', false)).ok).toBe(true)
      expect(Object.entries(s.live())).toEqual([[name, B]])
      expect((await s.direct.setMcp(name, false)).ok).toBe(true)
      expect(Object.entries(json(s.ctx.disabledMcp))).toEqual([['docs', A], [name, B]])
    }
  })
  test('a damaged configuration is not written to Claude Code, and nothing changes', async () => {
    for (const [lang, text] of [['en', 'The configuration of docs is damaged'], ['pt', 'A configuração de docs está danificada']] as const) {
      const s = setup({ command, lang })
      put(s.ctx.disabledMcp, { docs: 'text' })
      s.live({})
      const [off] = await s.entries()
      const r = await s.act('toggle', off!.key, true)
      expect([r.ok, r.log.includes(text)]).toEqual([false, true])
      expect(s.live()).toEqual({})
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: 'text' })
    }
  })

  test('two changes at once: each waits for the other, and nothing is lost', async () => {
    const s = setup({ command })
    s.live({ docs: A, other: B })
    const r = await Promise.all([s.direct.setMcp('docs', false), s.direct.setMcp('other', false), s.direct.setMcp('docs', true), s.direct.setMcp('docs', true)])
    expect(r.map((x) => x.ok)).toEqual([true, true, true, false])
    expect(s.live()).toEqual({ docs: A })
    expect(json(s.ctx.disabledMcp)).toEqual({ other: B })
  })
})

describe('a failure between the store and the file', () => {
  test('the store is written before the connector leaves, and a write that fails undoes only its own copy', async () => {
    const s = setup()
    put(s.ctx.disabledMcp, { docs: A, other: C })
    s.live({ docs: B })
    let seen: unknown[] = []
    edit.before = () => {
      seen = Object.values(json(s.ctx.disabledMcp))
      throw new Error('disk full')
    }
    await expect(s.direct.setMcp('docs', false)).rejects.toThrow('disk full')
    expect(seen).toEqual([A, C, B])
    expect(s.live()).toEqual({ docs: B })
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A, other: C })
    // The one after it still runs.
    delete edit.before
    expect((await s.direct.setMcp('docs', false)).ok).toBe(true)
  })

  test('a file changed or made unreadable midway: nothing of the other program is lost, and the stored copy stays', async () => {
    for (const [now, left] of [[{ docs: C }, { docs: C }], [{}, {}], ['{ broken', null]] as const) {
      const s = setup()
      s.live({ docs: B })
      edit.before = () => (typeof now === 'string' ? writeFileSync(s.ctx.claudeJson, now) : void s.live({ ...now }))
      expect((await s.direct.setMcp('docs', false)).ok).toBe(false)
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: B })
      if (left) expect(s.live()).toEqual(left)
      else expect(readFileSync(s.ctx.claudeJson, 'utf8')).toBe(now)
    }
  })

  test('turning on: the stored one stays when the write fails, or when another took the name midway', async () => {
    const s = setup()
    put(s.ctx.disabledMcp, { docs: A })
    s.live({})
    edit.before = () => {
      throw new Error('disk full')
    }
    await expect(s.direct.setMcp('docs', true)).rejects.toThrow('disk full')
    edit.before = () => void s.live({ docs: B })
    expect((await s.direct.setMcp('docs', true)).why).toBe('taken')
    expect(s.live()).toEqual({ docs: B })
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
  })

  test('turning on: the stored one stays when the write says it worked and the connector is not in the file', async () => {
    for (const [lang, text] of [['en', 'did not stay in ~/.claude.json'], ['pt', 'não ficou no ~/.claude.json']] as const) {
      const s = setup({ lang })
      put(s.ctx.disabledMcp, { docs: A })
      s.live({})
      const [off] = await s.entries()
      edit.after = () => void s.live({})
      const r = await s.act('toggle', off!.key, true)
      expect([r.ok, r.log.includes(text)]).toEqual([false, true])
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
      delete edit.after
    }
  })

  test('removing: a command that fails, or that says it worked with the connector still on, is not "done"', async () => {
    const s = setup()
    s.live({ docs: B })
    for (const [answer, text] of [[{ ok: false, code: 1, out: '', err: 'error' }, ''], [{ ok: true, code: 0, out: 'removed', err: '' }, 'docs is still on in Claude Code']] as const) {
      s.hook.before = () => answer
      await s.entries()
      const r = await s.act('remove', 'mcp:docs')
      expect(r.ok).toBe(false)
      expect(r.log).toContain(text)
      expect(s.live()).toEqual({ docs: B })
      expect(s.inTrash()).toEqual([])
    }
    // It left, and then the command broke: the copy stays.
    s.hook.before = () => {
      s.live({})
      return { ok: false, code: 1, out: '', err: 'killed' }
    }
    await s.entries()
    expect((await s.act('remove', 'mcp:docs')).ok).toBe(false)
    expect(s.inTrash()).toEqual([B])
  })
})

test('an older version and this one share the store without losing anything', async () => {
  const s = setup()
  // Written by an older version.
  put(s.ctx.disabledMcp, { docs: A, plain: C })
  expect(shown(await s.entries())).toEqual([[STORED, false, A.url], ['mcp:plain@~/.specialist-agent/disabled/mcp.json#', false, C.url]])
  s.live({ docs: B })
  await s.entries()
  expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
  // 3.66.0 shows every key as a connector and turns it on with that name, so each one must be a name Claude Code accepts.
  const store = json(s.ctx.disabledMcp)
  expect(Object.values(store)).toEqual([A, C, B])
  for (const name of Object.keys(store)) expect(name).toMatch(/^[\w-]+$/)
  // It writes the whole object back without the one it turned on.
  delete store.docs
  put(s.ctx.disabledMcp, store)
  s.live({ docs: A })
  const list = await s.entries()
  expect(shown(list)).toEqual([['mcp:docs', true, A.url], ['mcp:plain@~/.specialist-agent/disabled/mcp.json#', false, C.url], [STORED, false, B.url]])
  // The Google profile keeps one of each name, with the key it always had.
  expect(Object.values(installedMap(list)).map((i) => [i.key, i.enabled])).toEqual([['mcp:docs', true], ['mcp:plain', false]])
  if (process.platform !== 'win32') {
    expect((await s.direct.setMcp('docs', false)).ok).toBe(true)
    expect(statSync(s.ctx.disabledMcp).mode & 0o777).toBe(0o600)
  }
})

test('a skill turned off and another put there with its name: two rows, and each acts on its own folder', async () => {
  for (const [lang, text] of [['en', 'There is already another skill docs in'], ['pt', 'Já existe outra skill docs em']] as const) {
    const s = setup({ lang })
    const [on, off] = [join(s.ctx.skillsDir, 'docs'), join(s.ctx.disabledSkills, 'docs')]
    put(join(off, 'SKILL.md'), '---\nname: docs\ndescription: kept\n---\n')
    const [alone] = await s.entries('skill')
    put(join(on, 'SKILL.md'), '---\nname: docs\ndescription: live\n---\n')
    const key = 'skill:docs@~/.specialist-agent/disabled/skills/docs'
    const list = await s.entries('skill')
    expect(shown(list)).toEqual([['skill:docs', true, 'live'], [key, false, 'kept']])
    // The mark goes with the folder: the details that were open follow it to its new key.
    expect(list.map((e) => e.mark === alone!.mark)).toEqual([false, true])
    // Neither side goes over the other.
    for (const r of [await s.act('toggle', 'skill:docs', false), await s.act('toggle', key, true)]) {
      expect(r.ok).toBe(false)
      expect(r.log).toContain(text)
    }
    expect([on, off].map((d) => readFileSync(join(d, 'SKILL.md'), 'utf8').includes(d === on ? 'live' : 'kept'))).toEqual([true, true])
    expect((await s.act('remove', key)).ok).toBe(true)
    expect(s.trashed).toEqual([off])
  }
})
