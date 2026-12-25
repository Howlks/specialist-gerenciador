// The messages of specialist-context in the agent follow the window that made the call (docs/specs/core/controller-adapters.md R6).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { readConfigJson } from 'specialist-context'
import { inWindowLanguage, resolveLang } from '../../src/agent/lang'
import type { Lang } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

afterEach(() => vi.unstubAllEnvs())

const broken = join(tempFolder('sa-library-language-'), 'settings.json')
writeFileSync(broken, '{ broken')
const message = async () => {
  try {
    readConfigJson(broken)
  } catch (e) {
    return (e as Error).message
  }
  return ''
}

test('a file error comes out in the language of the window, whatever the agent was started with', async () => {
  vi.stubEnv('SPECIALIST_LANG', 'pt')
  let setting: Lang | 'auto' = 'auto'
  const call = inWindowLanguage((_method, _args, _ctx: { browser: Lang }) => message(), (ctx) => resolveLang(setting, ctx.browser))
  const pt = await call('boot', [], { browser: 'pt' })
  const en = await call('boot', [], { browser: 'en' })
  expect(pt).toMatch(/[ãçéíó]/)
  expect(en).not.toBe('')
  expect(en).not.toMatch(/[ãçéíó]/)
  // What a job says after the call stays in that window's language, and the setting wins over the browser.
  expect(await message()).toBe(en)
  setting = 'pt'
  expect(await call('boot', [], { browser: 'en' })).toBe(pt)
})
