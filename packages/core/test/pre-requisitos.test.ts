// Pré-requisitos: passos de instalar o que falta, por sistema.
import { expect, it } from 'vitest'
import { prereqSteps } from '../src/prereqs.ts'

it('Linux sem sudo ou sem gerenciador conhecido: o passo manual leva o rótulo de todos os ids', () => {
  const semSudo = prereqSteps(['git', 'ffmpeg'], 'linux', { has: () => false })
  const semGerenciador = prereqSteps(['git', 'ffmpeg'], 'linux', { has: (x) => x === 'sudo' })
  for (const steps of [semSudo, semGerenciador]) {
    expect(steps).toHaveLength(1)
    const s = steps[0]!
    expect(s.type).toBe('msg')
    expect(s.label).toBe('Git, FFmpeg')
    expect(s.type === 'msg' && s.text).toContain('Git, FFmpeg')
  }
})
