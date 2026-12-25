// The site's specialist-agent:// links: registration for the user only on each system, removed on uninstall,
// and the link command that refuses anything outside the list. Everything with fake commands and in a temporary folder:
// nothing touches the real registry, desktop or mimeapps.list of this computer.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { agentPaths } from '../src/agent/paths.ts'
import { appLinkMac, configure, linkLinux, mimeappsLinux, remove, type Run } from '../src/agent/installation.ts'
import { tempFolder } from './temp-folder.ts'
import {
  WINDOWS_PROTOCOL_KEY,
  appleScriptLinkMac,
  windowsProtocolCommand,
  desktopLinkLinux,
  plistLinkMac,
  windowsSetupScript,
  windowsRemoveScript,
  noProtocolMimeapps,
} from '../src/agent/systems.ts'

const tmp = () => tempFolder('sa-cli-protocolo-')
const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

/** Fake command: stores each call and answers that it succeeded. */
function fake(onCall?: (cmd: string, args: string[]) => void) {
  const calls: { cmd: string; args: string[] }[] = []
  const run: Run = (cmd, args) => {
    calls.push({ cmd, args })
    onCall?.(cmd, args)
    return { status: 0, stdout: '', stderr: '' }
  }
  return { run, calls }
}

/** Minimal package for configure to copy the icons. */
function pkg() {
  const dist = join(tmp(), 'dist')
  mkdirSync(join(dist, 'icons'), { recursive: true })
  writeFileSync(join(dist, 'icons', 'icon.png'), 'png')
  return dist
}

const decode = (b64: string) => Buffer.from(b64, 'base64').toString('utf16le')

