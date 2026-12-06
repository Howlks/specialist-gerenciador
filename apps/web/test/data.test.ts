import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRODUCT_REPO, checkPixFields, checkSupportConfig, contributorList, discussionInfo, generateData, main, mergeContributors, npmVersion, readInputs, repoStats, shownPacks } from '../../../scripts/data.mjs'
import { validateCatalog, validateFilters } from '../../../scripts/validate.mjs'
import { isSetupCode } from '@specialist-agent/core/codes'
import { checkCoursesConfig, checkSalesConfig, youTubeId, buildPublicCourses, validateCourses } from '../../../scripts/courses.mjs'
import { buildAppFeed, githubOf } from '../../../scripts/feed-app.mjs'
import { giscusOn, buildPublicConfig, hasSupport } from '@/lib/config'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const config = read('data/config.json')
const SECRETS = { nome: 'Pessoa Secreta', cnpj: '00.000.000/0001-00', email: 'secreto@exemplo.com' }
const secretConfig = {
  ...config,
  responsavel: SECRETS,
  apoio: { githubSponsors: 'fulano', pix: { chave: 'chave-secreta', nome: 'X', cidade: 'Y' } },
  cursos: { ...config.cursos, supabaseAnonKey: 'sb_publishable_x', supabaseUrl: 'https://abc.supabase.co' },
  // Leftovers of old configs (ad, paid sponsorship and Pro for sale) never reach the feed or the site.
  patrocinios: [{ nome: 'Ativo', url: 'https://a.example', texto: 'Oi', contrato: 'privado' }],
  anuncieEmail: 'anuncie@exemplo.com',
  pro: { nome: 'Pro', proUrl: 'https://pro.example', proPreco: 'R$ 1' },
}

