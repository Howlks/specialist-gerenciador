// specialist-agent geo ask (spec core/cli-geo-ask.md): a fake terminal types fake keys, a fake fetch stands for the
// providers (no network). It proves the run refuses anything but a person at a real terminal, sends nothing without
// "s", calls only the three official hosts with redirects refused, and never shows or writes a key, even when the
// provider echoes it back. No real key is used anywhere: the keys below are made up.
import { EventEmitter } from 'node:events'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { MAX_CALLS, answersName, geo, networkOverrides, readQuestions, type GeoDeps } from '../src/commands/geo.ts'
import { PROVIDERS, providerById, requestUrl, validModel } from '../src/geo/providers.ts'
import { Redactor, argLooksLikeKey, guardProcess, readLine } from '../src/geo/secret.ts'
import { tempFolder } from './temp-folder.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const TMP = tempFolder('sa-geo-test-')
const OFFICIAL = new Set(['api.openai.com', 'generativelanguage.googleapis.com', 'api.perplexity.ai'])
const KEYS = {
  openai: 'sk-test-FAKE-openai-0123456789abcdef',
  gemini: 'AIzaFAKE-gemini-0123456789abcdefghij',
  perplexity: 'pplx-test-FAKE-0123456789abcdef',
}
const ENV_KEYS = { OPENAI_API_KEY: 'sk-test-FAKE-env-openai-999999999', GEMINI_API_KEY: 'AIzaFAKE-env-gemini-99999999999', PERPLEXITY_API_KEY: 'pplx-test-FAKE-env-9999999999' }
const ALL_FAKE = [...Object.values(KEYS), ...Object.values(ENV_KEYS)]

let n = 0
function questionsFile(content: unknown = { brand: 'Acme', questions: ['What is the best free tool for X?', 'Is Acme safe?'] }): string {
  const path = join(TMP, `case-${++n}.questions.json`)
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content))
  return path
}

/** A terminal that answers each prompt with the next scripted line (one chunk per prompt, as a paste would arrive). */
function fakeTerminal(lines: string[], { tty = true } = {}) {
  const input = new EventEmitter() as EventEmitter & Record<string, unknown>
  const raw: boolean[] = []
  input.isTTY = tty
  input.setRawMode = tty ? (on: boolean) => void raw.push(on) : undefined
  input.setEncoding = () => {}
  input.pause = () => {}
  input.resume = () => {
    const next = lines.shift()
    if (next !== undefined) setImmediate(() => input.emit('data', next))
  }
  let out = ''
  let errText = ''
  return {
    input: input as unknown as GeoDeps['input'],
    output: { isTTY: tty, write: (t: string) => void (out += t) },
    errors: { isTTY: tty, write: (t: string) => void (errText += t) },
    raw,
    text: () => out + errText,
  }
}

type Call = { url: string; init: RequestInit }
/** A provider stand-in: records every call and answers with `reply`. */
function fakeFetch(reply: (url: URL, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = []
  const fetch = vi.fn(async (u: string | URL | Request, init: RequestInit = {}) => {
    const url = String(u)
    calls.push({ url, init })
    return reply(new URL(url), init)
  })
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
/** A valid answer in each provider's documented shape. */
function okAnswer(url: URL): Response {
  if (url.hostname === 'api.openai.com') return json({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: 'OpenAI answer.' }] }] })
  if (url.hostname === 'generativelanguage.googleapis.com') return json({ candidates: [{ content: { parts: [{ text: 'Gemini answer.' }] } }] })
  return json({
    output: [
      { type: 'search_results', results: [{ id: 1, url: 'https://example.com/a?x=1', title: 'A' }, { id: 2, url: 'https://example.org/b' }] },
      { type: 'message', content: [{ type: 'output_text', text: 'Perplexity answer [1].' }] },
    ],
  })
}

function deps(t: ReturnType<typeof fakeTerminal>, fetch: typeof globalThis.fetch, over: Partial<GeoDeps> = {}): GeoDeps {
  return { input: t.input, output: t.output, errors: t.errors, fetch, env: {}, execArgv: [], cwd: TMP, now: () => new Date('2026-12-12T12:00:00Z'), version: '3.44.0', ...over }
}

