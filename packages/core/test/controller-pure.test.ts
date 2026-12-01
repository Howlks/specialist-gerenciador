// Pure parts of the controller: tokens, ranking, headers, TOML, profiles and link with the catalog.
import { describe, expect, it } from 'vitest'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarLigacao } from '../src/controlador/catalogo.ts'
import { descricaoDeConector, descricaoSemSegredo } from '../src/controlador/descricao-mcp.ts'
import { lerCabecalho, primeiraLinha } from '../src/controlador/frontmatter.ts'
import { combina, mesclarPerfis, perfisPadrao, sugerirPerfil } from '../src/controlador/perfis.ts'
import { buscar, criarIndice, raiz, termos } from '../src/controlador/ranking.ts'
import { DESCRICAO_ROTEADOR, regraRoteador, skillRoteador } from '../src/controlador/roteador.ts'
import { custoFerramenta, custoListagem, custoMcpCheio, custoMcpNomes, estimarTokens, formatarTokens } from '../src/controlador/tokens.ts'
import { acrescentarTabela, definirChave, lerToml, partesDaChave, removerTabela, tabelaPorCaminho } from '../src/controlador/toml.ts'
import { loadCatalog } from '../src/node/catalog.ts'

const { catalog } = loadCatalog({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), cachePath: null })

describe('context cost', () => {
  it('estimates ~4 characters per token', () => {
    expect(estimarTokens('')).toBe(0)
    expect(estimarTokens('abcd')).toBe(1)
    expect(estimarTokens('abcde')).toBe(2)
    expect(estimarTokens('x'.repeat(400))).toBe(100)
  })

  it('the skill list cuts the description at 1,536 characters', () => {
    const longText = 'a'.repeat(5000)
    expect(custoListagem('s', longText)).toBe(estimarTokens(`- s: ${'a'.repeat(1536)}`))
    expect(custoListagem('nome', 'curta')).toBe(estimarTokens('- nome: curta'))
    expect(custoListagem('n', 'd', { extra: '/x/SKILL.md' })).toBeGreaterThan(custoListagem('n', 'd'))
  })

  it('MCP tools: the whole schema costs more than the names only', () => {
    const tools = [
      { name: 'navigate', description: 'Open a page in the browser and wait for it to load completely.', inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'Address' } }, required: ['url'] } },
      { name: 'click', description: 'Click an element.', inputSchema: { type: 'object', properties: { ref: { type: 'string' } } } },
    ]
    const full = custoMcpCheio(tools)
    expect(full).toBe(custoFerramenta(tools[0]!) + custoFerramenta(tools[1]!))
    expect(custoMcpNomes('playwright', tools)).toBeLessThan(full)
    expect(custoMcpNomes('playwright', tools)).toBe(estimarTokens('mcp__playwright__navigate') + 1 + estimarTokens('mcp__playwright__click') + 1)
  })

  it('formats in thousands', () => {
    expect(formatarTokens(950)).toBe('950')
    expect(formatarTokens(1234)).toBe('1,2 mil')
    expect(formatarTokens(2000)).toBe('2 mil')
    expect(formatarTokens(150000)).toBe('150 mil')
  })
})