describe('data build', () => {
  const data = generateData({ catalogo: read('data/catalogo.json'), estatisticas: read('data/estatisticas.json'), config, cursos: read('data/cursos.json'), agora: new Date('2026-11-01T12:00:00Z') })
  it('catalog with every item and pack, equal to catalog/catalog.json', () => {
    expect(data.catalogo.itens).toHaveLength(read('data/catalogo.json').itens.length)
    expect(data.catalogo.pacotes).toHaveLength(read('data/catalogo.json').pacotes.length)
    expect(data.catalogo).toEqual(read('catalog/catalog.json'))
  })
  it('stops on an inconsistent catalog', () => {
    const catalogo = read('data/catalogo.json')
    catalogo.pacotes[0].mods.push('nao-existe')
    expect(() => generateData({ catalogo, estatisticas: read('data/estatisticas.json'), config })).toThrow(/não existe/)
  })
  it('stops when the public catalog fails the core validation, the one a downloaded catalog goes through', () => {
    const catalogo = read('data/catalogo.json')
    const pip = catalogo.itens.findIndex((m: { i: { t: string } }) => m.i.t === 'pip')
    catalogo.itens[pip].i = { t: 'pip', dir: '../x', pkgs: 'a' }
    // The build validation alone accepts it: only the core refuses a dir outside the folder.
    expect(validateCatalog({ catalogo, estatisticas: read('data/estatisticas.json') })).toEqual([])
    expect(() => generateData({ catalogo, estatisticas: read('data/estatisticas.json'), config })).toThrow(/validação do core\): item \d+ \([^)]+\): pasta ou pacotes inválidos/)
  })
  it('advanced use: the notice must come in both languages', () => {
    const catalogo = read('data/catalogo.json')
    const frida = catalogo.itens.find((m: { id: string }) => m.id === 'frida')
    delete frida.en.risco
    const ollama = catalogo.itens.find((m: { id: string }) => m.id === 'ollama')
    ollama.risco = 'Um aviso sem a marca de uso avançado.'
    catalogo.pacotes[0].avancado = 1
    let error = ''
    try {
      generateData({ catalogo, estatisticas: read('data/estatisticas.json'), config })
    } catch (e) {
      error = String((e as Error).message)
    }
    expect(error).toContain('item frida: falta "en.risco"')
    expect(error).toContain('item ollama: "risco" só vale com "avancado": 1')
    expect(error).toContain(`pack ${catalogo.pacotes[0].id}: uso avançado sem o aviso "risco"`)
  })
  it('app feed: only the agreed fields and nothing private', () => {
    expect(Object.keys(data.app)).toEqual(['versao', 'geradoEm', 'app', 'afiliados', 'apoio', 'cursos'])
    expect(data.app.cursos).toBe(false)
    expect(data.app.app.agente).toEqual(config.app.agente)
    expect(buildAppFeed({ config: { app: { versao: '9.9.9', agente: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } } }).app.agente).toEqual({ url: '', sha256: '' })
    // This repository (Howlks/specialist-gerenciador) and its old name (HerbertJulio/specialist-agent, owner transition) are accepted.
    for (const repo of ['HerbertJulio/specialist-agent', 'Howlks/specialist-gerenciador']) {
      const agente = { url: `https://github.com/${repo}/releases/download/v3.3.0/specialist-agent-3.3.0.tgz`, sha256: 'b'.repeat(64) }
      expect(buildAppFeed({ config: { app: { versao: '3.3.0', agente } } }).app.agente).toEqual(agente)
      expect(buildPublicConfig({ app: { versao: '3.3.0', agente } }).app.agente).toEqual(agente)
    }
    const fake = buildAppFeed({ agora: new Date('2026-11-01T12:00:00Z'), config: secretConfig })
    const text = JSON.stringify(fake)
    expect(fake.apoio.temPix).toBe(true)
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
    const fields = ['id', 'status', 'titulo', 'subtitulo', 'nivel', 'duracao', 'preco', 'checkout', 'certificado', 'gratis', 'en', 'packs', 'modulos']
    expect(data.cursos.cursos.every((c: object) => Object.keys(c).every((k) => fields.includes(k)))).toBe(true)
    const fakes = buildPublicCourses({ cursos: [{ id: 't', status: 'aberto', titulo: 'C', checkout: 'http://inseguro.example', notaInterna: 'segredo', modulos: [{ titulo: 'M', aulas: [{ titulo: 'Paga', previa: false, video: 'SECRETVID01', pdf: 'a.pdf' }, { titulo: 'Prévia', previa: true, video: 'https://youtu.be/PREVIEW0001' }] }] }] })
    const t = JSON.stringify(fakes)
    expect(t).not.toMatch(/SECRETVID01|a\.pdf|segredo/)
    expect(fakes.cursos[0].modulos[0].aulas[1].video).toBe('PREVIEW0001')
    expect(fakes.cursos[0].checkout).toBe('')
    expect(validateCourses({}).length).toBe(1)
    expect(fakes.cursos[0]).not.toHaveProperty('packs')
  })
  it('courses: packs[] must name catalog packs, with no repeats, and goes to the public file (pack-page.md R5)', () => {
    const course = (packs: unknown) => ({ cursos: [{ id: 'c', status: 'aberto', titulo: 'C', packs, modulos: [{ titulo: 'M', aulas: [{ titulo: 'A' }] }] }] })
    const ids = ['agencia', 'dev']
    expect(validateCourses(course(['agencia', 'dev']), ids)).toEqual([])
    expect(validateCourses(course(undefined), ids)).toEqual([])
    expect(validateCourses(course(['nao-existe']), ids)).toEqual(['curso c: o pack "nao-existe" não existe no catálogo'])
    expect(validateCourses(course(['agencia', 'agencia']), ids)).toEqual(['curso c: o pack "agencia" está repetido'])
    expect(validateCourses(course('agencia'), ids)).toEqual(['curso c: "packs" precisa ser uma lista de ids de packs'])
    expect(validateCourses(course([1]), ids).length).toBe(1)
    expect(buildPublicCourses(course(['agencia'])).cursos[0].packs).toEqual(['agencia'])
    expect(buildPublicCourses(course([])).cursos[0]).not.toHaveProperty('packs')
    // The build stops on a course that cites a pack outside the catalog.
    const inputs = { catalogo: read('data/catalogo.json'), estatisticas: read('data/estatisticas.json'), config, agora: new Date('2026-11-01T12:00:00Z') }
    expect(() => generateData({ ...inputs, cursos: course(['nao-existe']) })).toThrow(/o pack "nao-existe" não existe no catálogo/)
    expect(generateData({ ...inputs, cursos: course([read('data/catalogo.json').pacotes[0].id]) }).cursos.cursos[0].packs).toEqual([read('data/catalogo.json').pacotes[0].id])
    expect(youTubeId('javascript:alert(1)')).toBe('')
  })
  it('refuses the Supabase secret key', () => {
    const jwt = (role: string) => 'x.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.y'
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: jwt('service_role') }).some((e: string) => e.includes('service_role'))).toBe(true)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_secret_abc' }).length).toBeGreaterThan(0)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_abc' })).toEqual([])
  })
  it('the Pix key must be a CPF, CNPJ, e-mail, +55 phone or random key; another value stops the build (support R20)', () => {
    const pix = (chave: string) => checkSupportConfig({ pix: { chave } })
    for (const ok of ['', '12345678909', '12345678000195', 'apoio@example.org', '+5511987654321', '+551133334444', '123e4567-e89b-12d3-a456-426614174000']) expect(pix(ok)).toEqual([])
    for (const bad of ['fulano', '1234', '+1 555 0100', '11987654321x', 'a@b', `${'a'.repeat(70)}@example.org`]) expect(pix(bad)).toHaveLength(1)
    expect(pix('123.456.789-09')[0]).toContain('digits only')
    expect(pix('12.345.678/0001-95')[0]).toContain('CNPJ')
    expect(checkSupportConfig(undefined)).toEqual([])
    const base = { catalogo: { itens: [], pacotes: [] }, estatisticas: {}, config: { apoio: { pix: { chave: 'fulano' } } } }
    expect(() => generateData(base as never)).toThrow(/apoio\.pix\.chave/)
  })
  it('a course for sale or Pro turned on needs a CNPJ; with none, the build stops (legal-pages R28)', () => {
    const sale = { versao: 1, cursos: [{ id: 'c1', checkout: 'https://pay.example' }, { id: 'c2', checkout: '' }] }
    expect(checkSalesConfig({ responsavel: { cnpj: '' } }, sale)).toEqual([expect.stringContaining('course c1')])
    expect(checkSalesConfig({ pro: { ligado: true } }, undefined)).toEqual([expect.stringContaining('pro.ligado')])
    expect(checkSalesConfig({ responsavel: { cnpj: '12345678000195' }, pro: { ligado: true } }, sale)).toEqual([])
    expect(checkSalesConfig({ pro: { ligado: false } }, { versao: 1, cursos: [{ id: 'c2' }] })).toEqual([])
    // The real data sells nothing.
    expect(checkSalesConfig(read('data/config.json'), read('data/cursos.json'))).toEqual([])
    const base = { catalogo: { itens: [], pacotes: [] }, estatisticas: {}, config: { pro: { ligado: true } } }
    expect(() => generateData(base as never)).toThrow(/pro\.ligado/)
  })
  it('a Pix name over 25 characters or a city over 15 stops the build instead of being cut (support R6)', () => {
    expect(checkPixFields({ pix: { nome: 'Herbert Vicente Cotta Julio' } })).toEqual([expect.stringContaining('has 27')])
    expect(checkPixFields({ pix: { cidade: 'Sao Jose dos Campos' } })).toEqual([expect.stringContaining('apoio.pix.cidade')])
    // Accents and characters the code drops do not count.
    expect(checkPixFields({ pix: { nome: 'José Antônio da Conceição', cidade: 'São Paulo' } })).toEqual([])
    expect(checkPixFields(undefined)).toEqual([])
    expect(checkPixFields(read('data/config.json').apoio)).toEqual([])
    const base = { catalogo: { itens: [], pacotes: [] }, estatisticas: {}, config: { apoio: { pix: { chave: 'apoio@example.org', nome: 'Herbert Vicente Cotta Julio' } } } }
    expect(() => generateData(base as never)).toThrow(/apoio\.pix\.nome/)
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
  it('contributors: code authors without bots, then the approved pack authors; null on any error, no token (community-hub.md R8)', async () => {
    const A = 'https://avatars.githubusercontent.com/u/'
    const code = [
      { login: 'HerbertJulio', avatar_url: `${A}1?v=4`, type: 'User' },
      { login: 'dependabot[bot]', avatar_url: `${A}2?v=4`, type: 'Bot' },
      { login: 'github-actions[bot]', avatar_url: `${A}3?v=4`, type: 'User' },
      { login: 'renovate', avatar_url: `${A}4?v=4`, type: 'Bot' },
      { login: 'ana', avatar_url: 'https://evil.example/a.png', type: 'User' },
    ]
    const packs = [{ autor: { login: 'herbertjulio', avatar: `${A}1` } }, { autor: { login: 'maria', avatar: `${A}9` } }, { autor: { login: '' } }, { autor: { login: 'bad login' } }]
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
    const shown = (login: string, extra: Record<string, unknown> = {}) => ({ titulo: 'Meu pack', url: 'https://github.com/Howlks/specialist-gerenciador/issues/1', itens: ['ollama'], autor: { login, avatar: `${A}9` }, ...extra })
    const community = {
      packs: [
        shown('herbertjulio'),
        shown('maria'),
        shown('gone', { itens: ['left-the-catalog'] }),
        shown('no-title', { titulo: undefined }),
        shown('elsewhere', { url: 'https://evil.example/issues/1' }),
        shown('no-items', { itens: 'ollama' }),
      ],
    }
    expect(shownPacks(community.packs, ids).map((p: { autor: { login: string } }) => p.autor.login)).toEqual(['herbertjulio', 'maria'])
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
    const publicJson = JSON.stringify(buildPublicConfig(secretConfig, { versao: '3.0.0' }))
    for (const s of Object.values(SECRETS)) expect(publicJson).not.toContain(s)
    expect(publicJson).not.toMatch(/responsavel|supabase|sb_publishable/)
  })
  it('no ads or Pro for sale, the community repository has a default and npm only with a version', () => {
    const c = buildPublicConfig(secretConfig)
    expect(JSON.stringify(c)).not.toMatch(/anuncie|proUrl|proPreco|patrocinios|pro\.example/)
    expect(c.comunidade.repositorio).toBe('Howlks/specialist-gerenciador')
    expect(c.npm.versao).toBe('')
    expect(hasSupport(c)).toBe(true)
    expect(hasSupport(buildPublicConfig({ ...config, apoio: { githubSponsors: '', pix: { chave: '' }, outros: [] } }))).toBe(false)
    // Pix and GitHub Sponsors are on in data/config.json.
    expect(hasSupport(buildPublicConfig(config))).toBe(true)
  })
  it('the manager port is an integer from 1 to 65535, otherwise 47821 (one-click R8)', () => {
    for (const porta of [-1, 0, 70000, 3.5, 'abc', '', null, undefined]) expect(buildPublicConfig({ app: { porta } }).app.porta, String(porta)).toBe(47821)
    expect(buildPublicConfig({ app: { porta: 47822 } }).app.porta).toBe(47822)
    expect(buildPublicConfig({ app: { porta: '47823' } }).app.porta).toBe(47823)
    expect(buildPublicConfig({ app: { porta: 65535 } }).app.porta).toBe(65535)
  })
})

