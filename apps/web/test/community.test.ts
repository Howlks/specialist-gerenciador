import { describe, expect, it } from 'vitest'
import { decodeProfile, encodeProfile, type SharedProfile } from '@specialist-agent/core/codes'
import { searchIssues, issueCode, issueFromGraphQL, issueTask, buildCommunity, needsReview, repository } from '../../../scripts/community.mjs'

const code = (ids: string) => 'SA-' + Buffer.from(ids).toString('base64url')
const issue = (n: number, extra: object = {}) => ({
  number: n,
  title: `Pack: Meu pack ${n}`,
  html_url: `https://github.com/Howlks/specialist-gerenciador/issues/${n}`,
  created_at: '2026-10-30T12:00:00Z',
  user: { login: 'ana-dev', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
  body: `### Código do setup\n\n${code('ollama,open-webui,nao-existe')}\n\n### Para que serve\n\nIA no PC`,
  ...extra,
})
const exists = (id: string) => ['ollama', 'open-webui'].includes(id)

describe('community profiles (scripts/community.mjs; profile-showcase R4 to R9)', () => {
  const profile = (changes: Partial<SharedProfile> = {}): SharedProfile => ({ version: 1, id: 'meu', name: 'Meu perfil', note: 'Para vídeo.', keywords: [], categories: [], enabled: ['ollama'], stashed: [], ...changes })
  const body = (sap: string, task = 'video · vídeo') => `### Profile code · Código do perfil\n\n${sap}\n\n### Task · Tarefa\n\n${task}\n\n### What it is for · Para que serve\n\nVídeo`
  const sent = (n: number, extra: object = {}) => issue(n, { rotulos: ['profile', 'approved'], body: body(encodeProfile(profile())), worked: { yes: 4, no: 1 }, ...extra })
  const build = (...issues: object[]) => buildCommunity(issues, exists)

  it('an approved profile becomes an entry with the task, the normalized code and the votes, and is not a pack', () => {
    const raw = 'SAP-' + Buffer.from(JSON.stringify({ ...profile(), extra: 'dropped' })).toString('base64url')
    const v = build(sent(3, { body: body(raw), rotulos: ['pack', 'profile', 'approved'] }), issue(1))
    expect(v.packs.map((p: { number: number }) => p.number)).toEqual([1])
    expect(v.profiles).toEqual([{ number: 3, author: { login: 'ana-dev', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/3', createdAt: '2026-10-30', task: 'video', code: encodeProfile(profile()), worked: { yes: 4, no: 1 } }])
    expect(decodeProfile(v.profiles[0].code)).toEqual(profile())
  })
  it('left out: a bad code, a newer version, an unknown item, an item that cannot be enabled, an edit after the approval and an outside link', () => {
    const newer = 'SAP-' + Buffer.from(JSON.stringify({ ...profile(), version: 2 })).toString('base64url')
    const aprovacao = { em: '2026-11-02T10:00:00Z', por: 'curadora' }
    const bad = [
      sent(1, { body: body('SAP-abc') }),
      sent(2, { body: body(newer) }),
      sent(3, { body: body(encodeProfile(profile({ stashed: ['gone'] }))) }),
      sent(4, { aprovacao, edicoes: [{ em: '2026-11-03T09:00:00Z', por: 'ana-dev' }] }),
      sent(5, { html_url: 'https://evil.example/5' }),
    ]
    expect(build(...bad)).toEqual({ version: 1, packs: [], profiles: [] })
    expect(buildCommunity([sent(6)], exists, () => false).profiles).toEqual([])
  })
  it('the task: one of the five, up to the " · "; anything else is "other"', () => {
    expect(['web', 'games · jogos', 'Data · dados', 'other · outra', 'cooking', ''].map((t) => issueTask(body('x', t)))).toEqual(['web', 'games', 'data', 'other', 'other', 'other'])
    expect(issueTask('no heading')).toBe('other')
  })
  it('keeps the 100 newest; a missing or odd vote counts as 0', () => {
    const many = build(...Array.from({ length: 101 }, (_, i) => sent(i + 1, { worked: { yes: 'x', no: -2 } }))).profiles
    expect(many).toHaveLength(100)
    expect(many[0]).toMatchObject({ number: 101, worked: { yes: 0, no: 0 } })
  })
  it('the votes are the 👍 and 👎 reactions of the GraphQL answer; the default labels take packs and profiles', async () => {
    expect(issueFromGraphQL({ yes: { totalCount: 5 }, no: { totalCount: 2 } }).worked).toEqual({ yes: 5, no: 2 })
    expect(issueFromGraphQL({}).worked).toEqual({ yes: 0, no: 0 })
    const node = (number: number, label: string) => ({ number, labels: { nodes: [{ name: label }, { name: 'approved' }] } })
    let query = ''
    const f = (async (_url: string, init: { body: string }) => {
      query = JSON.parse(init.body).query
      return Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: false }, nodes: [node(1, 'pack'), node(2, 'profile'), node(3, 'tip')] } } } })
    }) as unknown as typeof fetch
    expect((await searchIssues('o/r', { token: 'tk', f })).map((i: { number: number }) => i.number)).toEqual([2, 1])
    expect(query).toContain('reactions(content: THUMBS_UP) { totalCount }')
  })
})

