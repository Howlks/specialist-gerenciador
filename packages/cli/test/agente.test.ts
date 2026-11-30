// O agente no computador: carregador, atalhos e início automático de cada sistema, instalar e remover.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarControlador } from '@specialist-agent/core/node/controlador/controlador'
import { describe, expect, it } from 'vitest'
import { CARREGADOR, caminhos } from '../src/agente/caminhos.ts'
import { PREFIXO_AVISO, configurar, copiarPacote, itensGuardados, linhaApagarDepois, marcarVersao, remover, versaoDaPasta } from '../src/agente/instalacao.ts'
import { comandoWindows, desktopAbrirLinux, desktopInicioLinux, executavelMac, infoPlistMac, launchAgentMac, scriptConfigurarWindows, scriptRemoverWindows } from '../src/agente/sistemas.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-cli-agente-'))

describe('atalhos e início automático', () => {
  const alvo = { node: 'C:\\Users\\Ana D\'Ávila\\node.exe', carregador: 'C:\\Users\\Ana D\'Ávila\\.specialist-agent\\agente\\iniciar.mjs', versao: '3.2.0', agenteDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', inicioAutomatico: true, areaDeTrabalho: true }

  it('Windows: atalhos, entrada em Aplicativos e PATH do usuário, com aspas seguras', () => {
    const s = scriptConfigurarWindows({ ...alvo, icone: 'C:\\A\\icone.ico', tamanhoKb: 2048 })
    expect(s).toContain("$s.TargetPath = 'C:\\Users\\Ana D''Ávila\\node.exe'")
    expect(s).toContain("GetFolderPath('Programs')")
    expect(s).toContain("GetFolderPath('Startup')")
    expect(s).toContain('agente iniciar --fundo')
    expect(s).toContain('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent')
    expect(s).toContain('agente remover')
    expect(s).not.toContain('HKLM')
    expect(scriptConfigurarWindows({ ...alvo, inicioAutomatico: false, areaDeTrabalho: false, icone: 'x', tamanhoKb: 1 })).toContain("Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup'))")
    expect(scriptRemoverWindows('C:\\B')).toContain('-ine $bin')
    expect(comandoWindows('C:\\n\\node.exe', 'C:\\a\\iniciar.mjs')).toBe('@echo off\r\n"C:\\n\\node.exe" "C:\\a\\iniciar.mjs" %*\r\n')
    // O .cmd que chamou o remover ainda está rodando: as pastas saem depois, com cada caminho entre aspas.
    expect(linhaApagarDepois(['C:\\Users\\Tom & Ana\\.specialist-agent\\bin', 'C:\\N'])).toBe('"ping -n 3 127.0.0.1 >nul & rmdir /s /q "C:\\Users\\Tom & Ana\\.specialist-agent\\bin" & rmdir /s /q "C:\\N""')
  })

  it('Mac: app que abre o gerenciador e LaunchAgent que deixa a atualização reiniciar', () => {
    expect(infoPlistMac('3.2.0')).toContain('<key>LSUIElement</key><true/>')
    expect(executavelMac("/Users/ana/n'ode", '/Users/ana/x.mjs')).toContain("exec '/Users/ana/n'\\''ode' '/Users/ana/x.mjs' abrir")
    const plist = launchAgentMac({ node: '/a&b/node', carregador: '/c/iniciar.mjs', logs: '/l' })
    expect(plist).toContain('<string>/a&amp;b/node</string>')
    expect(plist).toContain('<key>AbandonProcessGroup</key><true/>')
    expect(plist).toContain('<key>KeepAlive</key><false/>')
  })

  it('Linux: entrada no menu e início da sessão com o Exec escapado', () => {
    expect(desktopAbrirLinux({ node: '/home/a/node', carregador: '/home/a/$x.mjs' }, '/i.png')).toContain('Exec="/home/a/node" "/home/a/\\$x.mjs" "abrir"')
    expect(desktopInicioLinux({ node: '/n', carregador: '/c' })).toContain('"agente" "iniciar" "--fundo"')
  })

  it('Linux: % no caminho vira %% no Exec (senão é código de campo)', () => {
    expect(desktopAbrirLinux({ node: '/home/a/100%/node', carregador: '/home/a/%u.mjs' }, '/i.png')).toContain('Exec="/home/a/100%%/node" "/home/a/%%u.mjs" "abrir"')
  })
})

describe('instalar, configurar e remover (Linux, pasta falsa)', () => {
  it('copia o pacote, aponta o carregador, cria atalho e início, e remove sem tocar no que foi instalado', () => {
    const home = tmp()
    const c = caminhos('linux', home)
    const pkg = join(tmp(), 'package')
    mkdirSync(join(pkg, 'dist', 'icones'), { recursive: true })
    writeFileSync(join(pkg, 'dist', 'specialist-agent.mjs'), 'export {}')
    writeFileSync(join(pkg, 'dist', 'icones', 'icone.png'), 'png')
    writeFileSync(join(pkg, 'package.json'), '{"version":"3.2.0"}')
    const destino = copiarPacote(pkg, c, '3.2.0')
    expect(versaoDaPasta(join(destino, 'dist'), c)).toBe('3.2.0')
    expect(versaoDaPasta(join(pkg, 'dist'), c)).toBeNull()
    marcarVersao(c, '3.1.0')
    marcarVersao(c, '3.2.0')
    expect(JSON.parse(readFileSync(c.atual, 'utf8'))).toEqual({ versao: '3.2.0', anterior: '3.1.0' })
    expect(readFileSync(c.carregador, 'utf8')).toBe(CARREGADOR)
    const chamadas: string[] = []
    const feito = configurar({ os: 'linux', c, node: '/usr/bin/node', versao: '3.2.0', distDir: join(destino, 'dist'), inicioAutomatico: true, areaDeTrabalho: false, run: (cmd) => (chamadas.push(cmd), { status: 0, stdout: '', stderr: '' }) })
    expect(feito.join(' ')).toContain('menu de aplicativos')
    expect(existsSync(join(home, '.local', 'share', 'applications', 'specialist-agent.desktop'))).toBe(true)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(true)
    expect(readFileSync(c.comando, 'utf8')).toContain(c.carregador)
    // O Windows não guarda o bit de execução: o chmod só vale no Mac e no Linux.
    if (process.platform !== 'win32') expect(statSync(c.comando).mode & 0o111).toBeTruthy()
    expect(readFileSync(join(c.agente, 'icone.png'), 'utf8')).toBe('png')
    writeFileSync(join(c.raiz, 'app-settings.json'), '{}')
    remover({ os: 'linux', c, tudo: false, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(c.comando)).toBe(false)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(false)
    expect(existsSync(join(c.raiz, 'app-settings.json'))).toBe(true)
    remover({ os: 'linux', c, tudo: true, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.raiz)).toBe(false)
  })
})

describe('comando do terminal de outra origem (Linux, pasta falsa)', () => {
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  const base = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(dirname(c.comando), { recursive: true })
    return { home, c }
  }
  const cfg = (c: ReturnType<typeof caminhos>) => configurar({ os: 'linux', c, node: '/usr/bin/node', versao: '3.2.0', distDir: join(c.agente, 'x'), inicioAutomatico: false, areaDeTrabalho: false, run: semRun })

  it('não regrava um arquivo que não é do agente e o remover não o apaga', () => {
    const { c } = base()
    writeFileSync(c.comando, '#!/bin/sh\necho npm\n')
    const feito = cfg(c)
    expect(readFileSync(c.comando, 'utf8')).toBe('#!/bin/sh\necho npm\n')
    expect(feito.join(' ')).toContain('não foi criado')
    expect(feito.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(true)
    const rem = remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(rem.some((f) => f.startsWith(PREFIXO_AVISO) && f.includes('ficou no lugar'))).toBe(true)
    expect(readFileSync(c.comando, 'utf8')).toBe('#!/bin/sh\necho npm\n')
  })

  it('não segue link simbólico: o alvo fica como estava e o link não é apagado', () => {
    const { c } = base()
    const alvo = join(tmp(), 'bin-do-npm')
    writeFileSync(alvo, 'npm-original')
    try {
      symlinkSync(alvo, c.comando)
    } catch {
      return // Windows sem permissão de link: o Linux e o Mac do CI cobrem
    }
    cfg(c)
    expect(readFileSync(alvo, 'utf8')).toBe('npm-original')
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(lstatSync(c.comando).isSymbolicLink()).toBe(true)
  })

  it('regrava o próprio comando (instalação nova por cima da antiga)', () => {
    const { c } = base()
    cfg(c)
    const segundo = cfg(c)
    expect(segundo.join(' ')).not.toContain('não foi criado')
    expect(segundo.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(false)
    expect(readFileSync(c.comando, 'utf8')).toContain(c.carregador)
  })
})

describe('remover --tudo não apaga o que a pessoa guardou (R3)', () => {
  const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  const casa = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(c.agente, { recursive: true })
    writeFileSync(join(c.raiz, 'app-settings.json'), '{}')
    return { home, c }
  }
  const guardado = (c: ReturnType<typeof caminhos>) => {
    mkdirSync(join(c.raiz, 'biblioteca'), { recursive: true })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), JSON.stringify({ versao: 1, guardados: [{ id: 'a' }, { id: 'b' }], criados: [], perfis: {} }))
  }
  const desligadoSkill = (c: ReturnType<typeof caminhos>) => mkdirSync(join(c.raiz, 'disabled', 'skills', 'minha'), { recursive: true })
  const desligadoMcp = (c: ReturnType<typeof caminhos>) => {
    mkdirSync(join(c.raiz, 'disabled'), { recursive: true })
    writeFileSync(join(c.raiz, 'disabled', 'mcp.json'), JSON.stringify({ supabase: {}, figma: {} }))
  }
  const comando = (home: string, ...args: string[]) => spawnSync(process.execPath, [MAIN, 'agente', ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', SA_HOME: home, HOME: home, USERPROFILE: home }, timeout: 60000 })

  it('conta o que está guardado e o que está desligado; arquivo ilegível conta como cheio', () => {
    const { c } = casa()
    expect(itensGuardados(c)).toEqual({ guardados: 0, desligados: 0, ilegiveis: [], outros: [] })
    guardado(c)
    desligadoSkill(c)
    desligadoMcp(c)
    expect(itensGuardados(c)).toEqual({ guardados: 2, desligados: 3, ilegiveis: [], outros: [] })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), '{ // x\n}')
    writeFileSync(join(c.raiz, 'disabled', 'mcp.json'), '{"a":{},}')
    const r = itensGuardados(c)
    expect(r.ilegiveis).toEqual([join(c.raiz, 'biblioteca', 'manifesto.json'), join(c.raiz, 'disabled', 'mcp.json')])
    expect(r.desligados).toBe(1)
  })

  it('com item guardado ou desligado, --tudo sai com 1 e nada some, e a mensagem diz o que fazer', () => {
    for (const montar of [[guardado], [desligadoSkill], [desligadoMcp], [guardado, desligadoSkill, desligadoMcp]]) {
      const { home, c } = casa()
      for (const m of montar) m(c)
      const r = comando(home, 'remover', '--tudo')
      expect(r.status).toBe(1)
      const saida = r.stdout + r.stderr
      if (montar.includes(guardado)) expect(saida).toContain('biblioteca devolver --todos')
      else expect(saida).not.toContain('biblioteca devolver')
      if (montar.includes(desligadoSkill) || montar.includes(desligadoMcp)) expect(saida).toContain('ligue na janela')
      else expect(saida).not.toContain('ligue na janela')
      expect(saida).toMatch(/\d+ (item|itens)/)
      expect(existsSync(join(c.raiz, 'app-settings.json'))).toBe(true)
      expect(existsSync(c.agente)).toBe(true)
      expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow(/Não apaguei nada/)
      expect(existsSync(c.raiz)).toBe(true)
    }
    // Quatro partidas do terminal: no Windows cada uma leva alguns segundos.
  }, 60000)

  it('manifesto ou disabled/mcp.json ilegível também recusa', () => {
    const { home, c } = casa()
    mkdirSync(join(c.raiz, 'biblioteca'), { recursive: true })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), '{"versao":2}')
    const r = comando(home, 'remover', '--tudo')
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).toContain('manifesto.json')
    expect(existsSync(c.agente)).toBe(true)
  }, 30000)

  it('sem --tudo, o remover não olha o que foi guardado; sem nenhum item, --tudo apaga a pasta inteira', () => {
    const { c } = casa()
    guardado(c)
    desligadoMcp(c)
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(existsSync(join(c.raiz, 'biblioteca', 'manifesto.json'))).toBe(true)
    expect(existsSync(join(c.raiz, 'disabled', 'mcp.json'))).toBe(true)
    const limpa = casa()
    remover({ os: 'linux', c: limpa.c, tudo: true, run: semRun })
    expect(existsSync(limpa.c.raiz)).toBe(false)
  })
})