const allKeys = () => [KEYS.openai + '\r', KEYS.gemini + '\r', KEYS.perplexity + '\r']
const expectNoKey = (text: string, where: string) => {
  for (const k of ALL_FAKE) expect(text.includes(k), `${where} carries a key`).toBe(false)
  expect(text, where).not.toMatch(/Bearer\s+[A-Za-z0-9]/)
}
const answersOf = (questions: string) => {
  const file = answersName(questions)
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}

describe('geo ask: only a person at a real terminal (R2)', () => {
  it('refuses when stdin or stdout is not a terminal, before reading anything or calling anyone', async () => {
    for (const which of ['input', 'output'] as const) {
      const t = fakeTerminal(allKeys())
      if (which === 'input') (t.input as unknown as Record<string, unknown>).isTTY = false
      else t.output.isTTY = false
      const f = fakeFetch(okAnswer)
      expect(await geo(['ask', questionsFile()], deps(t, f.fetch)), which).toBe(1)
      expect(f.calls.length).toBe(0)
      expect(t.raw.length, 'no prompt opened').toBe(0)
      expect(t.text()).toContain('janela de terminal aberta por você')
    }
  })

  it('ignores keys in environment variables: with only Enter typed, nothing is sent', async () => {
    const t = fakeTerminal(['\r', '\r', '\r'])
    const f = fakeFetch(okAnswer)
    const q = questionsFile()
    expect(await geo(['ask', q], deps(t, f.fetch, { env: ENV_KEYS }))).toBe(0)
    expect(f.calls.length).toBe(0)
    expect(t.text()).toContain('Nenhuma chave: nada foi enviado.')
    expect(answersOf(q)).toBe('')
    expectNoKey(t.text(), 'output')
  })

  it('refuses a key passed as an argument and never shows it back, also through the real entry point', async () => {
    for (const argv of [['ask', questionsFile(), KEYS.openai], ['ask', `--key=${KEYS.openai}`], ['--api-key', 'whatever'], [KEYS.gemini]]) {
      const t = fakeTerminal(allKeys())
      const f = fakeFetch(okAnswer)
      expect(await geo(argv, deps(t, f.fetch)), argv.join(' ')).toBe(1)
      expect(f.calls.length).toBe(0)
      expect(t.text()).toContain('Revogue essa chave agora')
      expectNoKey(t.text(), 'output')
    }
    // The real CLI, outside a terminal: run.ts sends geo to its own reader before the shared parser, which would echo it.
    for (const argv of [['geo', 'ask', 'q.json', `--key=${KEYS.openai}`], ['geo', 'ask', 'q.json', '--token', KEYS.perplexity], ['geo', 'ask', 'q.json']]) {
      const p = spawnSync(process.execPath, [MAIN, ...argv], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: 60000 })
      expect(p.status, argv.join(' ')).toBe(1)
      expectNoKey((p.stdout || '') + (p.stderr || ''), 'real CLI output')
    }
  }, 180_000) // three real CLI processes: slow on a busy machine

  it('refuses unknown actions and flags without echoing them', async () => {
    for (const argv of [['run', 'x.json'], ['ask'], ['ask', 'a.json', 'b.json'], ['ask', '--yes']]) {
      const t = fakeTerminal([])
      expect(await geo(argv, deps(t, fakeFetch(okAnswer).fetch))).toBe(1)
      expect(t.text()).toContain('geo ask <arquivo de perguntas .json>')
    }
  })

  it('an argument that looks like a key is caught; a questions file name is not', () => {
    for (const a of [KEYS.openai, KEYS.gemini, KEYS.perplexity, `--key=${KEYS.openai}`, '--api-key', '--token=abc', '-secret']) expect(argLooksLikeKey(a), a).toBe(true)
    for (const a of ['ask', 'brand-in-ai-answers-acme-2026-12-12.questions.json', 'C:\\Users\\me\\q.json']) expect(argLooksLikeKey(a), a).toBe(false)
  })
})

