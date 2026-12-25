// The three AI providers `geo ask` can call (spec core/cli-geo-ask.md): fixed official hosts, the request each one
// documents and where the answer is in its response. Checked against the official docs on 2026-12-12.

import { say as tx } from '../lang.ts'
export type ProviderId = 'openai' | 'gemini' | 'perplexity'

/** A problem geo ask shows to the user as it is: ile (questions or answers file) or host (a URL off the fixed host). */
export class GeoError extends Error {
  readonly code: 'file' | 'host'
  constructor(code: 'file' | 'host', message: string) {
    super(message)
    this.name = 'GeoError'
    this.code = code
  }
}

export interface Provider {
  id: ProviderId
  name: string
  /** The only host this provider's key is ever sent to. */
  host: string
  model: string
  /** Pass A (the model's own knowledge) or a search-based answer with its sources. */
  search: boolean
  /** The model id format accepted as an override. */
  modelFormat: RegExp
  path(model: string): string
  headers(key: string): Record<string, string>
  body(model: string, prompt: string): unknown
  parse(json: unknown): { text: string; sources: string[] }
}

export const MAX_OUTPUT_TOKENS = 1024
/** Asked of every provider the same way, so the answers can be compared. */
export const answerPrompt = (question: string) => `${question}\n\nAnswer in 2 to 5 sentences.`

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** The text of the `output_text` parts of the `message` items of an `output` array (OpenAI Responses, Perplexity Agent API). */
function outputText(json: unknown): string {
  const parts: string[] = []
  for (const item of arr(obj(json).output)) {
    if (obj(item).type !== 'message') continue
    for (const c of arr(obj(item).content)) if (obj(c).type === 'output_text') parts.push(str(obj(c).text))
  }
  return parts.join('\n').trim()
}

// A model id: lowercase letters, digits, dots and hyphens; Perplexity's are `<maker>/<model>`. No alternation.
const SIMPLE_MODEL = /^[a-z0-9][a-z0-9.-]{0,63}$/
const MAKER_MODEL = /^[a-z0-9][a-z0-9-]{0,31}\/[a-z0-9][a-z0-9.-]{0,63}$/

export const PROVIDERS: readonly Provider[] = [
  {
    // https://developers.openai.com/api/docs/guides/text and .../api/docs/models: POST /v1/responses, Bearer key.
    id: 'openai',
    name: 'OpenAI',
    host: 'api.openai.com',
    model: 'gpt-6-luna',
    search: false,
    modelFormat: SIMPLE_MODEL,
    path: () => '/v1/responses',
    headers: (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }),
    // No tools: the model's own knowledge. store: false keeps the exchange off OpenAI's stored responses.
    body: (model, prompt) => ({ model, input: prompt, store: false, max_output_tokens: MAX_OUTPUT_TOKENS, reasoning: { effort: 'low' } }),
    parse: (json) => ({ text: outputText(json), sources: [] }),
  },
  {
    // https://aistudio.google.com/api-reference/generate-content: POST /v1beta/models/{model}:generateContent, x-goog-api-key.
    id: 'gemini',
    name: 'Gemini',
    host: 'generativelanguage.googleapis.com',
    model: 'gemini-3.1-flash-lite',
    search: false,
    modelFormat: SIMPLE_MODEL,
    path: (model) => `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    headers: (key) => ({ 'x-goog-api-key': key, 'Content-Type': 'application/json' }),
    // No tools (no Google Search grounding): the model's own knowledge.
    body: (_model, prompt) => ({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS } }),
    parse: (json) => {
      const first = obj(arr(obj(json).candidates)[0])
      const text = arr(obj(first.content).parts)
        .filter((p) => !obj(p).thought)
        .map((p) => str(obj(p).text))
        .join('')
        .trim()
      return { text, sources: [] }
    },
  },
  {
    // https://docs.perplexity.ai/docs/agent-api/quickstart.md and .../migrate-from-sonar/how-to.md: POST /v1/agent,
    // Bearer key, the Sonar model with the web_search tool. Sources: the `url` of each `search_results` result.
    id: 'perplexity',
    name: 'Perplexity',
    host: 'api.perplexity.ai',
    model: 'perplexity/sonar',
    search: true,
    modelFormat: MAKER_MODEL,
    path: () => '/v1/agent',
    headers: (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }),
    body: (model, prompt) => ({ model, input: prompt, tools: [{ type: 'web_search' }], max_output_tokens: MAX_OUTPUT_TOKENS }),
    parse: (json) => {
      const sources: string[] = []
      for (const item of arr(obj(json).output)) {
        if (obj(item).type !== 'search_results') continue
        for (const r of arr(obj(item).results)) {
          const url = str(obj(r).url)
          if (/^https?:\/\//.test(url) && !sources.includes(url)) sources.push(url)
        }
      }
      return { text: outputText(json), sources }
    },
  },
]

export const providerById = (id: string): Provider | undefined => PROVIDERS.find((p) => p.id === id)

/** True when a model id fits the provider's format; anything else is refused before the plan. */
export const validModel = (p: Provider, model: unknown): model is string => typeof model === 'string' && p.modelFormat.test(model)

/**
 * The request URL, built from the fixed host only. Throws if the result is not https on exactly that host, with no
 * user name, password or port: the key never goes anywhere else.
 */
export function requestUrl(p: Provider, model: string): URL {
  const url = new URL(`https://${p.host}${p.path(model)}`)
  if (url.protocol !== 'https:' || url.hostname !== p.host || url.port !== '' || url.username !== '' || url.password !== '') throw new GeoError('host', tx('endereço fora do host oficial', 'address outside the official host'))
  return url
}