describe('community showcase (scripts/community.mjs)', () => {
  it('reads the code from the form and keeps only what is needed, checked against the catalog', () => {
    expect(issueCode('texto SA-abc_D-1 mais')).toBe('SA-abc_D-1')
    const v = buildCommunity(
      [
        issue(1),
        issue(2, { title: 'Pack: ' + 'x'.repeat(120) + '\u0007' }),
        issue(3, { pull_request: {} }),
        issue(4, { body: 'sem código' }),
        issue(5, { html_url: 'https://evil.example/5' }),
        issue(6, { user: { login: 'nome com espaço', avatar_url: 'https://evil.example/a.png' } }),
      ],
      exists,
    )
    expect(v.version).toBe(1)
    expect(v.packs.map((p: { number: number }) => p.number)).toEqual([6, 2, 1])
    const p1 = v.packs.find((p: { number: number }) => p.number === 1)
    expect(p1).toEqual({ number: 1, title: 'Meu pack 1', author: { login: 'ana-dev', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/1', createdAt: '2026-10-30', items: ['ollama', 'open-webui'] })
    expect(v.packs.find((p: { number: number }) => p.number === 2).title.length).toBeLessThanOrEqual(80)
    expect(v.packs.find((p: { number: number }) => p.number === 6).author).toEqual({ login: '', avatar: '' })
    expect(JSON.stringify(v)).not.toMatch(/IA no PC|nao-existe/)
  })
  it('reads a code in standard base64 whole, and not a prefix inside another word (setup-codes R5)', () => {
    // 'ollama,open-webui>?' in standard base64 has '+', '/' and the '=' padding.
    const standard = 'SA-' + Buffer.from('ollama,open-webui>?').toString('base64')
    expect(standard).toMatch(/[+/]/)
    expect(standard).toMatch(/=$/)
    expect(issueCode(`### Código do setup\n\n${standard}\n\nfim`)).toBe(standard)
    expect(issueCode('texto SA-ab+c/d== fim')).toBe('SA-ab+c/d==')
    const both = 'SA-' + Buffer.from('ollama,open-webui').toString('base64')
    expect(both).toMatch(/=$/)
    expect(buildCommunity([issue(9, { body: `Código: ${both}` })], exists).packs[0].items).toEqual(['ollama', 'open-webui'])
    expect(issueCode('SAP-abc-SA-defg')).toBe('')
    expect(issueCode('xSA-abc')).toBe('')
    expect(issueCode('(SA-abc)')).toBe('SA-abc')
  })
  it('repository from the config or the default', () => {
    expect(repository({ community: { repository: '' } })).toBe('Howlks/specialist-gerenciador')
    expect(repository({ community: { repository: 'https://github.com/fulano/x' } })).toBe('fulano/x')
  })
  it('an edit after approval, by someone who did not approve, removes the pack from the showcase until it is approved again', () => {
    const aprovacao = { em: '2026-11-02T10:00:00Z', por: 'curadora' }
    const cases = [
      issue(1, { aprovacao, edicoes: [{ em: '2026-11-01T09:00:00Z', por: 'ana-dev' }] }),
      issue(2, { aprovacao, edicoes: [{ em: '2026-11-03T09:00:00Z', por: 'ana-dev' }] }),
      issue(3, { aprovacao, edicoes: [{ em: '2026-11-03T09:00:00Z', por: 'curadora' }] }),
      issue(4, { aprovacao: null, edicoes: [] }),
      issue(5),
    ]
    expect(cases.map(needsReview)).toEqual([false, true, false, true, false])
    expect(buildCommunity(cases, exists).packs.map((p: { number: number }) => p.number)).toEqual([5, 3, 1])
  })
  it('reads the approval, the text edits and the title changes from the GraphQL API', () => {
    const no = {
      number: 7, title: 'Pack: Novo', url: 'https://github.com/Howlks/specialist-gerenciador/issues/7', createdAt: '2026-11-01T00:00:00Z', body: 'SA-x',
      lastEditedAt: '2026-11-04T00:00:00Z', editor: { login: 'intruso' }, author: { login: 'ana-dev', avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4' },
      labels: { nodes: [{ name: 'pack' }, { name: 'aprovado' }] },
      userContentEdits: { nodes: [{ editedAt: '2026-11-01T00:00:00Z', editor: { login: 'ana-dev' } }] },
      timelineItems: { nodes: [
        { __typename: 'LabeledEvent', createdAt: '2026-11-01T05:00:00Z', actor: { login: 'curadora' }, label: { name: 'aprovado' } },
        { __typename: 'RenamedTitleEvent', createdAt: '2026-11-02T00:00:00Z', actor: { login: 'ana-dev' } },
        { __typename: 'LabeledEvent', createdAt: '2026-11-03T00:00:00Z', actor: { login: 'curadora' }, label: { name: 'aprovado' } },
      ] },
    }
    const i = issueFromGraphQL(no)
    expect(i.aprovacao).toEqual({ em: '2026-11-03T00:00:00Z', por: 'curadora' })
    expect(i.edicoes).toContainEqual({ em: '2026-11-02T00:00:00Z', por: 'ana-dev' })
    expect(needsReview(i)).toBe(true)
    expect(needsReview(issueFromGraphQL({ ...no, lastEditedAt: null }))).toBe(false)
    // After the rename the label is "approved": an approval under either name counts (github-surfaces R3).
    const renamed = { ...no, timelineItems: { nodes: [no.timelineItems.nodes[0], no.timelineItems.nodes[1], { ...no.timelineItems.nodes[2], label: { name: 'approved' } }] } }
    expect(issueFromGraphQL(renamed).aprovacao).toEqual({ em: '2026-11-03T00:00:00Z', por: 'curadora' })
    const onlyOther = { ...no, timelineItems: { nodes: [{ ...no.timelineItems.nodes[0], label: { name: 'in-review' } }] } }
    expect(issueFromGraphQL(onlyOther).aprovacao).toBeNull()
  })
  it('asks for the issues with "approved" and with the old "aprovado", each issue once (github-surfaces R3)', async () => {
    const no = (n: number, label: string) => ({ number: n, title: `Pack: ${n}`, url: `https://github.com/dono/repo/issues/${n}`, createdAt: '2026-11-01T00:00:00Z', body: '', author: null, labels: { nodes: [{ name: 'pack' }, { name: label }] }, userContentEdits: { nodes: [] }, timelineItems: { nodes: [] } })
    const labels: string[] = []
    const f = (async (_url: string, init: { body: string }) => {
      const { variables } = JSON.parse(init.body)
      labels.push(variables.label)
      const nodes = variables.label === 'approved' ? [no(4, 'approved'), no(2, 'approved')] : [no(3, 'aprovado'), no(2, 'aprovado')]
      return Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: false }, nodes } } } })
    }) as unknown as typeof fetch
    expect((await searchIssues('dono/repo', { token: 'tk', f })).map((i: { number: number }) => i.number)).toEqual([4, 3, 2])
    expect(labels).toEqual(['approved', 'aprovado'])
  })
  it('asks the GraphQL API for the approved issues, page by page, and reads nothing without a token', async () => {
    const requests: { query: string; variables: { cursor: string | null; label: string } }[] = []
    const auth: (string | undefined)[] = []
    const no = (n: number, labels = ['pack', 'aprovado']) => ({ number: n, title: `Pack: ${n}`, url: `https://github.com/dono/repo/issues/${n}`, createdAt: '2026-11-01T00:00:00Z', body: '', author: null, labels: { nodes: labels.map((name) => ({ name })) }, userContentEdits: { nodes: [] }, timelineItems: { nodes: [] } })
    const f = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
      expect(url).toBe('https://api.github.com/graphql')
      const request = JSON.parse(init.body)
      requests.push(request)
      auth.push(init.headers.authorization)
      // The new name has nothing yet; the old one has two pages.
      if (request.variables.label === 'approved') return Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: false }, nodes: [] } } } })
      const first = !request.variables.cursor
      return Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: first, endCursor: 'c1' }, nodes: first ? [no(1), no(2, ['aprovado'])] : [no(3)] } } } })
    }) as unknown as typeof fetch
    const list = await searchIssues('dono/repo', { token: 'tk', f })
    expect(list.map((i: { number: number }) => i.number)).toEqual([3, 1])
    expect(requests[0]!.query).toContain('labels: [$label]')
    expect(requests.map((r) => r.variables.label)).toEqual(['approved', 'aprovado', 'aprovado'])
    expect(requests[2]!.variables.cursor).toBe('c1')
    expect(auth).toEqual(['Bearer tk', 'Bearer tk', 'Bearer tk'])
    // Every label of the issue comes (GitHub allows up to 100): "pack" after the 20th still counts.
    expect(requests[0]!.query).toContain('labels(first: 100)')
    const many = [...Array.from({ length: 24 }, (_, i) => `rotulo-${i}`), 'aprovado', 'pack']
    const withMany = (async () => Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: false }, nodes: [no(8, many)] } } } })) as unknown as typeof fetch
    expect((await searchIssues('dono/repo', { token: 'tk', f: withMany })).map((i: { number: number }) => i.number)).toEqual([8])
    await expect(searchIssues('dono/repo', { f })).rejects.toThrow(/GITHUB_TOKEN/)
    await expect(searchIssues('dono/repo', { token: 'tk', f: (async () => new Response('', { status: 403 })) as unknown as typeof fetch })).rejects.toThrow(/403/)
    await expect(searchIssues('dono/repo', { token: 'tk', f: (async () => Response.json({ errors: [{ message: 'sem acesso' }] })) as unknown as typeof fetch })).rejects.toThrow(/sem acesso/)
  })
})
