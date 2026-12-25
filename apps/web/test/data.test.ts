import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRODUCT_REPO, checkPixFields, checkSupportConfig, contributorList, discussionInfo, generateData, gonePage, main, mergeContributors, npmVersion, readInputs, releaseList, repoStats, shownPacks } from '../../../scripts/data.mjs'
import { validateCatalog, validateFilters } from '../../../scripts/validate.mjs'
import { COVER_HEIGHT, COVER_MAX_BYTES, COVER_WIDTH, coverProblems, pngSize, readCovers } from '../../../scripts/covers.mjs'
import { buildPublicCatalog } from '../../../scripts/public-catalog.mjs'
import { COVER_SIZE } from '@/lib/seo'
import { isSetupCode } from '@specialist-agent/core/codes'
import { checkCoursesConfig, checkSalesConfig, youTubeId, buildPublicCourses, validateCourses } from '../../../scripts/courses.mjs'
import { buildAppFeed, githubOf } from '../../../scripts/feed-app.mjs'
import { giscusOn, buildPublicConfig, hasSupport } from '@/lib/config'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const config = read('data/config.json')
const SECRETS = { name: 'Pessoa Secreta', cnpj: '00.000.000/0001-00', email: 'secreto@exemplo.com' }
const secretConfig = {
  ...config,
  owner: SECRETS,
  funding: { githubSponsors: 'fulano', pix: { key: 'chave-secreta', name: 'X', city: 'Y' } },
  courses: { ...config.courses, supabaseAnonKey: 'sb_publishable_x', supabaseUrl: 'https://abc.supabase.co' },
  // Leftovers of old configs (ad, paid sponsorship and Pro for sale) never reach the feed or the site.
  patrocinios: [{ nome: 'Ativo', url: 'https://a.example', texto: 'Oi', contrato: 'privado' }],
  anuncieEmail: 'anuncie@exemplo.com',
  pro: { nome: 'Pro', proUrl: 'https://pro.example', proPreco: 'R$ 1' },
}

