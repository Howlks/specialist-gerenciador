// The manager window's URL parameters: the list, that the window reads only the English names and that the writers write them.
import { describe, expect, it } from 'vitest'
import { WINDOW_PARAMETERS, readWindowParameter, windowParameter } from '../src/window-parameters.ts'

describe('the window parameters', () => {
  it('the list holds every parameter, and the writers write the English name', () => {
    expect([...WINDOW_PARAMETERS]).toEqual(['install', 'code', 'remove', 'disable', 'rollback', 'from'])
    for (const name of WINDOW_PARAMETERS) expect(windowParameter(name)).toBe(name)
  })

  it('the window reads the English name only; an empty value counts as absent', () => {
    expect(readWindowParameter(new URLSearchParams('install=a,b'), 'install')).toBe('a,b')
    expect(readWindowParameter(new URLSearchParams('install='), 'install')).toBeNull()
    expect(readWindowParameter(new URLSearchParams('instalar=a,b'), 'install')).toBeNull()
    expect(readWindowParameter(new URLSearchParams('other=x'), 'install')).toBeNull()
  })
})
