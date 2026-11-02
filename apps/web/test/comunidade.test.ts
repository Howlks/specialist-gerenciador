import { describe, expect, it } from 'vitest'
import { buscarIssues, codigoDaIssue, montarComunidade, repositorio } from '../../../scripts/comunidade.mjs'

const codigo = (ids: string) => 'SA-' + Buffer.from(ids).toString('base64url')
const issue = (n: number, extra: object = {}) => ({
  number: n,
  title: `Pack: Meu pack ${n}`,
  html_url: `https://github.com/HerbertJulio/specialist-agent/issues/${n}`,
  created_at: '2026-10-30T12:00:00Z',
  user: { login: 'ana-dev', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
  body: `### Código do setup\n\n${codigo('ollama,open-webui,nao-existe')}\n\n### Para que serve\n\nIA no PC`,
  ...extra,
})
const existe = (id: string) => ['ollama', 'open-webui'].includes(id)

describe('vitrine da comunidade (scripts/comunidade.mjs)', () => {
  it('lê o código do formulário e só guarda o necessário, conferido contra o catálogo', () => {
    expect(codigoDaIssue('texto SA-abc_D-1 mais')).toBe('SA-abc_D-1')
    const v = montarComunidade(
      [
        issue(1),
        issue(2, { title: 'Pack: ' + 'x'.repeat(120) + '\u0007' }),
        issue(3, { pull_request: {} }),
        issue(4, { body: 'sem código' }),
        issue(5, { html_url: 'https://evil.example/5' }),
        issue(6, { user: { login: 'nome com espaço', avatar_url: 'https://evil.example/a.png' } }),
      ],
      existe,
    )
    expect(v.versao).toBe(1)
    expect(v.packs.map((p: { numero: number }) => p.numero)).toEqual([6, 2, 1])
    const p1 = v.packs.find((p: { numero: number }) => p.numero === 1)
    expect(p1).toEqual({ numero: 1, titulo: 'Meu pack 1', autor: { login: 'ana-dev', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' }, url: 'https://github.com/HerbertJulio/specialist-agent/issues/1', criadoEm: '2026-10-30', itens: ['ollama', 'open-webui'] })
    expect(v.packs.find((p: { numero: number }) => p.numero === 2).titulo.length).toBeLessThanOrEqual(80)
    expect(v.packs.find((p: { numero: number }) => p.numero === 6).autor).toEqual({ login: '', avatar: '' })
    expect(JSON.stringify(v)).not.toMatch(/IA no PC|nao-existe/)
  })
  it('repositório do config ou o padrão', () => {
    expect(repositorio({ comunidade: { repositorio: '' } })).toBe('HerbertJulio/specialist-agent')
    expect(repositorio({ comunidade: { repositorio: 'https://github.com/fulano/x' } })).toBe('fulano/x')
  })
  it('pede só as issues aprovadas, página por página, com o token quando existe', async () => {
    const urls: string[] = []
    const auth: (string | undefined)[] = []
    const f = (async (url: string, init: { headers: Record<string, string> }) => {
      urls.push(url)
      auth.push(init.headers.authorization)
      const pagina = Number(new URL(url).searchParams.get('page'))
      return Response.json(pagina === 1 ? Array.from({ length: 100 }, (_, i) => issue(i + 1)) : [issue(500)])
    }) as unknown as typeof fetch
    const lista = await buscarIssues('dono/repo', { token: 'tk', f })
    expect(lista).toHaveLength(101)
    expect(urls[0]).toContain('/repos/dono/repo/issues?labels=pack%2Caprovado&state=open')
    expect(auth).toEqual(['Bearer tk', 'Bearer tk'])
    await expect(buscarIssues('dono/repo', { f: (async () => new Response('', { status: 403 })) as unknown as typeof fetch })).rejects.toThrow(/403/)
  })
})