describe('local ranking (BM25)', () => {
  const docs = [
    { id: 'remotion', nome: 'remotion-video', descricao: 'Create videos with Remotion and React: animation and rendering.', tags: ['video'] },
    { id: 'legendas', nome: 'subtitles', descricao: 'Add subtitles and captions to video files with ffmpeg.' },
    { id: 'web', nome: 'frontend-ui', descricao: 'Build web pages and UI components with React and Tailwind.' },
    { id: 'sql', nome: 'sql-helper', descricao: 'Write SQL queries for Postgres databases and data analysis.' },
    { id: 'godot', nome: 'game-designer', descricao: 'Designs Godot game levels and mechanics.' },
  ]
  const index = criarIndice(docs)

  it('stems join plural and gerund', () => {
    expect(raiz('videos')).toBe(raiz('video'))
    expect(termos('animações')).toEqual(termos('animacao'))
    expect(raiz('testing')).toBe(raiz('test'))
    expect(termos('Remotion-Video para o YouTube')).toEqual(['remoti', 'video', 'youtub', 'tube'])
    expect(termos('frontendDesign')).toEqual(['fronte', 'fronte', 'design'])
  })

  it('finds the right skills for the task, name before description', () => {
    expect(buscar(index, 'make a video with remotion')[0]!.doc.id).toBe('remotion')
    expect(buscar(index, 'banco de dados postgres')[0]!.doc.id).toBe('sql')
    expect(buscar(index, 'landing page em react com tailwind')[0]!.doc.id).toBe('web')
  })

  it('synonyms link Portuguese and English', () => {
    const r = buscar(index, 'colocar legenda no vídeo').map((x) => x.doc.id)
    expect(r[0]).toBe('legendas')
    expect(r).toContain('remotion')
    expect(buscar(index, 'criar um jogo')[0]!.doc.id).toBe('godot')
    expect(buscar(index, 'planilha de dados')[0]!.doc.id).toBe('sql')
  })

  it('without a useful word or without a match, returns nothing', () => {
    expect(buscar(index, 'o a de para')).toEqual([])
    expect(buscar(index, 'xyzzy')).toEqual([])
    expect(buscar(criarIndice([]), 'video')).toEqual([])
  })

  it('respects the limit', () => {
    expect(buscar(index, 'video react', { limite: 1 })).toHaveLength(1)
  })
})

describe('YAML front matter', () => {
  it('reads text, quotes, booleans, lists and blocks', () => {
    const t = [
      '---',
      'name: "minha-skill"',
      "description: 'It''s great'",
      'disable-model-invocation: true',
      'tools: [Read, Write]',
      'paths:',
      '  - "*.ts"',
      '  - src/**',
      'metadata:',
      '  autor: x',
      'when_to_use: >-',
      '  quando a tarefa',
      '  for de vídeo',
      'longa: primeira linha',
      '  continua aqui',
      '---',
      '',
      '# Corpo',
    ].join('\n')
    const { campos, corpo } = lerCabecalho(t)
    expect(campos.name).toBe('minha-skill')
    expect(campos.description).toBe("It's great")
    expect(campos['disable-model-invocation']).toBe(true)
    expect(campos.tools).toEqual(['Read', 'Write'])
    expect(campos.paths).toEqual(['*.ts', 'src/**'])
    expect(campos.metadata).toBeUndefined()
    expect(campos.when_to_use).toBe('quando a tarefa for de vídeo')
    expect(campos.longa).toBe('primeira linha continua aqui')
    expect(corpo.trim()).toBe('# Corpo')
    expect(primeiraLinha(corpo)).toBe('Corpo')
  })

  it('without front matter, everything is body; accepts CRLF and BOM', () => {
    expect(lerCabecalho('só texto').campos).toEqual({})
    expect(lerCabecalho('\uFEFF---\r\nname: x\r\n---\r\ncorpo').campos.name).toBe('x')
  })

  it('the router is small and reads back', () => {
    expect(estimarTokens(DESCRICAO_ROTEADOR)).toBeLessThan(40)
    expect(lerCabecalho(skillRoteador()).campos).toEqual({ name: 'specialist-roteador', description: DESCRICAO_ROTEADOR })
    expect(lerCabecalho(regraRoteador()).campos).toEqual({ description: DESCRICAO_ROTEADOR, alwaysApply: false })
  })
})