describe('remover --tudo: outros dados e conector (#124)', () => {
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  type C = ReturnType<typeof caminhos>
  const casa = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(c.agente, { recursive: true })
    return { home, c }
  }

  it('perfis.json, lixeira/ e conta/ com conteúdo recusam e nada some; pasta vazia não conta', () => {
    const montagens: Array<(c: C) => void> = [
      (c) => writeFileSync(join(c.raiz, 'perfis.json'), '{}'),
      (c) => (mkdirSync(join(c.raiz, 'lixeira'), { recursive: true }), writeFileSync(join(c.raiz, 'lixeira', 'x'), '1')),
      (c) => (mkdirSync(join(c.raiz, 'conta'), { recursive: true }), writeFileSync(join(c.raiz, 'conta', 'conta.json'), '{}')),
    ]
    for (const montar of montagens) {
      const { c } = casa()
      montar(c)
      expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow(/Também guardam dados seus/)
      expect(existsSync(c.agente)).toBe(true)
    }
    const vazia = casa()
    mkdirSync(join(vazia.c.raiz, 'lixeira'), { recursive: true })
    expect(itensGuardados(vazia.c).outros).toEqual([])
  })

  it('--tudo tira o conector e a skill do roteador das IAs, mesmo com perfil ativo e nada guardado', () => {
    const { home, c } = casa()
    const ctl = criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null })
    ctl.garantirRoteador('cursor')
    const mcp = join(home, '.cursor', 'mcp.json')
    expect(JSON.parse(readFileSync(mcp, 'utf8')).mcpServers['specialist-agent']).toBeDefined()
    ctl.biblioteca.definirPerfil('cursor', { ativo: 'dev', antes: [], em: '2026-01-01T00:00:00.000Z' })
    const feito = remover({ os: 'linux', c, tudo: true, run: semRun })
    expect(existsSync(c.raiz)).toBe(false)
    expect(existsSync(mcp) ? JSON.parse(readFileSync(mcp, 'utf8')).mcpServers?.['specialist-agent'] : undefined).toBeUndefined()
    expect(feito.join(' ')).toContain('cursor: tirei')
  })

  it('arquivo ilegível em qualquer IA para tudo antes de tirar o conector de outra', () => {
    const { home, c } = casa()
    const ctl = criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null })
    ctl.garantirRoteador('claude')
    ctl.garantirRoteador('cursor')
    const claudeJson = join(home, '.claude.json')
    const antes = existsSync(claudeJson) ? readFileSync(claudeJson, 'utf8') : null
    writeFileSync(join(home, '.cursor', 'mcp.json'), '{ quebrado')
    const manifesto = readFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), 'utf8')
    expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow()
    expect(existsSync(c.raiz)).toBe(true)
    expect(readFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), 'utf8')).toBe(manifesto)
    if (antes !== null) expect(readFileSync(claudeJson, 'utf8')).toBe(antes)
  })

  it('a recusa só cita o que existe', () => {
    const { c } = casa()
    writeFileSync(join(c.raiz, 'perfis.json'), '{}')
    let msg = ''
    try { remover({ os: 'linux', c, tudo: true, run: semRun }) } catch (e) { msg = (e as Error).message }
    expect(msg).toContain('perfis.json')
    expect(msg).not.toContain('biblioteca devolver')
    expect(msg).not.toContain('ligue na janela')
  })

  it('sem --tudo o conector fica', () => {
    const { home, c } = casa()
    criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null }).garantirRoteador('cursor')
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).mcpServers['specialist-agent']).toBeDefined()
  })
})

