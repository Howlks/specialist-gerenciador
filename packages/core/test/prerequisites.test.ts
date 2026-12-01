// Prerequisites: steps to install what is missing, per system.
import { expect, it } from 'vitest'
import { prereqSteps } from '../src/prereqs.ts'

it('Linux without sudo or without a known package manager: the manual step carries the label of every id', () => {
  const noSudo = prereqSteps(['git', 'ffmpeg'], 'linux', { has: () => false })
  const noManager = prereqSteps(['git', 'ffmpeg'], 'linux', { has: (x) => x === 'sudo' })
  for (const steps of [noSudo, noManager]) {
    expect(steps).toHaveLength(1)
    const s = steps[0]!
    expect(s.type).toBe('msg')
    expect(s.label).toBe('Git, FFmpeg')
    expect(s.type === 'msg' && s.text).toContain('Git, FFmpeg')
  }
})