describe('Codex TOML', () => {
  const text = [
    'model = "gpt-5" # comentário',
    '',
    '[mcp_servers.blender]',
    'command = "uvx"',
    'args = [',
    '  "blender-mcp", # um',
    "  'outro',",
    ']',
    'env = { KEY = "v", N = 2 }',
    '',
    '[mcp_servers."com espaço".env]',
    'A = "1"',
    '',
    '[mcp_servers.parado]',
    'command = "npx"',
    'enabled = false',
    '',
    '[[skills.config]]',
    'path = "C:\\\\x\\\\SKILL.md"',
    'enabled = false',
  ].join('\n')

  it('reads tables, multi-line lists and inline tables', () => {
    const ts = lerToml(text)
    expect(ts[0]!.valores.model).toBe('gpt-5')
    const b = tabelaPorCaminho(ts, ['mcp_servers', 'blender'])!
    expect(b.valores).toEqual({ command: 'uvx', args: ['blender-mcp', 'outro'], env: { KEY: 'v', N: 2 } })
    expect(tabelaPorCaminho(ts, ['mcp_servers', 'com espaço', 'env'])!.valores.A).toBe('1')
    expect(tabelaPorCaminho(ts, ['mcp_servers', 'parado'])!.valores.enabled).toBe(false)
    const list = ts.find((t) => t.lista)!
    expect(list.caminho).toEqual(['skills', 'config'])
    expect(list.valores.path).toBe('C:\\x\\SKILL.md')
    expect(partesDaChave('a."b.c".d')).toEqual(['a', 'b.c', 'd'])
  })

  it('changes a key touching only its line', () => {
    const disabled = definirChave(text, ['mcp_servers', 'blender'], 'enabled', 'false')!
    expect(tabelaPorCaminho(lerToml(disabled), ['mcp_servers', 'blender'])!.valores.enabled).toBe(false)
    expect(disabled.split('\n').length).toBe(text.split('\n').length + 1)
    expect(disabled).toContain('model = "gpt-5" # comentário')
    const restored = definirChave(disabled, ['mcp_servers', 'blender'], 'enabled', null)!
    expect(restored).toBe(text)
    const enabled = definirChave(text, ['mcp_servers', 'parado'], 'enabled', 'true')!
    expect(tabelaPorCaminho(lerToml(enabled), ['mcp_servers', 'parado'])!.valores.enabled).toBe(true)
    expect(definirChave(text, ['mcp_servers', 'nao-existe'], 'enabled', 'false')).toBeNull()
  })

  it('adds and removes a whole table', () => {
    const withItem = acrescentarTabela(text, ['mcp_servers', 'specialist-agent'], { command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] })
    expect(tabelaPorCaminho(lerToml(withItem), ['mcp_servers', 'specialist-agent'])!.valores).toEqual({ command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] })
    expect(withItem).toContain('args = ["-y", "specialist-agent", "mcp"]')
    const withoutItem = removerTabela(withItem, ['mcp_servers', 'specialist-agent'])!
    expect(tabelaPorCaminho(lerToml(withoutItem), ['mcp_servers', 'specialist-agent'])).toBeUndefined()
    expect(withoutItem.trimEnd()).toBe(text.trimEnd())
    expect(acrescentarTabela('', ['a'], { x: true })).toBe('[a]\nx = true\n')
  })
})

describe('profiles', () => {
  const profiles = perfisPadrao(catalog)
  const p = (id: string) => profiles.find((x) => x.id === id)!

  it('come from the catalog themes, with video, web, dados and jogos', () => {
    const ids = profiles.map((x) => x.id)
    for (const id of ['video', 'web', 'dados', 'jogos', 'dev', 'terminal', 'local', 'reversa']) expect(ids).toContain(id)
    expect(p('video').categorias).toContain('midia')
    expect(p('jogos').itensCatalogo.length).toBeGreaterThan(0)
    for (const id of p('jogos').itensCatalogo) expect(catalog.pacotes.some((x) => x.tema === 'jogos' && x.mods.includes(id))).toBe(true)
    expect(perfisPadrao(null).map((x) => x.id).sort()).toEqual(ids.slice().sort())
  })

  it('an item gets in by its name, by its tags or by two words in the description', () => {
    const item = (nome: string, descricao = '', tags: string[] = []) => ({ id: `claude:skill:${nome}`, nome, descricao, tags })
    expect(combina(p('video'), item('remotion-video'))).toBe(true)
    expect(combina(p('video'), item('helper', 'Adds subtitles to video files'))).toBe(true)
    expect(combina(p('video'), item('helper', 'Mentions a video once'))).toBe(false)
    expect(combina(p('web'), item('x', '', ['sites']))).toBe(true)
    expect(combina(p('dados'), item('sql-helper', 'Write SQL queries'))).toBe(true)
    expect(combina(p('jogos'), item('frontend-ui', 'Build web pages'))).toBe(false)
    expect(combina(p('jogos'), { ...item('qualquer'), catalogo: p('jogos').itensCatalogo[0] })).toBe(true)
  })

  it('the user changes and creates profiles; include and exclude win over the words', () => {
    const m = mesclarPerfis(profiles, { versao: 1, fixos: [], perfis: { video: { incluir: ['frontend-ui'], excluir: ['remotion-video'] }, podcast: { nome: 'Podcast', palavras: ['podcast', 'audio'] }, 'X Y': { nome: 'inválido' } } })
    const video = m.find((x) => x.id === 'video')!
    expect(video.palavras).toEqual(p('video').palavras)
    expect(combina(video, { id: 'a', nome: 'frontend-ui', descricao: '', tags: [] })).toBe(true)
    expect(combina(video, { id: 'b', nome: 'remotion-video', descricao: '', tags: [] })).toBe(false)
    expect(m.find((x) => x.id === 'podcast')!.nome).toBe('Podcast')
    expect(m.some((x) => x.id === 'X Y')).toBe(false)
  })

  it('suggests the profile for the task', () => {
    expect(sugerirPerfil(profiles, 'editar um vídeo para o youtube')!.id).toBe('video')
    expect(sugerirPerfil(profiles, 'consulta sql no postgres')!.id).toBe('dados')
    expect(sugerirPerfil(profiles, 'fase nova no godot')!.id).toBe('jogos')
    expect(sugerirPerfil(profiles, 'xyzzy')).toBeNull()
  })
})

