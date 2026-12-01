import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateData, main, npmVersion } from '../../../scripts/data.mjs'
import { validateCatalog, validateFilters } from '../../../scripts/validate.mjs'
import { isSetupCode } from '@specialist-agent/core/codes'
import { checkCoursesConfig, youTubeId, buildPublicCourses, validateCourses } from '../../../scripts/courses.mjs'
import { buildAppFeed } from '../../../scripts/feed-app.mjs'
import { giscusLigado, montarConfigPublica, temApoio } from '@/lib/config'

const RAIZ = join(__dirname, '..', '..', '..')
const ler = (p: string) => JSON.parse(readFileSync(join(RAIZ, p), 'utf8'))
const config = ler('data/config.json')
const SEGREDOS = { nome: 'Pessoa Secreta', cnpj: '00.000.000/0001-00', email: 'secreto@exemplo.com' }
const configSecreta = {
  ...config,
  responsavel: SEGREDOS,
  apoio: { githubSponsors: 'fulano', pix: { chave: 'chave-secreta', nome: 'X', cidade: 'Y' } },
  cursos: { ...config.cursos, supabaseAnonKey: 'sb_publishable_x', supabaseUrl: 'https://abc.supabase.co' },
  // Leftovers of old configs (ad, paid sponsorship and Pro for sale) never reach the feed or the site.
  patrocinios: [{ nome: 'Ativo', url: 'https://a.example', texto: 'Oi', contrato: 'privado' }],
  anuncieEmail: 'anuncie@exemplo.com',
  pro: { nome: 'Pro', proUrl: 'https://pro.example', proPreco: 'R$ 1' },
}

