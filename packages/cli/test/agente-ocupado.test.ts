// O agente ocupado: logo depois de ligar ele pode demorar a responder o /saude, e não pode parecer desligado.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agenteDoEstadoComPaciencia } from '../src/agente/processo.ts'

const TOKEN = 'x'.repeat(40)

/** Estado e trava numa pasta temporária. A trava é do pid dado; o estado nomeia `pidEstado`. */
function casa(pidTrava: number | null, pidEstado = process.pid) {
  const pasta = mkdtempSync(join(tmpdir(), 'sa-cli-ocupado-'))
  mkdirSync(pasta, { recursive: true })
  const estado = join(pasta, 'agente.json')
  writeFileSync(estado, JSON.stringify({ porta: 47999, pid: pidEstado, token: TOKEN, versao: '3.2.0' }))
  if (pidTrava !== null) writeFileSync(estado + '.lock', String(pidTrava))
  return estado
}

/** fetch falso: as `falhas` primeiras perguntas estouram o tempo, as seguintes respondem com o pid dado. */
function fetchOcupado(falhas: number, pid = process.pid) {
  let n = 0
  const f = (async () => {
    n++
    if (n <= falhas) throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    return new Response(JSON.stringify({ app: 'specialist-agent', versao: '3.2.0', pid }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { f, chamadas: () => n }
}

describe('agente ocupado', () => {
  it('o agente que demora a responder, com a trava e o estado no mesmo processo vivo, é achado', async () => {
    const estado = casa(process.pid)
    const { f, chamadas } = fetchOcupado(3)
    const a = await agenteDoEstadoComPaciencia(estado, 5000, f)
    expect(a).toMatchObject({ porta: 47999, token: TOKEN, pid: process.pid })
    expect(chamadas()).toBe(4)
  })

  it('quem responde com outro pid nunca é achado, nem com paciência', async () => {
    const estado = casa(process.pid)
    const { f } = fetchOcupado(0, process.pid + 1)
    expect(await agenteDoEstadoComPaciencia(estado, 600, f)).toBeNull()
  })

  it('sem trava, ou com a trava de outro processo, não espera: o agente está desligado', async () => {
    for (const estado of [casa(null), casa(process.pid, process.pid + 1)]) {
      const { f, chamadas } = fetchOcupado(100)
      const t0 = Date.now()
      expect(await agenteDoEstadoComPaciencia(estado, 5000, f)).toBeNull()
      expect(chamadas()).toBe(1)
      expect(Date.now() - t0).toBeLessThan(1000)
    }
  })
})
