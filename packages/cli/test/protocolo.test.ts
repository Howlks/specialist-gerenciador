// The site's specialist-agent:// links: registration for the user only on each system, removed on uninstall,
// and the link command that refuses anything outside the list. Everything with fake commands and in a temporary folder:
// nothing touches the real registry, desktop or mimeapps.list of this computer.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { caminhos } from '../src/agente/caminhos.ts'
import { appLinkMac, configurar, linkLinux, mimeappsLinux, remover, type Run } from '../src/agente/instalacao.ts'
import {
  CHAVE_PROTOCOLO_WINDOWS,
  appleScriptLinkMac,
  comandoProtocoloWindows,
  desktopLinkLinux,
  plistLinkMac,
  scriptConfigurarWindows,
  scriptRemoverWindows,
  semProtocoloMimeapps,
} from '../src/agente/sistemas.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-cli-protocolo-'))
const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

/** Fake command: stores each call and answers that it succeeded. */
function falso(aoChamar?: (cmd: string, args: string[]) => void) {
  const chamadas: { cmd: string; args: string[] }[] = []
  const run: Run = (cmd, args) => {
    chamadas.push({ cmd, args })
    aoChamar?.(cmd, args)
    return { status: 0, stdout: '', stderr: '' }
  }
  return { run, chamadas }
}

/** Minimal package for configure to copy the icons. */
function pacote() {
  const dist = join(tmp(), 'dist')
  mkdirSync(join(dist, 'icones'), { recursive: true })
  writeFileSync(join(dist, 'icones', 'icone.png'), 'png')
  return dist
}

const decodificar = (b64: string) => Buffer.from(b64, 'base64').toString('utf16le')

describe('Windows: chave do usuário (HKCU), nunca do computador', () => {
  const alvo = { node: 'C:\\Users\\Ana D\'Ávila\\node.exe', carregador: 'C:\\A\\iniciar.mjs', versao: '3.2.0', agenteDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', inicioAutomatico: true, areaDeTrabalho: true, icone: 'C:\\A\\icone.ico', tamanhoKb: 1 }

  it('o script de configurar registra specialist-agent:// em HKCU\\Software\\Classes', () => {
    const s = scriptConfigurarWindows(alvo)
    expect(CHAVE_PROTOCOLO_WINDOWS).toBe('HKCU:\\Software\\Classes\\specialist-agent')
    expect(s).toContain("$u = 'HKCU:\\Software\\Classes\\specialist-agent'")
    expect(s).toContain("-Name 'URL Protocol' -Value ''")
    expect(s).toContain('"$u\\shell\\open\\command"')
    expect(s).toContain(`-Value '"C:\\Users\\Ana D''Ávila\\node.exe" "C:\\A\\iniciar.mjs" link "%1"'`)
    expect(s).not.toMatch(/HKLM|HKEY_LOCAL_MACHINE|HKCR/)
    expect(comandoProtocoloWindows('C:\\n.exe', 'C:\\i.mjs')).toBe('"C:\\n.exe" "C:\\i.mjs" link "%1"')
  })

  it('sem protocolo, o configurar tira a chave; o remover sempre tira', () => {
    const sem = scriptConfigurarWindows({ ...alvo, protocolo: false })
    expect(sem).not.toContain('URL Protocol')
    expect(sem).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent' -Recurse -Force")
    expect(scriptRemoverWindows('C:\\B')).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent' -Recurse -Force")
  })

  it('configurar e remover mandam o script para um PowerShell falso', () => {
    const c = caminhos('win', tmp())
    const { run, chamadas } = falso()
    const feito = configurar({ os: 'win', c, node: 'C:\\node.exe', versao: '3.2.0', distDir: pacote(), inicioAutomatico: false, areaDeTrabalho: false, run })
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0]!.cmd).toBe('powershell.exe')
    expect(decodificar(chamadas[0]!.args.at(-1)!)).toContain('HKCU:\\Software\\Classes\\specialist-agent')
    expect(feito.join(' ')).toContain('specialist-agent://')
    const r = falso()
    remover({ os: 'win', c, tudo: false, run: r.run })
    expect(decodificar(r.chamadas[0]!.args.at(-1)!)).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent'")
  })
})

