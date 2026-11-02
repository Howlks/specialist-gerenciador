// Ponte com o site: só o site oficial (e o site em desenvolvimento na porta 4321), só pedidos válidos.
import { expect, test } from 'vitest'
import { createBridge, parsePlanRequest } from '../../src/main/bridge'
import { parseDeepLink } from '../../src/main/deeplink'
import { encodeSetup } from '@specialist-agent/core/codes'

test('ponte: só o site oficial, só pedidos válidos', async () => {
  let asked: string[] | null = null
  const b = createBridge({ getInfo: () => ({ app: 'specialist-agent', api: 1 }), getState: () => ({ instalados: [] }), onPlan: (ids) => (asked = ids), knownIds: () => new Set(['emil', 'superpowers']), ports: [47931, 47932] })
  const port = await b.start()
  expect(port).toBeTruthy()
  const url = `http://127.0.0.1:${port}`
  const ok = await fetch(url + '/v1/ping', { headers: { Origin: 'http://localhost:4321' } })
  expect(ok.status).toBe(200)
  expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:4321')
  expect((await fetch(url + '/v1/ping', { headers: { Origin: 'https://evil.example' } })).status).toBe(403)
  expect((await fetch(url + '/v1/ping')).status).toBe(403)
  const pre = await fetch(url + '/v1/plan', { method: 'OPTIONS', headers: { Origin: 'https://specialistagent.com.br', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true' } })
  expect(pre.status).toBe(204)
  expect(pre.headers.get('access-control-allow-private-network')).toBe('true')
  const form = await fetch(url + '/v1/plan', { method: 'POST', headers: { Origin: 'http://localhost:4321', 'Content-Type': 'text/plain' }, body: '{"ids":["emil"]}' })
  expect(form.status).toBe(415)
  const good = await fetch(url + '/v1/plan', { method: 'POST', headers: { Origin: 'http://localhost:4321', 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ['emil', 'emil', 'nao-existe', '../x'] }) })
  expect(good.status).toBe(200)
  expect(asked).toEqual(['emil'])
  expect(parsePlanRequest('{"ids":[]}', null)).toBeNull()
  expect(parsePlanRequest('lixo', null)).toBeNull()
  b.stop()
})

test('links do site: instalar ids ou um código de setup', () => {
  expect(parseDeepLink('specialist-agent://install?ids=emil,%20superpowers')).toEqual(['emil', 'superpowers'])
  expect(parseDeepLink('specialist-agent://setup/' + encodeSetup(['emil', 'context7']))).toEqual(['emil', 'context7'])
  expect(parseDeepLink('specialist-agent://setup/lixo')).toBeNull()
  expect(parseDeepLink('https://specialistagent.com.br')).toBeNull()
})