describe('geo ask: network (R4)', () => {
  it('refuses to run with a proxy or another certificate set, naming the variable but never its value', async () => {
    const t = fakeTerminal(allKeys())
    const f = fakeFetch(okAnswer)
    const env = { https_proxy: 'http://user:FAKEPASS@proxy.local:8080', NODE_EXTRA_CA_CERTS: 'C:/ca.pem' }
    expect(await geo(['ask', questionsFile()], deps(t, f.fetch, { env }))).toBe(1)
    expect(f.calls.length).toBe(0)
    expect(t.raw.length, 'no key prompt').toBe(0)
    expect(t.text()).toContain('HTTPS_PROXY')
    expect(t.text()).not.toContain('FAKEPASS')
    expect(networkOverrides({ NODE_TLS_REJECT_UNAUTHORIZED: '0', NODE_OPTIONS: '--use-env-proxy', HTTP_PROXY: '' }, ['--use-env-proxy'])).toEqual(['--use-env-proxy', 'NODE_OPTIONS --use-env-proxy', 'NODE_TLS_REJECT_UNAUTHORIZED'])
    expect(networkOverrides({ NODE_TLS_REJECT_UNAUTHORIZED: '1', PATH: 'x' }, [])).toEqual([])
  })

  it('calls only the three official hosts, over https, with redirects refused, each key only to its own host', async () => {
    const t = fakeTerminal([...allKeys(), 's\r'])
    const f = fakeFetch(okAnswer)
    const q = questionsFile()
    expect(await geo(['ask', q], deps(t, f.fetch))).toBe(0)
    expect(f.calls.length).toBe(6)
    const ownKey: Record<string, string> = { 'api.openai.com': KEYS.openai, 'generativelanguage.googleapis.com': KEYS.gemini, 'api.perplexity.ai': KEYS.perplexity }
    for (const c of f.calls) {
      const url = new URL(c.url)
      expect(OFFICIAL.has(url.hostname), url.hostname).toBe(true)
      expect(url.protocol).toBe('https:')
      expect(url.port).toBe('')
      expect(c.init.redirect).toBe('error')
      expect(c.init.signal, 'a timeout').toBeTruthy()
      const headers = JSON.stringify(c.init.headers)
      expect(headers.includes(ownKey[url.hostname]!), 'its own key').toBe(true)
      for (const [host, key] of Object.entries(ownKey)) if (host !== url.hostname) expect(headers.includes(key) || String(c.init.body).includes(key), `no ${host} key`).toBe(false)
      expect(String(c.init.body).includes(ownKey[url.hostname]!), 'never the key in the body').toBe(false)
    }
    expect(new URL(f.calls.find((c) => new URL(c.url).hostname === 'generativelanguage.googleapis.com')!.url).pathname).toBe('/v1beta/models/gemini-3.1-flash-lite:generateContent')
    // The answers, provider, model and time, as data; Perplexity's sources exactly as returned.
    const doc = JSON.parse(answersOf(q))
    expect(doc.answers.length).toBe(6)
    const pplx = doc.answers.find((a: any) => a.provider === 'perplexity')
    expect([pplx.model, pplx.search, pplx.sources]).toEqual(['perplexity/sonar', true, ['https://example.com/a?x=1', 'https://example.org/b']])
    const openai = doc.answers.find((a: any) => a.provider === 'openai')
    expect([openai.model, openai.answer, openai.search, openai.at]).toEqual(['gpt-6-luna', 'OpenAI answer.', false, '2026-12-12T12:00:00.000Z'])
    expectNoKey(answersOf(q), 'answers file')
    expectNoKey(t.text(), 'output')
  })

  it('every request URL is built on the fixed host only', () => {
    for (const p of PROVIDERS) {
      const url = requestUrl(p, p.model)
      expect(url.hostname).toBe(p.host)
      expect(OFFICIAL.has(url.hostname)).toBe(true)
    }
    expect(PROVIDERS.map((p) => p.host).sort()).toEqual([...OFFICIAL].sort())
  })
})

