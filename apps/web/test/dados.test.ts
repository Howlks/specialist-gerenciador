import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gerarDados, versaoNoNpm } from '../../../scripts/dados.mjs'
import { checarConfigCursos, idDoYouTube, montarCursosPublicos, validarCursos } from '../../../scripts/cursos.mjs'
import { montarFeedApp } from '../../../scripts/feed-app.mjs'
import { montarConfigPublica, patrociniosAtivos, temApoio } from '@/lib/config'

const RAIZ = join(__dirname, '..', '..', '..')
const ler = (p: string) => JSON.parse(readFileSync(join(RAIZ, p), 'utf8'))
const config = ler('data/config.json')
const SEGREDOS = { nome: 'Pessoa Secreta', cnpj: '00.000.000/0001-00', email: 'secreto@exemplo.com' }
const configSecreta = {
  ...config,
  responsavel: SEGREDOS,
  apoio: { githubSponsors: 'fulano', pix: { chave: 'chave-secreta', nome: 'X', cidade: 'Y' } },
  cursos: { ...config.cursos, supabaseAnonKey: 'sb_publishable_x', supabaseUrl: 'https://abc.supabase.co' },
  patrocinios: [
    { nome: 'Ativo', url: 'https://a.example', texto: 'Oi', textoEn: 'Hi', ate: '2026-12-31', contrato: 'privado' },
    { nome: 'Vencido', url: 'https://b.example', texto: 'Velho', ate: '2026-10-31' },
    { nome: 'Sem data', url: 'https://c.example' },
    { nome: 'Sem link' },
  ],
}

describe('build dos dados', () => {
  const dados = gerarDados({ catalogo: ler('data/catalogo.json'), estatisticas: ler('data/estatisticas.json'), config, cursos: ler('data/cursos.json'), agora: new Date('2026-11-01T12:00:00Z') })
  it('catálogo com todos os itens e packs, igual ao catalog/catalog.json', () => {
    expect(dados.catalogo.itens).toHaveLength(ler('data/catalogo.json').itens.length)
    expect(dados.catalogo.pacotes).toHaveLength(ler('data/catalogo.json').pacotes.length)
    expect(dados.catalogo).toEqual(ler('catalog/catalog.json'))
  })
  it('para com o catálogo inconsistente', () => {
    const catalogo = ler('data/catalogo.json')
    catalogo.pacotes[0].mods.push('nao-existe')
    expect(() => gerarDados({ catalogo, estatisticas: ler('data/estatisticas.json'), config })).toThrow(/não existe/)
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
      gerarDados({ catalogo, estatisticas: ler('data/estatisticas.json'), config })
    } catch (e) {
      erro = String((e as Error).message)
    }
    expect(erro).toContain('item frida: falta "en.risco"')
    expect(erro).toContain('item ollama: "risco" só vale com "avancado": 1')
    expect(erro).toContain(`pack ${catalogo.pacotes[0].id}: uso avançado sem o aviso "risco"`)
  })
  it('feed do app: só os campos combinados e nada privado', () => {
    expect(Object.keys(dados.app)).toEqual(['versao', 'geradoEm', 'app', 'patrocinios', 'afiliados', 'pro', 'apoio', 'anuncieEmail', 'cursos'])
    expect(dados.app.cursos).toBe(false)
    expect(dados.app.app.agente).toEqual(config.app.agente)
    expect(montarFeedApp({ config: { app: { versao: '9.9.9', agente: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } } }).app.agente).toEqual({ url: '', sha256: '' })
    // Transição de dono: o endereço antigo (HerbertJulio, que o GitHub redireciona) e o novo (Howlks) valem.
    for (const dono of ['HerbertJulio', 'Howlks']) {
      const agente = { url: `https://github.com/${dono}/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz`, sha256: 'b'.repeat(64) }
      expect(montarFeedApp({ config: { app: { versao: '3.3.0', agente } } }).app.agente).toEqual(agente)
      expect(montarConfigPublica({ app: { versao: '3.3.0', agente } }).app.agente).toEqual(agente)
    }
    const falso = montarFeedApp({ agora: new Date('2026-11-01T12:00:00Z'), config: configSecreta })
    const texto = JSON.stringify(falso)
    expect(falso.patrocinios.map((p: { nome: string }) => p.nome)).toEqual(['Ativo', 'Sem data'])
    expect(falso.patrocinios[0]).not.toHaveProperty('contrato')
    expect(falso.apoio.temPix).toBe(true)
    for (const s of [...Object.values(SEGREDOS), 'chave-secreta']) expect(texto).not.toContain(s)
  })
  it('cursos: só campos públicos, sem vídeo pago nem PDF', () => {
    const campos = ['id', 'status', 'titulo', 'subtitulo', 'nivel', 'duracao', 'preco', 'checkout', 'certificado', 'gratis', 'en', 'modulos']
    expect(dados.cursos.cursos.every((c: object) => Object.keys(c).every((k) => campos.includes(k)))).toBe(true)
    const falsos = montarCursosPublicos({ cursos: [{ id: 't', status: 'aberto', titulo: 'C', checkout: 'http://inseguro.example', notaInterna: 'segredo', modulos: [{ titulo: 'M', aulas: [{ titulo: 'Paga', previa: false, video: 'SECRETVID01', pdf: 'a.pdf' }, { titulo: 'Prévia', previa: true, video: 'https://youtu.be/PREVIEW0001' }] }] }] })
    const t = JSON.stringify(falsos)
    expect(t).not.toMatch(/SECRETVID01|a\.pdf|segredo/)
    expect(falsos.cursos[0].modulos[0].aulas[1].video).toBe('PREVIEW0001')
    expect(falsos.cursos[0].checkout).toBe('')
    expect(validarCursos({}).length).toBe(1)
    expect(idDoYouTube('javascript:alert(1)')).toBe('')
  })
  it('recusa a chave secreta do Supabase', () => {
    const jwt = (role: string) => 'x.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.y'
    expect(checarConfigCursos({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: jwt('service_role') }).some((e: string) => e.includes('service_role'))).toBe(true)
    expect(checarConfigCursos({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_secret_abc' }).length).toBeGreaterThan(0)
    expect(checarConfigCursos({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_abc' })).toEqual([])
  })
  it('npm: só conta a versão 3 ou mais nova; sem internet é "não publicado"', async () => {
    const resposta = (version: string) => (async () => new Response(JSON.stringify({ version }))) as unknown as typeof fetch
    expect(await versaoNoNpm(resposta('2.13.0'))).toBe('')
    expect(await versaoNoNpm(resposta('3.0.1'))).toBe('3.0.1')
    expect(await versaoNoNpm((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBe('')
  })
})

describe('config que vai para o navegador', () => {
  it('nunca leva o responsável nem as chaves dos cursos', () => {
    const publica = JSON.stringify(montarConfigPublica(configSecreta, { versao: '3.0.0' }))
    for (const s of Object.values(SEGREDOS)) expect(publica).not.toContain(s)
    expect(publica).not.toMatch(/responsavel|supabase|sb_publishable/)
  })
  it('patrocínio vencido sai, repositório da comunidade tem padrão e o npm só com versão', () => {
    const c = montarConfigPublica(configSecreta)
    expect(patrociniosAtivos(c.patrocinios, '2026-11-01').map((p) => p.nome)).toEqual(['Ativo', 'Sem data'])
    expect(c.comunidade.repositorio).toBe('Howlks/specialist-agent')
    expect(c.npm.versao).toBe('')
    expect(temApoio(c)).toBe(true)
    expect(temApoio(montarConfigPublica(config))).toBe(false)
  })
})
