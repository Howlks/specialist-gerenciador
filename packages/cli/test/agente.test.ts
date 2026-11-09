// O agente no computador: carregador, atalhos e início automático de cada sistema, instalar e remover.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CARREGADOR, caminhos } from '../src/agente/caminhos.ts'
import { configurar, copiarPacote, linhaApagarDepois, marcarVersao, remover, versaoDaPasta } from '../src/agente/instalacao.ts'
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
