// The terminal's `update` with something changing after the yes (cli-update-and-list.md R1, install-update-toggle-remove.md
// R17): the window's own code, in this process and over a fake home. `queued` runs when the job is in the queue, before its turn.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { tempFolder } from './temp-folder'

const during = vi.hoisted(() => ({ question: () => {}, queued: () => {} }))
vi.mock('../src/ui.ts', async (original) => ({ ...(await original<typeof import('../src/ui.ts')>()), ask: async () => (during.question(), 'y') }))
vi.mock('@specialist-agent/manager/agent/jobs', async (original) => {
  const real = await original<typeof import('@specialist-agent/manager/agent/jobs')>()
  return {
    ...real,
    createJobs: (o: Parameters<typeof real.createJobs>[0]) => {
      const jobs = real.createJobs(o)
      return { ...jobs, add: (j: Parameters<typeof jobs.add>[0]) => { const made = jobs.add(j); during.queued(); return made } }
    },
  }
})

const home = tempFolder('sa-update-question-')
// Before the imports: the terminal reads where its folder is when it loads. Git reaches nothing outside this computer.
for (const name of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) vi.stubEnv(name, home)
for (const name of ['CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'COPILOT_HOME', 'GEMINI_CLI_HOME', 'OPENCODE_CONFIG_DIR', 'XDG_CONFIG_HOME']) vi.stubEnv(name, '')
vi.stubEnv('SA_NO_NET', '1')
vi.stubEnv('SA_LANG', 'en')
vi.stubEnv('GIT_ALLOW_PROTOCOL', 'file')
const { cmdUpdate } = await import('../src/commands/update.ts')
const { loadCliCatalog } = await import('../src/context.ts')

const REPO = loadCliCatalog().catalog.items.find((m) => m.id === 'roblox')!.repo
const dir = join(home, '.claude', 'skills', 'roblox-game')
const policy = join(home, '.specialist-agent', 'policy.json')
const put = (file: string, text: string) => (mkdirSync(dirname(file), { recursive: true }), writeFileSync(file, text))
const place = (text: string) => {
  put(join(dir, 'SKILL.md'), `---\nname: roblox-game\ndescription: ${text}\n---\n`)
  put(join(dir, '.git', 'HEAD'), `${'a'.repeat(40)}\n`)
  put(join(dir, '.git', 'config'), `[remote "origin"]\n\turl = https://github.com/${REPO}.git\n`)
}
const replace = () => (renameSync(dir, tempFolder('sa-moved-') + '/skill'), place('another'))
const forbid = () => put(policy, JSON.stringify({ version: 1, forbidden: { items: ['roblox'] } }))

let shown: string[] = []
beforeEach(() => {
  rmSync(dir, { recursive: true, force: true })
  rmSync(policy, { force: true })
  place('seen')
  during.question = during.queued = () => {}
  shown = []
  for (const to of ['log', 'error'] as const) vi.spyOn(console, to).mockImplementation((...a) => void shown.push(a.join(' ')))
})
afterAll(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test.each([
  ['question', 'another folder takes the place of the skill', replace, 'is not the same on the disk any more'],
  ['question', 'the policy starts to refuse it', forbid, 'The policy does not allow'],
  ['queued', 'another folder takes the place of the skill', replace, 'is not the same on the disk any more'],
  ['queued', 'the policy starts to refuse it', forbid, 'The policy does not allow'],
] as const)('%s: when %s, nothing runs and the terminal says why', async (when, _what, change, why) => {
  during[when] = change
  expect(await cmdUpdate(['roblox'], {})).toBe(1)
  const text = shown.join(' ').replace(/\s+/g, ' ')
  expect(text).toContain('Will be updated')
  expect(text).toContain(why)
  expect(readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim()).toBe('a'.repeat(40))
  expect(text).not.toMatch(/not a git repository|transport .* not allowed/)
}, 60_000)