describe('carregador: volta para a anterior e marca a versão ruim', () => {
  const montar = (nova: string, atual: object) => {
    const dir = tmp()
    for (const [v, corpo] of [['3.2.0', "console.log('SUBIU 3.2.0')"], ['3.3.0', nova]]) {
      mkdirSync(join(dir, 'versoes', v, 'dist'), { recursive: true })
      writeFileSync(join(dir, 'versoes', v, 'dist', 'specialist-agent.mjs'), corpo)
    }
    writeFileSync(join(dir, 'iniciar.mjs'), CARREGADOR)
    writeFileSync(join(dir, 'atual.json'), JSON.stringify(atual))
    const rodar = (env: Record<string, string> = {}) => spawnSync(process.execPath, [join(dir, 'iniciar.mjs')], { encoding: 'utf8', env: { ...process.env, SA_PROVA: '', ...env } })
    return { dir, rodar, atual: () => JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8')) }
  }

  it('exceção ao carregar: volta e anota a ruim', () => {
    const m = montar("throw new Error('quebrou')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    const r = m.rodar()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
  })

  it('subiu mas nunca confirmou: a segunda partida volta e anota a ruim', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    expect(m.rodar({ SA_PROVA: '1' }).stdout).toContain('SUBIU 3.3.0')
    expect(m.atual().prova).toBe(1)
    // dentro dos 2 minutos, outra passagem (comando, MCP) ainda não condena a versão
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual().versao).toBe('3.3.0')
    // passados os 2 minutos sem confirmar, a próxima partida volta
    writeFileSync(join(m.dir, 'atual.json'), JSON.stringify({ ...m.atual(), provaEm: Date.now() - 300e3 }))
    const r = m.rodar()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
  })

  it('passagem que não é o reinício (sem SA_PROVA) não gasta a prova nem marca a versão como ruim', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    m.rodar()
    m.rodar()
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual()).toEqual({ versao: '3.3.0', anterior: '3.2.0', prova: 0 })
  })

  it('versão sem prova (instalação normal) não volta', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0' })
    m.rodar()
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual()).toEqual({ versao: '3.3.0', anterior: '3.2.0' })
  })
})