describe('Mac: applet com "on open location" dentro da pasta do agente', () => {
  it('o AppleScript passa o link entre aspas para o comando link', () => {
    const linhas = appleScriptLinkMac('/Users/ana "x"/node', '/Users/ana/iniciar.mjs')
    expect(linhas[0]).toBe('on open location linkUrl')
    expect(linhas[1]).toContain('quoted form of "/Users/ana \\"x\\"/node"')
    expect(linhas[1]).toContain('" link " & quoted form of linkUrl')
    expect(plistLinkMac()).toContain('Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string specialist-agent')
    expect(plistLinkMac()).toContain('Add :LSUIElement bool true')
  })

  it('configurar compila, marca o esquema, assina e registra; remover tira o registro e o app', () => {
    const c = caminhos('mac', tmp())
    const { run, chamadas } = falso((cmd, args) => {
      if (cmd === 'osacompile') mkdirSync(join(args[1]!, 'Contents'), { recursive: true })
    })
    const feito = configurar({ os: 'mac', c, node: '/usr/local/bin/node', versao: '3.2.0', distDir: pacote(), inicioAutomatico: false, areaDeTrabalho: false, run })
    const app = appLinkMac(c)
    expect(app.startsWith(c.agente)).toBe(true)
    const osa = chamadas.find((x) => x.cmd === 'osacompile')!
    expect(osa.args.slice(0, 2)).toEqual(['-o', app])
    expect(osa.args).toContain('on open location linkUrl')
    const plist = chamadas.filter((x) => x.cmd === '/usr/libexec/PlistBuddy').map((x) => x.args[1])
    expect(plist).toContain('Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string specialist-agent')
    expect(chamadas.some((x) => x.cmd === 'codesign' && x.args.includes(app))).toBe(true)
    expect(chamadas.some((x) => x.cmd.endsWith('lsregister') && x.args[0] === '-f' && x.args[1] === app)).toBe(true)
    expect(feito.join(' ')).toContain('specialist-agent://')
    const r = falso()
    remover({ os: 'mac', c, tudo: false, run: r.run })
    expect(r.chamadas.some((x) => x.cmd.endsWith('lsregister') && x.args[0] === '-u' && x.args[1] === app)).toBe(true)
    expect(existsSync(app)).toBe(false)
  })

  it('se o osacompile falhar, avisa e segue sem o link', () => {
    const c = caminhos('mac', tmp())
    const run: Run = (cmd) => ({ status: cmd === 'osacompile' ? 1 : 0, stdout: '', stderr: '' })
    const feito = configurar({ os: 'mac', c, node: '/n', versao: '3.2.0', distDir: pacote(), inicioAutomatico: false, areaDeTrabalho: false, run })
    expect(feito.join(' ')).toContain('não foram registrados')
  })
})

describe('Linux: x-scheme-handler no .desktop do usuário', () => {
  it('o .desktop leva %u sem aspas e o esquema no MimeType', () => {
    const d = desktopLinkLinux({ node: '/home/a/node', carregador: '/home/a/$x.mjs' })
    expect(d).toContain('Exec="/home/a/node" "/home/a/\\$x.mjs" "link" %u\n')
    expect(d).toContain('MimeType=x-scheme-handler/specialist-agent;')
    expect(d).toContain('NoDisplay=true')
  })

  it('tira só a linha do specialist-agent do mimeapps.list', () => {
    const antes = '[Default Applications]\nx-scheme-handler/specialist-agent=specialist-agent-link.desktop\ntext/html=firefox.desktop\n'
    expect(semProtocoloMimeapps(antes)).toBe('[Default Applications]\ntext/html=firefox.desktop\n')
  })

  it('configurar grava o .desktop e chama o xdg-mime; remover apaga e limpa o mimeapps.list', () => {
    const c = caminhos('linux', tmp())
    const { run, chamadas } = falso()
    configurar({ os: 'linux', c, node: '/usr/bin/node', versao: '3.2.0', distDir: pacote(), inicioAutomatico: false, areaDeTrabalho: false, run })
    expect(readFileSync(linkLinux(c), 'utf8')).toContain('x-scheme-handler/specialist-agent')
    expect(chamadas).toContainEqual({ cmd: 'xdg-mime', args: ['default', 'specialist-agent-link.desktop', 'x-scheme-handler/specialist-agent'] })
    mkdirSync(dirname(mimeappsLinux(c)), { recursive: true })
    writeFileSync(mimeappsLinux(c), '[Default Applications]\nx-scheme-handler/specialist-agent=specialist-agent-link.desktop\ntext/html=firefox.desktop\n')
    remover({ os: 'linux', c, tudo: false, run: falso().run })
    expect(existsSync(linkLinux(c))).toBe(false)
    expect(readFileSync(mimeappsLinux(c), 'utf8')).toBe('[Default Applications]\ntext/html=firefox.desktop\n')
  })

  it('com --sem-protocolo, não registra', () => {
    const c = caminhos('linux', tmp())
    const { run, chamadas } = falso()
    configurar({ os: 'linux', c, node: '/n', versao: '3.2.0', distDir: pacote(), inicioAutomatico: false, areaDeTrabalho: false, protocolo: false, run })
    expect(existsSync(linkLinux(c))).toBe(false)
    expect(chamadas.some((x) => x.cmd === 'xdg-mime')).toBe(false)
  })
})

describe('comando link', () => {
  // Only refused links: a valid link would start the real agent.
  const sh = (...a: string[]) => {
    const home = tmp()
    const p = spawnSync(process.execPath, [MAIN, ...a], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', HOME: home, USERPROFILE: home, SPECIALIST_CATALOG_URL: '' }, timeout: 60000 })
    return { code: p.status, out: (p.stdout || '') + (p.stderr || '') }
  }

  it('recusa link fora da lista, sobras e opções', () => {
    let o = sh('link', 'specialist-agent://apagar?ids=ollama')
    expect(o.code).toBe(1)
    expect(o.out).toContain('Link inválido')
    o = sh('link', 'specialist-agent://instalar?ids=ollama', 'agente', 'remover')
    expect(o.code).toBe(1)
    expect(o.out).toContain('só um endereço')
    o = sh('link', 'specialist-agent://instalar?ids=ollama', '--tudo')
    expect(o.code).toBe(1)
    expect(o.out).toContain('não serve para o comando link')
    o = sh('link', 'https://exemplo.com/?ids=ollama')
    expect(o.code).toBe(1)
  }, 120000)
})
