// The core runs the same in the browser: codes without Buffer and paths without node:path.
import { describe, expect, it } from 'vitest'
import { decodeCode, encodeSetup } from '../src/codes.ts'
import { itemSteps } from '../src/plan.ts'
import type { CatalogItem } from '../src/types.ts'

describe('core in the browser', () => {
  it('setup codes equal to the Node ones (base64url)', () => {
    const ids = ['ollama', 'open-webui', 'comfyui']
    const code = encodeSetup(ids)
    expect(code).toBe('SA-' + Buffer.from(ids.join(','), 'utf8').toString('base64url'))
    expect(decodeCode(code)).toEqual(ids)
    expect(encodeSetup(['a1'], 'PLUG-')).toMatch(/^PLUG-/)
    expect(decodeCode('SA-***')).toEqual([])
  })

  it('without the node:path join, joins paths with a slash', () => {
    const item = { id: 'kk', name: 'KK', repo: 'a/b', kind: 'app', env: ['app'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], cats: [], req: {}, gh: {}, i: { t: 'pip', dir: 'kk', pkgs: 'x' } } as unknown as CatalogItem
    const st = itemSteps(item, { os: 'linux', base: '/b/', home: '/h', torch: 'cpu', seen: new Set() })
    expect(st.steps[0]).toEqual({ type: 'mkdir', path: '/b/kk' })
  })
})