describe('link with the catalog', () => {
  it('recognizes an item by id, plugin and connector, and inherits categories and theme', () => {
    const enable = criarLigacao(catalog)
    const fd = enable('frontend-design@claude-plugins-official')
    expect(fd?.id).toBe('frontend-design')
    expect(fd?.cats).toContain('design')
    expect(enable('nao-existe-no-catalogo')).toBeNull()
    expect(criarLigacao(null)('frontend-design')).toBeNull()
  })
})

describe('connector description without a secret (R16)', () => {
  it('by address: only scheme and host; by command: the executable and, for launchers, the package', () => {
    expect(descricaoDeConector({ url: 'https://u:p@mcp.exemplo.com:8443/x?key=SEG#frag' })).toBe('https://mcp.exemplo.com:8443')
    expect(descricaoDeConector({ url: 'não é um endereço' })).toBe('')
    expect(descricaoDeConector({ command: 'npx', args: ['-y', 'pacote@1', '--token=SEG'] })).toBe('npx pacote@1')
    expect(descricaoDeConector({ command: 'uvx', args: ['--from', 'git+https://u:SEG@host.io/repo', 'x'] })).toBe('uvx git+https://host.io')
    expect(descricaoDeConector({ command: 'bunx', args: ['pacote'] })).toBe('bunx pacote')
    expect(descricaoDeConector({ command: 'pnpm', args: ['dlx', '--silent', 'pacote', '--key', 'SEG'] })).toBe('pnpm dlx pacote')
    expect(descricaoDeConector({ command: 'docker', args: ['run', '-e', 'KEY=SEG', 'imagem'] })).toBe('docker')
    expect(descricaoDeConector({ command: 'node', args: ['servidor.js', '--senha=SEG'] })).toBe('node')
    expect(descricaoDeConector({ command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp'] })).toBe('npx specialist-agent')
    expect(descricaoDeConector({ command: 'npx' })).toBe('npx')
    expect(descricaoDeConector({})).toBe('')
  })

  it('a description written with the whole line becomes the new one, and the new one stays as it is', () => {
    expect(descricaoSemSegredo('npx -y pacote@1 --token=SEG')).toBe('npx pacote@1')
    expect(descricaoSemSegredo('https://h.io/mcp?api_key=SEG')).toBe('https://h.io')
    expect(descricaoSemSegredo('docker run -e KEY=SEG imagem')).toBe('docker')
    for (const fresh of ['npx pacote@1', 'https://h.io', 'docker', 'pnpm dlx pacote', 'node', '']) expect(descricaoSemSegredo(fresh)).toBe(fresh)
  })
})