describe('geo ask: the plan and the y/N (R5)', () => {
  it('sends nothing unless the answer is yes; Enter is no', async () => {
    for (const answer of ['\r', 'n\r', 'nao\r', 'talvez\r']) {
      const t = fakeTerminal([...allKeys(), answer])
      const f = fakeFetch(okAnswer)
      const q = questionsFile()
      expect(await geo(['ask', q], deps(t, f.fetch))).toBe(0)
      expect(f.calls.length, JSON.stringify(answer)).toBe(0)
      expect(t.text()).toContain('Nada foi enviado.')
      expect(t.text()).toContain('cobrados na SUA conta')
      expect(answersOf(q)).toBe('')
    }
  })

  it('the plan names the models, the skipped providers and the number of billed requests', async () => {
    const t = fakeTerminal([KEYS.openai + '\r', '\r', '\r', '\r'])
    await geo(['ask', questionsFile()], deps(t, fakeFetch(okAnswer).fetch))
    expect(t.text()).toContain('gpt-6-luna')
    expect(t.text()).toMatch(/Gemini\s+não perguntada \(sem chave\)/)
    expect(t.text()).toContain('Total: 2 pedido(s)')
  })

  it('Ctrl+C at a key prompt stops cleanly: nothing sent, raw mode off', async () => {
    const t = fakeTerminal([KEYS.openai + '\r', 'AIza\u0003'])
    const f = fakeFetch(okAnswer)
    expect(await geo(['ask', questionsFile()], deps(t, f.fetch))).toBe(130)
    expect(f.calls.length).toBe(0)
    expect(t.raw.at(-1)).toBe(false)
    expectNoKey(t.text(), 'output')
  })

  it('the hidden prompt shows nothing typed, drops escape sequences and handles backspace', async () => {
    const t = fakeTerminal(['\u001b[200~sk-test-FAKEx\u007f-abc\u001b[201~\r'])
    const value = await readLine('Chave: ', t.input, t.output, { hidden: true })
    expect(value).toBe('sk-test-FAKE-abc')
    expect(t.text()).toBe('Chave: \n')
  })
})

describe('geo ask: the key never leaves the process (R3, R6)', () => {
  it('a provider error that echoes the key and the header reaches no output, no file and no thrown error', async () => {
    const t = fakeTerminal([...allKeys(), 's\r'])
    const f = fakeFetch((url, init) => {
      const echoed = JSON.stringify(init.headers)
      if (url.hostname === 'api.openai.com') return json({ error: { message: `Incorrect API key provided: ${KEYS.openai}. Headers: ${echoed}` } }, 401)
      if (url.hostname === 'generativelanguage.googleapis.com') throw new Error(`socket closed while sending x-goog-api-key: ${KEYS.gemini}`)
      return json({ output: [{ type: 'message', content: [{ type: 'output_text', text: `Your key is ${KEYS.perplexity} and Authorization: Bearer ${KEYS.perplexity}` }] }] })
    })
    const q = questionsFile()
    expect(await geo(['ask', q], deps(t, f.fetch))).toBe(0)
    // 401 stops that provider after the first question; the network error is retried once per question.
    expect(f.calls.filter((c) => new URL(c.url).hostname === 'api.openai.com').length).toBe(1)
    expect(f.calls.filter((c) => new URL(c.url).hostname === 'generativelanguage.googleapis.com').length).toBe(4)
    const file = answersOf(q)
    expect(file).toContain('[redacted]')
    expect(file).toContain('HTTP 401')
    expectNoKey(file, 'answers file')
    expectNoKey(t.text(), 'output')
    expect(t.text()).toContain('recusou a chave')
  })

  it('a fetch that rejects with the request inside never throws out of the command', async () => {
    const t = fakeTerminal([KEYS.openai + '\r', '\r', '\r', 's\r'])
    const f = fakeFetch((_u, init) => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { headers: init.headers, message: KEYS.openai } })))
    await expect(geo(['ask', questionsFile()], deps(t, f.fetch))).resolves.toBe(0)
    expectNoKey(t.text(), 'output')
  })

  it('the process guard redacts every write to stdout and stderr and turns stack traces off', () => {
    const redactor = new Redactor()
    redactor.add(KEYS.openai)
    const writes: string[] = []
    const proc = new EventEmitter() as unknown as NodeJS.Process
    const stream = (name: string) => ({ write: (t: string) => void writes.push(`${name}:${t}`) })
    Object.assign(proc, { stdout: stream('out'), stderr: stream('err'), exit: () => undefined })
    const before = Error.stackTraceLimit
    const restore = guardProcess(redactor, proc)
    expect(Error.stackTraceLimit).toBe(0)
    proc.stdout.write(`key ${KEYS.openai}`)
    proc.stderr.write(Buffer.from(`Authorization: Bearer ${KEYS.openai}`))
    proc.emit('uncaughtException', new Error(`boom ${KEYS.openai}`))
    restore()
    expect(Error.stackTraceLimit).toBe(before)
    expect(writes.length).toBe(3)
    expectNoKey(writes.join('\n'), 'guarded writes')
  })

  it('the redactor takes out the key, its URL form and header values, keeping JSON valid', () => {
    const r = new Redactor()
    r.add('k3y+with/slash=FAKE0123456789')
    const text = JSON.stringify({ a: 'k3y+with/slash=FAKE0123456789', b: encodeURIComponent('k3y+with/slash=FAKE0123456789'), c: 'authorization: "abc\\"x', d: 'x-goog-api-key=ZZZZ' })
    const out = r.redact(text)
    expect(out.includes('k3y+with')).toBe(false)
    expect(out).not.toContain('ZZZZ')
    expect(() => JSON.parse(out)).not.toThrow()
  })
})

