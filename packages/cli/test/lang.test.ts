import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkFlags, parseArgs } from '../src/args.ts'
import { langOf, takeLang } from '../src/lang.ts'
import { overwriteAnswer } from '../src/commands/pro.ts'
import { isYes } from '../src/ui.ts'

const world = (locale: string, timeZone = 'Europe/London') => () => ({ locale, timeZone })

describe('the language of the terminal', () => {
  it('follows SA_LANG, then the locale variables, then the system, then a Brazilian time zone', () => {
    expect(langOf({ SA_LANG: 'en', LANG: 'pt_BR.UTF-8' })).toBe('en')
    expect(langOf({ SA_LANG: 'pt', LC_ALL: 'en_US.UTF-8' })).toBe('pt')
    expect(langOf({ LC_ALL: 'pt_BR.UTF-8', LANG: 'en_US.UTF-8' })).toBe('pt')
    expect(langOf({ LC_ALL: 'en_US.UTF-8', LANG: 'pt_BR.UTF-8' })).toBe('en')
    expect(langOf({ LC_MESSAGES: 'pt_BR.UTF-8', LANG: 'en_US.UTF-8' })).toBe('pt')
    expect(langOf({ LANG: 'de_DE.UTF-8' }, world('pt-BR'))).toBe('en')
    expect(langOf({}, world('pt-BR'))).toBe('pt')
    expect(langOf({}, world('en-US'))).toBe('en')
    expect(langOf({}, world('en-US', 'America/Sao_Paulo'))).toBe('pt')
    expect(langOf({}, () => { throw new Error('no Intl') })).toBe('en')
  })

  it('--lang pt|en leaves the arguments, anywhere before --', () => {
    expect(takeLang(['catalog', '--lang', 'en', 'ollama'])).toEqual({ lang: 'en', rest: ['catalog', 'ollama'] })
    expect(takeLang(['--lang=PT', 'pc'])).toEqual({ lang: 'pt', rest: ['pc'] })
    expect(takeLang(['catalog', '--', '--lang', 'en'])).toEqual({ lang: null, rest: ['catalog', '--', '--lang', 'en'] })
    expect(takeLang(['pc', '--lang', 'fr'])).toEqual({ lang: null, rest: ['pc', '--lang', 'fr'] })
  })

  it('another value of --lang is a usage error, on any command', () => {
    expect(() => parseArgs(['pc', '--lang', 'fr'])).toThrow(/--lang/)
    expect(() => parseArgs(['pc', '--lang'])).toThrow(/--lang/)
    expect(() => checkFlags('link', { lang: 'en' })).not.toThrow()
  })

  it('a confirmation accepts yes in both languages', () => {
    for (const a of ['s', 'S', 'sim', 'y', 'YES']) expect(isYes(a)).toBe(true)
    for (const a of ['', 'n', 'no', 'não', 'ok']) expect(isYes(a)).toBe(false)
  })
})

describe('the answer about a file that already exists', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('takes the letters of each language, and in English s is skip, never a yes', () => {
    expect(['s', 'n', 't', 'p', ''].map(overwriteAnswer)).toEqual(['yes', 'no', 'all', 'none', 'no'])
    vi.stubEnv('SA_LANG', 'en')
    expect(['y', 'n', 'a', 's', 'skip', ''].map(overwriteAnswer)).toEqual(['yes', 'no', 'all', 'none', 'none', 'no'])
  })
})