describe('data build', () => {
  const data = generateData({ catalog: read('data/catalog.json'), stats: read('data/stats.json'), config, courses: read('data/courses.json'), covers: readCovers(), now: new Date('2026-12-12T12:00:00Z') })
  it('catalog with every item and pack, equal to catalog/catalog.json', () => {
    expect(data.catalog.items).toHaveLength(read('data/catalog.json').items.length)
    expect(data.catalog.packs).toHaveLength(read('data/catalog.json').packs.length)
    expect(data.catalog).toEqual(read('catalog/catalog.json'))
  })
  it('stops on an inconsistent catalog', () => {
    const catalog = read('data/catalog.json')
    catalog.packs[0].mods.push('nao-existe')
    expect(() => generateData({ catalog, stats: read('data/stats.json'), config })).toThrow(/não existe/)
  })
  it('stops when the public catalog fails the core validation, the one a downloaded catalog goes through', () => {
    const catalog = read('data/catalog.json')
    const pip = catalog.items.findIndex((m: { i: { t: string } }) => m.i.t === 'pip')
    catalog.items[pip].i = { t: 'pip', dir: '../x', pkgs: 'a' }
    // The build validation alone accepts it: only the core refuses a dir outside the folder.
    expect(validateCatalog({ catalog, stats: read('data/stats.json') })).toEqual([])
    expect(() => generateData({ catalog, stats: read('data/stats.json'), config })).toThrow(/validação do core\): item \d+ \([^)]+\): pasta ou pacotes inválidos/)
  })
  it('advanced use: the notice must come in both languages', () => {
    const catalog = read('data/catalog.json')
    const frida = catalog.items.find((m: { id: string }) => m.id === 'frida')
    delete frida.en.risk
    const ollama = catalog.items.find((m: { id: string }) => m.id === 'ollama')
    ollama.risk = 'Um aviso sem a marca de uso avançado.'
    catalog.packs[0].advanced = 1
    let error = ''
    try {
      generateData({ catalog, stats: read('data/stats.json'), config })
    } catch (e) {
      error = String((e as Error).message)
    }
    expect(error).toContain('item frida: falta "en.risk"')
    expect(error).toContain('item ollama: "risk" só vale com "advanced": 1')
    expect(error).toContain(`pack ${catalog.packs[0].id}: uso avançado sem o aviso "risk"`)
  })
  it('app feed: the sha256 of the catalog text, the one written to catalog/catalog.json and served at /catalog.json (R7)', () => {
    const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex')
    expect(data.app.catalog).toEqual({ sha256: sha256(JSON.stringify(data.catalog, null, 1) + '\n') })
    // The files the data build wrote before the tests: the feed names the catalog next to it, as the site route serves it
    // (the same text on any line ending of the checkout).
    const served = JSON.stringify(JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')), null, 1) + '\n'
    expect(read('catalog/app.json').catalog.sha256).toBe(sha256(served))
  })
  it('app feed: only the agreed fields and nothing private', () => {
    expect(Object.keys(data.app)).toEqual(['version', 'generatedAt', 'app', 'affiliates', 'funding', 'courses', 'catalog'])
    expect(data.app.courses).toBe(false)
    expect(data.app.app.agent).toEqual(config.app.agent)
    expect(buildAppFeed({ config: { app: { version: '9.9.9', agent: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } } }).app.agent).toEqual({ url: '', sha256: '' })
    // This repository (Howlks/specialist-gerenciador) and its old name (HerbertJulio/specialist-agent, owner transition) are accepted.
    for (const repo of ['HerbertJulio/specialist-agent', 'Howlks/specialist-gerenciador']) {
      const agent = { url: `https://github.com/${repo}/releases/download/v3.3.0/specialist-agent-3.3.0.tgz`, sha256: 'b'.repeat(64) }
      expect(buildAppFeed({ config: { app: { version: '3.3.0', agent } } }).app.agent).toEqual(agent)
      expect(buildPublicConfig({ app: { version: '3.3.0', agent } }).app.agent).toEqual(agent)
    }
    const fake = buildAppFeed({ now: new Date('2026-11-01T12:00:00Z'), config: secretConfig })
    const text = JSON.stringify(fake)
    expect(fake.funding.hasPix).toBe(true)
    for (const s of [...Object.values(SECRETS), 'chave-secreta', 'anuncie@exemplo.com', 'pro.example', 'a.example']) expect(text).not.toContain(s)
  })
  it('app feed: the video thumbnails switch goes out only as true (manager/drawer-and-media.md R27)', () => {
    expect(data.app.app).not.toHaveProperty('videoThumbnails')
    expect(buildAppFeed({ config: { app: { videoThumbnails: true } } }).app.videoThumbnails).toBe(true)
    for (const videoThumbnails of [false, 'true', 1, null, undefined]) expect(buildAppFeed({ config: { app: { videoThumbnails } } }).app, String(videoThumbnails)).not.toHaveProperty('videoThumbnails')
  })
  it('app feed: the GitHub counts of repo.json, only owner/name and whole counts (data-pipeline R7, manager/community.md R11)', () => {
    expect(githubOf({ repo: 'Howlks/specialist-gerenciador', stars: 1234, forks: 56 })).toEqual({ github: { repo: 'Howlks/specialist-gerenciador', stars: 1234, forks: 56 } })
    expect(githubOf({ repo: 'Howlks/specialist-gerenciador', stars: null, forks: -1 })).toEqual({ github: { repo: 'Howlks/specialist-gerenciador', stars: null, forks: null } })
    expect(githubOf({ repo: 'Howlks/specialist-gerenciador', stars: 1.5, forks: '3' }).github).toMatchObject({ stars: null, forks: null })
    for (const repo of ['', 'evil.example/x/y', 'javascript:alert(1)', '../x', 7]) expect(githubOf({ repo, stars: 1, forks: 1 }), String(repo)).toEqual({})
    expect(githubOf(null)).toEqual({})
  })
  it('courses: only public fields, no paid video or PDF', () => {
    const fields = ['id', 'status', 'title', 'subtitle', 'level', 'duration', 'price', 'checkout', 'certificate', 'free', 'en', 'packs', 'modules']
    expect(data.courses.courses.every((c: object) => Object.keys(c).every((k) => fields.includes(k)))).toBe(true)
    const fakes = buildPublicCourses({ courses: [{ id: 't', status: 'open', title: 'C', checkout: 'http://inseguro.example', notaInterna: 'segredo', modules: [{ title: 'M', lessons: [{ title: 'Paga', preview: false, video: 'SECRETVID01', pdf: 'a.pdf' }, { title: 'Prévia', preview: true, video: 'https://youtu.be/PREVIEW0001' }] }] }] })
    const t = JSON.stringify(fakes)
    expect(t).not.toMatch(/SECRETVID01|a\.pdf|segredo/)
    expect(fakes.courses[0].modules[0].lessons[1].video).toBe('PREVIEW0001')
    expect(fakes.courses[0].checkout).toBe('')
    expect(validateCourses({}).length).toBe(1)
    expect(fakes.courses[0]).not.toHaveProperty('packs')
  })
  it('courses: packs[] must name catalog packs, with no repeats, and goes to the public file (pack-page.md R5)', () => {
    const course = (packs: unknown) => ({ courses: [{ id: 'c', status: 'open', title: 'C', packs, modules: [{ title: 'M', lessons: [{ title: 'A' }] }] }] })
    const ids = ['agencia', 'dev']
    expect(validateCourses(course(['agencia', 'dev']), ids)).toEqual([])
    expect(validateCourses(course(undefined), ids)).toEqual([])
    expect(validateCourses(course(['nao-existe']), ids)).toEqual(['curso c: o pack "nao-existe" não existe no catálogo'])
    expect(validateCourses(course(['agencia', 'agencia']), ids)).toEqual(['curso c: o pack "agencia" está repetido'])
    expect(validateCourses(course('agencia'), ids)).toEqual(['curso c: "packs" precisa ser uma lista de ids de packs'])
    expect(validateCourses(course([1]), ids).length).toBe(1)
    expect(buildPublicCourses(course(['agencia'])).courses[0].packs).toEqual(['agencia'])
    expect(buildPublicCourses(course([])).courses[0]).not.toHaveProperty('packs')
    // The build stops on a course that cites a pack outside the catalog.
    const inputs = { catalog: read('data/catalog.json'), stats: read('data/stats.json'), config, now: new Date('2026-12-12T12:00:00Z') }
    expect(() => generateData({ ...inputs, courses: course(['nao-existe']) })).toThrow(/o pack "nao-existe" não existe no catálogo/)
    expect(generateData({ ...inputs, courses: course([read('data/catalog.json').packs[0].id]) }).courses.courses[0].packs).toEqual([read('data/catalog.json').packs[0].id])
    expect(youTubeId('javascript:alert(1)')).toBe('')
  })
  it('an evaluation goes to its skill with the gain, and never by hand (core/eval-score.md R1 to R5)', () => {
    const inputs = { catalog: read('data/catalog.json'), stats: read('data/stats.json'), config, now: new Date('2026-12-12T12:00:00Z') }
    const evaluation = { task: 'Crie uma página de preços com três planos.', taskEn: 'Build a pricing page with three plans.', model: 'test-model', evaluatedOn: '2026-12-20', commit: 'a'.repeat(40), runs: 10, without: { success: 55, tokens: 12000 }, with: { success: 90, tokens: 9000 } }
    const [skill, other] = inputs.catalog.items.filter((m: { kind: string }) => m.kind === 'skill')
    const app = inputs.catalog.items.find((m: { kind: string }) => m.kind === 'app')
    const evaluations = { version: 1, items: { [skill.id]: evaluation, [other.id]: evaluation } }
    const built = generateData({ ...inputs, evaluations }).catalog
    expect(built.items.filter((m: object) => 'evaluation' in m).map((m: { id: string }) => m.id).sort()).toEqual([skill.id, other.id].sort())
    expect(built.items.find((m: { id: string }) => m.id === skill.id).evaluation).toEqual({ ...evaluation, gain: 35 })
    expect(built.packs.some((p: object) => 'evaluation' in p)).toBe(false)
    expect(() => generateData({ ...inputs, evaluations: { version: 1, items: { [app.id]: evaluation } } })).toThrow(/only a skill is evaluated/)
    const byHand = (k: 'items' | 'packs') => ({ ...inputs.catalog, [k]: inputs.catalog[k].map((x: object, n: number) => (n ? x : { ...x, evaluation })) })
    for (const k of ['items', 'packs'] as const) expect(validateCatalog({ catalog: byHand(k), stats: inputs.stats }).join()).toMatch(/evaluation/)
  })
  it('refuses the Supabase secret key', () => {
    const jwt = (role: string) => 'x.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.y'
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: jwt('service_role') }).some((e: string) => e.includes('service_role'))).toBe(true)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_secret_abc' }).length).toBeGreaterThan(0)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_abc' })).toEqual([])
  })
  it('the Pix key must be a CPF, CNPJ, e-mail, +55 phone or random key; another value stops the build (support R20)', () => {
    const pix = (key: string) => checkSupportConfig({ pix: { key } })
    for (const ok of ['', '12345678909', '12345678000195', 'apoio@example.org', '+5511987654321', '+551133334444', '123e4567-e89b-12d3-a456-426614174000']) expect(pix(ok)).toEqual([])
    for (const bad of ['fulano', '1234', '+1 555 0100', '11987654321x', 'a@b', `${'a'.repeat(70)}@example.org`]) expect(pix(bad)).toHaveLength(1)
    expect(pix('123.456.789-09')[0]).toContain('digits only')
    expect(pix('12.345.678/0001-95')[0]).toContain('CNPJ')
    expect(checkSupportConfig(undefined)).toEqual([])
    const base = { catalog: { items: [], packs: [] }, stats: {}, config: { funding: { pix: { key: 'fulano' } } } }
    expect(() => generateData(base as never)).toThrow(/funding\.pix\.key/)
  })
  it('a course for sale or Pro turned on needs a CNPJ; with none, the build stops (legal-pages R28)', () => {
    const sale = { version: 1, courses: [{ id: 'c1', checkout: 'https://pay.example' }, { id: 'c2', checkout: '' }] }
    expect(checkSalesConfig({ owner: { cnpj: '' } }, sale)).toEqual([expect.stringContaining('course c1')])
    expect(checkSalesConfig({ pro: { enabled: true } }, undefined)).toEqual([expect.stringContaining('pro.enabled')])
    expect(checkSalesConfig({ owner: { cnpj: '12345678000195' }, pro: { enabled: true } }, sale)).toEqual([])
    expect(checkSalesConfig({ pro: { enabled: false } }, { version: 1, courses: [{ id: 'c2' }] })).toEqual([])
    // The real data sells nothing.
    expect(checkSalesConfig(read('data/config.json'), read('data/courses.json'))).toEqual([])
    const base = { catalog: { items: [], packs: [] }, stats: {}, config: { pro: { enabled: true } } }
    expect(() => generateData(base as never)).toThrow(/pro\.enabled/)
  })
  it('a Pix name over 25 characters or a city over 15 stops the build instead of being cut (support R6)', () => {
    expect(checkPixFields({ pix: { name: 'Herbert Vicente Cotta Julio' } })).toEqual([expect.stringContaining('has 27')])
    expect(checkPixFields({ pix: { city: 'Sao Jose dos Campos' } })).toEqual([expect.stringContaining('funding.pix.city')])
    // Accents and characters the code drops do not count.
    expect(checkPixFields({ pix: { name: 'José Antônio da Conceição', city: 'São Paulo' } })).toEqual([])
    expect(checkPixFields(undefined)).toEqual([])
    expect(checkPixFields(read('data/config.json').funding)).toEqual([])
    const base = { catalog: { items: [], packs: [] }, stats: {}, config: { funding: { pix: { key: 'apoio@example.org', name: 'Herbert Vicente Cotta Julio' } } } }
    expect(() => generateData(base as never)).toThrow(/funding\.pix\.name/)
  })
  it('npm: only version 3 or newer counts; without internet it is "not published"', async () => {
    const response = (version: string) => (async () => new Response(JSON.stringify({ version }))) as unknown as typeof fetch
    expect(await npmVersion(response('2.13.0'))).toBe('')
    expect(await npmVersion(response('3.0.1'))).toBe('3.0.1')
    expect(await npmVersion((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBe('')
  })
  it('GitHub: the stars and forks of the product repository, without a token; limit or no internet gives null counts', async () => {
    const asked: [string, RequestInit][] = []
    const reply = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        asked.push([url, init])
        return new Response(JSON.stringify(body), { status })
      }) as unknown as typeof fetch
    expect(PRODUCT_REPO).toBe('Howlks/specialist-gerenciador')
    expect(await repoStats(reply(200, { stargazers_count: 12, forks_count: 3 }))).toEqual({ repo: PRODUCT_REPO, stars: 12, forks: 3 })
    expect(asked[0]![0]).toBe('https://api.github.com/repos/Howlks/specialist-gerenciador')
    expect(JSON.stringify(asked[0]![1].headers)).not.toMatch(/authorization/i)
    expect(await repoStats(reply(403, { message: 'API rate limit exceeded' }))).toEqual({ repo: PRODUCT_REPO, stars: null, forks: null })
    expect(await repoStats(reply(200, { stargazers_count: -1, forks_count: 1.5 }))).toEqual({ repo: PRODUCT_REPO, stars: null, forks: null })
    expect(await repoStats((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toEqual({ repo: PRODUCT_REPO, stars: null, forks: null })
  })
  it('releases: version 3 or newer, no draft or pre-release, without the titles of the body; empty on any error, no token (news.md R3)', async () => {
    const asked: [string, RequestInit][] = []
    const reply = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        asked.push([url, init])
        return new Response(JSON.stringify(body), { status })
      }) as unknown as typeof fetch
    const body = '### New features · Novidades\n\n- **Bold** item\n- Other\n\n### How to install · Como instalar\n\n- irm x | iex\n'
    const url = (v: string) => `https://github.com/Howlks/specialist-gerenciador/releases/tag/v${v}`
    const list = [
      { tag_name: 'v3.21.0', published_at: '2026-12-12T04:20:35Z', html_url: url('3.21.0'), body },
      { tag_name: 'v3.22.0-beta', published_at: '2026-12-12T05:00:00Z', html_url: url('3.22.0-beta'), body },
      { tag_name: 'v3.20.1', published_at: '2026-12-12T04:00:00Z', html_url: url('3.20.1'), draft: true },
      { tag_name: 'v3.20.0', published_at: '2026-12-12T04:00:00Z', html_url: url('3.20.0'), prerelease: true },
      { tag_name: 'v2.9.0', published_at: '2026-10-01T00:00:00Z', html_url: url('2.9.0') },
      { tag_name: 'v3.19.0', published_at: 'ontem', html_url: url('3.19.0') },
      { tag_name: 'v3.18.0', published_at: '2026-12-11T00:00:00Z', html_url: 'https://evil.example/x' },
    ]
    expect(await releaseList(reply(200, list))).toEqual([{ version: '3.21.0', date: '2026-12-12', url: url('3.21.0') }])
    expect(asked[0]![0]).toBe('https://api.github.com/repos/Howlks/specialist-gerenciador/releases?per_page=30')
    expect(JSON.stringify(asked[0]![1].headers)).not.toMatch(/authorization/i)
    expect(await releaseList(reply(403, { message: 'API rate limit exceeded' }))).toEqual([])
    expect(await releaseList(reply(200, { message: 'not a list' }))).toEqual([])
    expect(await releaseList((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toEqual([])
  })
  it('contributors: code authors without bots, then the approved pack authors; null on any error, no token (community-hub.md R8)', async () => {
    const A = 'https://avatars.githubusercontent.com/u/'
    const code = [
      { login: 'HerbertJulio', avatar_url: `${A}1?v=4`, type: 'User' },
      { login: 'dependabot[bot]', avatar_url: `${A}2?v=4`, type: 'Bot' },
      { login: 'github-actions[bot]', avatar_url: `${A}3?v=4`, type: 'User' },
      { login: 'renovate', avatar_url: `${A}4?v=4`, type: 'Bot' },
      { login: 'ana', avatar_url: 'https://evil.example/a.png', type: 'User' },
    ]
    const packs = [{ author: { login: 'herbertjulio', avatar: `${A}1` } }, { author: { login: 'maria', avatar: `${A}9` } }, { author: { login: '' } }, { author: { login: 'bad login' } }]
    expect(mergeContributors(code, packs)).toEqual([
      { login: 'HerbertJulio', avatar: `${A}1?v=4`, roles: ['code', 'pack'] },
      { login: 'ana', avatar: '', roles: ['code'] },
      { login: 'maria', avatar: `${A}9`, roles: ['pack'] },
    ])
    expect(mergeContributors(Array.from({ length: 120 }, (_, i) => ({ login: `p${i}`, type: 'User' })))).toHaveLength(100)
    const asked: [string, RequestInit][] = []
    const reply = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        asked.push([url, init])
        return new Response(JSON.stringify(body), { status })
      }) as unknown as typeof fetch
    // Only the packs the showcase shows count: a title, a github.com address and an item still in the catalog.
    const ids = new Set(['ollama'])
    const shown = (login: string, extra: Record<string, unknown> = {}) => ({ title: 'Meu pack', url: 'https://github.com/Howlks/specialist-gerenciador/issues/1', items: ['ollama'], author: { login, avatar: `${A}9` }, ...extra })
    const community = {
      packs: [
        shown('herbertjulio'),
        shown('maria'),
        shown('gone', { items: ['left-the-catalog'] }),
        shown('no-title', { title: undefined }),
        shown('elsewhere', { url: 'https://evil.example/issues/1' }),
        shown('no-items', { items: 'ollama' }),
      ],
    }
    expect(shownPacks(community.packs, ids).map((p: { author: { login: string } }) => p.author.login)).toEqual(['herbertjulio', 'maria'])
    expect(shownPacks(undefined, ids)).toEqual([])
    expect(await contributorList(reply(200, code), 5000, PRODUCT_REPO, community, ids)).toHaveLength(3)
    expect(asked[0]![0]).toBe('https://api.github.com/repos/Howlks/specialist-gerenciador/contributors?per_page=100')
    expect(JSON.stringify(asked[0]![1].headers)).not.toMatch(/authorization/i)
    expect(await contributorList(reply(200, []), 5000, PRODUCT_REPO, community, ids)).toEqual([{ login: 'herbertjulio', avatar: `${A}9`, roles: ['pack'] }, { login: 'maria', avatar: `${A}9`, roles: ['pack'] }])
    expect(await contributorList(reply(200, []), 5000, PRODUCT_REPO, community)).toEqual([])
    expect(await contributorList(reply(403, { message: 'API rate limit exceeded' }), 5000, PRODUCT_REPO, community, ids)).toBeNull()
    expect(await contributorList(reply(200, { message: 'not a list' }))).toBeNull()
    expect(await contributorList((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeNull()
  })

  it('the Discussions categories: old Portuguese names, new English names, no token or an error (community-hub R6, R14)', async () => {
    const asked: [string, RequestInit][] = []
    const reply = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        asked.push([url, init])
        return new Response(JSON.stringify(body), { status })
      }) as unknown as typeof fetch
    const nodes = (list: [string, string, string][]) => ({ data: { repository: { discussionCategories: { nodes: list.map(([id, name, slug]) => ({ id, name, slug })) } } } })
    const old = nodes([['C1', 'Duvidas', 'duvidas'], ['C2', 'Ideias', 'ideias'], ['C3', 'Mostre seu setup', 'mostre-seu-setup'], ['C4', 'Novidades', 'novidades'], ['C5', 'Pacotes', 'pacotes']])
    expect(await discussionInfo(reply(200, old), 5000, PRODUCT_REPO, 'tk', 'C5')).toEqual({
      slugs: { questions: 'duvidas', ideas: 'ideias', showSetup: 'mostre-seu-setup', news: 'novidades', itemComments: 'pacotes' },
      giscusCategory: 'Pacotes',
    })
    expect(asked[0]![0]).toBe('https://api.github.com/graphql')
    expect(JSON.parse(String(asked[0]![1].body)).variables).toEqual({ owner: 'Howlks', name: 'specialist-gerenciador' })
    expect((asked[0]![1].headers as Record<string, string>).authorization).toBe('Bearer tk')
    // After the rename, whatever slug GitHub gave the new name; the giscus name follows the id.
    const renamed = nodes([['C1', 'Q&A', 'q-a'], ['C2', 'Ideas', 'ideas'], ['C3', 'Show and tell', 'show-and-tell'], ['C4', 'Announcements', 'announcements'], ['C5', 'Packs', 'pacotes']])
    expect(await discussionInfo(reply(200, renamed), 5000, PRODUCT_REPO, 'tk', 'C5')).toEqual({
      slugs: { questions: 'q-a', ideas: 'ideas', showSetup: 'show-and-tell', news: 'announcements', itemComments: 'pacotes' },
      giscusCategory: 'Packs',
    })
    // A category missing from the list keeps the new English slug; an unknown giscus id gives null.
    const some = await discussionInfo(reply(200, nodes([['C2', 'ideias', 'ideias']])), 5000, PRODUCT_REPO, 'tk', 'C9')
    expect(some).toEqual({ slugs: { questions: 'q-a', ideas: 'ideias', showSetup: 'show-and-tell', news: 'announcements', itemComments: 'packs' }, giscusCategory: null })
    // No token: nothing is asked. Any error: null, and the site uses the defaults.
    const before = asked.length
    expect(await discussionInfo(reply(200, old), 5000, PRODUCT_REPO, '', 'C5')).toBeNull()
    expect(asked.length).toBe(before)
    expect(await discussionInfo(reply(401, { message: 'Bad credentials' }), 5000, PRODUCT_REPO, 'tk')).toBeNull()
    expect(await discussionInfo(reply(200, { errors: [{ message: 'Resource not accessible by integration' }] }), 5000, PRODUCT_REPO, 'tk')).toBeNull()
    expect(await discussionInfo(reply(200, nodes([])), 5000, PRODUCT_REPO, 'tk')).toBeNull()
    expect(await discussionInfo((async () => { throw new Error('offline') }) as unknown as typeof fetch, 5000, PRODUCT_REPO, 'tk')).toBeNull()
  })
})

describe('config sent to the browser', () => {
  it('never carries the responsible party or the course keys', () => {
    const publicJson = JSON.stringify(buildPublicConfig(secretConfig, { version: '3.0.0' }))
    for (const s of Object.values(SECRETS)) expect(publicJson).not.toContain(s)
    expect(publicJson).not.toMatch(/"owner"|cnpj|supabase|sb_publishable/)
  })
  it('no ads or Pro for sale, the community repository has a default and npm only with a version', () => {
    const c = buildPublicConfig(secretConfig)
    expect(JSON.stringify(c)).not.toMatch(/anuncie|proUrl|proPreco|patrocinios|pro\.example/)
    expect(c.community.repository).toBe('Howlks/specialist-gerenciador')
    expect(c.npm.version).toBe('')
    expect(hasSupport(c)).toBe(true)
    expect(hasSupport(buildPublicConfig({ ...config, funding: { githubSponsors: '', pix: { key: '' }, others: [] } }))).toBe(false)
    // Pix and GitHub Sponsors are on in data/config.json.
    expect(hasSupport(buildPublicConfig(config))).toBe(true)
  })
  it('the manager port is an integer from 1 to 65535, otherwise 47821 (one-click R8)', () => {
    for (const port of [-1, 0, 70000, 3.5, 'abc', '', null, undefined]) expect(buildPublicConfig({ app: { port } }).app.port, String(port)).toBe(47821)
    expect(buildPublicConfig({ app: { port: 47822 } }).app.port).toBe(47822)
    expect(buildPublicConfig({ app: { port: '47823' } }).app.port).toBe(47823)
    expect(buildPublicConfig({ app: { port: 65535 } }).app.port).toBe(65535)
  })
})

describe('comments (giscus)', () => {
  it('on in the repository config, with the Packs category of this repository', () => {
    expect(config.community.giscus).toEqual({ repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDORV50oA', category: 'Packs', categoryId: 'DIC_kwDORV50oM4DMnDF' })
    expect(buildPublicConfig(config).community.giscus).toEqual(config.community.giscus)
    expect(giscusOn(buildPublicConfig(config))).toBe(true)
  })
  it('off with an empty config; on only with the four fields valid', () => {
    expect(giscusOn(buildPublicConfig({}))).toBe(false)
    expect(giscusOn(buildPublicConfig({ community: { giscus: { repo: '', repoId: '', category: '', categoryId: '' } } }))).toBe(false)
    const g = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', category: 'Pacotes', categoryId: 'DIC_kwDOabc123' }
    expect(giscusOn(buildPublicConfig({ community: { giscus: g } }))).toBe(true)
    expect(giscusOn(buildPublicConfig({ community: { giscus: { ...g, categoryId: '' } } }))).toBe(false)
    expect(buildPublicConfig({ community: { giscus: { ...g, repo: 'x; y' } } }).community.giscus.repo).toBe('')
  })
})

describe('catalog ids', () => {
  const catalog = read('data/catalog.json')
  const withId = (id: string) => ({ ...catalog, items: catalog.items.map((m: Record<string, unknown>, i: number) => (i ? m : { ...m, id })) })
  const errors = (id: string) => validateCatalog({ catalog: withId(id), stats: null }).filter((e: string) => e.startsWith(`item ${id}:`) && /id "/.test(e))
  it('refuses an id that starts like a setup or profile code (sa-, sap-, pac-, plug-), in any case', () => {
    for (const id of ['sa-tools', 'sap-x', 'SAP-x', 'pac-video', 'plug-x', 'SA-tools', 'Plug-x']) {
      expect(errors(id).length, id).toBeGreaterThan(0)
    }
    expect(isSetupCode('sa-tools')).toBe(true)
  })
  it('accepts a regular id and refuses a format the setup code cannot read', () => {
    expect(errors('samba-tools')).toEqual([])
    expect(errors('pacman')).toEqual([])
    expect(errors('sapo')).toEqual([])
    expect(errors('Com Espaço').length).toBeGreaterThan(0)
    const pack = { ...catalog, packs: [{ ...catalog.packs[0], id: 'sa-pack' }, ...catalog.packs.slice(1)] }
    expect(validateCatalog({ catalog: pack, stats: null }).join()).toMatch(/pack sa-pack: id "sa-pack" não pode começar/)
  })
})

describe('equivalents (manager/system-tips.md R18)', () => {
  const catalog = read('data/catalog.json')
  const [first, second] = catalog.items as { id: string }[]
  const withList = (equivalents: unknown) => ({ ...catalog, items: catalog.items.map((m: object, i: number) => (i ? m : { ...m, equivalents })) })
  const errors = (equivalents: unknown) => validateCatalog({ catalog: withList(equivalents), stats: null }).filter((e: string) => e.includes('"equivalents"'))
  it('refuses an empty list, a repeated id, the item itself and an id outside the catalog', () => {
    for (const bad of [[], 'x', [1], [second!.id, second!.id], [first!.id], ['not-in-the-catalog']]) expect(errors(bad), JSON.stringify(bad)).toHaveLength(1)
  })
  it('accepts another item, and the list reaches the public catalog', () => {
    expect(errors([second!.id])).toEqual([])
    const pub = buildPublicCatalog({ catalog: withList([second!.id]), stats: read('data/stats.json'), config })
    expect(pub.items.find((m: { id: string }) => m.id === first!.id)).toMatchObject({ equivalents: [second!.id] })
  })
})

describe('catalog without its top-level lists (catalog-validation R15)', () => {
  it('lists what is missing instead of throwing', () => {
    expect(() => validateCatalog({ catalog: {}, stats: null })).not.toThrow()
    expect(validateCatalog({ catalog: {}, stats: null })).toEqual([
      'falta a lista "items"', 'falta a lista "packs"', 'falta o mapa "kinds"', 'falta o mapa "categories"', 'falta o mapa "environments"', 'falta o mapa "prerequisites"',
    ])
    expect(validateCatalog({ catalog: null, stats: null })).toEqual(['o catálogo não é um objeto JSON'])
    const catalog = read('data/catalog.json')
    expect(validateCatalog({ catalog: { ...catalog, items: [null, ...catalog.items.slice(1)], packs: [7] }, stats: {} })).toEqual([
      'falta o mapa "repos" em data/stats.json', 'item 1: não é um objeto', 'pack 1: não é um objeto',
    ])
  })
  it('an item whose repository has no star count (never found) is refused (catalog-validation R4)', () => {
    const catalog = read('data/catalog.json')
    const stats = read('data/stats.json')
    const repo = catalog.items[0].repo
    const statsErrors = (entry: unknown) => validateCatalog({ catalog: catalog, stats: { ...stats, repos: { ...stats.repos, [repo]: entry } } }).filter((e: string) => /estatísticas/.test(e))
    expect(statsErrors(stats.repos[repo])).toEqual([])
    const refused = [`item ${catalog.items[0].id}: sem estatísticas para ${repo} (repositório não encontrado?)`]
    expect(statsErrors({})).toEqual(refused)
    expect(statsErrors(undefined)).toEqual(refused)
    expect(statsErrors({ stars: '10' })).toEqual(refused)
  })
  it('stops the data build with the list', () => {
    expect(() => generateData({ catalog: { version: 1 }, stats: read('data/stats.json'), config })).toThrow(/falta a lista "items"/)
  })
})

describe('item level (catalog-format R13)', () => {
  const catalog = read('data/catalog.json')
  const levelErrors = (lvl: string, cat = catalog) => validateCatalog({ catalog: { ...cat, items: [{ ...cat.items[0], lvl }, ...cat.items.slice(1)] }, stats: null }).filter((e: string) => /nível/.test(e))
  it('is one of the keys of en.levels, each with its Portuguese name in levels', () => {
    expect(Object.keys(catalog.en.levels)).toEqual(['easy', 'medium', 'advanced'])
    expect(catalog.levels).toEqual({ easy: 'Fácil', medium: 'Médio', advanced: 'Avançado' })
    expect(levelErrors('medium')).toEqual([])
    expect(levelErrors('Médio')).toEqual([`item ${catalog.items[0].id}: nível "Médio" não está em en.levels (easy, medium, advanced)`])
    const { advanced: _, ...pt } = catalog.levels
    expect(levelErrors('medium', { ...catalog, levels: pt })).toEqual(['nível advanced: falta o nome em português em levels'])
    expect(levelErrors('toString')).toHaveLength(1)
  })
  it('is free text only in a catalog without en.levels', () => {
    const { levels: _, ...en } = catalog.en
    expect(levelErrors('Qualquer', { ...catalog, en })).toEqual([])
  })
})

describe('filter fields in the catalog', () => {
  it('uses, AIs, access, offline and disk only with known values', () => {
    expect(validateFilters({ uses: ['data'], targets: ['cursor'], access: 'key', offline: 1, disk: 40 }, 'item x')).toEqual([])
    const errors = validateFilters({ uses: ['data', 'data'], targets: ['lynx'], access: 'grátis', offline: 'sim', disk: -1 }, 'item x').join('\n')
    for (const field of ['uses', 'targets', 'access', 'offline', 'disk']) expect(errors).toContain(`"${field}"`)
  })
})

describe('data build inputs (data-pipeline R3)', () => {
  it('a file with invalid JSON is named in the error, courses.json included', () => {
    const root = mkdtempSync(join(tmpdir(), 'sa-dados-'))
    const files = ['catalog.json', 'stats.json', 'config.json', 'courses.json']
    try {
      mkdirSync(join(root, 'data'))
      for (const f of files) writeFileSync(join(root, 'data', f), readFileSync(join(ROOT, 'data', f)))
      expect(readInputs(root).courses).toEqual(read('data/courses.json'))
      writeFileSync(join(root, 'data', 'courses.json'), '{ "version": 1, ')
      expect(() => readInputs(root)).toThrow(/^data\/courses\.json: JSON inválido \(/)
      writeFileSync(join(root, 'data', 'catalog.json'), '{')
      expect(() => readInputs(root)).toThrow(/^data\/catalog\.json: JSON inválido/)
      unlinkSync(join(root, 'data', 'courses.json'))
      writeFileSync(join(root, 'data', 'catalog.json'), readFileSync(join(ROOT, 'data', 'catalog.json')))
      expect(readInputs(root).courses).toBeUndefined()
    } finally {
      for (const f of files) if (existsSync(join(root, 'data', f))) unlinkSync(join(root, 'data', f))
      rmdirSync(join(root, 'data'))
      rmdirSync(root)
    }
  })
  it('main reads the inputs inside the try, so a broken file ends in "Dados parados"', () => {
    const source = readFileSync(join(ROOT, 'scripts', 'data.mjs'), 'utf8')
    const body = source.slice(source.indexOf('export async function main'))
    expect(body.indexOf('readInputs()')).toBeGreaterThan(body.indexOf('try {'))
    expect(body.indexOf('readInputs()')).toBeLessThan(body.indexOf('Dados parados'))
    // data/community.json too: its read is inside a try that also ends in "Dados parados".
    const read = body.indexOf('readJson("data/community.json"')
    expect(read).toBeGreaterThan(body.indexOf('try {', body.indexOf('readInputs()')))
    expect(body.indexOf('Dados parados', read)).toBeGreaterThan(read)
  })
})

describe('newsletters in the data build (weekly-newsletter R9, R11; data-pipeline R25)', () => {
  const inputs = { catalog: read('data/catalog.json'), stats: read('data/stats.json'), config }
  const site = String(config.brand.url).replace(/\/$/, '')
  const here = read('data/catalog.json').items[0].id as string
  const pack = read('data/catalog.json').packs[0].id as string
  const issue = (week: string, header: string, body: string) => ({ name: `${week}.md`, text: `---\nweek: ${week}\n${header}\n---\n\n${body}` })
  const body = [
    `- [Fica](${site}/items/${here}) e [Saiu](${site}/items/nao-existe-mais)`,
    `- [Pack](${site}/packs/${pack}/) e [Pack que saiu](${site}/packs/nao-existe-mais?lang=pt)`,
    `- [Fora](https://github.com/items/nao-existe-mais) e [Explorar](${site}/explore)`,
    '',
  ].join('\n')

  it('keeps the published files, newest first, with their blocks; a draft never goes in', () => {
    const { newsletter } = generateData({
      ...inputs,
      newsletters: [
        issue('2026-W49', 'title: Antiga\ntitleEn: Old\npublished: true', 'Texto.\n'),
        issue('2026-W51', 'title:\ntitleEn:\npublished: false', '## Segurança\n'),
        issue('2026-W50', 'title: Nova\ntitleEn:\npublished: yes', body),
      ],
    })
    expect(newsletter.issues.map((i: { week: string }) => i.week)).toEqual(['2026-W50', '2026-W49'])
    expect(newsletter.issues[1]).toEqual({ week: '2026-W49', title: 'Antiga', titleEn: 'Old', blocks: [{ type: 'paragraph', content: [{ text: 'Texto.' }] }] })
    // A link to the page of an item or pack the catalog no longer has loses its address; any other link stays.
    expect(newsletter.issues[0].blocks).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          [{ text: 'Fica', href: `${site}/items/${here}` }, { text: ' e ' }, { text: 'Saiu' }],
          [{ text: 'Pack', href: `${site}/packs/${pack}/` }, { text: ' e ' }, { text: 'Pack que saiu' }],
          [{ text: 'Fora', href: 'https://github.com/items/nao-existe-mais' }, { text: ' e ' }, { text: 'Explorar', href: `${site}/explore` }],
        ],
      },
    ])
  })

  it('no file and no folder give an empty list', () => {
    expect(generateData(inputs).newsletter).toEqual({ issues: [] })
    expect(generateData({ ...inputs, newsletters: [] }).newsletter).toEqual({ issues: [] })
  })

  it('stops with the file named when a file breaks a rule', () => {
    const bad = [issue('2026-W50', 'title:\npublished: true', 'Texto.\n'), { name: 'rascunho.md', text: 'x' }]
    expect(() => generateData({ ...inputs, newsletters: bad })).toThrow(/2 problema\(s\):\n- data\/newsletter\/2026-W50\.md: `published: true` with an empty `title`\n- data\/newsletter\/rascunho\.md: the file name is not an ISO week/)
  })

  it('reads the .md files of data/newsletter, in name order, and nothing else of the folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'sa-newsletter-'))
    const files = ['catalog.json', 'stats.json', 'config.json']
    const folder = join(root, 'data', 'newsletter')
    try {
      mkdirSync(join(root, 'data'))
      for (const f of files) writeFileSync(join(root, 'data', f), readFileSync(join(ROOT, 'data', f)))
      expect(readInputs(root).newsletters).toEqual([])
      mkdirSync(folder)
      writeFileSync(join(folder, '2026-W51.md'), 'b')
      writeFileSync(join(folder, '2026-W50.md'), 'a')
      writeFileSync(join(folder, 'notes.txt'), 'c')
      expect(readInputs(root).newsletters).toEqual([{ name: '2026-W50.md', text: 'a' }, { name: '2026-W51.md', text: 'b' }])
      // The extension in capitals is read too, so that the build stops on the file by its name instead of skipping it.
      writeFileSync(join(folder, '2026-W52.MD'), 'd')
      expect(readInputs(root).newsletters.map((n: { name: string }) => n.name)).toEqual(['2026-W50.md', '2026-W51.md', '2026-W52.MD'])
      expect(() => generateData({ ...inputs, newsletters: readInputs(root).newsletters.slice(2) })).toThrow(/data\/newsletter\/2026-W52\.MD: the file name is not an ISO week/)
      // An entry named .md that is not a file stops the reading, with its name.
      mkdirSync(join(folder, '2026-W53.md'))
      expect(() => readInputs(root)).toThrow(/^data\/newsletter\/2026-W53\.md: not a file$/)
    } finally {
      if (existsSync(join(folder, '2026-W53.md'))) rmdirSync(join(folder, '2026-W53.md'))
      for (const f of ['2026-W50.md', '2026-W51.md', '2026-W52.MD', 'notes.txt']) if (existsSync(join(folder, f))) unlinkSync(join(folder, f))
      if (existsSync(folder)) rmdirSync(folder)
      for (const f of files) if (existsSync(join(root, 'data', f))) unlinkSync(join(root, 'data', f))
      rmdirSync(join(root, 'data'))
      rmdirSync(root)
    }
  })

  it('a data/newsletter that is not a folder stops the reading, with its name', () => {
    const root = mkdtempSync(join(tmpdir(), 'sa-newsletter-'))
    const files = ['catalog.json', 'stats.json', 'config.json']
    try {
      mkdirSync(join(root, 'data'))
      for (const f of files) writeFileSync(join(root, 'data', f), readFileSync(join(ROOT, 'data', f)))
      writeFileSync(join(root, 'data', 'newsletter'), 'x')
      expect(() => readInputs(root)).toThrow(/^data\/newsletter: cannot be read \(ENOTDIR\)$/)
    } finally {
      for (const f of [...files, 'newsletter']) if (existsSync(join(root, 'data', f))) unlinkSync(join(root, 'data', f))
      rmdirSync(join(root, 'data'))
      rmdirSync(root)
    }
  })

  it('gonePage: only the page of an item or pack of this site that the catalog does not have is gone', () => {
    const catalog = { items: [{ id: 'alpha' }, { id: 'a b' }], packs: [{ id: 'tres' }] }
    const there = ['/items/alpha', '/items/alpha/', '/items/alpha.html', '/items/alpha?lang=pt', '/items/alpha#x', '/items/a%20b', '/items/%61lpha', '/packs/tres', '/packs/tres/?lang=pt#x']
    // An id the catalog does not have, an item id asked as a pack and the other way round, and an id with a broken `%`.
    const gone = ['/items/beta', '/items/beta/', '/items/beta.html', '/items/beta?lang=pt#x', '/packs/alpha', '/items/tres', '/items/%zz']
    // Not the page of an item or pack: nothing to say about it.
    const other = ['', '/', '/items', '/items/', '/items/beta/extra', '/explore', '/x/items/beta', '/Items/beta', '/packs']
    for (const site of ['https://site.example', 'https://site.example/', 'https://SITE.example', 'https://site.example:443///']) {
      const check = gonePage(site, catalog)
      for (const path of there) expect(check(`https://site.example${path}`), `${site} ${path}`).toBe(false)
      for (const path of gone) expect(check(`https://site.example${path}`), `${site} ${path}`).toBe(true)
      for (const path of other) expect(check(`https://site.example${path}`), `${site} ${path}`).toBe(false)
      // The host in another letter case and the port of https are the same site.
      expect(check('https://SITE.Example:443/items/beta')).toBe(true)
      expect(check('https://SITE.Example:443/items/alpha')).toBe(false)
      // Another site, even one whose address starts the same, another port and another scheme.
      for (const href of ['https://site.example.evil.example/items/beta', 'https://site.examples/items/beta', 'https://site.example:8443/items/beta', 'http://site.example/items/beta', 'https://github.com/items/beta', 'not an address']) expect(check(href), href).toBe(false)
    }
    // A site under a path: only the pages under that path are its pages.
    const under = gonePage('https://site.example/base/', catalog)
    expect(under('https://site.example/base/items/beta')).toBe(true)
    expect(under('https://site.example/base/items/alpha')).toBe(false)
    expect(under('https://site.example/items/beta')).toBe(false)
    expect(under('https://site.example/basement/items/beta')).toBe(false)
    expect(under('https://site.example/abcd/items/beta')).toBe(false)
    // Without an address that reads as a URL, the site has no page to lose.
    for (const site of ['', undefined, null, 'site.example', '/']) expect(gonePage(site, catalog)('https://site.example/items/beta'), String(site)).toBe(false)
  })

  it('main writes catalog/newsletter.json, and the site refuses to build without it', () => {
    const source = readFileSync(join(ROOT, 'scripts', 'data.mjs'), 'utf8')
    expect(source).toContain('write("catalog/newsletter.json", output.newsletter);')
    expect(readFileSync(join(ROOT, 'apps', 'web', 'scripts', 'prepare.mjs'), 'utf8')).toContain('"community.json", "newsletter.json", "tips.json", "numbers.json"]')
    expect(readFileSync(join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/)).toContain('catalog/newsletter.json')
  })
})

it('the data script exports its entry point as main, the name scripts/build.mjs imports', () => {
  expect(typeof main).toBe('function')
  expect(readFileSync(join(ROOT, 'scripts', 'build.mjs'), 'utf8')).toContain('import { main } from "./data.mjs"')
})

describe('community feed (routes-and-static-export R3, community-showcase R22)', () => {
  it('/community.json serves catalog/community.json: English keys, version 1, generatedAt and the packs the showcase shows', async () => {
    const { GET } = await import('@/app/community.json/route')
    const { toFeedPack } = await import('@specialist-agent/core/community')
    const res = GET()
    expect(res.headers.get('content-type')).toContain('application/json')
    const served = JSON.parse(await res.text())
    expect(served).toEqual(read('catalog/community.json'))
    expect(Object.keys(served)).toEqual(['version', 'generatedAt', 'packs', 'profiles'])
    expect(Number.isNaN(Date.parse(served.generatedAt))).toBe(false)
    const itemIds = new Set<string>(read('catalog/catalog.json').items.map((m: { id: string }) => m.id))
    expect(served.packs).toEqual(shownPacks(read('data/community.json').packs, itemIds).map(toFeedPack))
    const { readCommunityProfiles } = await import('@specialist-agent/core/profile-showcase')
    expect(served.profiles).toEqual(readCommunityProfiles(read('data/community.json'), read('catalog/catalog.json')).map(({ profile: _profile, ...entry }) => entry))
  })
})

describe('public numbers (routes-and-static-export R3, numbers-dashboard R9)', () => {
  it('/numbers.json serves the weekly file as the Action saved it, with public counts only', async () => {
    const { GET } = await import('@/app/numbers.json/route')
    const res = GET()
    expect(res.headers.get('content-type')).toContain('application/json')
    const served = JSON.parse(await res.text())
    expect(served).toEqual(read('data/numbers.json'))
    expect(served.version).toBe(1)
    const allowed = ['week', 'at', 'npm', 'releases', 'releasesThisWeek', 'stars', 'forks', 'openIssues', 'packsSubmitted', 'packsApproved', 'items', 'packs']
    for (const week of served.weeks) expect(Object.keys(week).filter((k) => !allowed.includes(k))).toEqual([])
    expect(readFileSync(join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/)).toContain('catalog/numbers.json')
  })
})

describe('community tips (routes-and-static-export R3, community-tips R11, R12)', () => {
  it('/tips.json serves catalog/tips.json: version 1, generatedAt, enabled, repository and the checked tips', async () => {
    const { GET } = await import('@/app/tips.json/route')
    const { readTips } = await import('@specialist-agent/core/community-tips')
    const res = GET()
    expect(res.headers.get('content-type')).toContain('application/json')
    const served = JSON.parse(await res.text())
    expect(served).toEqual(read('catalog/tips.json'))
    expect(Object.keys(served)).toEqual(['version', 'generatedAt', 'enabled', 'repository', 'tips'])
    expect(Number.isNaN(Date.parse(served.generatedAt))).toBe(false)
    expect(served.enabled).toBe(read('data/config.json').community.tips === true)
    expect(readTips(served).tips).toEqual(served.tips)
    expect(readFileSync(join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/)).toContain('catalog/tips.json')
    const pkg = readFileSync(join(ROOT, 'packages', 'cli', 'scripts', 'package.mjs'), 'utf8')
    expect(pkg).toContain("const TIPS = join(ROOT, 'catalog', 'tips.json')")
    expect(pkg).toContain("if (existsSync(TIPS)) copyFileSync(TIPS, join(DIST, 'tips.json'))")
    // Built without the data build (the install test, the release), the package ships tips turned off.
    expect(pkg).toContain("enabled: false")
  })
})

describe('pack covers (site/pack-cover.md)', () => {
  type PublicPack = { id: string; theme: string; cover?: string }
  const catalog = read('data/catalog.json')
  const first: PublicPack = catalog.packs[0]
  const theme = Object.keys(catalog.themes)[0]
  // The first 24 bytes of a PNG: the signature, then the IHDR chunk with the width and the height.
  const png = (width = 1200, height = 630) => {
    const head = Buffer.alloc(24)
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head)
    head.writeUInt32BE(13, 8)
    head.write('IHDR', 12, 'latin1')
    head.writeUInt32BE(width, 16)
    head.writeUInt32BE(height, 20)
    return head
  }
  const cover = (name: string, over: object = {}) => ({ name, bytes: 50_000, head: png(), file: true, ...over })
  const problems = (...covers: object[]) => validateCatalog({ catalog: catalog, stats: null, covers }).filter((e: string) => e.startsWith('covers/'))

  it('a pack cover and a theme cover with the right name, size and weight pass (R1)', () => {
    expect(problems(cover(`${first.id}.png`), cover(`theme-${theme}.png`), cover(`${catalog.packs[1].id}.png`, { bytes: COVER_MAX_BYTES }))).toEqual([])
    expect(COVER_MAX_BYTES).toBe(200 * 1024)
  })
  it('stops on a name that is neither a pack id nor theme-<theme> (R2)', () => {
    expect(problems(cover('nao-existe.png'))).toEqual([`covers/nao-existe.png: the name is neither a pack id nor theme-<theme> (themes: ${Object.keys(catalog.themes).join(', ')})`])
    expect(problems(cover('theme-nao-existe.png')).join()).toMatch(/^covers\/theme-nao-existe\.png: the name is neither a pack id nor theme-<theme>/)
    // The old Portuguese prefix and a name in capitals are not theme covers either.
    expect(problems(cover(`tema-${theme}.png`), cover(`Theme-${theme}.png`))).toHaveLength(2)
  })
  it('stops on an image that is not 1200 by 630 (R2)', () => {
    expect(problems(cover(`${first.id}.png`, { head: png(1200, 628) }))).toEqual([`covers/${first.id}.png: 1200 by 628 pixels; a cover is 1200 by 630`])
    expect(problems(cover(`theme-${theme}.png`, { head: png(630, 1200) }))).toEqual([`covers/theme-${theme}.png: 630 by 1200 pixels; a cover is 1200 by 630`])
  })
  it('stops on a file over 200 KB (R2)', () => {
    expect(problems(cover(`${first.id}.png`, { bytes: COVER_MAX_BYTES + 1 }))).toEqual([`covers/${first.id}.png: 201 KB; the limit is 200 KB`])
  })
  it('stops on a file that is not PNG: another extension, another content or a folder (R2)', () => {
    expect(problems(cover(`${first.id}.jpg`))).toEqual([`covers/${first.id}.jpg: a cover is a .png file, with the extension in lowercase`])
    expect(problems(cover(`${first.id}.PNG`))).toEqual([`covers/${first.id}.PNG: a cover is a .png file, with the extension in lowercase`])
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)])
    expect(problems(cover(`${first.id}.png`, { head: jpeg }))).toEqual([`covers/${first.id}.png: not a PNG image`])
    expect(problems(cover(`${first.id}.png`, { head: png().subarray(0, 20) }))).toEqual([`covers/${first.id}.png: not a PNG image`])
    expect(problems(cover(`${first.id}.png`, { file: false, head: Buffer.alloc(0) }))).toEqual([`covers/${first.id}.png: a cover is a file, not a folder`])
  })
  it('lists every problem, and a pack id that is a theme cover name is refused (R2)', () => {
    expect(problems(cover('nao-existe.png'), cover(`${first.id}.png`, { head: png(100, 100), bytes: COVER_MAX_BYTES + 1 }))).toHaveLength(3)
    const clash = { ...catalog, packs: [{ ...first, id: `theme-${theme}` }, ...catalog.packs.slice(1)] }
    expect(coverProblems([], clash)).toEqual([`pack theme-${theme}: the id is the cover name of the theme "${theme}" (covers/theme-${theme}.png); pick another id`])
  })
  it('without the covers the catalog check reads no cover, and the data build stops with the list (R2)', () => {
    expect(validateCatalog({ catalog: catalog, stats: read('data/stats.json') })).toEqual([])
    // A catalog the real folder would refuse (a pack id that is a theme cover name): nothing about covers comes back.
    const clash = { ...catalog, packs: [{ ...first, id: `theme-${theme}` }, ...catalog.packs.slice(1)] }
    expect(coverProblems(readCovers(), clash).length).toBeGreaterThan(0)
    expect(validateCatalog({ catalog: clash, stats: null }).filter((e: string) => e.includes('cover'))).toEqual([])
    expect(() => generateData({ catalog: catalog, stats: read('data/stats.json'), config, covers: [cover('nao-existe.png')] })).toThrow(/covers\/nao-existe\.png: the name is neither/)
  })
  it('pngSize reads the width and the height of a PNG and nothing of another file', () => {
    expect(pngSize(png(1200, 630))).toEqual({ width: 1200, height: 630 })
    expect(pngSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(pngSize(Buffer.alloc(0))).toBeNull()
  })
  it('readCovers reads the name, the weight and the first bytes of each file; a dot name is skipped and a missing folder has none (R1)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sa-covers-'))
    const names = ['b.png', 'a.txt', '.DS_Store']
    try {
      writeFileSync(join(dir, 'b.png'), Buffer.concat([png(), Buffer.alloc(100)]))
      writeFileSync(join(dir, 'a.txt'), 'oi')
      writeFileSync(join(dir, '.DS_Store'), 'x')
      mkdirSync(join(dir, 'c'))
      const list = readCovers(dir)
      expect(list.map((c: { name: string }) => c.name)).toEqual(['a.txt', 'b.png', 'c'])
      expect(list[1]).toMatchObject({ name: 'b.png', bytes: 124, file: true })
      expect(pngSize(list[1].head)).toEqual({ width: 1200, height: 630 })
      expect(list[2]).toMatchObject({ name: 'c', file: false })
      expect(readCovers(join(dir, 'nao-existe'))).toEqual([])
    } finally {
      for (const n of names) unlinkSync(join(dir, n))
      rmdirSync(join(dir, 'c'))
      rmdirSync(dir)
    }
  })
  it('the covers of the repository pass, and every pack of the real catalog gets the cover the files give it (R1, R3)', () => {
    const real = readCovers()
    expect(coverProblems(real, catalog)).toEqual([])
    const names = new Set(real.map((c: { name: string }) => c.name))
    for (const p of read('catalog/catalog.json').packs as PublicPack[]) {
      const expected = names.has(`${p.id}.png`) ? `/covers/${p.id}.png` : names.has(`theme-${p.theme}.png`) ? `/covers/theme-${p.theme}.png` : undefined
      expect(p.cover, p.id).toBe(expected)
    }
  })
  it('the build writes the cover of each pack: its own, otherwise its theme\'s, otherwise none (R3)', () => {
    const inputs = { catalog: catalog, stats: read('data/stats.json'), config }
    const packs: PublicPack[] = generateData({ ...inputs, covers: [cover(`${first.id}.png`), cover(`theme-${first.theme}.png`)] }).catalog.packs
    expect(packs.find((p) => p.id === first.id)!.cover).toBe(`/covers/${first.id}.png`)
    const sameTheme = packs.filter((p) => p.theme === first.theme && p.id !== first.id)
    expect(sameTheme.length).toBeGreaterThan(0)
    for (const p of sameTheme) expect(p.cover).toBe(`/covers/theme-${first.theme}.png`)
    const otherThemes = packs.filter((p) => p.theme !== first.theme)
    expect(otherThemes.length).toBeGreaterThan(0)
    for (const p of otherThemes) expect(p).not.toHaveProperty('cover')
    // Without the covers, no pack gets one.
    for (const p of generateData(inputs).catalog.packs) expect(p).not.toHaveProperty('cover')
  })
  it('a cover written by hand in the catalog is refused: only the files decide it (R3)', () => {
    const hand = { ...catalog, packs: [{ ...first, cover: 'https://example.com/x.png' }, ...catalog.packs.slice(1)] }
    expect(validateCatalog({ catalog: hand, stats: null }).filter((e: string) => e.includes('"cover"'))).toEqual([`pack ${first.id}: "cover" is not written in the catalog; it comes from the file in apps/web/public/covers`])
    // Called outside the data build (no check before it), the public catalog still never carries that one.
    const direct = (covers?: object[]) => buildPublicCatalog({ catalog: hand, stats: read('data/stats.json'), config, covers }).packs.find((p: PublicPack) => p.id === first.id)
    expect(direct()).not.toHaveProperty('cover')
    expect(direct([cover(`theme-${first.theme}.png`)]).cover).toBe(`/covers/theme-${first.theme}.png`)
  })
  it('the size the site writes on the picture is the size of a cover, and /og.png has it too (R1, R5)', () => {
    expect(COVER_SIZE).toEqual({ width: COVER_WIDTH, height: COVER_HEIGHT })
    expect(pngSize(readFileSync(join(ROOT, 'apps', 'web', 'public', 'og.png')).subarray(0, 24))).toEqual(COVER_SIZE)
  })
})