describe('comments (giscus)', () => {
  it('on in the repository config, with the Pacotes category of this repository', () => {
    expect(config.comunidade.giscus).toEqual({ repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDORV50oA', categoria: 'Pacotes', categoriaId: 'DIC_kwDORV50oM4DMnDF' })
    expect(buildPublicConfig(config).comunidade.giscus).toEqual(config.comunidade.giscus)
    expect(giscusOn(buildPublicConfig(config))).toBe(true)
  })
  it('off with an empty config; on only with the four fields valid', () => {
    expect(giscusOn(buildPublicConfig({}))).toBe(false)
    expect(giscusOn(buildPublicConfig({ comunidade: { giscus: { repo: '', repoId: '', categoria: '', categoriaId: '' } } }))).toBe(false)
    const g = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', categoria: 'Pacotes', categoriaId: 'DIC_kwDOabc123' }
    expect(giscusOn(buildPublicConfig({ comunidade: { giscus: g } }))).toBe(true)
    expect(giscusOn(buildPublicConfig({ comunidade: { giscus: { ...g, categoriaId: '' } } }))).toBe(false)
    expect(buildPublicConfig({ comunidade: { giscus: { ...g, repo: 'x; y' } } }).comunidade.giscus.repo).toBe('')
  })
})

describe('catalog ids', () => {
  const catalog = read('data/catalogo.json')
  const withId = (id: string) => ({ ...catalog, itens: catalog.itens.map((m: Record<string, unknown>, i: number) => (i ? m : { ...m, id })) })
  const errors = (id: string) => validateCatalog({ catalogo: withId(id), estatisticas: null }).filter((e: string) => e.startsWith(`item ${id}:`) && /id "/.test(e))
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
    const pack = { ...catalog, pacotes: [{ ...catalog.pacotes[0], id: 'sa-pack' }, ...catalog.pacotes.slice(1)] }
    expect(validateCatalog({ catalogo: pack, estatisticas: null }).join()).toMatch(/pack sa-pack: id "sa-pack" não pode começar/)
  })
})

describe('catalog without its top-level lists (catalog-validation R15)', () => {
  it('lists what is missing instead of throwing', () => {
    expect(() => validateCatalog({ catalogo: {}, estatisticas: null })).not.toThrow()
    expect(validateCatalog({ catalogo: {}, estatisticas: null })).toEqual([
      'falta a lista "itens"', 'falta a lista "pacotes"', 'falta o mapa "tipos"', 'falta o mapa "categorias"', 'falta o mapa "ambientes"', 'falta o mapa "prerequisitos"',
    ])
    expect(validateCatalog({ catalogo: null, estatisticas: null })).toEqual(['o catálogo não é um objeto JSON'])
    const catalog = read('data/catalogo.json')
    expect(validateCatalog({ catalogo: { ...catalog, itens: [null, ...catalog.itens.slice(1)], pacotes: [7] }, estatisticas: {} })).toEqual([
      'falta o mapa "repos" em data/estatisticas.json', 'item 1: não é um objeto', 'pack 1: não é um objeto',
    ])
  })
  it('an item whose repository has no star count (never found) is refused (catalog-validation R4)', () => {
    const catalog = read('data/catalogo.json')
    const stats = read('data/estatisticas.json')
    const repo = catalog.itens[0].repo
    const statsErrors = (entry: unknown) => validateCatalog({ catalogo: catalog, estatisticas: { ...stats, repos: { ...stats.repos, [repo]: entry } } }).filter((e: string) => /estatísticas/.test(e))
    expect(statsErrors(stats.repos[repo])).toEqual([])
    const refused = [`item ${catalog.itens[0].id}: sem estatísticas para ${repo} (repositório não encontrado?)`]
    expect(statsErrors({})).toEqual(refused)
    expect(statsErrors(undefined)).toEqual(refused)
    expect(statsErrors({ estrelas: '10' })).toEqual(refused)
  })
  it('stops the data build with the list', () => {
    expect(() => generateData({ catalogo: { versao: 1 }, estatisticas: read('data/estatisticas.json'), config })).toThrow(/falta a lista "itens"/)
  })
})

describe('item level (catalog-format R13)', () => {
  const catalog = read('data/catalogo.json')
  const levelErrors = (lvl: string, cat = catalog) => validateCatalog({ catalogo: { ...cat, itens: [{ ...cat.itens[0], lvl }, ...cat.itens.slice(1)] }, estatisticas: null }).filter((e: string) => /nível/.test(e))
  it('is one of the keys of en.niveis', () => {
    expect(Object.keys(catalog.en.niveis)).toEqual(['Fácil', 'Médio', 'Avançado'])
    expect(levelErrors('Médio')).toEqual([])
    expect(levelErrors('Facil')).toEqual([`item ${catalog.itens[0].id}: nível "Facil" não está em en.niveis (Fácil, Médio, Avançado)`])
    expect(levelErrors('toString')).toHaveLength(1)
  })
  it('is free text only in a catalog without en.niveis', () => {
    const { niveis: _, ...en } = catalog.en
    expect(levelErrors('Qualquer', { ...catalog, en })).toEqual([])
  })
})

describe('filter fields in the catalog', () => {
  it('uses, AIs, access, offline and disk only with known values', () => {
    expect(validateFilters({ usos: ['dados'], alvos: ['cursor'], acesso: 'chave', offline: 1, disco: 40 }, 'item x')).toEqual([])
    const errors = validateFilters({ usos: ['dados', 'dados'], alvos: ['vscode'], acesso: 'grátis', offline: 'sim', disco: -1 }, 'item x').join('\n')
    for (const field of ['usos', 'alvos', 'acesso', 'offline', 'disco']) expect(errors).toContain(`"${field}"`)
  })
})

describe('data build inputs (data-pipeline R3)', () => {
  it('a file with invalid JSON is named in the error, cursos.json included', () => {
    const root = mkdtempSync(join(tmpdir(), 'sa-dados-'))
    const files = ['catalogo.json', 'estatisticas.json', 'config.json', 'cursos.json']
    try {
      mkdirSync(join(root, 'data'))
      for (const f of files) writeFileSync(join(root, 'data', f), readFileSync(join(ROOT, 'data', f)))
      expect(readInputs(root).cursos).toEqual(read('data/cursos.json'))
      writeFileSync(join(root, 'data', 'cursos.json'), '{ "versao": 1, ')
      expect(() => readInputs(root)).toThrow(/^data\/cursos\.json: JSON inválido \(/)
      writeFileSync(join(root, 'data', 'catalogo.json'), '{')
      expect(() => readInputs(root)).toThrow(/^data\/catalogo\.json: JSON inválido/)
      unlinkSync(join(root, 'data', 'cursos.json'))
      writeFileSync(join(root, 'data', 'catalogo.json'), readFileSync(join(ROOT, 'data', 'catalogo.json')))
      expect(readInputs(root).cursos).toBeUndefined()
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
    // data/comunidade.json too: its read is inside a try that also ends in "Dados parados".
    const read = body.indexOf('readJson("data/comunidade.json"')
    expect(read).toBeGreaterThan(body.indexOf('try {', body.indexOf('readInputs()')))
    expect(body.indexOf('Dados parados', read)).toBeGreaterThan(read)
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
    expect(Object.keys(served)).toEqual(['version', 'generatedAt', 'packs'])
    expect(Number.isNaN(Date.parse(served.generatedAt))).toBe(false)
    const itemIds = new Set<string>(read('catalog/catalog.json').itens.map((m: { id: string }) => m.id))
    expect(served.packs).toEqual(shownPacks(read('data/comunidade.json').packs, itemIds).map(toFeedPack))
  })
})