describe('build dos dados', () => {
  const dados = generateData({ catalogo: ler('data/catalogo.json'), estatisticas: ler('data/estatisticas.json'), config, cursos: ler('data/cursos.json'), agora: new Date('2026-11-01T12:00:00Z') })
  it('catálogo com todos os itens e packs, igual ao catalog/catalog.json', () => {
    expect(dados.catalogo.itens).toHaveLength(ler('data/catalogo.json').itens.length)
    expect(dados.catalogo.pacotes).toHaveLength(ler('data/catalogo.json').pacotes.length)
    expect(dados.catalogo).toEqual(ler('catalog/catalog.json'))
  })
  it('para com o catálogo inconsistente', () => {
    const catalogo = ler('data/catalogo.json')
    catalogo.pacotes[0].mods.push('nao-existe')
    expect(() => generateData({ catalogo, estatisticas: ler('data/estatisticas.json'), config })).toThrow(/não existe/)
  })
  it('uso avançado: o aviso precisa vir nos dois idiomas', () => {
    const catalogo = ler('data/catalogo.json')
    const frida = catalogo.itens.find((m: { id: string }) => m.id === 'frida')
    delete frida.en.risco
    const ollama = catalogo.itens.find((m: { id: string }) => m.id === 'ollama')
    ollama.risco = 'Um aviso sem a marca de uso avançado.'
    catalogo.pacotes[0].avancado = 1
    let erro = ''
    try {
      generateData({ catalogo, estatisticas: ler('data/estatisticas.json'), config })
    } catch (e) {
      erro = String((e as Error).message)
    }
    expect(erro).toContain('item frida: falta "en.risco"')
    expect(erro).toContain('item ollama: "risco" só vale com "avancado": 1')
    expect(erro).toContain(`pack ${catalogo.pacotes[0].id}: uso avançado sem o aviso "risco"`)
  })
  it('feed do app: só os campos combinados e nada privado', () => {
    expect(Object.keys(dados.app)).toEqual(['versao', 'geradoEm', 'app', 'afiliados', 'apoio', 'cursos'])
    expect(dados.app.cursos).toBe(false)
    expect(dados.app.app.agente).toEqual(config.app.agente)
    expect(buildAppFeed({ config: { app: { versao: '9.9.9', agente: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } } }).app.agente).toEqual({ url: '', sha256: '' })
    // This repository (Howlks/specialist-gerenciador) and its old name (HerbertJulio/specialist-agent, owner transition) are accepted.
    for (const repo of ['HerbertJulio/specialist-agent', 'Howlks/specialist-gerenciador']) {
      const agente = { url: `https://github.com/${repo}/releases/download/v3.3.0/specialist-agent-3.3.0.tgz`, sha256: 'b'.repeat(64) }
      expect(buildAppFeed({ config: { app: { versao: '3.3.0', agente } } }).app.agente).toEqual(agente)
      expect(montarConfigPublica({ app: { versao: '3.3.0', agente } }).app.agente).toEqual(agente)
    }
    const falso = buildAppFeed({ agora: new Date('2026-11-01T12:00:00Z'), config: configSecreta })
    const texto = JSON.stringify(falso)
    expect(falso.apoio.temPix).toBe(true)
    for (const s of [...Object.values(SEGREDOS), 'chave-secreta', 'anuncie@exemplo.com', 'pro.example', 'a.example']) expect(texto).not.toContain(s)
  })
  it('cursos: só campos públicos, sem vídeo pago nem PDF', () => {
    const campos = ['id', 'status', 'titulo', 'subtitulo', 'nivel', 'duracao', 'preco', 'checkout', 'certificado', 'gratis', 'en', 'modulos']
    expect(dados.cursos.cursos.every((c: object) => Object.keys(c).every((k) => campos.includes(k)))).toBe(true)
    const falsos = buildPublicCourses({ cursos: [{ id: 't', status: 'aberto', titulo: 'C', checkout: 'http://inseguro.example', notaInterna: 'segredo', modulos: [{ titulo: 'M', aulas: [{ titulo: 'Paga', previa: false, video: 'SECRETVID01', pdf: 'a.pdf' }, { titulo: 'Prévia', previa: true, video: 'https://youtu.be/PREVIEW0001' }] }] }] })
    const t = JSON.stringify(falsos)
    expect(t).not.toMatch(/SECRETVID01|a\.pdf|segredo/)
    expect(falsos.cursos[0].modulos[0].aulas[1].video).toBe('PREVIEW0001')
    expect(falsos.cursos[0].checkout).toBe('')
    expect(validateCourses({}).length).toBe(1)
    expect(youTubeId('javascript:alert(1)')).toBe('')
  })
  it('recusa a chave secreta do Supabase', () => {
    const jwt = (role: string) => 'x.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.y'
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: jwt('service_role') }).some((e: string) => e.includes('service_role'))).toBe(true)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_secret_abc' }).length).toBeGreaterThan(0)
    expect(checkCoursesConfig({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_abc' })).toEqual([])
  })
  it('npm: só conta a versão 3 ou mais nova; sem internet é "não publicado"', async () => {
    const resposta = (version: string) => (async () => new Response(JSON.stringify({ version }))) as unknown as typeof fetch
    expect(await npmVersion(resposta('2.13.0'))).toBe('')
    expect(await npmVersion(resposta('3.0.1'))).toBe('3.0.1')
    expect(await npmVersion((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBe('')
  })
})

describe('config que vai para o navegador', () => {
  it('nunca leva o responsável nem as chaves dos cursos', () => {
    const publica = JSON.stringify(montarConfigPublica(configSecreta, { versao: '3.0.0' }))
    for (const s of Object.values(SEGREDOS)) expect(publica).not.toContain(s)
    expect(publica).not.toMatch(/responsavel|supabase|sb_publishable/)
  })
  it('sem anúncio nem Pro à venda, repositório da comunidade tem padrão e o npm só com versão', () => {
    const c = montarConfigPublica(configSecreta)
    expect(JSON.stringify(c)).not.toMatch(/anuncie|proUrl|proPreco|patrocinios|pro\.example/)
    expect(c.comunidade.repositorio).toBe('Howlks/specialist-gerenciador')
    expect(c.npm.versao).toBe('')
    expect(temApoio(c)).toBe(true)
    expect(temApoio(montarConfigPublica(config))).toBe(false)
  })
})

describe('comentários (giscus)', () => {
  it('desligado com o config vazio; ligado só com os quatro campos válidos', () => {
    expect(config.comunidade.giscus).toEqual({ repo: '', repoId: '', categoria: '', categoriaId: '' })
    expect(giscusLigado(montarConfigPublica(config))).toBe(false)
    const g = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', categoria: 'Pacotes', categoriaId: 'DIC_kwDOabc123' }
    expect(giscusLigado(montarConfigPublica({ comunidade: { giscus: g } }))).toBe(true)
    expect(giscusLigado(montarConfigPublica({ comunidade: { giscus: { ...g, categoriaId: '' } } }))).toBe(false)
    expect(montarConfigPublica({ comunidade: { giscus: { ...g, repo: 'x; y' } } }).comunidade.giscus.repo).toBe('')
  })
})

describe('ids do catálogo', () => {
  const catalogo = ler('data/catalogo.json')
  const comId = (id: string) => ({ ...catalogo, itens: catalogo.itens.map((m: Record<string, unknown>, i: number) => (i ? m : { ...m, id })) })
  const erros = (id: string) => validateCatalog({ catalogo: comId(id), estatisticas: null }).filter((e: string) => e.startsWith(`item ${id}:`) && /id "/.test(e))
  it('recusa id que começa como um código de setup (sa-, pac-, plug-), em qualquer caixa', () => {
    for (const id of ['sa-tools', 'pac-video', 'plug-x', 'SA-tools', 'Plug-x']) {
      expect(erros(id).length, id).toBeGreaterThan(0)
    }
    expect(isSetupCode('sa-tools')).toBe(true)
  })
  it('aceita id comum e recusa formato que o código de setup não lê', () => {
    expect(erros('samba-tools')).toEqual([])
    expect(erros('pacman')).toEqual([])
    expect(erros('Com Espaço').length).toBeGreaterThan(0)
    const pack = { ...catalogo, pacotes: [{ ...catalogo.pacotes[0], id: 'sa-pack' }, ...catalogo.pacotes.slice(1)] }
    expect(validateCatalog({ catalogo: pack, estatisticas: null }).join()).toMatch(/pack sa-pack: id "sa-pack" não pode começar/)
  })
})

describe('campos dos filtros no catálogo', () => {
  it('usos, IAs, acesso, offline e disco só com valores conhecidos', () => {
    expect(validateFilters({ usos: ['dados'], alvos: ['cursor'], acesso: 'chave', offline: 1, disco: 40 }, 'item x')).toEqual([])
    const erros = validateFilters({ usos: ['dados', 'dados'], alvos: ['vscode'], acesso: 'grátis', offline: 'sim', disco: -1 }, 'item x').join('\n')
    for (const campo of ['usos', 'alvos', 'acesso', 'offline', 'disco']) expect(erros).toContain(`"${campo}"`)
  })
})

it('the data script exports its entry point as main, the name scripts/build.mjs imports', () => {
  expect(typeof main).toBe('function')
  expect(readFileSync(join(RAIZ, 'scripts', 'build.mjs'), 'utf8')).toContain('import { main } from "./data.mjs"')
})