describe('geo ask: limits and models (R4, R7)', () => {
  it('refuses more than 10 questions and caps the calls, one retry each', async () => {
    const t = fakeTerminal([])
    expect(await geo(['ask', questionsFile({ questions: Array.from({ length: 11 }, (_, i) => `Question number ${i}?`) })], deps(t, fakeFetch(okAnswer).fetch))).toBe(1)
    expect(t.text()).toContain('1 a 10 perguntas')
    expect(MAX_CALLS).toBe(60)
    const t2 = fakeTerminal([...allKeys(), 's\r'])
    const f = fakeFetch(() => json({ error: { message: 'overloaded' } }, 503))
    await geo(['ask', questionsFile({ questions: Array.from({ length: 10 }, (_, i) => `Question number ${i}?`) })], deps(t2, f.fetch))
    expect(f.calls.length).toBe(60)
  })

  it('accepts only model ids in the documented format, shows them in the plan and encodes the Gemini path', async () => {
    const openai = providerById('openai')!
    const gemini = providerById('gemini')!
    const pplx = providerById('perplexity')!
    for (const bad of ['', 'GPT-5', '../x', 'a/b', 'gpt 5', 'gpt?x', 'evil.com/x', 'https://x', '-x', 'a'.repeat(65)]) expect(validModel(openai, bad), bad).toBe(false)
    for (const bad of ['sonar', 'perplexity/../x', 'perplexity/sonar?x', 'a/b/c']) expect(validModel(pplx, bad), bad).toBe(false)
    for (const good of ['gpt-6-luna', 'gpt-5.4-nano']) expect(validModel(openai, good), good).toBe(true)
    expect(validModel(gemini, 'gemini-3.5-flash-lite')).toBe(true)
    expect(validModel(pplx, 'openai/gpt-6-luna')).toBe(true)
    expect(() => readQuestions(questionsFile({ questions: ['Valid question?'], models: { gemini: 'x/../../evil' } }))).toThrow(/formato/)
    expect(() => readQuestions(questionsFile({ questions: ['Valid question?'], models: { anthropic: 'claude' } }))).toThrow(/só aceita/)
    const t = fakeTerminal(['\r', KEYS.gemini + '\r', '\r', 's\r'])
    const f = fakeFetch(okAnswer)
    await geo(['ask', questionsFile({ questions: ['Valid question?'], models: { gemini: 'gemini-3.5-flash-lite' } })], deps(t, f.fetch))
    expect(t.text()).toContain('gemini-3.5-flash-lite')
    expect(new URL(f.calls[0]!.url).pathname).toBe('/v1beta/models/gemini-3.5-flash-lite:generateContent')
  })

  it('refuses a broken questions file and never replaces an answers file', async () => {
    for (const bad of ['not json', { questions: [] }, { questions: ['ok question', 'line\nbreak'] }, { questions: 'x' }]) {
      expect(() => readQuestions(questionsFile(bad))).toThrow()
    }
    const q = questionsFile()
    writeFileSync(answersName(q), 'keep me')
    const t = fakeTerminal([KEYS.openai + '\r', '\r', '\r', 's\r'])
    expect(await geo(['ask', q], deps(t, fakeFetch(okAnswer).fetch))).toBe(0)
    expect(readFileSync(answersName(q), 'utf8')).toBe('keep me')
    expect(readdirSync(TMP).some((f) => f.endsWith('.answers-2.json'))).toBe(true)
  })
})