describe('reference setups in the build (core/reference-setups.md R1 to R4)', () => {
  const catalog = read('data/catalog.json')
  const real = catalog.packs.filter((p: { source?: unknown }) => p.source)
  const one = real[0]
  const withPack = (over: object, cat = catalog) => ({ ...cat, packs: [...cat.packs.filter((p: { id: string }) => p.id !== one.id), { ...one, ...over }] })
  const errors = (over: object, today = new Date('2026-12-12T12:00:00Z')) => validateCatalog({ catalog: withPack(over), stats: null, today }).filter((e: string) => e.startsWith(`pack ${one.id}:`))
  it('the real catalog has reference setups and passes, with the theme at the end in both languages', () => {
    expect(real.length).toBeGreaterThanOrEqual(1)
    expect(validateCatalog({ catalog: catalog, stats: null, today: new Date('2026-12-12T12:00:00Z') })).toEqual([])
    expect(Object.keys(catalog.themes).at(-1)).toBe('reference')
    expect(Object.keys(catalog.en.themes).at(-1)).toBe('reference')
    for (const p of real) {
      expect(p.source.url.startsWith('https://')).toBe(true)
      expect(p.theme).toBe('reference')
      expect(p.mods.length).toBeGreaterThanOrEqual(2)
    }
  })
  it('each wrong source, summary or list stops the build', () => {
    const src = one.source
    expect(errors({ source: { ...src, url: 'http://example.com' } }).join()).toMatch(/source\.url/)
    expect(errors({ source: { ...src, url: 'https://me:pw@example.com' } }).join()).toMatch(/source\.url/)
    expect(errors({ source: { ...src, url: 'https://192.168.0.1/x' } }).join()).toMatch(/source\.url/)
    expect(errors({ source: { ...src, url: 'https://intranet/x' } }).join()).toMatch(/source\.url/)
    expect(errors({ source: { ...src, extra: 'x' } }).join()).toMatch(/source\.extra/)
    expect(errors({ source: { ...src, checked: '2026-13-01' } }).join()).toMatch(/real date/)
    expect(errors({ source: { ...src, checked: '2026-12-13' } }).join()).toMatch(/after today/)
    expect(errors({ summary: 'curto' }).join()).toMatch(/"summary"/)
    expect(errors({ en: { ...one.en, summary: undefined } }).join()).toMatch(/en\.summary/)
    expect(errors({ house: 1 }).join()).toMatch(/in-house/)
    expect(errors({ missing: Array.from({ length: 9 }, (_, i) => `tool ${i}`) }).join()).toMatch(/"missing"/)
    expect(errors({ source: undefined }).join()).toMatch(/only for a reference setup/)
    expect(errors({}).length).toBe(0)
  })
  it('a pack without a source with the reference theme, or a theme out of place, is refused', () => {
    const plain = { ...catalog.packs.find((p: { source?: unknown }) => !p.source), theme: 'reference' }
    const cat = { ...catalog, packs: [...catalog.packs.filter((p: { id: string }) => p.id !== plain.id), plain] }
    expect(validateCatalog({ catalog: cat, stats: null }).join()).toMatch(/theme "reference" is only for a reference setup/)
    const { reference, ...rest } = catalog.themes
    expect(validateCatalog({ catalog: { ...catalog, themes: { reference, ...rest } }, stats: null }).join()).toMatch(/"reference" must be the last theme/)
  })
  it('the build clock decides: a source checked after it stops the build, a stale one (181 days) does not', () => {
    const inputs = { catalog: read('data/catalog.json'), stats: read('data/stats.json'), config, covers: readCovers() }
    expect(() => generateData({ ...inputs, now: new Date('2026-12-01T12:00:00Z') })).toThrow(/after today/)
    expect(() => generateData({ ...inputs, now: new Date('2027-06-11T12:00:00Z') })).not.toThrow()
  })
})