describe('Windows: a user key (HKCU), never a machine key', () => {
  const target = { node: 'C:\\Users\\Ana D\'Ávila\\node.exe', launcher: 'C:\\A\\start.mjs', version: '3.2.0', agentDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', autoStart: true, desktop: true, icon: 'C:\\A\\icon.ico', sizeKb: 1 }

  it('the configure script registers specialist-agent:// in HKCU\\Software\\Classes', () => {
    const s = windowsSetupScript(target)
    expect(WINDOWS_PROTOCOL_KEY).toBe('HKCU:\\Software\\Classes\\specialist-agent')
    expect(s).toContain("$u = 'HKCU:\\Software\\Classes\\specialist-agent'")
    expect(s).toContain("-Name 'URL Protocol' -Value ''")
    expect(s).toContain('"$u\\shell\\open\\command"')
    expect(s).toContain(`-Value '"C:\\Users\\Ana D''Ávila\\node.exe" "C:\\A\\start.mjs" link "%1"'`)
    expect(s).not.toMatch(/HKLM|HKEY_LOCAL_MACHINE|HKCR/)
    expect(windowsProtocolCommand('C:\\n.exe', 'C:\\i.mjs')).toBe('"C:\\n.exe" "C:\\i.mjs" link "%1"')
  })

  it('without the protocol, configure removes the key; remove always removes it', () => {
    const without = windowsSetupScript({ ...target, protocol: false })
    expect(without).not.toContain('URL Protocol')
    expect(without).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent' -Recurse -Force")
    expect(windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent' -Recurse -Force")
  })

  it('configure and remove send the script to a fake PowerShell', () => {
    const c = agentPaths('win', tmp())
    const { run, calls } = fake()
    const done = configure({ os: 'win', c, node: 'C:\\node.exe', version: '3.2.0', distDir: pkg(), autoStart: false, desktop: false, run })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.cmd).toBe('powershell.exe')
    expect(decode(calls[0]!.args.at(-1)!)).toContain('HKCU:\\Software\\Classes\\specialist-agent')
    expect(done.join(' ')).toContain('specialist-agent://')
    const r = fake()
    // No real deletion later: the folders are in the test's temp folder, which the test removes itself.
    remove({ os: 'win', c, all: false, run: r.run, eraseLater: () => undefined })
    expect(decode(r.calls[0]!.args.at(-1)!)).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\specialist-agent'")
  })
})

describe('Mac: an applet with "on open location" inside the agent folder', () => {
  it('the AppleScript passes the quoted link to the link command', () => {
    const lines = appleScriptLinkMac('/Users/ana "x"/node', '/Users/ana/start.mjs')
    expect(lines[0]).toBe('on open location linkUrl')
    expect(lines[1]).toContain('quoted form of "/Users/ana \\"x\\"/node"')
    expect(lines[1]).toContain('" link " & quoted form of linkUrl')
    expect(lines[4]).toContain('" open > /dev/null 2>&1 &"')
    expect(plistLinkMac()).toContain('Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string specialist-agent')
    expect(plistLinkMac()).toContain('Add :LSUIElement bool true')
  })

  it('configure compiles, marks the scheme, signs and registers; remove removes the registration and the app', () => {
    const c = agentPaths('mac', tmp())
    const { run, calls } = fake((cmd, args) => {
      if (cmd === 'osacompile') mkdirSync(join(args[1]!, 'Contents'), { recursive: true })
    })
    const done = configure({ os: 'mac', c, node: '/usr/local/bin/node', version: '3.2.0', distDir: pkg(), autoStart: false, desktop: false, run })
    const app = appLinkMac(c)
    expect(app.startsWith(c.agent)).toBe(true)
    const osa = calls.find((x) => x.cmd === 'osacompile')!
    expect(osa.args.slice(0, 2)).toEqual(['-o', app])
    expect(osa.args).toContain('on open location linkUrl')
    const plist = calls.filter((x) => x.cmd === '/usr/libexec/PlistBuddy').map((x) => x.args[1])
    expect(plist).toContain('Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string specialist-agent')
    expect(calls.some((x) => x.cmd === 'codesign' && x.args.includes(app))).toBe(true)
    expect(calls.some((x) => x.cmd.endsWith('lsregister') && x.args[0] === '-f' && x.args[1] === app)).toBe(true)
    expect(done.join(' ')).toContain('specialist-agent://')
    const r = fake()
    remove({ os: 'mac', c, all: false, run: r.run })
    expect(r.calls.some((x) => x.cmd.endsWith('lsregister') && x.args[0] === '-u' && x.args[1] === app)).toBe(true)
    expect(existsSync(app)).toBe(false)
  })

  it('if osacompile fails, it warns and goes on without the link', () => {
    const c = agentPaths('mac', tmp())
    const run: Run = (cmd) => ({ status: cmd === 'osacompile' ? 1 : 0, stdout: '', stderr: '' })
    const done = configure({ os: 'mac', c, node: '/n', version: '3.2.0', distDir: pkg(), autoStart: false, desktop: false, run })
    expect(done.join(' ')).toContain('não foram registrados')
  })
})

describe('Linux: x-scheme-handler in the user\'s .desktop', () => {
  it('the .desktop carries %u without quotes and the scheme in MimeType', () => {
    const d = desktopLinkLinux({ node: '/home/a/node', launcher: '/home/a/$x.mjs' })
    expect(d).toContain('Exec="/home/a/node" "/home/a/\\$x.mjs" "link" %u\n')
    expect(d).toContain('MimeType=x-scheme-handler/specialist-agent;')
    expect(d).toContain('NoDisplay=true')
  })

  it('removes only the specialist-agent line from mimeapps.list', () => {
    const before = '[Default Applications]\nx-scheme-handler/specialist-agent=specialist-agent-link.desktop\ntext/html=firefox.desktop\n'
    expect(noProtocolMimeapps(before)).toBe('[Default Applications]\ntext/html=firefox.desktop\n')
  })

  it('configure writes the .desktop and calls xdg-mime; remove deletes it and cleans mimeapps.list', () => {
    const c = agentPaths('linux', tmp())
    const { run, calls } = fake()
    configure({ os: 'linux', c, node: '/usr/bin/node', version: '3.2.0', distDir: pkg(), autoStart: false, desktop: false, run })
    expect(readFileSync(linkLinux(c), 'utf8')).toContain('x-scheme-handler/specialist-agent')
    expect(calls).toContainEqual({ cmd: 'xdg-mime', args: ['default', 'specialist-agent-link.desktop', 'x-scheme-handler/specialist-agent'] })
    mkdirSync(dirname(mimeappsLinux(c)), { recursive: true })
    writeFileSync(mimeappsLinux(c), '[Default Applications]\nx-scheme-handler/specialist-agent=specialist-agent-link.desktop\ntext/html=firefox.desktop\n')
    remove({ os: 'linux', c, all: false, run: fake().run })
    expect(existsSync(linkLinux(c))).toBe(false)
    expect(readFileSync(mimeappsLinux(c), 'utf8')).toBe('[Default Applications]\ntext/html=firefox.desktop\n')
  })

  it('remove deletes the mimeapps.list xdg-mime created, which has nothing else', () => {
    const c = agentPaths('linux', tmp())
    mkdirSync(dirname(mimeappsLinux(c)), { recursive: true })
    writeFileSync(mimeappsLinux(c), '\n[Default Applications]\nx-scheme-handler/specialist-agent=specialist-agent-link.desktop\n')
    remove({ os: 'linux', c, all: false, run: fake().run })
    expect(existsSync(mimeappsLinux(c))).toBe(false)
  })

  it('with --no-protocol, it does not register', () => {
    const c = agentPaths('linux', tmp())
    const { run, calls } = fake()
    configure({ os: 'linux', c, node: '/n', version: '3.2.0', distDir: pkg(), autoStart: false, desktop: false, protocol: false, run })
    expect(existsSync(linkLinux(c))).toBe(false)
    expect(calls.some((x) => x.cmd === 'xdg-mime')).toBe(false)
  })
})

describe('link command', () => {
  // Only refused links: a valid link would start the real agent.
  const sh = (...a: string[]) => {
    const home = tmp()
    const p = spawnSync(process.execPath, [MAIN, ...a], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', HOME: home, USERPROFILE: home, SPECIALIST_CATALOG_URL: '' }, timeout: 60000 })
    return { code: p.status, out: (p.stdout || '') + (p.stderr || '') }
  }

  it('refuses a link outside the list, leftovers and flags', () => {
    let o = sh('link', 'specialist-agent://apagar?ids=ollama')
    expect(o.code).toBe(1)
    expect(o.out).toContain('Link inválido')
    o = sh('link', 'specialist-agent://install?ids=ollama', 'agent', 'uninstall')
    expect(o.code).toBe(1)
    expect(o.out).toContain('só um endereço')
    o = sh('link', 'specialist-agent://install?ids=ollama', '--all-data')
    expect(o.code).toBe(1)
    expect(o.out).toContain('não serve para o comando link')
    o = sh('link', 'https://exemplo.com/?ids=ollama')
    expect(o.code).toBe(1)
  }, 120000)
})
